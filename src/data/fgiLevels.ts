import type {
  Apparatus,
  GoldAvanzatoLevel,
  GoldAvanzatoTierGroup,
  GoldBaseLevel,
  GoldLevelId,
  GoldProgram,
  SilverAgeGroup,
  SilverApparatusMode,
  SilverBaseLevel,
  SilverLevelId,
  SilverTier,
  Skill,
} from '../types';

export const GOLD_BASE_LEVELS: readonly GoldBaseLevel[] = ['L3', 'L4', 'L5'];
export const GOLD_AVANZATO_LEVELS: readonly GoldAvanzatoLevel[] = ['L1', 'L2', 'L3', 'L4', 'L5'];

export const GOLD_LEVEL_IDS: readonly GoldLevelId[] = [
  'BASE_L3',
  'BASE_L4',
  'BASE_L5',
  'AVANZATO_L1',
  'AVANZATO_L2',
  'AVANZATO_L3',
  'AVANZATO_L4',
  'AVANZATO_L5',
];

export function parseGoldLevel(id: GoldLevelId): { program: GoldProgram; level: GoldAvanzatoLevel } {
  const [program, level] = id.split('_') as [GoldProgram, GoldAvanzatoLevel];
  return { program, level };
}

export function buildGoldLevelId(program: GoldProgram, level: GoldAvanzatoLevel): GoldLevelId {
  if (program === 'BASE') {
    const clamped: GoldBaseLevel = level === 'L1' || level === 'L2' ? 'L3' : level;
    return `BASE_${clamped}` as GoldLevelId;
  }
  return `AVANZATO_${level}` as GoldLevelId;
}

export function formatGoldLevelLabel(id: GoldLevelId): string {
  const { program, level } = parseGoldLevel(id);
  return `${program === 'BASE' ? 'Base' : 'Avanzato'} ${level}`;
}

export function tierGroupMatchesLevel(
  tierGroup: GoldAvanzatoTierGroup,
  apparatus: Apparatus,
  level: GoldAvanzatoLevel,
): boolean {
  if (apparatus === 'VT') {
    if (level === 'L1') return tierGroup === 'L1';
    if (level === 'L2') return tierGroup === 'L2';
    if (level === 'L3') return tierGroup === 'L3';
    return tierGroup === 'L4_L5';
  }
  if (level === 'L1' || level === 'L2') return tierGroup === 'L1_L2';
  return tierGroup === 'L3_L5';
}

export interface ParsedSilverLevel {
  baseLevel: SilverBaseLevel;
  tier: SilverTier;
  apparatusMode: SilverApparatusMode;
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

export function isSilverLevelAllowedForAge(baseLevel: SilverBaseLevel, ageGroup?: SilverAgeGroup): boolean {
  if (baseLevel === 'LE') return ageGroup === 'JUNIOR' || ageGroup === 'SENIOR';
  if (ageGroup === 'A1') return baseLevel === 'LA' || baseLevel === 'LB';
  if (ageGroup === 'A2') return baseLevel !== 'LD';
  return true;
}
