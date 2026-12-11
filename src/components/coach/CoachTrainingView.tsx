import {
  AlertTriangle,
  Blocks,
  Check,
  ClipboardCheck,
  Clock,
  GripVertical,
  Hash,
  Music,
  NotebookPen,
  Pencil,
  Plus,
  Send,
  Timer as TimerIcon,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import { normalizeCoachSettings } from '../../context/appStorage';
import { addCoachNote, cycleCoachAttendance, deleteCoachNote, restoreCoachNote } from '../../context/actions';
import { useCoachWidgets } from '../../context/CoachWidgetsContext';
import { useCoachMusic } from '../../context/CoachMusicContext';
import { prepCategoryName } from '../../data/prepCategories';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { patchUiState, readUiState } from '../../storage/uiState';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';
import { CoachBlockDetailModal } from './modals/CoachBlockDetailModal';
import type { Apparatus, AttendanceStatus, CoachAthlete, CoachGroup, CoachInjury, CoachPlannedBlock, PrepCategory } from '../../types';
import { cn } from '../../utils/cn';
import {
  deleteCoachBlockFromDay,
  getBlockSubgroupLanes,
  isBlockActiveNow,
  nowMinutesOf,
  reorderCoachSessionBlocks,
  resolveEffectiveGroupDay,
  resolveLiveCoachRotations,
  saveCoachDayOverride,
  saveCoachRecurringDay,
} from '../../utils/coachSchedule';
import { restoreCoachBlockDelete, snapshotCoachBlockDelete } from '../../context/coachUndoActions';
import { weekdayKeyOf } from '../../utils/planning';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { formatMinutes, timeOf, todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { scrollToTileTop } from '../../utils/scrollToTile';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint, StoredTile, Tile } from '../common/Tile';
import { BackupReminderBanner } from '../modals/BackupReminderBanner';
import { DayNavigator } from '../training/DayNavigator';

function blockActivityLabel(
  block: CoachPlannedBlock,
  code: (ap: Apparatus) => string,
  prepById: Map<string, { nameEn: string; nameIt?: string }>,
  lang: 'en' | 'it',
): string {
  if (!block.splitBySubgroup) {
    if (block.kind === 'APPARATUS') return code(block.activity as Apparatus);
    const cat = prepById.get(block.activity);
    return cat ? prepCategoryName(cat as Parameters<typeof prepCategoryName>[0], lang) : block.title || block.activity;
  }
  return Object.entries(block.bySubgroup ?? {})
    .map(([, sub]) => {
      if (sub.kind === 'APPARATUS') return code(sub.activity as Apparatus);
      const cat = prepById.get(sub.activity);
      return cat ? prepCategoryName(cat as Parameters<typeof prepCategoryName>[0], lang) : sub.title || sub.activity;
    })
    .join(' / ');
}

function resolveBlockActivity(
  kind: 'APPARATUS' | 'PREP',
  activity: string,
  title: string | undefined,
  prepById: Map<string, PrepCategory>,
  code: (ap: Apparatus) => string,
  lang: 'en' | 'it',
  fallbackTone = 'COND',
) {
  if (kind === 'APPARATUS') {
    return {
      tone: activity,
      label: code(activity as Apparatus),
      cat: undefined,
    };
  }
  const cat = prepById.get(activity);
  return {
    tone: cat?.tone ?? fallbackTone,
    label: cat ? prepCategoryName(cat, lang) : title || activity,
    cat,
  };
}

export function CoachTrainingView() {
  const { isPlaying: isMusicPlaying, widgetMode, setWidgetMode } = useCoachMusic();
  const {
    state,
    mutate,
    t,
    lang,
    code,
    selectedDate,
    setExpanded,
    openModal,
    confirm,
    activeTab,
    setActiveTab,
  } = useApp();
  const {
    open: widgetsOpen,
    toggleWidget,
    isTimer1Running,
    isTimer2Running,
    isCounterActive,
    isChallengeActive,
    counter,
    setActiveGroupId,
  } = useCoachWidgets();

  const { open: tourOpen, closeTour } = useCoachPageTour('training');
  const [quickStartDismissed, setQuickStartDismissed] = useState(() => Boolean(readUiState().coachQuickStartDismissed));
  const [nowMinutes, setNowMinutes] = useState(() => nowMinutesOf());
  useEffect(() => {
    if (activeTab !== 'training') return;
    const raf = window.requestAnimationFrame(() => setNowMinutes(nowMinutesOf()));
    const id = window.setInterval(() => setNowMinutes(nowMinutesOf()), 30_000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, [activeTab]);

  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => {
    const todayStr = todayKey();
    if (selectedDate === todayStr) {
      const myId = state.coachPeople.find((p) => p.isMe)?.id;
      const nowM = nowMinutesOf();
      const mine = resolveLiveCoachRotations(state, todayStr, nowM, myId);
      const live = mine.length > 0 ? mine : resolveLiveCoachRotations(state, todayStr, nowM);
      if (live[0]) return live[0].group.id;
    }
    const activeToday = state.coachGroups.find((g) => {
      const res = resolveEffectiveGroupDay(state, g, selectedDate);
      return !res.isRest && res.sessions.length > 0;
    });
    return activeToday?.id ?? state.coachGroups[0]?.id ?? '';
  });
  const [noteTargetAthleteId, setNoteTargetAthleteId] = useState<string>('');
  const [noteText, setNoteText] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<{
    groupId: string;
    sessionId: string;
    blockId: string;
    subgroupId?: string;
  } | null>(null);
  const [prevActiveTab, setPrevActiveTab] = useState(activeTab);
  if (prevActiveTab !== activeTab) {
    setPrevActiveTab(activeTab);
    if (activeTab !== 'training' && pickerOpen) {
      setPickerOpen(false);
    }
  }
  const noteInputRef = useRef<HTMLInputElement>(null);

  const today = todayKey();
  const isToday = selectedDate === today;

  const prepCatMap = useMemo(
    () => new Map(state.prepCategories.map((c) => [c.id, c])),
    [state.prepCategories],
  );
  const placeMap = useMemo(
    () => new Map(state.coachPlaces.map((p) => [p.id, p])),
    [state.coachPlaces],
  );

  // Groups active on selectedDate (or all groups if none scheduled)
  const dayGroups = useMemo(() => {
    const active = state.coachGroups.filter((g) => {
      const res = resolveEffectiveGroupDay(state, g, selectedDate);
      return !res.isRest && res.sessions.length > 0;
    });
    return active.length > 0 ? active : state.coachGroups;
  }, [state, selectedDate]);

  const activeGroup: CoachGroup | undefined = useMemo(
    () => dayGroups.find((g) => g.id === selectedGroupId) ?? state.coachGroups.find((g) => g.id === selectedGroupId) ?? dayGroups[0],
    [dayGroups, state.coachGroups, selectedGroupId],
  );

  const myCoachId = useMemo(
    () => state.coachPeople.find((p) => p.isMe)?.id,
    [state.coachPeople],
  );

  const liveRotations = useMemo(() => {
    if (!isToday) return [];
    const mine = resolveLiveCoachRotations(state, today, nowMinutes, myCoachId);
    return mine.length > 0 ? mine : resolveLiveCoachRotations(state, today, nowMinutes);
  }, [isToday, state, today, nowMinutes, myCoachId]);

  const activeResolved = useMemo(
    () => (activeGroup ? resolveEffectiveGroupDay(state, activeGroup, selectedDate) : null),
    [state, activeGroup, selectedDate],
  );

  const groupAthletes = useMemo(
    () => (activeGroup ? state.coachAthletes.filter((a) => a.groupIds.includes(activeGroup.id)) : []),
    [state.coachAthletes, activeGroup],
  );
  useEffect(() => {
    setActiveGroupId(activeGroup?.id ?? '');
  }, [activeGroup?.id, setActiveGroupId]);

  const activeInjuriesByAthlete = useMemo(() => {
    const map = new Map<string, CoachInjury[]>();
    for (const inj of state.coachInjuries) {
      if (inj.archived) continue;
      const list = map.get(inj.athleteId) ?? [];
      list.push(inj);
      map.set(inj.athleteId, list);
    }
    return map;
  }, [state.coachInjuries]);

  const attendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    if (!activeGroup) return map;
    for (const rec of state.coachAttendance) {
      if (rec.date === selectedDate && rec.groupId === activeGroup.id) {
        map.set(rec.athleteId, rec.status);
      }
    }
    return map;
  }, [state.coachAttendance, selectedDate, activeGroup]);

  const attendanceCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    for (const a of groupAthletes) {
      const st = attendanceMap.get(a.id) ?? 'PRESENT';
      if (st === 'PRESENT') present += 1;
      else if (st === 'ABSENT') absent += 1;
      else late += 1;
    }
    return { present, absent, late, total: groupAthletes.length };
  }, [groupAthletes, attendanceMap]);

  const dayNotes = useMemo(() => {
    if (!activeGroup) return [];
    return state.coachNotes
      .filter((n) => n.date === selectedDate && n.groupId === activeGroup.id)
      .sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1));
  }, [state.coachNotes, selectedDate, activeGroup]);

  const markedDates = useMemo(() => {
    const dates = new Set<string>();
    for (const a of state.coachAttendance) dates.add(a.date);
    for (const n of state.coachNotes) dates.add(n.date);
    for (const d of state.coachDayPlans) dates.add(d.date);
    return dates;
  }, [state.coachAttendance, state.coachNotes, state.coachDayPlans]);

  const athleteMap = useMemo(() => new Map(state.coachAthletes.map((a) => [a.id, a])), [state.coachAthletes]);

  const detailEntry = useMemo(() => {
    if (!detailTarget) return null;
    const group = state.coachGroups.find((g) => g.id === detailTarget.groupId);
    if (!group) return null;
    const resolved = resolveEffectiveGroupDay(state, group, selectedDate);
    const session = resolved.sessions.find((s) => s.id === detailTarget.sessionId);
    const block = session?.blocks.find((b) => b.id === detailTarget.blockId);
    if (!session || !block) return null;
    return { group, session, block, source: resolved.source };
  }, [detailTarget, state, selectedDate]);

  const submitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !noteText.trim()) return;
    const now = new Date().toISOString();
    mutate((s) =>
      addCoachNote(s, {
        id: uid(),
        date: selectedDate,
        loggedAt: now,
        groupId: activeGroup.id,
        ...(noteTargetAthleteId ? { athleteId: noteTargetAthleteId } : {}),
        text: noteText.trim(),
        updatedAt: now,
      }),
    );
    setNoteText('');
  };

  const enabledWidgets = normalizeCoachSettings(state.settings.coach).enabledWidgets;
  const secondaryActiveCount =
    (widgetsOpen.timer2 ? 0 : isTimer2Running ? 1 : 0) +
    (widgetsOpen.counter ? 0 : isCounterActive ? 1 : 0) +
    (widgetsOpen.challenge ? 0 : isChallengeActive ? 1 : 0);

  const dockActions: DockAction[] = [
    {
      id: 'attendance',
      icon: <ClipboardCheck size={19} />,
      label: t.coach.training.attendanceTitle,
      tone: 'FX',
      onClick: () => {
        setPickerOpen(false);
        setExpanded('coach-tr:attendance', true);
        window.setTimeout(() => {
          const el = document.getElementById('coach-tile-attendance');
          if (el) scrollToTileTop(el);
        }, 40);
      },
    },
    {
      id: 'notes',
      icon: <NotebookPen size={19} />,
      label: t.coach.training.notesTitle,
      tone: 'DAILY',
      onClick: () => {
        setPickerOpen(false);
        setExpanded('coach-tr:notes', true);
        window.setTimeout(() => {
          const el = document.getElementById('coach-tile-notes');
          if (el) scrollToTileTop(el);
          noteInputRef.current?.focus();
        }, 160);
      },
    },
    ...(enabledWidgets.includes('timer1')
      ? [
          {
            id: 'timer1',
            icon: <TimerIcon size={19} />,
            label: t.coach.widgets.timer1,
            tone: 'COND',
            liveDot: !widgetsOpen.timer1 && isTimer1Running,
            onClick: () => {
              setPickerOpen(false);
              toggleWidget('timer1');
            },
          },
        ]
      : []),
    {
      id: 'music',
      icon: <Music size={19} />,
      label: t.music.title,
      tone: 'PH',
      liveDot: isMusicPlaying,
      onClick: () => {
        setPickerOpen(false);
        setWidgetMode(widgetMode === 'closed' ? 'half' : widgetMode === 'half' ? 'strip' : 'half');
      },
    },
    {
      id: 'widgets',
      icon: <Blocks size={19} />,
      label: t.coach.widgets.moreWidgets,
      tone: 'PB',
      liveDot: secondaryActiveCount > 0,
      onClick: () => setPickerOpen((v) => !v),
    },
  ];

  // Group athletes by subgroup (keeping unassigned athletes cleanly listed)
  const athleteSections = useMemo(() => {
    if (!activeGroup) return [];
    if (activeGroup.subgroups.length === 0) {
      return [{ id: 'all', title: undefined as string | undefined, athletes: groupAthletes }];
    }
    const sections: Array<{ id: string; title?: string; athletes: CoachAthlete[] }> = [];
    for (const sg of activeGroup.subgroups) {
      const list = groupAthletes.filter((a) => a.subgroupByGroup[activeGroup.id] === sg.id);
      if (list.length > 0) sections.push({ id: sg.id, title: sg.name, athletes: list });
    }
    const unassigned = groupAthletes.filter((a) => {
      const sgId = a.subgroupByGroup[activeGroup.id];
      return !sgId || !activeGroup.subgroups.some((s) => s.id === sgId);
    });
    if (unassigned.length > 0) {
      sections.push({
        id: 'unassigned',
        title: sections.length > 0 ? t.coach.groups.unassignedSubgroup : undefined,
        athletes: unassigned,
      });
    }
    return sections;
  }, [activeGroup, groupAthletes, t.coach.groups.unassignedSubgroup]);

  const tourPreview = useMemo(() => (tourOpen && state.coachGroups.length === 0 ? getCoachTourPreview(lang) : null), [tourOpen, state.coachGroups.length, lang]);

  const quickStep1Done = state.coachGroups.length > 0 && state.coachAthletes.length > 0;
  const quickStep2Done = state.coachRecurringPlans.length > 0 || state.coachDayPlans.length > 0;
  const quickStep3Done = state.coachAttendance.length > 0 || isTimer1Running || isTimer2Running || isCounterActive || isChallengeActive;
  const quickStep4Done = state.coachMusicAssignments.length > 0 || Boolean(state.settings.pageOrder?.length);
  const showQuickStart = !quickStartDismissed && (state.coachGroups.length === 0 || !(quickStep1Done && quickStep2Done && quickStep3Done));

  return (
    <div className="space-y-3">
      <div data-tour-id="coach-training-day">
        <DayNavigator markedDates={markedDates} ignoreFocus />
      </div>
      <BackupReminderBanner />

      {showQuickStart && (
        <section data-tone="FX" className="kh-card space-y-2.5 p-3.5" aria-label={t.coach.quickStart.title}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-ink">{t.coach.quickStart.title}</h2>
              <p className="text-xs text-muted">{t.coach.quickStart.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setQuickStartDismissed(true);
                patchUiState({ coachQuickStartDismissed: true });
              }}
              className="kh-mini-btn pressable !size-7"
              aria-label={t.common.close}
              title={t.common.close}
            >
              <X size={14} />
            </button>
          </div>
          <div className="space-y-1.5">
            {[
              {
                id: 'group',
                done: quickStep1Done,
                label: t.coach.quickStart.step1,
                actionLabel: t.coach.groups.createGroup,
                onAction: () => openModal({ type: 'coachGroup' }),
              },
              {
                id: 'plan',
                done: quickStep2Done,
                label: t.coach.quickStart.step2,
                actionLabel: t.coach.schedule.addSlot,
                onAction: () => {
                  if (state.coachGroups.length > 0) {
                    openModal({ type: 'coachBlock', groupId: state.coachGroups[0].id, date: selectedDate });
                  } else {
                    setActiveTab('plan');
                  }
                },
              },
              {
                id: 'widget',
                done: quickStep3Done,
                label: t.coach.quickStart.step3,
                actionLabel: t.coach.widgets.timer1,
                onAction: () => toggleWidget('timer1'),
              },
              {
                id: 'more',
                done: quickStep4Done,
                label: t.coach.quickStart.step4,
                actionLabel: t.nav.settings,
                onAction: () => openModal({ type: 'settings' }),
              },
            ].map((step) => (
              <div key={step.id} className="kh-inner flex items-center justify-between gap-2 px-2.5 py-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className="grid size-5 flex-none place-items-center rounded-full border border-line text-[11px] font-extrabold"
                    data-tone={step.done ? 'OK' : undefined}
                    style={step.done ? { backgroundColor: 'var(--tone-bg)', color: 'var(--tone-ink)', borderColor: 'var(--tone-border)' } : undefined}
                  >
                    {step.done ? <Check size={12} strokeWidth={3} /> : null}
                  </span>
                  <span className={cn('truncate text-xs font-bold', step.done ? 'text-muted line-through' : 'text-ink')}>
                    {step.label}
                  </span>
                </div>
                {!step.done && (
                  <button type="button" className="kh-btn pressable flex-none" data-size="sm" onClick={step.onAction}>
                    {step.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Current Rotation Banner */}
      {liveRotations.length > 0 && (
        <section data-tone="OK" className="kh-card space-y-2 p-3.5" aria-label={t.coach.training.liveNow}>
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.06em] text-ok-accent">
            <span className="size-2 rounded-full bg-ok-accent" aria-hidden="true" />
            <span>{t.coach.training.liveNow}</span>
          </div>
          <div className="space-y-2">
            {liveRotations.map(({ group, session, currentBlock, nextBlock }) => {
              const place = (currentBlock?.placeId ?? session.placeId) ? placeMap.get(currentBlock?.placeId ?? session.placeId ?? '') : undefined;
              const currentLanes = currentBlock?.splitBySubgroup ? getBlockSubgroupLanes(currentBlock, group) : [];
              const nextLanes = nextBlock?.splitBySubgroup ? getBlockSubgroupLanes(nextBlock, group) : [];
              return (
                <div key={session.id} className="kh-inner space-y-2 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-ink">{group.name}</span>
                    {place && <span className="kh-tag" data-tone={place.tone ?? 'NEUTRAL'}>{place.name}</span>}
                  </div>
                  {currentBlock ? (
                    !currentBlock.splitBySubgroup || currentLanes.length === 0 ? (() => {
                      const { tone, label, cat } = resolveBlockActivity(
                        currentBlock.kind,
                        currentBlock.activity,
                        currentBlock.title,
                        prepCatMap,
                        code,
                        lang,
                        group.tone,
                      );
                      const timeRange = `${currentBlock.startTime}–${currentBlock.endTime}`;
                      return (
                        <button
                          type="button"
                          data-tone={tone}
                          aria-label={`${label} ${timeRange}`}
                          onClick={() => setDetailTarget({ groupId: group.id, sessionId: session.id, blockId: currentBlock.id })}
                          className="kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-8 pt-5 pb-2.5 text-center kh-schedule-block-now"
                        >
                          <span className="kh-tag absolute left-1.5 top-1.5 !px-1.5 !py-0 text-[10px]" data-tone="OK">
                            NOW
                          </span>
                          <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                            {formatMinutes(currentBlock.minutes)}
                          </span>
                          <span className="flex flex-none items-center justify-center" data-tone-ink>
                            {currentBlock.kind === 'APPARATUS' ? (
                              <ApparatusIcon apparatus={currentBlock.activity as Apparatus} size={22} />
                            ) : (
                              <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={22} />
                            )}
                          </span>
                          <span className="text-xs font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                            {timeRange}
                          </span>
                        </button>
                      );
                    })() : (
                      <div className="space-y-1">
                        {group.subgroups.length > 0 && (
                          <div
                            className="grid gap-1.5"
                            style={{ gridTemplateColumns: `repeat(${currentLanes.length}, minmax(0, 1fr))` }}
                          >
                            {currentLanes.map((lane) => (
                              <div
                                key={lane.id}
                                className="rounded-md bg-inset px-1.5 py-0.5 text-center text-[10px] font-extrabold text-muted"
                              >
                                {lane.short}
                              </div>
                            ))}
                          </div>
                        )}
                        <div
                          className="grid gap-1.5"
                          style={{ gridTemplateColumns: `repeat(${currentLanes.length}, minmax(0, 1fr))` }}
                        >
                          {currentLanes.map((lane, idx) => {
                            const sub = lane.detail;
                            const timeRange = `${currentBlock.startTime}–${currentBlock.endTime}`;
                            if (!sub) {
                              return (
                                <button
                                  key={lane.id}
                                  type="button"
                                  data-tone="NEUTRAL"
                                  aria-label={`${lane.label} ${timeRange}`}
                                  onClick={() => setDetailTarget({ groupId: group.id, sessionId: session.id, blockId: currentBlock.id, subgroupId: lane.id })}
                                  className="kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-1.5 pt-5 pb-2 text-center kh-schedule-block-now"
                                >
                                  {idx === 0 && (
                                    <span className="kh-tag absolute left-1.5 top-1.5 !px-1.5 !py-0 text-[10px]" data-tone="OK">
                                      NOW
                                    </span>
                                  )}
                                  <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-75" data-tone-ink>
                                    {formatMinutes(currentBlock.minutes)}
                                  </span>
                                  <span className="text-xs font-extrabold opacity-60" data-tone-ink>—</span>
                                  <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-80" data-tone-ink>
                                    {timeRange}
                                  </span>
                                </button>
                              );
                            }
                            const { tone, label, cat } = resolveBlockActivity(
                              sub.kind,
                              sub.activity,
                              sub.title,
                              prepCatMap,
                              code,
                              lang,
                              group.tone,
                            );
                            return (
                              <button
                                key={lane.id}
                                type="button"
                                data-tone={tone}
                                aria-label={`${lane.label} ${label} ${timeRange}`}
                                onClick={() => setDetailTarget({ groupId: group.id, sessionId: session.id, blockId: currentBlock.id, subgroupId: lane.id })}
                                className="kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-1.5 pt-5 pb-2 text-center kh-schedule-block-now"
                              >
                                {idx === 0 && (
                                  <span className="kh-tag absolute left-1.5 top-1.5 !px-1.5 !py-0 text-[10px]" data-tone="OK">
                                    NOW
                                  </span>
                                )}
                                <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                                  {formatMinutes(currentBlock.minutes)}
                                </span>
                                <span className="flex flex-none items-center justify-center" data-tone-ink>
                                  {sub.kind === 'APPARATUS' ? (
                                    <ApparatusIcon apparatus={sub.activity as Apparatus} size={22} />
                                  ) : (
                                    <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={22} />
                                  )}
                                </span>
                                <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                                  {timeRange}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="text-xs font-semibold text-muted tabular-nums">
                      {session.startTime}–{session.endTime}
                    </div>
                  )}
                  {nextBlock && (
                    !nextBlock.splitBySubgroup || nextLanes.length === 0 ? (() => {
                      const { tone, label, cat } = resolveBlockActivity(
                        nextBlock.kind,
                        nextBlock.activity,
                        nextBlock.title,
                        prepCatMap,
                        code,
                        lang,
                        group.tone,
                      );
                      const timeRange = `${nextBlock.startTime}–${nextBlock.endTime}`;
                      return (
                        <button
                          type="button"
                          data-tone={tone}
                          aria-label={`NEXT ${label} ${timeRange}`}
                          onClick={() => setDetailTarget({ groupId: group.id, sessionId: session.id, blockId: nextBlock.id })}
                          className="kh-tile pressable relative flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left"
                        >
                          <div className="flex min-w-0 items-center gap-1.5" data-tone-ink>
                            <span className="kh-tag flex-none !px-1.5 !py-0 text-[10px]" data-tone="NEUTRAL">
                              NEXT
                            </span>
                            <span className="flex flex-none items-center justify-center">
                              {nextBlock.kind === 'APPARATUS' ? (
                                <ApparatusIcon apparatus={nextBlock.activity as Apparatus} size={16} />
                              ) : (
                                <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={16} />
                              )}
                            </span>
                            <span className="flex-none text-xs font-extrabold tabular-nums opacity-85">
                              {timeRange}
                            </span>
                            <span className="truncate text-xs font-extrabold">{label}</span>
                          </div>
                          <span className="flex-none text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                            {formatMinutes(nextBlock.minutes)}
                          </span>
                        </button>
                      );
                    })() : (
                      <div
                        className="grid gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${nextLanes.length}, minmax(0, 1fr))` }}
                      >
                        {nextLanes.map((lane, idx) => {
                          const sub = lane.detail;
                          const timeRange = `${nextBlock.startTime}–${nextBlock.endTime}`;
                          if (!sub) {
                            return (
                              <button
                                key={lane.id}
                                type="button"
                                data-tone="NEUTRAL"
                                aria-label={`NEXT ${lane.label} ${timeRange}`}
                                onClick={() => setDetailTarget({ groupId: group.id, sessionId: session.id, blockId: nextBlock.id, subgroupId: lane.id })}
                                className="kh-tile pressable flex w-full items-center justify-between gap-1 px-2 py-1.5 text-left"
                              >
                                <span className="flex min-w-0 items-center gap-1 text-[11px] font-extrabold opacity-75" data-tone-ink>
                                  {idx === 0 && (
                                    <span className="kh-tag flex-none !px-1 !py-0 text-[9px]" data-tone="NEUTRAL">
                                      NEXT
                                    </span>
                                  )}
                                  <span>—</span>
                                  <span className="tabular-nums">{timeRange}</span>
                                </span>
                                <span className="flex-none text-[10px] font-extrabold tabular-nums opacity-75" data-tone-ink>
                                  {formatMinutes(nextBlock.minutes)}
                                </span>
                              </button>
                            );
                          }
                          const { tone, label, cat } = resolveBlockActivity(
                            sub.kind,
                            sub.activity,
                            sub.title,
                            prepCatMap,
                            code,
                            lang,
                            group.tone,
                          );
                          return (
                            <button
                              key={lane.id}
                              type="button"
                              data-tone={tone}
                              aria-label={`NEXT ${lane.label} ${label} ${timeRange}`}
                              onClick={() => setDetailTarget({ groupId: group.id, sessionId: session.id, blockId: nextBlock.id, subgroupId: lane.id })}
                              className="kh-tile pressable flex w-full items-center justify-between gap-1 px-2 py-1.5 text-left"
                            >
                              <span className="flex min-w-0 items-center gap-1" data-tone-ink>
                                {idx === 0 && (
                                  <span className="kh-tag flex-none !px-1 !py-0 text-[9px]" data-tone="NEUTRAL">
                                    NEXT
                                  </span>
                                )}
                                <span className="flex flex-none items-center justify-center">
                                  {sub.kind === 'APPARATUS' ? (
                                    <ApparatusIcon apparatus={sub.activity as Apparatus} size={15} />
                                  ) : (
                                    <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={15} />
                                  )}
                                </span>
                                <span className="truncate text-[10px] font-extrabold tabular-nums opacity-85">
                                  {timeRange}
                                </span>
                              </span>
                              <span className="flex-none text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                                {formatMinutes(nextBlock.minutes)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Group Switcher */}
      {state.coachGroups.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t.coach.nav.groups} data-no-swipe data-tour-id="coach-training-groups">
          {state.coachGroups.map((group) => {
            const selected = activeGroup?.id === group.id;
            const isTodayActive = dayGroups.some((g) => g.id === group.id);
            return (
              <button
                key={group.id}
                type="button"
                data-tone={group.tone}
                aria-pressed={selected}
                onClick={() => setSelectedGroupId(group.id)}
                className={cn(
                  'kh-chip pressable',
                  !isTodayActive && !selected && 'opacity-65',
                )}
              >
                <Users size={13} />
                <span>{group.name}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <section className="kh-card p-4" data-tour-id="coach-training-groups">
          <EmptyHint
            action={
              <button type="button" className="kh-btn pressable" data-variant="solid" onClick={() => setActiveTab('groups')}>
                <Plus size={16} /> {t.coach.groups.createGroup}
              </button>
            }
          >
            {t.coach.training.noGroupsYet}
          </EmptyHint>
        </section>
      )}

      {/* Training Content */}
      <div className="space-y-3">
        <div className="space-y-3 min-w-0">
          {tourPreview && !activeGroup && (
            <div className="space-y-3 opacity-90 pointer-events-none" aria-hidden="true">
              <div data-tour-id="coach-training-rotations">
                <Tile
                  id="coach-tour-rotations-preview"
                  tone={tourPreview.group.tone}
                  icon={<Clock size={20} />}
                  code={t.coach.training.rotationsTitle}
                  label={tourPreview.group.name}
                  summary={`${tourPreview.session.blocks.length} ${t.coach.training.blocksCount}`}
                  expanded
                  onToggle={() => {}}
                >
                  <div className="space-y-1.5">
                    {tourPreview.session.blocks.map((blk) => (
                      <div key={blk.id} data-tone={blk.activity} className="kh-tile flex items-center justify-between p-2">
                        <span className="text-xs font-extrabold" data-tone-ink>
                          {blk.startTime}–{blk.endTime} · {code(blk.activity as Apparatus)}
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
            </div>
          )}
          {activeGroup && (
            <>
              {/* Rotations Tile */}
              <div data-tour-id="coach-training-rotations">
              <StoredTile
                id="coach-tile-rotations"
                tileKey="coach-tr:rotations"
                tone={activeGroup.tone}
                icon={<Clock size={20} />}
                code={t.coach.training.rotationsTitle}
                label={t.coach.training.rotationsTitle}
                summary={
                  activeResolved?.isRest
                    ? t.plan.rest
                    : `${activeResolved?.sessions.reduce((sum, s) => sum + s.blocks.length, 0) ?? 0} ${t.coach.training.blocksCount}`
                }
                onAdd={() => openModal({ type: 'coachBlock', groupId: activeGroup.id, date: selectedDate })}
                addLabel={t.coach.schedule.addSlot}
              >
                {activeResolved && !activeResolved.isRest && activeResolved.sessions.some((s) => s.blocks.length > 0) ? (
                  <div className="space-y-2">
                    {activeResolved.sessions.map((session) => (
                      <TrainingSessionBlocksList
                        key={session.id}
                        blocks={session.blocks}
                        group={activeGroup}
                        selectedDate={selectedDate}
                        nowMinutes={nowMinutes}
                        today={today}
                        prepCatMap={prepCatMap}
                        placeMap={placeMap}
                        code={code}
                        lang={lang}
                        dragLabel={t.common.dragToReorder}
                        editLabel={t.common.edit}
                        onOpenDetail={(blockId, subgroupId) =>
                          setDetailTarget({
                            groupId: activeGroup.id,
                            sessionId: session.id,
                            blockId,
                            subgroupId,
                          })
                        }
                        onEdit={(blockId) =>
                          openModal({
                            type: 'coachBlock',
                            groupId: activeGroup.id,
                            date: selectedDate,
                            sessionId: session.id,
                            blockId,
                          })
                        }
                        onReorder={(from, to) => {
                          const nextBlocks = reorderCoachSessionBlocks(session.blocks, from, to);
                          const nextSessions = activeResolved.sessions.map((s) =>
                            s.id === session.id ? { ...s, blocks: nextBlocks } : s,
                          );
                          const scope = activeResolved.source === 'OVERRIDE' ? 'DAY' : 'RECURRING';
                          mutate((s) =>
                            scope === 'RECURRING'
                              ? saveCoachRecurringDay(s, activeGroup.id, weekdayKeyOf(selectedDate), false, nextSessions, selectedDate)
                              : saveCoachDayOverride(s, activeGroup.id, selectedDate, false, nextSessions),
                          );
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyHint>{t.coach.training.noBlocksToday}</EmptyHint>
                )}
              </StoredTile>
              </div>

              {/* Attendance & Limitations Tile */}
              <div data-tour-id="coach-training-attendance">
              <StoredTile
                id="coach-tile-attendance"
                tileKey="coach-tr:attendance"
                tone="FX"
                icon={<ClipboardCheck size={20} />}
                code={t.coach.training.attendanceTitle}
                label={t.coach.training.attendanceTitle}
                summary={`${attendanceCounts.present}/${attendanceCounts.total} ${t.coach.training.presentShort}${attendanceCounts.late ? ` · ${attendanceCounts.late} ${t.coach.training.lateShort}` : ''}${attendanceCounts.absent ? ` · ${attendanceCounts.absent} ${t.coach.training.absentShort}` : ''}`}
              >
                {groupAthletes.length > 0 ? (
                  <div className="space-y-3">
                    {athleteSections.map((sec) => (
                      <div key={sec.id} className="space-y-1.5">
                        {sec.title && (
                          <div className="px-1 text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-muted">
                            {sec.title}
                          </div>
                        )}
                        {sec.athletes.map((athlete) => {
                          const status = attendanceMap.get(athlete.id) ?? 'PRESENT';
                          const injuries = activeInjuriesByAthlete.get(athlete.id) ?? [];
                          const statusTone = status === 'PRESENT' ? 'OK' : status === 'LATE' ? 'PB' : 'FAIL';
                          return (
                            <div key={athlete.id} className="kh-inner flex flex-wrap items-center gap-2 p-2.5">
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                <button
                                  type="button"
                                  data-tone={statusTone}
                                  onClick={() => mutate((s) => cycleCoachAttendance(s, selectedDate, activeGroup.id, athlete.id))}
                                  className="kh-tag pressable flex-none tabular-nums"
                                >
                                  {t.coach.attendance[status]}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openModal({ type: 'coachAthlete', athleteId: athlete.id })}
                                  className="min-w-0 flex-1 truncate text-left text-sm font-extrabold text-ink hover:underline"
                                >
                                  {athlete.name}
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center gap-1">
                                {injuries.map((inj) => (
                                  <button
                                    key={inj.id}
                                    type="button"
                                    data-tone="FAIL"
                                    onClick={() => openModal({ type: 'coachInjury', athleteId: athlete.id, injuryId: inj.id })}
                                    className="kh-tag pressable"
                                    title={inj.title}
                                  >
                                    <AlertTriangle size={11} />
                                    <span className="max-w-[7rem] truncate">{inj.title}</span>
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  className="kh-icon-btn pressable !size-7"
                                  aria-label={t.coach.training.addLimitation}
                                  title={t.coach.training.addLimitation}
                                  onClick={() => openModal({ type: 'coachInjury', athleteId: athlete.id })}
                                >
                                  <AlertTriangle size={14} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyHint>{t.coach.training.noAthletesInGroup}</EmptyHint>
                )}
              </StoredTile>
              </div>

              {/* Coach Notes Tile */}
              <StoredTile
                id="coach-tile-notes"
                tileKey="coach-tr:notes"
                tone="DAILY"
                icon={<NotebookPen size={20} />}
                code={t.coach.training.notesTitle}
                label={t.coach.training.notesTitle}
                summary={`${dayNotes.length}`}
              >
                <div className="space-y-3">
                  <form onSubmit={submitNote} className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                        aria-pressed={!noteTargetAthleteId}
                        onClick={() => setNoteTargetAthleteId('')}
                      >
                        {t.coach.training.wholeGroup}
                      </button>
                      {groupAthletes.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                          aria-pressed={noteTargetAthleteId === a.id}
                          onClick={() => setNoteTargetAthleteId(a.id)}
                        >
                          {a.name}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        ref={noteInputRef}
                        type="text"
                        className="kh-input flex-1"
                        data-size="sm"
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder={t.coach.training.notePlaceholder}
                      />
                      <button type="submit" className="kh-btn pressable" data-variant="solid" disabled={!noteText.trim()}>
                        <Send size={15} />
                      </button>
                    </div>
                  </form>

                  {dayNotes.length > 0 ? (
                    <div className="space-y-1.5">
                      {dayNotes.map((note) => {
                        const targetAthlete = note.athleteId ? athleteMap.get(note.athleteId) : undefined;
                        return (
                          <div key={note.id} className="kh-inner flex items-start justify-between gap-2 p-2.5">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-muted">
                                <span className="tabular-nums">{timeOf(note.loggedAt)}</span>
                                <span className="kh-tag" data-tone={targetAthlete ? 'SR' : 'NEUTRAL'}>
                                  {targetAthlete ? targetAthlete.name : t.coach.training.wholeGroup}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-semibold text-ink break-words">{note.text}</p>
                            </div>
                            <button
                              type="button"
                              className="kh-mini-btn pressable !size-7"
                              aria-label={t.common.delete}
                              onClick={() => {
                                mutate((s) => deleteCoachNote(s, note.id));
                                offerRemovalUndo(() => mutate((s) => restoreCoachNote(s, note)), { label: t.common.deleted });
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <EmptyHint>{t.coach.training.noNotesYet}</EmptyHint>
                  )}
                </div>
              </StoredTile>
            </>
          )}
        </div>
      </div>

      {/* Widgets Picker Popover above ActionDock */}
      {pickerOpen && activeTab === 'training' && createPortal(
        <div
          data-no-swipe
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 z-30 w-[calc(100%-2rem)] max-w-xs -translate-x-1/2"
        >
          <div className="kh-card space-y-1.5 p-2.5 shadow-lg">
            <div className="px-1 text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-muted">
              {t.coach.widgets.moreWidgets}
            </div>
            {enabledWidgets.includes('timer2') && (
              <button
                type="button"
                className="kh-inner pressable flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-extrabold"
                onClick={() => { toggleWidget('timer2'); setPickerOpen(false); }}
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
                className="kh-inner pressable flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-extrabold"
                onClick={() => { toggleWidget('counter'); setPickerOpen(false); }}
              >
                <span className="flex items-center gap-2"><Hash size={15} /> {t.focus.counterTitle}</span>
                <span className="flex items-center gap-1.5">
                  {isCounterActive && <span className="kh-tag tabular-nums" data-tone="DAILY">{counter.count}</span>}
                  {widgetsOpen.counter && <Check size={14} />}
                </span>
              </button>
            )}
            {enabledWidgets.includes('challenge') && (
              <button
                type="button"
                className="kh-inner pressable flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-extrabold"
                onClick={() => { toggleWidget('challenge'); setPickerOpen(false); }}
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
      )}

      <ActionDock tab="training" label={t.coach.nav.training} actions={dockActions} />
      {detailEntry && detailTarget && (
        <CoachBlockDetailModal
          group={detailEntry.group}
          date={selectedDate}
          session={detailEntry.session}
          block={detailEntry.block}
          subgroupId={detailTarget.subgroupId}
          onClose={() => setDetailTarget(null)}
          onEdit={() => {
            const { groupId, sessionId, blockId } = detailTarget;
            setDetailTarget(null);
            openModal({
              type: 'coachBlock',
              groupId,
              date: selectedDate,
              sessionId,
              blockId,
            });
          }}
          onDelete={async () => {
            const { group, session, block, source } = detailEntry;
            const actLabel = blockActivityLabel(block, code, prepCatMap, lang);
            const confirmed = await confirm({
              title: t.confirm.deleteTitle,
              message: `${actLabel} (${block.startTime}–${block.endTime})`,
              danger: true,
            });
            if (!confirmed) return;
            const scope = source === 'OVERRIDE' ? 'DAY' : 'RECURRING';
            const snap = snapshotCoachBlockDelete(state, group.id, selectedDate, scope);
            mutate((s) => deleteCoachBlockFromDay(s, group, selectedDate, session.id, block.id, scope));
            setDetailTarget(null);
            offerRemovalUndo(() => mutate((s) => restoreCoachBlockDelete(s, snap)), { label: t.common.deleted });
          }}
        />
      )}
      <CoachSpotlightTour
        tab="training"
        open={tourOpen}
        onClose={closeTour}
        steps={[
          { targetId: 'coach-training-day', title: t.coach.tour.training.dayTitle, body: t.coach.tour.training.dayBody },
          { targetId: 'coach-training-groups', title: t.coach.tour.training.groupsTitle, body: t.coach.tour.training.groupsBody },
          { targetId: 'coach-training-rotations', title: t.coach.tour.training.rotationsTitle, body: t.coach.tour.training.rotationsBody },
          { targetId: 'coach-training-attendance', title: t.coach.tour.training.attendanceTitle, body: t.coach.tour.training.attendanceBody },
        ]}
      />
    </div>
  );
}

function TrainingSessionBlocksList({
  blocks,
  group,
  selectedDate,
  nowMinutes,
  today,
  prepCatMap,
  placeMap,
  code,
  lang,
  dragLabel,
  editLabel,
  onOpenDetail,
  onEdit,
  onReorder,
}: {
  blocks: CoachPlannedBlock[];
  group: CoachGroup;
  selectedDate: string;
  nowMinutes: number;
  today: string;
  prepCatMap: Map<string, PrepCategory>;
  placeMap: Map<string, import('../../types').CoachPlace>;
  code: (ap: Apparatus) => string;
  lang: 'en' | 'it';
  dragLabel: string;
  editLabel: string;
  onOpenDetail: (blockId: string, subgroupId?: string) => void;
  onEdit: (blockId: string) => void;
  onReorder: (from: number, to: number) => void;
}) {
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(blocks.length, onReorder);

  return (
    <div className="space-y-2">
      {group.subgroups.length > 0 && (
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${group.subgroups.length}, minmax(0, 1fr))` }}
        >
          {group.subgroups.map((sg) => (
            <div
              key={sg.id}
              className="rounded-lg bg-inset px-2 py-0.5 text-center text-[11px] font-extrabold text-muted"
            >
              {sg.name}
            </div>
          ))}
        </div>
      )}
      <div className="space-y-1.5">
        {blocks.map((block, index) => {
          const dragging = dragIndex === index;
          const activeNow = isBlockActiveNow(block, selectedDate, nowMinutes, today);
          const lanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : [];
          const timeRange = `${block.startTime}–${block.endTime}`;
          const place = block.placeId ? placeMap.get(block.placeId) : undefined;

          if (!block.splitBySubgroup || lanes.length === 0) {
            const { tone, label, cat } = resolveBlockActivity(
              block.kind,
              block.activity,
              block.title,
              prepCatMap,
              code,
              lang,
              group.tone,
            );
            return (
              <div
                key={block.id}
                ref={registerRow(index)}
                {...getRowDragProps(index)}
                className={cn(
                  'relative transition-shadow',
                  dragging && 'shadow-lg ring-2 ring-tone-border rounded-2xl',
                )}
              >
                {blocks.length > 1 && (
                  <button
                    type="button"
                    data-tone={tone}
                    className="kh-tile-btn pressable absolute left-1.5 top-1.5 z-10 !size-6 opacity-75 hover:opacity-100 cursor-grab active:cursor-grabbing"
                    aria-label={dragLabel}
                    title={dragLabel}
                    onClick={(e) => e.stopPropagation()}
                    {...getHandleProps(index)}
                  >
                    <GripVertical size={13} />
                  </button>
                )}
                <button
                  type="button"
                  data-tone={tone}
                  aria-label={`${label} ${timeRange}`}
                  onClick={() => onOpenDetail(block.id)}
                  className={cn(
                    'kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-8 py-2.5 text-center',
                    activeNow && 'kh-schedule-block-now',
                  )}
                >
                  <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                    {formatMinutes(block.minutes)}
                  </span>
                  <span className="flex flex-none items-center justify-center" data-tone-ink>
                    {block.kind === 'APPARATUS' ? (
                      <ApparatusIcon apparatus={block.activity as Apparatus} size={24} />
                    ) : (
                      <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={24} />
                    )}
                  </span>
                  <span className="text-xs font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                    {timeRange}
                  </span>
                  {place && (
                    <span className="kh-tag mt-0.5 !px-1.5 !py-0 text-[10px]" data-tone={place.tone ?? 'NEUTRAL'}>
                      {place.name}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  data-tone={tone}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(block.id);
                  }}
                  className="kh-tile-btn pressable absolute bottom-1.5 right-1.5 z-10 !size-6"
                  aria-label={editLabel}
                  title={editLabel}
                >
                  <Pencil size={13} />
                </button>
              </div>
            );
          }

          const firstTone = lanes[0]?.detail
            ? resolveBlockActivity(
                lanes[0].detail.kind,
                lanes[0].detail.activity,
                lanes[0].detail.title,
                prepCatMap,
                code,
                lang,
                group.tone,
              ).tone
            : 'NEUTRAL';
          const lastDetail = lanes[lanes.length - 1]?.detail;
          const lastTone = lastDetail
            ? resolveBlockActivity(
                lastDetail.kind,
                lastDetail.activity,
                lastDetail.title,
                prepCatMap,
                code,
                lang,
                group.tone,
              ).tone
            : 'NEUTRAL';

          return (
            <div
              key={block.id}
              ref={registerRow(index)}
              {...getRowDragProps(index)}
              className={cn(
                'relative grid gap-1.5 transition-shadow',
                dragging && 'shadow-lg ring-2 ring-tone-border rounded-2xl',
              )}
              style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` }}
            >
              {blocks.length > 1 && (
                <button
                  type="button"
                  data-tone={firstTone}
                  className="kh-tile-btn pressable absolute left-1.5 top-1.5 z-10 !size-6 opacity-75 hover:opacity-100 cursor-grab active:cursor-grabbing"
                  aria-label={dragLabel}
                  title={dragLabel}
                  onClick={(e) => e.stopPropagation()}
                  {...getHandleProps(index)}
                >
                  <GripVertical size={13} />
                </button>
              )}
              {lanes.map((lane) => {
                const sub = lane.detail;
                if (!sub) {
                  return (
                    <button
                      key={lane.id}
                      type="button"
                      data-tone="NEUTRAL"
                      aria-label={`${lane.label} ${timeRange}`}
                      onClick={() => onOpenDetail(block.id, lane.id)}
                      className={cn(
                        'kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-2 pt-5 pb-2.5 text-center',
                        activeNow && 'kh-schedule-block-now',
                      )}
                    >
                      <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-75" data-tone-ink>
                        {formatMinutes(block.minutes)}
                      </span>
                      {group.subgroups.length === 0 && (
                        <span className="text-[10px] font-extrabold uppercase opacity-75" data-tone-ink>
                          {lane.short}
                        </span>
                      )}
                      <span className="text-xs font-extrabold opacity-60" data-tone-ink>—</span>
                      <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-80" data-tone-ink>
                        {timeRange}
                      </span>
                    </button>
                  );
                }

                const { tone, label, cat } = resolveBlockActivity(
                  sub.kind,
                  sub.activity,
                  sub.title,
                  prepCatMap,
                  code,
                  lang,
                  group.tone,
                );
                return (
                  <button
                    key={lane.id}
                    type="button"
                    data-tone={tone}
                    aria-label={`${lane.label} ${label} ${timeRange}`}
                    onClick={() => onOpenDetail(block.id, lane.id)}
                    className={cn(
                      'kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-2 pt-5 pb-2.5 text-center',
                      activeNow && 'kh-schedule-block-now',
                    )}
                  >
                    <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                      {formatMinutes(block.minutes)}
                    </span>
                    {group.subgroups.length === 0 && (
                      <span className="text-[10px] font-extrabold uppercase opacity-80" data-tone-ink>
                        {lane.short}
                      </span>
                    )}
                    <span className="flex flex-none items-center justify-center" data-tone-ink>
                      {sub.kind === 'APPARATUS' ? (
                        <ApparatusIcon apparatus={sub.activity as Apparatus} size={22} />
                      ) : (
                        <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={22} />
                      )}
                    </span>
                    <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                      {timeRange}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                data-tone={lastTone}
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(block.id);
                }}
                className="kh-tile-btn pressable absolute bottom-1.5 right-1.5 z-10 !size-6"
                aria-label={editLabel}
                title={editLabel}
              >
                <Pencil size={13} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
