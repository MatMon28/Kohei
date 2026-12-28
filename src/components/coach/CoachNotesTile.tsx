import { Check, ChevronDown, History, NotebookPen, Pencil, Pin, Send, Trash2, X } from 'lucide-react';
import { type FormEvent, type ReactElement, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { CoachAthlete, CoachGroup, CoachNote } from '../../types';
import { cn } from '../../utils/cn';
import { formatDay, timeOf } from '../../utils/dates';
import { countCoachTileNotes, getVisibleCoachNotesForDate, resolveCoachNoteTarget } from '../../utils/notes';
import { fmt } from '../../utils/search';
import { Collapse } from '../common/Collapse';
import { Segmented } from '../common/Controls';
import { StoredTile } from '../common/Tile';

type NoteTarget =
  | { kind: 'GROUP' }
  | { kind: 'SUBGROUP'; subgroupId: string }
  | { kind: 'ATHLETE'; athleteId: string };

type NotesViewFilter = 'ALL' | 'GROUP' | 'ATHLETES';

function autoResize(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

export interface CoachNotesTileProps {
  group: CoachGroup;
  selectedDate: string;
  groupAthletes: CoachAthlete[];
  notes: CoachNote[];
  athleteMap: ReadonlyMap<string, CoachAthlete>;
  showAthleteNotes: boolean;
  noteInputRef: RefObject<HTMLTextAreaElement | null>;
  compact?: boolean;
  spanFull?: boolean;
  onQuickAdd: () => void;
  onAddNote: (payload: { text: string; subgroupId?: string; athleteId?: string }) => void;
  onUpdateNote: (noteId: string, text: string) => void;
  onTogglePin: (noteId: string) => void;
  onDeleteNote: (note: CoachNote) => void;
  onOpenAllNotes: () => void;
}

export function CoachNotesTile({
  group,
  selectedDate,
  groupAthletes,
  notes,
  athleteMap,
  showAthleteNotes,
  noteInputRef,
  compact = false,
  spanFull = false,
  onQuickAdd,
  onAddNote,
  onUpdateNote,
  onTogglePin,
  onDeleteNote,
  onOpenAllNotes,
}: CoachNotesTileProps): ReactElement {
  const { t, lang } = useApp();
  const [target, setTarget] = useState<NoteTarget>({ kind: 'GROUP' });
  const [athletesOpen, setAthletesOpen] = useState(false);
  const [prevGroupId, setPrevGroupId] = useState(group.id);
  const [noteText, setNoteText] = useState('');
  const [viewFilter, setViewFilter] = useState<NotesViewFilter>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const editRef = useRef<HTMLTextAreaElement>(null);

  if (prevGroupId !== group.id) {
    setPrevGroupId(group.id);
    setTarget({ kind: 'GROUP' });
    setAthletesOpen(false);
  } else if (!showAthleteNotes && target.kind === 'ATHLETE') {
    setTarget({ kind: 'GROUP' });
    if (athletesOpen) setAthletesOpen(false);
  }

  useEffect(() => {
    if (editingId && editRef.current) {
      autoResize(editRef.current);
      editRef.current.focus();
    }
  }, [editingId]);

  const groupAthleteIds = useMemo(
    () => new Set(groupAthletes.map((a) => a.id)),
    [groupAthletes],
  );

  const visibleNotes = useMemo(
    () => getVisibleCoachNotesForDate(notes, group, groupAthleteIds, selectedDate, showAthleteNotes),
    [notes, group, groupAthleteIds, selectedDate, showAthleteNotes],
  );

  const { pinnedCount, dayOnlyCount } = useMemo(
    () => countCoachTileNotes(visibleNotes, selectedDate),
    [visibleNotes, selectedDate],
  );

  const isEmpty = visibleNotes.length === 0;
  const summaryText =
    pinnedCount > 0 && dayOnlyCount > 0
      ? `${fmt(t.common.pinnedShort, { n: pinnedCount })} · ${fmt(t.common.todayShort, { n: dayOnlyCount })}`
      : pinnedCount > 0
        ? fmt(t.common.pinnedShort, { n: pinnedCount })
        : dayOnlyCount > 0
          ? dayOnlyCount === 1
            ? t.coach.training.oneNote
            : fmt(t.coach.training.notesCount, { n: dayOnlyCount })
          : t.coach.training.noNotesShort;

  const displayedNotes = useMemo(() => {
    if (!showAthleteNotes || viewFilter === 'ALL') return visibleNotes;
    if (viewFilter === 'GROUP') return visibleNotes.filter((n) => !n.athleteId);
    return visibleNotes.filter((n) => Boolean(n.athleteId));
  }, [visibleNotes, showAthleteNotes, viewFilter]);

  const selectedAthlete =
    target.kind === 'ATHLETE' && showAthleteNotes
      ? groupAthletes.find((a) => a.id === target.athleteId)
      : undefined;
  const selectedSubgroup =
    target.kind === 'SUBGROUP'
      ? group.subgroups.find((s) => s.id === target.subgroupId)
      : undefined;
  const effectiveTarget: NoteTarget = selectedAthlete
    ? { kind: 'ATHLETE', athleteId: selectedAthlete.id }
    : selectedSubgroup
      ? { kind: 'SUBGROUP', subgroupId: selectedSubgroup.id }
      : { kind: 'GROUP' };

  const showAthletesToggle = showAthleteNotes && groupAthletes.length > 0;
  const athletesChipLabel =
    selectedAthlete && !athletesOpen ? selectedAthlete.name : t.coach.groups.athletes;

  const submitNote = () => {
    const trimmed = noteText.trim();
    if (!trimmed) return;
    onAddNote({
      text: trimmed,
      ...(effectiveTarget.kind === 'SUBGROUP' ? { subgroupId: effectiveTarget.subgroupId } : {}),
      ...(effectiveTarget.kind === 'ATHLETE' ? { athleteId: effectiveTarget.athleteId } : {}),
    });
    setNoteText('');
    if (noteInputRef.current) {
      noteInputRef.current.style.height = 'auto';
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitNote();
  };

  const startEdit = (note: CoachNote) => {
    setEditingId(note.id);
    setEditText(note.text);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText('');
  };

  const saveEdit = (noteId: string) => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    onUpdateNote(noteId, trimmed);
    cancelEdit();
  };

  return (
    <StoredTile
      id="coach-tile-notes"
      tileKey="coach-tr:notes"
      tone="DAILY"
      icon={<NotebookPen size={20} />}
      code={t.coach.training.notesTitle}
      label={t.coach.training.notesTitle}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      compactSummary={summaryText}
      summary={summaryText}
      onAdd={onQuickAdd}
      addLabel={t.coach.training.addNote}
    >
      <div className="space-y-3">
        <form onSubmit={handleSubmit} className="space-y-2">
          <div role="group" aria-label={t.coach.training.targetLabel}>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                data-tone={group.tone}
                aria-pressed={effectiveTarget.kind === 'GROUP'}
                onClick={() => {
                  setTarget({ kind: 'GROUP' });
                  setAthletesOpen(false);
                }}
              >
                {group.name}
              </button>
              {group.subgroups.map((sg) => (
                <button
                  key={sg.id}
                  type="button"
                  className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                  data-tone={group.tone}
                  aria-pressed={
                    effectiveTarget.kind === 'SUBGROUP' && effectiveTarget.subgroupId === sg.id
                  }
                  onClick={() => {
                    setTarget({ kind: 'SUBGROUP', subgroupId: sg.id });
                    setAthletesOpen(false);
                  }}
                >
                  {sg.name}
                </button>
              ))}
              {showAthletesToggle && (
                <button
                  type="button"
                  className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                  data-tone={effectiveTarget.kind === 'ATHLETE' ? 'SR' : undefined}
                  aria-expanded={athletesOpen}
                  aria-pressed={effectiveTarget.kind === 'ATHLETE'}
                  onClick={() => setAthletesOpen((open) => !open)}
                >
                  <span className="max-w-[10rem] truncate">{athletesChipLabel}</span>
                  <ChevronDown
                    size={13}
                    className={cn('transition-transform duration-200', athletesOpen && 'rotate-180')}
                  />
                </button>
              )}
            </div>
            <Collapse open={athletesOpen && showAthletesToggle}>
              <div className="flex flex-wrap gap-1.5 pt-1.5">
                {groupAthletes.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                    data-tone="SR"
                    aria-pressed={
                      effectiveTarget.kind === 'ATHLETE' && effectiveTarget.athleteId === a.id
                    }
                    onClick={() => {
                      setTarget({ kind: 'ATHLETE', athleteId: a.id });
                      setAthletesOpen(false);
                    }}
                  >
                    {a.name}
                  </button>
                ))}
              </div>
            </Collapse>
          </div>

          <div className="flex items-end gap-2">
            <textarea
              ref={noteInputRef}
              rows={1}
              className="kh-input !min-h-10 flex-1 resize-none overflow-hidden !py-2 !text-sm leading-snug"
              value={noteText}
              placeholder={t.coach.training.notePlaceholder}
              onChange={(e) => {
                setNoteText(e.target.value);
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
              type="submit"
              className="kh-btn pressable !min-h-10"
              data-variant="tone"
              data-tone="DAILY"
              disabled={!noteText.trim()}
              aria-label={t.common.add}
              title={t.common.add}
            >
              <Send size={15} />
            </button>
          </div>
        </form>

        {showAthleteNotes && (
          <Segmented<NotesViewFilter>
            className="w-full"
            onTile
            value={viewFilter}
            onChange={setViewFilter}
            label={t.coach.training.notesFilterLabel}
            options={[
              { value: 'ALL', label: t.common.all },
              { value: 'GROUP', label: t.coach.groups.groupLabel },
              { value: 'ATHLETES', label: t.coach.groups.athletes },
            ]}
          />
        )}

        {displayedNotes.length > 0 && (
          <div className="space-y-1.5">
            {displayedNotes.map((note) => {
              const resolvedTarget = resolveCoachNoteTarget(
                note,
                group,
                athleteMap,
                t.common.deletedItem,
              );
              const isEditing = editingId === note.id;
              const pinLabel = note.pinned ? t.coach.athletes.unpinNote : t.coach.athletes.pinNote;
              const timePart = note.loggedAt ? timeOf(note.loggedAt) : '';
              const metaLabel =
                note.date !== selectedDate
                  ? timePart
                    ? `${formatDay(note.date, lang, 'short')} · ${timePart}`
                    : formatDay(note.date, lang, 'short')
                  : timePart;

              return (
                <div key={note.id} className="kh-inner p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="kh-tag" data-tone={resolvedTarget.tone}>
                        {resolvedTarget.label}
                      </span>
                      {metaLabel && (
                        <span className="text-[11px] font-bold text-muted tabular-nums">
                          {metaLabel}
                        </span>
                      )}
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
                            onClick={() => saveEdit(note.id)}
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
                            onClick={() => onTogglePin(note.id)}
                            aria-label={pinLabel}
                            title={pinLabel}
                            aria-pressed={Boolean(note.pinned)}
                          >
                            <Pin
                              size={13}
                              className={cn(note.pinned ? 'fill-current text-ink' : 'text-muted')}
                            />
                          </button>
                          <button
                            type="button"
                            className="kh-mini-btn pressable !size-7"
                            onClick={() => startEdit(note)}
                            aria-label={t.common.edit}
                            title={t.common.edit}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            className="kh-mini-btn pressable !size-7"
                            onClick={() => onDeleteNote(note)}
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
                          saveEdit(note.id);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelEdit();
                        }
                      }}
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
          className="kh-btn pressable w-full"
          data-size="sm"
          data-on-tile="true"
          onClick={onOpenAllNotes}
        >
          <History size={14} /> {t.common.allNotes}
        </button>
      </div>
    </StoredTile>
  );
}
