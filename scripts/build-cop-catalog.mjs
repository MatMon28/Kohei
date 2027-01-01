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

const MAG_FX_BALANCE_SCALES = new Set(['I.61', 'I.62']);
const MAG_FX_MULTI_SALTOS = new Set([
  'II.16', 'II.17', 'II.36', 'II.42', 'II.46', 'II.48',
  'III.3', 'III.4', 'III.5', 'III.6', 'III.10', 'III.11', 'III.12', 'III.16', 'III.18',
  'III.24', 'III.29', 'III.30', 'III.35', 'III.36', 'III.41', 'III.42', 'III.48',
  'III.54', 'III.60', 'III.66', 'III.72',
]);
const MAG_FX_EG4_FWD = new Set(['IV.2', 'IV.3', 'IV.4', 'IV.5', 'IV.6', 'IV.12']);
const MAG_FX_EG4_BWD = new Set(['IV.8', 'IV.9', 'IV.10', 'IV.11', 'IV.14', 'IV.22', 'IV.24']);
const MAG_FX_JUNIOR_PROHIBITED = new Set(['III.18', 'III.24']);

const MAG_PH_REP_GROUPS = [
  ['PH_CROSS_TRAVEL_33', new Set(['III.33', 'III.34', 'III.35', 'III.39', 'III.40', 'III.41'])],
  ['PH_RUSSIAN_TOTAL', new Set(['II.85', 'II.91', 'II.92', 'II.93', 'II.97', 'II.103', 'II.104', 'II.105', 'II.110', 'II.111', 'II.112', 'II.113', 'IV.7', 'IV.8', 'IV.9'])],
  ['PH_RUSSIAN_END', new Set(['II.97', 'II.103', 'II.104', 'II.105', 'IV.7', 'IV.8', 'IV.9'])],
  ['PH_RUSSIAN_POMMEL', new Set(['II.110', 'II.111', 'II.112', 'II.113'])],
  ['PH_HANDSTAND', new Set(['I.15', 'I.20', 'I.22', 'I.39', 'II.51', 'II.52', 'II.54'])],
  ['PH_RUSSIAN_TRAVEL_33', new Set(['III.57', 'III.58', 'III.59', 'III.64', 'III.65', 'III.70'])],
  ['PH_TRAVEL_TONG_FEI', new Set(['III.57', 'III.58', 'III.59'])],
  ['PH_TRAVEL_WU_ROTH', new Set(['III.64', 'III.65', 'III.70'])],
  ['PH_SPINDLE_TRAVEL_33', new Set(['III.17', 'III.22', 'III.23', 'III.29'])],
  ['PH_TRAVEL_NIN_REYES', new Set(['III.22', 'III.23'])],
  ['PH_FULL_SPINDLE', new Set(['II.28', 'II.29', 'II.30', 'II.34', 'II.35', 'II.36'])],
  ['PH_BEZUGO_SOHN', new Set(['II.56', 'II.57', 'II.58', 'II.69', 'II.71'])],
  ['PH_FLAIR', new Set(['II.52', 'II.54', 'III.29'])],
  ['PH_BUSNARI', new Set(['II.54'])],
];

const MAG_SR_SWING_TO_HSTD = new Set(['I.74', 'I.75', 'I.81', 'I.86', 'I.87', 'I.88']);
const MAG_SR_FINAL_POSITION_GROUPS = [
  ['L_SIT', ['II.1', 'II.38', 'II.57', 'II.75', 'III.2', 'III.8', 'III.14']],
  ['V_SIT', ['II.2', 'II.22', 'III.3', 'III.9', 'III.15']],
  ['CROSS', ['II.15', 'II.23', 'II.39', 'II.52', 'II.58', 'II.63', 'II.64', 'II.94', 'II.124', 'III.4', 'III.16', 'III.17', 'III.22', 'III.27', 'III.33', 'III.39', 'III.40', 'III.45', 'III.57']],
  ['PLANCHE', ['II.9', 'II.19', 'II.70', 'II.88', 'II.101', 'II.118', 'II.137', 'III.46', 'III.56', 'III.58', 'III.68', 'III.70', 'III.82']],
  ['SWALLOW', ['II.10', 'II.65', 'II.71', 'II.72', 'II.89', 'II.95', 'II.107', 'II.125', 'II.132', 'III.47', 'III.59', 'III.71']],
  ['INV_CROSS', ['II.4', 'II.77', 'II.78', 'II.84', 'II.90', 'II.108', 'II.119', 'II.138', 'III.53', 'III.65', 'III.77']],
  ['INV_SWALLOW', ['II.11', 'II.60', 'II.66', 'II.120', 'III.42', 'III.60']],
  ['BACK_LEVER', ['II.7', 'II.50', 'II.51', 'II.56', 'II.62']],
  ['FRONT_LEVER', ['II.13']],
  ['HSTD_PRESS', ['II.25', 'II.26', 'II.27', 'II.28', 'II.130']],
];
const MAG_SR_FINAL_POSITION = new Map(
  MAG_SR_FINAL_POSITION_GROUPS.flatMap(([pos, codes]) => codes.map((code) => [code, pos])),
);
const MAG_SR_JUNIOR_PROHIBITED = new Set(['I.21', 'I.22', 'IV.36', 'IV.42']);

