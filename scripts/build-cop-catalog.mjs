import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'data');
const MEDIA_ROOT = path.join(ROOT, 'public', 'cop-media');

function indexMediaDir(kind, discipline) {
  const disc = discipline.toLowerCase();
  const baseDir = path.join(MEDIA_ROOT, kind, disc);
  const byApparatus = new Map();
  if (!fs.existsSync(baseDir)) return byApparatus;
  for (const apEntry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    if (!apEntry.isDirectory()) continue;
    const ap = apEntry.name.toUpperCase();
    const files = fs.readdirSync(path.join(baseDir, apEntry.name));
    byApparatus.set(ap, new Set(files));
  }
  return byApparatus;
}

function resolveMediaPath(mediaIndex, kind, discipline, apparatus, elementGroup, codeNumber, difficultyLetter) {
  const files = mediaIndex.get(apparatus);
  if (!files || !files.size) return null;
  const disc = discipline.toLowerCase();

  let candidates = [];
  if (discipline === 'MAG') {
    if (apparatus === 'VT' && /^\d+$/.test(codeNumber.trim())) {
      const stem = `VT_GR${elementGroup}_${codeNumber.trim()}`;
      candidates = [`${stem}.svg`, `${stem}_v2.svg`, `${stem}_v1.svg`];
    } else {
      const numPart = (codeNumber.split('.')[1] ?? '').trim();
      if (numPart) {
        const stem = apparatus === 'VT'
          ? `VT_GR${elementGroup}_${elementGroup}${numPart.padStart(2, '0')}`
          : `${apparatus}_GR${elementGroup}_${numPart.padStart(3, '0')}`;
        candidates = [`${stem}.svg`, `${stem}_v2.svg`, `${stem}_v1.svg`];
      }
    }
  } else {
    if (apparatus === 'VT') {
      candidates = [`VT_${codeNumber}.webp`, `VT_${codeNumber}.png`, `VT_${codeNumber}.svg`];
    } else if (difficultyLetter) {
      candidates = [
        `${apparatus}_${codeNumber}_${difficultyLetter}.webp`,
        `${apparatus}_${codeNumber}_${difficultyLetter}.png`,
        `${apparatus}_${codeNumber}_${difficultyLetter}.svg`,
      ];
    }
  }

  for (const name of candidates) {
    if (files.has(name)) {
      return `./cop-media/${kind}/${disc}/${apparatus}/${name}`;
    }
  }

  if (discipline === 'WAG' && apparatus !== 'VT') {
    const prefix = `${apparatus}_${codeNumber}_`;
    for (const file of files) {
      if (file.startsWith(prefix)) {
        return `./cop-media/${kind}/${disc}/${apparatus}/${file}`;
      }
    }
  }

  return null;
}

const MAG_FILES = [
  { file: 'MAG_documentation/MAG_all_skills/mag_floor_exercise_skills_2025_2028.md', apparatus: 'FX', order: 'EN_IT' },
  { file: 'MAG_documentation/MAG_all_skills/mag_pommel_horse_skills_2025_2028.md', apparatus: 'PH', order: 'EN_IT' },
  { file: 'MAG_documentation/MAG_all_skills/mag_rings_skills_2025_2028.md', apparatus: 'SR', order: 'EN_IT' },
  { file: 'MAG_documentation/MAG_all_skills/mag_vault_skills_2025_2028.md', apparatus: 'VT', order: 'EN_IT' },
  { file: 'MAG_documentation/MAG_all_skills/mag_parallel_bars_skills_2025_2028.md', apparatus: 'PB', order: 'EN_IT' },
  { file: 'MAG_documentation/MAG_all_skills/mag_horizontal_bar_skills_2025_2028.md', apparatus: 'HB', order: 'EN_IT' },
];

