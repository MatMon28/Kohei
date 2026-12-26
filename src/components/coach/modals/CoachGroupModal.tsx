import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { deleteCoachGroup, upsertCoachAthlete, upsertCoachGroup } from '../../../context/actions';
import { restoreCoachGroupBundle, snapshotCoachGroupDelete } from '../../../context/coachUndoActions';
import { COACH_TONES } from '../../../data/coachDefaults';
import type { CoachAthlete, CoachDiscipline, CoachGroup, CoachSubgroup, PrepTone, WeekdayKey } from '../../../types';
import { uid } from '../../../utils/ids';
import { WEEKDAYS_MON_FIRST } from '../../../utils/planning';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { ColorSwatchPicker } from '../../common/ColorSwatchPicker';
import { ChipChoice, ChipMulti, Field, Segmented } from '../../common/Controls';
import { TimePickerField } from '../../common/DateTimeFields';
import { Modal } from '../../common/Modal';
import { CoachCategoryPicker } from './CoachCategoryPicker';
import { AdvancedDisclosure } from './CoachModalParts';

function deriveAthleteDiscipline(
  groupIds: string[],
  groupMap: Map<string, CoachGroup>,
  fallback: CoachAthlete['discipline'],
): CoachAthlete['discipline'] {
  for (const gid of groupIds) {
    const g = groupMap.get(gid);
    if (g && (g.discipline === 'MAG' || g.discipline === 'WAG')) return g.discipline;
  }
  return fallback;
}

