import { CheckCircle2, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import {
  archiveCoachInjury,
  deleteCoachAthlete,
  formatInjuryLabel,
  unarchiveCoachInjury,
  upsertCoachAthlete,
} from '../../../context/actions';
import { restoreCoachAthleteBundle, snapshotCoachAthleteDelete } from '../../../context/coachUndoActions';
import { deleteTrackBinaries } from '../../../storage/audioStore';
import { apparatusForCoachDiscipline, DISCIPLINE_APPARATUS, LEARNING_STATUSES, STATUS_TONE } from '../../../data/apparatus';
import type { Apparatus, AttendanceStatus, CoachAthlete, CoachAthleteSkill, Discipline, LearningStatus } from '../../../types';
import { isGroupArchived } from '../../../utils/coachGroups';
import { resolveEffectiveGroupDay } from '../../../utils/coachSchedule';
import { formatDay, shiftDay, timeOf, todayKey } from '../../../utils/dates';
import { uid } from '../../../utils/ids';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { BodyPartIcon } from '../../common/BodyPartIcon';
import { ChipChoice, ChipMulti, Field } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { SwipeTabs } from '../../common/SwipeTabs';
import { EmptyHint } from '../../common/Tile';
import { CoachCategoryPicker } from './CoachCategoryPicker';

type AthleteTab = 'attendance' | 'injuries' | 'skills' | 'notes';

export function AthleteProfileModal({
  athleteId,
  initialTab = 'attendance',
  defaultGroupId,
  dockId,
  onClose,
}: {
  athleteId?: string;
  initialTab?: AthleteTab;
  defaultGroupId?: string;
  dockId?: string;
  onClose: () => void;
}) {
  const { state, mutate, openModal, confirm, lang, code, apparatusName, t } = useApp();
  const existing = athleteId ? state.coachAthletes.find((a) => a.id === athleteId) : undefined;

  const [tab, setTab] = useState<AthleteTab>(initialTab);
  const [name, setName] = useState(existing?.name ?? '');
  const [categoryId, setCategoryId] = useState<string>(existing?.categoryId ?? '');
  const [groupIds, setGroupIds] = useState<string[]>(
    existing?.groupIds ?? (defaultGroupId ? [defaultGroupId] : []),
  );
  const [subgroupByGroup, setSubgroupByGroup] = useState<Record<string, string | undefined>>(
    existing?.subgroupByGroup ?? {},
  );
  const [skillsToLearn, setSkillsToLearn] = useState<CoachAthleteSkill[]>(
    existing?.skillsToLearn.map((sk) => ({ ...sk })) ?? [],
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const selectableGroups = useMemo(
    () =>
      state.coachGroups.filter(
        (g) => !g.isTemporary && (!isGroupArchived(g) || groupIds.includes(g.id)),
      ),
    [state.coachGroups, groupIds],
  );

  const derivedDiscipline = useMemo<Discipline>(() => {
    for (const gid of groupIds) {
      const g = state.coachGroups.find((item) => item.id === gid);
      if (g && (g.discipline === 'MAG' || g.discipline === 'WAG')) return g.discipline;
    }
    return existing?.discipline ?? 'MAG';
  }, [groupIds, state.coachGroups, existing?.discipline]);

  const skillApparatusOptions = useMemo<Apparatus[]>(() => {
    let hasBoth = false;
    let hasMag = false;
    let hasWag = false;
    for (const gid of groupIds) {
      const g = state.coachGroups.find((item) => item.id === gid);
      if (!g) continue;
      if (g.discipline === 'BOTH') hasBoth = true;
      else if (g.discipline === 'MAG') hasMag = true;
      else if (g.discipline === 'WAG') hasWag = true;
    }
    if (hasBoth || (hasMag && hasWag)) return apparatusForCoachDiscipline('BOTH');
    return DISCIPLINE_APPARATUS[derivedDiscipline];
  }, [groupIds, state.coachGroups, derivedDiscipline]);

  // New skill inline form
  const [newSkillAp, setNewSkillAp] = useState<Apparatus>(() => skillApparatusOptions[0]);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillStatus, setNewSkillStatus] = useState<LearningStatus>('LEARNING');
  const effectiveSkillAp = skillApparatusOptions.includes(newSkillAp) ? newSkillAp : skillApparatusOptions[0];

  const draft = useMemo(
    () => ({ name, categoryId, groupIds, subgroupByGroup, skillsToLearn, notes }),
    [name, categoryId, groupIds, subgroupByGroup, skillsToLearn, notes],
  );
  const { dirty } = useUnsavedGuard(draft);

  const save = () => {
    if (!name.trim()) return;
    const next: CoachAthlete = {
      id: existing?.id ?? uid(),
      name: name.trim(),
      discipline: derivedDiscipline,
      ...(categoryId ? { categoryId } : {}),
      groupIds,
      subgroupByGroup,
      skillsToLearn,
      notes,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertCoachAthlete(s, next));
    onClose();
  };

  const removeAthlete = async () => {
    if (!existing) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: existing.name, danger: true }))) return;
    const snap = snapshotCoachAthleteDelete(state, existing.id);
    mutate((s) => deleteCoachAthlete(s, existing.id));
    onClose();
    if (snap) {
      offerRemovalUndo(() => mutate((s) => restoreCoachAthleteBundle(s, snap)), {
        label: t.common.deleted,
        onExpire: () => {
          if (snap.orphanedTracks.length > 0) {
            void deleteTrackBinaries(snap.orphanedTracks);
          }
        },
      });
    }
  };

  const injuries = useMemo(
    () => (existing ? state.coachInjuries.filter((i) => i.athleteId === existing.id) : []),
    [state.coachInjuries, existing],
  );
  const activeInjuries = injuries.filter((i) => !i.archived);
  const archivedInjuries = injuries.filter((i) => i.archived);

  const athleteNotes = useMemo(
    () =>
      existing
        ? state.coachNotes
            .filter((n) => n.athleteId === existing.id)
            .sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1))
        : [],
    [state.coachNotes, existing],
  );

  // Chronological attendance history over last 30 days across athlete's groups
  const attendanceHistory = useMemo(() => {
    if (!existing) return [];
    const today = todayKey();
    const attMap = new Map<string, AttendanceStatus>();
    for (const r of state.coachAttendance) {
      if (r.athleteId === existing.id) attMap.set(`${r.date}:${r.groupId}`, r.status);
    }
    const rows: Array<{ date: string; groupName: string; groupTone: string; status: AttendanceStatus }> = [];
    for (let i = 0; i < 30; i += 1) {
      const date = shiftDay(today, -i);
      for (const gid of groupIds) {
        const grp = state.coachGroups.find((g) => g.id === gid);
        if (!grp) continue;
        const resolved = resolveEffectiveGroupDay(state, grp, date);
        if (resolved.isRest || resolved.sessions.length === 0) continue;
        const status = attMap.get(`${date}:${gid}`) ?? 'PRESENT';
        rows.push({ date, groupName: grp.name, groupTone: grp.tone, status });
      }
    }
    return rows;
  }, [existing, state, groupIds]);

  const attCounts = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    for (const r of attendanceHistory) {
      if (r.status === 'PRESENT') present += 1;
      else if (r.status === 'LATE') late += 1;
      else absent += 1;
    }
    return { present, late, absent };
  }, [attendanceHistory]);

  const addSkill = () => {
    if (!newSkillName.trim()) return;
    setSkillsToLearn((prev) => [
      ...prev,
      { id: uid(), apparatus: effectiveSkillAp, name: newSkillName.trim(), status: newSkillStatus },
    ]);
    setNewSkillName('');
  };

  return (
    <Modal
      title={existing ? existing.name : t.coach.groups.addAthlete}
      wide
      dockId={dockId}
      onClose={onClose}
      unsaved={{ dirty, onSave: save, canSave: Boolean(name.trim()) }}
      footer={(
        <div className="flex gap-2">
          {existing && (
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={() => void removeAthlete()} aria-label={t.common.delete} title={t.common.delete}>
              <Trash2 size={16} />
            </button>
          )}
          <button type="button" className="kh-btn pressable flex-1" data-variant="tone" data-tone="FX" disabled={!name.trim()} onClick={save}>
            {t.common.save}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <Field label={t.profile.name}>
          <input
            type="text"
            className="kh-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.onboarding.namePlaceholder}
            autoFocus={!existing}
          />
        </Field>

        <CoachCategoryPicker mode="single" value={categoryId} onChange={setCategoryId} />

        {selectableGroups.length > 0 && (
          <Field label={t.coach.nav.groups}>
            <div className="space-y-2">
              <ChipMulti
                values={groupIds}
                onChange={setGroupIds}
                label={t.coach.nav.groups}
                options={selectableGroups.map((g) => ({
                  value: g.id,
                  label: isGroupArchived(g) ? `${g.name} (${t.common.archived})` : g.name,
                  tone: g.tone,
                }))}
              />
              {groupIds.map((gid) => {
                const grp = state.coachGroups.find((g) => g.id === gid);
                if (!grp || grp.subgroups.length === 0) return null;
                return (
                  <div key={gid} className="kh-inner flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs">
                    <span className="font-extrabold">{grp.name}</span>
                    <ChipChoice
                      compact
                      allowDeselect
                      value={subgroupByGroup[gid]}
                      onChange={(sgId) => setSubgroupByGroup((prev) => ({ ...prev, [gid]: sgId }))}
                      label={grp.name}
                      tone={grp.tone}
                      options={grp.subgroups.map((sg) => ({ value: sg.id, label: sg.name }))}
                    />
                  </div>
                );
              })}
            </div>
          </Field>
        )}

        <SwipeTabs
          value={tab}
          onChange={setTab}
          label={t.coach.athletes.profileTabs}
          pillClassName="mb-4"
          options={[
            { value: 'attendance', label: t.coach.training.attendanceTitle },
            { value: 'injuries', label: t.coach.groups.injuries },
            { value: 'skills', label: t.coach.athletes.skillsTab },
            { value: 'notes', label: t.coach.athletes.notesTab },
          ]}
          renderPane={(paneTab) => {
            if (paneTab === 'attendance') {
              return (
                <div className="space-y-3">
                  {existing ? (
                    <>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="kh-inner py-2"><div className="text-lg font-extrabold tabular-nums">{attCounts.present}</div><div className="text-[11px] font-bold text-muted">{t.coach.attendance.PRESENT}</div></div>
                        <div className="kh-inner py-2"><div className="text-lg font-extrabold tabular-nums">{attCounts.late}</div><div className="text-[11px] font-bold text-muted">{t.coach.attendance.LATE}</div></div>
                        <div className="kh-inner py-2"><div className="text-lg font-extrabold tabular-nums">{attCounts.absent}</div><div className="text-[11px] font-bold text-muted">{t.coach.attendance.ABSENT}</div></div>
                      </div>
                      {attendanceHistory.length > 0 ? (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto">
                          {attendanceHistory.map((row) => (
                            <div key={`${row.date}:${row.groupName}`} className="kh-inner flex items-center justify-between gap-2 px-3 py-2 text-xs">
                              <span className="font-bold capitalize">{formatDay(row.date, lang, 'short')} · {row.groupName}</span>
                              <span className="kh-tag" data-tone={row.status === 'PRESENT' ? 'OK' : row.status === 'LATE' ? 'PB' : 'FAIL'}>
                                {t.coach.attendance[row.status]}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <EmptyHint>{t.coach.athletes.noAttendanceHistory}</EmptyHint>
                      )}
                    </>
                  ) : (
                    <EmptyHint>{t.coach.athletes.saveFirstHint}</EmptyHint>
                  )}
                </div>
              );
            }

            if (paneTab === 'injuries') {
              return (
                <div className="space-y-3">
                  {existing ? (
                    <>
                      <button
                        type="button"
                        className="kh-btn pressable w-full"
                        data-size="sm"
                        data-variant="tone"
                        data-tone="FAIL"
                        onClick={() => openModal({ type: 'coachInjury', athleteId: existing.id })}
                      >
                        <Plus size={14} /> {t.coach.injuries.addTitle}
                      </button>

                      {activeInjuries.length > 0 ? (
                        <div className="space-y-1.5">
                          <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.injuries.activeList}</div>
                          {activeInjuries.map((inj) => (
                            <div key={inj.id} className="kh-inner flex items-start justify-between gap-2 p-2.5">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-sm font-extrabold">
                                  {(inj.bodyParts ?? []).slice(0, 2).map((part) => (
                                    <BodyPartIcon key={part} area={part} size={14} className="flex-none text-muted" />
                                  ))}
                                  <span className="truncate">{formatInjuryLabel(inj, t.areas)}</span>
                                </div>
                                <div className="text-xs font-semibold text-muted tabular-nums">
                                  {formatDay(inj.fromDate, lang, 'short')}{inj.toDate ? ` → ${formatDay(inj.toDate, lang, 'short')}` : ''}
                                </div>
                                {inj.restrictedApparatus.length > 0 && (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {inj.restrictedApparatus.map((ap) => (
                                      <span
                                        key={ap}
                                        className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                                        data-tone={ap}
                                        data-tone-ink
                                        aria-label={apparatusName(ap)}
                                        title={apparatusName(ap)}
                                      >
                                        <ApparatusIcon apparatus={ap} size={13} />
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  className="kh-mini-btn pressable !size-8"
                                  aria-label={t.common.edit}
                                  title={t.common.edit}
                                  onClick={() => openModal({ type: 'coachInjury', athleteId: existing.id, injuryId: inj.id })}
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="kh-mini-btn pressable !size-8"
                                  aria-label={t.coach.injuries.markEnded}
                                  title={t.coach.injuries.markEnded}
                                  onClick={() => mutate((s) => archiveCoachInjury(s, inj.id, todayKey()))}
                                >
                                  <CheckCircle2 size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <EmptyHint>{t.coach.injuries.noActive}</EmptyHint>
                      )}

                      {archivedInjuries.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.injuries.historyList}</div>
                          {archivedInjuries.map((inj) => (
                            <div key={inj.id} className="kh-inner flex items-start justify-between gap-2 p-2.5 opacity-80">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-sm font-extrabold">
                                  {(inj.bodyParts ?? []).slice(0, 2).map((part) => (
                                    <BodyPartIcon key={part} area={part} size={14} className="flex-none text-muted" />
                                  ))}
                                  <span className="truncate">{formatInjuryLabel(inj, t.areas)}</span>
                                </div>
                                <div className="text-xs font-semibold text-muted tabular-nums">
                                  {formatDay(inj.fromDate, lang, 'short')} → {inj.toDate ? formatDay(inj.toDate, lang, 'short') : '—'}
                                </div>
                              </div>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  className="kh-mini-btn pressable !size-8"
                                  aria-label={t.common.edit}
                                  title={t.common.edit}
                                  onClick={() => openModal({ type: 'coachInjury', athleteId: existing.id, injuryId: inj.id })}
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="kh-mini-btn pressable !size-8"
                                  aria-label={t.coach.injuries.reopenInjury}
                                  title={t.coach.injuries.reopenInjury}
                                  onClick={() => mutate((s) => unarchiveCoachInjury(s, inj.id))}
                                >
                                  <RotateCcw size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <EmptyHint>{t.coach.athletes.saveFirstHint}</EmptyHint>
                  )}
                </div>
              );
            }

            if (paneTab === 'skills') {
              return (
                <div className="space-y-3">
                  <div className="kh-inner space-y-2 p-3">
                    <div className="flex flex-wrap gap-1">
                      {skillApparatusOptions.map((ap) => (
                        <button
                          key={ap}
                          type="button"
                          data-tone={ap}
                          aria-pressed={effectiveSkillAp === ap}
                          aria-label={`${code(ap)} · ${apparatusName(ap)}`}
                          title={apparatusName(ap)}
                          onClick={() => setNewSkillAp(ap)}
                          className="kh-chip pressable !min-h-7 !px-2"
                        >
                          <ApparatusIcon apparatus={ap} size={16} />
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(['WISHLIST', 'LEARNING', 'COMPETITION_READY'] as LearningStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          data-tone={STATUS_TONE[st]}
                          aria-pressed={newSkillStatus === st}
                          onClick={() => setNewSkillStatus(st)}
                          className="kh-chip pressable !min-h-7 !px-2 !text-xs"
                        >
                          {t.status[st]}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        className="kh-input !min-h-9 flex-1 !text-xs"
                        value={newSkillName}
                        onChange={(e) => setNewSkillName(e.target.value)}
                        placeholder={t.coach.athletes.skillNamePlaceholder}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill(); } }}
                      />
                      <button type="button" className="kh-btn pressable" data-size="sm" data-variant="solid" disabled={!newSkillName.trim()} onClick={addSkill}>
                        <Plus size={14} /> {t.common.add}
                      </button>
                    </div>
                  </div>

                  {skillsToLearn.length > 0 ? (
                    <div className="space-y-1.5">
                      {skillsToLearn.map((sk) => (
                        <div key={sk.id} className="kh-inner flex items-center justify-between gap-2 p-2.5">
                          <span
                            className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                            data-tone={sk.apparatus}
                            data-tone-ink
                            aria-label={apparatusName(sk.apparatus)}
                            title={apparatusName(sk.apparatus)}
                          >
                            <ApparatusIcon apparatus={sk.apparatus} size={14} />
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sm font-extrabold">{sk.name}</span>
                          <button
                            type="button"
                            data-tone={STATUS_TONE[sk.status]}
                            className="kh-tag pressable flex-none"
                            onClick={() => {
                              const order: LearningStatus[] = LEARNING_STATUSES;
                              const nextStatus = order[(order.indexOf(sk.status) + 1) % order.length];
                              setSkillsToLearn((list) => list.map((item) => (item.id === sk.id ? { ...item, status: nextStatus } : item)));
                            }}
                          >
                            {t.status[sk.status]}
                          </button>
                          <button
                            type="button"
                            className="kh-mini-btn pressable !size-7"
                            onClick={() => setSkillsToLearn((list) => list.filter((item) => item.id !== sk.id))}
                            aria-label={t.common.delete}
                            title={t.common.delete}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyHint>{t.coach.athletes.noSkillsYet}</EmptyHint>
                  )}
                </div>
              );
            }

            return (
              <div className="space-y-3">
                <Field label={t.coach.athletes.generalNotes}>
                  <textarea
                    className="kh-input min-h-24 py-2"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t.coach.athletes.generalNotesPlaceholder}
                  />
                </Field>

                {athleteNotes.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.athletes.sessionNotes}</div>
                    {athleteNotes.map((n) => (
                      <div key={n.id} className="kh-inner p-2.5 text-xs">
                        <div className="font-bold text-muted capitalize">{formatDay(n.date, lang, 'short')} · {timeOf(n.loggedAt)}</div>
                        <p className="mt-0.5 text-sm font-semibold text-ink">{n.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          }}
        />
      </div>
    </Modal>
  );
}
