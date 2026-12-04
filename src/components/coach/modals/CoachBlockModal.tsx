import { Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { normalizeCoachSettings } from '../../../context/appStorage';
import { apparatusForCoachDiscipline } from '../../../data/apparatus';
import { prepCategoryName, sortPrepCategories } from '../../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPlannedBlock, CoachSubgroupBlockDetail } from '../../../types';
import { cn } from '../../../utils/cn';
import {
  addMinutesToTime,
  computeBlockMinutes,
  deleteCoachBlockFromDay,
  resolveEffectiveGroupDay,
  upsertCoachBlockInDay,
} from '../../../utils/coachSchedule';
import { uid } from '../../../utils/ids';
import { weekdayKeyOf } from '../../../utils/planning';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { Field, Segmented } from '../../common/Controls';
import { Modal } from '../../common/Modal';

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
  const { state, mutate, replaceState, t, lang, code } = useApp();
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

  const [scope, setScope] = useState<'DAY' | 'RECURRING'>(
    defaultScope ?? (resolvedDay?.source === 'OVERRIDE' ? 'DAY' : 'RECURRING'),
  );
  const [placeId, setPlaceId] = useState<string>(existingBlock?.placeId ?? group?.defaultPlaceId ?? '');
  const [startTime, setStartTime] = useState<string>(
    existingBlock?.startTime ?? defaultStartTime ?? group?.startTime ?? '16:00',
  );
  const [endTime, setEndTime] = useState<string>(
    existingBlock?.endTime ?? addMinutesToTime(defaultStartTime ?? group?.startTime ?? '16:00', defaultMinutes),
  );
  const [splitBySubgroup, setSplitBySubgroup] = useState<boolean>(
    Boolean(existingBlock?.splitBySubgroup && (group?.subgroups.length ?? 0) > 0),
  );
  const [kind, setKind] = useState<'APPARATUS' | 'PREP'>(existingBlock?.kind ?? 'APPARATUS');
  const [activity, setActivity] = useState<string>(() => {
    if (existingBlock?.activity) return existingBlock.activity;
    return group ? apparatusForCoachDiscipline(group.discipline)[0] : 'FX';
  });
  const [prepPlanId, setPrepPlanId] = useState<string>(existingBlock?.prepPlanId ?? '');
  const [title, setTitle] = useState<string>(existingBlock?.title ?? '');
  const [notes, setNotes] = useState<string>(existingBlock?.notes ?? '');
  const [coachIdOverride, setCoachIdOverride] = useState<string>(existingBlock?.coachIdOverride ?? '');

  const [bySubgroup, setBySubgroup] = useState<Record<string, CoachSubgroupBlockDetail>>(() => {
    const out: Record<string, CoachSubgroupBlockDetail> = {};
    const aps = group ? apparatusForCoachDiscipline(group.discipline) : (['FX', 'PH'] as Apparatus[]);
    (group?.subgroups ?? []).forEach((sg, idx) => {
      const prev = existingBlock?.bySubgroup?.[sg.id];
      out[sg.id] = prev
        ? { ...prev }
        : {
            kind: 'APPARATUS',
            activity: aps[idx % aps.length] ?? 'FX',
          };
    });
    return out;
  });

  const apparatusOptions = useMemo(
    () => (group ? apparatusForCoachDiscipline(group.discipline) : (['FX', 'PH', 'SR', 'VT', 'PB', 'HB'] as Apparatus[])),
    [group],
  );
  const prepCategories = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);

  // Prioritize prep plans tagged with this groupId
  const orderedPrepPlans = useMemo(() => {
    const active = state.prepPlans.filter((p) => !p.isArchived);
    return [...active].sort((a, b) => {
      const aMatch = group && a.groupIds?.includes(group.id) ? 0 : 1;
      const bMatch = group && b.groupIds?.includes(group.id) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.name.localeCompare(b.name);
    });
  }, [state.prepPlans, group]);

  const draftSignature = useMemo(
    () => ({
      groupId,
      scope,
      placeId,
      startTime,
      endTime,
      splitBySubgroup,
      kind,
      activity,
      prepPlanId,
      title,
      notes,
      coachIdOverride,
      bySubgroup,
    }),
    [groupId, scope, placeId, startTime, endTime, splitBySubgroup, kind, activity, prepPlanId, title, notes, coachIdOverride, bySubgroup],
  );
  const { dirty } = useUnsavedGuard(draftSignature);

  const save = () => {
    if (!group) return;
    const block: CoachPlannedBlock = {
      id: existingBlock?.id ?? uid(),
      kind: splitBySubgroup ? 'APPARATUS' : kind,
      startTime,
      endTime,
      minutes: computeBlockMinutes(startTime, endTime),
      ...(placeId ? { placeId } : {}),
      ...(coachIdOverride ? { coachIdOverride } : {}),
      splitBySubgroup: splitBySubgroup && group.subgroups.length > 0,
      activity,
      ...(kind === 'PREP' && prepPlanId ? { prepPlanId } : {}),
      ...(title.trim() ? { title: title.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(splitBySubgroup && group.subgroups.length > 0 ? { bySubgroup } : {}),
    };
    mutate((s) => upsertCoachBlockInDay(s, group, date, sessionId, block, scope));
    onClose();
  };

  const remove = () => {
    if (!group || !existingBlock || !sessionId) return;
    const prevSnapshot = state;
    mutate((s) => deleteCoachBlockFromDay(s, group, date, sessionId, existingBlock.id, scope));
    onClose();
    offerRemovalUndo(() => replaceState(prevSnapshot), { label: t.common.deleted });
  };

  const weekdayLabel = t.plan.weekdays[weekdayKeyOf(date)];

  return (
    <Modal
      title={existingBlock ? t.coach.schedule.editBlock : t.coach.schedule.addSlot}
      eyebrow={group?.name}
      tone={group?.tone ?? 'SR'}
      dockId={dockId}
      wide
      onClose={onClose}
      unsaved={{ dirty, onSave: save, canSave: Boolean(group) }}
      footer={(
        <div className="flex gap-2">
          {existingBlock && sessionId && (
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={remove} aria-label={t.common.delete}>
              <Trash2 size={16} />
            </button>
          )}
          <button type="button" className="kh-btn pressable flex-1" data-variant="solid" onClick={save} disabled={!group}>
            {t.common.save}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        {!initialGroupId && state.coachGroups.length > 1 && (
          <Field label={t.coach.groups.groupLabel}>
            <div className="flex flex-wrap gap-1.5">
              {state.coachGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  data-tone={g.tone}
                  aria-pressed={group?.id === g.id}
                  onClick={() => {
                    setGroupId(g.id);
                    if (g.defaultPlaceId) setPlaceId(g.defaultPlaceId);
                  }}
                  className="kh-chip pressable"
                >
                  {g.name}
                </button>
              ))}
            </div>
          </Field>
        )}

        <Field label={t.coach.schedule.scopeLabel}>
          <Segmented
            value={scope}
            onChange={setScope}
            label={t.coach.schedule.scopeLabel}
            options={[
              { value: 'DAY', label: t.coach.schedule.thisDayOnly },
              { value: 'RECURRING', label: `${t.coach.schedule.everyWeekday} ${weekdayLabel}` },
            ]}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label={t.coach.schedule.startTime}>
            <input
              type="time"
              className="kh-input tabular-nums"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </Field>
          <Field label={t.coach.schedule.endTime}>
            <input
              type="time"
              className="kh-input tabular-nums"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </Field>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[15, 30, 45, 60, 75].map((mins) => (
            <button
              key={mins}
              type="button"
              className="kh-chip pressable !min-h-7 !px-2.5 !text-xs tabular-nums"
              onClick={() => setEndTime(addMinutesToTime(startTime, mins))}
            >
              {mins}′
            </button>
          ))}
        </div>

        {state.coachPlaces.length > 0 && (
          <Field label={t.coach.settings.placeLabel}>
            <div className="flex flex-wrap gap-1.5">
              {state.coachPlaces.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-tone={p.tone ?? 'NEUTRAL'}
                  aria-pressed={placeId === p.id}
                  onClick={() => setPlaceId(placeId === p.id ? '' : p.id)}
                  className="kh-chip pressable"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </Field>
        )}

        {group && group.subgroups.length > 0 && (
          <Field label={t.coach.plan.subgroupMode}>
            <Segmented
              value={splitBySubgroup ? 'SPLIT' : 'SHARED'}
              onChange={(v) => setSplitBySubgroup(v === 'SPLIT')}
              label={t.coach.plan.subgroupMode}
              options={[
                { value: 'SHARED', label: t.coach.plan.shared },
                { value: 'SPLIT', label: t.coach.plan.splitBySubgroup },
              ]}
            />
          </Field>
        )}

        {!splitBySubgroup || !group || group.subgroups.length === 0 ? (
          <div className="kh-inner space-y-3 p-3">
            <Segmented
              value={kind}
              onChange={(k) => {
                setKind(k);
                setActivity(k === 'APPARATUS' ? apparatusOptions[0] : (prepCategories[0]?.id ?? 'conditioning'));
              }}
              label={t.coach.schedule.activityType}
              options={[
                { value: 'APPARATUS', label: t.coach.schedule.apparatus },
                { value: 'PREP', label: t.coach.nav.prep },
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
                    <ApparatusIcon apparatus={ap} size={14} />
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
                      className="kh-chip pressable"
                    >
                      {prepCategoryName(cat, lang)}
                    </button>
                  ))}
                </div>
                {orderedPrepPlans.length > 0 && (
                  <Field label={t.coach.plan.linkedPrepPlan}>
                    <select
                      className="kh-input"
                      value={prepPlanId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setPrepPlanId(id);
                        const plan = orderedPrepPlans.find((p) => p.id === id);
                        if (plan) {
                          setActivity(plan.categoryId);
                          if (!title) setTitle(plan.name);
                        }
                      }}
                    >
                      <option value="">{t.coach.plan.noneOptional}</option>
                      {orderedPrepPlans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.groupIds?.includes(group?.id ?? '') ? '★ ' : ''}{p.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
            )}

            <Field label={t.coach.plan.notesOptional}>
              <input
                type="text"
                className="kh-input"
                data-size="sm"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.coach.plan.notesPlaceholder}
              />
            </Field>

            {state.coachPeople.length > 0 && (
              <Field label={t.coach.plan.coachOverride}>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    className="kh-chip pressable !min-h-7 !text-xs"
                    aria-pressed={!coachIdOverride}
                    onClick={() => setCoachIdOverride('')}
                  >
                    {t.coach.plan.defaultCoach}
                  </button>
                  {state.coachPeople.map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      data-tone={person.tone}
                      className="kh-chip pressable !min-h-7 !text-xs"
                      aria-pressed={coachIdOverride === person.id}
                      onClick={() => setCoachIdOverride(person.id)}
                    >
                      {person.name}
                    </button>
                  ))}
                </div>
              </Field>
            )}
          </div>
        ) : (
          <div className={cn('grid gap-2.5', group.subgroups.length > 1 && 'sm:grid-cols-2')}>
            {group.subgroups.map((sg) => {
              const sub = bySubgroup[sg.id] ?? { kind: 'APPARATUS', activity: apparatusOptions[0] };
              const updateSub = (patch: Partial<CoachSubgroupBlockDetail>) =>
                setBySubgroup((prev) => ({ ...prev, [sg.id]: { ...sub, ...patch } }));
              return (
                <div key={sg.id} className="kh-inner space-y-2.5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-[0.06em]">{sg.name}</span>
                    <span className="kh-tag" data-tone={group.tone}>{sg.short}</span>
                  </div>
                  <Segmented
                    value={sub.kind}
                    onChange={(k) =>
                      updateSub({
                        kind: k,
                        activity: k === 'APPARATUS' ? apparatusOptions[0] : (prepCategories[0]?.id ?? 'conditioning'),
                        prepPlanId: undefined,
                      })
                    }
                    label={sg.name}
                    options={[
                      { value: 'APPARATUS', label: t.coach.schedule.apparatus },
                      { value: 'PREP', label: t.coach.nav.prep },
                    ]}
                  />
                  {sub.kind === 'APPARATUS' ? (
                    <div className="flex flex-wrap gap-1">
                      {apparatusOptions.map((ap) => (
                        <button
                          key={ap}
                          type="button"
                          data-tone={ap}
                          aria-pressed={sub.activity === ap}
                          onClick={() => updateSub({ activity: ap })}
                          className="kh-chip pressable !min-h-7 !px-2 !text-xs"
                        >
                          <ApparatusIcon apparatus={ap} size={13} />
                          <span>{code(ap)}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1">
                        {prepCategories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            data-tone={cat.tone}
                            aria-pressed={sub.activity === cat.id}
                            onClick={() => updateSub({ activity: cat.id })}
                            className="kh-chip pressable !min-h-7 !px-2 !text-xs"
                          >
                            {prepCategoryName(cat, lang)}
                          </button>
                        ))}
                      </div>
                      {orderedPrepPlans.length > 0 && (
                        <select
                          className="kh-input !min-h-8 !text-xs"
                          value={sub.prepPlanId ?? ''}
                          onChange={(e) => {
                            const id = e.target.value;
                            const plan = orderedPrepPlans.find((p) => p.id === id);
                            updateSub({
                              prepPlanId: id || undefined,
                              ...(plan ? { activity: plan.categoryId, title: plan.name } : {}),
                            });
                          }}
                        >
                          <option value="">{t.coach.plan.noneOptional}</option>
                          {orderedPrepPlans.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.groupIds?.includes(group.id) ? '★ ' : ''}{p.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                  <input
                    type="text"
                    className="kh-input !min-h-8 !text-xs"
                    value={sub.notes ?? ''}
                    onChange={(e) => updateSub({ notes: e.target.value })}
                    placeholder={t.coach.plan.notesPlaceholder}
                  />
                  {state.coachPeople.length > 0 && (
                    <select
                      className="kh-input !min-h-8 !text-xs"
                      value={sub.coachIdOverride ?? ''}
                      onChange={(e) => updateSub({ coachIdOverride: e.target.value || undefined })}
                      aria-label={t.coach.plan.coachOverride}
                    >
                      <option value="">{t.coach.plan.defaultCoach}</option>
                      {state.coachPeople.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