export function CoachGroupModal({
  groupId,
  dockId,
  onClose,
}: {
  groupId?: string;
  dockId?: string;
  onClose: () => void;
}) {
  const { state, mutate, confirm, t } = useApp();
  const existing = groupId ? state.coachGroups.find((g) => g.id === groupId) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [discipline, setDiscipline] = useState<CoachDiscipline>(existing?.discipline ?? 'MAG');
  const [tone, setTone] = useState<PrepTone>(existing?.tone ?? 'FX');
  const [categoryIds, setCategoryIds] = useState<string[]>(existing?.categoryIds ?? []);
  const [trainingDays, setTrainingDays] = useState<WeekdayKey[]>(existing?.trainingDays ?? ['mon', 'wed', 'fri']);
  const [startTime, setStartTime] = useState(existing?.startTime ?? '16:00');
  const [endTime, setEndTime] = useState(existing?.endTime ?? '18:30');
  const [defaultPlaceId, setDefaultPlaceId] = useState(existing?.defaultPlaceId ?? state.coachPlaces[0]?.id ?? '');
  const [coachIds, setCoachIds] = useState<string[]>(existing?.coachIds ?? []);
  const [subgroups, setSubgroups] = useState<CoachSubgroup[]>(() =>
    existing?.subgroups.map((sg) => ({ ...sg })) ?? [],
  );

  // Track athlete membership & subgroup assignment locally until Save
  const [memberSubgroup, setMemberSubgroup] = useState<Record<string, string | undefined>>(() => {
    const map: Record<string, string | undefined> = {};
    if (!existing) return map;
    for (const ath of state.coachAthletes) {
      if (ath.groupIds.includes(existing.id)) {
        map[ath.id] = ath.subgroupByGroup[existing.id];
      }
    }
    return map;
  });

  const [newSubName, setNewSubName] = useState('');
  const [newAthleteName, setNewAthleteName] = useState('');
  const [pendingAthletes, setPendingAthletes] = useState<Array<{ id: string; name: string }>>([]);

  const addInlineAthlete = () => {
    const trimmed = newAthleteName.trim();
    if (!trimmed) return;
    const newId = uid();
    setPendingAthletes((prev) => [...prev, { id: newId, name: trimmed }]);
    setMemberSubgroup((prev) => ({ ...prev, [newId]: undefined }));
    setNewAthleteName('');
  };

  const draft = useMemo(
    () => ({ name, discipline, tone, categoryIds, trainingDays, startTime, endTime, defaultPlaceId, coachIds, subgroups, memberSubgroup, pendingAthletes }),
    [name, discipline, tone, categoryIds, trainingDays, startTime, endTime, defaultPlaceId, coachIds, subgroups, memberSubgroup, pendingAthletes],
  );
  const { dirty } = useUnsavedGuard(draft);

  const save = () => {
    if (!name.trim()) return;
    const now = new Date().toISOString();
    const id = existing?.id ?? uid();
    const nextGroup: CoachGroup = {
      id,
      name: name.trim(),
      discipline,
      categoryIds,
      tone,
      coachIds,
      ...(defaultPlaceId ? { defaultPlaceId } : {}),
      trainingDays,
      startTime,
      endTime,
      subgroups: subgroups.filter((sg) => sg.name.trim()).map((sg) => ({
        ...sg,
        name: sg.name.trim(),
        short: sg.short.trim() || sg.name.trim().slice(0, 2).toUpperCase(),
      })),
      updatedAt: now,
    };

    mutate((s) => {
      let next = upsertCoachGroup(s, nextGroup);
      // Create brand-new inline athletes first
      for (const pending of pendingAthletes) {
        const isMember = Object.prototype.hasOwnProperty.call(memberSubgroup, pending.id);
        const created: CoachAthlete = {
          id: pending.id,
          name: pending.name,
          discipline: nextGroup.discipline === 'BOTH' ? 'MAG' : nextGroup.discipline,
          groupIds: isMember ? [id] : [],
          subgroupByGroup: isMember && memberSubgroup[pending.id] ? { [id]: memberSubgroup[pending.id] } : {},
          skillsToLearn: [],
          notes: '',
          updatedAt: now,
        };
        next = upsertCoachAthlete(next, created);
      }
      const nextGroupMap = new Map(next.coachGroups.map((g) => [g.id, g]));
      for (const ath of s.coachAthletes) {
        const shouldBeMember = Object.prototype.hasOwnProperty.call(memberSubgroup, ath.id);
        const wasMember = ath.groupIds.includes(id);
        const nextSub = memberSubgroup[ath.id];
        if (shouldBeMember) {
          const nextGroupIds = wasMember ? ath.groupIds : [...ath.groupIds, id];
          const nextSubMap = { ...ath.subgroupByGroup, [id]: nextSub };
          next = upsertCoachAthlete(next, {
            ...ath,
            discipline: deriveAthleteDiscipline(nextGroupIds, nextGroupMap, ath.discipline),
            groupIds: nextGroupIds,
            subgroupByGroup: nextSubMap,
            updatedAt: now,
          });
        } else if (wasMember) {
          const nextGroupIds = ath.groupIds.filter((gid) => gid !== id);
          const nextSubMap = { ...ath.subgroupByGroup };
          delete nextSubMap[id];
          next = upsertCoachAthlete(next, {
            ...ath,
            discipline: deriveAthleteDiscipline(nextGroupIds, nextGroupMap, ath.discipline),
            groupIds: nextGroupIds,
            subgroupByGroup: nextSubMap,
            updatedAt: now,
          });
        }
      }
      return next;
    });
    onClose();
  };

  const remove = async () => {
    if (!existing) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: existing.name, danger: true }))) return;
    const snap = snapshotCoachGroupDelete(state, existing.id);
    mutate((s) => deleteCoachGroup(s, existing.id));
    onClose();
    if (snap) {
      offerRemovalUndo(() => mutate((s) => restoreCoachGroupBundle(s, snap)), { label: t.common.deleted });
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

  return (
    <Modal
      title={existing ? t.coach.groups.editGroup : t.coach.groups.createGroup}
      tone={tone}
      dockId={dockId}
      wide
      onClose={onClose}
      unsaved={{ dirty, onSave: save, canSave: Boolean(name.trim()) }}
      footer={(
        <div className="flex gap-2">
          {existing && (
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}>
              <Trash2 size={16} />
            </button>
          )}
          <button type="button" className="kh-btn pressable flex-1" data-variant="tone" data-tone={tone} disabled={!name.trim()} onClick={save}>
            {t.common.save}
          </button>
        </div>
      )}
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
          <ColorSwatchPicker tones={COACH_TONES} value={tone} onChange={setTone} ariaLabel={t.coach.groups.toneLabel} />
        </Field>

        <Field label={t.coach.groups.trainingDays}>
          <ChipMulti
            values={trainingDays}
            onChange={setTrainingDays}
            label={t.coach.groups.trainingDays}
            options={WEEKDAYS_MON_FIRST.map((wd) => ({ value: wd, label: t.plan.weekdaysShort[wd] }))}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label={t.coach.schedule.startTime}>
            <TimePickerField value={startTime} onChange={setStartTime} label={t.coach.schedule.startTime} tone={tone} />
          </Field>
          <Field label={t.coach.schedule.endTime}>
            <TimePickerField value={endTime} onChange={setEndTime} label={t.coach.schedule.endTime} tone={tone} />
          </Field>
        </div>

        {/* Athletes Membership + Quick Inline Creation */}
        <Field label={t.coach.groups.athletes}>
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                className="kh-input !min-h-9 flex-1 !text-xs"
                value={newAthleteName}
                onChange={(e) => setNewAthleteName(e.target.value)}
                placeholder={t.coach.athletes.addAthletePlaceholder}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addInlineAthlete(); } }}
              />
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                data-variant="solid"
                disabled={!newAthleteName.trim()}
                onClick={addInlineAthlete}
              >
                <Plus size={14} /> {t.common.add}
              </button>
            </div>

            {(state.coachAthletes.length > 0 || pendingAthletes.length > 0) && (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {[...pendingAthletes.map((p) => ({ id: p.id, name: p.name })), ...state.coachAthletes].map((ath) => {
                  const isMember = Object.prototype.hasOwnProperty.call(memberSubgroup, ath.id);
                  return (
                    <div key={ath.id} className="kh-inner flex items-center justify-between gap-2 px-2.5 py-2">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        onClick={() =>
                          setMemberSubgroup((prev) => {
                            const next = { ...prev };
                            if (isMember) delete next[ath.id];
                            else next[ath.id] = undefined;
                            return next;
                          })
                        }
                      >
                        <span className="kh-tag flex-none" data-tone={isMember ? 'OK' : 'NEUTRAL'}>
                          {isMember ? '✓' : '+'}
                        </span>
                        <span className="truncate text-xs font-extrabold">{ath.name}</span>
                      </button>
                      {isMember && subgroups.length > 0 && (
                        <ChipChoice
                          compact
                          value={memberSubgroup[ath.id]}
                          onChange={(sgId) => setMemberSubgroup((prev) => ({ ...prev, [ath.id]: sgId }))}
                          label={t.coach.groups.subgroupsTitle}
                          tone={tone}
                          options={subgroups.map((sg) => ({ value: sg.id, label: sg.short || sg.name }))}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Field>

        {/* Collapsible Advanced Options */}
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
                options={state.coachPeople.map((p) => ({ value: p.id, label: p.name, tone: p.tone }))}
              />
            </Field>
          )}

          <Field label={t.coach.groups.subgroupsTitle} hint={t.coach.groups.subgroupsHint}>
            <div className="space-y-2">
              {subgroups.map((sg, idx) => (
                <div key={sg.id} className="kh-inner flex flex-wrap items-center gap-2 p-2">
                  <input
                    type="text"
                    className="kh-input !min-h-8 flex-1 !text-xs"
                    value={sg.name}
                    onChange={(e) =>
                      setSubgroups((list) => list.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)))
                    }
                    placeholder={t.coach.groups.subgroupNamePlaceholder}
                  />
                  <input
                    type="text"
                    className="kh-input !min-h-8 w-14 text-center !text-xs"
                    value={sg.short}
                    maxLength={4}
                    onChange={(e) =>
                      setSubgroups((list) => list.map((item, i) => (i === idx ? { ...item, short: e.target.value } : item)))
                    }
                    aria-label={t.coach.groups.shortCodeLabel}
                  />
                  {state.coachPeople.length > 0 && (
                    <ChipChoice
                      compact
                      value={sg.defaultCoachId}
                      onChange={(cid) =>
                        setSubgroups((list) => list.map((item, i) => (i === idx ? { ...item, defaultCoachId: cid } : item)))
                      }
                      label={t.coach.plan.coachOverride}
                      options={state.coachPeople.map((p) => ({ value: p.id, label: p.name, tone: p.tone }))}
                    />
                  )}
                  <button
                    type="button"
                    className="kh-mini-btn pressable !size-7"
                    onClick={() => setSubgroups((list) => list.filter((_, i) => i !== idx))}
                    aria-label={t.common.remove}
                    title={t.common.remove}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <input
                  type="text"
                  className="kh-input !min-h-9 flex-1 !text-xs"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  placeholder={t.coach.groups.subgroupNamePlaceholder}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSubgroup(); } }}
                />
                <button type="button" className="kh-btn pressable" data-size="sm" onClick={addSubgroup} disabled={!newSubName.trim()}>
                  <Plus size={14} /> {t.common.add}
                </button>
              </div>
            </div>
          </Field>
        </AdvancedDisclosure>
      </div>
    </Modal>
  );
}
