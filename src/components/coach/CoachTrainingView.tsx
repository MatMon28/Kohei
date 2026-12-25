import {
  Blocks,
  Check,
  ClipboardCheck,
  Clock,
  Hash,
  Music,
  NotebookPen,
  Plus,
  Timer as TimerIcon,
  Trophy,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppState, useAppUi } from '../../context/AppContext';
import { normalizeCoachSettings } from '../../context/appStorage';
import {
  addCoachNote,
  cycleCoachAttendance,
  deleteCoachNote,
  isInjuryActiveOnDate,
  restoreCoachNote,
} from '../../context/actions';
import { useCoachWidgets } from '../../context/CoachWidgetsContext';
import { useCoachMusic } from '../../context/CoachMusicContext';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { patchUiState, readUiState } from '../../storage/uiState';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';
import { useCoachTour } from './coachTourState';
import { CoachAttendanceTile, CoachNotesTile, CoachQuickStartCard } from './CoachTrainingTiles';
import { CoachBlockDetailModal } from './modals/CoachBlockDetailModal';
import {
  blockActivityLabel,
  CoachLiveRotationsSection,
  TrainingSessionBlocksList,
  type BlockDetailTarget,
} from './CoachTrainingRotations';
import type { Apparatus, AttendanceStatus, CoachAthlete, CoachGroup, CoachInjury } from '../../types';
import { cn } from '../../utils/cn';
import {
  deleteCoachBlockFromDay,
  nowMinutesOf,
  reorderCoachSessionBlocks,
  resolveEffectiveGroupDay,
  resolveLiveCoachRotations,
  saveCoachDayOverride,
  saveCoachRecurringDay,
} from '../../utils/coachSchedule';
import { restoreCoachBlockDelete, snapshotCoachBlockDelete } from '../../context/coachUndoActions';
import { weekdayKeyOf } from '../../utils/planning';
import { useNowMinutes } from '../../utils/coachClock';
import { todayKey } from '../../utils/dates';
import { sumCounterEntries } from '../../utils/focusChallengeRunner';
import { uid } from '../../utils/ids';
import { scrollToTileTop } from '../../utils/scrollToTile';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { EmptyHint, StoredTile, Tile } from '../common/Tile';
import { BackupReminderBanner } from '../modals/BackupReminderBanner';
import { DayNavigator } from '../training/DayNavigator';

