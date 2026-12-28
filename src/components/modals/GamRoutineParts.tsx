import { ArrowUpRight, Check, Sparkles } from 'lucide-react';
import { type ReactElement, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ROMAN } from '../../data/apparatus';
import type { DScoreResult } from '../../engine/dscore';
import type {
  Apparatus,
  Discipline,
  GamBonusDefinition,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  GoldLevelId,
  GoldL5Bonus,
} from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore } from '../../utils/search';
import { Stepper, SwitchRow } from '../common/Controls';
import { EmptyHint } from '../common/Tile';
import { DScoreWarningsList } from './FgiRoutineShared';
import { GamMtPairEditor, GamVaultEditor } from './GamRoutineVaultEditors';
import {
  EccellenzaDScoreBar,
  FgiDeductionTags,
  GoldAvanzatoDScoreBar,
  GoldBaseDScoreBar,
} from './GoldRoutineParts';
import { SilverDScoreBar } from './SilverRoutineParts';

export { GamMtPairEditor, GamVaultEditor };

function ElementGroupChips({
  groups,
}: {
  groups: NonNullable<DScoreResult['components']>['elementGroups'];
}) {
  const { lang } = useApp();
  if (groups.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {groups.map((g) => (
        <span
          key={g.group}
          data-tone={g.satisfied ? 'OK' : 'NEUTRAL'}
          className="inline-flex items-center gap-1 rounded-full bg-tone px-2 py-0.5 text-[11px] font-extrabold text-tone-ink"
        >
          {g.satisfied && <Check size={11} strokeWidth={3} />}
          {ROMAN[g.group]} {g.awarded > 0 ? formatScore(g.awarded, lang, 2) : '–'}
        </span>
      ))}
    </div>
  );
}

