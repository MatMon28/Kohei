import {
  Archive, ArchiveRestore, Copy, GripVertical, ListMusic, Pencil, Play, Plus, Star, Trash2, Users, X,
} from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import {
  reorderMusicAssignments,
  setMusicAssignmentArchived,
  setPrimaryGymnastSong,
} from '../../context/actions';
import type {
  CoachAthlete, CoachGroup, CoachMusicAssignment, CoachMusicMark, CoachMusicTrack, PrepPlan,
} from '../../types';
import { effectiveDurationOf, formatAudioDuration, formatAudioPlayhead, type MusicQueueItem } from '../../utils/musicQueue';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ArchivedDisclosure, EmptyHint, ExpandRow, StoredTile } from '../common/Tile';

export function MusicGroupChips({
  groups,
  value,
  onChange,
  allLabel,
  unassignedLabel,
}: {
  groups: CoachGroup[];
  value: string;
  onChange: (next: string) => void;
  allLabel: string;
  unassignedLabel: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
        aria-pressed={value === 'ALL'}
        onClick={() => onChange('ALL')}
      >
        {allLabel}
      </button>
      {groups.map((g) => (
        <button
          key={g.id}
          type="button"
          data-tone={g.tone}
          className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
          aria-pressed={value === g.id}
          onClick={() => onChange(value === g.id ? 'ALL' : g.id)}
        >
          {g.name}
        </button>
      ))}
      <button
        type="button"
        className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
        aria-pressed={value === 'UNASSIGNED'}
        onClick={() => onChange(value === 'UNASSIGNED' ? 'ALL' : 'UNASSIGNED')}
      >
        {unassignedLabel}
      </button>
    </div>
  );
}

