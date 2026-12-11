import { MapPin, Pencil, Trash2, User } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { useApp } from '../../../context/AppContext';
import { prepCategoryName } from '../../../data/prepCategories';
import type {
  Apparatus,
  CoachGroup,
  CoachPerson,
  CoachPlannedBlock,
  CoachPlannedSession,
  PrepExerciseItem,
  PrepPlan,
} from '../../../types';
import { getBlockSubgroupLanes } from '../../../utils/coachSchedule';
import { formatMinutes } from '../../../utils/dates';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { Modal } from '../../common/Modal';
import { PrepIcon } from '../../common/PrepIcon';

export interface CoachBlockDetailModalProps {
  group: CoachGroup;
  date: string;
  session: CoachPlannedSession;
  block: CoachPlannedBlock;
  /** When set on a split block, renders ONLY that specific subgroup lane's program. */
  subgroupId?: string;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}

function formatItemTarget(item: PrepExerciseItem): string {
  if (item.sets && item.sets.length > 0) {
    const first = item.sets[0];
    if (first?.reps !== undefined && item.sets.every((s) => s.reps === first.reps)) {
      return `${item.sets.length} × ${first.reps}`;
    }
    if (first?.holdSeconds !== undefined && item.sets.every((s) => s.holdSeconds === first.holdSeconds)) {
      return `${item.sets.length} × ${first.holdSeconds}s`;
    }
    return `${item.sets.length}×`;
  }
  if (item.reps !== undefined && item.durationSeconds !== undefined) {
    return `${item.reps} × ${item.durationSeconds}s`;
  }
  if (item.reps !== undefined) return `${item.reps}`;
  if (item.durationSeconds !== undefined) return `${item.durationSeconds}s`;
  return '';
}

