import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { deleteCoachGroup, upsertCoachAthlete, upsertCoachGroup } from '../../../context/actions';
import { COACH_TONES } from '../../../data/coachDefaults';
import type { CoachDiscipline, CoachGroup, CoachSubgroup, PrepTone, WeekdayKey } from '../../../types';
import { uid } from '../../../utils/ids';
import { WEEKDAYS_MON_FIRST } from '../../../utils/planning';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { ChipMulti, Field, Segmented } from '../../common/Controls';
import { Modal } from '../../common/Modal';

export function CoachGroupModal({
  groupId,
  dockId,
  onClose,
}: {
  groupId?: string;
  dockId?: string;
  onClose: () => void;
}) {
  const { state, mutate, replaceState, confirm, t } = useApp();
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

  const draft = useMemo(
    () => ({ name, discipline, tone, categoryIds, trainingDays, startTime, endTime, defaultPlaceId, coachIds, subgroups, memberSubgroup }),
    [name, discipline, tone, categoryIds, trainingDays, startTime, endTime, defaultPlaceId, coachIds, subgroups, memberSubgroup],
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
      for (const ath of next.coachAthletes) {
        const shouldBeMember = Object.prototype.hasOwnProperty.call(memberSubgroup, ath.id);
        const wasMember = ath.groupIds.includes(id);
        const nextSub = memberSubgroup[ath.id];
        if (shouldBeMember) {
          const nextGroupIds = wasMember ? ath.groupIds : [...ath.groupIds, id];
          const nextSubMap = { ...ath.subgroupByGroup, [id]: nextSub };
          next = upsertCoachAthlete(next, {
            ...ath,
            groupIds: nextGroupIds,
            subgroupByGroup: nextSubMap,
            updatedAt: now,
          });
        } else if (wasMember) {
          const nextSubMap = { ...ath.subgroupByGroup };
          delete nextSubMap[id];
          next = upsertCoachAthlete(next, {
            ...ath,
            groupIds: ath.groupIds.filter((gid) => gid !== id),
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
    const snap = state;
    mutate((s) => deleteCoachGroup(s, existing.id));
    onClose();
    offerRemovalUndo(() => replaceState(snap), { label: t.common.deleted });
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
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={() => void remove()} aria-label={t.common.delete}>
              <Trash2 size={16} />
            </button>
          )}
          <button type="button" className="kh-btn pressable flex-1" data-variant="solid" disabled={!name.trim()} onClick={save}>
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
          <div className="flex flex-wrap gap-1.5">
            {COACH_TONES.map((tn) => (
              <button
                key={tn}
                type="button"
                data-tone={tn}
                aria-pressed={tone === tn}
                onClick={() => setTone(tn)}
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
              >
                {tn}
              </button>
            ))}
          </div>
        </Field>

        {state.coachCategories.length > 0 && (
          <Field label={t.category.title}>
            <ChipMulti
              values={categoryIds}
              onChange={setCategoryIds}
              label={t.category.title}
              options={state.coachCategories.map((c) => ({ value: c.id, label: c.name }))}
            />
          </Field>
        )}

        <Field label={t.coach.groups.trainingDays}>
          <ChipMulti
            values={trainingDays}
            onChange={setTrainingDays}
            label={t.coach.groups.trainingDays}
            options={WEEKDAYS_MON_FIRST.map((wd) => ({ value: wd, label: t.plan.weekdays[wd].slice(0, 3) }))}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label={t.coach.schedule.startTime}>
            <input type="time" className="kh-input tabular-nums" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </Field>
          <Field label={t.coach.schedule.endTime}>
            <input type="time" className="kh-input tabular-nums" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </Field>
        </div>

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

        {/* Subgroups (can be created with or without assigned athletes) */}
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
                  aria-label="Short"
                />
                {state.coachPeople.length > 0 && (
                  <select
                    className="kh-input !min-h-8 w-32 !text-xs"
                    value={sg.defaultCoachId ?? ''}
                    onChange={(e) =>
                      setSubgroups((list) =>
                        list.map((item, i) => (i === idx ? { ...item, defaultCoachId: e.target.value || undefined } : item)),
                      )
                    }
                  >
                    <option value="">{t.coach.plan.defaultCoach}</option>
                    {state.coachPeople.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-7 !text-fail-accent"
                  onClick={() => setSubgroups((list) => list.filter((_, i) => i !== idx))}
                  aria-label={t.common.remove}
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

        {/* Athletes Membership & Subgroup Assignment */}
        {state.coachAthletes.length > 0 && (
          <Field label={t.coach.groups.athletes}>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {state.coachAthletes.map((ath) => {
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
                      <select
                        className="kh-input !min-h-7 w-28 !text-[11px]"
                        value={memberSubgroup[ath.id] ?? ''}
                        onChange={(e) =>
                          setMemberSubgroup((prev) => ({ ...prev, [ath.id]: e.target.value || undefined }))
                        }
                      >
                        <option value="">{t.coach.groups.unassignedSubgroup}</option>
                        {subgroups.map((sg) => (
                          <option key={sg.id} value={sg.id}>{sg.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </Field>
        )}
      </div>
    </Modal>
  );
}
