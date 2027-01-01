import { ArrowUpRight, Check, RotateCcw } from 'lucide-react';
import type { ReactElement, RefObject } from 'react';
import { useApp } from '../../context/AppContext';
import { isGamGoldAllieviProfile, isGamSilverProfile, isGoldAllieveProfile } from '../../context/appStorage';
import { ROMAN, VAULT_GROUPS } from '../../data/apparatus';
import {
  GOLD_AVANZATO_LEVELS,
  GOLD_BASE_LEVELS,
  isEccellenzaElementCappedAtC,
  isEccellenzaLevel,
  parseGoldLevel,
  parseSilverLevel,
  SILVER_GRID_BASE_LEVELS,
} from '../../data/fgiLevels';
import type { DScoreResult } from '../../engine/dscore';
import type {
  Apparatus,
  DifficultyLetter,
  Discipline,
  GamGoldLevel,
  GamSilverLevel,
  GoldAvanzatoLevel,
  GoldLevelId,
  GoldProgram,
  GymnastProfile,
  SilverBaseLevel,
  SilverLevelId,
  Skill,
} from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore } from '../../utils/search';
import { Field, SearchInput, Segmented } from '../common/Controls';
import { SelectorActionBar, type SelectorMode } from '../common/SelectorActionBar';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { SkillIllustration } from '../common/SkillIllustration';
import { DScoreWarningsList } from './FgiRoutineShared';
import { SilverCompositionChips } from './SilverRoutineParts';
import type { SilverTier } from './SilverSelectorParts';

export type ElementCatalog = 'SILVER' | 'GOLD' | 'COP';

/** Computes initial catalog and level defaults from explicit props or the active gymnast profile. */
export function resolveElementSelectorDefaults(params: {
  mode: SelectorMode;
  profile?: GymnastProfile | null;
  silverLevel?: SilverLevelId;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
}): {
  isCopOnly: boolean;
  discipline: Discipline;
  eccLevel?: SilverLevelId;
  defaultCatalog: ElementCatalog;
  defaultSilverBase: SilverBaseLevel;
  defaultSilverTier: SilverTier;
  defaultGoldProgram: GoldProgram;
  defaultGoldLevel: GoldAvanzatoLevel;
  defaultGamSilverLevel: GamSilverLevel;
  defaultGamGoldLevel: GamGoldLevel;
} {
  const { mode, profile, silverLevel, goldLevel, gamGoldLevel, gamSilverLevel } = params;
  const isCopOnly = profile?.regionalProgram === 'NONE' && !silverLevel && !goldLevel && !gamGoldLevel && !gamSilverLevel;
  const discipline: Discipline = profile?.discipline ?? 'MAG';

  const eccLevel: SilverLevelId | undefined = isEccellenzaLevel(silverLevel)
    ? silverLevel
    : (!isCopOnly && mode === 'skills' && profile?.track === 'SILVER' && isEccellenzaLevel(profile?.silverLevel)
        ? profile?.silverLevel
        : undefined);

  const rawPinnedSilverId: SilverLevelId | undefined =
    silverLevel && !isEccellenzaLevel(silverLevel)
      ? silverLevel
      : (discipline === 'WAG' && profile?.track === 'SILVER' && profile?.silverLevel && !isEccellenzaLevel(profile.silverLevel)
          ? profile.silverLevel
          : undefined);
  const parsedPinnedSilver = rawPinnedSilverId ? parseSilverLevel(rawPinnedSilverId) : null;
  const defaultSilverBase: SilverBaseLevel = parsedPinnedSilver && parsedPinnedSilver.baseLevel !== 'LE' ? parsedPinnedSilver.baseLevel : 'LA';
  const defaultSilverTier: SilverTier = parsedPinnedSilver?.tier ?? 'BASE';

  const activeGoldLevelId = goldLevel ?? (isGoldAllieveProfile(profile) ? profile?.goldLevel : undefined);
  const parsedGold = activeGoldLevelId ? parseGoldLevel(activeGoldLevelId) : null;
  const defaultGoldProgram: GoldProgram = parsedGold?.program ?? 'BASE';
  const defaultGoldLevel: GoldAvanzatoLevel = parsedGold?.level ?? 'L3';

  const defaultGamSilverLevel: GamSilverLevel =
    gamSilverLevel ?? (isGamSilverProfile(profile) ? profile?.gamSilverLevel : undefined) ?? 'LA';
  const defaultGamGoldLevel: GamGoldLevel =
    gamGoldLevel ?? (isGamGoldAllieviProfile(profile) ? profile?.gamGoldLevel : undefined) ?? 'A1';

  let defaultCatalog: ElementCatalog = 'COP';
  if (!isCopOnly) {
    if (silverLevel) {
      defaultCatalog = isEccellenzaLevel(silverLevel) ? 'COP' : 'SILVER';
    } else if (goldLevel) {
      defaultCatalog = 'GOLD';
    } else if (gamSilverLevel) {
      defaultCatalog = gamSilverLevel === 'ECCELLENZA' ? 'COP' : 'SILVER';
    } else if (gamGoldLevel) {
      defaultCatalog = gamGoldLevel === 'A6' ? 'COP' : 'GOLD';
    } else if (discipline === 'WAG') {
      if (profile?.track === 'SILVER' && profile?.silverLevel && !isEccellenzaLevel(profile.silverLevel)) {
        defaultCatalog = 'SILVER';
      } else if (isGoldAllieveProfile(profile)) {
        defaultCatalog = 'GOLD';
      }
    } else {
      if (isGamSilverProfile(profile) && profile?.gamSilverLevel && profile.gamSilverLevel !== 'ECCELLENZA') {
        defaultCatalog = 'SILVER';
      } else if (isGamGoldAllieviProfile(profile) && profile?.gamGoldLevel && profile.gamGoldLevel !== 'A6') {
        defaultCatalog = 'GOLD';
      }
    }
  }

  return {
    isCopOnly,
    discipline,
    eccLevel,
    defaultCatalog,
    defaultSilverBase,
    defaultSilverTier,
    defaultGoldProgram,
    defaultGoldLevel,
    defaultGamSilverLevel,
    defaultGamGoldLevel,
  };
}

