import { ArrowUpRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { isGamGoldAllieviProfile, isGamSilverProfile } from '../../context/appStorage';
import { ROMAN } from '../../data/apparatus';
import {
  GAM_GOLD_MAX_DIFFICULTY,
  getGamGoldBonusesForApparatus,
  getGamGoldSkillsForApparatus,
  isCopSkillAllowedForGamGold,
} from '../../data/gamGoldCatalog';
import {
  getGamSilverBonusesForApparatus,
  getGamSilverMtBonusKey,
  getGamSilverSkillsForApparatus,
  isCopSkillAllowedForGamSilver,
} from '../../data/gamSilverCatalog';
import type {
  Apparatus,
  DifficultyLetter,
  GamBonusDefinition,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GymnastProfile,
  Skill,
} from '../../types';
import { fmt, formatScore } from '../../utils/search';
import { SelectorActionBar, type SelectorMode } from '../common/SelectorActionBar';

export type GamSelectorSource = 'A1' | 'PREP' | 'COP' | 'CUSTOM';

export interface GamSelectorMeta {
  hasGamGoldContext: boolean;
  hasGamSilverContext: boolean;
  hasGamContext: boolean;
  activeGamGoldLevel?: GamGoldLevel;
  activeGamSilverLevel?: GamSilverLevel;
  activeGamSilverAge?: GamSilverAgeGroup;
  activeGamPhNoPommels: boolean;
  showGamA1: boolean;
  showGamPrep: boolean;
  showGamCop: boolean;
  defaultGamSource: GamSelectorSource;
  gamMaxDiffLetter?: DifficultyLetter;
  gamActiveBonuses: GamBonusDefinition[];
  gamHighlightKeys: string[];
}

export function computeGamSelectorMeta(params: {
  mode: SelectorMode;
  apparatus: Apparatus;
  profile?: GymnastProfile | null;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  gamPhNoPommels?: boolean;
}): GamSelectorMeta {
  const { mode, apparatus, profile, gamGoldLevel, gamSilverLevel, gamSilverAgeGroup, gamPhNoPommels } = params;
  const isGamGoldRoutine = mode === 'routine' && Boolean(gamGoldLevel);
  const isGamSilverRoutine = (mode === 'routine' || mode === 'vault') && Boolean(gamSilverLevel);
  const isGamGoldSkills = mode === 'skills' && isGamGoldAllieviProfile(profile);
  const isGamSilverSkills = mode === 'skills' && isGamSilverProfile(profile);
  const hasGamGoldContext = isGamGoldRoutine || isGamGoldSkills;
  const hasGamSilverContext = !hasGamGoldContext && (isGamSilverRoutine || isGamSilverSkills);
  const hasGamContext = hasGamGoldContext || hasGamSilverContext;

  const activeGamGoldLevel = gamGoldLevel ?? (isGamGoldSkills ? profile?.gamGoldLevel : undefined);
  const activeGamSilverLevel = gamSilverLevel ?? (isGamSilverSkills ? profile?.gamSilverLevel : undefined);
  const activeGamSilverAge = gamSilverAgeGroup ?? profile?.gamSilverAgeGroup;
  const activeGamPhNoPommels = gamPhNoPommels ?? false;

  const showGamA1 = hasGamGoldContext && activeGamGoldLevel === 'A1';
  const showGamPrep =
    hasGamContext &&
    !showGamA1 &&
    activeGamGoldLevel !== 'A6' &&
    !(hasGamSilverContext && activeGamSilverLevel === 'ECCELLENZA' && apparatus === 'VT');
  const showGamCop =
    hasGamContext &&
    !showGamA1 &&
    !(hasGamSilverContext && activeGamSilverLevel === 'LA') &&
    !(hasGamSilverContext && (activeGamSilverLevel === 'LB' || activeGamSilverLevel === 'LC') && (apparatus === 'PH' || apparatus === 'MT')) &&
    !(hasGamSilverContext && apparatus === 'VT' && activeGamSilverLevel !== 'ECCELLENZA');
  const defaultGamSource: GamSelectorSource = showGamA1 ? 'A1' : showGamPrep ? 'PREP' : showGamCop ? 'COP' : 'CUSTOM';

  const gamMaxDiffLetter: DifficultyLetter | undefined = hasGamGoldContext && activeGamGoldLevel && activeGamGoldLevel !== 'A1'
    ? GAM_GOLD_MAX_DIFFICULTY[activeGamGoldLevel]
    : hasGamSilverContext && activeGamSilverLevel === 'LB'
      ? 'A'
      : hasGamSilverContext && activeGamSilverLevel === 'LC'
        ? 'B'
        : hasGamSilverContext && activeGamSilverLevel === 'ECCELLENZA'
          ? 'C'
          : undefined;

  const gamActiveBonuses = hasGamGoldContext && activeGamGoldLevel
    ? getGamGoldBonusesForApparatus(apparatus, activeGamGoldLevel, { phNoPommels: activeGamPhNoPommels })
    : hasGamSilverContext && activeGamSilverLevel
      ? getGamSilverBonusesForApparatus(apparatus, activeGamSilverLevel)
      : [];

  const gamHighlightKeys = hasGamGoldContext && activeGamGoldLevel
    ? [activeGamGoldLevel]
    : hasGamSilverContext && activeGamSilverLevel
      ? (apparatus === 'MT' ? [getGamSilverMtBonusKey(activeGamSilverLevel, activeGamSilverAge)] : [activeGamSilverLevel])
      : [];

  return {
    hasGamGoldContext,
    hasGamSilverContext,
    hasGamContext,
    activeGamGoldLevel,
    activeGamSilverLevel,
    activeGamSilverAge,
    activeGamPhNoPommels,
    showGamA1,
    showGamPrep,
    showGamCop,
    defaultGamSource,
    gamMaxDiffLetter,
    gamActiveBonuses,
    gamHighlightKeys,
  };
}

export function selectGamApparatusSkills(
  byApparatus: readonly Skill[],
  apparatus: Apparatus,
  meta: GamSelectorMeta,
  source: GamSelectorSource,
  hideAboveMax: boolean,
): Skill[] {
  if (source === 'A1' && meta.activeGamGoldLevel === 'A1') {
    return getGamGoldSkillsForApparatus(apparatus, 'A1');
  }
  if (source === 'PREP') {
    if (meta.hasGamGoldContext && meta.activeGamGoldLevel) {
      return getGamGoldSkillsForApparatus(apparatus, meta.activeGamGoldLevel, { phNoPommels: meta.activeGamPhNoPommels });
    }
    if (meta.hasGamSilverContext && meta.activeGamSilverLevel) {
      return getGamSilverSkillsForApparatus(apparatus, meta.activeGamSilverLevel, {
        ageGroup: meta.activeGamSilverAge,
        phNoPommels: meta.activeGamPhNoPommels,
      });
    }
    return [];
  }
  if (source === 'CUSTOM') {
    return byApparatus.filter((s) => s.source === 'CUSTOM');
  }
  const cop = byApparatus.filter((s) => s.source === 'COP_2025_2028');
  if (!hideAboveMax) return cop;
  if (meta.hasGamGoldContext && meta.activeGamGoldLevel) {
    return cop.filter((s) => isCopSkillAllowedForGamGold(s, meta.activeGamGoldLevel!));
  }
  if (meta.hasGamSilverContext && meta.activeGamSilverLevel) {
    return cop.filter((s) => isCopSkillAllowedForGamSilver(s, meta.activeGamSilverLevel!));
  }
  return cop;
}

export function isGamSkillBonusMatch(
  skill: Skill,
  activeBonuses: readonly GamBonusDefinition[],
  highlightKeys: readonly string[],
): boolean {
  if (skill.gamMeta?.kind === 'BONUS') return true;
  if (skill.gamMeta?.bonusHighlightedLevels?.some((k) => highlightKeys.includes(k))) return true;
  if (activeBonuses.length === 0) return false;

  const skillText = `${skill.nameIt ?? ''} ${skill.nameEn}`.toLowerCase();
  if (!skillText.trim()) return false;
  return activeBonuses.some((b) => {
    const label = b.labelIt.toLowerCase();
    return label.includes(skillText) || skillText.includes(label);
  });
}

/** Source switcher (`Obbligatorio A1` / `Preparatori P` / `CoP 2025–2028` / `Custom`) + Bonus-only toggle. */
export function GamSourceControls({
  apparatus,
  source,
  onChangeSource,
  bonusOnly,
  onToggleBonusOnly,
  showA1 = false,
  showPrep = true,
  showCop = true,
  maxDifficultyLabel,
  hideAboveMax = true,
  onToggleHideAboveMax,
}: {
  apparatus: Apparatus;
  source: GamSelectorSource;
  onChangeSource: (src: GamSelectorSource) => void;
  bonusOnly: boolean;
  onToggleBonusOnly: (next: boolean) => void;
  showA1?: boolean;
  showPrep?: boolean;
  showCop?: boolean;
  maxDifficultyLabel?: string;
  hideAboveMax?: boolean;
  onToggleHideAboveMax?: (next: boolean) => void;
}) {
  const { t } = useApp();

  const options: Array<[GamSelectorSource, string]> = [
    ...(showA1 ? [['A1', t.gamDscore.a1CompulsoryPicker] as [GamSelectorSource, string]] : []),
    ...(showPrep ? [['PREP', t.selector.gamPrepElement] as [GamSelectorSource, string]] : []),
    ...(showCop ? [['COP', t.selector.silverSourceCop] as [GamSelectorSource, string]] : []),
    ['CUSTOM', t.selector.silverSourceCustom],
  ];

  return (
    <div className="space-y-2">
      <div role="group" aria-label={t.silverDscore.trackField} className="flex flex-wrap gap-1.5">
        {options.map(([src, label]) => (
          <button
            key={src}
            type="button"
            className="kh-chip pressable !min-h-8 !px-2.5 !text-xs font-extrabold"
            data-tone={apparatus}
            aria-pressed={source === src}
            onClick={() => onChangeSource(src)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className="kh-chip pressable !min-h-7 !px-2.5 !text-xs font-extrabold"
          data-tone={apparatus}
          aria-pressed={bonusOnly}
          onClick={() => onToggleBonusOnly(!bonusOnly)}
        >
          ★ {t.selector.gamBonusOnly}
        </button>
        {source === 'COP' && maxDifficultyLabel && onToggleHideAboveMax && (
          <button
            type="button"
            className="kh-chip pressable !min-h-7 !px-2.5 !text-xs font-bold"
            data-tone={apparatus}
            aria-pressed={hideAboveMax}
            onClick={() => onToggleHideAboveMax(!hideAboveMax)}
          >
            {maxDifficultyLabel}
          </button>
        )}
      </div>
    </div>
  );
}

/** Card for FGI GAM Gold / Silver 2026 skills inside ElementSelectorModal. */
export function GamSkillCard({
  skill,
  apparatus,
  mode,
  count,
  isBonus = false,
  onOpenDetail,
  onAdd,
  onRemove,
}: {
  skill: Skill;
  apparatus: Apparatus;
  mode: SelectorMode;
  count: number;
  isBonus?: boolean;
  onOpenDetail: (skillId: string, count: number) => void;
  onAdd: (skillId: string) => void;
  onRemove: (skillId: string) => void;
}) {
  const { t, lang } = useApp();
  const meta = skill.gamMeta;
  const valueLabel = skill.difficultyValue !== undefined ? formatScore(skill.difficultyValue, lang, 2) : '';
  const badgeText = meta?.kind === 'COMPULSORY_ROW'
    ? fmt(t.selector.gamCompulsoryRow, { n: meta.compulsoryRow ?? 1 })
    : meta?.kind === 'MT_JUMP'
      ? `M${meta.mtMatrix ?? 1}`
      : meta?.kind === 'VAULT'
        ? `Gr.${meta.vaultGroup ?? 'A'}`
        : (skill.codeNumber ?? (skill.difficultyLetter ? skill.difficultyLetter : 'P'));

  return (
    <div
      data-tone={apparatus}
      className={`flex flex-col overflow-hidden rounded-[var(--inner-radius)] border-2 bg-card transition-colors ${
        count > 0 ? 'border-tone-border' : 'border-line'
      }`}
    >
      <div
        className="flex flex-1 cursor-pointer flex-col gap-2 p-3"
        onClick={() => onOpenDetail(skill.id, count)}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <span className="kh-tag !h-5 !px-1.5 !text-[11px] font-black tabular-nums" data-tone={apparatus}>
              {badgeText}
            </span>
            {valueLabel && (
              <span className="text-xs font-extrabold tabular-nums text-muted">
                {valueLabel}
              </span>
            )}
            {skill.elementGroup && meta?.kind !== 'VAULT' && (
              <span className="text-[11px] font-bold text-muted">
                · {fmt(t.selector.groupLabel, { g: ROMAN[skill.elementGroup] })}
              </span>
            )}
          </div>
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            aria-label={t.selector.viewDetails}
            title={t.selector.viewDetails}
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail(skill.id, count);
            }}
          >
            <ArrowUpRight size={16} />
          </button>
        </div>

        <div className="min-w-0 flex-1 text-[0.8125rem] font-semibold leading-snug break-words whitespace-normal text-ink">
          {skill.nameIt ?? skill.nameEn}
        </div>

        {(isBonus || meta?.noDismount || meta?.noDismountExceptLA || meta?.phVariant) && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {isBonus && (
              <span className="kh-tag !h-4 !px-1.5 !text-[10px]" data-tone="OK">
                ★ {t.gamDscore.bonusTotalLabel} +0.50
              </span>
            )}
            {meta?.noDismount && (
              <span className="kh-tag !h-4 !px-1.5 !text-[10px]">
                {lang === 'it' ? 'No uscita' : 'No dismount'}
              </span>
            )}
            {meta?.noDismountExceptLA && (
              <span className="kh-tag !h-4 !px-1.5 !text-[10px]">
                {lang === 'it' ? 'Uscita solo LA' : 'LA dismount only'}
              </span>
            )}
            {meta?.phVariant && (
              <span className="kh-tag !h-4 !px-1.5 !text-[10px]">
                {meta.phVariant}
              </span>
            )}
          </div>
        )}
      </div>

      <SelectorActionBar
        mode={mode}
        count={count}
        onAdd={() => onAdd(skill.id)}
        onRemove={() => onRemove(skill.id)}
      />
    </div>
  );
}
