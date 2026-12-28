import {
  Check,
  ClipboardCheck,
  Clock,
  Hash,
  Music,
  Timer as TimerIcon,
  Trophy,
  Users,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAppState, useAppUi } from '../../context/AppContext';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import type { Apparatus, AppState, CoachGroup, CoachWidgetId } from '../../types';
import { isGroupArchived } from '../../utils/coachGroups';
import { nowMinutesOf, resolveEffectiveGroupDay, resolveLiveCoachRotations } from '../../utils/coachSchedule';
import { formatDay, todayKey } from '../../utils/dates';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Tile } from '../common/Tile';
import { CoachSpotlightTour } from './CoachSpotlightTour';
import { CoachQuickStartCard } from './CoachTrainingTiles';

export function pickInitialCoachGroupId(
  state: Pick<AppState, 'coachPeople' | 'coachGroups' | 'coachRecurringPlans' | 'coachDayPlans'>,
  selectedDate: string,
): string {
  const activeGroups = state.coachGroups.filter((g) => !isGroupArchived(g));
  const activeState = { ...state, coachGroups: activeGroups };
  const todayStr = todayKey();
  const myId = state.coachPeople.find((p) => p.isMe)?.id;
  if (selectedDate === todayStr) {
    const nowM = nowMinutesOf();
    const mine = resolveLiveCoachRotations(activeState, todayStr, nowM, myId);
    const live = mine.length > 0 ? mine : resolveLiveCoachRotations(activeState, todayStr, nowM);
    if (live[0]) return live[0].group.id;
  }
  // Sort deterministically by id so IndexedDB key-order reload never switches the default group,
  // and prefer groups coached by the signed-in coach (`isMe`).
  const orderedGroups = [...activeGroups].sort((a, b) => a.id.localeCompare(b.id));
  const isMine = (g: CoachGroup) => Boolean(myId && g.coachIds.includes(myId));
  const isActive = (g: CoachGroup) => {
    const res = resolveEffectiveGroupDay(activeState, g, selectedDate);
    return !res.isRest && res.sessions.length > 0;
  };
  const pick =
    orderedGroups.find((g) => isMine(g) && isActive(g)) ??
    orderedGroups.find(isActive) ??
    orderedGroups.find(isMine) ??
    orderedGroups[0];
  return pick?.id ?? '';
}

export function CoachTrainingQuickStart({
  selectedDate,
  quickStep1Done,
  quickStep2Done,
  quickStep3Done,
  quickStep4Done,
  onDismiss,
  onToggleTimer1,
}: {
  selectedDate: string;
  quickStep1Done: boolean;
  quickStep2Done: boolean;
  quickStep3Done: boolean;
  quickStep4Done: boolean;
  onDismiss: () => void;
  onToggleTimer1: () => void;
}) {
  const { state, t } = useAppState();
  const { openModal, setActiveTab } = useAppUi();
  const activeGroups = state.coachGroups.filter((g) => !isGroupArchived(g));

  return (
    <CoachQuickStartCard
      onDismiss={onDismiss}
      steps={[
        {
          id: 'group',
          done: quickStep1Done,
          tone: 'FX',
          icon: <Users size={15} />,
          label: t.coach.quickStart.step1,
          actionLabel: activeGroups.length === 0 ? t.coach.groups.createGroup : t.coach.groups.addAthlete,
          onAction: () => {
            if (activeGroups.length === 0) {
              openModal({ type: 'coachGroup' });
            } else {
              openModal({ type: 'coachAthlete', defaultGroupId: activeGroups[0].id });
            }
          },
        },
        {
          id: 'plan',
          done: quickStep2Done,
          tone: 'VT',
          icon: <Clock size={15} />,
          label: t.coach.quickStart.step2,
          actionLabel: t.coach.schedule.addSlot,
          onAction: () => {
            if (activeGroups.length > 0) {
              openModal({ type: 'coachBlock', groupId: activeGroups[0].id, date: selectedDate });
            } else {
              openModal({ type: 'coachGroup' });
            }
          },
        },
        {
          id: 'widget',
          done: quickStep3Done,
          tone: 'COND',
          icon: <TimerIcon size={15} />,
          label: t.coach.quickStart.step3,
          actionLabel: t.coach.widgets.timer1,
          onAction: onToggleTimer1,
        },
        {
          id: 'music',
          done: quickStep4Done,
          tone: 'PH',
          icon: <Music size={15} />,
          label: t.coach.quickStart.step4,
          actionLabel: t.music.title,
          onAction: () => setActiveTab('music'),
        },
      ]}
    />
  );
}

