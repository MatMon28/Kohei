import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CalendarCheck2,
  Clock,
  GripVertical,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import {
  addAthleteToCoachGroup,
  moveCoachGroupAthlete,
  reorderCoachGroupAthletes,
} from '../../context/actions';
import { useAppState } from '../../context/AppContext';
import type {
  Apparatus,
  CoachAthlete,
  CoachCategory,
  CoachGroup,
  CoachInjury,
  CoachPerson,
  CoachPlace,
  WeekdayKey,
} from '../../types';
import { cn } from '../../utils/cn';
import {
  getGroupDaySessionSlots,
  groupMembersBySubgroup,
  isGroupArchived,
  moveGroupAthleteToSubgroup,
  reorderGroupSubgroupAthletes,
  type GroupRosterBucket,
} from '../../utils/coachGroups';
import { orderedWeekdays } from '../../utils/planning';
import { matches } from '../../utils/search';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { ChipChoice } from '../common/Controls';
import { EmptyHint } from '../common/Tile';
import { useSubgroupRosterDrag, type RosterDropTarget } from './useSubgroupRosterDrag';

export interface CoachGroupRosterCardProps {
  group: CoachGroup;
  members: CoachAthlete[];
  place?: CoachPlace;
  coaches: CoachPerson[];
  categoryMap: Map<string, CoachCategory>;
  activeInjuriesByAthlete: Map<
    string,
    { count: number; restricted: Apparatus[]; injuries: CoachInjury[] }
  >;
  allAthletes: CoachAthlete[];
  allGroups: CoachGroup[];
  onOpenAttendance: () => void;
  onToggleArchive: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpenAthlete: (athleteId: string) => void;
}

const MAX_EXISTING_QUICK_PICKS = 6;

function buildSchedulePills(
  group: CoachGroup,
  weekdaysShort: Record<WeekdayKey, string>,
  weekStartsOnMonday: boolean,
): string[] {
  const activeSet = new Set(group.trainingDays);
  const orderedActive = orderedWeekdays(weekStartsOnMonday).filter((wd) => activeSet.has(wd));
  if (orderedActive.length === 0) {
    return [`${group.startTime}–${group.endTime}`];
  }

  const hasCustomOverride = orderedActive.some((wd) => Boolean(group.daySchedules?.[wd]?.length));
  if (!hasCustomOverride) {
    const daysLabel = orderedActive.map((wd) => weekdaysShort[wd]).join(', ');
    return [`${daysLabel} · ${group.startTime}–${group.endTime}`];
  }

  const daysByPattern = new Map<string, string[]>();
  for (const wd of orderedActive) {
    const slots = getGroupDaySessionSlots(group, wd);
    if (slots.length === 0) continue;
    const signature = slots.map((s) => `${s.startTime}–${s.endTime}`).join(', ');
    const list = daysByPattern.get(signature);
    if (list) {
      list.push(weekdaysShort[wd]);
    } else {
      daysByPattern.set(signature, [weekdaysShort[wd]]);
    }
  }

  return Array.from(daysByPattern.entries()).map(([sig, days]) => `${days.join(', ')} · ${sig}`);
}

interface AthleteRosterRowProps {
  athlete: CoachAthlete;
  groupTone: CoachGroup['tone'];
  category?: CoachCategory;
  injuryInfo?: { count: number; restricted: Apparatus[]; injuries: CoachInjury[] };
  canReorder: boolean;
  isDragging: boolean;
  rowRef: (el: HTMLElement | null) => void;
  handleProps?: React.HTMLAttributes<HTMLElement>;
  rowDragProps?: React.HTMLAttributes<HTMLElement>;
  onOpenAthlete: (athleteId: string) => void;
}

