import { Trash2 } from 'lucide-react';
import { useMemo, useState, type JSX } from 'react';
import { useApp } from '../../../context/AppContext';
import { normalizeCoachSettings } from '../../../context/appStorage';
import { restoreCoachBlockDelete, snapshotCoachBlockDelete } from '../../../context/coachUndoActions';
import { apparatusForCoachDiscipline } from '../../../data/apparatus';
import { prepCategoryName, sortPrepCategories } from '../../../data/prepCategories';
import type {
  Apparatus,
  CoachGroup,
  CoachPlanItem,
  CoachPlannedBlock,
  CoachSubgroupBlockDetail,
} from '../../../types';
import { getGroupDaySessionSlots, isGroupArchived } from '../../../utils/coachGroups';
import {
  addMinutesToTime,
  computeBlockMinutes,
  deleteCoachAthleteBlockFromDay,
  deleteCoachBlockFromDay,
  resolveEffectiveAthleteDay,
  resolveEffectiveGroupDay,
  upsertCoachAthleteBlockInDay,
  upsertCoachBlockInDay,
  upsertCoachBlocksBatchInDay,
} from '../../../utils/coachSchedule';
import { uid } from '../../../utils/ids';
import { getCoachGroupPlanSuggestions } from '../../../utils/coachPlanSuggestions';
import { joinNoteLines, parseNoteLines } from '../../../utils/coachScheduleSplit';
import { normalizeCoachBlockItems, resolveCoachBlockItems } from '../../../utils/planItems';
import { weekdayKeyOf } from '../../../utils/planning';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { Field, Segmented } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { PlanItemsEditor } from '../../common/PlanItemsEditor';
import { DurationKeypadModal } from '../../common/TimeKeypadModal';
import { CoachNoteLinesEditor } from '../CoachNoteLinesEditor';
import {
  ActivitySectionPicker,
  buildInitialBySubgroup,
  CoachBlockAdvancedSection,
  CoachBlockTimingCard,
  computeChainedStartTime,
  ParallelLanesEditor,
  QueuedBlocksPreview,
  type ActivityKind,
  type BatchTileChoice,
} from './CoachBlockModalParts';