export function CoachTrainingTourPreview({
  tourPreview,
}: {
  tourPreview: ReturnType<typeof getCoachTourPreview>;
}) {
  const { t, lang } = useAppState();

  return (
    <div className="space-y-3 opacity-90 pointer-events-none" aria-hidden="true">
      <div data-tour-id="coach-training-rotations">
        <Tile
          id="coach-tour-rotations-preview"
          tone={tourPreview.group.tone}
          icon={<Clock size={20} />}
          code={t.coach.training.rotationsTitle}
          label={tourPreview.group.name}
          summary={`${tourPreview.session.blocks.length} ${t.coach.training.blocksCount}`}
          neutralBody
          expanded
          onToggle={() => {}}
        >
          <div className="space-y-1.5">
            {tourPreview.session.blocks.map((blk) => (
              <div key={blk.id} data-tone={blk.activity} data-size="xs" className="kh-tile flex items-center justify-between p-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums" data-tone-ink>
                  <ApparatusIcon apparatus={blk.activity as Apparatus} size={15} />
                  {blk.startTime}–{blk.endTime}
                </span>
              </div>
            ))}
          </div>
        </Tile>
      </div>
      <div data-tour-id="coach-training-attendance">
        <Tile
          id="coach-tour-attendance-preview"
          tone="PB"
          icon={<ClipboardCheck size={20} />}
          code={t.coach.training.attendanceTitle}
          label={t.coach.training.attendanceTitle}
          summary={`${tourPreview.athletes.length}/${tourPreview.athletes.length}`}
          expanded
          onToggle={() => {}}
        >
          <div className="space-y-1.5">
            {tourPreview.athletes.map((ath) => (
              <div key={ath.id} className="kh-inner flex items-center justify-between px-2.5 py-2">
                <span className="text-xs font-extrabold">{ath.name}</span>
                <span className="kh-tag" data-tone="OK">{t.coach.attendance.PRESENT}</span>
              </div>
            ))}
          </div>
        </Tile>
      </div>
      <div data-tour-id="coach-training-competitions">
        <Tile
          id="coach-tour-competitions-preview"
          tone="PB"
          icon={<Trophy size={20} />}
          code={t.coach.competitions.title}
          label={t.coach.competitions.title}
          summary={tourPreview.competition.name}
          expanded
          onToggle={() => {}}
        >
          <div className="kh-inner flex items-center justify-between gap-2 px-2.5 py-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold">{tourPreview.competition.name}</div>
              <div className="truncate text-[0.6875rem] font-semibold text-muted">
                {formatDay(tourPreview.competition.date, lang, 'short')} · {t.comp[tourPreview.competition.competitionContext]}
              </div>
            </div>
            <span className="kh-tag flex-none" data-tone="OK">
              {t.coach.competitions.statuses.COMPETING}
            </span>
          </div>
        </Tile>
      </div>
    </div>
  );
}

