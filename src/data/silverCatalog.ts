import type {
  Apparatus,
  SilverAgeGroup,
  SilverApparatusMode,
  SilverBaseLevel,
  SilverLevelId,
  SilverSkillMeta,
  SilverTier,
  Skill,
} from '../types';

export interface ParsedSilverLevel {
  baseLevel: SilverBaseLevel;
  tier: SilverTier;
  apparatusMode: SilverApparatusMode;
}

export interface SilverVaultSpec {
  matHeightCm: 60 | 80;
  supplementaryMatCm: 40 | null;
  supplementaryMatDescIt: string | null;
  maxRunUpMeters: 20 | 25;
}

export type SilverGridBaseLevel = 'LA' | 'LB' | 'LC' | 'LD';

export const SILVER_BASE_LEVELS: readonly SilverBaseLevel[] = ['LA', 'LB', 'LC', 'LD', 'LE'];
export const SILVER_GRID_BASE_LEVELS: readonly SilverGridBaseLevel[] = ['LA', 'LB', 'LC', 'LD'];

export const SILVER_LEVEL_IDS: readonly SilverLevelId[] = [
  'LA3_BASE', 'LA3_AVANZATO', 'LA_BASE', 'LA_AVANZATO',
  'LB3_BASE', 'LB3_AVANZATO', 'LB_BASE', 'LB_AVANZATO',
  'LC3_BASE', 'LC3_AVANZATO', 'LC_BASE', 'LC_AVANZATO',
  'LD3_BASE', 'LD3_AVANZATO', 'LD_BASE', 'LD_AVANZATO',
  'LE3_BASE', 'LE3_AVANZATO', 'LE_BASE', 'LE_AVANZATO',
];

export function isEccellenzaLevel(id?: SilverLevelId): boolean {
  return Boolean(id?.startsWith('LE'));
}

export function isEccellenzaVaultAllowed(
  skill: Pick<Skill, 'copMeta' | 'elementGroup' | 'difficultyValue'>,
  level: SilverLevelId,
): boolean {
  if (!isEccellenzaLevel(level)) return true;
  const isAvanzato = level.endsWith('_AVANZATO');
  const maxDV = isAvanzato ? 3.4 : 2.8;
  const group = skill.copMeta?.vaultGroup ?? skill.elementGroup;
  if (!isAvanzato && group !== undefined && group !== 1) return false;
  if (skill.difficultyValue !== undefined && skill.difficultyValue > maxDV) return false;
  return true;
}

export function isEccellenzaElementCappedAtC(
  level: SilverLevelId | undefined,
  apparatus: Apparatus,
  difficultyValue: number | undefined,
): boolean {
  return Boolean(
    level &&
    isEccellenzaLevel(level) &&
    !level.endsWith('_AVANZATO') &&
    (apparatus === 'BB' || apparatus === 'FX') &&
    difficultyValue !== undefined &&
    difficultyValue > 0.3,
  );
}

export function parseSilverLevel(id: SilverLevelId): ParsedSilverLevel {
  const [prefix, tierPart] = id.split('_') as [string, SilverTier];
  const apparatusMode: SilverApparatusMode = prefix.endsWith('3') ? 3 : 4;
  const baseLevel = (apparatusMode === 3 ? prefix.slice(0, 2) : prefix) as SilverBaseLevel;
  return { baseLevel, tier: tierPart, apparatusMode };
}

export function buildSilverLevelId(
  baseLevel: SilverBaseLevel,
  tier: SilverTier,
  apparatusMode: SilverApparatusMode,
): SilverLevelId {
  const prefix = apparatusMode === 3 ? `${baseLevel}3` : baseLevel;
  return `${prefix}_${tier}` as SilverLevelId;
}

export function formatSilverLevelLabel(id: SilverLevelId): string {
  const { baseLevel, tier, apparatusMode } = parseSilverLevel(id);
  const code = apparatusMode === 3 ? `${baseLevel}3` : baseLevel;
  const tierLabel = tier === 'BASE' ? 'Base' : 'Avanzato';
  return `${code} ${tierLabel}`;
}

/**
 * FGI Silver GAF 2026 — Note 7 (Pag. 1) & PT-FGI Eccellenza 2026:
 * - Allieve 1 (A1): only LA, LB allowed.
 * - Allieve 2 (A2): LA, LB, LC allowed.
 * - Allieve 3–5 (A3_A5): LA, LB, LC, LD allowed (LE is Junior/Senior only).
 * - Junior, Senior: all levels (LA–LE) allowed.
 */
export function isSilverLevelAllowedForAge(baseLevel: SilverBaseLevel, ageGroup?: SilverAgeGroup): boolean {
  if (baseLevel === 'LE') return ageGroup === 'JUNIOR' || ageGroup === 'SENIOR';
  if (ageGroup === 'A1') return baseLevel === 'LA' || baseLevel === 'LB';
  if (ageGroup === 'A2') return baseLevel !== 'LD';
  return true;
}

/**
 * FGI Silver GAF 2026 — Specifiche Tecniche Volteggio (Pag. 2 & Pag. 7).
 */
export function getSilverVaultSpec(baseLevel: SilverBaseLevel, ageGroup?: SilverAgeGroup): SilverVaultSpec {
  if (baseLevel === 'LA' || baseLevel === 'LB') {
    return {
      matHeightCm: 60,
      supplementaryMatCm: null,
      supplementaryMatDescIt: null,
      maxRunUpMeters: 20,
    };
  }
  if (baseLevel === 'LD' && (ageGroup === 'JUNIOR' || ageGroup === 'SENIOR')) {
    return {
      matHeightCm: 80,
      supplementaryMatCm: 40,
      supplementaryMatDescIt:
        'Tappetoni h. 80 cm + Tappeto supplementare h. 40 cm (lungh. min. 150 cm, largh. 100 cm) posto di traverso (posa mani h. 120 cm, arrivo h. 80 cm)',
      maxRunUpMeters: 25,
    };
  }
  return {
    matHeightCm: 80,
    supplementaryMatCm: null,
    supplementaryMatDescIt: null,
    maxRunUpMeters: 25,
  };
}

type SilverApparatus = SilverSkillMeta['apparatus'];
type SilverRow = SilverSkillMeta['row'];
type SilverCol = SilverSkillMeta['column'];
type CellTuple = readonly [
  baseLevel: SilverBaseLevel,
  apparatus: SilverApparatus,
  row: SilverRow,
  column: SilverCol,
  text: string,
  expandedIt: string,
  alternatives?: readonly string[],
];

