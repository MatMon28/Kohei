import { Check, CheckCircle2, Pencil, Pin, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import {
  addCoachNote,
  archiveCoachInjury,
  deleteCoachNote,
  formatInjuryLabel,
  restoreCoachNote,
  toggleCoachNotePinned,
  unarchiveCoachInjury,
  updateCoachNote,
  upsertCoachAthlete,
} from '../../../context/actions';
import { LEARNING_STATUSES, STATUS_TONE } from '../../../data/apparatus';
import type {
  Apparatus,
  CoachAthlete,
  CoachInjury,
  CoachNote,
  LearningStatus,
} from '../../../types';
import { cn } from '../../../utils/cn';
import { formatDay, timeOf, todayKey } from '../../../utils/dates';
import { uid } from '../../../utils/ids';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { BodyPartIcon } from '../../common/BodyPartIcon';
import { Collapse } from '../../common/Collapse';
import { EmptyHint } from '../../common/Tile';

const COMPOSER_SKILL_STATUSES: LearningStatus[] = ['WISHLIST', 'LEARNING', 'COMPETITION_READY'];
const LEGACY_NOTE_ID = '__legacy__';

function autoResize(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

export function AthleteLimitationsTab({
  athleteId,
  injuries,
}: {
  athleteId: string;
  injuries: CoachInjury[];
}): ReactElement {
  const { mutate, openModal, lang, apparatusName, t } = useApp();

  const activeInjuries = useMemo(() => injuries.filter((inj) => !inj.archived), [injuries]);
  const archivedInjuries = useMemo(
    () =>
      injuries
        .filter((inj) => inj.archived)
        .sort((a, b) => {
          const endA = a.toDate || a.fromDate;
          const endB = b.toDate || b.fromDate;
          return endB.localeCompare(endA) || b.updatedAt.localeCompare(a.updatedAt);
        }),
    [injuries],
  );

  return (
    <div className="space-y-3">
      <button
        type="button"
        className="kh-btn pressable w-full"
        data-size="sm"
        data-variant="tone"
        data-tone="FAIL"
        onClick={() => openModal({ type: 'coachInjury', athleteId })}
      >
        <Plus size={14} /> {t.coach.injuries.addTitle}
      </button>

      {activeInjuries.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
            {t.coach.injuries.activeList}
          </div>
          {activeInjuries.map((inj) => (
            <div key={inj.id} className="kh-inner flex items-start justify-between gap-2 p-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm font-extrabold">
                  {(inj.bodyParts ?? []).slice(0, 2).map((part) => (
                    <BodyPartIcon key={part} area={part} size={14} className="flex-none text-muted" />
                  ))}
                  <span className="truncate">{formatInjuryLabel(inj, t.areas)}</span>
                </div>
                <div className="text-xs font-semibold tabular-nums text-muted">
                  {formatDay(inj.fromDate, lang, 'short')}
                  {inj.toDate ? ` → ${formatDay(inj.toDate, lang, 'short')}` : ''}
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
                  onClick={() => openModal({ type: 'coachInjury', athleteId, injuryId: inj.id })}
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
      )}

      {archivedInjuries.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
            {t.coach.injuries.historyList}
          </div>
          {archivedInjuries.map((inj) => (
            <div
              key={inj.id}
              className="kh-inner flex items-start justify-between gap-2 p-2.5 opacity-80"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm font-extrabold">
                  {(inj.bodyParts ?? []).slice(0, 2).map((part) => (
                    <BodyPartIcon key={part} area={part} size={14} className="flex-none text-muted" />
                  ))}
                  <span className="truncate">{formatInjuryLabel(inj, t.areas)}</span>
                </div>
                <div className="text-xs font-semibold tabular-nums text-muted">
                  {formatDay(inj.fromDate, lang, 'short')} →{' '}
                  <span className="font-bold text-ink">
                    {formatDay(inj.toDate || inj.fromDate, lang, 'short')}
                  </span>
                </div>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-8"
                  aria-label={t.common.edit}
                  title={t.common.edit}
                  onClick={() => openModal({ type: 'coachInjury', athleteId, injuryId: inj.id })}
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
    </div>
  );
}

export function AthleteSkillsTab({
  athlete,
  apparatusOptions,
}: {
  athlete: CoachAthlete;
  apparatusOptions: Apparatus[];
}): ReactElement {
  const { mutate, code, apparatusName, t } = useApp();
  const [newSkillAp, setNewSkillAp] = useState<Apparatus>(() => apparatusOptions[0]);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillStatus, setNewSkillStatus] = useState<LearningStatus>('LEARNING');

  const effectiveSkillAp = apparatusOptions.includes(newSkillAp)
    ? newSkillAp
    : apparatusOptions[0];

  const addSkill = () => {
    const trimmed = newSkillName.trim();
    if (!trimmed) return;
    const newSkill = {
      id: uid(),
      apparatus: effectiveSkillAp,
      name: trimmed,
      status: newSkillStatus,
    };
    mutate((s) => {
      const current = s.coachAthletes.find((a) => a.id === athlete.id) ?? athlete;
      return upsertCoachAthlete(s, {
        ...current,
        skillsToLearn: [...current.skillsToLearn, newSkill],
        updatedAt: new Date().toISOString(),
      });
    });
    setNewSkillName('');
  };

  const cycleSkillStatus = (skillId: string) => {
    mutate((s) => {
      const current = s.coachAthletes.find((a) => a.id === athlete.id) ?? athlete;
      return upsertCoachAthlete(s, {
        ...current,
        skillsToLearn: current.skillsToLearn.map((item) => {
          if (item.id !== skillId) return item;
          const nextStatus =
            LEARNING_STATUSES[(LEARNING_STATUSES.indexOf(item.status) + 1) % LEARNING_STATUSES.length];
          return { ...item, status: nextStatus };
        }),
        updatedAt: new Date().toISOString(),
      });
    });
  };

  const removeSkill = (skillId: string) => {
    const index = athlete.skillsToLearn.findIndex((item) => item.id === skillId);
    if (index < 0) return;
    const removed = athlete.skillsToLearn[index];
    mutate((s) => {
      const current = s.coachAthletes.find((a) => a.id === athlete.id) ?? athlete;
      return upsertCoachAthlete(s, {
        ...current,
        skillsToLearn: current.skillsToLearn.filter((item) => item.id !== skillId),
        updatedAt: new Date().toISOString(),
      });
    });
    offerRemovalUndo(
      () =>
        mutate((s) => {
          const current = s.coachAthletes.find((a) => a.id === athlete.id) ?? athlete;
          if (current.skillsToLearn.some((item) => item.id === removed.id)) return s;
          const nextList = current.skillsToLearn.slice();
          nextList.splice(Math.min(index, nextList.length), 0, removed);
          return upsertCoachAthlete(s, {
            ...current,
            skillsToLearn: nextList,
            updatedAt: new Date().toISOString(),
          });
        }),
      { label: t.common.deleted },
    );
  };

  return (
    <div className="space-y-3">
      <div className="kh-inner p-2.5">
        <div className="flex items-center gap-2">
          <input
            type="text"
            className="kh-input !min-h-9 flex-1 !text-sm"
            value={newSkillName}
            onChange={(e) => setNewSkillName(e.target.value)}
            placeholder={t.coach.athletes.skillNamePlaceholder}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addSkill();
              }
            }}
          />
          <button
            type="button"
            className="kh-btn pressable w-9 flex-none !px-0"
            data-size="sm"
            data-variant="solid"
            disabled={!newSkillName.trim()}
            onClick={addSkill}
            aria-label={t.common.add}
            title={t.common.add}
          >
            <Plus size={16} />
          </button>
        </div>

        <Collapse open={Boolean(newSkillName.trim())}>
          <div className="flex flex-wrap gap-1 pt-2">
            {apparatusOptions.map((ap) => (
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
          <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
            {COMPOSER_SKILL_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                data-tone={newSkillStatus === st ? STATUS_TONE[st] : undefined}
                aria-pressed={newSkillStatus === st}
                onClick={() => setNewSkillStatus(st)}
                className={cn('kh-tag pressable', newSkillStatus !== st && 'opacity-65')}
              >
                {t.status[st]}
              </button>
            ))}
          </div>
        </Collapse>
      </div>

      {athlete.skillsToLearn.length > 0 ? (
        <div className="space-y-1.5">
          {athlete.skillsToLearn.map((sk) => (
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
                onClick={() => cycleSkillStatus(sk.id)}
              >
                {t.status[sk.status]}
              </button>
              <button
                type="button"
                className="kh-mini-btn pressable !size-7"
                onClick={() => removeSkill(sk.id)}
                aria-label={t.common.delete}
                title={t.common.delete}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyHint variant="inset">{t.coach.athletes.noSkillsYet}</EmptyHint>
      )}
    </div>
  );
}

interface DisplayNoteEntry {
  id: string;
  isLegacy: boolean;
  text: string;
  pinned: boolean;
  date: string;
  loggedAt: string;
  source?: CoachNote;
}

export function AthleteNotesTab({
  athlete,
  defaultGroupId,
  notes,
}: {
  athlete: CoachAthlete;
  defaultGroupId: string;
  notes: CoachNote[];
}): ReactElement {
  const { mutate, lang, t } = useApp();
  const [draftText, setDraftText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editingId && editRef.current) {
      autoResize(editRef.current);
      editRef.current.focus();
    }
  }, [editingId]);

  const entries = useMemo<DisplayNoteEntry[]>(() => {
    const list: DisplayNoteEntry[] = notes.map((note) => ({
      id: note.id,
      isLegacy: false,
      text: note.text,
      pinned: Boolean(note.pinned),
      date: note.date,
      loggedAt: note.loggedAt,
      source: note,
    }));
    if (athlete.notes.trim()) {
      list.push({
        id: LEGACY_NOTE_ID,
        isLegacy: true,
        text: athlete.notes,
        pinned: true,
        date: (athlete.updatedAt || todayKey()).slice(0, 10),
        loggedAt: athlete.updatedAt || '',
      });
    }
    return list.sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      if (a.loggedAt < b.loggedAt) return 1;
      if (a.loggedAt > b.loggedAt) return -1;
      return 0;
    });
  }, [notes, athlete.notes, athlete.updatedAt]);

  const submitNote = () => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    const note: CoachNote = {
      id: uid(),
      date: todayKey(),
      loggedAt: now,
      groupId: defaultGroupId,
      athleteId: athlete.id,
      text: trimmed,
      pinned: false,
      updatedAt: now,
    };
    mutate((s) => addCoachNote(s, note));
    setDraftText('');
    if (composerRef.current) {
      composerRef.current.style.height = 'auto';
    }
  };

  const togglePin = (entry: DisplayNoteEntry) => {
    if (entry.isLegacy) {
      const now = new Date().toISOString();
      const promoted: CoachNote = {
        id: uid(),
        date: entry.date,
        loggedAt: entry.loggedAt || now,
        groupId: defaultGroupId,
        athleteId: athlete.id,
        text: entry.text.trim(),
        pinned: false,
        updatedAt: now,
      };
      mutate((s) => {
        const current = s.coachAthletes.find((a) => a.id === athlete.id) ?? athlete;
        return addCoachNote(
          upsertCoachAthlete(s, { ...current, notes: '', updatedAt: now }),
          promoted,
        );
      });
      return;
    }
    mutate((s) => toggleCoachNotePinned(s, entry.id));
  };

  const startEdit = (entry: DisplayNoteEntry) => {
    setEditingId(entry.id);
    setEditText(entry.text);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText('');
  };

  const saveEdit = (entry: DisplayNoteEntry) => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    if (entry.isLegacy) {
      const now = new Date().toISOString();
      const promoted: CoachNote = {
        id: uid(),
        date: entry.date,
        loggedAt: entry.loggedAt || now,
        groupId: defaultGroupId,
        athleteId: athlete.id,
        text: trimmed,
        pinned: true,
        updatedAt: now,
      };
      mutate((s) => {
        const current = s.coachAthletes.find((a) => a.id === athlete.id) ?? athlete;
        return addCoachNote(
          upsertCoachAthlete(s, { ...current, notes: '', updatedAt: now }),
          promoted,
        );
      });
    } else {
      mutate((s) => updateCoachNote(s, entry.id, trimmed));
    }
    cancelEdit();
  };

  const removeNote = (entry: DisplayNoteEntry) => {
    if (entry.isLegacy) {
      const prevNotes = athlete.notes;
      mutate((s) => {
        const current = s.coachAthletes.find((a) => a.id === athlete.id) ?? athlete;
        return upsertCoachAthlete(s, {
          ...current,
          notes: '',
          updatedAt: new Date().toISOString(),
        });
      });
      offerRemovalUndo(
        () =>
          mutate((s) => {
            const current = s.coachAthletes.find((a) => a.id === athlete.id) ?? athlete;
            return upsertCoachAthlete(s, {
              ...current,
              notes: prevNotes,
              updatedAt: new Date().toISOString(),
            });
          }),
        { label: t.common.deleted },
      );
      return;
    }

    const removed = entry.source;
    if (!removed) return;
    mutate((s) => deleteCoachNote(s, removed.id));
    offerRemovalUndo(() => mutate((s) => restoreCoachNote(s, removed)), {
      label: t.common.deleted,
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-2">
        <textarea
          ref={composerRef}
          rows={1}
          className="kh-input !min-h-9 flex-1 resize-none overflow-hidden !py-2 !text-sm leading-snug"
          value={draftText}
          placeholder={t.coach.athletes.writeNotePlaceholder}
          onChange={(e) => {
            setDraftText(e.target.value);
            autoResize(e.currentTarget);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submitNote();
            }
          }}
        />
        <button
          type="button"
          className="kh-btn pressable !min-h-9 w-9 flex-none !px-0"
          data-size="sm"
          data-variant="solid"
          disabled={!draftText.trim()}
          onClick={submitNote}
          aria-label={t.common.add}
          title={t.common.add}
        >
          <Send size={15} />
        </button>
      </div>

      {entries.length > 0 ? (
        <div className="space-y-1.5">
          {entries.map((entry) => {
            const isEditing = editingId === entry.id;
            const pinLabel = entry.pinned ? t.coach.athletes.unpinNote : t.coach.athletes.pinNote;
            return (
              <div key={entry.id} className="kh-inner p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 truncate text-xs font-bold capitalize text-muted">
                    {formatDay(entry.date, lang, 'short')}
                    {entry.loggedAt ? ` · ${timeOf(entry.loggedAt)}` : ''}
                  </div>
                  <div className="flex flex-none items-center gap-0.5">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          onClick={cancelEdit}
                          aria-label={t.common.cancel}
                          title={t.common.cancel}
                        >
                          <X size={13} />
                        </button>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          disabled={!editText.trim()}
                          onClick={() => saveEdit(entry)}
                          aria-label={t.common.save}
                          title={t.common.save}
                        >
                          <Check size={13} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          onClick={() => togglePin(entry)}
                          aria-label={pinLabel}
                          title={pinLabel}
                          aria-pressed={entry.pinned}
                        >
                          <Pin
                            size={13}
                            className={cn(entry.pinned ? 'fill-current text-ink' : 'text-muted')}
                          />
                        </button>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          onClick={() => startEdit(entry)}
                          aria-label={t.common.edit}
                          title={t.common.edit}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          onClick={() => removeNote(entry)}
                          aria-label={t.common.delete}
                          title={t.common.delete}
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <textarea
                    ref={editRef}
                    rows={1}
                    className="kh-input mt-1.5 !min-h-9 w-full resize-none overflow-hidden !py-2 !text-sm leading-snug"
                    value={editText}
                    onChange={(e) => {
                      setEditText(e.target.value);
                      autoResize(e.currentTarget);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        saveEdit(entry);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        cancelEdit();
                      }
                    }}
                  />
                ) : (
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm font-semibold text-ink">
                    {entry.text}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyHint variant="inset">{t.coach.athletes.noNotesYet}</EmptyHint>
      )}
    </div>
  );
}
