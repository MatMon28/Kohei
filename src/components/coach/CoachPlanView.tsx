import { BookmarkCheck, ChevronLeft, ChevronRight, Copy, GripVertical, Moon, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { restoreCoachBlockDelete, snapshotCoachBlockDelete } from '../../context/coachUndoActions';
import { apparatusForCoachDiscipline } from '../../data/apparatus';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPlannedBlock, CoachPlannedSession } from '../../types';
import { cn } from '../../utils/cn';
import { deleteCoachBlockFromDay, getBlockSubgroupLanes, reorderCoachSessionBlocks, resolveEffectiveGroupDay, saveCoachDayOverride, saveCoachRecurringDay, clearCoachDayOverride, upsertCoachBlockInDay } from '../../utils/coachSchedule';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { formatDay, formatMinutes, shiftDay, todayKey } from '../../utils/dates';
import { weekDaysOf, weekStartOf, weekdayKeyOf } from '../../utils/planning';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Segmented } from '../common/Controls';
import { ReturnToTodayButton, useFitsSideButton } from '../common/ReturnToTodayButton';
import { EmptyHint, StoredTile } from '../common/Tile';
import { CoachInfoButton, CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';

export function CoachPlanView() {
  const { state, mutate, confirm, openModal, t, lang, code } = useApp();
  const { open: tourOpen, startTour, closeTour } = useCoachPageTour('plan');
  const monday = state.settings.weekStartsOnMonday;
  const weekNavRef = useRef<HTMLDivElement>(null);
  const fitsSide = useFitsSideButton(weekNavRef);
  const currentWeekStart = weekStartOf(todayKey(), monday);
  const [weekStart, setWeekStart] = useState(currentWeekStart);
  const [weekDir, setWeekDir] = useState<'next' | 'prev' | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const weekGesture = useRef<{ pointerId: number | null; startX: number; startY: number; startTime: number; locked: 'h' | 'v' | null }>({
    pointerId: null, startX: 0, startY: 0, startTime: 0, locked: null,
  });
  const [viewMode, setViewMode] = useState<'DAY' | 'WEEKLY'>('DAY');
  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => state.coachGroups[0]?.id ?? '');

  const activeGroup: CoachGroup | undefined = useMemo(
    () => state.coachGroups.find((g) => g.id === selectedGroupId) ?? state.coachGroups[0],
    [state.coachGroups, selectedGroupId],
  );

  const weekDates = useMemo(() => weekDaysOf(weekStart), [weekStart]);
  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const prepCategories = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);
  const personMap = useMemo(() => new Map(state.coachPeople.map((p) => [p.id, p])), [state.coachPeople]);

  const orderedPrepPlans = useMemo(() => {
    const active = state.prepPlans.filter((p) => !p.isArchived);
    return [...active].sort((a, b) => {
      const aMatch = activeGroup && a.groupIds?.includes(activeGroup.id) ? 0 : 1;
      const bMatch = activeGroup && b.groupIds?.includes(activeGroup.id) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.name.localeCompare(b.name);
    });
  }, [state.prepPlans, activeGroup]);

  const weeklySummary = useMemo(() => {
    if (!activeGroup) return { totalMinutes: 0, byApparatus: [] as Array<{ ap: Apparatus; mins: number }>, byPrep: [] as Array<{ id: string; mins: number }> };
    let totalMinutes = 0;
    const apMap = new Map<Apparatus, number>();
    const pMap = new Map<string, number>();

    for (const date of weekDates) {
      const resolved = resolveEffectiveGroupDay(state, activeGroup, date);
      if (resolved.isRest) continue;
      for (const s of resolved.sessions) {
        if (s.isRest) continue;
        for (const b of s.blocks) {
          totalMinutes += b.minutes;
          if (!b.splitBySubgroup) {
            if (b.kind === 'APPARATUS') apMap.set(b.activity as Apparatus, (apMap.get(b.activity as Apparatus) ?? 0) + b.minutes);
            else pMap.set(b.activity, (pMap.get(b.activity) ?? 0) + b.minutes);
          } else {
            const subs = Object.values(b.bySubgroup ?? {});
            const slice = subs.length > 0 ? b.minutes / subs.length : b.minutes;
            for (const sub of subs) {
              if (sub.kind === 'APPARATUS') apMap.set(sub.activity as Apparatus, (apMap.get(sub.activity as Apparatus) ?? 0) + slice);
              else pMap.set(sub.activity, (pMap.get(sub.activity) ?? 0) + slice);
            }
          }
        }
      }
    }
    return {
      totalMinutes,
      byApparatus: [...apMap.entries()].map(([ap, mins]) => ({ ap, mins })).sort((a, b) => b.mins - a.mins),
      byPrep: [...pMap.entries()].map(([id, mins]) => ({ id, mins })).sort((a, b) => b.mins - a.mins),
    };
  }, [activeGroup, weekDates, state]);

  if (!activeGroup) {
    return (
      <section className="kh-card p-4">
        <EmptyHint>{t.coach.training.noGroupsYet}</EmptyHint>
      </section>
    );
  }

  const apparatusList = apparatusForCoachDiscipline(activeGroup.discipline);

  const changeWeek = (next: string, dir: 'next' | 'prev' | null = null) => { setWeekDir(dir); setWeekStart(next); };
  const stepWeek = (delta: 1 | -1) => { setWeekDir(delta > 0 ? 'next' : 'prev'); setWeekStart((ws) => shiftDay(ws, delta * 7)); };
  const onWeekPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    weekGesture.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, startTime: performance.now(), locked: null };
  };
  const onWeekPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = weekGesture.current;
    if (g.pointerId !== e.pointerId || g.locked === 'v') return;
    const dx = e.clientX - g.startX, dy = e.clientY - g.startY;
    if (g.locked === null) {
      if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) { g.locked = 'v'; return; }
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.1) {
        g.locked = 'h'; setDragging(true);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      } else return;
    }
    setDragX(Math.max(-44, Math.min(44, dx * 0.55)));
  };
  const finishWeekGesture = (e: PointerEvent<HTMLDivElement>, commit: boolean) => {
    const g = weekGesture.current;
    if (g.pointerId !== e.pointerId) return;
    if (g.locked === 'h') {
      const dx = e.clientX - g.startX;
      if (commit && (Math.abs(dx) > 40 || (Math.abs(dx) / Math.max(1, performance.now() - g.startTime) > 0.35 && Math.abs(dx) > 16))) stepWeek(dx < 0 ? 1 : -1);
    }
    weekGesture.current.pointerId = null; weekGesture.current.locked = null;
    setDragging(false); setDragX(0);
  };

  const toggleRest = (date: string, currentlyRest: boolean, sessions: CoachPlannedSession[], isOverride: boolean) => {
    if (isOverride) {
      mutate((s) => saveCoachDayOverride(s, activeGroup.id, date, !currentlyRest, sessions));
    } else {
      mutate((s) => saveCoachRecurringDay(s, activeGroup.id, weekdayKeyOf(date), !currentlyRest, sessions));
    }
  };

  const toggleBlockSplitInline = (date: string, sessionId: string, block: CoachPlannedBlock, nextSplit: boolean, isOverride: boolean) => {
    const scope = isOverride ? 'DAY' : 'RECURRING';
    const nextBySub = { ...(block.bySubgroup ?? {}) };
    if (nextSplit) {
      if (activeGroup.subgroups.length > 0) {
        activeGroup.subgroups.forEach((sg, idx) => {
          if (!nextBySub[sg.id]) {
            nextBySub[sg.id] = {
              kind: block.kind,
              activity: block.kind === 'APPARATUS' ? (apparatusList[idx % apparatusList.length] ?? 'FX') : block.activity,
              prepPlanId: block.prepPlanId,
            };
          }
        });
      } else if (Object.keys(nextBySub).length === 0) {
        nextBySub['1'] = {
          kind: block.kind,
          activity: block.kind === 'APPARATUS' ? (apparatusList[0] ?? 'FX') : block.activity,
          prepPlanId: block.prepPlanId,
        };
        nextBySub['2'] = {
          kind: block.kind,
          activity: block.kind === 'APPARATUS' ? (apparatusList[1 % apparatusList.length] ?? 'FX') : block.activity,
          prepPlanId: block.prepPlanId,
        };
      }
    }
    const updated: CoachPlannedBlock = {
      ...block,
      splitBySubgroup: nextSplit,
      bySubgroup: nextSplit ? nextBySub : block.bySubgroup,
    };
    mutate((s) => upsertCoachBlockInDay(s, activeGroup, date, sessionId, updated, scope));
  };

  const addAdHocLaneInline = (date: string, sessionId: string, block: CoachPlannedBlock, isOverride: boolean) => {
    const scope = isOverride ? 'DAY' : 'RECURRING';
    const existing = block.bySubgroup ?? {};
    const keys = Object.keys(existing).map((k) => Number.parseInt(k, 10)).filter(Number.isFinite);
    const nextIdx = (keys.length > 0 ? Math.max(...keys) : 0) + 1;
    const nextAp = apparatusList[(nextIdx - 1) % apparatusList.length] ?? 'FX';
    const updated: CoachPlannedBlock = {
      ...block,
      splitBySubgroup: true,
      bySubgroup: {
        ...existing,
        [String(nextIdx)]: { kind: 'APPARATUS', activity: nextAp },
      },
    };
    mutate((s) => upsertCoachBlockInDay(s, activeGroup, date, sessionId, updated, scope));
  };

  const updateSubgroupInline = (
    date: string,
    sessionId: string,
    block: CoachPlannedBlock,
    subgroupId: string,
    patch: Partial<NonNullable<CoachPlannedBlock['bySubgroup']>[string]>,
    isOverride: boolean,
  ) => {
    const scope = isOverride ? 'DAY' : 'RECURRING';
    const cur = block.bySubgroup?.[subgroupId] ?? { kind: 'APPARATUS', activity: apparatusList[0] };
    const updated: CoachPlannedBlock = {
      ...block,
      bySubgroup: {
        ...(block.bySubgroup ?? {}),
        [subgroupId]: { ...cur, ...patch },
      },
    };
    mutate((s) => upsertCoachBlockInDay(s, activeGroup, date, sessionId, updated, scope));
  };

  return (
    <div className="space-y-3">
      {/* Group Selector Pills + Info */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" data-no-swipe data-tour-id="coach-plan-groups">
        {state.coachGroups.map((g) => (
          <button
            key={g.id}
            type="button"
            data-tone={g.tone}
            aria-pressed={activeGroup.id === g.id}
            onClick={() => setSelectedGroupId(g.id)}
            className="kh-chip pressable"
          >
            {g.name}
          </button>
        ))}
        </div>
        <CoachInfoButton onClick={startTour} label={t.coach.tour.infoBtn} />
      </div>

      {/* Week Navigator */}
      <div ref={weekNavRef} className="space-y-1.5" data-no-swipe data-tour-id="coach-plan-week">
        <div className="flex items-center justify-center gap-2">
          <button type="button" className="kh-icon-btn pressable" onClick={() => stepWeek(-1)} aria-label={t.plan.prevWeek}>
            <ChevronLeft size={20} />
          </button>
          <div
            onPointerDown={onWeekPointerDown}
            onPointerMove={onWeekPointerMove}
            onPointerUp={(e) => finishWeekGesture(e, true)}
            onPointerCancel={(e) => finishWeekGesture(e, false)}
            style={{
              touchAction: 'pan-y',
              transform: dragX ? `translate3d(${dragX}px, 0, 0)` : undefined,
              transition: dragging ? 'none' : 'transform 180ms var(--ease-soft)',
            }}
            className="flex h-11 min-w-[12.5rem] items-center justify-center overflow-hidden rounded-full border border-line bg-card px-4 text-sm font-extrabold capitalize"
          >
            <span key={weekStart} className={cn(weekDir === 'next' && 'anim-day-next', weekDir === 'prev' && 'anim-day-prev')}>
              {formatDay(weekStart, lang, 'short')} – {formatDay(shiftDay(weekStart, 6), lang, 'short')}
            </span>
          </div>
          <button type="button" className="kh-icon-btn pressable" onClick={() => stepWeek(1)} aria-label={t.plan.nextWeek}>
            <ChevronRight size={20} />
          </button>
          {weekStart !== currentWeekStart && fitsSide && (
            <ReturnToTodayButton label={t.plan.todaysWeek} onClick={() => changeWeek(currentWeekStart, weekStart < currentWeekStart ? 'next' : 'prev')} />
          )}
        </div>
        {weekStart !== currentWeekStart && !fitsSide && (
          <div className="flex justify-center">
            <ReturnToTodayButton label={t.plan.todaysWeek} onClick={() => changeWeek(currentWeekStart, weekStart < currentWeekStart ? 'next' : 'prev')} />
          </div>
        )}
      </div>

      {/* View Switcher & Plan Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2" data-no-swipe data-tour-id="coach-plan-actions">
        <Segmented
          value={viewMode}
          onChange={setViewMode}
          label={t.plan.dayByDay}
          variant="pill"
          className="!w-auto"
          options={[
            { value: 'DAY', label: t.plan.dayByDay },
            { value: 'WEEKLY', label: t.plan.weekly },
          ]}
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            className="kh-btn pressable"
            data-size="sm"
            onClick={() => openModal({ type: 'coachPlanTemplates', groupId: activeGroup.id, weekStart })}
          >
            <BookmarkCheck size={14} /> {t.plan.reusablePlans}
          </button>
          <button
            type="button"
            className="kh-btn pressable"
            data-size="sm"
            onClick={() => openModal({ type: 'coachCopyWeek', groupId: activeGroup.id, toWeekStart: weekStart })}
          >
            <Copy size={14} /> {t.plan.copyPastWeek}
          </button>
        </div>
      </div>

      {viewMode === 'DAY' ? (
        <div className="space-y-2.5">
          {weekDates.map((date) => {
            const resolved = resolveEffectiveGroupDay(state, activeGroup, date);
            const isOverride = resolved.source === 'OVERRIDE';
            const wd = weekdayKeyOf(date);
            const blocksCount = resolved.sessions.reduce((sum, s) => sum + s.blocks.length, 0);
            const totalMins = resolved.sessions.reduce(
              (sum, s) => sum + s.blocks.reduce((bs, b) => bs + b.minutes, 0),
              0,
            );

            return (
              <StoredTile
                key={date}
                tileKey={`coach-plan:${activeGroup.id}:${date}`}
                tone={resolved.isRest ? 'NEUTRAL' : activeGroup.tone}
                icon={resolved.isRest ? <Moon size={19} /> : <span className="text-xs font-extrabold uppercase">{t.plan.weekdays[wd].slice(0, 3)}</span>}
                code={formatDay(date, lang, 'long')}
                label={formatDay(date, lang, 'long')}
                summary={
                  resolved.isRest
                    ? t.plan.rest
                    : `${blocksCount} ${t.coach.training.blocksCount}${totalMins > 0 ? ` · ${formatMinutes(totalMins)}` : ''} · ${isOverride ? t.coach.plan.customDayTag : t.coach.plan.recurringTag}`
                }
                onAdd={() =>
                  openModal({
                    type: 'coachBlock',
                    groupId: activeGroup.id,
                    date,
                    defaultScope: isOverride ? 'DAY' : 'RECURRING',
                  })
                }
                addLabel={t.coach.schedule.addSlot}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      onClick={() => toggleRest(date, resolved.isRest, resolved.sessions, isOverride)}
                    >
                      <Moon size={14} /> {resolved.isRest ? t.coach.plan.setTrainingDay : t.plan.rest}
                    </button>

                    {isOverride && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          className="kh-btn pressable"
                          data-size="sm"
                          onClick={() => mutate((s) => clearCoachDayOverride(s, activeGroup.id, date))}
                        >
                          <RotateCcw size={13} /> {t.coach.plan.resetToRecurring}
                        </button>
                        <button
                          type="button"
                          className="kh-btn pressable"
                          data-size="sm"
                          onClick={() =>
                            mutate((s) => saveCoachRecurringDay(s, activeGroup.id, wd, resolved.isRest, resolved.sessions, date))
                          }
                        >
                          {t.coach.plan.applyToRecurring}
                        </button>
                      </div>
                    )}
                  </div>

                  {!resolved.isRest && resolved.sessions.map((session) => (
                    <PlanSessionBlocksList
                      key={session.id}
                      session={session}
                      date={date}
                      isOverride={isOverride}
                      activeGroup={activeGroup}
                      apparatusList={apparatusList}
                      prepCatMap={prepCatMap}
                      prepCategories={prepCategories}
                      orderedPrepPlans={orderedPrepPlans}
                      personMap={personMap}
                      coachPeople={state.coachPeople}
                      code={code}
                      lang={lang}
                      t={t}
                      onOpenBlock={(blockId) =>
                        openModal({
                          type: 'coachBlock',
                          groupId: activeGroup.id,
                          date,
                          sessionId: session.id,
                          blockId,
                          defaultScope: isOverride ? 'DAY' : 'RECURRING',
                        })
                      }
                      onToggleSplit={(block, split) => toggleBlockSplitInline(date, session.id, block, split, isOverride)}
                      onAddAdHocLane={(block) => addAdHocLaneInline(date, session.id, block, isOverride)}
                      onUpdateSubgroup={(block, sgId, patch) =>
                        updateSubgroupInline(date, session.id, block, sgId, patch, isOverride)
                      }
                      onDeleteBlock={async (block) => {
                        const actLabel = block.kind === 'APPARATUS'
                          ? code(block.activity as Apparatus)
                          : (prepCatMap.get(block.activity) ? prepCategoryName(prepCatMap.get(block.activity)!, lang) : block.title || block.activity);
                        if (!(await confirm({ title: t.confirm.deleteTitle, message: `${actLabel} (${block.startTime}–${block.endTime})`, danger: true }))) {
                          return;
                        }
                        const scope = isOverride ? 'DAY' : 'RECURRING';
                        const snap = snapshotCoachBlockDelete(state, activeGroup.id, date, scope);
                        mutate((s) => deleteCoachBlockFromDay(s, activeGroup, date, session.id, block.id, scope));
                        offerRemovalUndo(() => mutate((s) => restoreCoachBlockDelete(s, snap)), { label: t.common.deleted });
                      }}
                      onReorder={(from, to) => {
                        const nextBlocks = reorderCoachSessionBlocks(session.blocks, from, to);
                        const nextSessions = resolved.sessions.map((s) =>
                          s.id === session.id ? { ...s, blocks: nextBlocks } : s,
                        );
                        mutate((s) =>
                          isOverride
                            ? saveCoachDayOverride(s, activeGroup.id, date, false, nextSessions)
                            : saveCoachRecurringDay(s, activeGroup.id, wd, false, nextSessions, date),
                        );
                      }}
                    />
                  ))}

                  <button
                    type="button"
                    className="kh-btn pressable w-full"
                    data-size="sm"
                    onClick={() =>
                      openModal({
                        type: 'coachBlock',
                        groupId: activeGroup.id,
                        date,
                        defaultScope: isOverride ? 'DAY' : 'RECURRING',
                      })
                    }
                  >
                    <Plus size={14} /> {t.coach.schedule.addSlot}
                  </button>
                </div>
              </StoredTile>
            );
          })}
        </div>
      ) : (
        <section className="kh-card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold">{t.coach.plan.weeklyTotal}</span>
            <span className="kh-tag tabular-nums" data-tone={activeGroup.tone}>
              {formatMinutes(weeklySummary.totalMinutes)}
            </span>
          </div>
          {weeklySummary.byApparatus.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.schedule.apparatus}</div>
              <div className="flex flex-wrap gap-1.5">
                {weeklySummary.byApparatus.map(({ ap, mins }) => (
                  <span key={ap} data-tone={ap} className="kh-tag tabular-nums">
                    <ApparatusIcon apparatus={ap} size={13} /> {code(ap)} · {formatMinutes(mins)}
                  </span>
                ))}
              </div>
            </div>
          )}
          {weeklySummary.byPrep.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.nav.prep}</div>
              <div className="flex flex-wrap gap-1.5">
                {weeklySummary.byPrep.map(({ id, mins }) => {
                  const cat = prepCatMap.get(id);
                  return (
                    <span key={id} data-tone={cat?.tone ?? 'COND'} className="kh-tag tabular-nums">
                      {cat ? prepCategoryName(cat, lang) : id} · {formatMinutes(mins)}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
      <CoachSpotlightTour
        tab="plan"
        open={tourOpen}
        onClose={closeTour}
        steps={[
          { targetId: 'coach-plan-groups', title: t.coach.tour.plan.groupsTitle, body: t.coach.tour.plan.groupsBody },
          { targetId: 'coach-plan-week', title: t.coach.tour.plan.weekTitle, body: t.coach.tour.plan.weekBody },
          { targetId: 'coach-plan-actions', title: t.coach.tour.plan.actionsTitle, body: t.coach.tour.plan.actionsBody },
        ]}
      />
      <ActionDock
        tab="plan"
        label={t.coach.nav.plan}
        actions={[
          {
            id: 'add-plan-slot',
            icon: <Plus size={20} strokeWidth={2.5} />,
            label: t.coach.schedule.addSlot,
            tone: 'HB',
            onClick: () => openModal({ type: 'coachBlock', groupId: activeGroup.id, date: weekDates[0], dockId: 'add-plan-slot' }),
          },
        ]}
      />
    </div>
  );
}

function PlanSessionBlocksList({
  session,
  activeGroup,
  apparatusList,
  prepCatMap,
  prepCategories,
  orderedPrepPlans,
  personMap,
  coachPeople,
  code,
  lang,
  t,
  onOpenBlock,
  onToggleSplit,
  onAddAdHocLane,
  onUpdateSubgroup,
  onDeleteBlock,
  onReorder,
}: {
  session: CoachPlannedSession;
  date: string;
  isOverride: boolean;
  activeGroup: CoachGroup;
  apparatusList: Apparatus[];
  prepCatMap: Map<string, import('../../types').PrepCategory>;
  prepCategories: import('../../types').PrepCategory[];
  orderedPrepPlans: import('../../types').PrepPlan[];
  personMap: Map<string, import('../../types').CoachPerson>;
  coachPeople: import('../../types').CoachPerson[];
  code: (ap: Apparatus) => string;
  lang: 'en' | 'it';
  t: ReturnType<typeof useApp>['t'];
  onOpenBlock: (blockId: string) => void;
  onToggleSplit: (block: CoachPlannedBlock, split: boolean) => void;
  onAddAdHocLane: (block: CoachPlannedBlock) => void;
  onUpdateSubgroup: (block: CoachPlannedBlock, sgId: string, patch: Partial<import('../../types').CoachSubgroupBlockDetail>) => void;
  onDeleteBlock: (block: CoachPlannedBlock) => void;
  onReorder: (from: number, to: number) => void;
}) {
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(session.blocks.length, onReorder);

  return (
    <div className="space-y-2">
      {session.blocks.map((block, index) => {
        const coach = block.coachIdOverride ? personMap.get(block.coachIdOverride) : undefined;
        const lanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, activeGroup) : [];
        const blockTone = block.splitBySubgroup
          ? activeGroup.tone
          : block.kind === 'APPARATUS'
            ? block.activity
            : (prepCatMap.get(block.activity)?.tone ?? 'COND');
        const dragging = dragIndex === index;

        return (
          <div
            key={block.id}
            ref={registerRow(index)}
            {...getRowDragProps(index)}
            className={cn(
              'kh-inner space-y-2.5 p-3 transition-shadow',
              dragging && 'shadow-lg ring-2 ring-tone-border',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {session.blocks.length > 1 && (
                  <button
                    type="button"
                    className="kh-mini-btn pressable !size-7 cursor-grab active:cursor-grabbing text-muted"
                    aria-label={t.common.dragToReorder}
                    title={t.common.dragToReorder}
                    {...getHandleProps(index)}
                  >
                    <GripVertical size={14} />
                  </button>
                )}
                <button type="button" className="text-left" onClick={() => onOpenBlock(block.id)}>
                  <span className="text-xs font-extrabold tabular-nums text-muted">
                    {block.startTime}–{block.endTime} ({block.minutes}′)
                  </span>
                  {coach && <span className="ml-2 kh-tag" data-tone={coach.tone}>{coach.name}</span>}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <Segmented
                  value={block.splitBySubgroup ? 'SPLIT' : 'SHARED'}
                  onChange={(v) => onToggleSplit(block, v === 'SPLIT')}
                  label={t.coach.plan.subgroupMode}
                  className="!w-auto"
                  options={[
                    { value: 'SHARED', label: t.coach.plan.shared },
                    { value: 'SPLIT', label: t.coach.plan.splitBySubgroup },
                  ]}
                />
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-8"
                  aria-label={t.common.edit}
                  title={t.common.edit}
                  onClick={() => onOpenBlock(block.id)}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-8"
                  aria-label={t.common.delete}
                  onClick={() => onDeleteBlock(block)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            {!block.splitBySubgroup || lanes.length === 0 ? (
              <button
                type="button"
                data-tone={blockTone}
                className="kh-tile pressable flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
                onClick={() => onOpenBlock(block.id)}
              >
                <span className="flex items-center gap-2 text-sm font-extrabold" data-tone-ink>
                  {block.kind === 'APPARATUS' && <ApparatusIcon apparatus={block.activity as Apparatus} size={16} />}
                  <span>
                    {block.kind === 'APPARATUS'
                      ? code(block.activity as Apparatus)
                      : prepCatMap.get(block.activity)
                        ? prepCategoryName(prepCatMap.get(block.activity)!, lang)
                        : block.title || block.activity}
                  </span>
                </span>
                {block.notes && <span className="truncate text-xs opacity-75" data-tone-ink>{block.notes}</span>}
              </button>
            ) : (
              <>
                <div className={cn('grid gap-2', lanes.length > 1 && 'sm:grid-cols-2')}>
                {lanes.map((lane) => {
                  const sub = lane.detail ?? { kind: 'APPARATUS' as const, activity: apparatusList[0] };
                  const laneTone = sub.kind === 'APPARATUS' ? sub.activity : (prepCatMap.get(sub.activity)?.tone ?? 'COND');
                  return (
                    <div key={lane.id} data-tone={laneTone} className="kh-tile space-y-2 p-2.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-extrabold" data-tone-ink>{lane.label}</span>
                        <Segmented
                          value={sub.kind}
                          onTile
                          onChange={(k) =>
                            onUpdateSubgroup(block, lane.id, {
                              kind: k,
                              activity: k === 'APPARATUS' ? apparatusList[0] : (prepCategories[0]?.id ?? 'conditioning'),
                            })
                          }
                          label={lane.label}
                          className="!w-auto"
                          options={[
                            { value: 'APPARATUS', label: t.coach.schedule.apparatusShort },
                            { value: 'PREP', label: t.coach.nav.prep },
                          ]}
                        />
                      </div>

                      {sub.kind === 'APPARATUS' ? (
                        <div className="flex flex-wrap gap-1">
                          {apparatusList.map((ap) => (
                            <button
                              key={ap}
                              type="button"
                              data-tone={ap}
                              aria-pressed={sub.activity === ap}
                              onClick={() => onUpdateSubgroup(block, lane.id, { activity: ap })}
                              className="kh-chip pressable !min-h-7 !px-2 !text-xs"
                            >
                              {code(ap)}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <select
                          className="kh-input !min-h-8 !text-xs"
                          value={sub.prepPlanId ?? ''}
                          onChange={(e) => {
                            const id = e.target.value;
                            const plan = orderedPrepPlans.find((p) => p.id === id);
                            onUpdateSubgroup(block, lane.id, {
                              prepPlanId: id || undefined,
                              activity: plan ? plan.categoryId : sub.activity,
                              title: plan?.name,
                            });
                          }}
                        >
                          <option value="">{t.coach.plan.selectPrepPlan}</option>
                          {orderedPrepPlans.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.groupIds?.includes(activeGroup.id) ? '★ ' : ''}{p.name}
                            </option>
                          ))}
                        </select>
                      )}

                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          className="kh-input !min-h-8 flex-1 !text-xs"
                          value={sub.notes ?? ''}
                          onChange={(e) => onUpdateSubgroup(block, lane.id, { notes: e.target.value })}
                          placeholder={t.coach.plan.notesPlaceholder}
                        />
                      </div>
                      {coachPeople.length > 0 && (
                        <select
                          className="kh-input !min-h-8 !text-xs"
                          value={sub.coachIdOverride ?? ''}
                          onChange={(e) => onUpdateSubgroup(block, lane.id, { coachIdOverride: e.target.value || undefined })}
                        >
                          <option value="">{t.coach.plan.defaultCoach}</option>
                          {coachPeople.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
              {activeGroup.subgroups.length === 0 && (
                <button
                  type="button"
                  className="kh-btn pressable w-full"
                  data-size="sm"
                  onClick={() => onAddAdHocLane(block)}
                >
                  <Plus size={14} /> {t.coach.schedule.addParallelLane}
                </button>
              )}
            </>
            )}
          </div>
        );
      })}
    </div>
  );
}