const MAG_VT_NON_SALTO = new Set([
  '201', '202', '203', '204', '205', '206',
  '301', '302', '303',
  '501', '502', '503', '513', '514', '515',
]);

const MAG_PB_REP_GROUPS = [
  ['PB_GIANT_HSTD', new Set(['III.21', 'III.22', 'III.29', 'III.30', 'III.42', 'III.46', 'III.48'])],
  ['PB_FELGE_HSTD', new Set(['III.106', 'III.107', 'III.108', 'III.114', 'III.119', 'III.120', 'III.130', 'III.131', 'III.137'])],
  ['PB_FRONT_UPRISE_HSTD', new Set(['I.5', 'I.6', 'I.11', 'I.12', 'I.15', 'I.17', 'I.18'])],
  ['PB_SALTO_EG1_ROLL_BWD_DBL', new Set(['I.24', 'I.30'])],
  ['PB_SALTO_EG1_ROLL_BWD_HALF', new Set(['I.34', 'I.35'])],
  ['PB_SALTO_EG1_54_FWD', new Set(['I.51', 'I.52'])],
  ['PB_SALTO_EG1_54_STRAD', new Set(['I.59', 'I.60'])],
  ['PB_SALTO_EG2_MORISUE', new Set(['II.47', 'II.48'])],
  ['PB_SALTO_EG2_54_STRAD', new Set(['II.101', 'II.106', 'II.107'])],
  ['PB_SALTO_EG2_DBL_FWD', new Set(['II.113', 'II.114'])],
  ['PB_SALTO_EG3_BELLE', new Set(['III.59', 'III.60'])],
  ['PB_SALTO_EG3_GIANT_HALF', new Set(['III.70', 'III.71', 'III.72', 'III.77', 'III.78', 'III.83'])],
  ['PB_SALTO_EG3_FELGE_ROLL_HALF', new Set(['III.122', 'III.123'])],
  ['PB_SALTO_EG3_FELGE_SALTO_BWD', new Set(['III.125', 'III.126'])],
];
const MAG_PB_JUNIOR_PROHIBITED = new Set([
  'I.24', 'I.30', 'I.34', 'I.35', 'I.51', 'I.52', 'I.54', 'I.59', 'I.60',
  'II.45', 'II.47', 'II.48', 'II.52', 'II.54', 'II.101', 'II.104', 'II.105', 'II.106', 'II.107', 'II.111', 'II.113', 'II.114', 'II.117', 'II.119',
  'III.10', 'III.59', 'III.60', 'III.66', 'III.69', 'III.70', 'III.71', 'III.72', 'III.77', 'III.78', 'III.83', 'III.122', 'III.123', 'III.125', 'III.126',
  'IV.48',
]);