export function CoachBlockDetailModal({
  group,
  session,
  block,
  subgroupId,
  onEdit,
  onDelete,
  onClose,
}: CoachBlockDetailModalProps) {
  const { state, apparatusName, lang, t } = useApp();

  const prepCatMap = useMemo(
    () => new Map(state.prepCategories.map((c) => [c.id, c])),
    [state.prepCategories],
  );
  const prepPlanMap = useMemo(
    () => new Map(state.prepPlans.map((p) => [p.id, p])),
    [state.prepPlans],
  );
  const personMap = useMemo(
    () => new Map(state.coachPeople.map((p) => [p.id, p])),
    [state.coachPeople],
  );
  const placeMap = useMemo(
    () => new Map(state.coachPlaces.map((p) => [p.id, p])),
    [state.coachPlaces],
  );

  const placeId = block.placeId ?? session.placeId ?? group.defaultPlaceId;
  const place = placeId ? placeMap.get(placeId) : undefined;
  const timeSubtitle = `${block.startTime}–${block.endTime} · ${formatMinutes(block.minutes)}`;

  const resolveActivity = (
    kind: 'APPARATUS' | 'PREP',
    activity: string,
    customTitle?: string,
  ): {
    title: string;
    customLabel?: string;
    tone: string;
    largeIcon: ReactNode;
    smallIcon: ReactNode;
  } => {
    if (kind === 'APPARATUS') {
      const app = activity as Apparatus;
      const title = apparatusName(app);
      const trimmed = customTitle?.trim();
      return {
        title,
        customLabel: trimmed && trimmed !== title ? trimmed : undefined,
        tone: activity,
        largeIcon: <ApparatusIcon apparatus={app} size={24} />,
        smallIcon: <ApparatusIcon apparatus={app} size={15} />,
      };
    }
    const prepCat = prepCatMap.get(activity);
    const title = prepCat ? prepCategoryName(prepCat, lang) : customTitle || activity;
    const trimmed = customTitle?.trim();
    const iconId = prepCat?.icon ?? 'DUMBBELL';
    return {
      title,
      customLabel: trimmed && trimmed !== title ? trimmed : undefined,
      tone: prepCat?.tone ?? group.tone,
      largeIcon: <PrepIcon id={iconId} size={24} />,
      smallIcon: <PrepIcon id={iconId} size={15} />,
    };
  };

  const resolveCoaches = (overrideIds: Array<string | undefined>): CoachPerson[] => {
    const resolved = overrideIds
      .filter((id): id is string => Boolean(id))
      .map((id) => personMap.get(id))
      .filter((p): p is CoachPerson => Boolean(p));
    if (resolved.length > 0) return resolved;
    return group.coachIds
      .map((id) => personMap.get(id))
      .filter((p): p is CoachPerson => Boolean(p));
  };

  const renderPlaceAndCoaches = (coaches: CoachPerson[]) => {
    if (!place && coaches.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {place && (
          <span className="kh-tag" data-tone={place.tone ?? group.tone}>
            <MapPin size={12} />
            {place.name}
          </span>
        )}
        {coaches.map((coach) => (
          <span key={coach.id} className="kh-tag" data-tone={coach.tone}>
            <User size={12} />
            {coach.name}
          </span>
        ))}
      </div>
    );
  };

  const renderPrepPlan = (plan: PrepPlan, tone: string) => (
    <div className="kh-inner p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-muted">
            {t.coach.schedule.linkedPrepPlan}
          </div>
          <div className="truncate text-sm font-extrabold text-ink">{plan.name}</div>
        </div>
        <span className="kh-tag flex-none" data-tone={tone}>
          {t.prep.modes[plan.mode]}
        </span>
      </div>
      {plan.items.length > 0 && (
        <ul className="space-y-1 border-t border-line pt-2">
          {plan.items.map((item) => {
            const target = formatItemTarget(item);
            return (
              <li key={item.id} className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-ink">{item.name}</span>
                {target && <span className="flex-none font-bold tabular-nums text-muted">{target}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const renderProgramBody = (
    coaches: CoachPerson[],
    customLabel: string | undefined,
    notes: string | undefined,
    prepPlan: PrepPlan | undefined,
    tone: string,
  ) => {
    const trimmedNotes = notes?.trim();
    const hasPlanItems = Boolean(prepPlan && (prepPlan.items.length > 0 || prepPlan.name));
    return (
      <div className="space-y-3">
        {renderPlaceAndCoaches(coaches)}
        {customLabel && (
          <div className="text-sm font-bold text-ink">{customLabel}</div>
        )}
        {trimmedNotes && (
          <div className="kh-inner p-3 text-sm leading-relaxed text-ink whitespace-pre-wrap">
            {trimmedNotes}
          </div>
        )}
        {prepPlan && renderPrepPlan(prepPlan, tone)}
        {!trimmedNotes && !hasPlanItems && (
          <p className="text-xs font-semibold text-muted">{t.coach.schedule.noProgramNotes}</p>
        )}
      </div>
    );
  };

  const footer = (
    <div className="flex w-full items-center gap-2">
      <button
        type="button"
        className="kh-btn pressable"
        data-variant="danger"
        onClick={onDelete}
        aria-label={t.common.delete}
      >
        <Trash2 size={16} />
        <span>{t.common.delete}</span>
      </button>
      <button
        type="button"
        className="kh-btn pressable flex-1"
        data-variant="solid"
        onClick={onEdit}
      >
        <Pencil size={16} />
        <span>{t.common.edit}</span>
      </button>
    </div>
  );

  // Case 1: Single tapped subgroup lane on a split block
  if (block.splitBySubgroup && subgroupId) {
    const lane = getBlockSubgroupLanes(block, group).find((l) => l.id === subgroupId);
    const laneKind = lane?.detail?.kind ?? block.kind;
    const laneActivity = lane?.detail?.activity ?? block.activity;
    const info = resolveActivity(laneKind, laneActivity, lane?.detail?.title);
    const coaches = resolveCoaches([
      lane?.detail?.coachIdOverride ?? block.coachIdOverride ?? lane?.defaultCoachId,
    ]);
    const prepPlan = lane?.detail?.prepPlanId ? prepPlanMap.get(lane.detail.prepPlanId) : undefined;

    return (
      <Modal
        eyebrow={lane ? `${group.name} · ${lane.label}` : group.name}
        title={info.title}
        subtitle={timeSubtitle}
        tone={info.tone}
        headerLeading={
          <span className="kh-tile-icon" data-tone={info.tone} data-tone-ink>
            {info.largeIcon}
          </span>
        }
        fitContent
        onClose={onClose}
        footer={footer}
      >
        {renderProgramBody(coaches, info.customLabel, lane?.detail?.notes, prepPlan, info.tone)}
      </Modal>
    );
  }

  // Case 3: Whole split block (e.g. tapped from Week view without a specific subgroup)
  if (block.splitBySubgroup) {
    const lanes = getBlockSubgroupLanes(block, group);
    return (
      <Modal
        eyebrow={group.name}
        title={t.coach.schedule.programDetails}
        subtitle={timeSubtitle}
        tone={group.tone}
        fitContent
        onClose={onClose}
        footer={footer}
      >
        <div className="space-y-3">
          {place && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="kh-tag" data-tone={place.tone ?? group.tone}>
                <MapPin size={12} />
                {place.name}
              </span>
            </div>
          )}
          {lanes.map((lane) => {
            const laneKind = lane.detail?.kind ?? block.kind;
            const laneActivity = lane.detail?.activity ?? block.activity;
            const info = resolveActivity(laneKind, laneActivity, lane.detail?.title);
            const coaches = resolveCoaches([
              lane.detail?.coachIdOverride ?? block.coachIdOverride ?? lane.defaultCoachId,
            ]);
            const prepPlan = lane.detail?.prepPlanId
              ? prepPlanMap.get(lane.detail.prepPlanId)
              : undefined;
            const trimmedNotes = lane.detail?.notes?.trim();

            return (
              <div key={lane.id} className="kh-inner p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="kh-tile-icon !size-7 flex-none" data-tone={info.tone} data-tone-ink>
                      {info.smallIcon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-muted">
                        {lane.label}
                      </div>
                      <div className="truncate text-sm font-extrabold text-ink">{info.title}</div>
                    </div>
                  </div>
                  {coaches.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-1">
                      {coaches.map((coach) => (
                        <span key={coach.id} className="kh-tag" data-tone={coach.tone}>
                          {coach.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {info.customLabel && (
                  <div className="text-xs font-bold text-ink">{info.customLabel}</div>
                )}
                {trimmedNotes && (
                  <div className="text-xs leading-relaxed text-ink whitespace-pre-wrap">
                    {trimmedNotes}
                  </div>
                )}
                {prepPlan && (
                  <div className="space-y-1 border-t border-line pt-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-ink">{prepPlan.name}</span>
                      <span className="kh-tag" data-tone={info.tone}>
                        {t.prep.modes[prepPlan.mode]}
                      </span>
                    </div>
                    {prepPlan.items.length > 0 && (
                      <ul className="space-y-0.5">
                        {prepPlan.items.map((item) => {
                          const target = formatItemTarget(item);
                          return (
                            <li key={item.id} className="flex items-baseline justify-between gap-2 text-xs">
                              <span className="text-muted">{item.name}</span>
                              {target && (
                                <span className="flex-none font-bold tabular-nums text-muted">
                                  {target}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
                {!trimmedNotes && !prepPlan && (
                  <p className="text-xs text-muted">{t.coach.schedule.noProgramNotes}</p>
                )}
              </div>
            );
          })}
        </div>
      </Modal>
    );
  }

  // Case 2: Shared (non-split) block
  const info = resolveActivity(block.kind, block.activity, block.title);
  const coaches = resolveCoaches([block.coachIdOverride]);
  const prepPlan = block.prepPlanId ? prepPlanMap.get(block.prepPlanId) : undefined;

  return (
    <Modal
      eyebrow={group.name}
      title={info.title}
      subtitle={timeSubtitle}
      tone={info.tone}
      headerLeading={
        <span className="kh-tile-icon" data-tone={info.tone} data-tone-ink>
          {info.largeIcon}
        </span>
      }
      fitContent
      onClose={onClose}
      footer={footer}
    >
      {renderProgramBody(coaches, info.customLabel, block.notes, prepPlan, info.tone)}
    </Modal>
  );
}