const WAG_FILES = [
  { file: 'WAG_documentation/WAG_all_skills/wag_vault_skills_2025_2028.md', apparatus: 'VT', order: 'EN_IT' },
  { file: 'WAG_documentation/WAG_all_skills/wag_uneven_bars_skills_2025_2028.md', apparatus: 'UB', order: 'EN_IT' },
  { file: 'WAG_documentation/WAG_all_skills/wag_balance_beam_skills_2025_2028.md', apparatus: 'BB', order: 'EN_IT' },
  { file: 'WAG_documentation/WAG_all_skills/wag_floor_exercise_skills_2025_2028.md', apparatus: 'FX', order: 'EN_IT' },
];

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const ROMAN_MAP = new Map([['I', 1], ['II', 2], ['III', 3], ['IV', 4], ['V', 5], ['VI', 6]]);

const NON_EPONYM_NOTES = new Set([
  'forza / hold',
  'salto base',
  'planche',
  'switch leap',
  'double layout',
  'pak salto',
  'uscita',
  'dismount',
  'salto avanti',
  'salto dietro',
]);

function cleanLatexAndMarkdown(raw) {
  let s = raw.trim();
  // Strip bold/italic markdown wrappers
  s = s.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1');
  // Replace common LaTeX fractions & degrees
  s = s
    .replace(/\$?\s*1\s*\\frac\{1\}\{2\}\s*\$?/g, '1½')
    .replace(/\$?\s*2\s*\\frac\{1\}\{2\}\s*\$?/g, '2½')
    .replace(/\$?\s*3\s*\\frac\{1\}\{2\}\s*\$?/g, '3½')
    .replace(/\$?\s*1\s*\\frac\{1\}\{4\}\s*\$?/g, '1¼')
    .replace(/\$?\s*\\frac\{1\}\{2\}\s*\$?/g, '1/2')
    .replace(/\$?\s*\\frac\{3\}\{2\}\s*\$?/g, '3/2')
    .replace(/\$?\s*([><]?\d+(?:[.,/]\d+)?)\s*\^\\circ\s*\$?/g, '$1°')
    .replace(/\$?\s*(\d+)\s*\\text\{\s*s\s*\}\s*\$?/g, '$1s')
    .replace(/\\to\b/g, '→')
    .replace(/\\ge\b/g, '≥')
    .replace(/\\le\b/g, '≤')
    .replace(/\(2"\)/g, '(2s)')
    .replace(/\$/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

function parseElementGroup(cell) {
  const cleaned = cleanLatexAndMarkdown(cell).replace(/^EG\s+/i, '').replace(/^Gr\.\s*/i, '').trim();
  if (/^[1-6]$/.test(cleaned)) return Number(cleaned);
  const roman = ROMAN_MAP.get(cleaned.toUpperCase());
  if (roman) return roman;
  throw new Error(`Invalid element group: "${cell}"`);
}

function parseDifficulty(cell, apparatus, file, lineNo) {
  const cleaned = cleanLatexAndMarkdown(cell);
  if (apparatus === 'VT') {
    const val = Number(cleaned.replace(',', '.'));
    if (!Number.isFinite(val) || val < 1.0 || val > 7.5) {
      throw new Error(`Invalid VT difficulty "${cell}" at ${file}:${lineNo}`);
    }
    return { difficultyLetter: undefined, difficultyValue: Math.round(val * 100) / 100 };
  }
  const m = cleaned.match(/^([A-J])\s*\(\s*([0-9]+[.,][0-9]+)\s*\)/i);
  if (!m) {
    throw new Error(`Invalid non-VT difficulty "${cell}" at ${file}:${lineNo}`);
  }
  const letter = m[1].toUpperCase();
  const val = Math.round(Number(m[2].replace(',', '.')) * 100) / 100;
  const expected = Math.round((LETTERS.indexOf(letter) + 1) * 0.1 * 100) / 100;
  if (Math.abs(val - expected) > 0.001) {
    throw new Error(`Difficulty mismatch ${letter} vs ${val} at ${file}:${lineNo}`);
  }
  return { difficultyLetter: letter, difficultyValue: val };
}

function extractEponym(notesRaw, nameEn, nameIt, discipline) {
  const cleaned = cleanLatexAndMarkdown(notesRaw);
  if (!cleaned) return undefined;

  if (discipline === 'WAG' || cleaned.length <= 42) {
    // Strip trailing parenthetical explanations like "(Difficoltà massima)"
    const candidate = cleaned.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const lower = candidate.toLowerCase();
    if (!candidate || NON_EPONYM_NOTES.has(lower)) return undefined;
    if (/^(?:elemento|uscita|salto|giro|tenuta|volo|difficoltà|massimo|base)/i.test(candidate)) return undefined;
    if (/\d\.\d|0,\d|p\.\s*EG/i.test(candidate)) return undefined;
    return candidate;
  }

  // MAG PH/SR/VT/PB/HB: eponyms appear as "*Name*: description" or "(*Name*)"
  const prefixMatch = notesRaw.match(/^\s*\*([^*:]+)\*\s*:/);
  if (prefixMatch) {
    const ep = cleanLatexAndMarkdown(prefixMatch[1]);
    if (ep && !NON_EPONYM_NOTES.has(ep.toLowerCase())) return ep;
  }
  const parenMatch = notesRaw.match(/\(\s*\*([^*)]+)\*\s*\)/);
  if (parenMatch) {
    const ep = cleanLatexAndMarkdown(parenMatch[1]);
    if (ep && !NON_EPONYM_NOTES.has(ep.toLowerCase())) return ep;
  }

  // Check if nameEn is a proper eponym (single/short title-cased name not starting with generic verb)
  if (/^[A-Z][a-zA-Z'’-]+(?:\s+(?:[A-Z][a-zA-Z'’-]+|[0-9]+|I+))?$/.test(nameEn) && !/^(Planche|Manna|Kip|Swing|Giant|Salto|Scale|Cross|L-sit|V-sit)/i.test(nameEn)) {
    return nameEn;
  }
  void nameIt;
  return undefined;
}

function deriveCopMeta({ discipline, apparatus, elementGroup, codeNumber, nameEn, nameIt, eponym, notesRaw, isDismount }) {
  const text = `${nameEn} ${nameIt} ${eponym ?? ''} ${notesRaw ?? ''}`.toLowerCase();
  const meta = {};

  if (apparatus === 'VT') {
    meta.category = 'ACRO';
    meta.vaultGroup = elementGroup;
    meta.isSalto = true;
  } else if (isDismount) {
    meta.category = 'DISMOUNT';
  } else if (discipline === 'WAG' && apparatus === 'BB') {
    if (elementGroup === 1) {
      meta.category = /(handstand|hdst|cartwheel|walkover|round-off|flic-flac|handspring|salto|roll|planche|headstand|chest stand|neck stand|verticale|ruota|ribaltata|rondata)/i.test(text)
        ? 'ACRO'
        : 'DANCE';
    } else {
      meta.category = elementGroup <= 3 ? 'DANCE' : 'ACRO';
    }
  } else if (discipline === 'WAG' && apparatus === 'FX') {
    meta.category = elementGroup <= 2 ? 'DANCE' : 'ACRO';
  } else if (discipline === 'MAG' && apparatus === 'FX') {
    meta.category = elementGroup === 1 ? 'NON_ACRO' : 'ACRO';
  } else if (discipline === 'MAG' && apparatus === 'SR') {
    meta.category = elementGroup === 2 || elementGroup === 3 ? 'STRENGTH' : 'SWING';
  } else if (discipline === 'WAG' && apparatus === 'UB') {
    meta.category = 'SWING';
  } else {
    meta.category = 'SWING';
  }

  // Direction
  if (discipline === 'MAG' && apparatus === 'FX') {
    if (elementGroup === 2) meta.direction = 'FWD';
    else if (elementGroup === 3) meta.direction = 'BWD';
  }
  if (!meta.direction) {
    if (/\b(forward|fwd|avanti|arabian|front)\b/i.test(text)) meta.direction = 'FWD';
    else if (/\b(backward|bwd|back|indietro|dietro|tsukahara|yurchenko|flic|handspring back)\b/i.test(text)) meta.direction = 'BWD';
    else if (/\b(sideward|side|laterale|aerial walkover side)\b/i.test(text)) meta.direction = 'SIDE';
  }

  // Strength/hold (MAG SR EG II & III, MAG PB holds)
  if (discipline === 'MAG' && apparatus === 'SR' && (elementGroup === 2 || elementGroup === 3)) {
    meta.isStrengthHold = true;
  } else if (discipline === 'MAG' && apparatus === 'PB' && /(squadra|l-sit|v-sit|planche|arresto|2s|forza|strength|hold)/i.test(text)) {
    meta.isStrengthHold = true;
  }

  // Flight & direction (WAG UB, WAG BB, MAG HB)
  if (discipline === 'WAG' && apparatus === 'UB') {
    if (/(hb[\s-]to[\s-].*lb|sso? allo si|high bar to low bar|pak\b|bail|ezhova|to hang on lb|to clear support on lb)/i.test(text)) {
      meta.isFlight = true;
      meta.flightDirection = 'HB_TO_LB';
    } else if (/(lb[\s-]to[\s-].*hb|si allo ss|low bar to high bar|shaposhnikova|komova|maloney|chow|van leeuwen|ray|seitz|to hang on hb)/i.test(text)) {
      meta.isFlight = true;
      meta.flightDirection = 'LB_TO_HB';
    } else if (/(flight|volo|tkatchev|jaeger|gienger|deltchev|hindorff|markelov|ricna|church|nabieva|downie|biles|counter|hecht|salto|release|over hb|over lb)/i.test(text)) {
      meta.isFlight = true;
      meta.flightDirection = 'SAME_BAR';
    }
    if (meta.isFlight && !isDismount) {
      meta.category = 'FLIGHT';
    }
    const isCast = /^2\.\d01$/.test(codeNumber ?? '') || /\bcast\b/i.test(nameEn);
    if (!meta.isFlight && !isDismount && elementGroup !== 1 && !isCast &&
        /\b(l-grip|eagle|reverse grip|mixed grip|mixed l|presa inversa|presa cubitale|presa mista)\b/i.test(text)) {
      meta.isGripChange = true;
      meta.isGripOrCloseCircle360 = true;
    }
    if (!meta.isFlight && !isDismount && elementGroup !== 1 &&
        /(360°|540°|720°|1\/1|1½|1 1\/2|3\/2|2\/1|pirouette|piroetta)/i.test(text)) {
      meta.isNonFlightTurn360 = true;
    }
  } else if (discipline === 'WAG' && apparatus === 'BB') {
    if (elementGroup === 5 || (isDismount && /salto|round-off|handspring/i.test(text))) {
      meta.isFlight = true;
    } else if (elementGroup === 4) {
      meta.isFlight = false;
    }
  } else if (discipline === 'MAG' && apparatus === 'HB') {
    if (elementGroup === 2) meta.isFlight = true;
  }

  // Salto, twists & multiple saltos
  if (/(salto|tsukahara|yurchenko|kovacs|gaylord|tkachev|double layout|double tucked|double piked|whip|thomas)/i.test(text) && !/handspring only/i.test(text)) {
    meta.isSalto = true;
  }
  if (/(double salto|doppio salto|triple salto|triplo salto|double layout|double tucked|double piked|kovacs|cassina|kolman|pegan|gaylord|chuso|biles ii)/i.test(text)) {
    meta.isMultipleSalto = true;
    meta.isSalto = true;
  }
  if (/(360°|540°|720°|900°|1080°|1260°|1440°|1\/1|1½|2\/1|2½|3\/1|3½|4\/1|full twist|double twist|triple twist|avvitamento completo|avvitamenti)/i.test(text)) {
    meta.hasFullTwistOrMore = true;
  }
  if (/(720°|900°|1080°|1260°|1440°|2\/1|2½|3\/1|3½|4\/1|double twist|triple twist|doppio avvitamento|triplo avvitamento|2 avvitamenti|3 avvitamenti)/i.test(text)) {
    meta.hasDoubleTwistOrMore = true;
  }

  // Dance requirements (WAG BB & FX)
  if (discipline === 'WAG' && apparatus === 'BB') {
    if (meta.category === 'DANCE' && elementGroup <= 2 && /(180°|split|switch|straddle|stag|ring|spaccata|enjambé)/i.test(text)) {
      meta.isSplit180 = true;
    }
    if (elementGroup === 3) {
      meta.isTurn360 = true;
    }
  } else if (discipline === 'WAG' && apparatus === 'FX') {
    if (meta.category === 'DANCE' && elementGroup === 1 && /(180°|split|switch|straddle|stag|ring|spaccata|enjambé)/i.test(text)) {
      meta.isSplit180 = true;
    }
    if (elementGroup === 2) {
      meta.isTurn360 = true;
    }
  }

  return meta;
}

function parseMarkdownFile(discipline, entry, skillMedia, shorthandMedia) {
  const abs = path.join(ROOT, entry.file);
  const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
  const rows = [];
  let inElementTable = false;
  let tableFormat = 'COP_DOC';
  let currentGroup = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const groupMatch = line.match(/^##\s+(?:Element\s+)?Group\s+([IVX]+|[1-6])(?:\.000)?\b/i);
    if (groupMatch) {
      const g = groupMatch[1].toUpperCase();
      currentGroup = /^[1-6]$/.test(g) ? Number(g) : (ROMAN_MAP.get(g) ?? 0);
      inElementTable = false;
      continue;
    }
    if (!line.startsWith('|')) {
      inElementTable = false;
      continue;
    }
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 5) continue;

    // Header row detection
    if (/^(Codice|N\.\s*FIG)/i.test(cells[0])) {
      inElementTable = true;
      tableFormat = 'COP_DOC';
      continue;
    }
    if (/^(Code|Number)/i.test(cells[0])) {
      inElementTable = true;
      tableFormat = 'ALL_SKILLS';
      continue;
    }
    // Separator row
    if (/^[-:\s]+$/.test(cells[0])) continue;
    if (!inElementTable) continue;

    const codeNumber = cleanLatexAndMarkdown(cells[0]);
    const isAllSkills = tableFormat === 'ALL_SKILLS';
    const elementGroup = isAllSkills
      ? (entry.apparatus === 'VT' && /^\d+$/.test(codeNumber)
        ? Number(codeNumber[0])
        : (currentGroup || parseElementGroup(codeNumber.split('.')[0])))
      : parseElementGroup(cells[1]);
    const diffCell = isAllSkills ? cells[1] : cells[2];
    const { difficultyLetter, difficultyValue } = parseDifficulty(diffCell, entry.apparatus, entry.file, i + 1);
    const nameIt = cleanLatexAndMarkdown(entry.order === 'IT_EN' ? cells[3] : cells[4]);
    const nameEn = cleanLatexAndMarkdown(entry.order === 'IT_EN' ? cells[4] : cells[3]);
    const notesRaw = cells[5] ?? '';
    const namedRaw = isAllSkills ? cleanLatexAndMarkdown(cells[2]) : '';

    if (!codeNumber || !nameEn || !nameIt) {
      throw new Error(`Empty required field at ${entry.file}:${i + 1}`);
    }
    for (const field of [codeNumber, nameEn, nameIt]) {
      if (/\$|\\frac|\\text|\^\s*\\circ/.test(field)) {
        throw new Error(`Unconverted LaTeX in "${field}" at ${entry.file}:${i + 1}`);
      }
    }

    const eponym = isAllSkills
      ? (namedRaw && namedRaw !== '—' && namedRaw !== '-' ? namedRaw : undefined)
      : extractEponym(notesRaw, nameEn, nameIt, discipline);
    const isDismount =
      (discipline === 'MAG' && entry.apparatus !== 'FX' && entry.apparatus !== 'VT' && elementGroup === 4) ||
      (discipline === 'WAG' && (entry.apparatus === 'UB' || entry.apparatus === 'BB') && elementGroup === 6) ||
      /\b(dismount|in uscita)\b/i.test(`${nameEn} ${nameIt}`);

    const copMeta = deriveCopMeta({
      discipline,
      apparatus: entry.apparatus,
      elementGroup,
      codeNumber,
      nameEn,
      nameIt,
      eponym,
      notesRaw,
      isDismount,
    });

    const hasLanding =
      entry.apparatus === 'VT' ||
      isDismount ||
      (discipline === 'MAG' && entry.apparatus === 'FX' && elementGroup >= 2) ||
      (discipline === 'WAG' && entry.apparatus === 'FX' && copMeta.category === 'ACRO');

    const skillImagePath = resolveMediaPath(
      skillMedia,
      'skills',
      discipline,
      entry.apparatus,
      elementGroup,
      codeNumber,
      difficultyLetter,
    );
    const shorthandSvgPath = resolveMediaPath(
      shorthandMedia,
      'shorthands',
      discipline,
      entry.apparatus,
      elementGroup,
      codeNumber,
      difficultyLetter,
    );

    rows.push({
      id: `cop-${discipline.toLowerCase()}-${entry.apparatus}-${codeNumber}`,
      source: 'COP_2025_2028',
      discipline,
      apparatus: entry.apparatus,
      codeNumber,
      elementGroup,
      nameEn,
      nameIt,
      ...(eponym ? { eponym } : {}),
      ...(difficultyLetter ? { difficultyLetter } : {}),
      difficultyValue,
      isDismount,
      hasLanding,
      shorthandSvgPath,
      skillImagePath,
      copMeta,
    });
  }
  return rows;
}