export function CoachWidgetsPickerPopover({
  enabledWidgets,
  widgetsOpen,
  isTimer2Running,
  isCounterActive,
  isChallengeActive,
  counterBadge,
  onToggleWidget,
  onClose,
}: {
  enabledWidgets: CoachWidgetId[];
  widgetsOpen: Record<CoachWidgetId, boolean>;
  isTimer2Running: boolean;
  isCounterActive: boolean;
  isChallengeActive: boolean;
  counterBadge: number;
  onToggleWidget: (key: CoachWidgetId) => void;
  onClose: () => void;
}) {
  const { t } = useAppState();
  const pickerRef = useRef<HTMLDivElement>(null);
  const prevPickerFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    prevPickerFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      pickerRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || pickerRef.current?.contains(target) || target.closest('.kh-dock')) return;
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      const prev = prevPickerFocusRef.current;
      prevPickerFocusRef.current = null;
      if (prev?.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div
      ref={pickerRef}
      data-no-swipe
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 z-30 w-[calc(100%-2rem)] max-w-xs -translate-x-1/2"
    >
      <div className="kh-card space-y-1.5 p-2.5 shadow-lg" role="menu" aria-label={t.coach.widgets.moreWidgets}>
        <div className="px-1 text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-muted">
          {t.coach.widgets.moreWidgets}
        </div>
        {enabledWidgets.includes('timer2') && (
          <button
            type="button"
            role="menuitem"
            className="kh-inner pressable flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-extrabold"
            onClick={() => { onToggleWidget('timer2'); onClose(); }}
          >
            <span className="flex items-center gap-2"><TimerIcon size={15} /> {t.coach.widgets.timer2}</span>
            <span className="flex items-center gap-1.5">
              {isTimer2Running && <span className="size-2 rounded-full bg-ok-accent" data-tone="OK" />}
              {widgetsOpen.timer2 && <Check size={14} />}
            </span>
          </button>
        )}
        {enabledWidgets.includes('counter') && (
          <button
            type="button"
            role="menuitem"
            className="kh-inner pressable flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-extrabold"
            onClick={() => { onToggleWidget('counter'); onClose(); }}
          >
            <span className="flex items-center gap-2"><Hash size={15} /> {t.focus.counterTitle}</span>
            <span className="flex items-center gap-1.5">
              {isCounterActive && <span className="kh-tag tabular-nums" data-tone="DAILY">{counterBadge}</span>}
              {widgetsOpen.counter && <Check size={14} />}
            </span>
          </button>
        )}
        {enabledWidgets.includes('challenge') && (
          <button
            type="button"
            role="menuitem"
            className="kh-inner pressable flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-extrabold"
            onClick={() => { onToggleWidget('challenge'); onClose(); }}
          >
            <span className="flex items-center gap-2"><Trophy size={15} /> {t.focus.challengeTitle}</span>
            <span className="flex items-center gap-1.5">
              {isChallengeActive && <span className="size-2 rounded-full bg-tone-accent" data-tone="PB" />}
              {widgetsOpen.challenge && <Check size={14} />}
            </span>
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function CoachTrainingSpotlightTour({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useAppState();

  return (
    <CoachSpotlightTour
      tab="training"
      open={open}
      onClose={onClose}
      steps={[
        { targetId: 'coach-training-day', title: t.coach.tour.training.dayTitle, body: t.coach.tour.training.dayBody },
        { targetId: 'coach-training-groups', title: t.coach.tour.training.groupsTitle, body: t.coach.tour.training.groupsBody },
        { targetId: 'coach-training-rotations', title: t.coach.tour.training.rotationsTitle, body: t.coach.tour.training.rotationsBody },
        { targetId: 'coach-training-attendance', title: t.coach.tour.training.attendanceTitle, body: t.coach.tour.training.attendanceBody },
        { targetId: 'coach-training-competitions', title: t.coach.tour.training.competitionsTitle, body: t.coach.tour.training.competitionsBody },
        {
          targetSelector: '[data-dock-action="attendance"]',
          fallbackSelectors: ['[data-dock]'],
          title: t.coach.tour.training.dockAttendanceTitle,
          body: t.coach.tour.training.dockAttendanceBody,
        },
        {
          targetSelector: '[data-dock-action="notes"]',
          fallbackSelectors: ['[data-dock]'],
          title: t.coach.tour.training.dockNotesTitle,
          body: t.coach.tour.training.dockNotesBody,
        },
        {
          targetSelector: '[data-dock-action="music"]',
          fallbackSelectors: ['[data-dock]'],
          title: t.coach.tour.training.dockMusicTitle,
          body: t.coach.tour.training.dockMusicBody,
        },
        {
          targetSelector: '[data-dock-action="widgets"]',
          fallbackSelectors: ['[data-dock-action="timer1"]', '[data-dock]'],
          title: t.coach.tour.training.dockWidgetsTitle,
          body: t.coach.tour.training.dockWidgetsBody,
        },
        {
          targetId: 'header-group-mode-btn',
          fallbackSelectors: ['header'],
          title: t.coach.tour.training.groupModeTitle,
          body: t.coach.tour.training.groupModeBody,
        },
      ]}
    />
  );
}
