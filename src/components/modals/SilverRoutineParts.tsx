import { Check, Info, Lock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getSilverSkillsForApparatus,
  getSilverVaultSpec,
  parseSilverLevel,
} from '../../data/silverCatalog';
import type {
  DScoreResult,
  SilverCompositionSummary,
  SilverDeduction,
} from '../../engine/dscore';
import type { Apparatus, SilverAgeGroup, SilverLevelId, Skill } from '../../types';
import { cn } from '../../utils/cn';
import { fmt, formatScore } from '../../utils/search';
import { Field } from '../common/Controls';
import { DeductionRuleTags, DScoreWarningsList, ManualDScoreField } from './FgiRoutineShared';

/** Compact Silver composition pills (UB/BB/FX) shared across RoutineBuilder, RoutineRow, and ElementSelector footer. */
export function SilverCompositionChips({
  composition,
  apparatus,
  compact = false,
}: {
  composition: SilverCompositionSummary;
  apparatus: Apparatus;
  compact?: boolean;
}) {
  const { t } = useApp();
  const pillCls = compact
    ? 'inline-flex items-center gap-0.5 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink tabular-nums'
    : 'inline-flex items-center gap-1 rounded-full bg-tone px-2 py-0.5 text-[11px] font-extrabold text-tone-ink tabular-nums';

  if (apparatus === 'UB') {
    const nonExitCount = composition.nonExitCount ?? 0;
    const nonExitMax = composition.nonExitMax ?? 5;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span data-tone={nonExitCount >= nonExitMax ? 'OK' : 'NEUTRAL'} className={pillCls}>
          {fmt(t.silverDscore.elements, { n: nonExitCount, max: nonExitMax })}
        </span>
        <span data-tone={composition.hasDismount ? 'OK' : 'NEUTRAL'} className={pillCls}>
          {composition.hasDismount && <Check size={10} strokeWidth={3} aria-hidden="true" />}
          {t.silverDscore.dismountChip} {composition.hasDismount ? '✓' : '–'}
        </span>
      </div>
    );
  }

  if (apparatus === 'BB') {
    const artCount = composition.artisticCount ?? 0;
    const artMax = composition.artisticMax ?? 3;
    const acroCount = composition.acroCount ?? 0;
    const acroMax = composition.acroMax ?? 2;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span data-tone={artCount >= artMax ? 'OK' : 'NEUTRAL'} className={pillCls}>
          {fmt(t.silverDscore.artistic, { n: artCount, max: artMax })}
        </span>
        <span data-tone={acroCount >= acroMax ? 'OK' : 'NEUTRAL'} className={pillCls}>
          {fmt(t.silverDscore.acro, { n: acroCount, max: acroMax })}
        </span>
        <span data-tone={composition.hasDismount ? 'OK' : 'NEUTRAL'} className={pillCls}>
          {composition.hasDismount && <Check size={10} strokeWidth={3} aria-hidden="true" />}
          {t.silverDscore.dismountChip} {composition.hasDismount ? '✓' : '–'}
        </span>
      </div>
    );
  }

  // FX
  const artCount = composition.artisticCount ?? 0;
  const artMax = composition.artisticMax ?? 3;
  const acroCount = composition.acroCount ?? 0;
  const acroMax = composition.acroMax ?? 3;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span data-tone={artCount >= artMax ? 'OK' : 'NEUTRAL'} className={pillCls}>
        {fmt(t.silverDscore.artistic, { n: artCount, max: artMax })}
      </span>
      <span data-tone={acroCount >= acroMax ? 'OK' : 'NEUTRAL'} className={pillCls}>
        {fmt(t.silverDscore.acro, { n: acroCount, max: acroMax })}
      </span>
    </div>
  );
}

/** Clickable Silver deduction tags that toggle an inline FGI 2026 rule explanation. */
export function SilverDeductionTags({ deductions }: { deductions: readonly SilverDeduction[] }) {
  const { t } = useApp();
  return (
    <DeductionRuleTags
      items={deductions.map((ded) => {
        const info = t.silverDscore.deductions[ded.code];
        return { code: ded.code, label: info.label, rule: info.rule };
      })}
    />
  );
}