const MAG_HB_REP_GROUPS = [
  ['HB_ADLER', new Set(['III.63', 'III.64', 'III.65', 'III.70', 'III.76'])],
  ['HB_GRIP_RYBALKO', new Set(['I.51', 'I.52'])],
  ['HB_GRIP_STALDER_RYBALKO', new Set(['III.40', 'III.41'])],
  ['HB_GRIP_GIANT_FWD_11', new Set(['I.14', 'I.15'])],
  ['HB_GRIP_QUINTERO', new Set(['III.106', 'III.107'])],
  ['HB_FLIGHT_TKATCHEV', new Set(['II.15', 'II.16', 'II.18', 'II.21', 'II.23', 'II.28', 'II.29', 'II.34', 'II.36'])],
  ['HB_FLIGHT_KOVACS', new Set(['II.88', 'II.89', 'II.90', 'II.95', 'II.96', 'II.102', 'II.108'])],
  ['HB_FLIGHT_GIENGER', new Set(['II.58', 'II.60'])],
  ['HB_FLIGHT_JAEGER', new Set(['II.39', 'II.40', 'II.41', 'II.42', 'II.48'])],
  ['HB_FLIGHT_MARKELOV', new Set(['II.3', 'II.6', 'II.9'])],
  ['HB_FLIGHT_GAYLORD', new Set(['II.65', 'II.66', 'II.72', 'II.78', 'II.84'])],
];
const MAG_HB_JUNIOR_PROHIBITED = new Set(['IV.6', 'IV.48', 'IV.54', 'IV.60']);

const WAG_VT_JUNIOR_PROHIBITED = new Set(['2.50', '4.62']);

const WAG_UB_ROOT_SKILL_GROUPS = [
  ['UB_CLEAR_HIP_FWD', ['2.104', '2.304', '2.404', '2.504']],
  ['UB_CLEAR_HIP_BWD', ['1.411', '2.105', '2.205', '2.305', '2.405', '2.505', '2.206', '2.306', '2.406', '2.506', '2.606', '2.706', '2.307', '2.407', '2.302', '6.209', '6.309', '6.409', '6.509', '6.609']],
  ['UB_STALDER_FWD', ['4.101', '4.401', '4.501', '4.103', '4.403', '4.503']],
  ['UB_STALDER_BWD', ['4.302', '4.402', '4.502', '4.602', '4.104', '4.304', '4.404', '4.504', '4.205', '4.305', '4.405', '4.505']],
  ['UB_INBAR_FWD', ['4.106', '4.406', '4.506', '5.101', '5.201', '5.301', '5.501']],
  ['UB_INBAR_BWD', ['4.107', '4.407', '4.507', '4.208', '4.308', '4.508', '4.608', '4.708', '5.202', '5.302', '5.402', '5.502', '5.303', '5.403']],
  ['UB_SOLE_FWD', ['5.105', '5.305', '5.405', '5.106', '5.306', '5.406']],
  ['UB_SOLE_BWD', ['5.108', '5.308', '5.408', '5.508', '5.409', '5.509', '5.410', '5.510', '5.610', '5.207', '5.307', '5.607', '6.101', '6.201', '6.301', '6.401']],
  ['UB_UNDERSWING_BWD', ['5.204', '5.304', '5.404']],
];
const WAG_UB_ROOT_SKILL = new Map(
  WAG_UB_ROOT_SKILL_GROUPS.flatMap(([root, codes]) => codes.map((code) => [code, root])),
);
const WAG_UB_REP_GROUPS = [
  ['UB_TKATCHEV_206', new Set(['2.506', '2.606', '2.706'])],
  ['UB_TKATCHEV_303', new Set(['3.403', '3.503'])],
  ['UB_TKATCHEV_402', new Set(['4.502', '4.602'])],
  ['UB_TKATCHEV_408', new Set(['4.608', '4.708'])],
  ['UB_TKATCHEV_510', new Set(['5.410', '5.510', '5.610'])],
  ['UB_JAEGER', new Set(['3.408', '3.508', '3.608', '3.708'])],
];
const WAG_UB_JUNIOR_PROHIBITED = new Set(['6.210', '6.310']);

const WAG_BB_WOLF_TURNS = new Set(['3.207', '3.307', '3.407', '3.507']);
const WAG_BB_NOT_ONE_LEG_TURN = new Set(['3.108', '3.208']);
const WAG_BB_HOLD_OR_HSTD = new Set([
  '1.210', '1.310', '1.111', '1.211', '1.311', '1.411', '1.212', '1.312',
  '1.313', '1.413', '1.513', '1.114', '1.314', '1.414',
  '4.102', '4.202', '4.103',
  '5.402', '5.502', '5.303', '5.403', '5.306',
]);
const WAG_BB_JUNIOR_PROHIBITED = new Set(['1.105', '1.305', '1.405']);
const WAG_BB_DANCE_MOUNTS = new Set([
  '1.101', '1.201', '1.401', '1.102', '1.302', '1.402', '1.204', '1.304', '1.105', '1.305', '1.405',
]);
const WAG_BB_DANCE_GR4 = new Set(['4.101', '4.102']);

