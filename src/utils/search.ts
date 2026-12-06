import type { Apparatus, AppState, Skill } from '../types';

/** Case- and accent-insensitive key, so "Rondata" matches "rondàta" and EN / IT names share one search. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** True when every word of the query appears in at least one of the candidate texts. */
export function matches(query: string, ...texts: Array<string | undefined>): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = texts.filter(Boolean).map((text) => normalize(text!)).join(' \u0000 ');
  return words.every((word) => hay.includes(word));
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

export function initialsOf(name: string, fallback = 'MC'): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0]?.slice(0, 2) || fallback).toUpperCase();
}

/** Parses "13,45" and "13.45"; empty or invalid -> undefined. */
export function parseNum(text: string): number | undefined {
  const cleaned = text.replace(',', '.').trim();
  if (!cleaned || cleaned === '-' || cleaned === '+') return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/**
 * D-scores and values trim trailing zeros to at least one decimal (4.6, 13.466).
 * `fixed` forces that many decimals: competition scores are always shown with three (12.400).
 */
export function formatScore(n: number | undefined, lang: 'en' | 'it' = 'en', fixed?: number): string {
  if (n === undefined || Number.isNaN(n)) return '–';
  const text = fixed !== undefined ? round3(n).toFixed(fixed) : round3(n).toFixed(3).replace(/0{1,2}$/, '');
  return lang === 'it' ? text.replace('.', ',') : text;
}

const STOP_WORDS = new Set([
  'con', 'di', 'a', 'in', 'e', 'da', 'su', 'per', 'il', 'la', 'lo', 'i', 'gli', 'le', 'del', 'della', 'dei', 'degli', 'o', 'ed',
  'with', 'and', 'to', 'of', 'on', 'from', 'the', 'or', 'an',
]);

const WORD_SYNONYMS: Record<string, string> = {
  uno: '1', one: '1', due: '2', two: '2', tre: '3', three: '3',
  doppio: 'double', double: 'double', triplo: 'triple', triple: 'triple',
  avvitamento: 'twist', avvitamenti: 'twist', twist: 'twist', twists: 'twist', twisting: 'twist',
  giro: 'twist', giri: 'twist', turn: 'twist', turns: 'twist',
  avanti: 'fwd', forward: 'fwd', fwd: 'fwd',
  indietro: 'bwd', dietro: 'bwd', backward: 'bwd', back: 'bwd', bwd: 'bwd',
  raccolto: 'tucked', raggruppato: 'tucked', tucked: 'tucked', tuck: 'tucked',
  carpiato: 'piked', carpio: 'piked', piked: 'piked', pike: 'piked',
  teso: 'straight', stretched: 'straight', straight: 'straight', layout: 'straight',
};

const SYNONYM_ENTRIES = Object.entries(WORD_SYNONYMS);

/**
 * Canonicalizes IT/EN gymnastics queries and element names into normalized tokens:
 * - Strips stop-words (`con`, `with`, `e`, `and`, ...)
 * - Maps twist/turn quantities (`1½`, `3/2`, `1.5`, `1 avvitamento e mezzo`, `uno e mezzo`, `540°` -> `twist_3_2`)
 * - Normalizes postures & directions (`raccolto`/`tucked`, `avanti`/`fwd`, ...)
 * When `includeRaw` is true, also retains the raw normalized token alongside its canonical synonym.
 */
export function canonicalizeSkillTokens(text: string, includeRaw = false): string[] {
  let s = normalize(text)
    .replace(/1\s*½/g, ' 3/2 ')
    .replace(/2\s*½/g, ' 5/2 ')
    .replace(/3\s*½/g, ' 7/2 ')
    .replace(/1\s*¼/g, ' 5/4 ')
    .replace(/½/g, ' 1/2 ');

  // Compound twist/fraction expressions before splitting
  s = s
    .replace(/\b(?:1|uno)\s+(?:avvitament[oi]|gir[oi]|twists?|turns?)\s+e\s+(?:mezz[oa]|1\/2)\b/g, ' twist_3_2 ')
    .replace(/\b(?:2|due)\s+(?:avvitament[oi]|gir[oi]|twists?|turns?)\s+e\s+(?:mezz[oa]|1\/2)\b/g, ' twist_5_2 ')
    .replace(/\b(?:3|tre)\s+(?:avvitament[oi]|gir[oi]|twists?|turns?)\s+e\s+(?:mezz[oa]|1\/2)\b/g, ' twist_7_2 ')
    .replace(/\b(?:1|uno)\s+e\s+(?:mezz[oa]|1\/2)\b/g, ' twist_3_2 ')
    .replace(/\b(?:2|due)\s+e\s+(?:mezz[oa]|1\/2)\b/g, ' twist_5_2 ')
    .replace(/\b(?:3|tre)\s+e\s+(?:mezz[oa]|1\/2)\b/g, ' twist_7_2 ')
    .replace(/\b(?:3\/2|1\s+1\/2|1[.,]5|540°?)\b/g, ' twist_3_2 ')
    .replace(/\b(?:5\/2|2\s+1\/2|2[.,]5|900°?)\b/g, ' twist_5_2 ')
    .replace(/\b(?:7\/2|3\s+1\/2|3[.,]5|1260°?)\b/g, ' twist_7_2 ')
    .replace(/\b(?:1\/2|0[.,]5|mezz[oa]|half|180°?)\b/g, ' twist_1_2 ')
    .replace(/\b(?:1\/1|360°?|full\s+twist|giro\s+completo)\b/g, ' twist_1_1 ')
    .replace(/\b(?:2\/1|720°?|doppio\s+avvitament[oi]|double\s+twist)\b/g, ' twist_2_1 ')
    .replace(/\b(?:3\/1|1080°?|triplo\s+avvitament[oi]|triple\s+twist)\b/g, ' twist_3_1 ')
    .replace(/\b(?:4\/1|1440°?)\b/g, ' twist_4_1 ');

  const raw = s.replace(/[°(),;:[\]]/g, ' ').split(/\s+/).filter(Boolean);
  const hasSpecificTwist = raw.some((tok) => tok.startsWith('twist_'));

  const out: string[] = [];
  for (const tok of raw) {
    if (STOP_WORDS.has(tok)) continue;
    const mapped = WORD_SYNONYMS[tok] ?? tok;
    if (hasSpecificTwist && mapped === 'twist') continue;
    if (!out.includes(mapped)) out.push(mapped);
    if (includeRaw && mapped !== tok && !out.includes(tok)) out.push(tok);
  }
  return out;
}

function isEditDistanceAtMost1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (a.length > b.length) i += 1;
      else if (b.length > a.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Computes the athlete's typical difficulty value (median DV) for personalized ranking. */
export function computeAthleteDifficultyProfile(
  state: Pick<AppState, 'learningSkills' | 'routines' | 'skillAttempts'>,
  resolveSkill: (id: string) => Skill | undefined,
  apparatus?: Apparatus,
): number | null {
  const isVT = apparatus === 'VT';
  const sameAp: number[] = [];
  const overall: number[] = [];

  const collect = (skillId: string) => {
    const skill = resolveSkill(skillId);
    if (!skill || skill.difficultyValue === undefined) return;
    if (apparatus && (skill.apparatus === 'VT') !== isVT) return;
    overall.push(skill.difficultyValue);
    if (apparatus && skill.apparatus === apparatus) sameAp.push(skill.difficultyValue);
  };

  for (const ls of state.learningSkills) collect(ls.skillId);
  for (const r of state.routines) {
    if (r.isVault && isVT && r.manualDScore !== undefined) {
      sameAp.push(r.manualDScore);
      overall.push(r.manualDScore);
    }
    for (const slot of r.slots) collect(slot.skillId);
  }
  for (const a of state.skillAttempts) collect(a.skillId);

  const sample = sameAp.length >= 2 ? sameAp : overall;
  if (!sample.length) return null;
  const sorted = [...sample].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export interface SkillSearchCandidate {
  id: string;
  label: string;
  alt?: string;
  codeNumber?: string;
  eponym?: string;
  difficultyValue?: number;
  isPersonal?: boolean;
  recency: string;
}

interface CachedSkillIndex {
  labelNorm: string;
  altNorm: string;
  codeNorm: string;
  epNorm: string;
  canonical: string[];
  tokens: string[];
}

const MAX_SKILL_SEARCH_CACHE = 4000;
const skillSearchCache = new Map<string, CachedSkillIndex>();

function getIndexedSkill(item: SkillSearchCandidate): CachedSkillIndex {
  const key = `${item.label}\0${item.alt ?? ''}\0${item.codeNumber ?? ''}\0${item.eponym ?? ''}`;
  const cached = skillSearchCache.get(key);
  if (cached) return cached;

  const labelNorm = normalize(item.label);
  const altNorm = item.alt ? normalize(item.alt) : '';
  const codeNorm = item.codeNumber ? normalize(item.codeNumber) : '';
  const epNorm = item.eponym ? normalize(item.eponym) : '';
  const itemText = [item.label, item.alt, item.codeNumber, item.eponym].filter(Boolean).join(' ');
  const entry: CachedSkillIndex = {
    labelNorm,
    altNorm,
    codeNorm,
    epNorm,
    canonical: canonicalizeSkillTokens(itemText),
    tokens: canonicalizeSkillTokens(itemText, true),
  };

  if (skillSearchCache.size >= MAX_SKILL_SEARCH_CACHE) skillSearchCache.clear();
  skillSearchCache.set(key, entry);
  return entry;
}

/**
 * Ranks skill/vault candidates using natural-language token matching, typo tolerance,
 * exact code/eponym boosts, personal priority, and difficulty affinity.
 */
export function rankSkillCandidates<T extends SkillSearchCandidate>(
  query: string,
  candidates: readonly T[],
  options: { typicalDV?: number | null; limit?: number } = {},
): T[] {
  const qNorm = normalize(query);
  const qTokens = canonicalizeSkillTokens(query);
  const typicalDV = options.typicalDV ?? null;
  const limit = options.limit ?? 12;

  if (!qNorm) return candidates.slice(0, limit);

  const scored: Array<{ item: T; score: number }> = [];

  for (const item of candidates) {
    const {
      labelNorm,
      altNorm,
      codeNorm,
      epNorm,
      canonical: itemCanonical,
      tokens: itemTokens,
    } = getIndexedSkill(item);

    let tokenScore = 0;
    let matchedAll = true;

    for (const qt of qTokens) {
      let best = 0;
      for (const it of itemTokens) {
        if (it === qt) {
          best = Math.max(best, 14);
        } else if (it.startsWith(qt)) {
          best = Math.max(best, 10);
        } else if (it.includes(qt)) {
          best = Math.max(best, 7);
        } else if (qt.length >= 4 && it.length >= 4 && isEditDistanceAtMost1(qt, it)) {
          best = Math.max(best, 6);
        }
      }
      if (best < 10 && qt.length >= 3) {
        for (const [key, canonical] of SYNONYM_ENTRIES) {
          if (key.startsWith(qt) && itemTokens.includes(canonical)) {
            best = Math.max(best, 10);
            break;
          }
        }
      }
      if (best === 0) {
        matchedAll = false;
        break;
      }
      tokenScore += best;
    }

    if (!matchedAll) continue;

    let score = tokenScore;
    if (codeNorm && codeNorm === qNorm) score += 60;
    else if (codeNorm && codeNorm.startsWith(qNorm)) score += 30;
    if (epNorm && epNorm === qNorm) score += 50;
    else if (epNorm && epNorm.includes(qNorm)) score += 25;
    if (labelNorm === qNorm || altNorm === qNorm) score += 45;
    else if (labelNorm.startsWith(qNorm) || altNorm.startsWith(qNorm)) score += 18;

    if (item.isPersonal) score += 12;
    score += Math.max(0, 6 - Math.max(0, itemCanonical.length - qTokens.length));
    if (typicalDV !== null && item.difficultyValue !== undefined) {
      score += Math.max(0, 14 - Math.abs(item.difficultyValue - typicalDV) * 24);
    }

    scored.push({ item, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.item.recency !== b.item.recency) return a.item.recency < b.item.recency ? 1 : -1;
    return a.item.label.localeCompare(b.item.label);
  });

  return scored.slice(0, limit).map((entry) => entry.item);
}