function AthleteRosterRow({
  athlete,
  groupTone,
  category,
  injuryInfo,
  canReorder,
  isDragging,
  rowRef,
  handleProps,
  rowDragProps,
  onOpenAthlete,
}: AthleteRosterRowProps): ReactElement {
  const { apparatusName, t } = useAppState();
  const injuryCount = injuryInfo?.count ?? 0;
  const restrictedAps = injuryInfo?.restricted ?? [];

  return (
    <div
      ref={rowRef}
      data-tone={isDragging ? groupTone : undefined}
      className={cn(
        'flex items-center gap-2 rounded-xl border border-line bg-inset/60 px-2.5 py-2',
        isDragging && 'opacity-75 ring-1 ring-tone-border shadow-md',
      )}
      {...(canReorder ? rowDragProps : undefined)}
    >
      {canReorder && (
        <button
          type="button"
          className="cursor-grab touch-none text-muted active:cursor-grabbing"
          aria-label={t.common.dragToReorder}
          title={t.common.dragToReorder}
          {...handleProps}
        >
          <GripVertical size={15} />
        </button>
      )}
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
        onClick={() => onOpenAthlete(athlete.id)}
      >
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-extrabold text-ink">{athlete.name}</div>
          {category && (
            <div className="truncate text-[11px] font-semibold text-muted">{category.name}</div>
          )}
        </div>
        {injuryCount > 0 && (
          <div className="flex flex-none flex-wrap items-center justify-end gap-1">
            {restrictedAps.map((ap) => (
              <span
                key={ap}
                className="grid size-5 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                data-tone={ap}
                data-tone-ink
                aria-label={apparatusName(ap)}
                title={apparatusName(ap)}
              >
                <ApparatusIcon apparatus={ap} size={12} />
              </span>
            ))}
            <span className="kh-tag flex-none" data-tone="FAIL">
              <AlertTriangle size={11} /> {injuryCount}
            </span>
          </div>
        )}
      </button>
    </div>
  );
}

interface FlatRosterListProps {
  group: CoachGroup;
  members: CoachAthlete[];
  categoryMap: Map<string, CoachCategory>;
  activeInjuriesByAthlete: CoachGroupRosterCardProps['activeInjuriesByAthlete'];
  onOpenAthlete: (athleteId: string) => void;
}

function FlatRosterList({
  group,
  members,
  categoryMap,
  activeInjuriesByAthlete,
  onOpenAthlete,
}: FlatRosterListProps): ReactElement {
  const { mutate } = useAppState();
  const canReorder = !group.archived && members.length > 1;

  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(
    members.length,
    (from, to) => {
      if (group.archived || from === to) return;
      const nextOrder = reorderGroupSubgroupAthletes(group, members, '__all__', from, to);
      mutate((s) => reorderCoachGroupAthletes(s, group.id, nextOrder));
    },
  );

  return (
    <div className="space-y-1.5">
      {members.map((ath, idx) => (
        <AthleteRosterRow
          key={ath.id}
          athlete={ath}
          groupTone={group.tone}
          category={ath.categoryId ? categoryMap.get(ath.categoryId) : undefined}
          injuryInfo={activeInjuriesByAthlete.get(ath.id)}
          canReorder={canReorder}
          isDragging={dragIndex === idx}
          rowRef={registerRow(idx)}
          handleProps={canReorder ? getHandleProps(idx) : undefined}
          rowDragProps={canReorder ? getRowDragProps(idx) : undefined}
          onOpenAthlete={onOpenAthlete}
        />
      ))}
    </div>
  );
}

interface SubgroupRosterListProps {
  group: CoachGroup;
  members: CoachAthlete[];
  baseBuckets: GroupRosterBucket[];
  categoryMap: Map<string, CoachCategory>;
  activeInjuriesByAthlete: CoachGroupRosterCardProps['activeInjuriesByAthlete'];
  onOpenAthlete: (athleteId: string) => void;
}

function DropInsertionLine({ tone }: { tone: CoachGroup['tone'] }): ReactElement {
  return (
    <div
      className="h-0.5 rounded-full bg-tone-accent"
      data-tone={tone}
      aria-hidden="true"
    />
  );
}

