import { AlertTriangle, Check, Info, RotateCcw } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import { ROMAN } from '../../data/apparatus';
import {
  hasAnyScoreOverride,
  resolveScoreTileCoherence,
  type DScoreBreakdownLine,
  type DScoreResult,
  type SilverCompositionSummary,
} from '../../engine/dscore';
import type { Apparatus, Discipline, RoutineDScoreOverrides } from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore } from '../../utils/search';
import { Field, SwitchRow } from '../common/Controls';
import { Modal } from '../common/Modal';
import { KeypadNumField, NumericKeypadModal } from './NumericKeypadModal';

/** Compact clickable pill that opens a modal listing FGI / CoP D-score composition warnings. */
export function DScoreWarningsList({
  warnings,
  breakdown,
  tone,
}: {
  warnings: readonly DScoreResult['warnings'][number][];
  breakdown?: readonly DScoreBreakdownLine[];
  tone?: string;
}): ReactElement | null {
  const { t, resolveSkill, skillName } = useApp();
  const [open, setOpen] = useState(false);

  if (warnings.length === 0) return null;

  const resolvedTone = tone ?? 'FAIL';

  return (
    <>
      <button
        type="button"
        data-tone={resolvedTone}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="pressable inline-flex items-center gap-1.5 rounded-full bg-tone px-2.5 py-0.5 text-[11px] font-extrabold text-tone-ink"
      >
        <AlertTriangle size={12} className="flex-none" aria-hidden="true" />
        <span>{warnings.length === 1 ? t.dscore.warningOne : fmt(t.dscore.warningsCount, { n: warnings.length })}</span>
        <Info size={12} className="flex-none opacity-85" aria-hidden="true" />
      </button>
      {open && (
        <Modal
          title={t.dscore.warningsModalTitle}
          tone={resolvedTone}
          onClose={() => setOpen(false)}
          footer={(
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="solid"
              onClick={() => setOpen(false)}
            >
              {t.common.done}
            </button>
          )}
        >
          <ul className="space-y-2">
            {warnings.map((codeKey) => {
              const affectedNames = breakdown
                ? Array.from(
                    new Set(
                      breakdown
                        .filter((line) => line.excludedReason === codeKey)
                        .map((line) => resolveSkill(line.skillId))
                        .filter((skill): skill is NonNullable<typeof skill> => Boolean(skill))
                        .map((skill) => skillName(skill)),
                    ),
                  )
                : [];
              return (
                <li key={codeKey} className="rounded-xl border border-line bg-inset px-3 py-2.5">
                  <div className="flex items-start gap-2 text-sm font-semibold text-ink">
                    <AlertTriangle size={14} className="mt-0.5 flex-none text-fail-accent" aria-hidden="true" />
                    <span>{t.dscore.warnings[codeKey]}</span>
                  </div>
                  {affectedNames.length > 0 && (
                    <p className="mt-1 pl-[22px] text-xs font-medium text-muted">
                      {fmt(t.dscore.warningsAffected, { names: affectedNames.join(', ') })}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </Modal>
      )}
    </>
  );
}

export interface DeductionTagItem {
  code: string;
  label: string;
  rule: string;
}

/** Clickable FGI deduction tags that toggle an inline rule explanation card. */
export function DeductionRuleTags({
  items,
}: {
  items: readonly DeductionTagItem[];
}): ReactElement | null {
  const [openCode, setOpenCode] = useState<string | null>(null);

  if (items.length === 0) return null;

  const activeItem = openCode ? items.find((item) => item.code === openCode) : undefined;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((item) => {
          const isOpen = activeItem?.code === item.code;
          return (
            <button
              key={item.code}
              type="button"
              data-tone="FAIL"
              aria-expanded={isOpen}
              onClick={() => setOpenCode(isOpen ? null : item.code)}
              className={cn(
                'pressable inline-flex items-center gap-1 rounded-full bg-tone px-2.5 py-0.5 text-[11px] font-extrabold text-tone-ink transition-opacity',
                isOpen && 'ring-2 ring-tone-border',
              )}
            >
              <span>{item.label}</span>
              <Info size={12} className="flex-none opacity-85" aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {activeItem && (
        <div className="flex items-start gap-2 rounded-xl border border-line bg-card px-2.5 py-2 text-xs font-medium leading-snug text-ink">
          <Info size={14} className="mt-0.5 flex-none text-muted" aria-hidden="true" />
          <span>{activeItem.rule}</span>
        </div>
      )}
    </div>
  );
}

/** Shared manual D-score override toggle and keypad-backed decimal input. */
export function ManualDScoreField({
  checked,
  onToggle,
  value,
  onChange,
  tone,
}: {
  checked: boolean;
  onToggle: (checked: boolean) => void;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  tone?: string;
}): ReactElement {
  const { t } = useApp();
  return (
    <div className="space-y-3 rounded-2xl bg-inset p-3.5">
      <SwitchRow
        label={t.dscore.manualOverride}
        hint={t.dscore.manualOverrideHint}
        checked={checked}
        onChange={onToggle}
      />
      {checked && (
        <Field label={t.routinesTab.dScoreManual}>
          <KeypadNumField
            label={t.routinesTab.dScoreManual}
            value={value}
            onChange={onChange}
            allowDecimal
            min={0}
            max={25}
            placeholder="0.0"
            tone={tone}
            className="max-w-40"
          />
        </Field>
      )}
    </div>
  );
}

export type ScoreTileKey =
  | 'dv'
  | 'eg'
  | 'cv'
  | 'bonus'
  | 'dscore'
  | 'vault1'
  | 'vault2'
  | 'eg1'
  | 'eg2'
  | 'eg3'
  | 'eg4';

export interface RoutineScoreCardProps {
  apparatus: Apparatus;
  discipline: Discipline;
  isVault: boolean;
  isPairVault: boolean;
  isMt: boolean;
  isTwoVaultGold?: boolean;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
  manualDScore: number | undefined;
  overrides: RoutineDScoreOverrides | undefined;
  isGamRoutine: boolean;
  isGamGoldA1: boolean;
  isGamSilverEccellenza: boolean;
  isEccellenza: boolean;
  isPureSilverGrid: boolean;
  isGoldBase: boolean;
  isGoldAvanzato: boolean;
  onEditField: (field: ScoreTileKey, value: number | undefined) => void;
  onResetField: (field: ScoreTileKey) => void;
  onResetAll: () => void;
}

const EG_KEYS = ['eg1', 'eg2', 'eg3', 'eg4'] as const;
const PILL_CLS =
  'inline-flex items-center gap-1 rounded-full bg-tone px-2 py-0.5 text-[11px] font-extrabold text-tone-ink tabular-nums';
type GroupNum = 1 | 2 | 3 | 4;

interface TileSpec {
  key: ScoreTileKey;
  label: string;
  valueText: string;
  sub?: string;
  tone?: string;
  edited: boolean;
  size?: 'sm';
  className?: string;
}

function EditableTile({
  spec,
  onSelect,
}: {
  spec: TileSpec;
  onSelect: (key: ScoreTileKey) => void;
}): ReactElement {
  const inkAttr = spec.tone ? '' : undefined;
  return (
    <button
      type="button"
      onClick={() => onSelect(spec.key)}
      data-tone={spec.tone}
      data-edited={spec.edited ? 'true' : undefined}
      data-size={spec.size}
      className={cn('kh-score-tile pressable min-w-0', spec.className)}
    >
      <span
        data-tone-ink={inkAttr}
        className={cn(
          'truncate font-extrabold uppercase tracking-[0.04em]',
          spec.size === 'sm' ? 'text-[10px]' : 'text-[11px]',
          !spec.tone && 'text-muted',
        )}
      >
        {spec.label}
      </span>
      <span
        data-tone-ink={inkAttr}
        className={cn(
          'font-extrabold leading-tight tabular-nums',
          spec.size === 'sm' ? 'text-xs' : 'text-base',
        )}
      >
        {spec.valueText}
      </span>
      {spec.sub && (
        <span
          data-tone-ink={inkAttr}
          className={cn('text-[10px] font-bold leading-none tabular-nums', !spec.tone && 'text-muted')}
        >
          {spec.sub}
        </span>
      )}
    </button>
  );
}

function SatisfiedRowPills({
  rows,
  template,
  trailing,
}: {
  rows: readonly { row: number; satisfied: boolean }[];
  template: string;
  trailing?: ReactElement | null;
}): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {rows.map((entry) => (
        <span
          key={entry.row}
          data-tone={entry.satisfied ? 'OK' : 'NEUTRAL'}
          className={PILL_CLS}
        >
          {entry.satisfied && <Check size={10} strokeWidth={3} aria-hidden="true" />}
          {fmt(template, { n: entry.row })}
        </span>
      ))}
      {trailing}
    </div>
  );
}

function SilverCompPills({
  composition,
  apparatus,
}: {
  composition: SilverCompositionSummary;
  apparatus: Apparatus;
}): ReactElement {
  const { t } = useApp();
  const dismount = (
    <span data-tone={composition.hasDismount ? 'OK' : 'NEUTRAL'} className={PILL_CLS}>
      {composition.hasDismount && <Check size={10} strokeWidth={3} aria-hidden="true" />}
      {t.silverDscore.dismountChip} {composition.hasDismount ? '✓' : '–'}
    </span>
  );

  if (apparatus === 'UB') {
    const count = composition.nonExitCount ?? 0;
    const max = composition.nonExitMax ?? 5;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span data-tone={count >= max ? 'OK' : 'NEUTRAL'} className={PILL_CLS}>
          {fmt(t.silverDscore.elements, { n: count, max })}
        </span>
        {dismount}
      </div>
    );
  }

  const artCount = composition.artisticCount ?? 0;
  const artMax = composition.artisticMax ?? 3;
  const acroCount = composition.acroCount ?? 0;
  const acroMax = composition.acroMax ?? (apparatus === 'BB' ? 2 : 3);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span data-tone={artCount >= artMax ? 'OK' : 'NEUTRAL'} className={PILL_CLS}>
        {fmt(t.silverDscore.artistic, { n: artCount, max: artMax })}
      </span>
      <span data-tone={acroCount >= acroMax ? 'OK' : 'NEUTRAL'} className={PILL_CLS}>
        {fmt(t.silverDscore.acro, { n: acroCount, max: acroMax })}
      </span>
      {apparatus === 'BB' && dismount}
    </div>
  );
}

/** Unified editable score card shared across all CoP, Silver, Gold, and GAM routine builders. */
export function RoutineScoreCard(props: RoutineScoreCardProps): ReactElement {
  const {
    apparatus, discipline, isVault, isPairVault, isMt, isTwoVaultGold,
    dResult, shownD, useManualDScore, manualDScore, overrides,
    isGamRoutine, isGamGoldA1, isGamSilverEccellenza, isEccellenza,
    isPureSilverGrid, isGoldBase, isGoldAvanzato,
    onEditField, onResetField, onResetAll,
  } = props;
  const { t, lang } = useApp();
  const [editingField, setEditingField] = useState<ScoreTileKey | null>(null);

  const comp = dResult.components;
  const meta = dResult.fgiMeta;
  const silverComp = dResult.silverComposition;
  const scoreState = { useManualDScore, manualDScore, dScoreOverrides: overrides };
  const { totalIncoherent, egIncoherent } = resolveScoreTileCoherence(scoreState, dResult);
  const hasAnyOverride = hasAnyScoreOverride(scoreState);

  const egLabel = discipline === 'WAG' ? t.dscore.cr : t.dscore.eg;
  const vault1Label = isMt ? t.gamDscore.mtJump1 : isPureSilverGrid ? t.silverDscore.vault1D : t.goldDscore.vault1;
  const vault2Label = isMt ? t.gamDscore.mtJump2 : isPureSilverGrid ? t.silverDscore.vault2D : t.goldDscore.vault2;
  const hasTwoVaults = !isGamRoutine || isMt || Boolean(isTwoVaultGold) || (meta?.maxCells ?? 0) >= 2;
  const vaultAvgLabel = hasTwoVaults ? (isMt ? t.gamDscore.mtAvgScore : t.silverDscore.vaultAvgD) : t.routinesTab.dScore;
  const gamDvLabel = isGamGoldA1 ? t.gamDscore.startingScore15 : t.gamDscore.veLabel;

  const isEdited = (field: ScoreTileKey): boolean => {
    if (field === 'dscore') return useManualDScore && manualDScore !== undefined;
    if (field.startsWith('eg') && field.length === 3) {
      return overrides?.elementGroups?.[Number(field[2]) as GroupNum] !== undefined;
    }
    return overrides?.[field as Exclude<ScoreTileKey, 'dscore' | 'eg1' | 'eg2' | 'eg3' | 'eg4'>] !== undefined;
  };

  const displayVal = (num: number | null | undefined, edited: boolean, incoherent: boolean, emptyDash = '0.00'): string => {
    if (incoherent && !edited) return '--';
    if (num === null || num === undefined) return emptyDash;
    return formatScore(num, lang, 2);
  };

  const isGamFreeMode = isGamRoutine && !isGamSilverEccellenza;
  const showGamCv = meta?.program === 'GAM_GOLD_FREE' && (apparatus === 'FX' || apparatus === 'HB');
  const rawGamCv = comp ? Math.max(0, comp.connectionTotal - (meta?.gamBonusTotal ?? 0)) : 0;
  const vault1Num = overrides?.vault1 ?? meta?.vault1D ?? silverComp?.vault1D ?? null;
  const vault2Num = overrides?.vault2 ?? meta?.vault2D ?? silverComp?.vault2D ?? null;
  const dvNum = overrides?.dv ?? (isGamGoldA1 ? (comp?.difficultyValueTotal ?? 15) : (comp?.difficultyValueTotal ?? 0));
  const egNum = overrides?.eg ?? (isGoldAvanzato ? (meta?.ecTotal ?? comp?.elementGroupTotal ?? 0) : (comp?.elementGroupTotal ?? 0));
  const cvNum = overrides?.cv ?? (isGamFreeMode ? rawGamCv : (comp?.connectionTotal ?? 0));
  const bonusNum = overrides?.bonus ?? meta?.gamBonusTotal ?? 0;

  const groupAwarded = (g: GroupNum): number =>
    overrides?.elementGroups?.[g] ?? comp?.elementGroups.find((e) => e.group === g)?.awarded ?? 0;

  const makeTile = (
    key: ScoreTileKey,
    label: string,
    num: number | null | undefined,
    opts?: { sub?: string; tone?: string; incoherent?: boolean; emptyDash?: string; size?: 'sm'; className?: string },
  ): TileSpec => {
    const edited = isEdited(key);
    return {
      key,
      label,
      valueText: displayVal(num, edited, opts?.incoherent ?? false, opts?.emptyDash),
      ...opts,
      edited,
    };
  };

  const dScoreTile = (label = t.routinesTab.dScore, className?: string): TileSpec =>
    makeTile('dscore', label, shownD ?? null, { tone: apparatus, emptyDash: '–', className });

  const getFieldMeta = (field: ScoreTileKey): { label: string; initialValue: number | undefined } => {
    if (field === 'dv') return { label: isGamFreeMode ? gamDvLabel : t.dscore.dv, initialValue: dvNum };
    if (field === 'eg') return { label: isGoldAvanzato ? t.dscore.cr : egLabel, initialValue: egNum };
    if (field === 'cv') return { label: t.dscore.cv, initialValue: cvNum };
    if (field === 'bonus') return { label: t.gamDscore.bonusTotalLabel, initialValue: bonusNum };
    if (field === 'dscore') return { label: t.routinesTab.dScore, initialValue: shownD };
    if (field === 'vault1') return { label: vault1Label, initialValue: vault1Num ?? undefined };
    if (field === 'vault2') return { label: vault2Label, initialValue: vault2Num ?? undefined };
    const g = Number(field[2]) as GroupNum;
    return { label: fmt(t.dscore.groupN, { g: ROMAN[g] }), initialValue: groupAwarded(g) };
  };

  const deductionItems = [
    ...(dResult.silverDeductions ?? []).map((ded) => {
      const info = t.silverDscore.deductions[ded.code];
      return { code: ded.code, label: info.label, rule: info.rule };
    }),
    ...(dResult.fgiDeductions ?? []).map((ded) => {
      const info = t.goldDscore.deductions[ded.code];
      return { code: ded.code, label: info.label, rule: info.rule };
    }),
  ];

  const resetBtn = hasAnyOverride ? (
    <button
      type="button"
      className="kh-mini-btn pressable flex-none border border-line bg-card"
      aria-label={t.dscore.resetScores}
      title={t.dscore.resetScores}
      onClick={onResetAll}
    >
      <RotateCcw size={15} />
    </button>
  ) : null;

  const dvCapTags =
    isEccellenza && meta?.dvCap !== undefined ? (
      <>
        <span className="kh-tag tabular-nums">
          {fmt(t.goldDscore.eccCapLabel, { cap: formatScore(meta.dvCap, lang, 2) })}
        </span>
        {meta.rawDvTotal !== undefined && meta.rawDvTotal > meta.dvCap && (
          <span className="kh-tag tabular-nums">
            {fmt(t.goldDscore.eccRawDv, { raw: formatScore(meta.rawDvTotal, lang, 2) })}
          </span>
        )}
      </>
    ) : null;

  const dmtTag =
    comp && comp.dismountBonus > 0 ? (
      <span className="kh-tag tabular-nums" data-tone="OK">
        +{formatScore(comp.dismountBonus, lang, 2)} {t.dscore.dmt}
      </span>
    ) : null;

  const isCopOrEcc =
    !isPureSilverGrid && !isGoldBase && !isGoldAvanzato && (!isGamRoutine || isGamSilverEccellenza);
  const activeFieldMeta = editingField ? getFieldMeta(editingField) : null;

  const renderTileGrid = (tiles: TileSpec[], colsClass: string, withReset = false) => (
    <div className="flex items-center gap-1.5">
      <div className={cn('grid flex-1 gap-1.5', colsClass)}>
        {tiles.map((spec) => (
          <EditableTile key={spec.key} spec={spec} onSelect={setEditingField} />
        ))}
      </div>
      {withReset && resetBtn}
    </div>
  );

  return (
    <div className="space-y-2.5 rounded-2xl border border-line bg-inset p-3">
      {isPairVault ? (
        <>
          {renderTileGrid(
            [
              makeTile('vault1', vault1Label, vault1Num, { incoherent: totalIncoherent, emptyDash: '–' }),
              ...(hasTwoVaults
                ? [makeTile('vault2', vault2Label, vault2Num, { incoherent: totalIncoherent, emptyDash: '–' })]
                : []),
              dScoreTile(vaultAvgLabel),
            ],
            hasTwoVaults ? 'grid-cols-3' : 'grid-cols-2',
          )}
          {hasAnyOverride && (
            <div className="flex justify-end">
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                aria-label={t.dscore.resetScores}
                title={t.dscore.resetScores}
                onClick={onResetAll}
              >
                <RotateCcw size={14} /> {t.dscore.resetScores}
              </button>
            </div>
          )}
          {meta?.vtBonusAwarded && (
            <div className="flex flex-wrap gap-1.5">
              <span className="kh-tag" data-tone="OK">{t.goldDscore.bonusVtLabel}</span>
            </div>
          )}
        </>
      ) : isVault ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">{dvCapTags}</div>
          <div className="flex items-center gap-1.5">
            <EditableTile spec={dScoreTile(t.routinesTab.dScore, 'min-w-[5.5rem]')} onSelect={setEditingField} />
            {resetBtn}
          </div>
        </div>
      ) : isCopOrEcc ? (
        <>
          {renderTileGrid(
            [
              makeTile('dv', t.dscore.dv, dvNum, {
                sub: `${comp?.countedCount ?? 0}/${comp?.maxCounted ?? 8}`,
                incoherent: totalIncoherent,
              }),
              makeTile('eg', egLabel, egNum, { incoherent: totalIncoherent }),
              makeTile('cv', t.dscore.cv, cvNum, { incoherent: totalIncoherent }),
              dScoreTile(),
            ],
            'grid-cols-4',
          )}
          {(dmtTag || dvCapTags) && (
            <div className="flex flex-wrap items-center gap-1.5">{dmtTag}{dvCapTags}</div>
          )}
          {renderTileGrid(
            ([1, 2, 3, 4] as const).map((g, idx) =>
              makeTile(EG_KEYS[idx], ROMAN[g], groupAwarded(g), {
                size: 'sm',
                incoherent: totalIncoherent || egIncoherent,
              }),
            ),
            'grid-cols-4',
            true,
          )}
        </>
      ) : isGamFreeMode ? (
        <>
          {renderTileGrid(
            [
              makeTile('dv', gamDvLabel, dvNum, {
                sub: isGamGoldA1 ? undefined : `${comp?.countedCount ?? 0}/${comp?.maxCounted ?? 8}`,
                incoherent: totalIncoherent,
              }),
              makeTile('bonus', t.gamDscore.bonusTotalLabel, bonusNum, { incoherent: totalIncoherent }),
              ...(showGamCv ? [makeTile('cv', t.dscore.cv, cvNum, { incoherent: totalIncoherent })] : []),
              dScoreTile(),
            ],
            showGamCv ? 'grid-cols-4' : 'grid-cols-3',
            true,
          )}
          {(meta?.gamMaxDifficulty || dmtTag) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {meta?.gamMaxDifficulty && (
                <span className="kh-tag tabular-nums">
                  {fmt(t.gamDscore.maxDifficultyLabel, { letter: meta.gamMaxDifficulty })}
                </span>
              )}
              {dmtTag}
            </div>
          )}
        </>
      ) : isGoldAvanzato ? (
        <>
          {renderTileGrid(
            [
              makeTile('dv', t.dscore.dv, dvNum, {
                sub: `${meta?.countedCells ?? comp?.countedCount ?? 0}/${meta?.maxCells ?? comp?.maxCounted ?? 10}`,
                incoherent: totalIncoherent,
              }),
              makeTile('eg', t.dscore.cr, egNum, { incoherent: totalIncoherent }),
              dScoreTile(),
            ],
            'grid-cols-3',
            true,
          )}
          {(meta?.ecRows?.length || (meta?.sbLinkBonus ?? 0) > 0) ? (
            <SatisfiedRowPills
              rows={meta?.ecRows ?? []}
              template={t.goldDscore.ecRow}
              trailing={
                (meta?.sbLinkBonus ?? 0) > 0 ? (
                  <span className="kh-tag tabular-nums" data-tone="PB">
                    {fmt(t.goldDscore.bonusSbLabel, { val: formatScore(meta!.sbLinkBonus!, lang, 2) })}
                  </span>
                ) : null
              }
            />
          ) : null}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
              <span className="kh-tag tabular-nums" data-tone={apparatus}>
                {fmt(t.silverDscore.cellsCount, {
                  n: isPureSilverGrid ? (silverComp?.countedCells ?? 0) : (meta?.countedCells ?? 0),
                  max: isPureSilverGrid ? (silverComp?.maxCells ?? 6) : (meta?.maxCells ?? 6),
                })}
              </span>
              {isPureSilverGrid && silverComp && (
                <span className="kh-tag tabular-nums">
                  max {formatScore(silverComp.maxDScore, lang, 2)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <EditableTile spec={dScoreTile(t.routinesTab.dScore, 'min-w-[5.5rem]')} onSelect={setEditingField} />
              {resetBtn}
            </div>
          </div>
          {isPureSilverGrid && silverComp && (
            <SilverCompPills composition={silverComp} apparatus={apparatus} />
          )}
          {isGoldBase && meta?.mandatoryRows && (
            <SatisfiedRowPills rows={meta.mandatoryRows} template={t.goldDscore.mandatoryRow} />
          )}
        </>
      )}

      <DeductionRuleTags items={deductionItems} />
      <DScoreWarningsList warnings={dResult.warnings} breakdown={dResult.breakdown} />

      {editingField && activeFieldMeta && (
        <NumericKeypadModal
          title={fmt(t.dscore.editScoreTitle, { label: activeFieldMeta.label })}
          initialValue={activeFieldMeta.initialValue}
          allowDecimal
          min={0}
          max={25}
          tone={apparatus}
          onSave={(value) => onEditField(editingField, value)}
          onReset={isEdited(editingField) ? () => onResetField(editingField) : undefined}
          resetLabel={t.dscore.resetCalculated}
          onClose={() => setEditingField(null)}
        />
      )}
    </div>
  );
}
