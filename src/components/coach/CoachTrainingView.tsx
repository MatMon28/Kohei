import {
  Blocks,
  ClipboardCheck,
  Clock,
  Music,
  NotebookPen,
  Plus,
  Timer as TimerIcon,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { normalizeCoachSettings } from '../../context/appStorage';
import {
  addCoachNote,
  cycleCoachAttendance,
  cycleCoachCompetitionParticipantStatus,
  deleteCoachCompetition,
  deleteCoachNote,
  isInjuryActiveOnDate,
  removeCoachCompetitionParticipant,
  restoreCoachCompetition,
  restoreCoachNote,
  toggleCoachNotePinned,
  updateCoachNote,
} from '../../context/actions';
import { useCoachWidgets } from '../../context/CoachWidgetsContext';
import { useCoachMusic } from '../../context/CoachMusicContext';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { patchUiState, readUiState } from '../../storage/uiState';
import { useCoachPageTour } from './CoachSpotlightTour';
import { useCoachTour } from './coachTourState';
import {
  CoachTrainingQuickStart,
  CoachTrainingSpotlightTour,
  CoachTrainingTourPreview,
  CoachWidgetsPickerPopover,
  pickInitialCoachGroupId,
} from './CoachTrainingParts';
import { CoachCompetitionsTile } from './CoachCompetitionsTile';
import { CoachNotesTile } from './CoachNotesTile';
import { CoachAttendanceTile } from './CoachTrainingTiles';
import { CoachBlockDetailModal } from './modals/CoachBlockDetailModal';
import {
  blockActivityLabel,
  CoachLiveRotationsSection,
  TrainingSessionBlocksList,
  type BlockDetailTarget,
} from './CoachTrainingRotations';
import type { AttendanceStatus, CoachGroup, CoachInjury } from '../../types';
import { cn } from '../../utils/cn';
import {
  groupMembersBySubgroup,
  isGroupArchived,
  orderGroupAthletes,
} from '../../utils/coachGroups';
import {
  deleteCoachBlockFromDay,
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
import { fmt } from '../../utils/search';
import { scrollToTileTop } from '../../utils/scrollToTile';
import { useTileGridSpans } from '../../utils/tileGrid';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { EmptyHint, StoredTile } from '../common/Tile';
import { BackupReminderBanner } from '../modals/BackupReminderBanner';
import { DayNavigator } from '../training/DayNavigator';

export function CoachTrainingView() {
  const { isPlaying: isMusicPlaying, widgetMode, setWidgetMode } = useCoachMusic();
  const { state, mutate, t, lang, code } = useAppState();
  const {
    selectedDate, setSelectedDate, setExpanded, openModal, confirm, activeTab, setActiveTab,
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

  const [selectedGroupId, setSelectedGroupId] = useState<string>(() =>
    pickInitialCoachGroupId(state, selectedDate),
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<BlockDetailTarget | null>(null);
  const [prevActiveTab, setPrevActiveTab] = useState(activeTab);
  if (prevActiveTab !== activeTab) {
    setPrevActiveTab(activeTab);
    if (activeTab !== 'training' && pickerOpen) {
      setPickerOpen(false);
    }
  }
  const noteInputRef = useRef<HTMLTextAreaElement>(null);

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
        if (isGroupArchived(g)) return false;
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
    () =>
      activeGroup
        ? orderGroupAthletes(
            activeGroup,
            state.coachAthletes.filter((a) => a.groupIds.includes(activeGroup.id)),
          )
        : [],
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

  const markedDates = useMemo(() => {
    const dates = new Set<string>();
    for (const a of state.coachAttendance) dates.add(a.date);
    for (const n of state.coachNotes) dates.add(n.date);
    for (const d of state.coachDayPlans) dates.add(d.date);
    for (const c of state.coachCompetitions) dates.add(c.date);
    return dates;
  }, [state.coachAttendance, state.coachNotes, state.coachDayPlans, state.coachCompetitions]);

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

  const focusNotesComposer = () => {
    setPickerOpen(false);
    setExpanded('coach-tr:notes', true);
    window.setTimeout(() => {
      const el = document.getElementById('coach-tile-notes');
      if (el) scrollToTileTop(el);
      noteInputRef.current?.focus();
    }, 160);
  };

  const coachSettings = normalizeCoachSettings(state.settings.coach);
  const showAthleteNotes = coachSettings.showAthleteNotesOnTile !== false;
  const enabledWidgets = coachSettings.enabledWidgets;
  const secondaryActiveCount =
    (enabledWidgets.includes('timer2') && !widgetsOpen.timer2 && isTimer2Running ? 1 : 0) +
    (enabledWidgets.includes('counter') && !widgetsOpen.counter && isCounterActive ? 1 : 0) +
    (enabledWidgets.includes('challenge') && !widgetsOpen.challenge && isChallengeActive ? 1 : 0);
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
      onClick: focusNotesComposer,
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
      liveDot: widgetMode === 'closed' && isMusicPlaying,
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
    return groupMembersBySubgroup(activeGroup, groupAthletes, false).map((bucket) => ({
      id: bucket.id,
      title: bucket.subgroup
        ? bucket.subgroup.name
        : bucket.id === '__unassigned__' && activeGroup.subgroups.length > 0
          ? t.coach.groups.unassignedSubgroup
          : undefined,
      athletes: bucket.athletes,
    }));
  }, [activeGroup, groupAthletes, t.coach.groups.unassignedSubgroup]);

  const activeGroups = useMemo(
    () => state.coachGroups.filter((g) => !isGroupArchived(g)),
    [state.coachGroups],
  );

  const tourPreview = useMemo(
    () => ((tourOpen || coachTour?.phase === 'INTRO') && activeGroups.length === 0 ? getCoachTourPreview(lang) : null),
    [tourOpen, coachTour?.phase, activeGroups.length, lang],
  );

  const quickStep1Done = activeGroups.length > 0 && state.coachAthletes.length > 0;
  const quickStep2Done = state.coachRecurringPlans.length > 0 || state.coachDayPlans.length > 0;
  const quickStep3Done = state.coachAttendance.length > 0 || isTimer1Running || isTimer2Running || isCounterActive || isChallengeActive;
  const quickStep4Done = state.coachMusicAssignments.length > 0 || state.prepPlans.length > 0;
  const showQuickStart = coachTour?.phase !== 'INTRO' && !quickStartDismissed && (activeGroups.length === 0 || !(quickStep1Done && quickStep2Done && quickStep3Done && quickStep4Done));

  const coachTileKeys = useMemo(
    () => (activeGroup ? ['coach-tr:rotations', 'coach-tr:attendance', 'coach-tr:competitions', 'coach-tr:notes'] : []),
    [activeGroup],
  );
  const coachTileSpans = useTileGridSpans(coachTileKeys);
  const rotationBlockCount = activeResolved?.sessions.reduce((sum, s) => sum + s.blocks.length, 0) ?? 0;
  const rotationsEmpty = !activeResolved?.isRest && rotationBlockCount === 0;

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
        <CoachTrainingQuickStart
          selectedDate={selectedDate}
          quickStep1Done={quickStep1Done}
          quickStep2Done={quickStep2Done}
          quickStep3Done={quickStep3Done}
          quickStep4Done={quickStep4Done}
          onDismiss={() => {
            setQuickStartDismissed(true);
            patchUiState({ coachQuickStartDismissed: true });
          }}
          onToggleTimer1={() => toggleWidget('timer1')}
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
          {tourPreview && !activeGroup && <CoachTrainingTourPreview tourPreview={tourPreview} />}
          {activeGroup && (
            <div className="grid grid-cols-2 gap-2.5">
              {/* Rotations Tile */}
              <StoredTile
                id="coach-tile-rotations"
                tileKey="coach-tr:rotations"
                tourId="coach-training-rotations"
                tone={activeGroup.tone}
                icon={<Clock size={20} />}
                code={t.coach.training.rotationsTitle}
                label={t.coach.training.rotationsTitle}
                compact
                spanFull={coachTileSpans['coach-tr:rotations'] === 2}
                empty={rotationsEmpty}
                summary={
                  activeResolved?.isRest
                    ? t.plan.rest
                    : rotationBlockCount === 0
                      ? t.coach.training.noBlocksShort
                      : `${rotationBlockCount} ${t.coach.training.blocksCount}`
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
                        onOpenDetail={(blockId, subgroupId) =>
                          setDetailTarget({
                            groupId: activeGroup.id,
                            sessionId: session.id,
                            blockId,
                            subgroupId,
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

              {/* Attendance & Limitations Tile */}
              <CoachAttendanceTile
                groupAthletesCount={groupAthletes.length}
                athleteSections={athleteSections}
                attendanceCounts={attendanceCounts}
                attendanceMap={attendanceMap}
                activeInjuriesByAthlete={activeInjuriesByAthlete}
                compact
                spanFull={coachTileSpans['coach-tr:attendance'] === 2}
                onCycleAttendance={(athleteId) => mutate((s) => cycleCoachAttendance(s, selectedDate, activeGroup.id, athleteId))}
                onOpenAthlete={(athleteId) => openModal({ type: 'coachAthlete', athleteId })}
                onOpenInjury={(athleteId, injuryId) => openModal({ type: 'coachInjury', athleteId, injuryId, date: selectedDate })}
              />

              {/* Competitions Tile */}
              <CoachCompetitionsTile
                group={activeGroup}
                selectedDate={selectedDate}
                competitions={state.coachCompetitions}
                groupAthletes={groupAthletes}
                compact
                spanFull={coachTileSpans['coach-tr:competitions'] === 2}
                onAddCompetition={() =>
                  openModal({ type: 'coachCompetition', groupId: activeGroup.id, defaultDate: selectedDate })
                }
                onEditCompetition={(competitionId) =>
                  openModal({ type: 'coachCompetition', groupId: activeGroup.id, competitionId })
                }
                onDeleteCompetition={async (comp) => {
                  const confirmed = await confirm({
                    title: t.confirm.deleteTitle,
                    message: fmt(t.coach.competitions.deleteMsg, { name: comp.name }),
                    danger: true,
                  });
                  if (!confirmed) return;
                  mutate((s) => deleteCoachCompetition(s, comp.id));
                  offerRemovalUndo(() => mutate((s) => restoreCoachCompetition(s, comp)), { label: t.common.deleted });
                }}
                onCycleParticipantStatus={(competitionId, athleteId) =>
                  mutate((s) => cycleCoachCompetitionParticipantStatus(s, competitionId, athleteId))
                }
                onRemoveParticipant={(comp, athleteId) => {
                  const removedIdx = comp.participants.findIndex((p) => p.athleteId === athleteId);
                  if (removedIdx < 0) return;
                  const removed = comp.participants[removedIdx];
                  mutate((s) => removeCoachCompetitionParticipant(s, comp.id, athleteId));
                  offerRemovalUndo(
                    () =>
                      mutate((s) => {
                        const current = s.coachCompetitions.find((c) => c.id === comp.id);
                        if (!current || current.participants.some((p) => p.athleteId === removed.athleteId)) {
                          return s;
                        }
                        const participants = [...current.participants];
                        participants.splice(Math.min(removedIdx, participants.length), 0, removed);
                        return {
                          ...s,
                          coachCompetitions: s.coachCompetitions.map((c) =>
                            c.id === comp.id
                              ? { ...c, participants, updatedAt: new Date().toISOString() }
                              : c,
                          ),
                        };
                      }),
                    { label: t.common.deleted },
                  );
                }}
              />

              {/* Coach Notes Tile */}
              <CoachNotesTile
                group={activeGroup}
                selectedDate={selectedDate}
                groupAthletes={groupAthletes}
                notes={state.coachNotes}
                athleteMap={athleteMap}
                showAthleteNotes={showAthleteNotes}
                noteInputRef={noteInputRef}
                compact
                spanFull={coachTileSpans['coach-tr:notes'] === 2}
                onQuickAdd={focusNotesComposer}
                onAddNote={({ text, subgroupId, athleteId }) => {
                  const now = new Date().toISOString();
                  mutate((s) =>
                    addCoachNote(s, {
                      id: uid(),
                      date: selectedDate,
                      loggedAt: now,
                      groupId: activeGroup.id,
                      ...(subgroupId ? { subgroupId } : {}),
                      ...(athleteId ? { athleteId } : {}),
                      text,
                      updatedAt: now,
                    }),
                  );
                }}
                onUpdateNote={(noteId, text) => mutate((s) => updateCoachNote(s, noteId, text))}
                onTogglePin={(noteId) => mutate((s) => toggleCoachNotePinned(s, noteId))}
                onDeleteNote={(note) => {
                  mutate((s) => deleteCoachNote(s, note.id));
                  offerRemovalUndo(() => mutate((s) => restoreCoachNote(s, note)), { label: t.common.deleted });
                }}
                onOpenAllNotes={() =>
                  openModal({
                    type: 'coachAllNotes',
                    groupId: activeGroup.id,
                    onJumpToDay: (date, targetGroupId) => {
                      setSelectedDate(date);
                      if (targetGroupId) setSelectedGroupId(targetGroupId);
                    },
                  })
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* Widgets Picker Popover above ActionDock */}
      {pickerOpen && activeTab === 'training' && (
        <CoachWidgetsPickerPopover
          enabledWidgets={enabledWidgets}
          widgetsOpen={widgetsOpen}
          isTimer2Running={isTimer2Running}
          isCounterActive={isCounterActive}
          isChallengeActive={isChallengeActive}
          counterBadge={counterBadge}
          onToggleWidget={toggleWidget}
          onClose={() => setPickerOpen(false)}
        />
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
      <CoachTrainingSpotlightTour open={tourOpen} onClose={closeTour} />
    </div>
  );
}
