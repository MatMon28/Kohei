import {
  CalendarDays,
  Check,
  ChevronRight,
  Dumbbell,
  ListPlus,
  Trophy,
  Unlock,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { TAB_TONE } from '../../data/apparatus';
import type { TabId } from '../../types';
import { fmt } from '../../utils/search';
import { GymnasticsGripIcon } from '../common/GymnasticsGripIcon';
import {
  dismissTourChecklist,
  isGymnastPageTourSeen,
  markTourChecklistItem,
  requestFocusModeTour,
  useGymnastTour,
} from './gymnastTourState';

const OPTIONAL_PAGES: TabId[] = ['plan', 'prep', 'competition'];

interface ChecklistItem {
  id: 'plan' | 'prep' | 'competition' | 'routine' | 'focus';
  tone: string;
  icon: ReactNode;
  title: string;
  body: string;
  done: boolean;
  onSelect: () => void;
}

export function GymnastChecklistCard() {
  const { state, isCoach, mutate, t } = useAppState();
  const { setActiveTab } = useAppUi();
  const { enterFocusMode } = useFocus();
  const tour = useGymnastTour();

  if (isCoach || tour?.phase !== 'CHECKLIST' || tour.checklistDismissed) return null;

  const hiddenPages = state.settings.hiddenPages ?? [];
  const hasHiddenOptional = OPTIONAL_PAGES.some((tab) => hiddenPages.includes(tab));

  const unlockTabs = (tabs: TabId[]) => {
    const toUnlock = new Set<TabId>(tabs);
    mutate((s) => {
      const current = s.settings.hiddenPages ?? [];
      if (!current.some((tab) => toUnlock.has(tab))) return s;
      return {
        ...s,
        settings: {
          ...s.settings,
          hiddenPages: current.filter((tab) => !toUnlock.has(tab)),
        },
      };
    });
  };

  const openOptionalTab = (tab: 'plan' | 'prep' | 'competition') => {
    if (hiddenPages.includes(tab)) unlockTabs([tab]);
    markTourChecklistItem(tab);
    setActiveTab(tab);
  };

  const { checklist } = t.gymnastTour;

  const items: ChecklistItem[] = [
    {
      id: 'plan',
      tone: TAB_TONE.plan,
      icon: <CalendarDays size={15} />,
      title: checklist.items.plan.title,
      body: checklist.items.plan.body,
      done: tour.checklistDone.includes('plan'),
      onSelect: () => openOptionalTab('plan'),
    },
    {
      id: 'prep',
      tone: TAB_TONE.prep,
      icon: <Dumbbell size={15} />,
      title: checklist.items.prep.title,
      body: checklist.items.prep.body,
      done: tour.checklistDone.includes('prep'),
      onSelect: () => openOptionalTab('prep'),
    },
    {
      id: 'competition',
      tone: TAB_TONE.competition,
      icon: <Trophy size={15} />,
      title: checklist.items.competition.title,
      body: checklist.items.competition.body,
      done: tour.checklistDone.includes('competition'),
      onSelect: () => openOptionalTab('competition'),
    },
    {
      id: 'routine',
      tone: TAB_TONE.routines,
      icon: <ListPlus size={15} />,
      title: checklist.items.routine.title,
      body: checklist.items.routine.body,
      done: tour.checklistDone.includes('routine') || state.routines.length > 0,
      onSelect: () => {
        if (state.routines.length > 0) markTourChecklistItem('routine');
        setActiveTab('routines');
      },
    },
    {
      id: 'focus',
      tone: 'FX',
      icon: <GymnasticsGripIcon size={15} />,
      title: checklist.items.focus.title,
      body: checklist.items.focus.body,
      done: tour.checklistDone.includes('focus') || isGymnastPageTourSeen('focus'),
      onSelect: () => {
        if (isGymnastPageTourSeen('focus')) {
          markTourChecklistItem('focus');
          enterFocusMode();
        } else {
          requestFocusModeTour();
        }
      },
    },
  ];

  const doneCount = items.filter((item) => item.done).length;

  return (
    <section className="kh-card space-y-2.5 p-3.5" data-tone="FX">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-sm font-extrabold text-ink">{checklist.title}</h2>
          <span className="kh-tag flex-none tabular-nums" data-tone={doneCount === items.length ? 'OK' : 'FX'}>
            <span data-tone-ink>
              {fmt(checklist.progress, { done: doneCount, total: items.length })}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={dismissTourChecklist}
          className="kh-mini-btn pressable !size-7"
          aria-label={checklist.dismiss}
          title={checklist.dismiss}
        >
          <X size={14} />
        </button>
      </div>

      <div className="space-y-1.5">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onSelect}
            data-tone={item.done ? 'OK' : item.tone}
            className="kh-inner pressable flex w-full items-center gap-2.5 px-2.5 py-2 text-left"
          >
            <span
              className={`grid size-7 flex-none place-items-center rounded-lg border ${
                item.done
                  ? 'border-tone-border bg-tone-soft text-tone-ink'
                  : 'border-line bg-card text-tone-ink'
              }`}
              data-tone={item.done ? 'OK' : item.tone}
            >
              <span data-tone-ink className="grid place-items-center">
                {item.done ? <Check size={14} /> : item.icon}
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={`block truncate text-xs font-extrabold ${
                  item.done ? 'text-muted line-through' : 'text-ink'
                }`}
              >
                {item.title}
              </span>
              <span className="block truncate text-[11px] text-muted">{item.body}</span>
            </span>
            {item.done ? (
              <span className="kh-tag flex-none" data-tone="OK">
                <span data-tone-ink>{checklist.doneLabel}</span>
              </span>
            ) : (
              <ChevronRight size={14} className="flex-none text-muted" />
            )}
          </button>
        ))}
      </div>

      {hasHiddenOptional && (
        <button
          type="button"
          onClick={() => unlockTabs(OPTIONAL_PAGES)}
          className="kh-btn pressable w-full justify-center"
          data-size="sm"
          data-variant="tone"
          data-tone="FX"
        >
          <Unlock size={14} />
          <span>{checklist.unlockAll}</span>
        </button>
      )}
    </section>
  );
}