export interface ElementSelectorFiltersProps {
  discipline: Discipline;
  apparatus: Apparatus;
  catalog: ElementCatalog;
  onChangeCatalog: (next: ElementCatalog) => void;
  // WAG Silver
  silverBase: SilverBaseLevel;
  silverTier: SilverTier;
  colBOnly: boolean;
  onChangeSilverBase: (lvl: SilverBaseLevel) => void;
  onChangeSilverTier: (tier: SilverTier) => void;
  onChangeColBOnly: (colBOnly: boolean) => void;
  // WAG Gold
  goldProgram: GoldProgram;
  goldLevel: GoldAvanzatoLevel;
  onChangeGoldProgram: (prog: GoldProgram) => void;
  onChangeGoldLevel: (lvl: GoldAvanzatoLevel) => void;
  // MAG Silver & Gold
  gamSilverLevel: GamSilverLevel;
  gamGoldLevel: GamGoldLevel;
  onChangeGamSilverLevel: (lvl: GamSilverLevel) => void;
  onChangeGamGoldLevel: (lvl: GamGoldLevel) => void;
}

const MAG_SILVER_LEVELS: readonly GamSilverLevel[] = ['LA', 'LB', 'LC', 'ECCELLENZA'];
const MAG_GOLD_LEVELS: readonly GamGoldLevel[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];

