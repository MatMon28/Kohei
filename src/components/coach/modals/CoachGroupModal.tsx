import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { useApp } from '../../../context/AppContext';
import { deleteCoachGroup, upsertCoachGroup } from '../../../context/actions';
import { restoreCoachGroupBundle, snapshotCoachGroupDelete } from '../../../context/coachUndoActions';
import { COACH_TONES } from '../../../data/coachDefaults';
import type {
  CoachDiscipline,
  CoachGroup,
  CoachGroupDaySession,
  CoachSubgroup,
  PrepTone,
  WeekdayKey,
} from '../../../types';
import {
  groupScheduleChanged,
  syncGroupScheduleToRecurringPlans,
} from '../../../utils/coachGroups';
import { uid } from '../../../utils/ids';
import { orderedWeekdays } from '../../../utils/planning';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { ColorSwatchPicker } from '../../common/ColorSwatchPicker';
import { ChipChoice, ChipMulti, Field, Segmented } from '../../common/Controls';
import { TimePickerField } from '../../common/DateTimeFields';
import { Modal } from '../../common/Modal';
import { CoachCategoryPicker } from './CoachCategoryPicker';
import { CoachGroupScheduleEditor } from './CoachGroupScheduleEditor';
import { AdvancedDisclosure } from './CoachModalParts';

function cloneDaySchedules(
  source?: Partial<Record<WeekdayKey, CoachGroupDaySession[]>>,
): Partial<Record<WeekdayKey, CoachGroupDaySession[]>> {
  const out: Partial<Record<WeekdayKey, CoachGroupDaySession[]>> = {};
  if (!source) return out;
  for (const [wd, list] of Object.entries(source)) {
    if (Array.isArray(list) && list.length > 0) {
      out[wd as WeekdayKey] = list.map((slot) => ({ ...slot }));
    }
  }
  return out;
}

function pruneDaySchedules(
  raw: Partial<Record<WeekdayKey, CoachGroupDaySession[]>>,
  trainingDays: WeekdayKey[],
): Partial<Record<WeekdayKey, CoachGroupDaySession[]>> | undefined {
  const out: Partial<Record<WeekdayKey, CoachGroupDaySession[]>> = {};
  let count = 0;
  for (const wd of trainingDays) {
    const list = raw[wd];
    if (!list || list.length === 0) continue;
    out[wd] = list.map((slot) => {
      const trimmedName = slot.name?.trim();
      return {
        id: slot.id || uid(),
        startTime: slot.startTime,
        endTime: slot.endTime,
        ...(trimmedName ? { name: trimmedName } : {}),
      };
    });
    count += 1;
  }
  return count > 0 ? out : undefined;
}

