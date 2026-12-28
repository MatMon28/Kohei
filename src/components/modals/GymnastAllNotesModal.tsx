import { ArrowRight, Pencil, Pin, RotateCcw, Trash2 } from 'lucide-react';
import { type ReactElement, useMemo, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import {
  deleteDailyNote,
  restoreDailyNote,
  toggleDailyNotePinned,
  updateDailyNote,
} from '../../context/actions';
import type { Apparatus, DailyNote } from '../../types';
import { getAttemptIndex, type UAttempt } from '../../utils/attempts';
import { formatDay, parseDay, timeOf, todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import {
  getAllDailyNotes,
  matchesNotesPeriod,
  type NotesPeriodFilterState,
} from '../../utils/notes';
import { fmt, matches } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, Mark, SearchInput, Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';
import { EmptyHint } from '../common/Tile';
import { NotesPeriodFilter } from './NotesPeriodFilter';

export interface GymnastAllNotesModalProps {
  onClose: () => void;
}

type NotesSource = 'ALL' | 'DAILY' | 'ATTEMPTS';

type FeedItem =
  | { kind: 'DAILY'; id: string; key: string; date: string; loggedAt: string; note: DailyNote }
  | {
      kind: 'ATTEMPT';
      id: string;
      key: string;
      date: string;
      loggedAt: string;
      attempt: UAttempt;
      targetName: string;
    };

const PAGE_SIZE = 20;

function createDefaultPeriod(): NotesPeriodFilterState {
  const today = todayKey();
  const d = parseDay(today);
  return {
    mode: 'ALL',
    dayDate: today,
    monthYear: d.getFullYear(),
    monthIndex: d.getMonth(),
    customFrom: '',
    customTo: '',
  };
}

function autoResizeTextarea(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

export function GymnastAllNotesModal({ onClose }: GymnastAllNotesModalProps): ReactElement {
  const { state, lang, t, mutate, apparatusList, apparatusName, skillName, resolveSkill } = useAppState();
  const { setSelectedDate, openModal, groupSessionView } = useAppUi();
  const canJumpToDay = !groupSessionView?.lockedDate;

  const [source, setSource] = useState<NotesSource>('ALL');
  const [query, setQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [period, setPeriod] = useState<NotesPeriodFilterState>(createDefaultPeriod);
  const [pinnedOnly, setPinnedOnly] = useState(false);

  const apparatusListKey = apparatusList.join(',');
  const [apparatusFilter, setApparatusFilter] = useState(() => ({
    key: apparatusListKey,
    set: new Set(apparatusList),
  }));
  const selectedApparatus = useMemo(
    () => (apparatusFilter.key === apparatusListKey ? apparatusFilter.set : new Set(apparatusList)),
    [apparatusFilter, apparatusListKey, apparatusList],
  );
  const allApparatusSelected = apparatusList.every((ap) => selectedApparatus.has(ap));

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');

  const routineById = useMemo(
    () => new Map(state.routines.map((r) => [r.id, r])),
    [state.routines],
  );
  const vaultById = useMemo(
    () => new Map(state.vaultAttempts.map((v) => [v.id, v])),
    [state.vaultAttempts],
  );

  const allItems = useMemo<FeedItem[]>(() => {
    const dailyNotes = getAllDailyNotes(state.dayMeta);
    const attemptNotes = getAttemptIndex(state).all.filter((a) => Boolean(a.notes?.trim()));

    const items: FeedItem[] = [];
    for (const note of dailyNotes) {
      items.push({
        kind: 'DAILY',
        id: note.id,
        key: `daily\u0000${note.date}\u0000${note.id}`,
        date: note.date,
        loggedAt: note.loggedAt,
        note,
      });
    }
    for (const attempt of attemptNotes) {
      let targetName: string;
      if (attempt.kind === 'skill') {
        const sk = attempt.targetId ? resolveSkill(attempt.targetId) : undefined;
        targetName = sk ? skillName(sk) : t.common.deletedItem;
      } else {
        const routine = attempt.targetId ? routineById.get(attempt.targetId) : undefined;
        targetName = routine?.name ?? vaultById.get(attempt.id)?.vaultName ?? t.common.deletedItem;
      }
      items.push({
        kind: 'ATTEMPT',
        id: attempt.id,
        key: `attempt\u0000${attempt.kind}\u0000${attempt.id}`,
        date: attempt.date,
        loggedAt: attempt.loggedAt,
        attempt,
        targetName,
      });
    }

    return items.sort(
      (a, b) => b.date.localeCompare(a.date) || b.loggedAt.localeCompare(a.loggedAt),
    );
  }, [
    state,
    resolveSkill,
    skillName,
    routineById,
    vaultById,
    t.common.deletedItem,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim();
    return allItems.filter((item) => {
      if (source === 'DAILY' && item.kind !== 'DAILY') return false;
      if (source === 'ATTEMPTS' && item.kind !== 'ATTEMPT') return false;
      if (!matchesNotesPeriod(item.date, period)) return false;

      if (pinnedOnly) {
        if (item.kind !== 'DAILY' || !item.note.pinned) return false;
      }

      if (item.kind === 'ATTEMPT' && !selectedApparatus.has(item.attempt.apparatus)) {
        return false;
      }

      if (q) {
        if (item.kind === 'DAILY') {
          if (!matches(q, item.note.text)) return false;
        } else {
          if (
            !matches(
              q,
              item.targetName,
              item.attempt.notes ?? '',
              apparatusName(item.attempt.apparatus),
            )
          ) {
            return false;
          }
        }
      }

      return true;
    });
  }, [allItems, source, period, pinnedOnly, selectedApparatus, query, apparatusName]);

  const apparatusKey = [...selectedApparatus].sort().join(',');
  const periodKey = `${period.mode}\u0000${period.dayDate}\u0000${period.monthYear}-${period.monthIndex}\u0000${period.customFrom}\u0000${period.customTo}`;
  const filterKey = `${source}\u0000${query}\u0000${periodKey}\u0000${pinnedOnly}\u0000${apparatusKey}`;

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setVisibleCount(PAGE_SIZE);
  }

  const visibleItems = filteredItems.slice(0, visibleCount);
  const remaining = filteredItems.length - visibleItems.length;

  const hasActiveFilters = Boolean(
    query.trim() || period.mode !== 'ALL' || pinnedOnly || !allApparatusSelected,
  );

  const resetFilters = () => {
    setQuery('');
    setPeriod(createDefaultPeriod());
    setPinnedOnly(false);
    setApparatusFilter({ key: apparatusListKey, set: new Set(apparatusList) });
  };

  const toggleApparatus = (ap: Apparatus) => {
    setApparatusFilter((prev) => {
      const next = new Set(prev.key === apparatusListKey ? prev.set : apparatusList);
      if (next.has(ap)) next.delete(ap);
      else next.add(ap);
      return { key: apparatusListKey, set: next };
    });
  };

  const startEditDaily = (itemKey: string, note: DailyNote) => {
    setEditingKey(itemKey);
    setDraftText(note.text);
  };

  const cancelEditDaily = () => {
    setEditingKey(null);
    setDraftText('');
  };

  const saveEditDaily = (note: DailyNote) => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    mutate((s) => updateDailyNote(s, note.date, note.id, trimmed, new Date().toISOString(), uid()));
    setEditingKey(null);
    setDraftText('');
  };

  const removeDaily = (itemKey: string, note: DailyNote) => {
    if (editingKey === itemKey) {
      setEditingKey(null);
      setDraftText('');
    }
    mutate((s) => deleteDailyNote(s, note.date, note.id));
    offerRemovalUndo(
      () => mutate((s) => restoreDailyNote(s, note.date, note)),
      { label: t.common.deleted },
    );
  };

  const jumpToDay = (date: string) => {
    setSelectedDate(date);
    onClose();
  };

  return (
    <Modal
      title={t.common.allNotes}
      tone="DAILY"
      wide
      tall
      hideHeaderOnScroll
      onClose={onClose}
      footer={(
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="solid"
          onClick={onClose}
        >
          {t.common.done}
        </button>
      )}
    >
      <div className="space-y-3">
        <Segmented<NotesSource>
          uniform
          className="w-full"
          value={source}
          onChange={setSource}
          label={t.common.allNotes}
          options={[
            { value: 'ALL', label: t.common.all },
            { value: 'DAILY', label: t.daily.sourceDaily },
            { value: 'ATTEMPTS', label: t.daily.sourceAttempts },
          ]}
        />

        <div className="flex items-center gap-2">
          <SearchInput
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
          <div className="space-y-3 rounded-2xl border border-line bg-inset p-3">
            <NotesPeriodFilter value={period} onChange={setPeriod} tone="DAILY" />

            {source !== 'ATTEMPTS' && (
              <div className="flex flex-wrap items-center gap-1.5">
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
            )}

            {source !== 'DAILY' && (
              <div
                className="flex flex-wrap justify-center gap-1.5"
                role="group"
                aria-label={t.common.apparatus}
              >
                {apparatusList.map((ap) => (
                  <button
                    key={ap}
                    type="button"
                    className="kh-ap-circle pressable"
                    data-tone={ap}
                    data-toggle-hold-label={apparatusName(ap)}
                    aria-pressed={selectedApparatus.has(ap)}
                    aria-label={apparatusName(ap)}
                    title={apparatusName(ap)}
                    onClick={() => toggleApparatus(ap)}
                  >
                    <ApparatusIcon apparatus={ap} size={17} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </Collapse>

        {allItems.length === 0 ? (
          <EmptyHint variant="inset">{t.coach.athletes.noNotesYet}</EmptyHint>
        ) : filteredItems.length === 0 ? (
          <EmptyHint variant="inset">{t.common.noMatchingNotes}</EmptyHint>
        ) : (
          <div className="space-y-2.5">
            {visibleItems.map((item) => {
              if (item.kind === 'DAILY') {
                const { note } = item;
                const isEditing = editingKey === item.key;
                const pinLabel = note.pinned ? t.coach.athletes.unpinNote : t.coach.athletes.pinNote;

                return (
                  <article key={item.key} className="rounded-2xl border border-line bg-card p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        {source === 'ALL' && (
                          <span className="kh-tag" data-tone="DAILY">
                            {t.daily.sourceDaily}
                          </span>
                        )}
                        <span className="text-[11px] font-bold tabular-nums text-muted">
                          {formatDay(note.date, lang, 'short')}
                          {note.loggedAt ? ` · ${timeOf(note.loggedAt)}` : ''}
                        </span>
                      </div>

                      <div className="flex flex-none items-center gap-0.5">
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          data-tone={note.pinned ? 'DAILY' : undefined}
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
                            size={14}
                            data-tone-ink={note.pinned ? '' : undefined}
                            className={note.pinned ? 'fill-current text-tone-ink' : undefined}
                          />
                        </button>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          aria-label={t.common.edit}
                          title={t.common.edit}
                          onClick={() => startEditDaily(item.key, note)}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          aria-label={t.common.delete}
                          title={t.common.delete}
                          onClick={() => removeDaily(item.key, note)}
                        >
                          <Trash2 size={13} />
                        </button>
                        {canJumpToDay && (
                          <button
                            type="button"
                            className="kh-mini-btn pressable !size-7"
                            aria-label={t.common.jumpToDay}
                            title={t.common.jumpToDay}
                            onClick={() => jumpToDay(note.date)}
                          >
                            <ArrowRight size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          ref={autoResizeTextarea}
                          autoFocus
                          rows={2}
                          className="kh-input min-h-[2.75rem] w-full resize-none overflow-hidden text-sm font-semibold text-ink"
                          value={draftText}
                          onChange={(e) => {
                            setDraftText(e.target.value);
                            autoResizeTextarea(e.currentTarget);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              cancelEditDaily();
                            }
                          }}
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            className="kh-btn pressable"
                            data-size="sm"
                            onClick={cancelEditDaily}
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="button"
                            className="kh-btn pressable"
                            data-size="sm"
                            data-variant="tone"
                            disabled={!draftText.trim()}
                            onClick={() => saveEditDaily(note)}
                          >
                            {t.common.save}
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

              const { attempt, targetName } = item;
              return (
                <article
                  key={item.key}
                  className="space-y-2 rounded-2xl border border-line bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span
                        data-tone={attempt.apparatus}
                        data-tone-ink
                        className="grid size-8 flex-none place-items-center rounded-xl bg-tone text-tone-ink"
                        aria-label={apparatusName(attempt.apparatus)}
                        title={apparatusName(attempt.apparatus)}
                      >
                        <ApparatusIcon apparatus={attempt.apparatus} size={17} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="break-words text-sm font-extrabold leading-snug text-ink">
                            {targetName}
                          </span>
                          <Mark ok={attempt.nailed} size="xs" />
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums text-muted">
                          <span>
                            {formatDay(attempt.date, lang, 'short')}
                            {attempt.loggedAt ? ` · ${timeOf(attempt.loggedAt)}` : ''}
                          </span>
                          {attempt.routineType && (
                            <span className="kh-tag">{t.routineType[attempt.routineType]}</span>
                          )}
                          {attempt.environmentTag && (
                            <span className="kh-tag" data-tone="SR">
                              {t.env[attempt.environmentTag]}
                            </span>
                          )}
                          {attempt.landing && (
                            <span
                              className="kh-tag"
                              data-tone={
                                attempt.landing === 'STUCK'
                                  ? 'OK'
                                  : attempt.landing === 'FALL'
                                    ? 'FAIL'
                                    : 'NEUTRAL'
                              }
                            >
                              {t.landing[attempt.landing]}
                            </span>
                          )}
                          {attempt.execution !== undefined && (
                            <span className="kh-tag" data-tone="PB">
                              {fmt(t.log.score, { n: attempt.execution })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-none items-center gap-0.5">
                      <button
                        type="button"
                        className="kh-mini-btn pressable !size-7"
                        aria-label={t.log.editAttempt}
                        title={t.log.editAttempt}
                        onClick={() =>
                          openModal({ type: 'attempt', kind: attempt.kind, attemptId: attempt.id })
                        }
                      >
                        <Pencil size={13} />
                      </button>
                      {canJumpToDay && (
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          aria-label={t.common.jumpToDay}
                          title={t.common.jumpToDay}
                          onClick={() => jumpToDay(attempt.date)}
                        >
                          <ArrowRight size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-line pt-2">
                    <p className="whitespace-pre-wrap break-words text-sm font-semibold text-ink">
                      {attempt.notes}
                    </p>
                  </div>
                </article>
              );
            })}

            {remaining > 0 && (
              <button
                type="button"
                className="kh-btn pressable w-full"
                data-size="sm"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                {fmt(t.common.showMoreLeft, { n: remaining })}
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