/** Option A 2-level Element Selector filter panel (Silver | Gold | CoP -> level chips). */
export function ElementSelectorFilters({
  discipline,
  apparatus,
  catalog,
  onChangeCatalog,
  silverBase,
  silverTier,
  colBOnly,
  onChangeSilverBase,
  onChangeSilverTier,
  onChangeColBOnly,
  goldProgram,
  goldLevel,
  onChangeGoldProgram,
  onChangeGoldLevel,
  gamSilverLevel,
  gamGoldLevel,
  onChangeGamSilverLevel,
  onChangeGamGoldLevel,
}: ElementSelectorFiltersProps): ReactElement {
  const { t } = useApp();
  const wagGoldLevels = goldProgram === 'BASE' ? GOLD_BASE_LEVELS : GOLD_AVANZATO_LEVELS;

  return (
    <div className="space-y-2.5">
      <Field label={t.selector.catalogLabel}>
        <Segmented<ElementCatalog>
          value={catalog}
          label={t.selector.catalogLabel}
          tone={apparatus}
          onChange={onChangeCatalog}
          options={[
            { value: 'SILVER', label: t.selector.catalogSilver },
            { value: 'GOLD', label: t.selector.catalogGold },
            { value: 'COP', label: t.selector.catalogCop },
          ]}
        />
      </Field>

      {catalog === 'SILVER' && discipline === 'WAG' && (
        <div className="space-y-2">
          <div role="group" aria-label={t.silver.sheet} className="grid grid-cols-4 gap-1.5">
            {SILVER_GRID_BASE_LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                className="kh-chip pressable !min-h-8 !justify-center !px-2 !text-xs font-extrabold"
                data-tone={apparatus}
                aria-pressed={silverBase === lvl}
                onClick={() => onChangeSilverBase(lvl)}
              >
                {lvl}
              </button>
            ))}
          </div>
          <Segmented
            value={silverTier}
            label={t.silver.tier}
            tone={apparatus}
            onChange={onChangeSilverTier}
            options={[
              { value: 'BASE', label: t.silver.tierBase },
              { value: 'AVANZATO', label: t.silver.tierAvanzato },
            ]}
          />
          {silverTier === 'AVANZATO' && (
            <Segmented
              value={colBOnly ? 'B' : 'ALL'}
              label={t.selector.silverColBOnly}
              tone={apparatus}
              onChange={(v) => onChangeColBOnly(v === 'B')}
              options={[
                { value: 'ALL', label: t.selector.silverColAll },
                { value: 'B', label: t.selector.silverColBOnly },
              ]}
            />
          )}
        </div>
      )}

      {catalog === 'SILVER' && discipline === 'MAG' && (
        <div role="group" aria-label={t.gam.silverLevel} className="grid grid-cols-4 gap-1.5">
          {MAG_SILVER_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              className="kh-chip pressable !min-h-8 !justify-center !px-2 !text-xs font-extrabold"
              data-tone={apparatus}
              aria-pressed={gamSilverLevel === lvl}
              onClick={() => onChangeGamSilverLevel(lvl)}
            >
              {t.gam.silverLevels[lvl]}
            </button>
          ))}
        </div>
      )}

      {catalog === 'GOLD' && discipline === 'WAG' && (
        <div className="space-y-2">
          <Segmented
            value={goldProgram}
            label={t.gold.programType}
            tone={apparatus}
            onChange={onChangeGoldProgram}
            options={[
              { value: 'BASE', label: t.gold.programBase },
              { value: 'AVANZATO', label: t.gold.programAvanzato },
            ]}
          />
          <div role="group" aria-label={t.gold.level} className="flex flex-wrap gap-1.5">
            {wagGoldLevels.map((lvl) => (
              <button
                key={lvl}
                type="button"
                className="kh-chip pressable !min-h-8 !px-3 !text-xs font-extrabold tabular-nums"
                data-tone={apparatus}
                aria-pressed={goldLevel === lvl}
                onClick={() => onChangeGoldLevel(lvl)}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>
      )}

      {catalog === 'GOLD' && discipline === 'MAG' && (
        <div role="group" aria-label={t.gam.goldLevel} className="grid grid-cols-6 gap-1.5">
          {MAG_GOLD_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              className="kh-chip pressable !min-h-8 !justify-center !px-1.5 !text-xs font-extrabold tabular-nums"
              data-tone={apparatus}
              aria-pressed={gamGoldLevel === lvl}
              onClick={() => onChangeGamGoldLevel(lvl)}
            >
              {t.gam.goldLevels[lvl]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Inline Group and Difficulty chip filters shown whenever a CoP-style catalog is active. */
export function ElementSelectorCopFacets({
  apparatus,
  isVT,
  groupOptions,
  letterOptions,
  selectedGroups,
  selectedLetters,
  onToggleGroup,
  onToggleLetter,
}: {
  apparatus: Apparatus;
  isVT: boolean;
  groupOptions: readonly number[];
  letterOptions: readonly DifficultyLetter[];
  selectedGroups: ReadonlySet<number>;
  selectedLetters: ReadonlySet<DifficultyLetter>;
  onToggleGroup: (g: number) => void;
  onToggleLetter: (letter: DifficultyLetter) => void;
}): ReactElement {
  const { t, lang } = useApp();

  return (
    <div className="space-y-2.5">
      <div>
        <div className="kh-label">{isVT ? t.routinesTab.vaultGroup : t.selector.groupFilter}</div>
        <div
          role="group"
          aria-label={isVT ? t.routinesTab.vaultGroup : t.selector.groupFilter}
          className="flex flex-wrap gap-1.5"
        >
          {groupOptions.map((g) => {
            const pressed = selectedGroups.has(g);
            const titleText = isVT
              ? VAULT_GROUPS.find((vg) => vg.group === g)?.name[lang]
              : fmt(t.selector.groupLabel, { g: ROMAN[g] });
            return (
              <button
                key={g}
                type="button"
                className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                data-tone={apparatus}
                aria-pressed={pressed}
                title={titleText}
                onClick={() => onToggleGroup(g)}
              >
                {ROMAN[g]}
              </button>
            );
          })}
        </div>
      </div>

      {!isVT && letterOptions.length > 0 && (
        <div>
          <div className="kh-label">{t.selector.difficultyFilter}</div>
          <div role="group" aria-label={t.selector.difficultyFilter} className="flex flex-wrap gap-1.5">
            {letterOptions.map((letter) => (
              <button
                key={letter}
                type="button"
                className="kh-chip pressable !min-h-8 !px-2.5 !text-xs tabular-nums"
                data-tone={apparatus}
                aria-pressed={selectedLetters.has(letter)}
                onClick={() => onToggleLetter(letter)}
              >
                {letter}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Scroll-up sticky quick-filter bar inside ElementSelectorModal. */
export function ElementSelectorStickyBar({
  stickyVisible,
  inputRef,
  query,
  onQueryChange,
  onClearQuery,
  onConfirmSearch,
  showCopFacetFilters,
  isVT,
  apparatus,
  groupOptions,
  letterOptions,
  selectedGroups,
  selectedLetters,
  hasCopFacetFilters,
  onToggleGroup,
  onToggleLetter,
  onResetFilters,
}: {
  stickyVisible: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (next: string) => void;
  onClearQuery: () => void;
  onConfirmSearch: () => void;
  showCopFacetFilters: boolean;
  isVT: boolean;
  apparatus: Apparatus;
  groupOptions: readonly number[];
  letterOptions: readonly DifficultyLetter[];
  selectedGroups: ReadonlySet<number>;
  selectedLetters: ReadonlySet<DifficultyLetter>;
  hasCopFacetFilters: boolean;
  onToggleGroup: (g: number) => void;
  onToggleLetter: (letter: DifficultyLetter) => void;
  onResetFilters: () => void;
}): ReactElement {
  const { t } = useApp();

  return (
    <div className="sticky -top-[1.125rem] sm:-top-[1.375rem] z-20 -mx-[1.125rem] sm:-mx-6 h-0 overflow-visible">
      <div
        aria-hidden={!stickyVisible}
        inert={!stickyVisible || undefined}
        style={{ backgroundColor: 'var(--bg-card-solid)' }}
        className={cn(
          'space-y-1.5 border-b border-line px-[1.125rem] py-2 shadow-md sm:px-6 transition-all duration-200 motion-reduce:transition-none',
          stickyVisible ? 'translate-y-0 opacity-100 pointer-events-auto' : '-translate-y-3 opacity-0 pointer-events-none',
        )}
      >
        <SearchInput
          inputRef={inputRef}
          size="sm"
          value={query}
          onChange={onQueryChange}
          onClear={onClearQuery}
          clearLabel={t.common.clear}
          onKeyDown={(e) => { if (e.key === 'Enter') onConfirmSearch(); }}
          placeholder={t.selector.searchElements}
          ariaLabel={t.selector.searchElements}
          tabIndex={stickyVisible ? undefined : -1}
        />
        {showCopFacetFilters && (
          <div className="flex flex-wrap items-center gap-1">
            {groupOptions.map((g) => (
              <button
                key={g}
                type="button"
                className="kh-chip pressable !min-h-7 !px-2 !text-[11px]"
                data-tone={apparatus}
                aria-pressed={selectedGroups.has(g)}
                onClick={() => onToggleGroup(g)}
                tabIndex={stickyVisible ? undefined : -1}
              >
                {ROMAN[g]}
              </button>
            ))}
            {hasCopFacetFilters && (
              <button
                type="button"
                className="kh-chip pressable !min-h-7 !px-2 !text-[11px]"
                onClick={onResetFilters}
                tabIndex={stickyVisible ? undefined : -1}
              >
                <RotateCcw size={11} /> {t.selector.resetFilters}
              </button>
            )}
          </div>
        )}
        {showCopFacetFilters && !isVT && letterOptions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {letterOptions.map((letter) => (
              <button
                key={letter}
                type="button"
                className="kh-chip pressable !min-h-7 !px-2 !text-[11px] tabular-nums"
                data-tone={apparatus}
                aria-pressed={selectedLetters.has(letter)}
                onClick={() => onToggleLetter(letter)}
                tabIndex={stickyVisible ? undefined : -1}
              >
                {letter}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Standard CoP 2025-2028 / Custom skill card inside ElementSelectorModal. */
export function CopSkillCard({
  skill,
  apparatus,
  mode,
  count,
  eccLevel,
  onConfirmSearch,
  onLightbox,
  onOpenDetail,
  onAdd,
  onRemove,
}: {
  skill: Skill;
  apparatus: Apparatus;
  mode: SelectorMode;
  count: number;
  eccLevel?: SilverLevelId;
  onConfirmSearch: () => void;
  onLightbox: (skill: Skill) => void;
  onOpenDetail: (skillId: string, count: number) => void;
  onAdd: (skillId: string) => void;
  onRemove: (skillId: string) => void;
}) {
  const { t, lang, skillName } = useApp();
  const isVT = apparatus === 'VT';
  const name = skillName(skill);
  const showEponym = Boolean(skill.eponym && skill.eponym !== name);
  const dvBadge = isVT
    ? (skill.difficultyValue !== undefined ? `D ${formatScore(skill.difficultyValue, lang, 2)}` : '')
    : (skill.difficultyLetter && isEccellenzaElementCappedAtC(eccLevel, apparatus, skill.difficultyValue)
        ? `${skill.difficultyLetter} → C`
        : (skill.difficultyLetter ?? ''));

  return (
    <div
      data-tone={apparatus}
      className={`kh-cv-card flex flex-col overflow-hidden rounded-[var(--inner-radius)] border-2 bg-card transition-colors ${
        count > 0 ? 'border-tone-border' : 'border-line'
      }`}
    >
      <div
        className="flex flex-1 cursor-pointer flex-col gap-2.5 p-3"
        onClick={() => onOpenDetail(skill.id, count)}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            className="flex-none rounded-xl transition-transform active:scale-95"
            aria-label={t.selector.zoomIllustration}
            onClick={(e) => {
              e.stopPropagation();
              onConfirmSearch();
              onLightbox(skill);
            }}
          >
            <SkillIllustration skill={skill} className="size-20" fallbackSize={64} />
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-bold tabular-nums text-muted">
                {skill.codeNumber ?? (skill.source === 'CUSTOM' ? t.selector.custom : '')}
              </span>
              {dvBadge && (
                <span
                  className={isVT ? 'flex-none font-extrabold tabular-nums text-ink' : 'kh-tag flex-none !text-sm !font-extrabold tabular-nums'}
                  data-tone={isVT ? undefined : apparatus}
                >
                  {dvBadge}
                </span>
              )}
            </div>

            <div className="flex items-start gap-2">
              <ShorthandSymbol skill={skill} size={28} className="mt-0.5 !rounded-lg" />
              <div className="min-w-0 flex-1">
                {showEponym && (
                  <div className="text-[0.875rem] font-extrabold leading-snug break-words whitespace-normal text-ink">
                    {skill.eponym}
                  </div>
                )}
                <div className="text-[0.8125rem] font-semibold leading-snug break-words whitespace-normal text-ink">
                  {name}
                </div>
              </div>
            </div>

            <div className="mt-auto flex items-center justify-between gap-2 pt-1">
              <span className="text-[0.75rem] font-bold text-muted">
                {skill.elementGroup ? fmt(t.selector.groupLabel, { g: ROMAN[skill.elementGroup] }) : ''}
              </span>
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
          </div>
        </div>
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

/** Sticky footer for ElementSelectorModal across routine, vault, and skills modes. */
export function ElementSelectorFooter({
  mode,
  apparatus,
  totalSelectedCount,
  shownDScore,
  dScoreResult,
  selectedVaultSkill,
  selectedSkillsCount,
  onClose,
}: {
  mode: SelectorMode;
  apparatus: Apparatus;
  totalSelectedCount?: number;
  shownDScore?: number;
  dScoreResult?: DScoreResult;
  selectedVaultSkill?: Skill;
  selectedSkillsCount: number;
  onClose: () => void;
}) {
  const { t, lang, skillName } = useApp();
  const meta = dScoreResult?.fgiMeta;
  const isGamMeta =
    meta &&
    (meta.program === 'GAM_GOLD_A1' ||
      meta.program === 'GAM_GOLD_FREE' ||
      meta.program === 'GAM_SILVER_FREE' ||
      meta.program === 'GAM_SILVER_ECCELLENZA');

  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        {mode === 'routine' ? (
          <>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className="font-bold text-muted tabular-nums">
                {totalSelectedCount === 1
                  ? t.selector.oneElementInRoutine
                  : fmt(t.selector.elementsInRoutine, { n: totalSelectedCount ?? 0 })}
              </span>
              <span className="font-extrabold text-sm tabular-nums text-ink">
                D {formatScore(shownDScore, lang, 2)}
              </span>
              {dScoreResult && dScoreResult.warnings.length > 0 && (
                <DScoreWarningsList warnings={dScoreResult.warnings} breakdown={dScoreResult.breakdown} />
              )}
            </div>
            {dScoreResult?.silverComposition ? (
              <SilverCompositionChips composition={dScoreResult.silverComposition} apparatus={apparatus} compact />
            ) : isGamMeta && meta ? (
              <div className="flex flex-wrap items-center gap-1">
                <span className="kh-tag !h-5 !px-2 !text-[10px] tabular-nums" data-tone={apparatus}>
                  {t.gamDscore.veLabel} {formatScore(meta.gamVeTotal ?? 0, lang, 2)}
                </span>
                {(meta.gamBonusTotal ?? 0) > 0 && (
                  <span className="kh-tag !h-5 !px-2 !text-[10px] tabular-nums" data-tone="OK">
                    +{formatScore(meta.gamBonusTotal!, lang, 2)} {t.gamDscore.bonusTotalLabel}
                  </span>
                )}
                {meta.program === 'GAM_SILVER_ECCELLENZA' && (
                  <span className="kh-tag !h-5 !px-2 !text-[10px] tabular-nums">
                    {t.dscore.eg} {formatScore(meta.ecTotal ?? 0, lang, 2)}
                  </span>
                )}
              </div>
            ) : meta && meta.program !== 'ECCELLENZA' ? (
              <div className="flex flex-wrap items-center gap-1">
                {meta.mandatoryRows?.map((mr) => (
                  <span key={mr.row} data-tone={mr.satisfied ? 'OK' : 'NEUTRAL'} className="inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums">
                    {mr.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    {fmt(t.goldDscore.mandatoryRow, { n: mr.row })}
                  </span>
                ))}
                {meta.ecRows?.map((ec) => (
                  <span key={ec.row} data-tone={ec.satisfied ? 'OK' : 'NEUTRAL'} className="inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums">
                    {ec.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    {fmt(t.goldDscore.ecRow, { n: ec.row })}
                  </span>
                ))}
              </div>
            ) : dScoreResult?.components ? (
              <div className="flex flex-wrap items-center gap-1">
                {dScoreResult.components.elementGroups.map((g) => (
                  <span
                    key={g.group}
                    data-tone={g.satisfied ? 'OK' : 'NEUTRAL'}
                    className="inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums"
                  >
                    {g.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    {ROMAN[g.group]}
                  </span>
                ))}
              </div>
            ) : null}
          </>
        ) : mode === 'vault' ? (
          <div className="break-words whitespace-normal leading-snug text-xs font-bold text-muted tabular-nums">
            {selectedVaultSkill
              ? `${skillName(selectedVaultSkill)}${selectedVaultSkill.difficultyValue !== undefined ? ` · D ${formatScore(selectedVaultSkill.difficultyValue, lang, 2)}` : ''}`
              : t.common.none}
          </div>
        ) : (
          <div className="text-xs font-bold text-muted tabular-nums">
            {fmt(t.skillsTab.count, { n: selectedSkillsCount })}
          </div>
        )}
      </div>
      <button
        type="button"
        className="kh-btn pressable flex-none"
        data-variant="tone"
        data-tone={apparatus}
        onClick={onClose}
      >
        <Check size={18} strokeWidth={2.8} /> {t.common.done}
      </button>
    </div>
  );
}