const WAG_FX_WOLF_TURNS = new Set(['2.207', '2.307', '2.407', '2.507']);
const WAG_FX_NOT_ONE_LEG_TURN = new Set(['2.208']);
const WAG_FX_INDIRECT_PREP = new Set(['3.105', '3.205', '3.106', '3.107', '3.207']);
const WAG_FX_AERIALS = new Set(['4.103', '4.104']);
const WAG_FX_ARABIANS = new Set(['4.205', '4.505', '4.605', '4.805']);
const WAG_FX_JUNIOR_PROHIBITED = new Set(['4.105', '3.102']);

function collectRepGroups(code, defs) {
  const groups = [];
  for (const [label, set] of defs) {
    if (set.has(code)) groups.push(label);
  }
  return groups;
}

function deriveCopMeta({ discipline, apparatus, elementGroup, codeNumber, nameEn, nameIt, eponym, notesRaw, isDismount }) {
  const code = codeNumber.trim();
  const text = `${nameEn} ${nameIt} ${eponym ?? ''} ${notesRaw ?? ''}`.toLowerCase();
  const meta = {};
  const repGroups = [];

  if (apparatus === 'VT') {
    meta.category = 'ACRO';
    meta.vaultGroup = elementGroup;
    if (discipline === 'MAG') {
      meta.isSalto = !MAG_VT_NON_SALTO.has(code);
    } else if (elementGroup >= 2) {
      meta.isSalto = true;
    }
  } else if (isDismount) {
    meta.category = 'DISMOUNT';
  } else if (discipline === 'WAG' && apparatus === 'BB') {
    if (WAG_BB_DANCE_MOUNTS.has(code) || WAG_BB_DANCE_GR4.has(code)) {
      meta.category = 'DANCE';
    } else if (elementGroup === 1) {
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
    else if (elementGroup === 4) {
      if (MAG_FX_EG4_FWD.has(code)) meta.direction = 'FWD';
      else if (MAG_FX_EG4_BWD.has(code)) meta.direction = 'BWD';
    }
  } else if (discipline === 'WAG' && apparatus === 'VT') {
    if (elementGroup === 2 || elementGroup === 5) meta.direction = 'FWD';
    else if (elementGroup === 3 || elementGroup === 4) meta.direction = 'BWD';
  } else if (discipline === 'WAG' && apparatus === 'FX') {
    if (code === '4.105') meta.direction = 'SIDE';
    else if (WAG_FX_ARABIANS.has(code) || elementGroup === 4) meta.direction = 'FWD';
    else if (elementGroup === 5) meta.direction = 'BWD';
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
    const isCast = /^2\.\d01$/.test(code) || /\bcast\b/i.test(nameEn);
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
  if (apparatus !== 'VT' &&
      !(discipline === 'WAG' && apparatus === 'FX' && WAG_FX_AERIALS.has(code)) &&
      /(salto|tsukahara|yurchenko|kovacs|gaylord|tkachev|double layout|double tucked|double piked|whip|thomas)/i.test(text) &&
      !/handspring only/i.test(text)) {
    meta.isSalto = true;
  }
  if ((discipline === 'MAG' && apparatus === 'FX' && MAG_FX_MULTI_SALTOS.has(code)) ||
      /(double salto|doppio salto|triple salto|triplo salto|double layout|double tucked|double piked|kovacs|cassina|kolman|pegan|gaylord|chuso|biles ii)/i.test(text)) {
    meta.isMultipleSalto = true;
    if (apparatus !== 'VT') meta.isSalto = true;
  }
  if (/(360°|540°|720°|900°|1080°|1260°|1440°|1\/1|1½|2\/1|2½|3\/1|3½|4\/1|full twist|double twist|triple twist|avvitamento completo|avvitamenti)/i.test(text)) {
    meta.hasFullTwistOrMore = true;
  }
  if (/(720°|900°|1080°|1260°|1440°|2\/1|2½|3\/1|3½|4\/1|double twist|triple twist|doppio avvitamento|triplo avvitamento|2 avvitamenti|3 avvitamenti)/i.test(text)) {
    meta.hasDoubleTwistOrMore = true;
  }

  // Apparatus-specific FIG 2025-2028 enforcement metadata
  if (discipline === 'MAG' && apparatus === 'FX') {
    const eg1Num = code.startsWith('I.') ? Number(code.slice(2)) : NaN;
    if (eg1Num >= 1 && eg1Num <= 48 && code !== 'I.19' && code !== 'I.31') {
      repGroups.push('FX_STRENGTH');
    }
    if (eg1Num >= 79 && eg1Num <= 108) {
      repGroups.push('FX_CIRCLE_FLAIR_RUSSIAN');
    }
    if (MAG_FX_BALANCE_SCALES.has(code)) meta.isFxBalanceScale = true;
    if (/(?:^|[^\d/])(?:1\/2|3\/2|5\/2|7\/2|1½|2½|3½|½)\s*(?:t\.|turn|twist)/i.test(nameEn)) {
      meta.hasOddHalfTwist = true;
    }
    if (MAG_FX_JUNIOR_PROHIBITED.has(code)) meta.juniorProhibited = true;
  } else if (discipline === 'MAG' && apparatus === 'PH') {
    repGroups.push(...collectRepGroups(code, MAG_PH_REP_GROUPS));
  } else if (discipline === 'MAG' && apparatus === 'SR') {
    if (MAG_SR_SWING_TO_HSTD.has(code)) meta.isSrSwingToHandstand = true;
    const finalPos = MAG_SR_FINAL_POSITION.get(code);
    if (finalPos) meta.srFinalPosition = finalPos;
    if (MAG_SR_JUNIOR_PROHIBITED.has(code)) meta.juniorProhibited = true;
  } else if (discipline === 'MAG' && apparatus === 'PB') {
    repGroups.push(...collectRepGroups(code, MAG_PB_REP_GROUPS));
    if (MAG_PB_JUNIOR_PROHIBITED.has(code)) meta.juniorProhibited = true;
  } else if (discipline === 'MAG' && apparatus === 'HB') {
    repGroups.push(...collectRepGroups(code, MAG_HB_REP_GROUPS));
    if (MAG_HB_JUNIOR_PROHIBITED.has(code)) meta.juniorProhibited = true;
  } else if (discipline === 'WAG' && apparatus === 'VT') {
    if (WAG_VT_JUNIOR_PROHIBITED.has(code)) meta.juniorProhibited = true;
  } else if (discipline === 'WAG' && apparatus === 'UB') {
    const rootSkill = WAG_UB_ROOT_SKILL.get(code);
    if (rootSkill) meta.ubRootSkill = rootSkill;
    repGroups.push(...collectRepGroups(code, WAG_UB_REP_GROUPS));
    if (WAG_UB_JUNIOR_PROHIBITED.has(code)) meta.juniorProhibited = true;
  } else if (discipline === 'WAG' && apparatus === 'BB') {
    if (WAG_BB_WOLF_TURNS.has(code)) repGroups.push('WAG_WOLF_TURN');
    if (elementGroup === 3 && !WAG_BB_NOT_ONE_LEG_TURN.has(code)) meta.isOneLegTurn = true;
    if (WAG_BB_HOLD_OR_HSTD.has(code)) meta.isHoldOrHandstand = true;
    if (WAG_BB_JUNIOR_PROHIBITED.has(code)) meta.juniorProhibited = true;
  } else if (discipline === 'WAG' && apparatus === 'FX') {
    if (WAG_FX_WOLF_TURNS.has(code)) repGroups.push('WAG_WOLF_TURN');
    if (elementGroup === 2 && !WAG_FX_NOT_ONE_LEG_TURN.has(code)) meta.isOneLegTurn = true;
    if (WAG_FX_INDIRECT_PREP.has(code)) meta.isIndirectPrep = true;
    if (WAG_FX_AERIALS.has(code)) {
      meta.isAerial = true;
      meta.isSalto = false;
    }
    if (WAG_FX_JUNIOR_PROHIBITED.has(code)) meta.juniorProhibited = true;
  }

  if (repGroups.length > 0) meta.repetitionGroups = repGroups;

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
