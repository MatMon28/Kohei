import { ArrowRight, Check, ChevronDown, Pencil, Pin, RotateCcw, Trash2, X } from 'lucide-react';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteCoachNote,
  restoreCoachNote,
  toggleCoachNotePinned,
  updateCoachNote,
} from '../../../context/actions';
import { useAppState, useAppUi } from '../../../context/AppContext';
import type { CoachGroup, CoachNote } from '../../../types';
import { cn } from '../../../utils/cn';
import { formatDay, parseDay, shiftDay, timeOf, todayKey } from '../../../utils/dates';
import {
  matchesNotesPeriod,
  resolveCoachNoteTarget,
  type NotesPeriodFilterState,
  type ResolvedCoachNoteTarget,
} from '../../../utils/notes';
import { fmt, matches } from '../../../utils/search';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { Collapse } from '../../common/Collapse';
import { FilterToggleButton, SearchInput } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { EmptyHint } from '../../common/Tile';
import { NotesPeriodFilter } from '../../modals/NotesPeriodFilter';

export interface CoachAllNotesModalProps {
  groupId: string;
  onJumpToDay?: (date: string, groupId?: string) => void;
  onClose: () => void;
}

type TargetFilterKind = 'ALL' | 'GROUP' | 'SUBGROUP' | 'ATHLETE';

const PAGE_SIZE = 20;

function createDefaultPeriod(today: string): NotesPeriodFilterState {
  const date = parseDay(today);
  return {
    mode: 'ALL',
    dayDate: today,
    monthYear: date.getFullYear(),
    monthIndex: date.getMonth(),
    customFrom: shiftDay(today, -29),
    customTo: today,
  };
}

function autoResize(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

interface CoachNoteCardProps {
  note: CoachNote;
  noteGroup: CoachGroup | undefined;
  target: ResolvedCoachNoteTarget;
  showGroupTag: boolean;
  onJumpToDay: (note: CoachNote) => void;
}

function CoachNoteCard({
  note,
  noteGroup,
  target,
  showGroupTag,
  onJumpToDay,
}: CoachNoteCardProps): ReactElement {
  const { lang, t, mutate } = useAppState();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.text);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    autoResize(el);
  }, [editing]);

  const startEdit = () => {
    setDraft(note.text);
    setEditing(true);
  };

  const cancelEdit = () => {
    setDraft(note.text);
    setEditing(false);
  };

  const saveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    mutate((s) => updateCoachNote(s, note.id, trimmed));
    setEditing(false);
  };

  const handleDelete = () => {
    mutate((s) => deleteCoachNote(s, note.id));
    offerRemovalUndo(() => mutate((s) => restoreCoachNote(s, note)), { label: t.common.deleted });
  };

  const loggedTime = note.loggedAt ? timeOf(note.loggedAt) : '';
  const canSave = draft.trim().length > 0;

  return (
    <article className="rounded-2xl border border-line bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {showGroupTag && noteGroup && (
            <span className="kh-tag" data-tone={noteGroup.tone}>
              {noteGroup.name}
            </span>
          )}
          <span className="kh-tag" data-tone={target.tone}>
            {target.label}
          </span>
          <span className="text-xs font-semibold tabular-nums text-muted">
            {formatDay(note.date, lang, 'short')}
            {loggedTime ? ` · ${loggedTime}` : ''}
          </span>
        </div>

        <div className="flex flex-none items-center gap-0.5">
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            data-tone={note.pinned ? 'DAILY' : undefined}
            aria-pressed={Boolean(note.pinned)}
            aria-label={note.pinned ? t.coach.athletes.unpinNote : t.coach.athletes.pinNote}
            title={note.pinned ? t.coach.athletes.unpinNote : t.coach.athletes.pinNote}
            onClick={() => mutate((s) => toggleCoachNotePinned(s, note.id))}
          >
            <Pin size={14} className={cn(note.pinned && 'fill-current')} />
          </button>
          {!editing && (
            <>
              <button
                type="button"
                className="kh-mini-btn pressable !size-7"
                aria-label={t.common.edit}
                title={t.common.edit}
                onClick={startEdit}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                className="kh-mini-btn pressable !size-7"
                aria-label={t.common.delete}
                title={t.common.delete}
                onClick={handleDelete}
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            aria-label={t.common.jumpToDay}
            title={t.common.jumpToDay}
            onClick={() => onJumpToDay(note)}
          >
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea
            ref={textareaRef}
            className="kh-input w-full resize-none overflow-hidden text-sm font-semibold leading-snug"
            rows={2}
            value={draft}
            aria-label={t.common.edit}
            onChange={(e) => {
              setDraft(e.target.value);
              autoResize(e.currentTarget);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                cancelEdit();
              } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                saveEdit();
              }
            }}
          />
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              className="kh-mini-btn pressable !size-7"
              aria-label={t.common.cancel}
              title={t.common.cancel}
              onClick={cancelEdit}
            >
              <X size={14} />
            </button>
            <button
              type="button"
              className="kh-mini-btn pressable !size-7"
              data-tone="DAILY"
              disabled={!canSave}
              aria-label={t.common.save}
              title={t.common.save}
              onClick={saveEdit}
            >
              <Check size={14} />
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm font-semibold text-ink">
          {note.text}
        </p>
      )}
    </article>
  );
}