export function AssignmentRow({
  assignment,
  track,
  showMainStar,
  onPlay,
  onSetMain,
  onTrim,
  onCopy,
  onToggleArchive,
  onDelete,
  dragHandle,
}: {
  assignment: CoachMusicAssignment;
  track: CoachMusicTrack;
  showMainStar?: boolean;
  onPlay: () => void;
  onSetMain?: () => void;
  onTrim: () => void;
  onCopy: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  dragHandle?: ReactNode;
}) {
  const { t } = useApp();
  const effDur = effectiveDurationOf({
    trimStartSec: assignment.trimStartSec,
    trimEndSec: assignment.trimEndSec,
    leadInSilenceSec: assignment.leadInSilenceSec,
    durationSeconds: track.durationSeconds,
  });
  const archiveLabel = assignment.archived ? t.music.unarchive : t.music.archive;

  return (
    <div className="flex items-center gap-1.5 rounded-xl border border-line bg-inset px-2.5 py-2">
      {dragHandle}
      <button
        type="button"
        className="kh-btn pressable !size-8 !min-h-0 shrink-0 !rounded-full !p-0"
        data-size="sm"
        data-variant="tone"
        data-tone="PH"
        aria-label={t.music.play}
        title={t.music.play}
        onClick={onPlay}
      >
        <Play size={13} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-extrabold text-ink">{track.title}</span>
          {showMainStar && assignment.isPrimary && (
            <span className="kh-tag shrink-0" data-tone="PH">
              {t.music.mainBadge}
            </span>
          )}
        </div>
        <div className="text-[11px] font-semibold tabular-nums text-muted">
          {formatAudioDuration(effDur)}
          {assignment.leadInSilenceSec > 0 ? ` · +${assignment.leadInSilenceSec}s` : ''}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {showMainStar && !assignment.archived && onSetMain && (
          <button
            type="button"
            className="kh-mini-btn pressable !size-8"
            title={t.music.setMain}
            aria-label={t.music.setMain}
            onClick={onSetMain}
          >
            <Star size={14} fill={assignment.isPrimary ? 'currentColor' : 'none'} />
          </button>
        )}
        <button
          type="button"
          className="kh-mini-btn pressable !size-8"
          title={t.common.edit}
          aria-label={t.common.edit}
          onClick={onTrim}
        >
          <Pencil size={14} />
        </button>
        <button
          type="button"
          className="kh-mini-btn pressable !size-8"
          title={t.music.copyLink}
          aria-label={t.music.copyLink}
          onClick={onCopy}
        >
          <Copy size={14} />
        </button>
        <button
          type="button"
          className="kh-mini-btn pressable !size-8"
          title={archiveLabel}
          aria-label={archiveLabel}
          onClick={onToggleArchive}
        >
          {assignment.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
        </button>
        <button
          type="button"
          className="kh-mini-btn pressable !size-8"
          title={t.music.deleteTrack}
          aria-label={t.music.deleteTrack}
          onClick={onDelete}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

export function ReorderableAssignmentList({
  targetType,
  targetId,
  assignments,
  trackById,
  onPlay,
  onTrim,
  onCopy,
  onToggleArchive,
  onDelete,
}: {
  targetType: 'PREP_PLAN' | 'FOLDER';
  targetId: string;
  assignments: CoachMusicAssignment[];
  trackById: Map<string, CoachMusicTrack>;
  onPlay: (assignmentId: string) => void;
  onTrim: (assignmentId: string) => void;
  onCopy: (assignmentId: string) => void;
  onToggleArchive: (assignmentId: string, archived: boolean) => void;
  onDelete: (assignmentId: string) => void;
}) {
  const { mutate, t } = useApp();
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(
    assignments.length,
    (from, to) => {
      const ids = assignments.map((a) => a.id);
      const [moved] = ids.splice(from, 1);
      if (!moved) return;
      ids.splice(to, 0, moved);
      mutate((prev) => reorderMusicAssignments(prev, targetType, targetId, ids));
    },
  );

  return (
    <div className="space-y-1.5">
      {assignments.map((a, idx) => {
        const track = trackById.get(a.trackId);
        if (!track) return null;
        return (
          <div
            key={a.id}
            ref={registerRow(idx)}
            {...getRowDragProps(idx)}
            className={dragIndex === idx ? 'opacity-70' : undefined}
          >
            <AssignmentRow
              assignment={a}
              track={track}
              onPlay={() => onPlay(a.id)}
              onTrim={() => onTrim(a.id)}
              onCopy={() => onCopy(a.id)}
              onToggleArchive={() => onToggleArchive(a.id, !a.archived)}
              onDelete={() => onDelete(a.id)}
              dragHandle={
                assignments.length > 1 ? (
                  <button
                    type="button"
                    className="cursor-grab touch-none text-muted"
                    aria-label={t.common.dragToReorder}
                    title={t.common.dragToReorder}
                    {...getHandleProps(idx)}
                  >
                    <GripVertical size={14} />
                  </button>
                ) : undefined
              }
            />
          </div>
        );
      })}
    </div>
  );
}

function ArchivedAssignmentList({
  archived,
  trackById,
  open,
  onToggle,
  onPlay,
  onDelete,
}: {
  archived: CoachMusicAssignment[];
  trackById: Map<string, CoachMusicTrack>;
  open: boolean;
  onToggle: () => void;
  onPlay: (assignmentId: string) => void;
  onDelete: (assignmentId: string) => void;
}) {
  const { mutate, openModal, t } = useApp();
  if (archived.length === 0) return null;
  return (
    <div className="pt-1">
      <ArchivedDisclosure
        label={t.music.archivedCount.replace('{n}', String(archived.length))}
        open={open}
        onToggle={onToggle}
      >
        {archived.map((a) => {
          const tr = trackById.get(a.trackId);
          if (!tr) return null;
          return (
            <AssignmentRow
              key={a.id}
              assignment={a}
              track={tr}
              onPlay={() => onPlay(a.id)}
              onTrim={() => openModal({ type: 'musicTrim', assignmentId: a.id })}
              onCopy={() => openModal({ type: 'musicCopy', sourceAssignmentId: a.id })}
              onToggleArchive={() => mutate((prev) => setMusicAssignmentArchived(prev, a.id, false))}
              onDelete={() => onDelete(a.id)}
            />
          );
        })}
      </ArchivedDisclosure>
    </div>
  );
}

export interface GymnastGroupEntry {
  id: string;
  name: string;
  tone: string;
  athletes: Array<{
    athlete: CoachAthlete;
    active: CoachMusicAssignment[];
    archived: CoachMusicAssignment[];
  }>;
}

export function GymnastMusicSection({
  gymnastGroups,
  trackById,
  openGroups,
  openAthletes,
  openArchivedStrip,
  compact = false,
  spanFull = false,
  onToggleGroup,
  onToggleAthlete,
  onToggleArchived,
  onPlayGymnast,
  onToggleArchive,
  onDeleteAssignment,
}: {
  gymnastGroups: GymnastGroupEntry[];
  trackById: Map<string, CoachMusicTrack>;
  openGroups: Record<string, boolean>;
  openAthletes: Record<string, boolean>;
  openArchivedStrip: Record<string, boolean>;
  compact?: boolean;
  spanFull?: boolean;
  onToggleGroup: (id: string, next: boolean) => void;
  onToggleAthlete: (key: string, next: boolean) => void;
  onToggleArchived: (key: string, next: boolean) => void;
  onPlayGymnast: (athleteId: string, groupId: string, assignmentId: string) => void;
  onToggleArchive: (assignmentId: string, archived: boolean) => void;
  onDeleteAssignment: (assignmentId: string) => void;
}) {
  const { mutate, openModal, t } = useApp();
  const activeTrackCount = gymnastGroups.reduce(
    (sum, g) => sum + g.athletes.reduce((aSum, entry) => aSum + entry.active.length, 0),
    0,
  );
  const archivedTrackCount = gymnastGroups.reduce(
    (sum, g) => sum + g.athletes.reduce((aSum, entry) => aSum + entry.archived.length, 0),
    0,
  );
  const isEmpty = gymnastGroups.length === 0;
  const summaryLabel = isEmpty
    ? t.music.noTracksShort
    : activeTrackCount > 0
      ? t.music.songsCount.replace('{n}', String(activeTrackCount))
      : t.music.archivedCount.replace('{n}', String(archivedTrackCount));
  return (
    <StoredTile
      id="coach-music-gymnasts"
      tileKey="coach-music:gymnasts"
      tone="FX"
      icon={<Users size={18} />}
      code={t.music.sectionGymnasts}
      label={t.music.sectionGymnasts}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      compactSummary={summaryLabel}
      summary={summaryLabel}
    >
      {isEmpty ? (
        <EmptyHint variant="inset">{t.music.noSongsYet}</EmptyHint>
      ) : (
      <div className="space-y-2.5">
        {gymnastGroups.map((grp) => {
          const gOpen = openGroups[grp.id] ?? true;
          return (
            <ExpandRow
              key={grp.id}
              open={gOpen}
              onToggle={() => onToggleGroup(grp.id, !gOpen)}
              header={
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-tone-accent" data-tone={grp.tone} />
                  <span className="text-sm font-extrabold text-ink">{grp.name}</span>
                  <span className="text-xs font-bold text-muted">({grp.athletes.length})</span>
                </div>
              }
            >
              <div className="space-y-2">
                {grp.athletes.map(({ athlete, active, archived }) => {
                  const aKey = `${grp.id}:${athlete.id}`;
                  const aOpen = openAthletes[aKey] ?? false;
                  const archOpen = openArchivedStrip[aKey] ?? false;
                  const primary = active.find((s) => s.isPrimary) ?? active[0];
                  return (
                    <ExpandRow
                      key={aKey}
                      open={aOpen}
                      onToggle={() => onToggleAthlete(aKey, !aOpen)}
                      header={
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-ink">{athlete.name}</div>
                          <div className="truncate text-[11px] font-semibold text-muted">
                            {primary ? trackById.get(primary.trackId)?.title : t.music.archivedCount.replace('{n}', String(archived.length))}
                          </div>
                        </div>
                      }
                      trailing={
                        primary ? (
                          <button
                            type="button"
                            className="kh-btn pressable !size-8 !min-h-0 shrink-0 !rounded-full !p-0"
                            data-size="sm"
                            data-variant="tone"
                            data-tone="PH"
                            onClick={() => onPlayGymnast(athlete.id, grp.id, primary.id)}
                            aria-label={t.music.play}
                            title={t.music.play}
                          >
                            <Play size={13} />
                          </button>
                        ) : undefined
                      }
                    >
                      <div className="space-y-1.5">
                        {active.map((a) => {
                          const tr = trackById.get(a.trackId);
                          if (!tr) return null;
                          return (
                            <AssignmentRow
                              key={a.id}
                              assignment={a}
                              track={tr}
                              showMainStar={active.length >= 2}
                              onPlay={() => onPlayGymnast(athlete.id, grp.id, a.id)}
                              onSetMain={() => mutate((prev) => setPrimaryGymnastSong(prev, athlete.id, a.id))}
                              onTrim={() => openModal({ type: 'musicTrim', assignmentId: a.id })}
                              onCopy={() => openModal({ type: 'musicCopy', sourceAssignmentId: a.id })}
                              onToggleArchive={() => onToggleArchive(a.id, true)}
                              onDelete={() => onDeleteAssignment(a.id)}
                            />
                          );
                        })}
                        <ArchivedAssignmentList
                          archived={archived}
                          trackById={trackById}
                          open={archOpen}
                          onToggle={() => onToggleArchived(aKey, !archOpen)}
                          onPlay={(aid) => onPlayGymnast(athlete.id, grp.id, aid)}
                          onDelete={onDeleteAssignment}
                        />
                      </div>
                    </ExpandRow>
                  );
                })}
              </div>
            </ExpandRow>
          );
        })}
      </div>
      )}
    </StoredTile>
  );
}

export interface PrepPlanMusicEntry {
  plan: PrepPlan;
  active: CoachMusicAssignment[];
  archived: CoachMusicAssignment[];
  totalDur: number;
}

export function PrepPlanMusicSection({
  prepPlanEntries,
  groupById,
  trackById,
  openGroups,
  openArchivedStrip,
  compact = false,
  spanFull = false,
  onToggleGroup,
  onToggleArchived,
  onPlayPrepPlan,
  onToggleArchive,
  onDeleteAssignment,
}: {
  prepPlanEntries: PrepPlanMusicEntry[];
  groupById: Map<string, CoachGroup>;
  trackById: Map<string, CoachMusicTrack>;
  openGroups: Record<string, boolean>;
  openArchivedStrip: Record<string, boolean>;
  compact?: boolean;
  spanFull?: boolean;
  onToggleGroup: (key: string, next: boolean) => void;
  onToggleArchived: (key: string, next: boolean) => void;
  onPlayPrepPlan: (planId: string, assignmentId?: string) => void;
  onToggleArchive: (assignmentId: string, archived: boolean) => void;
  onDeleteAssignment: (assignmentId: string) => void;
}) {
  const { openModal, t } = useApp();
  const activeTrackCount = prepPlanEntries.reduce((sum, entry) => sum + entry.active.length, 0);
  const archivedTrackCount = prepPlanEntries.reduce((sum, entry) => sum + entry.archived.length, 0);
  const isEmpty = prepPlanEntries.length === 0;
  const summaryLabel = isEmpty
    ? t.music.noTracksShort
    : activeTrackCount > 0
      ? t.music.songsCount.replace('{n}', String(activeTrackCount))
      : t.music.archivedCount.replace('{n}', String(archivedTrackCount));
  return (
    <StoredTile
      id="coach-music-prep"
      tileKey="coach-music:prep"
      tone="COND"
      icon={<ListMusic size={18} />}
      code={t.music.sectionPrepPlans}
      label={t.music.sectionPrepPlans}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      compactSummary={summaryLabel}
      summary={summaryLabel}
    >
      {isEmpty ? (
        <EmptyHint variant="inset">{t.music.noSongsYet}</EmptyHint>
      ) : (
      <div className="space-y-2.5">
        {prepPlanEntries.map(({ plan, active, archived, totalDur }) => {
          const pKey = `prep:${plan.id}`;
          const pOpen = openGroups[pKey] ?? false;
          const archOpen = openArchivedStrip[pKey] ?? false;
          const groupNames = (plan.groupIds ?? []).map((gid) => groupById.get(gid)?.name).filter(Boolean);
          return (
            <ExpandRow
              key={plan.id}
              open={pOpen}
              onToggle={() => onToggleGroup(pKey, !pOpen)}
              header={
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-ink">{plan.name}</div>
                  <div className="truncate text-[11px] font-semibold text-muted">
                    {t.music.songsCount.replace('{n}', String(active.length))} · {formatAudioDuration(totalDur)}
                    {groupNames.length ? ` · ${groupNames.join(', ')}` : ''}
                  </div>
                </div>
              }
              trailing={
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="kh-btn pressable !size-8 !min-h-0 shrink-0 !rounded-full !p-0"
                    data-size="sm"
                    aria-label={t.music.addSong}
                    title={t.music.addSong}
                    onClick={() => openModal({ type: 'musicAddSong', targetType: 'PREP_PLAN', targetId: plan.id })}
                  >
                    <Plus size={13} />
                  </button>
                  {active.length > 0 && (
                    <button
                      type="button"
                      className="kh-btn pressable !size-8 !min-h-0 shrink-0 !rounded-full !p-0"
                      data-size="sm"
                      data-variant="tone"
                      data-tone="PH"
                      aria-label={t.music.play}
                      title={t.music.play}
                      onClick={() => onPlayPrepPlan(plan.id)}
                    >
                      <Play size={13} />
                    </button>
                  )}
                </div>
              }
            >
              <div className="space-y-2">
                <ReorderableAssignmentList
                  targetType="PREP_PLAN"
                  targetId={plan.id}
                  assignments={active}
                  trackById={trackById}
                  onPlay={(aid) => onPlayPrepPlan(plan.id, aid)}
                  onTrim={(aid) => openModal({ type: 'musicTrim', assignmentId: aid })}
                  onCopy={(aid) => openModal({ type: 'musicCopy', sourceAssignmentId: aid })}
                  onToggleArchive={onToggleArchive}
                  onDelete={onDeleteAssignment}
                />
                <ArchivedAssignmentList
                  archived={archived}
                  trackById={trackById}
                  open={archOpen}
                  onToggle={() => onToggleArchived(pKey, !archOpen)}
                  onPlay={(aid) => onPlayPrepPlan(plan.id, aid)}
                  onDelete={onDeleteAssignment}
                />
              </div>
            </ExpandRow>
          );
        })}
      </div>
      )}
    </StoredTile>
  );
}

export function MusicMarksSection({
  marks,
  currentTimeSec,
  durationSec,
  onJump,
  onAdd,
  onDelete,
}: {
  marks: CoachMusicMark[];
  currentTimeSec: number;
  durationSec: number;
  onJump: (timeSec: number) => void;
  onAdd: (label: string, timeSec: number) => void;
  onDelete: (markId: string) => void;
}): ReactElement {
  const { t } = useApp();
  const [label, setLabel] = useState('');
  const clampedNow = Math.max(0, Math.min(Math.max(0, durationSec), currentTimeSec));

  const commitAdd = () => {
    const fallback = t.music.markDefaultLabel.replace('{n}', String(marks.length + 1));
    onAdd(label.trim() || fallback, clampedNow);
    setLabel('');
  };

  return (
    <div className="space-y-2.5">
      <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
        {t.music.marksTitle}
      </div>

      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          commitAdd();
        }}
      >
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={t.music.markPlaceholder}
          aria-label={t.music.markPlaceholder}
          className="kh-input !h-8 !min-h-8 min-w-0 flex-1 !rounded-xl !px-3 !py-0 !text-xs"
        />
        <button
          type="submit"
          className="kh-btn pressable !inline-flex !h-8 !min-h-8 shrink-0 items-center justify-center !gap-1 !px-2.5 !text-xs whitespace-nowrap tabular-nums"
          data-size="sm"
          data-variant="tone"
          data-tone="PH"
          aria-label={t.music.addMark}
          title={t.music.addMark}
        >
          <Plus size={12} className="shrink-0" aria-hidden="true" />
          <span className="leading-none">{formatAudioPlayhead(clampedNow)}</span>
        </button>
      </form>

      {marks.length === 0 ? (
        <p className="text-center text-xs font-semibold text-muted">{t.music.noMarksYet}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {marks.map((m) => (
            <div
              key={m.id}
              className="flex max-w-full items-center overflow-hidden rounded-full border border-line bg-card"
            >
              <button
                type="button"
                className="pressable flex min-w-0 items-center gap-1.5 py-1 pl-2.5 pr-1.5 text-left text-xs font-bold text-ink hover:bg-hover"
                title={t.music.jumpToMark}
                onClick={() => onJump(m.timeSec)}
              >
                <span className="shrink-0 tabular-nums text-tone-accent" data-tone="PH">
                  {formatAudioPlayhead(m.timeSec)}
                </span>
                <span className="truncate">{m.label}</span>
              </button>
              <button
                type="button"
                className="pressable grid size-6 shrink-0 place-items-center text-muted hover:bg-hover hover:text-ink"
                aria-label={t.music.deleteMark}
                title={t.music.deleteMark}
                onClick={() => onDelete(m.id)}
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MusicQueueList({
  items,
  currentIndex,
  onReorder,
  onJumpToIndex,
}: {
  items: MusicQueueItem[];
  currentIndex: number;
  onReorder: (from: number, to: number) => void;
  onJumpToIndex: (idx: number) => void;
}) {
  const { t } = useApp();
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(items.length, onReorder);

  return (
    <div className="space-y-1.5">
      <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
        {t.music.upNext} ({items.length})
      </div>
      <div className="max-h-56 space-y-1 overflow-y-auto">
        {items.map((item, idx) => {
          const isCurrent = idx === currentIndex;
          return (
            <div
              key={`${item.assignmentId}-${idx}`}
              ref={registerRow(idx)}
              {...getRowDragProps(idx)}
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${
                isCurrent
                  ? 'border-tone-border bg-inset text-ink ring-1 ring-tone-border'
                  : 'border-line bg-inset text-ink'
              } ${dragIndex === idx ? 'opacity-70' : ''}`}
              data-tone={isCurrent ? 'PH' : undefined}
            >
              {items.length > 1 && (
                <button
                  type="button"
                  className="cursor-grab touch-none text-muted"
                  aria-label={t.common.dragToReorder}
                  title={t.common.dragToReorder}
                  {...getHandleProps(idx)}
                >
                  <GripVertical size={15} />
                </button>
              )}
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onJumpToIndex(idx)}>
                <div className="truncate text-sm font-bold text-ink">{item.targetLabel}</div>
                <div className="truncate text-[11px] font-semibold text-muted">
                  {item.title} · {formatAudioPlayhead(effectiveDurationOf(item))}
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