const BB_ARTISTIC_ROWS = new Set<number>([1, 2, 3, 8]);
const FX_ARTISTIC_ROWS = new Set<number>([1, 2, 3, 8]);

function roleFor(apparatus: SilverApparatus, row: SilverRow): SilverSkillMeta['role'] {
  if (apparatus === 'VT') return 'VAULT';
  if (apparatus === 'UB') return row === 6 ? 'DISMOUNT' : 'ELEMENT';
  if (apparatus === 'BB') {
    if (row === 6) return 'DISMOUNT';
    return BB_ARTISTIC_ROWS.has(row) ? 'ARTISTIC' : 'ACRO';
  }
  return FX_ARTISTIC_ROWS.has(row) ? 'ARTISTIC' : 'ACRO';
}

function hasLandingFor(baseLevel: SilverBaseLevel, apparatus: SilverApparatus, row: SilverRow): boolean {
  if (apparatus === 'VT') return true;
  if (apparatus === 'UB' || apparatus === 'BB') return row === 6;
  return row !== 1 && !(baseLevel === 'LA' && (row === 7 || row === 8));
}

function buildCell(tuple: CellTuple): Skill {
  const [baseLevel, apparatus, row, column, text, expandedIt, alts] = tuple;
  const role = roleFor(apparatus, row);
  const isDismount = (apparatus === 'UB' || apparatus === 'BB') && row === 6;
  const difficultyValue = apparatus === 'VT' ? (column === 'A' ? 6.0 : 9.0) : column === 'A' ? 1.0 : 1.5;

  return {
    id: `silver:2026:${baseLevel}:${apparatus}:R${row}:${column}`,
    source: 'FGI_SILVER_2026',
    discipline: 'WAG',
    apparatus,
    codeNumber: `${baseLevel} R${row}${column}`,
    nameEn: text,
    nameIt: text,
    difficultyValue,
    isDismount,
    hasLanding: hasLandingFor(baseLevel, apparatus, row),
    shorthandSvgPath: null,
    silverMeta: {
      baseLevel,
      apparatus,
      row,
      column,
      alternatives: alts ? [...alts] : [text],
      expandedIt,
      role,
    },
    tags: ['SILVER', baseLevel, column === 'A' ? 'BASE' : 'AVANZATO'],
    createdAt: '',
  };
}

