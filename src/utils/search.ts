import type { Apparatus, AppState, Skill } from '../types';

/** Case- and accent-insensitive key, so "Rondata" matches "rondàta" and EN / IT names share one search. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** True when every word of the query appears in at least one of the candidate texts (with typo tolerance for >=5 chars). */
export function matches(query: string, ...texts: Array<string | undefined>): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = texts.filter(Boolean).map((text) => normalize(text!)).join(' \u0000 ');
  let hayTokens: string[] | null = null;
  return words.every((word) => {
    if (hay.includes(word)) return true;
    if (word.length < 5) return false;
    if (!hayTokens) {
      hayTokens = hay.replaceAll('\u0000', ' ').split(/[\s()[\],.;:/-]+/).filter(Boolean);
    }
    const maxDist = word.length >= 8 ? 2 : 1;
    return hayTokens.some((tok) => {
      if (tok.length >= 4 && boundedDamerauDistance(word, tok, maxDist) <= maxDist) return true;
      if (tok.length > word.length && boundedDamerauDistance(word, tok.slice(0, word.length), maxDist) <= maxDist) return true;
      return false;
    });
  });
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

/**
 * Bounded optimal string alignment (Damerau-Levenshtein) distance.
 * Adjacent transpositions (`satlo` <-> `salto`) count as 1 edit; returns `maxDist + 1` on early exit.
 */
function boundedDamerauDistance(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  const n = a.length;
  const m = b.length;
  if (Math.abs(n - m) > maxDist) return maxDist + 1;
  if (n === 0) return m <= maxDist ? m : maxDist + 1;
  if (m === 0) return n <= maxDist ? n : maxDist + 1;

  let prev2 = new Array<number>(m + 1).fill(0);
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  let curr = new Array<number>(m + 1).fill(0);

  for (let i = 1; i <= n; i += 1) {
    curr[0] = i;
    let rowMin = i;
    const ai = a[i - 1];
    for (let j = 1; j <= m; j += 1) {
      const bj = b[j - 1];
      const cost = ai === bj ? 0 : 1;
      let val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && ai === b[j - 2] && a[i - 2] === bj) {
        val = Math.min(val, prev2[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev2;
    prev2 = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[m] <= maxDist ? prev[m] : maxDist + 1;
}

/** True when `query` is an ordered subsequence of `target` sharing the same first character (min 3 chars). */
function isSubsequenceMatch(query: string, target: string): boolean {
  if (query.length < 3 || target.length < query.length || query[0] !== target[0]) return false;
  let qi = 0;
  for (let ti = 0; ti < target.length && qi < query.length; ti += 1) {
    if (target[ti] === query[qi]) qi += 1;
  }
  return qi === query.length;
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

  const strictScored: Array<{ item: T; score: number }> = [];
  const partialScored: Array<{ item: T; score: number; matchedCount: number }> = [];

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
    let matchedCount = 0;
    const maxDist = (len: number) => (len >= 7 ? 2 : len >= 4 ? 1 : 0);

    for (const qt of qTokens) {
      let best = 0;
      const qtMaxDist = maxDist(qt.length);
      for (const it of itemTokens) {
        if (it === qt) {
          best = Math.max(best, 14);
        } else if (it.startsWith(qt)) {
          best = Math.max(best, 10);
        } else if (it.includes(qt)) {
          best = Math.max(best, 7);
        } else {
          if (qtMaxDist > 0 && it.length >= 4) {
            const dist = boundedDamerauDistance(qt, it, qtMaxDist);
            if (dist <= qtMaxDist) {
              best = Math.max(best, dist === 1 ? 6 : 4);
            }
          }
          if (qt.length >= 4 && it.length > qt.length) {
            const pMax = qt.length >= 7 ? 2 : 1;
            const d1 = boundedDamerauDistance(qt, it.slice(0, qt.length), pMax);
            const d2 = boundedDamerauDistance(qt, it.slice(0, qt.length + 1), pMax);
            const pDist = Math.min(d1, d2);
            if (pDist <= pMax) {
              best = Math.max(best, pDist === 1 ? 5 : 3);
            }
          }
          if (best < 3 && qt.length >= 3 && isSubsequenceMatch(qt, it)) {
            best = Math.max(best, 3);
          }
        }
      }
      if (best < 10 && qt.length >= 3) {
        for (const [key, canonical] of SYNONYM_ENTRIES) {
          if (!itemTokens.includes(canonical)) continue;
          if (key.startsWith(qt)) {
            best = Math.max(best, 10);
            break;
          }
          if (qt.length >= 4 && boundedDamerauDistance(qt, key, 1) <= 1) {
            best = Math.max(best, 8);
          }
        }
      }
      if (best > 0) {
        matchedCount += 1;
        tokenScore += best;
      }
    }

    if (qTokens.length > 0 && matchedCount === 0) continue;
    const matchedAll = matchedCount === qTokens.length;
    if (!matchedAll && qTokens.length < 2) continue;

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

    if (matchedAll) {
      strictScored.push({ item, score });
    } else {
      partialScored.push({ item, score, matchedCount });
    }
  }

  if (strictScored.length > 0) {
    strictScored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.item.recency !== b.item.recency) return a.item.recency < b.item.recency ? 1 : -1;
      return a.item.label.localeCompare(b.item.label);
    });
    return strictScored.slice(0, limit).map((entry) => entry.item);
  }

  partialScored.sort((a, b) => {
    if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
    if (b.score !== a.score) return b.score - a.score;
    if (a.item.recency !== b.item.recency) return a.item.recency < b.item.recency ? 1 : -1;
    return a.item.label.localeCompare(b.item.label);
  });
  return partialScored.slice(0, limit).map((entry) => entry.item);
}
