import { useApp } from '../../context/AppContext';
import type { FgiDeduction } from '../../engine/dscore';
import { formatScore } from '../../utils/search';
import { DeductionRuleTags } from './FgiRoutineShared';

/** Clickable FGI 2026 deduction tags (Eccellenza, Gold Base, Gold Avanzato) with inline rule explanation. */
export function FgiDeductionTags({ deductions }: { deductions: readonly FgiDeduction[] }) {
  const { t, lang } = useApp();
  return (
    <DeductionRuleTags
      items={deductions.map((ded) => {
        const info = t.goldDscore.deductions[ded.code];
        const label = ded.code === 'GOLD_BASE_MISSING_MANDATORY' || (ded.count && ded.count > 1)
          ? `-${formatScore(ded.penalty, lang, 2)} · ${info.label}${ded.count && ded.count > 1 ? ` (×${ded.count})` : ''}`
          : info.label;
        return { code: ded.code, label, rule: info.rule };
      })}
    />
  );
}