export function CoachGroupModal({
  groupId,
  dockId,
  onClose,
}: {
  groupId?: string;
  dockId?: string;
  onClose: () => void;
}): ReactElement {
  const { state, mutate, confirm, t } = useApp();
  const existing = groupId ? state.coachGroups.find((g) => g.id === groupId) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [discipline, setDiscipline] = useState<CoachDiscipline>(existing?.discipline ?? 'MAG');
  const [tone, setTone] = useState<PrepTone>(existing?.tone ?? 'FX');
  const [categoryIds, setCategoryIds] = useState<string[]>(existing?.categoryIds ?? []);
  const [trainingDays, setTrainingDays] = useState<WeekdayKey[]>(
    existing?.trainingDays ?? ['mon', 'wed', 'fri'],
  );
  const [startTime, setStartTime] = useState(existing?.startTime ?? '16:00');
  const [endTime, setEndTime] = useState(existing?.endTime ?? '18:30');
  const [daySchedules, setDaySchedules] = useState<
    Partial<Record<WeekdayKey, CoachGroupDaySession[]>>
  >(() => cloneDaySchedules(existing?.daySchedules));
  const [defaultPlaceId, setDefaultPlaceId] = useState(
    existing?.defaultPlaceId ?? state.coachPlaces[0]?.id ?? '',
  );
  const [coachIds, setCoachIds] = useState<string[]>(existing?.coachIds ?? []);
  const [subgroups, setSubgroups] = useState<CoachSubgroup[]>(() =>
    existing?.subgroups.map((sg) => ({ ...sg })) ?? [],
  );
  const [newSubName, setNewSubName] = useState('');
  const [pendingGroup, setPendingGroup] = useState<CoachGroup | null>(null);

  const hasActiveRecurring = Boolean(
    existing && state.coachRecurringPlans.some((rp) => rp.groupId === existing.id),
  );

  const draft = useMemo(
    () => ({
      name,
      discipline,
      tone,
      categoryIds,
      trainingDays,
      startTime,
      endTime,
      daySchedules,
      defaultPlaceId,
      coachIds,
      subgroups,
    }),
    [
      name,
      discipline,
      tone,
      categoryIds,
      trainingDays,
      startTime,
      endTime,
      daySchedules,
      defaultPlaceId,
      coachIds,
      subgroups,
    ],
  );
  const { dirty } = useUnsavedGuard(draft);

  const buildNextGroup = (): CoachGroup => {
    const now = new Date().toISOString();
    const prunedSchedules = pruneDaySchedules(daySchedules, trainingDays);
    return {
      id: existing?.id ?? uid(),
      name: name.trim(),
      discipline,
      categoryIds,
      tone,
      coachIds,
      ...(defaultPlaceId ? { defaultPlaceId } : {}),
      trainingDays,
      startTime,
      endTime,
      ...(prunedSchedules ? { daySchedules: prunedSchedules } : {}),
      ...(existing?.athleteOrder ? { athleteOrder: existing.athleteOrder } : {}),
      ...(existing?.archived !== undefined ? { archived: existing.archived } : {}),
      ...(existing?.archivedAt ? { archivedAt: existing.archivedAt } : {}),
      ...(existing?.isTemporary !== undefined ? { isTemporary: existing.isTemporary } : {}),
      subgroups: subgroups
        .filter((sg) => sg.name.trim())
        .map((sg) => ({
          ...sg,
          name: sg.name.trim(),
          short: sg.short.trim() || sg.name.trim().slice(0, 2).toUpperCase(),
        })),
      updatedAt: now,
    };
  };

  const commitSave = (nextGroup: CoachGroup, syncRecurring: boolean) => {
    mutate((s) => {
      let next = upsertCoachGroup(s, nextGroup);
      if (syncRecurring && existing) {
        next = syncGroupScheduleToRecurringPlans(next, existing, nextGroup);
      }
      return next;
    });
    setPendingGroup(null);
    onClose();
  };

  const save = () => {
    if (!name.trim()) return;
    const nextGroup = buildNextGroup();
    if (existing && hasActiveRecurring && groupScheduleChanged(existing, nextGroup)) {
      setPendingGroup(nextGroup);
      return;
    }
    commitSave(nextGroup, false);
  };

  const remove = async () => {
    if (!existing) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: existing.name, danger: true }))) {
      return;
    }
    const snap = snapshotCoachGroupDelete(state, existing.id);
    mutate((s) => deleteCoachGroup(s, existing.id));
    onClose();
    if (snap) {
      offerRemovalUndo(() => mutate((s) => restoreCoachGroupBundle(s, snap)), {
        label: t.common.deleted,
      });
    }
  };

  const addSubgroup = () => {
    const trimmed = newSubName.trim();
    if (!trimmed) return;
    setSubgroups((prev) => [
      ...prev,
      { id: uid(), name: trimmed, short: trimmed.slice(0, 2).toUpperCase() },
    ]);
    setNewSubName('');
  };

  const weekdayOptions = orderedWeekdays(state.settings.weekStartsOnMonday).map((wd) => ({
    value: wd,
    label: t.plan.weekdaysShort[wd],
  }));

  return (
    <>
      <Modal
        title={existing ? t.coach.groups.editGroup : t.coach.groups.createGroup}
        tone={tone}
        dockId={dockId}
        wide
        onClose={onClose}
        unsaved={{ dirty, onSave: save, canSave: Boolean(name.trim()) }}
        footer={
          <div className="flex gap-2">
            {existing && (
              <button
                type="button"
                className="kh-btn pressable"
                data-variant="danger"
                onClick={() => void remove()}
                aria-label={t.common.delete}
                title={t.common.delete}
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="kh-btn pressable flex-1"
              data-variant="tone"
              data-tone={tone}
              disabled={!name.trim()}
              onClick={save}
            >
              {t.common.save}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label={t.coach.groups.groupName}>
            <input
              type="text"
              className="kh-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.coach.groups.groupNamePlaceholder}
              autoFocus={!existing}
            />
          </Field>

          <Field label={t.discipline.title}>
            <Segmented
              value={discipline}
              onChange={setDiscipline}
              label={t.discipline.title}
              options={[
                { value: 'MAG', label: t.discipline.MAG },
                { value: 'WAG', label: t.discipline.WAG },
                { value: 'BOTH', label: t.coach.groups.bothDisciplines },
              ]}
            />
          </Field>

          <Field label={t.coach.groups.toneLabel}>
            <ColorSwatchPicker
              tones={COACH_TONES}
              value={tone}
              onChange={setTone}
              ariaLabel={t.coach.groups.toneLabel}
            />
          </Field>

          <Field label={t.coach.groups.trainingDays}>
            <ChipMulti
              values={trainingDays}
              onChange={setTrainingDays}
              label={t.coach.groups.trainingDays}
              options={weekdayOptions}
            />
          </Field>

          <div className="space-y-2.5">
            <Field label={t.coach.groups.trainingTime}>
              <div className="grid grid-cols-2 gap-2.5">
                <TimePickerField
                  value={startTime}
                  onChange={setStartTime}
                  label={t.coach.schedule.startTime}
                  tone={tone}
                />
                <TimePickerField
                  value={endTime}
                  onChange={setEndTime}
                  label={t.coach.schedule.endTime}
                  tone={tone}
                />
              </div>
            </Field>

            <CoachGroupScheduleEditor
              trainingDays={trainingDays}
              defaultStartTime={startTime}
              defaultEndTime={endTime}
              daySchedules={daySchedules}
              tone={tone}
              onChange={setDaySchedules}
            />
          </div>

          <Field label={t.coach.groups.subgroupsTitle} hint={t.coach.groups.subgroupsHint}>
            <div className="space-y-2">
              {subgroups.map((sg, idx) => (
                <div key={sg.id} className="kh-inner flex flex-wrap items-center gap-2 p-2">
                  <input
                    type="text"
                    className="kh-input flex-1"
                    data-size="sm"
                    value={sg.name}
                    onChange={(e) =>
                      setSubgroups((list) =>
                        list.map((item, i) =>
                          i === idx ? { ...item, name: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder={t.coach.groups.subgroupNamePlaceholder}
                    aria-label={t.coach.groups.subgroupNamePlaceholder}
                  />
                  <input
                    type="text"
                    className="kh-input w-14 text-center"
                    data-size="sm"
                    value={sg.short}
                    maxLength={4}
                    onChange={(e) =>
                      setSubgroups((list) =>
                        list.map((item, i) =>
                          i === idx ? { ...item, short: e.target.value } : item,
                        ),
                      )
                    }
                    aria-label={t.coach.groups.shortCodeLabel}
                  />
                  {state.coachPeople.length > 0 && (
                    <ChipChoice
                      compact
                      value={sg.defaultCoachId}
                      onChange={(cid) =>
                        setSubgroups((list) =>
                          list.map((item, i) =>
                            i === idx ? { ...item, defaultCoachId: cid } : item,
                          ),
                        )
                      }
                      label={t.coach.plan.coachOverride}
                      options={state.coachPeople.map((p) => ({
                        value: p.id,
                        label: p.name,
                        tone: p.tone,
                      }))}
                    />
                  )}
                  <button
                    type="button"
                    className="kh-mini-btn pressable flex-none"
                    onClick={() => setSubgroups((list) => list.filter((_, i) => i !== idx))}
                    aria-label={t.common.remove}
                    title={t.common.remove}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <input
                  type="text"
                  className="kh-input flex-1"
                  data-size="sm"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  placeholder={t.coach.groups.subgroupNamePlaceholder}
                  aria-label={t.coach.groups.subgroupNamePlaceholder}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSubgroup();
                    }
                  }}
                />
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  onClick={addSubgroup}
                  disabled={!newSubName.trim()}
                >
                  <Plus size={14} aria-hidden="true" /> {t.common.add}
                </button>
              </div>
            </div>
          </Field>

          <AdvancedDisclosure label={t.common.advancedOptions}>
            <CoachCategoryPicker mode="multi" values={categoryIds} onChange={setCategoryIds} />

            {state.coachPlaces.length > 0 && (
              <Field label={t.coach.groups.defaultPlace}>
                <div className="flex flex-wrap gap-1.5">
                  {state.coachPlaces.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      data-tone={p.tone ?? 'NEUTRAL'}
                      aria-pressed={defaultPlaceId === p.id}
                      onClick={() => setDefaultPlaceId(defaultPlaceId === p.id ? '' : p.id)}
                      className="kh-chip pressable"
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </Field>
            )}

            {state.coachPeople.length > 0 && (
              <Field label={t.coach.groups.coachesSubtab}>
                <ChipMulti
                  values={coachIds}
                  onChange={setCoachIds}
                  label={t.coach.groups.coachesSubtab}
                  options={state.coachPeople.map((p) => ({
                    value: p.id,
                    label: p.name,
                    tone: p.tone,
                  }))}
                />
              </Field>
            )}
          </AdvancedDisclosure>
        </div>
      </Modal>

      {pendingGroup && (
        <Modal
          title={t.coach.groups.syncRecurringTitle}
          tone={tone}
          fitContent
          onClose={() => setPendingGroup(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-muted">{t.coach.groups.syncRecurringMsg}</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                className="kh-btn pressable w-full"
                onClick={() => commitSave(pendingGroup, false)}
              >
                {t.coach.groups.syncRecurringOnlyGroup}
              </button>
              <button
                type="button"
                className="kh-btn pressable w-full"
                data-variant="tone"
                data-tone={tone}
                onClick={() => commitSave(pendingGroup, true)}
              >
                {t.coach.groups.syncRecurringUpdateBoth}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
