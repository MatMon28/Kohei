import { ChevronDown, Columns2, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { restoreCoachBlockDelete, snapshotCoachBlockDelete } from '../../../context/coachUndoActions';
import { normalizeCoachSettings } from '../../../context/appStorage';
import { apparatusForCoachDiscipline } from '../../../data/apparatus';
import { prepCategoryName, sortPrepCategories } from '../../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPlannedBlock, CoachSubgroupBlockDetail } from '../../../types';
import { cn } from '../../../utils/cn';
import {
  addMinutesToTime,
  computeBlockMinutes,
  deleteCoachBlockFromDay,
  parseTimeMinutes,
  resolveEffectiveGroupDay,
  upsertCoachBlockInDay,
  upsertCoachBlocksBatchInDay,
} from '../../../utils/coachSchedule';
import { uid } from '../../../utils/ids';
import { formatMinutes } from '../../../utils/dates';
import { weekdayKeyOf } from '../../../utils/planning';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { Collapse } from '../../common/Collapse';
import { Field, Segmented, Stepper } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { PrepIcon } from '../../common/PrepIcon';
import { DurationKeypadModal, TimeKeypadModal } from '../../common/TimeKeypadModal';

interface BatchTileChoice {
  key: string;
  kind: 'APPARATUS' | 'PREP';
  activity: string;
  tone: string;
}

function computeChainedStartTime(
  resolvedDay: ReturnType<typeof resolveEffectiveGroupDay> | null,
  sessionId: string | undefined,
  defaultStartTime: string | undefined,
  groupStartTime: string | undefined,
  existingStartTime?: string,
): string {
  if (existingStartTime) return existingStartTime;
  if (defaultStartTime) return defaultStartTime;
  if (resolvedDay && !resolvedDay.isRest) {
    const sessions = sessionId ? resolvedDay.sessions.filter((s) => s.id === sessionId) : resolvedDay.sessions;
    const allBlocks = sessions.flatMap((s) => s.blocks);
    if (allBlocks.length > 0) {
      return allBlocks.reduce((latest, b) => (parseTimeMinutes(b.endTime) > parseTimeMinutes(latest.endTime) ? b : latest)).endTime;
    }
  }
  return groupStartTime ?? '16:00';
}

export function CoachBlockModal({
  groupId: initialGroupId,
  date,
  sessionId,
  blockId,
  defaultStartTime,
  defaultScope,
  dockId,
  onClose,
}: {
  groupId?: string;
  date: string;
  sessionId?: string;
  blockId?: string;
  defaultStartTime?: string;
  defaultScope?: 'DAY' | 'RECURRING';
  dockId?: string;
  onClose: () => void;
}) {
  const { state, mutate, confirm, t, lang, code } = useApp();
  const defaultMinutes = normalizeCoachSettings(state.settings.coach).defaultBlockMinutes;

  const [groupId, setGroupId] = useState<string>(initialGroupId ?? state.coachGroups[0]?.id ?? '');
  const group: CoachGroup | undefined = useMemo(
    () => state.coachGroups.find((g) => g.id === groupId) ?? state.coachGroups[0],
    [state.coachGroups, groupId],
  );

  const resolvedDay = useMemo(
    () => (group ? resolveEffectiveGroupDay(state, group, date) : null),
    [state, group, date],
  );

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

  // Auto-chain startTime from the end of the last existing block in that session/day when adding
  const chainedStartTime = computeChainedStartTime(resolvedDay, sessionId, defaultStartTime, group?.startTime, existingBlock?.startTime);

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
  const [timeKeypadFor, setTimeKeypadFor] = useState<'start' | 'end' | null>(null);
  const [durationKeypadOpen, setDurationKeypadOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [splitBySubgroup, setSplitBySubgroup] = useState<boolean>(Boolean(existingBlock?.splitBySubgroup));
  const [kind, setKind] = useState<'APPARATUS' | 'PREP'>(existingBlock?.kind ?? 'APPARATUS');
  const [activity, setActivity] = useState<string>(() => {
    if (existingBlock?.activity) return existingBlock.activity;
    return group ? apparatusForCoachDiscipline(group.discipline)[0] : 'FX';
  });
  const [prepPlanId, setPrepPlanId] = useState<string>(existingBlock?.prepPlanId ?? '');
  const [title, setTitle] = useState<string>(existingBlock?.title ?? '');
  const [notes, setNotes] = useState<string>(existingBlock?.notes ?? '');
  const [coachIdOverride, setCoachIdOverride] = useState<string>(existingBlock?.coachIdOverride ?? '');

  const handleGroupChange = (nextGroupId: string) => {
    setGroupId(nextGroupId);
    if (isEditMode) return;
    const nextGroup = state.coachGroups.find((g) => g.id === nextGroupId);
    if (!nextGroup) return;
    setSelectedTiles([]);
    setPlaceId(nextGroup.defaultPlaceId ?? '');
    const nextResolvedDay = resolveEffectiveGroupDay(state, nextGroup, date);
    const nextStart = computeChainedStartTime(nextResolvedDay, sessionId, defaultStartTime, nextGroup.startTime);
    setStartTime(nextStart);
    setEndTime(addMinutesToTime(nextStart, durationMinutes));
    const nextApparatus = apparatusForCoachDiscipline(nextGroup.discipline);
    if (kind === 'APPARATUS' && !nextApparatus.includes(activity as Apparatus)) {
      setActivity(nextApparatus[0] ?? 'FX');
    }
    const nextBySubgroup: Record<string, CoachSubgroupBlockDetail> = {};
    if (nextGroup.subgroups.length > 0) {
      nextGroup.subgroups.forEach((sg, idx) => {
        nextBySubgroup[sg.id] = {
          kind: 'APPARATUS',
          activity: nextApparatus[idx % nextApparatus.length] ?? 'FX',
        };
      });
    } else {
      nextBySubgroup['1'] = { kind: 'APPARATUS', activity: nextApparatus[0] ?? 'FX' };
      nextBySubgroup['2'] = { kind: 'APPARATUS', activity: nextApparatus[1 % nextApparatus.length] ?? 'FX' };
    }
    setBySubgroup(nextBySubgroup);
  };

  // Batch multi-select tiles (ordered)
  const [selectedTiles, setSelectedTiles] = useState<BatchTileChoice[]>([]);

  const apparatusOptions = useMemo(
    () => (group ? apparatusForCoachDiscipline(group.discipline) : (['FX', 'PH', 'SR', 'VT', 'PB', 'HB'] as Apparatus[])),
    [group],
  );
  const prepCategories = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);

  // Ad-hoc or permanent subgroup lanes
  const [bySubgroup, setBySubgroup] = useState<Record<string, CoachSubgroupBlockDetail>>(() => {
    const out: Record<string, CoachSubgroupBlockDetail> = {};
    const aps = group ? apparatusForCoachDiscipline(group.discipline) : (['FX', 'PH'] as Apparatus[]);
    if (group && group.subgroups.length > 0) {
      group.subgroups.forEach((sg, idx) => {
        const prev = existingBlock?.bySubgroup?.[sg.id];
        out[sg.id] = prev ? { ...prev } : { kind: 'APPARATUS', activity: aps[idx % aps.length] ?? 'FX' };
      });
    } else if (existingBlock?.bySubgroup && Object.keys(existingBlock.bySubgroup).length > 0) {
      for (const [k, v] of Object.entries(existingBlock.bySubgroup)) {
        out[k] = { ...v };
      }
    } else {
      out['1'] = { kind: 'APPARATUS', activity: aps[0] ?? 'FX' };
      out['2'] = { kind: 'APPARATUS', activity: aps[1 % aps.length] ?? 'PH' };
    }
    return out;
  });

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

  const allGridTiles: BatchTileChoice[] = useMemo(
    () => [
      ...apparatusOptions.map((ap) => ({
        key: `APP:${ap}`,
        kind: 'APPARATUS' as const,
        activity: ap,
        tone: ap,
      })),
      ...prepCategories.map((cat) => ({
        key: `PREP:${cat.id}`,
        kind: 'PREP' as const,
        activity: cat.id,
        tone: cat.tone,
      })),
    ],
    [apparatusOptions, prepCategories],
  );

  const toggleBatchTile = (tile: BatchTileChoice) => {
    setSelectedTiles((prev) => {
      const exists = prev.some((x) => x.key === tile.key);
      return exists ? prev.filter((x) => x.key !== tile.key) : [...prev, tile];
    });
  };

  const addAdHocLane = () => {
    const keys = Object.keys(bySubgroup).map((k) => Number.parseInt(k, 10)).filter(Number.isFinite);
    const nextIdx = (keys.length > 0 ? Math.max(...keys) : 0) + 1;
    const nextAp = apparatusOptions[(nextIdx - 1) % apparatusOptions.length] ?? 'FX';
    setBySubgroup((prev) => ({
      ...prev,
      [String(nextIdx)]: { kind: 'APPARATUS', activity: nextAp },
    }));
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

  const draftSignature = useMemo(
    () => ({
      groupId,
      scope,
      placeId,
      startTime,
      endTime,
      durationMinutes,
      splitBySubgroup,
      kind,
      activity,
      prepPlanId,
      title,
      notes,
      coachIdOverride,
      bySubgroup,
      selectedTiles,
    }),
    [
      groupId,
      scope,
      placeId,
      startTime,
      endTime,
      durationMinutes,
      splitBySubgroup,
      kind,
      activity,
      prepPlanId,
      title,
      notes,
      coachIdOverride,
      bySubgroup,
      selectedTiles,
    ],
  );
  const { dirty } = useUnsavedGuard(draftSignature);

  const save = () => {
    if (!group) return;
    const selectedPlan = prepPlanId ? orderedPrepPlans.find((p) => p.id === prepPlanId) : undefined;
    if (isEditMode || splitBySubgroup) {
      const prevPlan = existingBlock?.prepPlanId
        ? state.prepPlans.find((p) => p.id === existingBlock.prepPlanId)
        : undefined;
      const trimmedTitle = title.trim();
      const resolvedTitle =
        isEditMode &&
        !splitBySubgroup &&
        kind === 'PREP' &&
        selectedPlan &&
        (!trimmedTitle || (prevPlan && trimmedTitle === prevPlan.name))
          ? selectedPlan.name
          : trimmedTitle;
      const block: CoachPlannedBlock = {
        id: existingBlock?.id ?? uid(),
        kind: splitBySubgroup ? 'APPARATUS' : kind,
        startTime,
        endTime,
        minutes: computeBlockMinutes(startTime, endTime),
        ...(placeId ? { placeId } : {}),
        ...(coachIdOverride ? { coachIdOverride } : {}),
        splitBySubgroup,
        activity,
        ...(kind === 'PREP' && prepPlanId ? { prepPlanId } : {}),
        ...(resolvedTitle ? { title: resolvedTitle } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(splitBySubgroup ? { bySubgroup } : {}),
      };
      mutate((s) => upsertCoachBlockInDay(s, group, date, resolvedSessionId, block, scope));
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
        ...(placeId ? { placeId } : {}),
        ...(coachIdOverride ? { coachIdOverride } : {}),
        splitBySubgroup: false,
        activity: tile.activity,
        ...(tile.kind === 'PREP' && prepPlanId ? { prepPlanId } : {}),
        ...(tile.kind === 'PREP' && selectedPlan ? { title: selectedPlan.name } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };
    });
    mutate((s) => upsertCoachBlocksBatchInDay(s, group, date, resolvedSessionId, batch, scope));
    onClose();
  };

  const remove = async () => {
    if (!group || !existingBlock || !resolvedSessionId) return;
    const actLabel = existingBlock.kind === 'APPARATUS'
      ? code(existingBlock.activity as Apparatus)
      : (prepCategories.find((c) => c.id === existingBlock.activity)
          ? prepCategoryName(prepCategories.find((c) => c.id === existingBlock.activity)!, lang)
          : existingBlock.activity);
    if (!(await confirm({ title: t.confirm.deleteTitle, message: `${actLabel} (${existingBlock.startTime}–${existingBlock.endTime})`, danger: true }))) {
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
      tone={group?.tone ?? 'FX'}
      unsaved={{ dirty, onSave: save, canSave }}
      dockId={dockId}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          {existingBlock && resolvedSessionId && (
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={() => void remove()}>
              <Trash2 size={16} />
            </button>
          )}
          <button type="button" className="kh-btn pressable flex-1" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="button" className="kh-btn pressable flex-1" data-variant="solid" disabled={!canSave} onClick={save}>
            {!isEditMode && !splitBySubgroup && selectedTiles.length > 1
              ? `${t.common.save} (${selectedTiles.length})`
              : t.common.save}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {!initialGroupId && state.coachGroups.length > 1 && (
          <Field label={t.coach.nav.groups}>
            <div className="flex flex-wrap gap-1.5">
              {state.coachGroups.map((g) => (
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

        {/* Primary Duration + Parallel Split Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Field label={t.coach.schedule.durationLabel}>
            <Stepper
              value={durationMinutes}
              min={5}
              max={240}
              step={5}
              displayValue={(
                <button
                  type="button"
                  className="pressable rounded-lg px-1.5 py-0.5 hover:bg-hover"
                  onClick={() => setDurationKeypadOpen(true)}
                  aria-label={t.coach.schedule.durationLabel}
                >
                  {formatMinutes(durationMinutes)}
                </button>
              )}
              label={t.coach.schedule.durationLabel}
              onChange={updateDuration}
            />
          </Field>

          <button
            type="button"
            aria-pressed={splitBySubgroup}
            onClick={() => setSplitBySubgroup((v) => !v)}
            className="kh-chip pressable !min-h-9 !px-3"
            data-tone={group?.tone ?? 'PB'}
            title={t.coach.schedule.splitBySubgroup}
          >
            <Columns2 size={15} />
            <span className="text-xs font-extrabold">{t.coach.schedule.splitBySubgroup}</span>
          </button>
        </div>

        {/* Batch Add Multi-Select Colored Grid (when adding & not split) */}
        {!isEditMode && !splitBySubgroup && (
          <Field label={t.coach.schedule.batchSelectHint}>
            <div className="grid grid-cols-3 gap-2">
              {allGridTiles.map((tile) => {
                const orderIdx = selectedTiles.findIndex((x) => x.key === tile.key);
                const selected = orderIdx >= 0;
                const cat = tile.kind === 'PREP' ? prepCategories.find((c) => c.id === tile.activity) : undefined;
                const label = tile.kind === 'APPARATUS'
                  ? code(tile.activity as Apparatus)
                  : (cat ? prepCategoryName(cat, lang) : tile.activity);
                return (
                  <button
                    key={tile.key}
                    type="button"
                    data-tone={tile.tone}
                    aria-pressed={selected}
                    onClick={() => toggleBatchTile(tile)}
                    className={cn(
                      'kh-tile pressable relative flex min-h-14 flex-col items-center justify-center gap-1 p-2 text-center transition-transform',
                      selected && 'ring-2 ring-tone-border',
                    )}
                  >
                    {selected && (
                      <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-tone-accent text-[11px] font-extrabold text-on-ink">
                        {orderIdx + 1}
                      </span>
                    )}
                    <span data-tone-ink>
                      {tile.kind === 'APPARATUS' ? (
                        <ApparatusIcon apparatus={tile.activity as Apparatus} size={18} />
                      ) : cat ? (
                        <PrepIcon id={cat.icon} size={18} />
                      ) : null}
                    </span>
                    <span className="line-clamp-1 text-xs font-extrabold" data-tone-ink>
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </Field>
        )}

        {/* Single-Block Edit Mode Activity Picker */}
        {isEditMode && !splitBySubgroup && (
          <>
            <Segmented
              value={kind}
              onChange={(next) => {
                setKind(next);
                if (next === 'APPARATUS' && !apparatusOptions.includes(activity as Apparatus)) {
                  setActivity(apparatusOptions[0] ?? 'FX');
                }
                if (next === 'PREP' && !prepCategories.some((c) => c.id === activity)) {
                  setActivity(prepCategories[0]?.id ?? 'conditioning');
                }
              }}
              label={t.coach.schedule.activityType}
              options={[
                { value: 'APPARATUS', label: t.common.apparatus },
                { value: 'PREP', label: t.nav.prep },
              ]}
            />

            {kind === 'APPARATUS' ? (
              <div className="flex flex-wrap gap-1.5">
                {apparatusOptions.map((ap) => (
                  <button
                    key={ap}
                    type="button"
                    data-tone={ap}
                    aria-pressed={activity === ap}
                    onClick={() => setActivity(ap)}
                    className="kh-chip pressable"
                  >
                    <ApparatusIcon apparatus={ap} size={15} />
                    <span>{code(ap)}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {prepCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      data-tone={cat.tone}
                      aria-pressed={activity === cat.id}
                      onClick={() => setActivity(cat.id)}
                      className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                    >
                      {prepCategoryName(cat, lang)}
                    </button>
                  ))}
                </div>
                {orderedPrepPlans.length > 0 && (
                  <Field label={t.coach.schedule.linkPrepPlan}>
                    <select className="kh-input" value={prepPlanId} onChange={(e) => setPrepPlanId(e.target.value)}>
                      <option value="">{t.common.none}</option>
                      {orderedPrepPlans.map((plan) => (
                        <option key={plan.id} value={plan.id}>{plan.name}</option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
            )}
          </>
        )}

        {/* Parallel / Split Editor (works with permanent subgroups OR ad-hoc lanes) */}
        {splitBySubgroup && (
          <div className="space-y-2.5">
            {laneEntries.map((lane) => {
              const detail = lane.detail;
              return (
                <div key={lane.id} className="kh-inner space-y-2 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="kh-tag" data-tone={group?.tone ?? 'PB'}>
                      {lane.isPermanent ? lane.label : `${t.coach.schedule.parallelLane} ${lane.label}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Segmented
                        value={detail.kind}
                        onChange={(nextKind) =>
                          setBySubgroup((prev) => ({
                            ...prev,
                            [lane.id]: {
                              ...detail,
                              kind: nextKind,
                              activity:
                                nextKind === 'APPARATUS'
                                  ? apparatusOptions[0] ?? 'FX'
                                  : prepCategories[0]?.id ?? 'conditioning',
                            },
                          }))
                        }
                        label={lane.label}
                        className="!w-auto"
                        options={[
                          { value: 'APPARATUS', label: t.common.apparatus },
                          { value: 'PREP', label: t.nav.prep },
                        ]}
                      />
                      {!lane.isPermanent && laneEntries.length > 2 && (
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          aria-label={t.common.remove}
                          onClick={() => removeAdHocLane(lane.id)}
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  {detail.kind === 'APPARATUS' ? (
                    <div className="flex flex-wrap gap-1.5">
                      {apparatusOptions.map((ap) => (
                        <button
                          key={ap}
                          type="button"
                          data-tone={ap}
                          aria-pressed={detail.activity === ap}
                          onClick={() =>
                            setBySubgroup((prev) => ({
                              ...prev,
                              [lane.id]: { ...detail, kind: 'APPARATUS', activity: ap },
                            }))
                          }
                          className="kh-chip pressable !min-h-7 !px-2 !text-xs"
                        >
                          <ApparatusIcon apparatus={ap} size={13} />
                          <span>{code(ap)}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {prepCategories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            data-tone={cat.tone}
                            aria-pressed={detail.activity === cat.id}
                            onClick={() =>
                              setBySubgroup((prev) => ({
                                ...prev,
                                [lane.id]: { ...detail, kind: 'PREP', activity: cat.id },
                              }))
                            }
                            className="kh-chip pressable !min-h-7 !px-2 !text-xs"
                          >
                            {prepCategoryName(cat, lang)}
                          </button>
                        ))}
                      </div>
                      {orderedPrepPlans.length > 0 && (
                        <select
                          className="kh-input !min-h-9 !text-xs"
                          value={detail.prepPlanId ?? ''}
                          onChange={(e) =>
                            setBySubgroup((prev) => ({
                              ...prev,
                              [lane.id]: { ...detail, prepPlanId: e.target.value || undefined },
                            }))
                          }
                        >
                          <option value="">{t.coach.schedule.linkPrepPlan}: {t.common.none}</option>
                          {orderedPrepPlans.map((plan) => (
                            <option key={plan.id} value={plan.id}>{plan.name}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {(!group || group.subgroups.length === 0) && (
              <button type="button" className="kh-btn pressable w-full" data-size="sm" onClick={addAdHocLane}>
                <Plus size={14} /> {t.coach.schedule.addParallelLane}
              </button>
            )}
          </div>
        )}

        {/* Notes (in Edit mode) */}
        {isEditMode && (
          <Field label={t.common.notes}>
            <input
              type="text"
              className="kh-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.coach.schedule.notesPlaceholder}
            />
          </Field>
        )}

        {/* Collapsible Advanced Options */}
        <div className="rounded-2xl border border-line bg-inset/60">
          <button
            type="button"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-extrabold uppercase tracking-[0.06em] text-muted"
          >
            <span>{t.common.advancedOptions}</span>
            <ChevronDown size={15} className={cn('opacity-55 transition-transform', advancedOpen && 'rotate-180')} />
          </button>

          <Collapse open={advancedOpen}>
            <div className="space-y-3 border-t border-line p-3">
              {/* Start / End Time via TimeKeypadModal */}
              <div className="grid grid-cols-2 gap-2">
                <Field label={t.coach.schedule.startTime}>
                  <button
                    type="button"
                    onClick={() => setTimeKeypadFor('start')}
                    className="kh-input pressable flex w-full items-center justify-between font-extrabold tabular-nums"
                  >
                    <span>{startTime}</span>
                  </button>
                </Field>
                <Field label={t.coach.schedule.endTime}>
                  <button
                    type="button"
                    onClick={() => setTimeKeypadFor('end')}
                    className="kh-input pressable flex w-full items-center justify-between font-extrabold tabular-nums"
                  >
                    <span>{endTime}</span>
                  </button>
                </Field>
              </div>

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

              {state.coachPlaces.length > 0 && (
                <Field label={t.coach.groups.defaultPlace}>
                  <select className="kh-input" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
                    <option value="">{t.common.none}</option>
                    {state.coachPlaces.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </Field>
              )}

              {state.coachPeople.length > 0 && (
                <Field label={t.coach.schedule.coachOverride}>
                  <select className="kh-input" value={coachIdOverride} onChange={(e) => setCoachIdOverride(e.target.value)}>
                    <option value="">{t.common.none}</option>
                    {state.coachPeople.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </Field>
              )}

              {!isEditMode && (
                <>
                  {orderedPrepPlans.length > 0 && (
                    <Field label={t.coach.schedule.linkPrepPlan}>
                      <select className="kh-input" value={prepPlanId} onChange={(e) => setPrepPlanId(e.target.value)}>
                        <option value="">{t.common.none}</option>
                        {orderedPrepPlans.map((plan) => (
                          <option key={plan.id} value={plan.id}>{plan.name}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <Field label={t.common.notes}>
                    <input
                      type="text"
                      className="kh-input"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t.coach.schedule.notesPlaceholder}
                    />
                  </Field>
                </>
              )}

              {isEditMode && (
                <Field label={t.common.name}>
                  <input
                    type="text"
                    className="kh-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t.common.optional}
                  />
                </Field>
              )}
            </div>
          </Collapse>
        </div>
      </div>

      {timeKeypadFor && (
        <TimeKeypadModal
          title={timeKeypadFor === 'start' ? t.coach.schedule.startTime : t.coach.schedule.endTime}
          value={timeKeypadFor === 'start' ? startTime : endTime}
          tone={group?.tone ?? 'FX'}
          onSave={(hhmm) => {
            if (timeKeypadFor === 'start') applyStartTime(hhmm);
            else applyEndTime(hhmm);
          }}
          onClose={() => setTimeKeypadFor(null)}
        />
      )}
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