const RAW_CELLS: readonly CellTuple[] = [
  // ======================== LIVELLO A (Pag. 4) ========================
  // VT
  ['LA', 'VT', 1, 'A', 'Battuta in pedana + CAPOVOLTA', 'Battuta in pedana + Capovolta avanti sui tappetoni (h. 60 cm)'],
  ['LA', 'VT', 1, 'B', 'Battuta in pedana + CAPOVOLTA SALTATA', 'Battuta in pedana + Capovolta avanti saltata sui tappetoni (h. 60 cm)'],
  ['LA', 'VT', 2, 'A', 'Battuta in pedana + SALTO IN ESTENSIONE arrivo a piedi uniti', 'Battuta in pedana + Salto in estensione con arrivo a piedi uniti sui tappetoni (h. 60 cm)'],
  ['LA', 'VT', 2, 'B', 'Battuta in pedana + VERTICALE ARRIVO SUPINO', 'Battuta in pedana + Verticale con arrivo supino sui tappetoni (h. 60 cm)'],
  // UB (Staggio inferiore)
  ['LA', 'UB', 1, 'A', "Salire all'appoggio arf (cat. Allieve possibile partenza su rialzo 40 cm.)", "Salire all'appoggio ritto frontale (categoria Allieve possibile partenza su rialzo 40 cm)"],
  ['LA', 'UB', 1, 'B', 'Salita in capovolta d arf (partenza libera)', 'Salita in capovolta dietro in appoggio ritto frontale (partenza libera)'],
  ['LA', 'UB', 2, 'A', 'Slancio d gu (piedi sotto staggio)', 'Slancio dietro a gambe unite (piedi sotto lo staggio)'],
  ['LA', 'UB', 2, 'B', 'Due slanci consecutivi d gu (piedi sotto staggio)', 'Due slanci consecutivi dietro a gambe unite (piedi sotto lo staggio)'],
  ['LA', 'UB', 3, 'A', 'Tenuta in appoggio con distacco alternato delle mani', 'Tenuta in appoggio con distacco alternato delle mani'],
  ['LA', 'UB', 3, 'B', 'Tenuta in appoggio con slancio L alternato delle gambe (Piedi altezza staggio)', 'Tenuta in appoggio con slancio laterale alternato delle gambe (piedi altezza staggio)'],
  ['LA', 'UB', 4, 'A', "Dall'appoggio: Passaggio L di 1 g (senza salto di mano) arrivo in arf con g infilata", "Dall'appoggio: passaggio laterale di 1 gamba (senza salto di mano) con arrivo in appoggio ritto frontale con gamba infilata"],
  ['LA', 'UB', 4, 'B', "Dall'appoggio: Passaggio L di 1 g (con salto di mano) arrivo in arf con g infilata", "Dall'appoggio: passaggio laterale di 1 gamba (con salto di mano) con arrivo in appoggio ritto frontale con gamba infilata"],
  ['LA', 'UB', 5, 'A', "Dall'appoggio: passaggio L di ritorno di 1 g senza salto di mano arf", "Dall'appoggio: passaggio laterale di ritorno di 1 gamba senza salto di mano in appoggio ritto frontale"],
  ['LA', 'UB', 5, 'B', "Dall'appoggio: passaggio L di ritorno di 1 g con salto di mano arf", "Dall'appoggio: passaggio laterale di ritorno di 1 gamba con salto di mano in appoggio ritto frontale"],
  ['LA', 'UB', 6, 'A', "Uscita: Dall'appoggio discesa in capovolta a a gambe tese arrivo in piedi ritta", "Uscita: dall'appoggio discesa in capovolta avanti a gambe tese con arrivo in piedi ritta"],
  ['LA', 'UB', 6, 'B', "Uscita: Dall'appoggio slancio d e arrivo a terra di fronte allo staggio", "Uscita: dall'appoggio slancio dietro e arrivo a terra di fronte allo staggio"],
  ['LA', 'UB', 7, 'A', "Dall'appoggio con 1 g tesa infilata 1/2 giro riunendo le g in arf", "Dall'appoggio con 1 gamba tesa infilata 1/2 giro riunendo le gambe in appoggio ritto frontale"],
  ['LA', 'UB', 8, 'A', 'Tenuta in appoggio con slancio L alternato delle gambe (Piedi sotto lo staggio)', 'Tenuta in appoggio con slancio laterale alternato delle gambe (piedi sotto lo staggio)'],
  // BB (Altezza 50 cm)
  ['LA', 'BB', 1, 'A', 'Chassè destro + chassè sinistro o viceversa', 'Chassè destro + chassè sinistro o viceversa'],
  ['LA', 'BB', 1, 'B', 'Salto raccolto', 'Salto raccolto'],
  ['LA', 'BB', 2, 'A', '1/2 giro (180°) su due piedi in relevè', '1/2 giro (180°) su due piedi in relevè'],
  ['LA', 'BB', 2, 'B', '1/2 giro (180°) su due piedi in relevè + passo 1/2 giro (180°) su due piedi in relevè', '1/2 giro (180°) su due piedi in relevè + passo 1/2 giro (180°) su due piedi in relevè'],
  ['LA', 'BB', 3, 'A', 'se', 'Salto in estensione'],
  ['LA', 'BB', 3, 'B', 'Salto del gatto', 'Salto del gatto'],
  ['LA', 'BB', 4, 'A', 'Candela: partenza da seduti e ritorno seduti', 'Candela: partenza da seduti e ritorno seduti'],
  ['LA', 'BB', 4, 'B', 'Candela: partenza da in piedi e ritorno in piedi', 'Candela: partenza da in piedi e ritorno in piedi'],
  ['LA', 'BB', 5, 'A', 'Accosciata appoggio su mani: spinta ppu elevare il bacino verso la verticale', 'Accosciata in appoggio sulle mani: spinta a piedi pari uniti per elevare il bacino verso la verticale'],
  ['LA', 'BB', 5, 'B', 'Slancio non in verticale con cambio di g (sforbiciata)', 'Slancio non in verticale con cambio di gamba (sforbiciata)'],
  ['LA', 'BB', 6, 'A', 'Uscita: Battuta a ppu + se', 'Uscita: battuta a piedi pari uniti + salto in estensione'],
  ['LA', 'BB', 6, 'B', 'Uscita: Battuta a ppu + se raccolto', 'Uscita: battuta a piedi pari uniti + salto in estensione raccolto'],
  ['LA', 'BB', 7, 'A', 'Posizione seduta: distendersi supini e ritorno', 'Posizione seduta: distendersi supini e ritorno'],
  ['LA', 'BB', 8, 'A', 'Passo saltellato + passo saltellato', 'Passo saltellato + passo saltellato'],
  // FX
  ['LA', 'FX', 1, 'A', '1/2 giro (180°) in passé', '1/2 giro (180°) in passé'],
  ['LA', 'FX', 1, 'B', "1/2 giro (180°) in passé + passo 1/2 giro (180°) in passé sull'altra gamba", "1/2 giro (180°) in passé + passo 1/2 giro (180°) in passé sull'altra gamba"],
  ['LA', 'FX', 2, 'A', 'Chassè + Salto del gatto', 'Chassè + Salto del gatto'],
  ['LA', 'FX', 2, 'B', 'Enjambeè (apertura a 90°) + Salto del gatto', 'Enjambeè (apertura a 90°) + Salto del gatto'],
  ['LA', 'FX', 3, 'A', 'se con 1/2 giro (180°)', 'Salto in estensione con 1/2 giro (180°)'],
  ['LA', 'FX', 3, 'B', 'se raccolto con 1/2 giro (180°)', 'Salto in estensione raccolto con 1/2 giro (180°)'],
  ['LA', 'FX', 4, 'A', 'Capovolta a (partenza e arrivo liberi)', 'Capovolta avanti (partenza e arrivo liberi)'],
  ['LA', 'FX', 4, 'B', 'Verticale + capovolta a arrivo in piedi', 'Verticale + capovolta avanti con arrivo in piedi'],
  ['LA', 'FX', 5, 'A', 'Capovolta d (partenza e arrivo liberi)', 'Capovolta dietro (partenza e arrivo liberi)'],
  ['LA', 'FX', 5, 'B', 'Tic Tac con partenza avanti', 'Tic Tac con partenza avanti'],
  ['LA', 'FX', 6, 'A', 'Ruota', 'Ruota'],
  ['LA', 'FX', 6, 'B', 'ppu: Presalto + Ruota', 'Piedi pari uniti: presalto + Ruota'],
  ['LA', 'FX', 7, 'A', 'Candela: partenza da in piedi e ritorno in piedi', 'Candela: partenza da in piedi e ritorno in piedi'],
  ['LA', 'FX', 8, 'A', 'Chassè sinistro + Chassè destro o viceversa', 'Chassè sinistro + Chassè destro o viceversa'],

  // ======================== LIVELLO B (Pag. 5) ========================
  // VT
  ['LB', 'VT', 1, 'A', 'Battuta in pedana + VERTICALE ARRIVO SUPINO', 'Battuta in pedana + Verticale con arrivo supino sui tappetoni (h. 60 cm)'],
  ['LB', 'VT', 1, 'B', 'Battuta in pedana + RIBALTATA', 'Battuta in pedana + Ribaltata sui tappetoni (h. 60 cm)'],
  ['LB', 'VT', 2, 'A', 'Battuta in pedana + RUOTA ARRIVO LATERALE A GAMBE DIVARICATE', 'Battuta in pedana + Ruota con arrivo laterale a gambe divaricate sui tappetoni (h. 60 cm)'],
  ['LB', 'VT', 2, 'B', 'Battuta in pedana + RONDATA', 'Battuta in pedana + Rondata sui tappetoni (h. 60 cm)'],
  // UB (Staggio inferiore)
  ['LB', 'UB', 1, 'A', 'Salita in capovolta dietro arf (partenza libera)', 'Salita in capovolta dietro in appoggio ritto frontale (partenza libera)'],
  ['LB', 'UB', 1, 'B', 'Salita in capovolta dietro arf partenza ppu senza spinta', 'Salita in capovolta dietro in appoggio ritto frontale con partenza a piedi pari uniti senza spinta'],
  ['LB', 'UB', 2, 'A', 'Slancio d gu (piedi sotto staggio)', 'Slancio dietro a gambe unite (piedi sotto lo staggio)'],
  ['LB', 'UB', 2, 'B', "Slancio d gu (piedi all'altezza dello staggio)", "Slancio dietro a gambe unite (piedi all'altezza dello staggio)"],
  ['LB', 'UB', 3, 'A', "Giro d con 1 g infilata in presa poplitea o Dall'appoggio con g infilata bascoule in presa poplitea", "Giro dietro con 1 gamba infilata in presa poplitea oppure dall'appoggio con gamba infilata bascoule in presa poplitea", ['Giro d con 1 g infilata in presa poplitea', "Dall'appoggio con g infilata bascoule in presa poplitea"]],
  ['LB', 'UB', 3, 'B', 'Giro addominale d a g tese o Giro d con 1 g tesa infilata', 'Giro addominale dietro a gambe tese oppure giro dietro con 1 gamba tesa infilata', ['Giro addominale d a g tese', 'Giro d con 1 g tesa infilata']],
  ['LB', 'UB', 4, 'A', 'Giro a con 1 g infilata con risalita in presa poplitea', 'Giro avanti con 1 gamba infilata con risalita in presa poplitea'],
  ['LB', 'UB', 4, 'B', 'Giro addominale a a g piegate (ochetta) o Giro a con 1 g tesa infilata', 'Giro addominale avanti a gambe piegate (ochetta) oppure giro avanti con 1 gamba tesa infilata', ['Giro addominale a a g piegate (ochetta)', 'Giro a con 1 g tesa infilata']],
  ['LB', 'UB', 5, 'A', "Dall'appoggio con g infilata passaggio L di ritorno di 1 g con salto di mano arf", "Dall'appoggio con gamba infilata passaggio laterale di ritorno di 1 gamba con salto di mano in appoggio ritto frontale"],
  ['LB', 'UB', 5, 'B', "Dall'appoggio con 1 g tesa infilata 1/2 giro riunendo le g in arf (no 1/4 g. + 1/4 g.)", "Dall'appoggio con 1 gamba tesa infilata 1/2 giro riunendo le gambe in appoggio ritto frontale (no 1/4 giro + 1/4 giro)"],
  ['LB', 'UB', 6, 'A', 'Uscita: Posa successiva dei piedi sullo staggio e Fioretto a gd o Posa successiva dei piedi sullo staggio a gd e spinta con arrivo in piedi davanti allo staggio', 'Uscita: posa successiva dei piedi sullo staggio e fioretto a gambe divaricate oppure posa successiva dei piedi sullo staggio a gambe divaricate e spinta con arrivo in piedi davanti allo staggio', ['Uscita: Posa successiva dei piedi sullo staggio e Fioretto a gd', 'Uscita: Posa successiva dei piedi sullo staggio a gd e spinta con arrivo in piedi davanti allo staggio']],
  ['LB', 'UB', 6, 'B', 'Uscita: Fioretto o Slancio d posa dei piedi sullo staggio a gu e spinta con arrivo in piedi davanti allo staggio', 'Uscita: fioretto oppure slancio dietro con posa dei piedi sullo staggio a gambe unite e spinta con arrivo in piedi davanti allo staggio', ['Uscita: Fioretto', 'Uscita: Slancio d posa dei piedi sullo staggio a gu e spinta con arrivo in piedi davanti allo staggio']],
  ['LB', 'UB', 7, 'A', "Dall'appoggio con 1 g tesa infilata 1/2 giro riunendo le g in arf", "Dall'appoggio con 1 gamba tesa infilata 1/2 giro riunendo le gambe in appoggio ritto frontale"],
  ['LB', 'UB', 8, 'A', "Dall'appoggio: Passaggio L di 1 g (con salto di mano) arrivo in arf con g infilata", "Dall'appoggio: passaggio laterale di 1 gamba (con salto di mano) con arrivo in appoggio ritto frontale con gamba infilata"],
  // BB (Altezza 50 cm)
  ['LB', 'BB', 1, 'A', 'Salto raccolto', 'Salto raccolto'],
  ['LB', 'BB', 1, 'B', 'Salto raccolto + se', 'Salto raccolto + salto in estensione'],
  ['LB', 'BB', 2, 'A', '1/2 giro (180°) su due piedi in relevè + passo 1/2 giro (180°) su due piedi in relevè', '1/2 giro (180°) su due piedi in relevè + passo 1/2 giro (180°) su due piedi in relevè'],
  ['LB', 'BB', 2, 'B', '1/2 giro (180°) in passè', '1/2 giro (180°) in passè'],
  ['LB', 'BB', 3, 'A', 'Salto del gatto + se', 'Salto del gatto + salto in estensione'],
  ['LB', 'BB', 3, 'B', 'Enjambeè (apertura a 90°)', 'Enjambeè (apertura a 90°)'],
  ['LB', 'BB', 4, 'A', 'Ponte (partenza e arrivo liberi) o Slancio non in Verticale con cambio di g (sforbiciata)', 'Ponte (partenza e arrivo liberi) oppure slancio non in verticale con cambio di gamba (sforbiciata)', ['Ponte (partenza e arrivo liberi)', 'Slancio non in Verticale con cambio di g (sforbiciata)']],
  ['LB', 'BB', 4, 'B', 'Slancio in Verticale con cambio di g (sforbiciata)', 'Slancio in verticale con cambio di gamba (sforbiciata)'],
  ['LB', 'BB', 5, 'A', 'Candela: partenza da in piedi e ritorno in piedi con appoggio successivo dei piedi', 'Candela: partenza da in piedi e ritorno in piedi con appoggio successivo dei piedi'],
  ['LB', 'BB', 5, 'B', 'Capovolta a (partenza-arrivo liberi)', 'Capovolta avanti (partenza e arrivo liberi)'],
  ['LB', 'BB', 6, 'A', 'Uscita: Battuta a ppu + salto divaricato frontale (apertura 90°)', 'Uscita: battuta a piedi pari uniti + salto divaricato frontale (apertura 90°)'],
  ['LB', 'BB', 6, 'B', "Uscita: Rondata con appoggio delle mani all'estremità della trave", "Uscita: rondata con appoggio delle mani all'estremità della trave"],
  ['LB', 'BB', 7, 'A', 'Capovolta d o Capovolta d sulla spalla (partenza-arrivo liberi)', 'Capovolta dietro oppure capovolta dietro sulla spalla (partenza e arrivo liberi)', ['Capovolta d (partenza-arrivo liberi)', 'Capovolta d sulla spalla (partenza-arrivo liberi)']],
  ['LB', 'BB', 8, 'A', 'Enjambeè sul posto (apertura 90°)', 'Enjambeè sul posto (apertura 90°)'],
  // FX
  ['LB', 'FX', 1, 'A', '1/2 giro (180°) con g libera tesa a 45° o 1 giro (360°)', '1/2 giro (180°) con gamba libera tesa a 45° oppure 1 giro (360°)', ['1/2 giro (180°) con g libera tesa a 45°', '1 giro (360°)']],
  ['LB', 'FX', 1, 'B', '1/2 giro (180°) con g libera tesa a 90°', '1/2 giro (180°) con gamba libera tesa a 90°'],
  ['LB', 'FX', 2, 'A', 'Enjambeè (apertura a 90°) + Salto del gatto', 'Enjambeè (apertura a 90°) + Salto del gatto'],
  ['LB', 'FX', 2, 'B', 'Enjambeé + Enjambeé', 'Enjambeè (apertura 180°) + Enjambeè (apertura 180°)'],
  ['LB', 'FX', 3, 'A', 'se con 1 giro (360°)', 'Salto in estensione con 1 giro (360°)'],
  ['LB', 'FX', 3, 'B', 'Enjambeé sul posto o Salto Divaricato sul posto', 'Enjambeè sul posto (180°) oppure Salto divaricato sul posto (180°)', ['Enjambeé sul posto', 'Salto Divaricato sul posto']],
  ['LB', 'FX', 4, 'A', 'Rovesciata a', 'Rovesciata avanti'],
  ['LB', 'FX', 4, 'B', 'Ribaltata 1 g', 'Ribaltata su 1 gamba'],
  ['LB', 'FX', 5, 'A', 'Rovesciata d o Rondata da fermo', 'Rovesciata dietro oppure rondata da fermo', ['Rovesciata d', 'Rondata da fermo']],
  ['LB', 'FX', 5, 'B', 'ppu: Presalto + Rondata + se', 'Piedi pari uniti: presalto + rondata + salto in estensione'],
  ['LB', 'FX', 6, 'A', 'Verticale + capovolta a arrivo in piedi', 'Verticale + capovolta avanti con arrivo in piedi'],
  ['LB', 'FX', 6, 'B', 'Verticale + 1/2 giro (180°)', 'Verticale + 1/2 giro (180°)'],
  ['LB', 'FX', 7, 'A', 'Ruota', 'Ruota'],
  ['LB', 'FX', 8, 'A', 'Salto del Gatto con 1/2 g (180°) o Sissonne', 'Salto del gatto con 1/2 giro (180°) oppure Sissonne (apertura 180°)', ['Salto del Gatto con 1/2 g (180°)', 'Sissonne']],

  // ======================== LIVELLO C (Pag. 6) ========================
  // VT
  ['LC', 'VT', 1, 'A', 'Battuta in pedana + VERTICALE ARRIVO SUPINO', 'Battuta in pedana + Verticale con arrivo supino sui tappetoni (h. 80 cm)'],
  ['LC', 'VT', 1, 'B', 'Battuta in pedana + RIBALTATA', 'Battuta in pedana + Ribaltata sui tappetoni (h. 80 cm)'],
  ['LC', 'VT', 2, 'A', 'Battuta in pedana + RUOTA ARRIVO LATERALE A GAMBE DIVARICATE', 'Battuta in pedana + Ruota con arrivo laterale a gambe divaricate sui tappetoni (h. 80 cm)'],
  ['LC', 'VT', 2, 'B', 'Battuta in pedana + RONDATA', 'Battuta in pedana + Rondata sui tappetoni (h. 80 cm)'],
  // UB
  ['LC', 'UB', 1, 'A', 'Kippe con 1 g infilata in p. poplitea (anche con oscill.) o Salita in capovolta dietro arf partenza ppu senza spinta', 'Kippe con 1 gamba infilata in presa poplitea (anche con oscillazione) oppure salita in capovolta dietro in appoggio ritto frontale partenza piedi pari uniti senza spinta', ['Kippe con 1 g infilata in p. poplitea (anche con oscill.)', 'Salita in capovolta dietro arf partenza ppu senza spinta']],
  ['LC', 'UB', 1, 'B', 'Kippe con 1 g infilata tesa', 'Kippe con 1 gamba infilata tesa'],
  ['LC', 'UB', 2, 'A', 'Slancio d gu (-0)', 'Slancio dietro a gambe unite sotto orizzontale (-0°)'],
  ['LC', 'UB', 2, 'B', 'Slancio d gd o gu (+0)', 'Slancio dietro a gambe divaricate o gambe unite sopra orizzontale (+0°)'],
  ['LC', 'UB', 3, 'A', "Giro addominale d a g tese o Dall'appoggio con g infilata bascoule a g tese", "Giro addominale dietro a gambe tese oppure dall'appoggio con gamba infilata bascoule a gambe tese", ['Giro addominale d a g tese', "Dall'appoggio con g infilata bascoule a g tese"]],
  ['LC', 'UB', 3, 'B', 'Tempo di Capovolta (-0)', 'Tempo di capovolta sotto orizzontale (-0°)'],
  ['LC', 'UB', 4, 'A', 'Giro a con 1 g infilata Tesa o Giro addominale a a gambe piegate (ochetta)', 'Giro avanti con 1 gamba infilata tesa oppure giro addominale avanti a gambe piegate (ochetta)', ['Giro a con 1 g infilata Tesa', 'Giro addominale a a gambe piegate (ochetta)']],
  ['LC', 'UB', 4, 'B', 'Giro addominale a a gambe tese (ochetta) o Kippe', 'Giro addominale avanti a gambe tese (ochetta) oppure kippe', ['Giro addominale a a gambe tese (ochetta)', 'Kippe']],
  ['LC', 'UB', 5, 'A', 'SI: Slancio d posa dei piedi sullo staggio spinta per portarsi in sospensione allo SS', 'Staggio inferiore: slancio dietro con posa dei piedi sullo staggio e spinta per portarsi in sospensione allo staggio superiore'],
  ['LC', 'UB', 5, 'B', 'Giro di pianta d SI', 'Giro di pianta dietro allo staggio inferiore'],
  ['LC', 'UB', 6, 'A', "Uscita SS: Dall'oscillazione abbandonare d l'impugnatura arrivo in piedi o Uscita SI: Fioretto a gu", "Uscita staggio superiore: dall'oscillazione abbandonare dietro l'impugnatura con arrivo in piedi oppure uscita staggio inferiore: fioretto a gambe unite", ["Uscita SS: Dall'oscillazione abbandonare d l'impugnatura arrivo in piedi", 'Uscita SI: Fioretto a gu']],
  ['LC', 'UB', 6, 'B', "Uscita SS: Dall'appoggio Fioretto gu o gd", "Uscita staggio superiore: dall'appoggio fioretto a gambe unite o gambe divaricate"],
  ['LC', 'UB', 7, 'A', "SS: Dall'oscillazione salire all'appoggio in capovolta d o SI: Giro d con 1 g tesa infilata", "Staggio superiore: dall'oscillazione salire all'appoggio in capovolta dietro oppure staggio inferiore: giro dietro con 1 gamba tesa infilata", ["SS: Dall'oscillazione salire all'appoggio in capovolta d", 'SI: Giro d con 1 g tesa infilata']],
  ['LC', 'UB', 8, 'A', "Dall'appoggio con g infilata passaggio L di ritorno di 1 g con salto di mano all'arf", "Dall'appoggio con gamba infilata passaggio laterale di ritorno di 1 gamba con salto di mano all'appoggio ritto frontale"],
  // BB (Altezza 125 cm)
  ['LC', 'BB', 1, 'A', 'Salto del Cosacco + se', 'Salto del cosacco + salto in estensione'],
  ['LC', 'BB', 1, 'B', 'Enjambeè sul posto (ap. 90°) o Salto Divaricato (ap. 90°)', 'Enjambeè sul posto (apertura 90°) oppure salto divaricato (apertura 90°)', ['Enjambeè sul posto (ap. 90°)', 'Salto Divaricato (ap. 90°)']],
  ['LC', 'BB', 2, 'A', '1/2 giro (180°) con gamba libera tesa a +45° o 1/2 giro (180°) in passè', '1/2 giro (180°) con gamba libera tesa a +45° oppure 1/2 giro (180°) in passè', ['1/2 giro (180°) con gamba libera tesa a +45°', '1/2 giro (180°) in passè']],
  ['LC', 'BB', 2, 'B', '1 giro (360°) in passè o 1/2 giro (180°) in posizione accosciata', '1 giro (360°) in passè oppure 1/2 giro (180°) in posizione accosciata', ['1 giro (360°) in passè', '1/2 giro (180°) in posizione accosciata']],
  ['LC', 'BB', 3, 'A', 'Sissonne + se o Salto raccolto + se', 'Sissonne (180°) + salto in estensione oppure salto raccolto + salto in estensione', ['Sissonne + se', 'Salto raccolto + se']],
  ['LC', 'BB', 3, 'B', 'Enjambèe (ap. 90°) + Salto in Estensione', 'Enjambeè (apertura 90°) + salto in estensione'],
  ['LC', 'BB', 4, 'A', 'Verticale con apertura sagittale', 'Verticale con apertura sagittale'],
  ['LC', 'BB', 4, 'B', 'Tic Tac con partenza avanti o Ruota', 'Tic Tac con partenza avanti oppure ruota', ['Tic Tac con partenza avanti', 'Ruota']],
  ['LC', 'BB', 5, 'A', 'Ponte + rovesciata d', 'Ponte + rovesciata dietro'],
  ['LC', 'BB', 5, 'B', 'Rovesciata d', 'Rovesciata dietro'],
  ['LC', 'BB', 6, 'A', "Uscita: Rondata con appoggio delle mani all'estremità della trave", "Uscita: rondata con appoggio delle mani all'estremità della trave"],
  ['LC', 'BB', 6, 'B', 'Uscita: Salto a r o d r (il Salto d r deve essere eseguito da fermo)', 'Uscita: salto avanti raccolto oppure salto dietro raccolto (eseguito da fermo)', ['Uscita: Salto a r', 'Uscita: Salto d r (da fermo)']],
  ['LC', 'BB', 7, 'A', 'Verticale di slancio (unire le gambe in verticale min 30°)', 'Verticale di slancio (unire le gambe in verticale minimo 30°)'],
  ['LC', 'BB', 8, 'A', 'Salto in estensione con 1/2 giro', 'Salto in estensione con 1/2 giro'],
  // FX
  ['LC', 'FX', 1, 'A', '1 giro (360°) in passè + passo slancio avanti (tutto in relevè) o 1 giro (360°) con g libera', '1 giro (360°) in passè + passo slancio avanti (tutto in relevè) oppure 1 giro (360°) con gamba libera', ['1 giro (360°) in passè + passo slancio avanti (tutto in relevè)', '1 giro (360°) con g libera']],
  ['LC', 'FX', 1, 'B', '1 giro (360°) con g libera tesa a 45°', '1 giro (360°) con gamba libera tesa a 45°'],
  ['LC', 'FX', 2, 'A', 'Enjambeé + Enjambeé con 1/4 di giro', 'Enjambeè (180°) + Enjambeè (180°) con 1/4 di giro'],
  ['LC', 'FX', 2, 'B', 'Enjambeè con Cambio + Salto del Gatto', 'Enjambeè con cambio (180°) + salto del gatto'],
  ['LC', 'FX', 3, 'A', 'se con 1 g. (360°) o Enjambeè sul posto o Salto divaricato', 'Salto in estensione con 1 giro (360°) oppure Enjambeè sul posto (180°) oppure Salto divaricato (180°)', ['se con 1 g. (360°)', 'Enjambeè sul posto', 'Salto divaricato']],
  ['LC', 'FX', 3, 'B', 'Enjambeè sul posto con 1/2 giro (180°) o Salto divaricato con 1/2 giro (180°)', 'Enjambeè sul posto (180°) con 1/2 giro (180°) oppure Salto divaricato (180°) con 1/2 giro (180°)', ['Enjambeè sul posto con 1/2 giro (180°)', 'Salto divaricato con 1/2 giro (180°)']],
  ['LC', 'FX', 4, 'A', 'Ribaltata 2 g + se', 'Ribaltata a 2 gambe + salto in estensione'],
  ['LC', 'FX', 4, 'B', 'Salto a raccolto (anche con la ribaltata)', 'Salto avanti raccolto (anche preceduto dalla ribaltata)'],
  ['LC', 'FX', 5, 'A', 'ppu: Presalto + Rondata + salto divaricato', 'Piedi pari uniti: presalto + rondata + salto divaricato (180°)'],
  ['LC', 'FX', 5, 'B', 'Rondata (anche con flic flac) + Salto d raccolto', 'Rondata (anche con flic flac a gambe unite) + salto dietro raccolto'],
  ['LC', 'FX', 6, 'A', 'Da fermo: flic flac d + se o flic flac smezzato', 'Da fermo: flic flac dietro a gambe unite + salto in estensione oppure flic flac smezzato', ['Da fermo: flic flac d + se', 'Da fermo: flic flac smezzato']],
  ['LC', 'FX', 6, 'B', 'Rondata + flic + se', 'Rondata + flic flac a gambe unite + salto in estensione'],
  ['LC', 'FX', 7, 'A', 'Ruota senza mani o Ribaltata 1 g + Ruota', 'Ruota senza mani oppure ribaltata su 1 gamba + ruota', ['Ruota senza mani', 'Ribaltata 1 g + Ruota']],
  ['LC', 'FX', 8, 'A', 'Salto del Gatto con 1 giro (360°)', 'Salto del gatto con 1 giro (360°)'],

  // ======================== LIVELLO D (Pag. 7) ========================
  // VT
  ['LD', 'VT', 1, 'A', 'Battuta in pedana + RONDATA', 'Battuta in pedana + Rondata sui tappetoni (h. 80 cm)'],
  ['LD', 'VT', 1, 'B', 'Battuta in pedana + RIBALTATA', 'Battuta in pedana + Ribaltata (Allieve h. 80 cm; Junior/Senior posa mani h. 120 cm, arrivo h. 80 cm)'],
  ['LD', 'VT', 2, 'A', 'RONDATA IN PEDANA + spinta arrivo supino', 'Rondata in pedana + spinta con arrivo supino sui tappetoni (h. 80 cm)'],
  ['LD', 'VT', 2, 'B', 'RONDATA IN PEDANA + FLIC', 'Rondata in pedana + Flic flac (Allieve h. 80 cm; Junior/Senior posa mani h. 120 cm, arrivo h. 80 cm)'],
  // UB
  ['LD', 'UB', 1, 'A', 'Kippe SI', 'Kippe allo staggio inferiore'],
  ['LD', 'UB', 1, 'B', 'Kippe + slancio d gu (+0) (continuato)', 'Kippe + slancio dietro a gambe unite sopra orizzontale (+0°) continuato'],
  ['LD', 'UB', 2, 'A', 'Slancio d gd o gu (+0)', 'Slancio dietro a gambe divaricate o gambe unite sopra orizzontale (+0°)'],
  ['LD', 'UB', 2, 'B', 'Slancio d gd o gu (+45°)', 'Slancio dietro a gambe divaricate o gambe unite a +45°'],
  ['LD', 'UB', 3, 'A', 'Tempo di Capovolta (-45°)', 'Tempo di capovolta a -45°'],
  ['LD', 'UB', 3, 'B', 'Tempo di Capovolta (+45°)', 'Tempo di capovolta a +45°'],
  ['LD', 'UB', 4, 'A', 'SI: Slancio d posa dei piedi sullo staggio (per portarsi SS)', 'Staggio inferiore: slancio dietro con posa dei piedi sullo staggio per portarsi allo staggio superiore'],
  ['LD', 'UB', 4, 'B', 'Giro di pianta d SI', 'Giro di pianta dietro allo staggio inferiore'],
  ['LD', 'UB', 5, 'A', "SS: Dall'oscillazione salire all'appoggio in capovolta d", "Staggio superiore: dall'oscillazione salire all'appoggio in capovolta dietro"],
  ['LD', 'UB', 5, 'B', 'SS: mezza volta di petto', 'Staggio superiore: mezza volta di petto'],
  ['LD', 'UB', 6, 'A', "Uscita SS: Dall'appoggio Fioretto gu o gd", "Uscita staggio superiore: dall'appoggio fioretto a gambe unite o gambe divaricate"],
  ['LD', 'UB', 6, 'B', "Uscita SS: Dall'appoggio Fioretto gu o gd con 1/2 giro o dall'oscillazione salto d r", "Uscita staggio superiore: dall'appoggio fioretto a gambe unite o gambe divaricate con 1/2 giro oppure dall'oscillazione salto dietro raccolto", ["Uscita SS: Dall'appoggio Fioretto gu o gd con 1/2 giro", "Uscita SS: Dall'oscillazione salto d r"]],
  ['LD', 'UB', 7, 'A', 'Kippe SS', 'Kippe allo staggio superiore'],
  ['LD', 'UB', 8, 'A', "Dall'appoggio mezza Kippe (Kippe breve) o Giro addominale d a g tese", "Dall'appoggio mezza kippe (kippe breve) oppure giro addominale dietro a gambe tese", ["Dall'appoggio mezza Kippe (Kippe breve)", 'Giro addominale d a g tese']],
  // BB (Altezza 125 cm)
  ['LD', 'BB', 1, 'A', 'Sissonne + Salto del cosacco', 'Sissonne (180°) + salto del cosacco'],
  ['LD', 'BB', 1, 'B', 'Enjambeè sul posto + Salto del cosacco', 'Enjambeè sul posto (180°) + salto del cosacco'],
  ['LD', 'BB', 2, 'A', '1 giro (360°) g libera', '1 giro (360°) con gamba libera'],
  ['LD', 'BB', 2, 'B', '1 giro (360°) con g libera tesa a (+45°) o 1 giro (360°) in posiz. accosciata', '1 giro (360°) con gamba libera tesa a +45° oppure 1 giro (360°) in posizione accosciata', ['1 giro (360°) con g libera tesa a (+45°)', '1 giro (360°) in posiz. accosciata']],
  ['LD', 'BB', 3, 'A', 'Enjambeè + se', 'Enjambeè (180°) + salto in estensione'],
  ['LD', 'BB', 3, 'B', 'Enjambeè con cambio di gamba', 'Enjambeè con cambio di gamba (180°)'],
  ['LD', 'BB', 4, 'A', 'Rovesciata a', 'Rovesciata avanti'],
  ['LD', 'BB', 4, 'B', 'Rondata', 'Rondata'],
  ['LD', 'BB', 5, 'A', 'Rovesciata d', 'Rovesciata dietro'],
  ['LD', 'BB', 5, 'B', 'Flic d smezzato o unito', 'Flic flac dietro smezzato o a gambe unite'],
  ['LD', 'BB', 6, 'A', 'Uscita: Salto a r o Ruota sulla trave + se', 'Uscita: salto avanti raccolto oppure ruota sulla trave + salto in estensione', ['Uscita: Salto a r', 'Uscita: Ruota sulla trave + se']],
  ['LD', 'BB', 6, 'B', 'Uscita: Rondata sulla trave + se o Salto d r (il Salto d r deve essere eseguito da fermo)', 'Uscita: rondata sulla trave + salto in estensione oppure salto dietro raccolto (eseguito da fermo)', ['Uscita: Rondata sulla trave + se', 'Uscita: Salto d r (da fermo)']],
  ['LD', 'BB', 7, 'A', 'Ruota sulla trave + se', 'Ruota sulla trave + salto in estensione'],
  ['LD', 'BB', 8, 'A', 'Salto raccolto con 1/2 giro', 'Salto raccolto con 1/2 giro'],
  // FX
  ['LD', 'FX', 1, 'A', "1 giro (360°) in passè + passo 1 giro (360°) in passè sull'altra g o 1 giro (360°) con g libera tesa a 45°", "1 giro (360°) in passè + passo 1 giro (360°) in passè sull'altra gamba oppure 1 giro (360°) con gamba libera tesa a 45°", ["1 giro (360°) in passè + passo 1 giro (360°) in passè sull'altra g", '1 giro (360°) con g libera tesa a 45°']],
  ['LD', 'FX', 1, 'B', '1 giro (360°) con g libera tesa a 90° o 1 giro (360° in posiz. Accosciata)', '1 giro (360°) con gamba libera tesa a 90° oppure 1 giro (360°) in posizione accosciata', ['1 giro (360°) con g libera tesa a 90°', '1 giro (360° in posiz. Accosciata)']],
  ['LD', 'FX', 2, 'A', 'Enjambeè con Cambio + Enjambeè', 'Enjambeè con cambio (180°) + Enjambeè (180°)'],
  ['LD', 'FX', 2, 'B', 'Enjambeè con Cambio + Johnson', 'Enjambeè con cambio (180°) + Johnson'],
  ['LD', 'FX', 3, 'A', 'Enjambeè sul posto con 1/2 giro (180°) o Salto divaricato con 1/2 giro (180°)', 'Enjambeè sul posto (180°) con 1/2 giro (180°) oppure Salto divaricato (180°) con 1/2 giro (180°)', ['Enjambeè sul posto con 1/2 giro (180°)', 'Salto divaricato con 1/2 giro (180°)']],
  ['LD', 'FX', 3, 'B', 'Salto Divaricato con 1 giro (Popa) o Enjambeè con 1 giro (spinta 2 piedi)', 'Salto divaricato (180°) con 1 giro (Popa) oppure Enjambeè (180°) con 1 giro (spinta a 2 piedi)', ['Salto Divaricato con 1 giro (Popa)', 'Enjambeè con 1 giro (spinta 2 piedi)']],
  ['LD', 'FX', 4, 'A', 'Salto a r o a k (anche con la ribaltata)', 'Salto avanti raccolto oppure salto avanti carpiato (anche preceduto dalla ribaltata)', ['Salto a r (anche con la ribaltata)', 'Salto a k (anche con la ribaltata)']],
  ['LD', 'FX', 4, 'B', 'Salto a t (anche con la Ribaltata)', 'Salto avanti teso (anche preceduto dalla ribaltata)'],
  ['LD', 'FX', 5, 'A', 'Rondata (anche con flic) + salto d r o d k', 'Rondata (anche con flic flac) + salto dietro raccolto oppure salto dietro carpiato', ['Rondata (anche con flic) + salto d r', 'Rondata (anche con flic) + salto d k']],
  ['LD', 'FX', 5, 'B', 'Rondata (anche con flic) + salto d t', 'Rondata (anche con flic flac) + salto dietro teso'],
  ['LD', 'FX', 6, 'A', 'Rondata + flic + se', 'Rondata + flic flac a gambe unite + salto in estensione'],
  ['LD', 'FX', 6, 'B', 'Rondata + 2 flic + se', 'Rondata + 2 flic flac a gambe unite + salto in estensione'],
  ['LD', 'FX', 7, 'A', 'Flic flac a o Ruota senza mani', 'Flic flac avanti oppure ruota senza mani', ['Flic flac a', 'Ruota senza mani']],
  ['LD', 'FX', 8, 'A', 'Cosacco con 1 giro (360°) o Enjambeè con 1/4 di giro', 'Salto del cosacco con 1 giro (360°) oppure Enjambeè (180°) con 1/4 di giro', ['Cosacco con 1 giro (360°)', 'Enjambeè con 1/4 di giro']],
];

export const SILVER_GAF_2026_SKILLS: readonly Skill[] = RAW_CELLS.map(buildCell);

const SILVER_BY_ID: ReadonlyMap<string, Skill> = new Map(
  SILVER_GAF_2026_SKILLS.map((skill) => [skill.id, skill]),
);

export function getSilverSkillById(id: string): Skill | undefined {
  return SILVER_BY_ID.get(id);
}

export function getSilverSkillsForApparatus(
  apparatus: Apparatus,
  filter?: { baseLevel?: SilverBaseLevel; tier?: SilverTier },
): Skill[] {
  return SILVER_GAF_2026_SKILLS.filter((skill) => {
    if (skill.apparatus !== apparatus) return false;
    if (!skill.silverMeta) return false;
    if (filter?.baseLevel && skill.silverMeta.baseLevel !== filter.baseLevel) return false;
    if (filter?.tier === 'BASE' && skill.silverMeta.column !== 'A') return false;
    return true;
  });
}
