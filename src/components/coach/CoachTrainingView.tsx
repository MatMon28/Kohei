import {
  AlertTriangle,
  Check,
  ClipboardCheck,
  Clock,
  Hash,
  MessageSquarePlus,
  Music,
  NotebookPen,
  Plus,
  Send,
  SlidersHorizontal,
  Timer as TimerIcon,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import { normalizeCoachSettings } from '../../context/appStorage';
import { addCoachNote, cycleCoachAttendance, deleteCoachNote, restoreCoachNote } from '../../context/actions';
import { useCoachWidgets } from '../../context/CoachWidgetsContext';
import { useCoachMusic } from '../../context/CoachMusicContext';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, AttendanceStatus, CoachAthlete, CoachGroup, CoachPlannedBlock } from '../../types';
import { cn } from '../../utils/cn';
import { nowMinutesOf, resolveEffectiveGroupDay, resolveLiveCoachRotations } from '../../utils/coachSchedule';
import { timeOf, todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { scrollToTileTop } from '../../utils/scrollToTile';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { EmptyHint, Tile } from '../common/Tile';
import { BackupReminderBanner } from '../modals/BackupReminderBanner';
import { DayNavigator } from '../training/DayNavigator';
import { CoachWidgetsPane } from './widgets/CoachWidgetsPane';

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

export function CoachTrainingView() {
  const { isPlaying: isMusicPlaying, widgetMode, setWidgetMode } = useCoachMusic();
  const {
    state,
    mutate,
    t,
    lang,
    code,
    selectedDate,
    isExpanded,
    setExpanded,
    toggleExpanded,
    openModal,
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
  } = useCoachWidgets();

  const [nowMinutes, setNowMinutes] = useState(() => nowMinutesOf());
  useEffect(() => {
    const id = window.setInterval(() => setNowMinutes(nowMinutesOf()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => state.coachGroups[0]?.id ?? '');
  const [noteTargetAthleteId, setNoteTargetAthleteId] = useState<string>('');
  const [noteText, setNoteText] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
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

  const activeInjuriesByAthlete = useMemo(() => {
    const map = new Map<string, typeof state.coachInjuries>();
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
  const anyWidgetOpen = widgetsOpen.timer1 || widgetsOpen.timer2 || widgetsOpen.counter || widgetsOpen.challenge;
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
        setWidgetMode(widgetMode === 'half' ? 'strip' : 'half');
      },
    },
    {
      id: 'widgets',
      icon: <SlidersHorizontal size={19} />,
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

  return (
    <div className="space-y-3">
      <DayNavigator markedDates={markedDates} ignoreFocus />
      <BackupReminderBanner />

      {/* Live Current Rotation Banner */}
      {liveRotations.length > 0 && (
        <section data-tone="OK" className="kh-card space-y-2 p-3.5" aria-label={t.coach.training.liveNow}>
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.06em] text-ok-ink">
            <span className="size-2 rounded-full bg-ok-accent" aria-hidden="true" />
            <span>{t.coach.training.liveNow}</span>
          </div>
          <div className="space-y-2">
            {liveRotations.map(({ group, session, currentBlock, nextBlock }) => {
              const place = (currentBlock?.placeId ?? session.placeId) ? placeMap.get(currentBlock?.placeId ?? session.placeId ?? '') : undefined;
              return (
                <div key={session.id} className="kh-inner space-y-1.5 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-ink">{group.name}</span>
                    {place && <span className="kh-tag" data-tone={place.tone ?? 'NEUTRAL'}>{place.name}</span>}
                  </div>
                  {currentBlock ? (
                    <div className="text-xs font-bold">
                      <span className="kh-tag mr-1.5" data-tone="OK">NOW</span>
                      <span className="tabular-nums text-muted mr-1.5">{currentBlock.startTime}–{currentBlock.endTime}</span>
                      {currentBlock.splitBySubgroup && group.subgroups.length > 0 ? (
                        <span className="inline-flex flex-wrap gap-1.5">
                          {group.subgroups.map((sg) => {
                            const sub = currentBlock.bySubgroup?.[sg.id];
                            if (!sub) return null;
                            const actLabel = sub.kind === 'APPARATUS'
                              ? code(sub.activity as Apparatus)
                              : (prepCatMap.get(sub.activity) ? prepCategoryName(prepCatMap.get(sub.activity)!, lang) : sub.activity);
                            return (
                              <span key={sg.id} className="kh-tag" data-tone={sub.kind === 'APPARATUS' ? sub.activity : 'COND'}>
                                {sg.short}: {actLabel}
                              </span>
                            );
                          })}
                        </span>
                      ) : (
                        <span className="font-extrabold text-ink">
                          {blockActivityLabel(currentBlock, code, prepCatMap, lang)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-muted tabular-nums">
                      {session.startTime}–{session.endTime}
                    </div>
                  )}
                  {nextBlock && (
                    <div className="text-xs font-semibold text-muted">
                      <span className="kh-tag mr-1.5" data-tone="NEUTRAL">NEXT</span>
                      <span className="tabular-nums mr-1.5">{nextBlock.startTime}–{nextBlock.endTime}</span>
                      <span>{blockActivityLabel(nextBlock, code, prepCatMap, lang)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Group Switcher */}
      {state.coachGroups.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t.coach.nav.groups} data-no-swipe>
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
        <section className="kh-card p-4">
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

      {/* 2-Pane Layout on Tablet/PC when Widgets are open */}
      <div className={cn(anyWidgetOpen ? 'grid gap-3 md:grid-cols-[minmax(0,1fr)_22rem] lg:grid-cols-[minmax(0,1fr)_24rem] md:items-start' : 'space-y-3')}>
        <div className="space-y-3 min-w-0">
          {activeGroup && (
            <>
              {/* Rotations Tile */}
              <Tile
                id="coach-tile-rotations"
                tone={activeGroup.tone}
                icon={<Clock size={20} />}
                code={t.coach.training.rotationsTitle}
                label={t.coach.training.rotationsTitle}
                summary={
                  activeResolved?.isRest
                    ? t.plan.rest
                    : `${activeResolved?.sessions.reduce((sum, s) => sum + s.blocks.length, 0) ?? 0} ${t.coach.training.blocksCount}`
                }
                expanded={isExpanded('coach-tr:rotations')}
                onToggle={() => toggleExpanded('coach-tr:rotations')}
                onAdd={() => openModal({ type: 'coachBlock', groupId: activeGroup.id, date: selectedDate })}
                addLabel={t.coach.schedule.addSlot}
              >
                {activeResolved && !activeResolved.isRest && activeResolved.sessions.some((s) => s.blocks.length > 0) ? (
                  <div className="space-y-2">
                    {activeResolved.sessions.map((session) =>
                      session.blocks.map((block) => (
                        <button
                          key={block.id}
                          type="button"
                          onClick={() =>
                            openModal({
                              type: 'coachBlock',
                              groupId: activeGroup.id,
                              date: selectedDate,
                              sessionId: session.id,
                              blockId: block.id,
                            })
                          }
                          className="kh-inner pressable flex w-full items-center justify-between gap-2.5 p-2.5 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-extrabold tabular-nums text-muted">
                              {block.startTime}–{block.endTime}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm font-extrabold">
                              {!block.splitBySubgroup ? (
                                <>
                                  {block.kind === 'APPARATUS' && <ApparatusIcon apparatus={block.activity as Apparatus} size={15} />}
                                  <span>{blockActivityLabel(block, code, prepCatMap, lang)}</span>
                                </>
                              ) : (
                                activeGroup.subgroups.map((sg) => {
                                  const sub = block.bySubgroup?.[sg.id];
                                  if (!sub) return null;
                                  const label = sub.kind === 'APPARATUS'
                                    ? code(sub.activity as Apparatus)
                                    : (prepCatMap.get(sub.activity) ? prepCategoryName(prepCatMap.get(sub.activity)!, lang) : sub.activity);
                                  return (
                                    <span key={sg.id} className="kh-tag" data-tone={sub.kind === 'APPARATUS' ? sub.activity : 'COND'}>
                                      {sg.short}: {label}
                                    </span>
                                  );
                                })
                              )}
                            </div>
                          </div>
                          {block.placeId && placeMap.get(block.placeId) && (
                            <span className="kh-tag flex-none" data-tone="NEUTRAL">
                              {placeMap.get(block.placeId)!.name}
                            </span>
                          )}
                        </button>
                      )),
                    )}
                  </div>
                ) : (
                  <EmptyHint>{t.coach.training.noBlocksToday}</EmptyHint>
                )}
              </Tile>

              {/* Attendance & Limitations Tile */}
              <Tile
                id="coach-tile-attendance"
                tone="FX"
                icon={<ClipboardCheck size={20} />}
                code={t.coach.training.attendanceTitle}
                label={t.coach.training.attendanceTitle}
                summary={`${attendanceCounts.present}/${attendanceCounts.total} ${t.coach.training.presentShort}${attendanceCounts.late ? ` · ${attendanceCounts.late} ${t.coach.training.lateShort}` : ''}${attendanceCounts.absent ? ` · ${attendanceCounts.absent} ${t.coach.training.absentShort}` : ''}`}
                expanded={isExpanded('coach-tr:attendance')}
                onToggle={() => toggleExpanded('coach-tr:attendance')}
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
                              <button
                                type="button"
                                onClick={() => mutate((s) => cycleCoachAttendance(s, selectedDate, activeGroup.id, athlete.id))}
                                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <span data-tone={statusTone} className="kh-tag flex-none tabular-nums">
                                  {t.coach.attendance[status]}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-sm font-extrabold text-ink">
                                  {athlete.name}
                                </span>
                              </button>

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
                                  className="kh-btn pressable !min-h-7 !px-2 !text-[11px]"
                                  onClick={() => openModal({ type: 'coachInjury', athleteId: athlete.id })}
                                >
                                  <Plus size={12} /> {t.coach.training.addLimitation}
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
              </Tile>

              {/* Coach Notes Tile */}
              <Tile
                id="coach-tile-notes"
                tone="DAILY"
                icon={<MessageSquarePlus size={20} />}
                code={t.coach.training.notesTitle}
                label={t.coach.training.notesTitle}
                summary={`${dayNotes.length}`}
                expanded={isExpanded('coach-tr:notes')}
                onToggle={() => toggleExpanded('coach-tr:notes')}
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
                              className="kh-mini-btn pressable !size-7 !text-fail-accent"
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
              </Tile>
            </>
          )}
        </div>

        {anyWidgetOpen && <CoachWidgetsPane groupAthletes={groupAthletes} />}
      </div>

      {/* Widgets Picker Popover above ActionDock */}
      {pickerOpen && createPortal(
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
    </div>
  );
}
