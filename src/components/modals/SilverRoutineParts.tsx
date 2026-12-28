import { Check } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type {
  SilverCompositionSummary,
  SilverDeduction,
} from '../../engine/dscore';
import type { Apparatus } from '../../types';
import { fmt } from '../../utils/search';
import { DeductionRuleTags } from './FgiRoutineShared';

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
