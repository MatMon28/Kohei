import { ChevronDown, Clock, Columns2, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState, type JSX } from 'react';
import { useApp } from '../../../context/AppContext';
import { normalizeCoachSettings } from '../../../context/appStorage';
import { restoreCoachBlockDelete, snapshotCoachBlockDelete } from '../../../context/coachUndoActions';
import { apparatusForCoachDiscipline } from '../../../data/apparatus';
import { prepCategoryName, sortPrepCategories } from '../../../data/prepCategories';
import type {
  Apparatus,
  CoachGroup,
  CoachPlannedBlock,
  CoachSubgroupBlockDetail,
  PrepCategory,
  PrepPlan,
} from '../../../types';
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
import { formatMinutes } from '../../../utils/dates';
import { uid } from '../../../utils/ids';
import { weekdayKeyOf } from '../../../utils/planning';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { Collapse } from '../../common/Collapse';
import { Field, Segmented, Stepper } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { PrepIcon } from '../../common/PrepIcon';
import { DurationKeypadModal, TimeKeypadModal } from '../../common/TimeKeypadModal';

type ActivityKind = 'APPARATUS' | 'PREP';

interface BatchTileChoice {
  key: string;
  kind: ActivityKind;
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

function ActivitySectionPicker({
  section,
  onSectionChange,
  sectionLabel,
  apparatusLabel,
  prepLabel,
  apparatusOptions,
  prepCategories,
  orderedPrepPlans,
  prepPlanId,
  onPrepPlanChange,
  prepPlanLabel,
  noneLabel,
  lang,
  code,
  selectedKind,
  selectedActivity,
  onSelectSingle,
  selectedTiles,
  onToggleBatchTile,
  compact,
}: {
  section: ActivityKind;
  onSectionChange: (next: ActivityKind) => void;
  sectionLabel: string;
  apparatusLabel: string;
  prepLabel: string;
  apparatusOptions: Apparatus[];
  prepCategories: PrepCategory[];
  orderedPrepPlans: PrepPlan[];
  prepPlanId: string;
  onPrepPlanChange: (id: string) => void;
  prepPlanLabel: string;
  noneLabel: string;
  lang: Parameters<typeof prepCategoryName>[1];
  code: (ap: Apparatus) => string;
  selectedKind?: ActivityKind;
  selectedActivity?: string;
  onSelectSingle?: (kind: ActivityKind, activity: string) => void;
  selectedTiles?: BatchTileChoice[];
  onToggleBatchTile?: (tile: BatchTileChoice) => void;
  compact?: boolean;
}) {
  const iconSize = compact ? 18 : 20;
  const tileMinH = compact ? 'min-h-12 p-1.5' : 'min-h-14 p-2';

  return (
    <div className="space-y-2.5">
      <Segmented
        value={section}
        onChange={onSectionChange}
        label={sectionLabel}
        options={[
          { value: 'APPARATUS', label: apparatusLabel },
          { value: 'PREP', label: prepLabel },
        ]}
      />

      {section === 'APPARATUS' ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {apparatusOptions.map((ap) => {
            const batchIdx = selectedTiles ? selectedTiles.findIndex((x) => x.key === `APP:${ap}`) : -1;
            const isSelected = selectedTiles
              ? batchIdx >= 0
              : selectedKind === 'APPARATUS' && selectedActivity === ap;
            return (
              <button
                key={ap}
                type="button"
                data-tone={ap}
                aria-pressed={isSelected}
                onClick={() => {
                  if (onToggleBatchTile) {
                    onToggleBatchTile({ key: `APP:${ap}`, kind: 'APPARATUS', activity: ap, tone: ap });
                  } else {
                    onSelectSingle?.('APPARATUS', ap);
                  }
                }}
                className={cn(
                  'kh-tile pressable relative flex flex-col items-center justify-center gap-1 text-center transition-transform',
                  tileMinH,
                  isSelected && 'ring-2 ring-tone-border',
                )}
              >
                {batchIdx >= 0 && (
                  <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-tone-accent text-[11px] font-extrabold text-on-ink">
                    {batchIdx + 1}
                  </span>
                )}
                <span data-tone-ink>
                  <ApparatusIcon apparatus={ap} size={iconSize} />
                </span>
                <span className="line-clamp-1 text-xs font-extrabold" data-tone-ink>
                  {code(ap)}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {prepCategories.map((cat) => {
              const batchIdx = selectedTiles ? selectedTiles.findIndex((x) => x.key === `PREP:${cat.id}`) : -1;
              const isSelected = selectedTiles
                ? batchIdx >= 0
                : selectedKind === 'PREP' && selectedActivity === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-tone={cat.tone}
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (onToggleBatchTile) {
                      onToggleBatchTile({ key: `PREP:${cat.id}`, kind: 'PREP', activity: cat.id, tone: cat.tone });
                    } else {
                      onSelectSingle?.('PREP', cat.id);
                    }
                  }}
                  className={cn(
                    'kh-tile pressable relative flex flex-col items-center justify-center gap-1 text-center transition-transform',
                    tileMinH,
                    isSelected && 'ring-2 ring-tone-border',
                  )}
                >
                  {batchIdx >= 0 && (
                    <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-tone-accent text-[11px] font-extrabold text-on-ink">
                      {batchIdx + 1}
                    </span>
                  )}
                  <span data-tone-ink>
                    <PrepIcon id={cat.icon} size={iconSize} />
                  </span>
                  <span className="line-clamp-1 text-xs font-extrabold" data-tone-ink>
                    {prepCategoryName(cat, lang)}
                  </span>
                </button>
              );
            })}
          </div>

          {orderedPrepPlans.length > 0 && (
            <Field label={prepPlanLabel}>
              <select
                className={cn('kh-input', compact && '!min-h-9 !text-xs')}
                value={prepPlanId}
                onChange={(e) => onPrepPlanChange(e.target.value)}
              >
                <option value="">{noneLabel}</option>
                {orderedPrepPlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>{plan.name}</option>
                ))}
              </select>
            </Field>
          )}
        </div>
      )}
    </div>
  );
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
}): JSX.Element {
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
  const [addSection, setAddSection] = useState<ActivityKind>('APPARATUS');
  const [kind, setKind] = useState<ActivityKind>(existingBlock?.kind ?? 'APPARATUS');
  const [activity, setActivity] = useState<string>(() => {
    if (existingBlock?.activity) return existingBlock.activity;
    return group ? apparatusForCoachDiscipline(group.discipline)[0] : 'FX';
  });
  const [prepPlanId, setPrepPlanId] = useState<string>(existingBlock?.prepPlanId ?? '');
  const [title, setTitle] = useState<string>(existingBlock?.title ?? '');
  const [notes, setNotes] = useState<string>(existingBlock?.notes ?? '');
  const [coachIdOverride, setCoachIdOverride] = useState<string>(existingBlock?.coachIdOverride ?? '');
  const [selectedTiles, setSelectedTiles] = useState<BatchTileChoice[]>([]);

  const apparatusOptions = useMemo(
    () => (group ? apparatusForCoachDiscipline(group.discipline) : (['FX', 'PH', 'SR', 'VT', 'PB', 'HB'] as Apparatus[])),
    [group],
  );
  const prepCategories = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);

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

  const queuedPreview = useMemo(
    () =>
      selectedTiles.map((tile, idx) => {
        const st = addMinutesToTime(startTime, idx * durationMinutes);
        const et = addMinutesToTime(st, durationMinutes);
        const cat = tile.kind === 'PREP' ? prepCategories.find((c) => c.id === tile.activity) : undefined;
        const label = tile.kind === 'APPARATUS'
          ? code(tile.activity as Apparatus)
          : (cat ? prepCategoryName(cat, lang) : tile.activity);
        return { tile, startTime: st, endTime: et, cat, label };
      }),
    [selectedTiles, startTime, durationMinutes, prepCategories, code, lang],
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
    const cat = prepCategories.find((c) => c.id === existingBlock.activity);
    const actLabel = existingBlock.kind === 'APPARATUS'
      ? code(existingBlock.activity as Apparatus)
      : (cat ? prepCategoryName(cat, lang) : existingBlock.activity);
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

        {/* Always-visible Timing card */}
        <div className="kh-inner space-y-2.5 p-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label={t.coach.schedule.startTime}>
              <button
                type="button"
                onClick={() => setTimeKeypadFor('start')}
                className="kh-input pressable flex w-full items-center justify-between font-extrabold tabular-nums"
              >
                <span>{startTime}</span>
                <Clock size={15} className="text-muted" />
              </button>
            </Field>
            <Field label={t.coach.schedule.endTime}>
              <button
                type="button"
                onClick={() => setTimeKeypadFor('end')}
                className="kh-input pressable flex w-full items-center justify-between font-extrabold tabular-nums"
              >
                <span>{endTime}</span>
                <Clock size={15} className="text-muted" />
              </button>
            </Field>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-2">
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
        </div>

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
              <div className="kh-inner space-y-1.5 p-2.5">
                <div className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
                  {t.coach.schedule.queuedBlocks}
                </div>
                <div className="space-y-1">
                  {queuedPreview.map(({ tile, startTime: st, endTime: et, cat, label }, idx) => (
                    <div
                      key={tile.key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line bg-card px-2.5 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="w-4 text-center text-[11px] font-extrabold tabular-nums text-muted">
                          {idx + 1}
                        </span>
                        <span className="flex-none" data-tone={tile.tone} data-tone-ink>
                          {tile.kind === 'APPARATUS' ? (
                            <ApparatusIcon apparatus={tile.activity as Apparatus} size={14} />
                          ) : cat ? (
                            <PrepIcon id={cat.icon} size={14} />
                          ) : null}
                        </span>
                        <span className="truncate text-xs font-extrabold text-ink">{label}</span>
                      </div>
                      <div className="flex flex-none items-center gap-2">
                        <span className="text-[11px] font-bold tabular-nums text-muted">
                          {st}–{et}
                        </span>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-6"
                          aria-label={t.common.remove}
                          onClick={() => toggleBatchTile(tile)}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Single-group Edit mode */}
        {isEditMode && !splitBySubgroup && (
          <ActivitySectionPicker
            section={kind}
            onSectionChange={(next) => {
              setKind(next);
              if (next === 'APPARATUS' && !apparatusOptions.includes(activity as Apparatus)) {
                setActivity(apparatusOptions[0] ?? 'FX');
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
          <div className="space-y-2.5">
            {laneEntries.map((lane) => {
              const detail = lane.detail;
              return (
                <div key={lane.id} className="kh-inner space-y-2.5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="kh-tag" data-tone={group?.tone ?? 'PB'}>
                      {lane.isPermanent ? lane.label : `${t.coach.schedule.parallelLane} ${lane.label}`}
                    </span>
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

                  <ActivitySectionPicker
                    compact
                    section={detail.kind}
                    onSectionChange={(nextKind) =>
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
                    sectionLabel={lane.label}
                    apparatusLabel={t.common.apparatus}
                    prepLabel={t.nav.prep}
                    apparatusOptions={apparatusOptions}
                    prepCategories={prepCategories}
                    orderedPrepPlans={orderedPrepPlans}
                    prepPlanId={detail.prepPlanId ?? ''}
                    onPrepPlanChange={(id) =>
                      setBySubgroup((prev) => ({
                        ...prev,
                        [lane.id]: { ...detail, prepPlanId: id || undefined },
                      }))
                    }
                    prepPlanLabel={t.coach.schedule.linkPrepPlan}
                    noneLabel={t.common.none}
                    lang={lang}
                    code={code}
                    selectedKind={detail.kind}
                    selectedActivity={detail.activity}
                    onSelectSingle={(nextKind, nextActivity) =>
                      setBySubgroup((prev) => ({
                        ...prev,
                        [lane.id]: { ...detail, kind: nextKind, activity: nextActivity },
                      }))
                    }
                  />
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