function SubgroupRosterList({
  group,
  members,
  baseBuckets,
  categoryMap,
  activeInjuriesByAthlete,
  onOpenAthlete,
}: SubgroupRosterListProps): ReactElement {
  const { mutate, t } = useAppState();
  const canReorder = !group.archived;

  const handleMove = (athleteId: string, targetBucketId: string, targetIndex: number) => {
    if (group.archived) return;
    const result = moveGroupAthleteToSubgroup(
      group,
      members,
      athleteId,
      targetBucketId,
      targetIndex,
    );
    if (!result.changed) return;
    mutate((s) =>
      moveCoachGroupAthlete(s, group.id, athleteId, result.subgroupId, result.nextOrder),
    );
  };

  const hasUnassigned = baseBuckets.some((b) => b.id === '__unassigned__');
  const {
    draggingAthleteId,
    dropTarget,
    registerBucket,
    registerRow,
    getHandleProps,
    getRowDragProps,
  } = useSubgroupRosterDrag(baseBuckets, canReorder, handleMove);

  const visibleBuckets =
    canReorder && draggingAthleteId && !hasUnassigned
      ? [...baseBuckets, { id: '__unassigned__', athletes: [] }]
      : baseBuckets;

  let origin: { bucketId: string; index: number } | null = null;
  if (draggingAthleteId) {
    for (const bucket of baseBuckets) {
      const idx = bucket.athletes.findIndex((a) => a.id === draggingAthleteId);
      if (idx !== -1) {
        origin = { bucketId: bucket.id, index: idx };
        break;
      }
    }
  }

  const isTargetChanged = (target: RosterDropTarget | null, bucketId: string): boolean =>
    Boolean(
      target &&
        target.bucketId === bucketId &&
        !(origin && origin.bucketId === bucketId && target.index === origin.index),
    );

  return (
    <div className="space-y-2.5">
      {visibleBuckets.map((bucket) => {
        const isDraggingActive = draggingAthleteId !== null;
        const isDropBucket = isDraggingActive && dropTarget?.bucketId === bucket.id;
        const showInsertionLine = isTargetChanged(dropTarget, bucket.id);
        const targetIndex = dropTarget?.index ?? -1;
        const nonDraggedCount = bucket.athletes.filter(
          (a) => a.id !== draggingAthleteId,
        ).length;
        let nonDraggedCursor = 0;

        return (
          <div
            key={bucket.id}
            ref={registerBucket(bucket.id)}
            data-tone={isDropBucket ? group.tone : undefined}
            className={cn(
              'space-y-1.5 rounded-xl transition-colors',
              isDropBucket && '-mx-1.5 bg-tone/10 px-1.5 py-1 ring-1 ring-tone-border',
            )}
          >
            <div className="px-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
              {bucket.subgroup ? bucket.subgroup.name : t.coach.groups.unassignedSubgroup} (
              {bucket.athletes.length})
            </div>

            {bucket.athletes.length === 0 ? (
              <div
                data-tone={isDropBucket ? group.tone : undefined}
                className={cn(
                  'rounded-xl border border-dashed px-3 py-2 text-center text-[11px] font-medium',
                  isDropBucket
                    ? 'border-tone-border text-ink'
                    : 'border-line text-muted',
                )}
              >
                {t.coach.groups.dropHere}
              </div>
            ) : (
              <div className="space-y-1.5">
                {bucket.athletes.map((ath, idx) => {
                  const isDraggedRow = draggingAthleteId === ath.id;
                  const showLineBefore =
                    showInsertionLine && !isDraggedRow && targetIndex === nonDraggedCursor;
                  if (!isDraggedRow) nonDraggedCursor += 1;

                  return (
                    <div key={ath.id} className="space-y-1.5">
                      {showLineBefore && <DropInsertionLine tone={group.tone} />}
                      <AthleteRosterRow
                        athlete={ath}
                        groupTone={group.tone}
                        category={ath.categoryId ? categoryMap.get(ath.categoryId) : undefined}
                        injuryInfo={activeInjuriesByAthlete.get(ath.id)}
                        canReorder={canReorder}
                        isDragging={isDraggedRow}
                        rowRef={registerRow(ath.id)}
                        handleProps={
                          canReorder ? getHandleProps(ath.id, bucket.id, idx) : undefined
                        }
                        rowDragProps={
                          canReorder ? getRowDragProps(ath.id, bucket.id, idx) : undefined
                        }
                        onOpenAthlete={onOpenAthlete}
                      />
                    </div>
                  );
                })}
                {showInsertionLine && targetIndex >= nonDraggedCount && (
                  <DropInsertionLine tone={group.tone} />
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function CoachGroupRosterCard({
  group,
  members,
  place,
  coaches,
  categoryMap,
  activeInjuriesByAthlete,
  allAthletes,
  allGroups,
  onOpenAttendance,
  onToggleArchive,
  onEdit,
  onDelete,
  onOpenAthlete,
}: CoachGroupRosterCardProps): ReactElement {
  const { state, mutate, t } = useAppState();
  const [addOpen, setAddOpen] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [selectedSubgroupId, setSelectedSubgroupId] = useState<string | undefined>(undefined);

  const effectiveSubgroupId = useMemo(
    () =>
      selectedSubgroupId && group.subgroups.some((sg) => sg.id === selectedSubgroupId)
        ? selectedSubgroupId
        : undefined,
    [group.subgroups, selectedSubgroupId],
  );

  const schedulePills = useMemo(
    () => buildSchedulePills(group, t.plan.weekdaysShort, state.settings.weekStartsOnMonday),
    [group, t.plan.weekdaysShort, state.settings.weekStartsOnMonday],
  );

  const includeEmptySubgroups = group.subgroups.length > 0 && !group.archived;
  const buckets = useMemo(
    () => groupMembersBySubgroup(group, members, includeEmptySubgroups),
    [group, members, includeEmptySubgroups],
  );

  const groupMap = useMemo(() => new Map(allGroups.map((g) => [g.id, g])), [allGroups]);

  const existingCandidates = useMemo(() => {
    const trimmed = quickName.trim();
    if (!trimmed) return [];
    const memberIds = new Set(members.map((m) => m.id));
    return allAthletes
      .filter((ath) => !memberIds.has(ath.id) && matches(trimmed, ath.name))
      .slice(0, MAX_EXISTING_QUICK_PICKS);
  }, [allAthletes, members, quickName]);

  const disciplineLabel =
    group.discipline === 'BOTH' ? t.coach.groups.bothDisciplines : t.discipline[group.discipline];

  const subgroupOptions = useMemo(
    () => group.subgroups.map((sg) => ({ value: sg.id, label: sg.name })),
    [group.subgroups],
  );

  const handleQuickAdd = () => {
    const trimmed = quickName.trim();
    if (!trimmed || group.archived) return;
    mutate((s) =>
      addAthleteToCoachGroup(s, group.id, {
        name: trimmed,
        subgroupId: effectiveSubgroupId,
      }),
    );
    setQuickName('');
  };

  const handleAddExisting = (athleteId: string) => {
    if (group.archived) return;
    mutate((s) =>
      addAthleteToCoachGroup(s, group.id, {
        existingAthleteId: athleteId,
        subgroupId: effectiveSubgroupId,
      }),
    );
    setQuickName('');
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5 text-xs">
        {schedulePills.map((pill) => (
          <span key={pill} className="kh-tag tabular-nums" data-tone={group.tone}>
            <Clock size={12} /> {pill}
          </span>
        ))}
        {place && (
          <span className="kh-tag">
            <MapPin size={12} /> {place.name}
          </span>
        )}
        {coaches.map((c) => (
          <span key={c.id} className="kh-tag" data-tone={c.tone}>
            {c.name}
          </span>
        ))}
        <span className="kh-tag">{disciplineLabel}</span>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
            {t.coach.groups.athletes} ({members.length})
          </span>
          {!group.archived && (
            <button
              type="button"
              className="kh-mini-btn pressable"
              aria-label={t.coach.groups.addAthlete}
              title={t.coach.groups.addAthlete}
              aria-expanded={addOpen}
              onClick={() => setAddOpen((prev) => !prev)}
            >
              <Plus size={16} strokeWidth={2.4} />
            </button>
          )}
        </div>

        <Collapse open={!group.archived && addOpen}>
          <div className="space-y-2 rounded-2xl border border-line bg-inset/70 p-2.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleQuickAdd();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setQuickName('');
                    setAddOpen(false);
                  }
                }}
                className="kh-input !min-h-9 flex-1 !text-xs"
                placeholder={t.coach.athletes.addAthletePlaceholder}
                aria-label={t.coach.athletes.addAthletePlaceholder}
              />
              <button
                type="button"
                className="kh-btn pressable flex-none"
                data-size="sm"
                data-variant="tone"
                data-tone={group.tone}
                disabled={!quickName.trim()}
                aria-label={t.common.add}
                title={t.common.add}
                onClick={handleQuickAdd}
              >
                <Plus size={14} />
              </button>
            </div>

            {group.subgroups.length > 0 && (
              <div className="space-y-1">
                <ChipChoice
                  compact
                  allowDeselect
                  tone={group.tone}
                  label={t.coach.groups.subgroupsTitle}
                  value={effectiveSubgroupId}
                  onChange={setSelectedSubgroupId}
                  options={subgroupOptions}
                />
                {!effectiveSubgroupId && (
                  <p className="px-0.5 text-[11px] font-medium text-muted">
                    {t.coach.groups.noSubgroupOption}
                  </p>
                )}
              </div>
            )}

            {existingCandidates.length > 0 && (
              <div className="space-y-1">
                <p className="px-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
                  {t.coach.groups.existingAthletesHint}
                </p>
                <ul className="max-h-48 space-y-1 overflow-y-auto">
                  {existingCandidates.map((ath) => {
                    const catName = ath.categoryId ? categoryMap.get(ath.categoryId)?.name : undefined;
                    const activeGroupNames = ath.groupIds
                      .map((gid) => groupMap.get(gid))
                      .filter((g): g is CoachGroup => Boolean(g && !isGroupArchived(g)))
                      .map((g) => g.name);
                    const metaText = [catName, ...activeGroupNames]
                      .filter((part): part is string => Boolean(part))
                      .join(' · ');

                    return (
                      <li key={ath.id}>
                        <button
                          type="button"
                          className="flex w-full items-center justify-between gap-2 rounded-xl bg-card px-2.5 py-2 text-left hover:bg-hover pressable"
                          onClick={() => handleAddExisting(ath.id)}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-extrabold text-ink">
                              {ath.name}
                            </div>
                            {metaText && (
                              <div className="truncate text-[11px] font-semibold text-muted">
                                {metaText}
                              </div>
                            )}
                          </div>
                          <Plus size={14} className="flex-none text-muted" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </Collapse>

        {members.length === 0 ? (
          <EmptyHint variant="inset">{t.coach.training.noAthletesInGroup}</EmptyHint>
        ) : group.subgroups.length === 0 ? (
          <FlatRosterList
            group={group}
            members={buckets[0]?.athletes ?? members}
            categoryMap={categoryMap}
            activeInjuriesByAthlete={activeInjuriesByAthlete}
            onOpenAthlete={onOpenAthlete}
          />
        ) : (
          <SubgroupRosterList
            group={group}
            members={members}
            baseBuckets={buckets}
            categoryMap={categoryMap}
            activeInjuriesByAthlete={activeInjuriesByAthlete}
            onOpenAthlete={onOpenAthlete}
          />
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-line pt-2.5">
        <button
          type="button"
          className="kh-btn pressable flex-1"
          data-size="sm"
          data-variant="tone"
          data-tone={group.tone}
          onClick={onOpenAttendance}
        >
          <CalendarCheck2 size={15} />
          <span>{t.coach.groups.attendanceSection}</span>
        </button>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            className="kh-mini-btn pressable"
            aria-label={t.coach.groups.editGroup}
            title={t.coach.groups.editGroup}
            onClick={onEdit}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable"
            aria-label={group.archived ? t.common.unarchive : t.common.archive}
            title={group.archived ? t.common.unarchive : t.common.archive}
            onClick={onToggleArchive}
          >
            {group.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable"
            aria-label={t.common.delete}
            title={t.common.delete}
            onClick={onDelete}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
