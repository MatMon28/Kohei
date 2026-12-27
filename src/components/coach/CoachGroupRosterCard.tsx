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
} from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { addAthleteToCoachGroup, reorderCoachGroupAthletes } from '../../context/actions';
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
  onOpenAttendance: () => void;
  onToggleArchive: () => void;
  onEdit: () => void;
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

interface RosterSectionListProps {
  bucket: GroupRosterBucket;
  group: CoachGroup;
  allMembers: CoachAthlete[];
  categoryMap: Map<string, CoachCategory>;
  activeInjuriesByAthlete: CoachGroupRosterCardProps['activeInjuriesByAthlete'];
  onOpenAthlete: (athleteId: string) => void;
}

function RosterSectionList({
  bucket,
  group,
  allMembers,
  categoryMap,
  activeInjuriesByAthlete,
  onOpenAthlete,
}: RosterSectionListProps): ReactElement {
  const { mutate, apparatusName, t } = useAppState();
  const canReorder = !group.archived && bucket.athletes.length > 1;

  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(
    bucket.athletes.length,
    (from, to) => {
      if (group.archived || from === to) return;
      const nextOrder = reorderGroupSubgroupAthletes(group, allMembers, bucket.id, from, to);
      mutate((s) => reorderCoachGroupAthletes(s, group.id, nextOrder));
    },
  );

  return (
    <div className="space-y-1.5">
      {group.subgroups.length > 0 && (
        <div className="px-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
          {bucket.subgroup ? bucket.subgroup.name : t.coach.groups.unassignedSubgroup} (
          {bucket.athletes.length})
        </div>
      )}
      <div className="space-y-1.5">
        {bucket.athletes.map((ath, idx) => {
          const cat = ath.categoryId ? categoryMap.get(ath.categoryId) : undefined;
          const injuryInfo = activeInjuriesByAthlete.get(ath.id);
          const injuryCount = injuryInfo?.count ?? 0;
          const restrictedAps = injuryInfo?.restricted ?? [];
          const isDragging = dragIndex === idx;

          return (
            <div
              key={ath.id}
              ref={registerRow(idx)}
              data-tone={isDragging ? group.tone : undefined}
              className={cn(
                'flex items-center gap-2 rounded-xl border border-line bg-inset/60 px-2.5 py-2',
                isDragging && 'opacity-75 ring-1 ring-tone-border',
              )}
              {...(canReorder ? getRowDragProps(idx) : {})}
            >
              {canReorder && (
                <button
                  type="button"
                  className="cursor-grab touch-none text-muted active:cursor-grabbing"
                  aria-label={t.common.dragToReorder}
                  title={t.common.dragToReorder}
                  {...getHandleProps(idx)}
                >
                  <GripVertical size={15} />
                </button>
              )}
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                onClick={() => onOpenAthlete(ath.id)}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold text-ink">{ath.name}</div>
                  {cat && (
                    <div className="truncate text-[11px] font-semibold text-muted">{cat.name}</div>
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
        })}
      </div>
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
  onOpenAttendance,
  onToggleArchive,
  onEdit,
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

  const buckets = useMemo(() => groupMembersBySubgroup(group, members, false), [group, members]);

  const existingCandidates = useMemo(() => {
    const memberIds = new Set(members.map((m) => m.id));
    const trimmed = quickName.trim();
    return allAthletes
      .filter((ath) => !memberIds.has(ath.id) && (!trimmed || matches(trimmed, ath.name)))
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
                <div className="flex flex-wrap gap-1.5">
                  {existingCandidates.map((ath) => (
                    <button
                      key={ath.id}
                      type="button"
                      className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                      data-tone={group.tone}
                      onClick={() => handleAddExisting(ath.id)}
                    >
                      <Plus size={12} /> {ath.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Collapse>

        {members.length === 0 ? (
          <EmptyHint variant="inset">{t.coach.training.noAthletesInGroup}</EmptyHint>
        ) : (
          <div className="space-y-2.5">
            {buckets.map((bucket) => (
              <RosterSectionList
                key={bucket.id}
                bucket={bucket}
                group={group}
                allMembers={members}
                categoryMap={categoryMap}
                activeInjuriesByAthlete={activeInjuriesByAthlete}
                onOpenAthlete={onOpenAthlete}
              />
            ))}
          </div>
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
        <button
          type="button"
          className="kh-btn pressable w-10 flex-none !px-0"
          data-size="sm"
          aria-label={group.archived ? t.common.unarchive : t.common.archive}
          title={group.archived ? t.common.unarchive : t.common.archive}
          onClick={onToggleArchive}
        >
          {group.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
        </button>
        <button
          type="button"
          className="kh-btn pressable w-10 flex-none !px-0"
          data-size="sm"
          aria-label={t.coach.groups.editGroup}
          title={t.coach.groups.editGroup}
          onClick={onEdit}
        >
          <Pencil size={16} />
        </button>
      </div>
    </div>
  );
}