export function CoachBlockModal({
  groupId: initialGroupId,
  athleteId,
  date,
  sessionId,
  blockId,
  defaultStartTime,
  defaultScope,
  dockId,
  onClose,
}: {
  groupId?: string;
  athleteId?: string;
  date: string;
  sessionId?: string;
  blockId?: string;
  defaultStartTime?: string;
  defaultScope?: 'DAY' | 'RECURRING';
  dockId?: string;
  onClose: () => void;
}): JSX.Element {
  const { state, mutate, confirm, t, lang, code } = useApp();
  const defaultMinutes = normalizeCoachSettings(state.settings.coach).defaultBlockMinutes;

  const selectableGroups = useMemo(
    () => state.coachGroups.filter((g) => !isGroupArchived(g) || g.id === initialGroupId),
    [state.coachGroups, initialGroupId],
  );
  const [groupId, setGroupId] = useState<string>(initialGroupId ?? selectableGroups[0]?.id ?? '');
  const group: CoachGroup | undefined = useMemo(
    () => state.coachGroups.find((g) => g.id === groupId) ?? selectableGroups[0],
    [state.coachGroups, selectableGroups, groupId],
  );
  const athlete = useMemo(
    () => (athleteId ? state.coachAthletes.find((a) => a.id === athleteId) : undefined),
    [state.coachAthletes, athleteId],
  );

  const resolvedDay = useMemo(() => {
    if (!group) return null;
    if (athlete) {
      const athDay = resolveEffectiveAthleteDay(state, group, athlete.id, date);
      return {
        source: athDay.source === 'ATHLETE_OVERRIDE' ? ('OVERRIDE' as const) : ('RECURRING' as const),
        isRest: athDay.isRest,
        sessions: athDay.sessions,
      };
    }
    return resolveEffectiveGroupDay(state, group, date);
  }, [state, group, athlete, date]);

  const existingBlock = useMemo(() => {
    if (!blockId || !resolvedDay) return undefined;
    for (const s of resolvedDay.sessions) {
      if (sessionId && s.id !== sessionId) continue;
      const found = s.blocks.find((b) => b.id === blockId);
      if (found) return found;
    }
    return undefined;
  }, [blockId, resolvedDay, sessionId]);

  const resolvedSessionId = useMemo(() => {
    if (sessionId) return sessionId;
    if (!blockId || !resolvedDay) return undefined;
    return resolvedDay.sessions.find((s) => s.blocks.some((b) => b.id === blockId))?.id;
  }, [blockId, resolvedDay, sessionId]);

  const isEditMode = Boolean(existingBlock);
  const defaultGroupStartTime = group
    ? (getGroupDaySessionSlots(group, weekdayKeyOf(date))[0]?.startTime ?? group.startTime)
    : undefined;
  const chainedStartTime = computeChainedStartTime(
    resolvedDay,
    sessionId,
    defaultStartTime,
    defaultGroupStartTime,
    existingBlock?.startTime,
  );

  const [scope, setScope] = useState<'DAY' | 'RECURRING'>(
    defaultScope ?? (resolvedDay?.source === 'OVERRIDE' ? 'DAY' : 'RECURRING'),
  );
  const [placeId, setPlaceId] = useState<string>(existingBlock?.placeId ?? group?.defaultPlaceId ?? '');
  const [startTime, setStartTime] = useState<string>(chainedStartTime);
  const [durationMinutes, setDurationMinutes] = useState<number>(
    existingBlock?.minutes ?? (existingBlock ? computeBlockMinutes(existingBlock.startTime, existingBlock.endTime) : defaultMinutes),
  );
  const [endTime, setEndTime] = useState<string>(
    existingBlock?.endTime ?? addMinutesToTime(chainedStartTime, defaultMinutes),
  );
  const [durationKeypadOpen, setDurationKeypadOpen] = useState(false);

  const [splitBySubgroup, setSplitBySubgroup] = useState<boolean>(
    athlete ? false : Boolean(existingBlock?.splitBySubgroup),
  );
  const [addSection, setAddSection] = useState<ActivityKind>('APPARATUS');
  const [kind, setKind] = useState<ActivityKind>(existingBlock?.kind ?? 'APPARATUS');
  const [activity, setActivity] = useState<string>(() => {
    if (existingBlock?.activity) return existingBlock.activity;
    return group ? apparatusForCoachDiscipline(group.discipline)[0] : 'FX';
  });
  const [prepPlanId, setPrepPlanId] = useState<string>(existingBlock?.prepPlanId ?? '');
  const [title, setTitle] = useState<string>(existingBlock?.title ?? '');
  const [notes, setNotes] = useState<string>(existingBlock?.notes ?? '');
  const [items, setItems] = useState<CoachPlanItem[]>(() =>
    existingBlock?.kind === 'APPARATUS' ? resolveCoachBlockItems(existingBlock.items, existingBlock.notes) : [],
  );
  const [coachIdOverride, setCoachIdOverride] = useState<string>(existingBlock?.coachIdOverride ?? '');
  const [selectedTiles, setSelectedTiles] = useState<BatchTileChoice[]>([]);

  const apparatusOptions = useMemo(
    () => (group ? apparatusForCoachDiscipline(group.discipline) : (['FX', 'PH', 'SR', 'VT', 'PB', 'HB'] as Apparatus[])),
    [group],
  );
  const prepCategories = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);

  const [bySubgroup, setBySubgroup] = useState<Record<string, CoachSubgroupBlockDetail>>(
    () => buildInitialBySubgroup(group, existingBlock),
  );

  const handleGroupChange = (nextGroupId: string) => {
    setGroupId(nextGroupId);
    if (isEditMode) return;
    const nextGroup = state.coachGroups.find((g) => g.id === nextGroupId);
    if (!nextGroup) return;
    setSelectedTiles([]);
    setPlaceId(nextGroup.defaultPlaceId ?? '');
    const nextResolvedDay = resolveEffectiveGroupDay(state, nextGroup, date);
    const nextDefaultStartTime =
      getGroupDaySessionSlots(nextGroup, weekdayKeyOf(date))[0]?.startTime ?? nextGroup.startTime;
    const nextStart = computeChainedStartTime(nextResolvedDay, sessionId, defaultStartTime, nextDefaultStartTime);
    setStartTime(nextStart);
    setEndTime(addMinutesToTime(nextStart, durationMinutes));
    const nextApparatus = apparatusForCoachDiscipline(nextGroup.discipline);
    if (kind === 'APPARATUS' && !nextApparatus.includes(activity as Apparatus)) {
      setActivity(nextApparatus[0] ?? 'FX');
    }
    setBySubgroup(buildInitialBySubgroup(nextGroup));
  };

  const laneEntries = useMemo(() => {
    if (group && group.subgroups.length > 0) {
      return group.subgroups.map((sg) => ({
        id: sg.id,
        label: sg.name,
        short: sg.short,
        isPermanent: true,
        detail: bySubgroup[sg.id] ?? { kind: 'APPARATUS' as const, activity: apparatusOptions[0] ?? 'FX' },
      }));
    }
    return Object.entries(bySubgroup)
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([id, detail], idx) => ({
        id,
        label: `${idx + 1}`,
        short: String(idx + 1),
        isPermanent: false,
        detail,
      }));
  }, [group, bySubgroup, apparatusOptions]);

  const orderedPrepPlans = useMemo(() => {
    const active = state.prepPlans.filter((p) => !p.isArchived);
    return [...active].sort((a, b) => {
      const aMatch = group && a.groupIds?.includes(group.id) ? 0 : 1;
      const bMatch = group && b.groupIds?.includes(group.id) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.name.localeCompare(b.name);
    });
  }, [state.prepPlans, group]);

  const queuedPreview = useMemo(() => selectedTiles.map((tile, idx) => {
    const st = addMinutesToTime(startTime, idx * durationMinutes);
    const et = addMinutesToTime(st, durationMinutes);
    const cat = tile.kind === 'PREP' ? prepCategories.find((c) => c.id === tile.activity) : undefined;
    const label = tile.kind === 'APPARATUS' ? code(tile.activity as Apparatus) : (cat ? prepCategoryName(cat, lang) : tile.activity);
    return { tile, startTime: st, endTime: et, cat, label };
  }), [selectedTiles, startTime, durationMinutes, prepCategories, code, lang]);

  const toggleBatchTile = (tile: BatchTileChoice) => {
    setSelectedTiles((prev) => (prev.some((x) => x.key === tile.key) ? prev.filter((x) => x.key !== tile.key) : [...prev, tile]));
  };

  const addAdHocLane = () => {
    const keys = Object.keys(bySubgroup).map((k) => Number.parseInt(k, 10)).filter(Number.isFinite);
    const nextIdx = (keys.length > 0 ? Math.max(...keys) : 0) + 1;
    const nextAp = apparatusOptions[(nextIdx - 1) % apparatusOptions.length] ?? 'FX';
    setBySubgroup((prev) => ({ ...prev, [String(nextIdx)]: { kind: 'APPARATUS', activity: nextAp } }));
  };

  const removeAdHocLane = (laneId: string) => {
    setBySubgroup((prev) => {
      if (Object.keys(prev).length <= 2) return prev;
      const next = { ...prev };
      delete next[laneId];
      return next;
    });
  };

  const updateDuration = (mins: number) => {
    setDurationMinutes(mins);
    setEndTime(addMinutesToTime(startTime, mins));
  };

  const applyStartTime = (hhmm: string) => {
    setStartTime(hhmm);
    setEndTime(addMinutesToTime(hhmm, durationMinutes));
  };

  const applyEndTime = (hhmm: string) => {
    setEndTime(hhmm);
    setDurationMinutes(computeBlockMinutes(startTime, hhmm));
  };

  const { dirty } = useUnsavedGuard({
    groupId, scope, placeId, startTime, endTime, durationMinutes, splitBySubgroup,
    kind, activity, prepPlanId, title, notes, items, coachIdOverride, bySubgroup, selectedTiles,
  });

  const save = () => {
    if (!group) return;
    const selectedPlan = prepPlanId ? orderedPrepPlans.find((p) => p.id === prepPlanId) : undefined;
    const normalizedNotes = joinNoteLines(parseNoteLines(notes));
    const sharedExtras = {
      ...(placeId ? { placeId } : {}),
      ...(coachIdOverride ? { coachIdOverride } : {}),
      ...(normalizedNotes ? { notes: normalizedNotes } : {}),
    };
    if (isEditMode || splitBySubgroup) {
      const prevPlan = existingBlock?.prepPlanId ? state.prepPlans.find((p) => p.id === existingBlock.prepPlanId) : undefined;
      const trimmedTitle = title.trim();
      const resolvedTitle =
        isEditMode && !splitBySubgroup && kind === 'PREP' && selectedPlan && (!trimmedTitle || (prevPlan && trimmedTitle === prevPlan.name))
          ? selectedPlan.name
          : trimmedTitle;
      const normalizedBySubgroup = Object.fromEntries(
        Object.entries(bySubgroup).map(([k, d]) => {
          if (d.kind === 'APPARATUS' && d.items !== undefined) {
            const norm = normalizeCoachBlockItems(d.items, d.activity);
            const { notes: _omitN, items: _omitI, ...rest } = d;
            return [
              k,
              {
                ...rest,
                ...(norm.items ? { items: norm.items } : {}),
                ...(norm.notes ? { notes: norm.notes } : {}),
              },
            ];
          }
          const cleanNotes = joinNoteLines(parseNoteLines(d.notes));
          const { notes: _omit, items: _omitI, ...rest } = d;
          return [k, cleanNotes ? { ...rest, notes: cleanNotes } : rest];
        }),
      );
      const apparatusNormalized =
        !splitBySubgroup && kind === 'APPARATUS'
          ? normalizeCoachBlockItems(items, activity)
          : undefined;
      const block: CoachPlannedBlock = {
        id: existingBlock?.id ?? uid(),
        kind: splitBySubgroup ? 'APPARATUS' : kind,
        startTime,
        endTime,
        minutes: computeBlockMinutes(startTime, endTime),
        ...(placeId ? { placeId } : {}),
        ...(coachIdOverride ? { coachIdOverride } : {}),
        ...(apparatusNormalized
          ? {
              ...(apparatusNormalized.items ? { items: apparatusNormalized.items } : {}),
              ...(apparatusNormalized.notes ? { notes: apparatusNormalized.notes } : {}),
            }
          : normalizedNotes
            ? { notes: normalizedNotes }
            : {}),
        splitBySubgroup: athlete ? false : splitBySubgroup,
        activity,
        ...(kind === 'PREP' && prepPlanId ? { prepPlanId } : {}),
        ...(resolvedTitle ? { title: resolvedTitle } : {}),
        ...(!athlete && splitBySubgroup ? { bySubgroup: normalizedBySubgroup } : {}),
      };
      if (athlete) {
        mutate((s) => upsertCoachAthleteBlockInDay(s, group, athlete.id, date, resolvedSessionId, block, scope));
      } else {
        mutate((s) => upsertCoachBlockInDay(s, group, date, resolvedSessionId, block, scope));
      }
      onClose();
      return;
    }

    if (selectedTiles.length === 0) return;
    let cursor = startTime;
    const batch: CoachPlannedBlock[] = selectedTiles.map((tile) => {
      const st = cursor;
      const et = addMinutesToTime(st, durationMinutes);
      cursor = et;
      return {
        id: uid(),
        kind: tile.kind,
        startTime: st,
        endTime: et,
        minutes: durationMinutes,
        ...sharedExtras,
        splitBySubgroup: false,
        activity: tile.activity,
        ...(tile.kind === 'PREP' && prepPlanId ? { prepPlanId } : {}),
        ...(tile.kind === 'PREP' && selectedPlan ? { title: selectedPlan.name } : {}),
      };
    });
    mutate((s) => upsertCoachBlocksBatchInDay(s, group, date, resolvedSessionId, batch, scope));
    onClose();
  };

  const remove = async () => {
    if (!group || !existingBlock || !resolvedSessionId) return;
    const cat = prepCategories.find((c) => c.id === existingBlock.activity);
    const actLabel = existingBlock.kind === 'APPARATUS'
      ? code(existingBlock.activity as Apparatus)
      : (cat ? prepCategoryName(cat, lang) : existingBlock.activity);
    if (!(await confirm({ title: t.confirm.deleteTitle, message: `${actLabel} (${existingBlock.startTime}–${existingBlock.endTime})`, danger: true }))) {
      return;
    }
    if (athlete) {
      const wd = weekdayKeyOf(date);
      const prevDay = state.coachAthleteDayPlans.find(
        (dp) => dp.date === date && dp.groupId === group.id && dp.athleteId === athlete.id,
      );
      const prevRec = scope === 'RECURRING'
        ? state.coachAthleteRecurringPlans.find(
            (rp) => rp.groupId === group.id && rp.athleteId === athlete.id && rp.weekday === wd,
          )
        : undefined;
      mutate((s) => deleteCoachAthleteBlockFromDay(s, group, athlete.id, date, resolvedSessionId, existingBlock.id, scope));
      onClose();
      offerRemovalUndo(
        () =>
          mutate((s) => {
            const dayId = `${date}:${group.id}:${athlete.id}`;
            const nextDays = s.coachAthleteDayPlans.filter(
              (dp) => dp.id !== dayId && !(dp.date === date && dp.groupId === group.id && dp.athleteId === athlete.id),
            );
            if (prevDay) nextDays.push(prevDay);
            if (scope === 'DAY') return { ...s, coachAthleteDayPlans: nextDays };
            const recId = `${group.id}:${athlete.id}:${wd}`;
            const nextRecs = s.coachAthleteRecurringPlans.filter(
              (rp) => rp.id !== recId && !(rp.groupId === group.id && rp.athleteId === athlete.id && rp.weekday === wd),
            );
            if (prevRec) nextRecs.push(prevRec);
            return { ...s, coachAthleteDayPlans: nextDays, coachAthleteRecurringPlans: nextRecs };
          }),
        { label: t.common.deleted },
      );
      return;
    }

    const snap = snapshotCoachBlockDelete(state, group.id, date, scope);
    mutate((s) => deleteCoachBlockFromDay(s, group, date, resolvedSessionId, existingBlock.id, scope));
    onClose();
    offerRemovalUndo(() => mutate((s) => restoreCoachBlockDelete(s, snap)), { label: t.common.deleted });
  };

  const weekdayLabel = t.plan.weekdays[weekdayKeyOf(date)];
  const canSave = Boolean(group) && (isEditMode || splitBySubgroup || selectedTiles.length > 0);

  return (
    <Modal
      title={existingBlock ? t.coach.schedule.editBlock : t.coach.schedule.addSlot}
      eyebrow={athlete && group ? `${group.name} · ${athlete.name}` : undefined}
      tone={group?.tone ?? 'FX'}
      tall
      unsaved={{ dirty, onSave: save, canSave }}
      dockId={dockId}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          {existingBlock && resolvedSessionId && (
            <button
              type="button"
              className="kh-btn pressable"
              data-variant="danger"
              aria-label={t.common.delete}
              title={t.common.delete}
              onClick={() => void remove()}
            >
              <Trash2 size={16} />
            </button>
          )}
          <button type="button" className="kh-btn pressable flex-1" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone={group?.tone ?? 'FX'}
            disabled={!canSave}
            onClick={save}
          >
            {!isEditMode && !splitBySubgroup && selectedTiles.length > 1
              ? `${t.common.save} (${selectedTiles.length})`
              : t.common.save}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {!initialGroupId && selectableGroups.length > 1 && (
          <Field label={t.coach.nav.groups}>
            <div className="flex flex-wrap gap-1.5">
              {selectableGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  data-tone={g.tone}
                  aria-pressed={group?.id === g.id}
                  onClick={() => handleGroupChange(g.id)}
                  className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                >
                  {g.name}
                </button>
              ))}
            </div>
          </Field>
        )}

        {/* Always-visible Timing card */}
        <CoachBlockTimingCard
          startTime={startTime}
          endTime={endTime}
          durationMinutes={durationMinutes}
          splitBySubgroup={athlete ? false : splitBySubgroup}
          hideSplit={Boolean(athlete)}
          tone={group?.tone ?? 'FX'}
          onStartTimeChange={applyStartTime}
          onEndTimeChange={applyEndTime}
          onOpenDurationKeypad={() => setDurationKeypadOpen(true)}
          onToggleSplit={() => {
            if (!athlete) setSplitBySubgroup((v) => !v);
          }}
        />

        {/* Single-group Add mode (ordered multi-select batch scheduling) */}
        {!isEditMode && !splitBySubgroup && (
          <div className="space-y-2.5">
            <Field label={t.coach.schedule.batchSelectHint}>
              <ActivitySectionPicker
                section={addSection}
                onSectionChange={setAddSection}
                sectionLabel={t.coach.schedule.activityType}
                apparatusLabel={t.common.apparatus}
                prepLabel={t.nav.prep}
                apparatusOptions={apparatusOptions}
                prepCategories={prepCategories}
                orderedPrepPlans={orderedPrepPlans}
                prepPlanId={prepPlanId}
                onPrepPlanChange={setPrepPlanId}
                prepPlanLabel={t.coach.schedule.linkPrepPlan}
                noneLabel={t.common.none}
                lang={lang}
                code={code}
                selectedTiles={selectedTiles}
                onToggleBatchTile={toggleBatchTile}
              />
            </Field>

            {queuedPreview.length > 0 && (
              <QueuedBlocksPreview
                items={queuedPreview}
                title={t.coach.schedule.queuedBlocks}
                onRemove={toggleBatchTile}
              />
            )}
          </div>
        )}

        {/* Single-group Edit mode */}
        {isEditMode && !splitBySubgroup && (
          <ActivitySectionPicker
            section={kind}
            onSectionChange={(next) => {
              setKind(next);
              if (next === 'APPARATUS') {
                const nextAp = apparatusOptions.includes(activity as Apparatus) ? activity : (apparatusOptions[0] ?? 'FX');
                setActivity(nextAp);
                if (items.length === 0 && notes.trim()) {
                  setItems(resolveCoachBlockItems(undefined, notes));
                }
              }
              if (next === 'PREP' && !prepCategories.some((c) => c.id === activity)) {
                setActivity(prepCategories[0]?.id ?? 'conditioning');
              }
            }}
            sectionLabel={t.coach.schedule.activityType}
            apparatusLabel={t.common.apparatus}
            prepLabel={t.nav.prep}
            apparatusOptions={apparatusOptions}
            prepCategories={prepCategories}
            orderedPrepPlans={orderedPrepPlans}
            prepPlanId={prepPlanId}
            onPrepPlanChange={setPrepPlanId}
            prepPlanLabel={t.coach.schedule.linkPrepPlan}
            noneLabel={t.common.none}
            lang={lang}
            code={code}
            selectedKind={kind}
            selectedActivity={activity}
            onSelectSingle={(nextKind, nextActivity) => {
              setKind(nextKind);
              setActivity(nextActivity);
            }}
          />
        )}

        {/* Parallel / Split Editor (permanent subgroups OR ad-hoc lanes) */}
        {splitBySubgroup && (
          <ParallelLanesEditor
            laneEntries={laneEntries}
            groupId={group?.id ?? ''}
            groupTone={group?.tone ?? 'PB'}
            canAddLane={!group || group.subgroups.length === 0}
            apparatusOptions={apparatusOptions}
            prepCategories={prepCategories}
            orderedPrepPlans={orderedPrepPlans}
            onUpdateLane={(laneId, next) => setBySubgroup((prev) => ({ ...prev, [laneId]: next }))}
            onAddLane={addAdHocLane}
            onRemoveLane={removeAdHocLane}
          />
        )}

        {/* Plan items / Notes (in Edit mode) */}
        {isEditMode && !splitBySubgroup && (
          kind === 'APPARATUS' ? (
            <PlanItemsEditor
              items={items}
              apparatus={activity as Apparatus}
              tone={activity}
              label={t.coach.plan.planItemsLabel}
              suggestionsByKind={
                group
                  ? {
                      ROUTINE: getCoachGroupPlanSuggestions(state, group.id, 'ROUTINE', activity),
                      SKILL: getCoachGroupPlanSuggestions(state, group.id, 'SKILL', activity),
                      NOTE: getCoachGroupPlanSuggestions(state, group.id, 'NOTE', activity),
                    }
                  : undefined
              }
              onChange={(nextItems) => {
                const normalized = normalizeCoachBlockItems(nextItems, activity);
                setItems(normalized.items ?? []);
                setNotes(normalized.notes ?? '');
              }}
            />
          ) : (
            <CoachNoteLinesEditor
              notes={notes}
              onChange={(next) => setNotes(next ?? '')}
              label={t.coach.plan.exercisesNotesLabel}
            />
          )
        )}

        {/* Scope (Apply to) */}
        <Field label={t.coach.schedule.applyScope}>
          <Segmented
            value={scope}
            onChange={setScope}
            label={t.coach.schedule.applyScope}
            options={[
              { value: 'DAY', label: t.coach.schedule.thisDayOnly },
              { value: 'RECURRING', label: t.coach.schedule.everyWeekday.replace('{day}', weekdayLabel) },
            ]}
          />
        </Field>

        {/* Collapsible Advanced Options */}
        <CoachBlockAdvancedSection
          places={state.coachPlaces}
          people={state.coachPeople}
          groupTone={group?.tone ?? 'FX'}
          placeId={placeId}
          coachIdOverride={coachIdOverride}
          isEditMode={isEditMode}
          notes={notes}
          title={title}
          onPlaceChange={setPlaceId}
          onCoachChange={setCoachIdOverride}
          onNotesChange={setNotes}
          onTitleChange={setTitle}
        />
      </div>

      {durationKeypadOpen && (
        <DurationKeypadModal
          title={t.coach.schedule.durationLabel}
          initialMinutes={durationMinutes}
          min={5}
          max={240}
          tone={group?.tone ?? 'FX'}
          onSave={updateDuration}
          onClose={() => setDurationKeypadOpen(false)}
        />
      )}
    </Modal>
  );
}