export function CoachTrainingView() {
  const { isPlaying: isMusicPlaying, widgetMode, setWidgetMode } = useCoachMusic();
  const { state, mutate, t, lang, code } = useAppState();
  const {
    selectedDate, setExpanded, openModal, confirm, activeTab, setActiveTab,
  } = useAppUi();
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
  const coachTour = useCoachTour();
  const [quickStartDismissed, setQuickStartDismissed] = useState(() => Boolean(readUiState().coachQuickStartDismissed));
  const nowMinutes = useNowMinutes(activeTab === 'training');

  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => {
    const todayStr = todayKey();
    const myId = state.coachPeople.find((p) => p.isMe)?.id;
    if (selectedDate === todayStr) {
      const nowM = nowMinutesOf();
      const mine = resolveLiveCoachRotations(state, todayStr, nowM, myId);
      const live = mine.length > 0 ? mine : resolveLiveCoachRotations(state, todayStr, nowM);
      if (live[0]) return live[0].group.id;
    }
    // Sort deterministically by id so IndexedDB key-order reload never switches the default group,
    // and prefer groups coached by the signed-in coach (`isMe`).
    const orderedGroups = [...state.coachGroups].sort((a, b) => a.id.localeCompare(b.id));
    const isMine = (g: CoachGroup) => Boolean(myId && g.coachIds.includes(myId));
    const isActive = (g: CoachGroup) => {
      const res = resolveEffectiveGroupDay(state, g, selectedDate);
      return !res.isRest && res.sessions.length > 0;
    };
    const pick =
      orderedGroups.find((g) => isMine(g) && isActive(g)) ??
      orderedGroups.find(isActive) ??
      orderedGroups.find(isMine) ??
      orderedGroups[0];
    return pick?.id ?? '';
  });
  const [noteTargetAthleteId, setNoteTargetAthleteId] = useState<string>('');
  const [noteText, setNoteText] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const prevPickerFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!pickerOpen || activeTab !== 'training') return;
    prevPickerFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      pickerRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPickerOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || pickerRef.current?.contains(target) || target.closest('.kh-dock')) return;
      setPickerOpen(false);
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
  }, [pickerOpen, activeTab]);
  const [detailTarget, setDetailTarget] = useState<BlockDetailTarget | null>(null);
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

  // Show permanent groups plus temporary groups with an active day plan on selectedDate
  const visibleGroups = useMemo(
    () =>
      state.coachGroups.filter((g) => {
        if (!g.isTemporary) return true;
        const dp = state.coachDayPlans.find((d) => d.date === selectedDate && d.groupId === g.id);
        return Boolean(dp && !dp.isRest && dp.sessions.some((s) => !s.isRest && s.blocks.length > 0));
      }),
    [state.coachGroups, state.coachDayPlans, selectedDate],
  );

  // Groups active on selectedDate (or all visible groups if none scheduled)
  const dayGroups = useMemo(() => {
    const active = visibleGroups.filter((g) => {
      const res = resolveEffectiveGroupDay(state, g, selectedDate);
      return !res.isRest && res.sessions.length > 0;
    });
    return active.length > 0 ? active : visibleGroups;
  }, [state, visibleGroups, selectedDate]);

  const activeGroup: CoachGroup | undefined = useMemo(
    () => dayGroups.find((g) => g.id === selectedGroupId) ?? visibleGroups.find((g) => g.id === selectedGroupId) ?? dayGroups[0],
    [dayGroups, visibleGroups, selectedGroupId],
  );

  const myCoachId = useMemo(
    () => state.coachPeople.find((p) => p.isMe)?.id,
    [state.coachPeople],
  );

  const liveRotations = useMemo(() => {
    if (!isToday) return [];
    if (activeGroup) {
      return resolveLiveCoachRotations(state, today, nowMinutes).filter(
        (entry) => entry.group.id === activeGroup.id,
      );
    }
    const mine = resolveLiveCoachRotations(state, today, nowMinutes, myCoachId);
    return mine.length > 0 ? mine : resolveLiveCoachRotations(state, today, nowMinutes);
  }, [isToday, state, today, nowMinutes, myCoachId, activeGroup]);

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
      if (!isInjuryActiveOnDate(inj, selectedDate)) continue;
      const list = map.get(inj.athleteId) ?? [];
      list.push(inj);
      map.set(inj.athleteId, list);
    }
    return map;
  }, [state.coachInjuries, selectedDate]);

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
  const counterBadge = counter.mode === 'SUM' ? sumCounterEntries(counter.entries) : counter.count;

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

  const tourPreview = useMemo(() => ((tourOpen || coachTour?.phase === 'INTRO') && state.coachGroups.length === 0 ? getCoachTourPreview(lang) : null), [tourOpen, coachTour?.phase, state.coachGroups.length, lang]);

  const quickStep1Done = state.coachGroups.length > 0 && state.coachAthletes.length > 0;
  const quickStep2Done = state.coachRecurringPlans.length > 0 || state.coachDayPlans.length > 0;
  const quickStep3Done = state.coachAttendance.length > 0 || isTimer1Running || isTimer2Running || isCounterActive || isChallengeActive;
  const quickStep4Done = state.coachMusicAssignments.length > 0 || state.prepPlans.length > 0;
  const showQuickStart = coachTour?.phase !== 'INTRO' && !quickStartDismissed && (state.coachGroups.length === 0 || !(quickStep1Done && quickStep2Done && quickStep3Done && quickStep4Done));

  return (
    <div className="space-y-3">
      <div data-tour-id="coach-training-day">
        <DayNavigator markedDates={markedDates} ignoreFocus />
      </div>

      {/* Group Switcher */}
      {visibleGroups.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t.coach.nav.groups} data-tour-id="coach-training-groups">
          {visibleGroups.map((group) => {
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

      <BackupReminderBanner />

      {showQuickStart && (
        <CoachQuickStartCard
          onDismiss={() => {
            setQuickStartDismissed(true);
            patchUiState({ coachQuickStartDismissed: true });
          }}
          steps={[
            {
              id: 'group',
              done: quickStep1Done,
              tone: 'FX',
              icon: <Users size={15} />,
              label: t.coach.quickStart.step1,
              actionLabel: state.coachGroups.length === 0 ? t.coach.groups.createGroup : t.coach.groups.addAthlete,
              onAction: () => {
                if (state.coachGroups.length === 0) {
                  openModal({ type: 'coachGroup' });
                } else {
                  openModal({ type: 'coachAthlete', defaultGroupId: state.coachGroups[0].id });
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
                if (state.coachGroups.length > 0) {
                  openModal({ type: 'coachBlock', groupId: state.coachGroups[0].id, date: selectedDate });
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
              onAction: () => toggleWidget('timer1'),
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
      )}

      {/* Live Current Rotation Banner */}
      <CoachLiveRotationsSection
        liveRotations={liveRotations}
        liveLabel={t.coach.training.liveNow}
        nowBadge={t.coach.training.nowBadge}
        nextBadge={t.coach.training.nextBadge}
        placeMap={placeMap}
        prepCatMap={prepCatMap}
        code={code}
        lang={lang}
        onSelectDetail={setDetailTarget}
      />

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
                  neutralBody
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
                neutralBody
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
              <CoachAttendanceTile
                groupAthletesCount={groupAthletes.length}
                athleteSections={athleteSections}
                attendanceCounts={attendanceCounts}
                attendanceMap={attendanceMap}
                activeInjuriesByAthlete={activeInjuriesByAthlete}
                onCycleAttendance={(athleteId) => mutate((s) => cycleCoachAttendance(s, selectedDate, activeGroup.id, athleteId))}
                onOpenAthlete={(athleteId) => openModal({ type: 'coachAthlete', athleteId })}
                onOpenInjury={(athleteId, injuryId) => openModal({ type: 'coachInjury', athleteId, injuryId, date: selectedDate })}
              />

              {/* Coach Notes Tile */}
              <CoachNotesTile
                groupAthletes={groupAthletes}
                dayNotes={dayNotes}
                athleteMap={athleteMap}
                noteTargetAthleteId={noteTargetAthleteId}
                onChangeTargetAthleteId={setNoteTargetAthleteId}
                noteText={noteText}
                onChangeNoteText={setNoteText}
                noteInputRef={noteInputRef}
                onSubmitNote={submitNote}
                onDeleteNote={(note) => {
                  mutate((s) => deleteCoachNote(s, note.id));
                  offerRemovalUndo(() => mutate((s) => restoreCoachNote(s, note)), { label: t.common.deleted });
                }}
              />
            </>
          )}
        </div>
      </div>

      {/* Widgets Picker Popover above ActionDock */}
      {pickerOpen && activeTab === 'training' && createPortal(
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
                role="menuitem"
                className="kh-inner pressable flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-extrabold"
                onClick={() => { toggleWidget('counter'); setPickerOpen(false); }}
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
    </div>
  );
}
