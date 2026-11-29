import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'data');

const MAG_FILES = [
  { file: 'MAG_documentation/mag-cop-floor.md', apparatus: 'FX', order: 'IT_EN' },
  { file: 'MAG_documentation/mag-cop-pommel-horse.md', apparatus: 'PH', order: 'IT_EN' },
  { file: 'MAG_documentation/mag-cop-rings.md', apparatus: 'SR', order: 'IT_EN' },
  { file: 'MAG_documentation/mag-cop-vault.md', apparatus: 'VT', order: 'IT_EN' },
  { file: 'MAG_documentation/mag-cop-parallel-bars.md', apparatus: 'PB', order: 'IT_EN' },
  { file: 'MAG_documentation/mag-cop-horizontal-bar.md', apparatus: 'HB', order: 'IT_EN' },
];

const WAG_FILES = [
  { file: 'WAG_documentation/wag-cop-vault.md', apparatus: 'VT', order: 'EN_IT' },
  { file: 'WAG_documentation/wag-cop-uneven-bars.md', apparatus: 'UB', order: 'EN_IT' },
  { fileURLToPathPrefix: 'WAG_documentation/wag-cop-balance-beam.md', file: 'WAG_documentation/wag-cop-balance-beam.md', apparatus: 'BB', order: 'EN_IT' },
  { file: 'WAG_documentation/wag-cop-floor.md', apparatus: 'FX', order: 'EN_IT' },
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
  const m = cleaned.match(/^([A-J])\s*\(\s*([0-9]+[.,][0-9]+)\s*\)$/i);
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

function deriveCopMeta({ discipline, apparatus, elementGroup, nameEn, nameIt, isDismount }) {
  const text = `${nameEn} ${nameIt}`.toLowerCase();
  const meta = {};

  if (apparatus === 'VT') {
    meta.category = 'ACRO';
    meta.vaultGroup = elementGroup;
    meta.isSalto = true;
  } else if (isDismount) {
    meta.category = 'DISMOUNT';
  } else if (discipline === 'WAG' && apparatus === 'BB') {
    meta.category = elementGroup <= 3 ? 'DANCE' : 'ACRO';
  } else if (discipline === 'WAG' && apparatus === 'FX') {
    meta.category = elementGroup <= 2 ? 'DANCE' : 'ACRO';
  } else if (discipline === 'MAG' && apparatus === 'FX') {
    meta.category = elementGroup === 1 ? 'NON_ACRO' : 'ACRO';
  } else if (discipline === 'MAG' && apparatus === 'SR') {
    meta.category = elementGroup === 2 || elementGroup === 3 ? 'STRENGTH' : 'SWING';
  } else if (discipline === 'WAG' && apparatus === 'UB') {
    meta.category = elementGroup === 5 ? 'FLIGHT' : 'SWING';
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
    if (/(hb to.*lb|sso? allo si|high bar to low bar|pak salto|bail|ezhova)/i.test(text)) {
      meta.isFlight = true;
      meta.flightDirection = 'HB_TO_LB';
    } else if (/(lb to.*hb|si allo ss|low bar to high bar|shaposhnikova|komova|maloney|chow|van leeuwen|ray|seitz)/i.test(text)) {
      meta.isFlight = true;
      meta.flightDirection = 'LB_TO_HB';
    } else if (elementGroup === 5 || /(flight|volo|tkatchev|jaeger|gienger|deltchev|hindorff|markelov|ricna|church|nabieva|downie|biles)/i.test(text)) {
      meta.isFlight = true;
      meta.flightDirection = 'SAME_BAR';
    }
    if (!meta.isFlight && !isDismount && /(l-grip|eagle|reverse grip|mixed grip|presa|impugnatura)/i.test(text)) {
      meta.isGripChange = true;
      meta.isGripOrCloseCircle360 = true;
    }
    if (!meta.isFlight && !isDismount && /(360°|1\/1|540°|720°|pirouette|piroetta|turn|giro)/i.test(text)) {
      meta.isNonFlightTurn360 = true;
      meta.isGripOrCloseCircle360 = true;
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
  if (discipline === 'WAG' && (apparatus === 'BB' || apparatus === 'FX')) {
    if (meta.category === 'DANCE' && /(180°|split|switch|straddle|stag|ring|leap|jump|hop|salto ginnico|enjambé|spaccata)/i.test(text)) {
      meta.isSplit180 = true;
    }
    if (meta.category === 'DANCE' && /(360°|720°|1080°|1\/1|2\/1|3\/1|turn|giro)/i.test(text)) {
      meta.isTurn360 = true;
    }
  }

  return meta;
}

function parseMarkdownFile(discipline, entry) {
  const abs = path.join(ROOT, entry.file);
  const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
  const rows = [];
  let inElementTable = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('|')) {
      inElementTable = false;
      continue;
    }
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 5) continue;

    // Header row detection
    if (/^(Codice|N\.\s*FIG)/i.test(cells[0])) {
      inElementTable = true;
      continue;
    }
    // Separator row
    if (/^[-:\s]+$/.test(cells[0])) continue;
    if (!inElementTable) continue;

    const codeNumber = cleanLatexAndMarkdown(cells[0]);
    const elementGroup = parseElementGroup(cells[1]);
    const { difficultyLetter, difficultyValue } = parseDifficulty(cells[2], entry.apparatus, entry.file, i + 1);
    const nameIt = cleanLatexAndMarkdown(entry.order === 'IT_EN' ? cells[3] : cells[4]);
    const nameEn = cleanLatexAndMarkdown(entry.order === 'IT_EN' ? cells[4] : cells[3]);
    const notesRaw = cells[5] ?? '';

    if (!codeNumber || !nameEn || !nameIt) {
      throw new Error(`Empty required field at ${entry.file}:${i + 1}`);
    }
    for (const field of [codeNumber, nameEn, nameIt]) {
      if (/\$|\\frac|\\text|\^\s*\\circ/.test(field)) {
        throw new Error(`Unconverted LaTeX in "${field}" at ${entry.file}:${i + 1}`);
      }
    }

    const eponym = extractEponym(notesRaw, nameEn, nameIt, discipline);
    const isDismount =
      (discipline === 'MAG' && entry.apparatus !== 'FX' && entry.apparatus !== 'VT' && elementGroup === 4) ||
      (discipline === 'WAG' && (entry.apparatus === 'UB' || entry.apparatus === 'BB') && elementGroup === 6) ||
      /\b(dismount|in uscita)\b/i.test(`${nameEn} ${nameIt}`);

    const copMeta = deriveCopMeta({
      discipline,
      apparatus: entry.apparatus,
      elementGroup,
      nameEn,
      nameIt,
      isDismount,
    });

    const hasLanding =
      entry.apparatus === 'VT' ||
      isDismount ||
      (discipline === 'MAG' && entry.apparatus === 'FX' && elementGroup >= 2) ||
      (discipline === 'WAG' && entry.apparatus === 'FX' && copMeta.category === 'ACRO');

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
      shorthandSvgPath: null,
      copMeta,
    });
  }
  return rows;
}

function buildCatalog(discipline, files) {
  const all = [];
  const seenIds = new Set();
  for (const entry of files) {
    const parsed = parseMarkdownFile(discipline, entry);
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
  console.log(`Built CoP catalogs: ${mag.length} MAG -> ${path.relative(ROOT, magPath)}, ${wag.length} WAG -> ${path.relative(ROOT, wagPath)}.`);
}