/** Live Silver D-Score breakdown bar for UB, BB, and FX inside RoutineBuilderModal. */
export function SilverDScoreBar({
  apparatus,
  dResult,
  shownD,
  useManualDScore,
}: {
  apparatus: Apparatus;
  dResult: DScoreResult;
  shownD: number | undefined;
  useManualDScore: boolean;
}) {
  const { t, lang } = useApp();
  const comp = dResult.silverComposition;
  const deductions = dResult.silverDeductions ?? [];

  return (
    <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="kh-tag tabular-nums" data-tone={apparatus}>
            {fmt(t.silverDscore.cellsCount, { n: comp?.countedCells ?? 0, max: comp?.maxCells ?? 6 })}
          </span>
          {comp && (
            <span className="kh-tag tabular-nums">
              max {formatScore(comp.maxDScore, lang, 2)}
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

      {comp && <SilverCompositionChips composition={comp} apparatus={apparatus} />}

      <SilverDeductionTags deductions={deductions} />

      <DScoreWarningsList warnings={dResult.warnings} />
    </div>
  );
}

function VaultRowSelector({
  label,
  skills,
  selectedId,
  tier,
  onSelect,
}: {
  label: string;
  skills: Skill[];
  selectedId: string | undefined;
  tier: 'BASE' | 'AVANZATO';
  onSelect: (id: string | undefined) => void;
}) {
  const { t, lang } = useApp();
  return (
    <Field label={label}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {skills.map((skill) => {
          const col = skill.silverMeta?.column ?? 'A';
          const locked = tier === 'BASE' && col === 'B';
          const active = selectedId === skill.id;
          return (
            <button
              key={skill.id}
              type="button"
              disabled={locked}
              data-tone="VT"
              aria-pressed={active}
              onClick={() => onSelect(active ? undefined : skill.id)}
              className={cn(
                'pressable flex flex-col gap-1.5 rounded-2xl border-2 p-3 text-left transition-colors',
                active
                  ? 'border-tone-border bg-tone-soft'
                  : 'border-line bg-card hover:bg-hover',
                locked && 'cursor-not-allowed opacity-45 hover:bg-card',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.04em] text-muted">
                  {locked && <Lock size={11} aria-hidden="true" />}
                  {fmt(t.selector.silverCol, { col })}
                </span>
                <span className="kh-tag !h-5 !px-2 !text-xs font-extrabold tabular-nums" data-tone="VT">
                  {formatScore(skill.difficultyValue, lang, 2)}
                </span>
              </div>
              <span className="text-[0.8125rem] font-bold leading-snug text-ink break-words whitespace-normal">
                {skill.nameIt ?? skill.nameEn}
              </span>
            </button>
          );
        })}
      </div>
    </Field>
  );
}

/** Silver Vault (VT) editor: Mat height banner + 2-vault pair (Row 1 + Row 2) + live average D-score. */
export function SilverVaultEditor({
  silverLevel,
  silverAgeGroup,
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
  silverLevel: SilverLevelId;
  silverAgeGroup?: SilverAgeGroup;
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
  const { t, lang } = useApp();
  const { baseLevel, tier } = parseSilverLevel(silverLevel);
  const spec = getSilverVaultSpec(baseLevel, silverAgeGroup);
  const allVaults = getSilverSkillsForApparatus('VT', { baseLevel });
  const row1Vaults = allVaults.filter((s) => s.silverMeta?.row === 1);
  const row2Vaults = allVaults.filter((s) => s.silverMeta?.row === 2);
  const comp = dResult.silverComposition;

  const specText = spec.supplementaryMatCm
    ? t.silverDscore.vaultSpecLdJs
    : fmt(t.silverDscore.vaultSpecLine, { h: spec.matHeightCm, run: spec.maxRunUpMeters });

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-tone-border bg-tone-soft p-3 space-y-1" data-tone="VT">
        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.04em] text-tone-ink" data-tone-ink>
          <Info size={14} className="flex-none" aria-hidden="true" />
          <span>{t.silverDscore.vaultSpecTitle}</span>
        </div>
        <p className="text-xs font-semibold leading-snug text-ink">{specText}</p>
        {tier === 'BASE' && (
          <p className="text-[11px] font-semibold text-muted">{t.silverDscore.vaultBaseLockedHint}</p>
        )}
      </div>

      <div className="rounded-2xl border border-line bg-inset p-3 space-y-2">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-card px-2 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">{t.silverDscore.vault1D}</div>
            <div className="text-sm font-extrabold tabular-nums text-ink">
              {comp?.vault1D !== null && comp?.vault1D !== undefined ? formatScore(comp.vault1D, lang, 2) : '–'}
            </div>
          </div>
          <div className="rounded-xl bg-card px-2 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-muted">{t.silverDscore.vault2D}</div>
            <div className="text-sm font-extrabold tabular-nums text-ink">
              {comp?.vault2D !== null && comp?.vault2D !== undefined ? formatScore(comp.vault2D, lang, 2) : '–'}
            </div>
          </div>
          <div className="rounded-xl bg-tone px-2 py-2 text-tone-ink" data-tone="VT">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.05em] opacity-85">{t.silverDscore.vaultAvgD}</div>
            <div className="text-sm font-extrabold tabular-nums">
              {shownD !== undefined ? formatScore(shownD, lang, 2) : '–'}
            </div>
          </div>
        </div>
        <DScoreWarningsList warnings={dResult.warnings} />
      </div>

      <VaultRowSelector
        label={t.silverDscore.vaultJump1}
        skills={row1Vaults}
        selectedId={vault1Id}
        tier={tier}
        onSelect={onChangeVault1}
      />

      <VaultRowSelector
        label={t.silverDscore.vaultJump2}
        skills={row2Vaults}
        selectedId={vault2Id}
        tier={tier}
        onSelect={onChangeVault2}
      />

      <ManualDScoreField
        checked={useManualDScore}
        onToggle={onToggleManual}
        value={manualDScore}
        onChange={onChangeManualD}
        tone="VT"
      />
    </div>
  );
}
