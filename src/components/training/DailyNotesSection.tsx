import { Check, History, Pencil, Pin, Send, Trash2, X } from 'lucide-react';
import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import { useApp } from '../../context/AppContext';
import {
  addDailyNote,
  deleteDailyNote,
  restoreDailyNote,
  toggleDailyNotePinned,
  updateDailyNote,
} from '../../context/actions';
import type { DailyNote } from '../../types';
import { cn } from '../../utils/cn';
import { formatDay, nowOn, timeOf } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { getVisibleDailyNotesForDate } from '../../utils/notes';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { Field } from '../common/Controls';

export interface DailyNotesSectionProps {
  date: string;
  noteInputRef?: RefObject<HTMLTextAreaElement | null>;
  /** Temporary optional prop wired to `openModal({ type: 'gymnastAllNotes' })` in Wave 8. */
  onOpenAllNotes?: () => void;
}

function autoResize(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

function noteKeyOf(note: DailyNote): string {
  return `${note.date}:${note.id}`;
}

export function DailyNotesSection({
  date,
  noteInputRef,
  onOpenAllNotes,
}: DailyNotesSectionProps): ReactElement {
  const { state, mutate, lang, t } = useApp();
  const localComposerRef = useRef<HTMLTextAreaElement | null>(null);
  const composerRef = noteInputRef ?? localComposerRef;

  const [draftText, setDraftText] = useState('');
  const [editing, setEditing] = useState<{ key: string; forDate: string } | null>(null);
  const [editingText, setEditingText] = useState('');

  const visibleNotes = useMemo(
    () => getVisibleDailyNotesForDate(state.dayMeta, date),
    [state.dayMeta, date],
  );

  const submitDraft = () => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    const nowIso = new Date().toISOString();
    const note: DailyNote = {
      id: uid(),
      date,
      loggedAt: nowOn(date),
      text: trimmed,
      pinned: false,
      updatedAt: nowIso,
    };
    mutate((s) => addDailyNote(s, date, note));
    setDraftText('');
    if (composerRef.current) {
      composerRef.current.style.height = '';
    }
  };

  const handleComposerSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitDraft();
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      submitDraft();
    }
  };

  const startEdit = (note: DailyNote) => {
    setEditing({ key: noteKeyOf(note), forDate: date });
    setEditingText(note.text);
  };

  const cancelEdit = () => {
    setEditing(null);
    setEditingText('');
  };

  const saveEdit = (note: DailyNote) => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    mutate((s) => updateDailyNote(s, note.date, note.id, trimmed, new Date().toISOString(), uid()));
    cancelEdit();
  };

  const handleEditKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>, note: DailyNote) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEdit();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      saveEdit(note);
    }
  };

  const handleDelete = (note: DailyNote) => {
    if (editing?.key === noteKeyOf(note) && editing.forDate === date) {
      cancelEdit();
    }
    mutate((s) => deleteDailyNote(s, note.date, note.id));
    offerRemovalUndo(
      () => mutate((s) => restoreDailyNote(s, note.date, note)),
      { label: t.common.deleted },
    );
  };

  const formatMetaLabel = (note: DailyNote): string => {
    const timeLabel = note.loggedAt ? timeOf(note.loggedAt) : '';
    if (note.date !== date) {
      const dayLabel = formatDay(note.date, lang, 'short');
      return timeLabel ? `${dayLabel} · ${timeLabel}` : dayLabel;
    }
    return timeLabel || formatDay(note.date, lang, 'short');
  };

  return (
    <Field label={t.daily.notes}>
      <form onSubmit={handleComposerSubmit} className="flex items-end gap-2">
        <textarea
          ref={composerRef}
          rows={1}
          className="kh-input !min-h-10 flex-1 resize-none overflow-hidden !py-2 !text-sm leading-snug"
          value={draftText}
          placeholder={t.daily.notesPlaceholder}
          onChange={(event) => {
            setDraftText(event.target.value);
            autoResize(event.currentTarget);
          }}
          onKeyDown={handleComposerKeyDown}
        />
        <button
          type="submit"
          className="kh-btn pressable !min-h-10"
          data-variant="tone"
          data-tone="DAILY"
          disabled={!draftText.trim()}
          aria-label={t.common.add}
          title={t.common.add}
        >
          <Send size={15} />
        </button>
      </form>

      {visibleNotes.length > 0 && (
        <div className="mt-2.5 space-y-2">
          {visibleNotes.map((note) => {
            const key = noteKeyOf(note);
            const isEditing = editing?.key === key && editing.forDate === date;
            const pinLabel = note.pinned ? t.coach.athletes.unpinNote : t.coach.athletes.pinNote;
            return (
              <div key={key} className="rounded-2xl border border-line bg-inset/60 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-muted tabular-nums">
                    {formatMetaLabel(note)}
                  </span>
                  <div className="flex items-center gap-0.5">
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
                          disabled={!editingText.trim()}
                          onClick={() => saveEdit(note)}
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
                          aria-pressed={Boolean(note.pinned)}
                          aria-label={pinLabel}
                          title={pinLabel}
                          onClick={() =>
                            mutate((s) =>
                              toggleDailyNotePinned(
                                s,
                                note.date,
                                note.id,
                                new Date().toISOString(),
                                uid(),
                              ),
                            )
                          }
                        >
                          <Pin
                            size={13}
                            className={cn(note.pinned ? 'fill-current text-ink' : 'text-muted')}
                          />
                        </button>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          aria-label={t.common.edit}
                          title={t.common.edit}
                          onClick={() => startEdit(note)}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          aria-label={t.common.delete}
                          title={t.common.delete}
                          onClick={() => handleDelete(note)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {isEditing ? (
                  <textarea
                    ref={(el) => {
                      if (el) autoResize(el);
                    }}
                    rows={1}
                    autoFocus
                    className="kh-input mt-1.5 !min-h-10 w-full resize-none overflow-hidden !py-2 !text-sm leading-snug"
                    value={editingText}
                    onChange={(event) => {
                      setEditingText(event.target.value);
                      autoResize(event.currentTarget);
                    }}
                    onKeyDown={(event) => handleEditKeyDown(event, note)}
                  />
                ) : (
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm font-semibold text-ink">
                    {note.text}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        className="kh-btn pressable mt-2.5 w-full"
        data-size="sm"
        data-variant="tone"
        data-tone="DAILY"
        onClick={onOpenAllNotes}
      >
        <History size={14} /> {t.common.allNotes}
      </button>
    </Field>
  );
}