function buildCatalog(discipline, files) {
  const skillMedia = indexMediaDir('skills', discipline);
  const shorthandMedia = indexMediaDir('shorthands', discipline);
  const all = [];
  const seenIds = new Set();
  for (const entry of files) {
    const parsed = parseMarkdownFile(discipline, entry, skillMedia, shorthandMedia);
    if (!parsed.length) throw new Error(`Parsed 0 rows from ${entry.file}`);
    for (const row of parsed) {
      if (seenIds.has(row.id)) throw new Error(`Duplicate id "${row.id}" in ${entry.file}`);
      seenIds.add(row.id);
      all.push(row);
    }
  }
  return all;
}

const isCheck = process.argv.includes('--check');
const mag = buildCatalog('MAG', MAG_FILES);
const wag = buildCatalog('WAG', WAG_FILES);

const magPath = path.join(OUT_DIR, 'cop-mag-2025.json');
const wagPath = path.join(OUT_DIR, 'cop-wag-2025.json');
const magJson = `${JSON.stringify(mag, null, 2)}\n`;
const wagJson = `${JSON.stringify(wag, null, 2)}\n`;

if (isCheck) {
  if (!fs.existsSync(magPath) || !fs.existsSync(wagPath)) {
    console.error('Missing generated CoP JSON files. Run `npm run cop:build` first.');
    process.exit(1);
  }
  const actualMag = fs.readFileSync(magPath, 'utf8');
  const actualWag = fs.readFileSync(wagPath, 'utf8');
  if (actualMag !== magJson || actualWag !== wagJson) {
    console.error('CoP JSON catalogs are out of date. Run `npm run cop:build`.');
    process.exit(1);
  }
  console.log(`CoP catalog check OK: ${mag.length} MAG, ${wag.length} WAG (${mag.length + wag.length} total).`);
} else {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(magPath, magJson, 'utf8');
  fs.writeFileSync(wagPath, wagJson, 'utf8');
  const magSkills = mag.filter((s) => s.skillImagePath).length;
  const magShorts = mag.filter((s) => s.shorthandSvgPath).length;
  const wagSkills = wag.filter((s) => s.skillImagePath).length;
  const wagShorts = wag.filter((s) => s.shorthandSvgPath).length;
  console.log(`Built CoP catalogs: ${mag.length} MAG (${magSkills} skill images, ${magShorts} shorthands) -> ${path.relative(ROOT, magPath)}, ${wag.length} WAG (${wagSkills} skill images, ${wagShorts} shorthands) -> ${path.relative(ROOT, wagPath)}.`);
}
