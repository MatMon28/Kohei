import { Sparkles, X } from 'lucide-react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { TAB_TONE } from '../../data/apparatus';
import type { CoachTabId, GymnastTabId, TabId } from '../../types';
import { useGymnastTour } from '../onboarding/gymnastTourState';

function PageFirstVisitTipCard({ tab, isCoach, onDismiss }: { tab: TabId; isCoach: boolean; onDismiss: () => void }) {
  const { t } = useAppState();
  const tip = isCoach
    ? t.firstVisit.coachTips[tab as CoachTabId]
    : t.firstVisit.tips[tab as GymnastTabId];
  if (!tip) return null;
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
        title={t.common.close}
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
  const { isCoach } = useAppState();
  const { seenPageTips, dismissPageTip } = useAppUi();
  const gymnastTour = useGymnastTour();
  if (!isCoach) {
    if (gymnastTour?.phase === 'INTRO') return null;
    if (tab === 'plan' || tab === 'prep' || tab === 'competition') return null;
    if (gymnastTour?.phase === 'CHECKLIST' && !gymnastTour.checklistDismissed && tab === 'training') return null;
  }
  const key = isCoach ? `coach:${tab}` : tab;
  if (seenPageTips.includes(key)) return null;
  return <PageFirstVisitTipCard tab={tab} isCoach={isCoach} onDismiss={() => dismissPageTip(key)} />;
}