/** Live GAM Gold / Silver D-Score & VE breakdown bar. */
export function GamDScoreBar({
  apparatus,
  dResult,
  shownD,
  useManualDScore,
  isA1 = false,
  isEccellenza = false,
}: {
  apparatus: Apparatus;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
  isA1?: boolean;
  isEccellenza?: boolean;
}) {
  const { t, lang } = useApp();
  const comp = dResult.components;
  const meta = dResult.fgiMeta;
  const deductions = dResult.fgiDeductions ?? [];
  const rawCv = comp ? Math.max(0, comp.connectionTotal - (meta?.gamBonusTotal ?? 0)) : 0;

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          {isA1 ? (
            <span className="kh-tag tabular-nums" data-tone={apparatus}>
              {apparatus === 'VT'
                ? `${t.gamDscore.startingScore15}`
                : `${t.gamDscore.startingScore15} · ${comp?.countedCount ?? 0}/${comp?.maxCounted ?? 10}`}
            </span>
          ) : (
            <span className="kh-tag tabular-nums" data-tone={apparatus}>
              {t.gamDscore.veLabel} {comp?.countedCount ?? 0}/{comp?.maxCounted ?? 8} · {formatScore(comp?.difficultyValueTotal ?? 0, lang, 2)}
            </span>
          )}
          {meta?.gamMaxDifficulty && (
            <span className="kh-tag tabular-nums">
              {fmt(t.gamDscore.maxDifficultyLabel, { letter: meta.gamMaxDifficulty })}
            </span>
          )}
          {isEccellenza && (
            <span className="kh-tag tabular-nums">
              {t.dscore.eg} {formatScore(comp?.elementGroupTotal ?? 0, lang, 2)}
            </span>
          )}
          {(meta?.gamBonusTotal ?? 0) > 0 && (
            <span className="kh-tag tabular-nums" data-tone="OK">
              +{formatScore(meta!.gamBonusTotal!, lang, 2)} {t.gamDscore.bonusTotalLabel}
            </span>
          )}
          {comp && comp.dismountBonus > 0 && (
            <span className="kh-tag tabular-nums" data-tone="OK">
              +{formatScore(comp.dismountBonus, lang, 2)} {t.dscore.dmt}
            </span>
          )}
          {rawCv > 0 && (
            <span className="kh-tag tabular-nums" data-tone="PB">
              +{formatScore(rawCv, lang, 2)} {t.dscore.cv}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
            {useManualDScore ? t.dscore.manualOverride : t.routinesTab.dScore}
          </span>
          <span className="text-lg font-extrabold tabular-nums">
            {formatScore(shownD, lang, 2)}
          </span>
        </div>
      </div>

      {isEccellenza && comp && <ElementGroupChips groups={comp.elementGroups} />}

      <FgiDeductionTags deductions={deductions} />
      <DScoreWarningsList warnings={dResult.warnings} />
    </div>
  );
}

/** Single-toggle bonus picker grouped by GB1–GB6 (max 1 per group, max 4 total + optional PH National Final extra). */
export function GamBonusToggleList({
  apparatus,
  bonuses,
  selectedIds,
  onChange,
  showNationalExtraToggle = false,
  nationalExtraEnabled = false,
  onToggleNationalExtra,
  disabled = false,
}: {
  apparatus: Apparatus;
  bonuses: readonly GamBonusDefinition[];
  selectedIds: readonly string[];
  onChange: (nextIds: string[]) => void;
  showNationalExtraToggle?: boolean;
  nationalExtraEnabled?: boolean;
  onToggleNationalExtra?: (enabled: boolean) => void;
  disabled?: boolean;
}) {
  const { t, lang } = useApp();
  const [selectedOnly, setSelectedOnly] = useState(false);

  const grouped = useMemo(() => {
    const map = new Map<string, GamBonusDefinition[]>();
    for (const def of bonuses) {
      const list = map.get(def.group) ?? [];
      list.push(def);
      map.set(def.group, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  }, [bonuses]);

  if (bonuses.length === 0 && !showNationalExtraToggle) return null;

  const selectedSet = new Set(selectedIds);
  const selectedByGroup = new Map<string, string>();
  for (const def of bonuses) {
    if (selectedSet.has(def.id)) {
      selectedByGroup.set(def.group, def.id);
    }
  }
  const activeCount = selectedByGroup.size;

  const toggleBonus = (def: GamBonusDefinition) => {
    if (disabled) return;
    if (selectedSet.has(def.id)) {
      onChange(selectedIds.filter((id) => id !== def.id));
      return;
    }
    const prevInGroup = selectedByGroup.get(def.group);
    if (!prevInGroup && activeCount >= 4) return;
    const filtered = prevInGroup ? selectedIds.filter((id) => id !== prevInGroup) : [...selectedIds];
    onChange([...filtered, def.id]);
  };

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="kh-label !mb-0">{t.gamDscore.bonusesTitle}</span>
          <span className="kh-tag !h-5 !px-2 !text-[11px] tabular-nums" data-tone={activeCount > 0 ? 'OK' : undefined}>
            {activeCount}/4
          </span>
        </div>
        {bonuses.length > 0 && (
          <button
            type="button"
            className="kh-chip pressable !min-h-7 !px-2.5 !text-[11px] font-extrabold"
            data-tone={apparatus}
            aria-pressed={selectedOnly}
            onClick={() => setSelectedOnly((v) => !v)}
          >
            {t.selector.gamBonusOnly}
          </button>
        )}
      </div>

      {showNationalExtraToggle && onToggleNationalExtra && (
        <SwitchRow
          label={t.gamDscore.nationalExtraBonusLabel}
          checked={nationalExtraEnabled}
          onChange={onToggleNationalExtra}
        />
      )}

      <div className={cn('space-y-2.5', disabled && 'opacity-50')}>
        {grouped.map(([group, items]) => {
          const visibleItems = selectedOnly ? items.filter((item) => selectedSet.has(item.id)) : items;
          if (visibleItems.length === 0) return null;
          const groupNum = group.replace(/^GB/i, '');
          const groupSelected = selectedByGroup.has(group);
          const groupLocked = disabled || (!groupSelected && activeCount >= 4);

          return (
            <div key={group} className="space-y-1">
              <div className="flex items-center gap-1.5 px-0.5 text-[11px] font-extrabold uppercase tracking-[0.05em] text-muted">
                <span>{fmt(t.gamDscore.bonusGroupLabel, { n: groupNum })}</span>
                {groupSelected && <Check size={11} strokeWidth={3} className="text-ink" aria-hidden="true" />}
              </div>
              <div className="space-y-1">
                {visibleItems.map((item) => {
                  const isSelected = selectedSet.has(item.id);
                  const rowDisabled = disabled || (!isSelected && groupLocked);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={rowDisabled}
                      data-tone={apparatus}
                      aria-pressed={isSelected}
                      onClick={() => toggleBonus(item)}
                      className={cn(
                        'pressable flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors',
                        isSelected
                          ? 'border-tone-border bg-tone-soft'
                          : 'border-line bg-card hover:bg-hover',
                        rowDisabled && 'cursor-not-allowed opacity-50 hover:bg-card',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-5 flex-none place-items-center rounded-md border text-xs',
                          isSelected ? 'border-tone-border bg-tone text-tone-ink' : 'border-line bg-inset text-transparent',
                        )}
                        aria-hidden="true"
                      >
                        <Check size={12} strokeWidth={3} />
                      </span>
                      <span className="min-w-0 flex-1 text-xs font-semibold leading-snug text-ink break-words whitespace-normal">
                        {item.labelIt}
                      </span>
                      <span className="kh-tag !h-5 flex-none !px-1.5 !text-[10px] tabular-nums">
                        {item.valueNote} · +{formatScore(0.5, lang, 2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        {selectedOnly && activeCount === 0 && (
          <EmptyHint variant="inset">{t.common.noMatches}</EmptyHint>
        )}
      </div>
    </div>
  );
}

/** One-tap A1 compulsory routine loader + single +0.50 bonus toggle. */
export function GamA1CompulsoryCard({
  apparatus,
  hasLoadedAll,
  onLoadCompulsory,
  a1BonusEnabled,
  onToggleA1Bonus,
  isVT = false,
}: {
  apparatus: Apparatus;
  hasLoadedAll: boolean;
  onLoadCompulsory: () => void;
  a1BonusEnabled: boolean;
  onToggleA1Bonus: (enabled: boolean) => void;
  isVT?: boolean;
}) {
  const { t } = useApp();

  return (
    <div className="rounded-2xl border border-tone-border bg-tone-soft p-3 space-y-2.5" data-tone={apparatus}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-xs font-extrabold uppercase tracking-[0.04em] text-tone-ink" data-tone-ink>
            {t.gamDscore.a1CompulsoryPicker}
          </div>
          {!isVT && (
            <p className="text-xs font-semibold text-muted">{t.gamDscore.a1CompulsoryHint}</p>
          )}
        </div>
        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          data-variant="tone"
          data-tone={apparatus}
          onClick={onLoadCompulsory}
        >
          {hasLoadedAll ? <Check size={14} strokeWidth={2.8} /> : <Sparkles size={14} />}
          <span>{t.gamDscore.loadA1Compulsory}</span>
        </button>
      </div>
      <SwitchRow
        label={t.gamDscore.a1BonusLabel}
        checked={a1BonusEnabled}
        onChange={onToggleA1Bonus}
      />
    </div>
  );
}

/** Unified non-VT live D-Score breakdown bar across GAM, WAG FGI, and standard CoP routines. */
export function RoutineDScoreBar({
  apparatus,
  discipline,
  dResult,
  shownD,
  useManualDScore,
  isGamRoutine,
  isGamGoldA1,
  isGamSilverEccellenza,
  isEccellenza,
  isPureSilverGrid,
  isGoldBase,
  isGoldAvanzato,
  activeGoldLevel,
  goldL5Bonus,
  onChangeGoldL5Bonus,
}: {
  apparatus: Apparatus;
  discipline: Discipline;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
  isGamRoutine: boolean;
  isGamGoldA1: boolean;
  isGamSilverEccellenza: boolean;
  isEccellenza: boolean;
  isPureSilverGrid: boolean;
  isGoldBase: boolean;
  isGoldAvanzato: boolean;
  activeGoldLevel?: GoldLevelId;
  goldL5Bonus: GoldL5Bonus;
  onChangeGoldL5Bonus: (next: GoldL5Bonus) => void;
}) {
  const { t, lang } = useApp();
  if (isGamRoutine) {
    return (
      <GamDScoreBar
        apparatus={apparatus}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        isA1={isGamGoldA1}
        isEccellenza={isGamSilverEccellenza}
      />
    );
  }
  if (isEccellenza) {
    return (
      <EccellenzaDScoreBar
        apparatus={apparatus}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
      />
    );
  }
  if (isPureSilverGrid) {
    return (
      <SilverDScoreBar
        apparatus={apparatus}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
      />
    );
  }
  if (isGoldBase) {
    return (
      <GoldBaseDScoreBar
        apparatus={apparatus}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
      />
    );
  }
  if (isGoldAvanzato && activeGoldLevel) {
    return (
      <GoldAvanzatoDScoreBar
        apparatus={apparatus}
        goldLevel={activeGoldLevel}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        l5Bonus={goldL5Bonus}
        onChangeL5Bonus={onChangeGoldL5Bonus}
      />
    );
  }

  const comp = dResult.components;
  const egLabel = discipline === 'MAG' ? t.dscore.eg : t.dscore.cr;

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="kh-tag" data-tone={apparatus}>
            {t.dscore.dv} {comp?.countedCount ?? 0}/{comp?.maxCounted ?? 8} · {formatScore(comp?.difficultyValueTotal ?? 0, lang, 2)}
          </span>
          <span className="kh-tag">
            {egLabel} {formatScore(comp?.elementGroupTotal ?? 0, lang, 2)}
          </span>
          {comp && comp.dismountBonus > 0 && (
            <span className="kh-tag" data-tone="OK">+{formatScore(comp.dismountBonus, lang, 2)} {t.dscore.dmt}</span>
          )}
          {comp && (comp.connectionTotal > 0 || comp.seriesBonusTotal > 0) && (
            <span className="kh-tag" data-tone="PB">
              +{formatScore(comp.connectionTotal + comp.seriesBonusTotal, lang, 2)} {t.dscore.cv}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
            {useManualDScore ? t.dscore.manualOverride : t.routinesTab.dScore}
          </span>
          <span className="text-lg font-extrabold tabular-nums">
            {formatScore(shownD, lang, 2)}
          </span>
        </div>
      </div>
      {comp && <ElementGroupChips groups={comp.elementGroups} />}
      <DScoreWarningsList warnings={dResult.warnings} />
    </div>
  );
}

/** Dispatches the appropriate GAM VT or Mini-Trampoline editor inside RoutineBuilderModal. */
export function GamPairOrVaultSection({
  isVT,
  isMT,
  isGamGoldA1,
  isGamGoldFree,
  isGamSilverFree,
  activeGamGoldLevel,
  activeGamSilverLevel,
  activeGamSilverAge,
  vault1Id,
  vault2Id,
  onChangeVault1,
  onChangeVault2,
  dResult,
  shownD,
  useManualDScore,
  onToggleManual,
  manualDScore,
  onChangeManualD,
}: {
  isVT: boolean;
  isMT: boolean;
  isGamGoldA1: boolean;
  isGamGoldFree: boolean;
  isGamSilverFree: boolean;
  activeGamGoldLevel?: GamGoldLevel;
  activeGamSilverLevel: GamSilverLevel;
  activeGamSilverAge?: GamSilverAgeGroup;
  vault1Id: string | undefined;
  vault2Id: string | undefined;
  onChangeVault1: (id: string | undefined) => void;
  onChangeVault2: (id: string | undefined) => void;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
  onToggleManual: (val: boolean) => void;
  manualDScore: number | undefined;
  onChangeManualD: (val: number | undefined) => void;
}) {
  const goldVaultLevel = isVT && isGamGoldFree && activeGamGoldLevel && activeGamGoldLevel !== 'A1'
    ? activeGamGoldLevel
    : undefined;
  const silverVaultLevel = !goldVaultLevel && isVT && isGamSilverFree && activeGamSilverLevel !== 'ECCELLENZA'
    ? activeGamSilverLevel
    : undefined;

  if (goldVaultLevel || silverVaultLevel) {
    return (
      <GamVaultEditor
        gamGoldLevel={goldVaultLevel}
        gamSilverLevel={silverVaultLevel}
        gamSilverAgeGroup={silverVaultLevel ? activeGamSilverAge : undefined}
        vault1Id={vault1Id}
        vault2Id={vault2Id}
        onChangeVault1={onChangeVault1}
        onChangeVault2={onChangeVault2}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        onToggleManual={onToggleManual}
        manualDScore={manualDScore}
        onChangeManualD={onChangeManualD}
      />
    );
  }
  if (isMT && isGamSilverFree && activeGamSilverLevel !== 'ECCELLENZA') {
    return (
      <GamMtPairEditor
        level={activeGamSilverLevel}
        ageGroup={activeGamSilverAge}
        jump1Id={vault1Id}
        jump2Id={vault2Id}
        onChangeJump1={onChangeVault1}
        onChangeJump2={onChangeVault2}
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        onToggleManual={onToggleManual}
        manualDScore={manualDScore}
        onChangeManualD={onChangeManualD}
      />
    );
  }
  if (isVT && isGamGoldA1) {
    return (
      <GamDScoreBar
        apparatus="VT"
        dResult={dResult}
        shownD={shownD}
        useManualDScore={useManualDScore}
        isA1
      />
    );
  }
  return null;
}

export interface FgiExtrasConfig {
  apparatus: Apparatus;
  isVT?: boolean;
  // GAM A1 compulsory
  isGamGoldA1?: boolean;
  hasLoadedA1All?: boolean;
  onLoadA1Compulsory?: () => void;
  gamA1BonusEnabled?: boolean;
  onToggleGamA1Bonus?: (enabled: boolean) => void;
  // GAM PH no-pommels (CSM)
  showGamPhNoPommelsToggle?: boolean;
  isGamGoldFree?: boolean;
  gamPhNoPommels?: boolean;
  onChangeGamPhNoPommels?: (next: boolean) => void;
  // GAM GB1-GB6 bonuses & PH National Final extra
  gamBonuses?: readonly GamBonusDefinition[];
  gamBonusIds?: readonly string[];
  onChangeGamBonusIds?: (nextIds: string[]) => void;
  hasGamNationalExtra?: boolean;
  gamNationalExtraBonus?: boolean;
  onToggleGamNationalExtra?: (enabled: boolean) => void;
  gamBonusesDisabled?: boolean;
  // Gold Avanzato L5 CoP bonus steppers
  showGoldL5Steppers?: boolean;
  goldL5Bonus?: GoldL5Bonus;
  onChangeGoldL5Bonus?: (next: GoldL5Bonus) => void;
}

/** True when at least one FGI bonus or rule control applies to the routine. */
export function hasFgiExtras(config: FgiExtrasConfig | undefined): boolean {
  if (!config) return false;
  return Boolean(
    config.isGamGoldA1
      || config.showGamPhNoPommelsToggle
      || (config.gamBonuses?.length ?? 0) > 0
      || config.hasGamNationalExtra
      || config.showGoldL5Steppers,
  );
}

/** Counts active FGI bonuses and rule toggles for badge display. */
export function countActiveFgiExtras(config: FgiExtrasConfig | undefined): number {
  if (!config) return 0;
  return (config.gamBonusIds?.length ?? 0)
    + Number(Boolean(config.gamNationalExtraBonus))
    + Number(Boolean(config.gamA1BonusEnabled))
    + Number(Boolean(config.gamPhNoPommels))
    + (config.goldL5Bonus
      ? Number(config.goldL5Bonus.copCrCount > 0) + Number(config.goldL5Bonus.copCvCount > 0)
      : 0);
}

/** Text-only trigger button opening the Skill Selection modal's Bonuses & Rules tab. */
export function FgiExtrasSummaryButton({
  config,
  onOpen,
}: {
  config: FgiExtrasConfig;
  onOpen: () => void;
}): ReactElement | null {
  const { t } = useApp();
  if (!hasFgiExtras(config)) return null;
  const count = countActiveFgiExtras(config);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="pressable flex w-full items-center justify-between gap-2 rounded-2xl border border-line bg-inset px-3.5 py-2.5 text-left transition-colors hover:bg-hover"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate text-xs font-extrabold uppercase tracking-[0.04em] text-ink">
          {t.selector.fgiExtrasLabel}
        </span>
        {count > 0 && (
          <span className="kh-tag !h-5 !px-1.5 !text-[11px] tabular-nums" data-tone={config.apparatus}>
            {count}
          </span>
        )}
      </span>
      <ArrowUpRight size={15} className="flex-none text-muted" aria-hidden="true" />
    </button>
  );
}

/** Panel rendered inside the Skill Selection modal's Bonuses & Rules tab. */
export function FgiExtrasPanel({ config }: { config: FgiExtrasConfig }): ReactElement | null {
  const { t } = useApp();
  if (!hasFgiExtras(config)) return null;
  const l5Bonus = config.goldL5Bonus ?? { copCrCount: 0, copCvCount: 0 };
  const showBonuses = ((config.gamBonuses?.length ?? 0) > 0 || Boolean(config.hasGamNationalExtra))
    && Boolean(config.onChangeGamBonusIds);

  return (
    <div className="space-y-3">
      {config.isGamGoldA1 && config.onLoadA1Compulsory && config.onToggleGamA1Bonus && (
        <GamA1CompulsoryCard
          apparatus={config.apparatus}
          hasLoadedAll={Boolean(config.hasLoadedA1All)}
          onLoadCompulsory={config.onLoadA1Compulsory}
          a1BonusEnabled={Boolean(config.gamA1BonusEnabled)}
          onToggleA1Bonus={config.onToggleGamA1Bonus}
          isVT={config.isVT}
        />
      )}

      {config.showGamPhNoPommelsToggle && config.onChangeGamPhNoPommels && (
        <div className="rounded-2xl border border-line bg-inset p-3">
          <SwitchRow
            label={t.gamDscore.phNoPommelsLabel}
            hint={config.isGamGoldFree ? t.gamDscore.phNoPommelsHintGold : t.gamDscore.phNoPommelsHintA3}
            checked={Boolean(config.gamPhNoPommels)}
            onChange={config.onChangeGamPhNoPommels}
          />
        </div>
      )}

      {config.showGoldL5Steppers && config.onChangeGoldL5Bonus && (
        <div className="rounded-2xl border border-line bg-inset p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-muted">{t.goldDscore.l5CrBonus}</span>
            <Stepper
              value={l5Bonus.copCrCount}
              max={4}
              compact
              raised
              label={t.goldDscore.l5CrBonus}
              onChange={(copCrCount) => config.onChangeGoldL5Bonus?.({ ...l5Bonus, copCrCount })}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-muted">{t.goldDscore.l5CvBonus}</span>
            <Stepper
              value={l5Bonus.copCvCount}
              max={9}
              compact
              raised
              label={t.goldDscore.l5CvBonus}
              onChange={(copCvCount) => config.onChangeGoldL5Bonus?.({ ...l5Bonus, copCvCount })}
            />
          </div>
        </div>
      )}

      {showBonuses && config.onChangeGamBonusIds && (
        <GamBonusToggleList
          apparatus={config.apparatus}
          bonuses={config.gamBonuses ?? []}
          selectedIds={config.gamBonusIds ?? []}
          onChange={config.onChangeGamBonusIds}
          showNationalExtraToggle={Boolean(config.hasGamNationalExtra)}
          nationalExtraEnabled={Boolean(config.gamNationalExtraBonus)}
          onToggleNationalExtra={config.onToggleGamNationalExtra}
          disabled={config.gamBonusesDisabled}
        />
      )}
    </div>
  );
}
