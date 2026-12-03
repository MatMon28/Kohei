import { Sparkles, X } from 'lucide-react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { TAB_TONE } from '../../data/apparatus';
import type { TabId } from '../../types';

function PageFirstVisitTipCard({ tab, onDismiss }: { tab: TabId; onDismiss: () => void }) {
  const { t } = useAppState();
  const tip = t.firstVisit.tips[tab];
  const tone = TAB_TONE[tab];

  return (
    <aside
      aria-label={tip.title}
      data-tone={tone}
      className="kh-card mb-3 flex items-start gap-3 p-3.5"
    >
      <span
        className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink"
        data-tone-ink
        aria-hidden="true"
      >
        <Sparkles size={16} strokeWidth={2.4} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-extrabold leading-snug text-ink">{tip.title}</div>
        <p className="mt-0.5 text-xs font-medium leading-relaxed text-muted">{tip.body}</p>
        <div className="mt-2.5 flex items-center gap-2">
          <button
            type="button"
            className="kh-btn pressable"
            data-size="sm"
            data-variant="tone"
            data-tone={tone}
            onClick={onDismiss}
          >
            {t.firstVisit.gotIt}
          </button>
        </div>
      </div>
      <button
        type="button"
        className="kh-mini-btn pressable -mr-1 -mt-1 !size-7"
        aria-label={t.common.close}
        onClick={onDismiss}
      >
        <X size={15} />
      </button>
    </aside>
  );
}

/**
 * Compact, non-blocking first-visit tip shown once per tab until dismissed.
 * Persists dismissed tabs in `kohei_ui_state.seenPageTips` (cleared on resetAll).
 */
export function PageFirstVisitTip({ tab }: { tab: TabId }) {
  const { seenPageTips, dismissPageTip } = useAppUi();
  if (seenPageTips.includes(tab)) return null;
  return <PageFirstVisitTipCard tab={tab} onDismiss={() => dismissPageTip(tab)} />;
}