export function CoachAllNotesModal({
  groupId,
  onJumpToDay,
  onClose,
}: CoachAllNotesModalProps): ReactElement {
  const { state, t } = useAppState();
  const { setSelectedDate } = useAppUi();
  const today = todayKey();

  const groupMap = useMemo(
    () => new Map(state.coachGroups.map((g) => [g.id, g])),
    [state.coachGroups],
  );
  const athleteMap = useMemo(
    () => new Map(state.coachAthletes.map((a) => [a.id, a])),
    [state.coachAthletes],
  );

  const initialGroupId = groupId && groupMap.has(groupId) ? groupId : 'ALL';

  const [query, setQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [period, setPeriod] = useState<NotesPeriodFilterState>(() => createDefaultPeriod(today));
  const [selectedGroupId, setSelectedGroupId] = useState<string>(initialGroupId);
  const [targetKind, setTargetKind] = useState<TargetFilterKind>('ALL');
  const [targetSubgroupId, setTargetSubgroupId] = useState('');
  const [targetAthleteId, setTargetAthleteId] = useState('');
  const [athletesOpen, setAthletesOpen] = useState(false);
  const [pinnedOnly, setPinnedOnly] = useState(false);

  const availableGroups = useMemo(
    () =>
      state.coachGroups.filter(
        (g) => (!g.archived && !g.isTemporary) || g.id === initialGroupId,
      ),
    [state.coachGroups, initialGroupId],
  );

  const selectedGroup = selectedGroupId !== 'ALL' ? groupMap.get(selectedGroupId) : undefined;

  const targetAthletes = useMemo(() => {
    const list = selectedGroup
      ? state.coachAthletes.filter((a) => a.groupIds.includes(selectedGroup.id))
      : state.coachAthletes;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [selectedGroup, state.coachAthletes]);

  const groupAthleteIds = useMemo(
    () => new Set(targetAthletes.map((a) => a.id)),
    [targetAthletes],
  );

  const selectedAthlete = targetAthleteId ? athleteMap.get(targetAthleteId) : undefined;

  const hasActiveFilters =
    Boolean(query.trim()) ||
    period.mode !== 'ALL' ||
    selectedGroupId !== initialGroupId ||
    targetKind !== 'ALL' ||
    pinnedOnly;

  const resetFilters = () => {
    setQuery('');
    setPeriod(createDefaultPeriod(today));
    setSelectedGroupId(initialGroupId);
    setTargetKind('ALL');
    setTargetSubgroupId('');
    setTargetAthleteId('');
    setAthletesOpen(false);
    setPinnedOnly(false);
  };

  const handleSelectGroup = (nextGroupId: string) => {
    if (nextGroupId === selectedGroupId) return;
    setSelectedGroupId(nextGroupId);
    setTargetKind('ALL');
    setTargetSubgroupId('');
    setTargetAthleteId('');
    setAthletesOpen(false);
  };

  const handleToggleAthletes = () => {
    setAthletesOpen((v) => !v);
    setTargetKind('ATHLETE');
    setTargetSubgroupId('');
  };

  const filteredEntries = useMemo(() => {
    const entries: Array<{
      note: CoachNote;
      noteGroup: CoachGroup | undefined;
      target: ResolvedCoachNoteTarget;
    }> = [];

    for (const note of state.coachNotes) {
      if (pinnedOnly && !note.pinned) continue;
      if (!matchesNotesPeriod(note.date, period)) continue;

      if (selectedGroup) {
        const belongsToGroup =
          note.groupId === selectedGroup.id ||
          (!note.groupId && Boolean(note.athleteId && groupAthleteIds.has(note.athleteId)));
        if (!belongsToGroup) continue;

        if (targetKind === 'GROUP') {
          const hasValidSubgroup =
            Boolean(note.subgroupId) &&
            selectedGroup.subgroups.some((sg) => sg.id === note.subgroupId);
          if (note.athleteId || hasValidSubgroup) continue;
        } else if (targetKind === 'SUBGROUP') {
          if (note.athleteId || note.subgroupId !== targetSubgroupId) continue;
        } else if (targetKind === 'ATHLETE') {
          if (!note.athleteId) continue;
          if (targetAthleteId && note.athleteId !== targetAthleteId) continue;
        }
      } else {
        if (targetKind === 'GROUP' && note.athleteId) continue;
        if (targetKind === 'ATHLETE') {
          if (!note.athleteId) continue;
          if (targetAthleteId && note.athleteId !== targetAthleteId) continue;
        }
      }

      const noteGroup = selectedGroup ?? (note.groupId ? groupMap.get(note.groupId) : undefined);
      const target = resolveCoachNoteTarget(note, noteGroup, athleteMap, t.common.deletedItem);

      if (query.trim() && !matches(query, note.text, target.label, noteGroup?.name)) {
        continue;
      }

      entries.push({ note, noteGroup, target });
    }

    entries.sort(
      (a, b) =>
        b.note.date.localeCompare(a.note.date) ||
        b.note.loggedAt.localeCompare(a.note.loggedAt),
    );
    return entries;
  }, [
    state.coachNotes,
    pinnedOnly,
    period,
    selectedGroup,
    groupAthleteIds,
    targetKind,
    targetSubgroupId,
    targetAthleteId,
    groupMap,
    athleteMap,
    t.common.deletedItem,
    query,
  ]);

  const filterKey = [
    query,
    period.mode,
    period.dayDate,
    period.monthYear,
    period.monthIndex,
    period.customFrom,
    period.customTo,
    selectedGroupId,
    targetKind,
    targetSubgroupId,
    targetAthleteId,
    pinnedOnly ? '1' : '0',
  ].join('\u0000');

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setVisibleCount(PAGE_SIZE);
  }

  const visibleEntries = filteredEntries.slice(0, visibleCount);
  const remainingCount = filteredEntries.length - visibleCount;

  const handleJumpToDay = (note: CoachNote) => {
    if (onJumpToDay) {
      onJumpToDay(note.date, note.groupId || undefined);
    } else {
      setSelectedDate(note.date);
    }
    onClose();
  };

  const athletesChipLabel =
    !athletesOpen && selectedAthlete ? selectedAthlete.name : t.coach.groups.athletes;

  return (
    <Modal
      title={t.common.allNotes}
      tone="DAILY"
      wide
      tall
      hideHeaderOnScroll
      onClose={onClose}
      footer={
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="solid"
          onClick={onClose}
        >
          {t.common.done}
        </button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <SearchInput
            type="text"
            className="flex-1"
            value={query}
            onChange={setQuery}
            onClear={() => setQuery('')}
            clearLabel={t.common.clear}
            placeholder={t.common.searchNotes}
          />
          {hasActiveFilters && (
            <button
              type="button"
              className="kh-icon-btn pressable flex-none border border-line bg-card"
              onClick={resetFilters}
              aria-label={t.common.resetFilters}
              title={t.common.resetFilters}
            >
              <RotateCcw size={16} />
            </button>
          )}
          <FilterToggleButton
            open={filtersOpen}
            onToggle={() => setFiltersOpen((v) => !v)}
            label={t.common.filters}
          />
        </div>

        <Collapse open={filtersOpen}>
          <div className="kh-inner space-y-3 border border-line p-3">
            <NotesPeriodFilter value={period} onChange={setPeriod} tone="DAILY" />

            <div>
              <div className="kh-label">{t.coach.groups.groupLabel}</div>
              <div
                role="group"
                aria-label={t.coach.groups.groupLabel}
                className="flex flex-wrap gap-1.5"
              >
                <button
                  type="button"
                  className="kh-chip pressable !min-h-8 !text-xs"
                  aria-pressed={selectedGroupId === 'ALL'}
                  onClick={() => handleSelectGroup('ALL')}
                >
                  {t.coach.schedule.allGroupsChip}
                </button>
                {availableGroups.map((group) => (
                  <button
                    key={group.id}
                    type="button"
                    className="kh-chip pressable !min-h-8 !text-xs"
                    data-tone={group.tone}
                    aria-pressed={selectedGroupId === group.id}
                    onClick={() => handleSelectGroup(group.id)}
                  >
                    {group.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="kh-label">{t.coach.training.targetLabel}</div>
              <div
                role="group"
                aria-label={t.coach.training.targetLabel}
                className="flex flex-wrap gap-1.5"
              >
                <button
                  type="button"
                  className="kh-chip pressable !min-h-8 !text-xs"
                  aria-pressed={targetKind === 'ALL'}
                  onClick={() => {
                    setTargetKind('ALL');
                    setTargetSubgroupId('');
                    setTargetAthleteId('');
                    setAthletesOpen(false);
                  }}
                >
                  {t.common.all}
                </button>

                {selectedGroup ? (
                  <>
                    <button
                      type="button"
                      className="kh-chip pressable !min-h-8 !text-xs"
                      data-tone={selectedGroup.tone}
                      aria-pressed={targetKind === 'GROUP'}
                      onClick={() => {
                        setTargetKind('GROUP');
                        setTargetSubgroupId('');
                        setTargetAthleteId('');
                        setAthletesOpen(false);
                      }}
                    >
                      {selectedGroup.name}
                    </button>
                    {selectedGroup.subgroups.map((sg) => (
                      <button
                        key={sg.id}
                        type="button"
                        className="kh-chip pressable !min-h-8 !text-xs"
                        data-tone={selectedGroup.tone}
                        aria-pressed={targetKind === 'SUBGROUP' && targetSubgroupId === sg.id}
                        onClick={() => {
                          setTargetKind('SUBGROUP');
                          setTargetSubgroupId(sg.id);
                          setTargetAthleteId('');
                          setAthletesOpen(false);
                        }}
                      >
                        {sg.name}
                      </button>
                    ))}
                  </>
                ) : (
                  <button
                    type="button"
                    className="kh-chip pressable !min-h-8 !text-xs"
                    aria-pressed={targetKind === 'GROUP'}
                    onClick={() => {
                      setTargetKind('GROUP');
                      setTargetSubgroupId('');
                      setTargetAthleteId('');
                      setAthletesOpen(false);
                    }}
                  >
                    {t.coach.groups.groupLabel}
                  </button>
                )}

                {targetAthletes.length > 0 && (
                  <button
                    type="button"
                    className="kh-chip pressable inline-flex !min-h-8 items-center gap-1 !text-xs"
                    data-tone={targetKind === 'ATHLETE' ? 'SR' : undefined}
                    aria-expanded={athletesOpen}
                    aria-pressed={targetKind === 'ATHLETE'}
                    onClick={handleToggleAthletes}
                  >
                    <span>{athletesChipLabel}</span>
                    <ChevronDown
                      size={13}
                      className={cn('transition-transform duration-200', athletesOpen && 'rotate-180')}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>

              {targetAthletes.length > 0 && (
                <Collapse open={athletesOpen}>
                  <div
                    role="group"
                    aria-label={t.coach.groups.athletes}
                    className="flex flex-wrap gap-1.5 pt-2"
                  >
                    {targetAthletes.map((athlete) => (
                      <button
                        key={athlete.id}
                        type="button"
                        className="kh-chip pressable !min-h-8 !text-xs"
                        data-tone="SR"
                        aria-pressed={targetKind === 'ATHLETE' && targetAthleteId === athlete.id}
                        onClick={() => {
                          setTargetKind('ATHLETE');
                          setTargetSubgroupId('');
                          setTargetAthleteId((cur) => (cur === athlete.id ? '' : athlete.id));
                        }}
                      >
                        {athlete.name}
                      </button>
                    ))}
                  </div>
                </Collapse>
              )}
            </div>

            <div>
              <button
                type="button"
                className="kh-chip pressable !min-h-8 !text-xs"
                data-tone="DAILY"
                aria-pressed={pinnedOnly}
                onClick={() => setPinnedOnly((v) => !v)}
              >
                <Pin size={12} /> {t.common.pinnedOnly}
              </button>
            </div>
          </div>
        </Collapse>

        {state.coachNotes.length === 0 ? (
          <EmptyHint variant="inset">{t.coach.athletes.noNotesYet}</EmptyHint>
        ) : filteredEntries.length === 0 ? (
          <EmptyHint variant="inset">{t.common.noMatchingNotes}</EmptyHint>
        ) : (
          <div className="space-y-2">
            {visibleEntries.map(({ note, noteGroup, target }) => (
              <CoachNoteCard
                key={note.id}
                note={note}
                noteGroup={noteGroup}
                target={target}
                showGroupTag={selectedGroupId === 'ALL' && target.kind !== 'GROUP'}
                onJumpToDay={handleJumpToDay}
              />
            ))}
            {remainingCount > 0 && (
              <button
                type="button"
                className="kh-btn pressable w-full"
                data-size="sm"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                {fmt(t.common.showMoreLeft, { n: remainingCount })}
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
