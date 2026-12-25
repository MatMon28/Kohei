import { MapPin, Maximize2, Pencil, Trash2, User } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../../../context/AppContext';
import { prepCategoryName } from '../../../data/prepCategories';
import type {
  Apparatus,
  CoachGroup,
  CoachPerson,
  CoachPlannedBlock,
  CoachPlannedSession,
  PrepIconId,
  PrepPlan,
} from '../../../types';
import { getBlockSubgroupLanes } from '../../../utils/coachSchedule';
import { parseNoteLines } from '../../../utils/coachScheduleSplit';
import { formatMinutes } from '../../../utils/dates';
import {
  computePrepDurationMinutes,
  formatPrepDurationSeconds,
  formatPrepSet,
} from '../../../utils/prep';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { Modal } from '../../common/Modal';
import { PrepIcon } from '../../common/PrepIcon';
import { EmptyHint } from '../../common/Tile';
import { PrepFullscreenSheet } from '../../prep/PrepFullscreenSheet';

export interface CoachBlockDetailModalProps {
  group: CoachGroup;
  athleteName?: string;
  date: string;
  session: CoachPlannedSession;
  block: CoachPlannedBlock;
  /** When set on a split block, renders ONLY that specific subgroup lane's program. */
  subgroupId?: string;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function CoachBlockDetailModal({
  group,
  athleteName,
  session,
  block,
  subgroupId,
  onEdit,
  onDelete,
  onClose,
}: CoachBlockDetailModalProps) {
  const { state, apparatusName, lang, t } = useApp();
  const [fullscreenPlan, setFullscreenPlan] = useState<{
    plan: PrepPlan;
    tone: string;
    icon: PrepIconId;
  } | null>(null);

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
    categoryIcon: PrepIconId;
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
        categoryIcon: 'DUMBBELL',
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
      categoryIcon: iconId,
      largeIcon: <PrepIcon id={iconId} size={24} />,
      smallIcon: <PrepIcon id={iconId} size={15} />,
    };
  };

  const resolveLinkedPrepPlan = (
    kind: 'APPARATUS' | 'PREP',
    prepPlanId?: string,
    title?: string,
    inlinePrepPlan?: PrepPlan,
  ): PrepPlan | undefined => {
    if (prepPlanId) {
      const byId = prepPlanMap.get(prepPlanId);
      if (byId) return byId;
    }
    if (inlinePrepPlan) return inlinePrepPlan;
    if (kind === 'PREP' && !prepPlanId) {
      const needle = title?.trim().toLowerCase();
      if (needle) {
        return state.prepPlans.find(
          (p) => !p.isArchived && p.name.trim().toLowerCase() === needle,
        );
      }
    }
    return undefined;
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

  const renderPrepPlan = (plan: PrepPlan, tone: string, categoryIcon: PrepIconId) => {
    const duration = computePrepDurationMinutes(plan);
    const sheetIcon = prepCatMap.get(plan.categoryId)?.icon ?? categoryIcon;

    return (
      <div className="kh-inner p-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-muted">
              {t.coach.schedule.linkedPrepPlan}
            </div>
            <div className="break-words whitespace-normal text-sm font-extrabold text-ink">
              {plan.name}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="kh-tag" data-tone={tone}>
                {t.prep.modes[plan.mode]}
              </span>
              {duration > 0 && (
                <span className="kh-tag tabular-nums" data-tone="NEUTRAL">
                  {duration} {t.common.min}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="kh-mini-btn pressable flex-none"
            onClick={() => setFullscreenPlan({ plan, tone, icon: sheetIcon })}
            aria-label={t.prep.expandList}
            title={t.prep.expandList}
          >
            <Maximize2 size={15} />
          </button>
        </div>

        {plan.mode === 'TABATA' && plan.tabata && (
          <div className="flex flex-wrap gap-1.5 text-xs font-bold tabular-nums">
            <span className="kh-tag" data-tone={tone}>
              {plan.tabata.workSeconds}s / {plan.tabata.restSeconds}s
            </span>
            <span className="kh-tag" data-tone={tone}>
              {plan.tabata.rounds} {t.prep.rounds}
            </span>
            {plan.tabata.restBetweenRoundsSeconds ? (
              <span className="kh-tag" data-tone="NEUTRAL">
                {plan.tabata.restBetweenRoundsSeconds}s
              </span>
            ) : null}
          </div>
        )}

        {plan.mode === 'CIRCUIT' && plan.circuit && (
          <div className="flex flex-wrap gap-1.5 text-xs font-bold tabular-nums">
            <span className="kh-tag" data-tone={tone}>
              {plan.circuit.rounds} {t.prep.rounds}
            </span>
            {plan.circuit.restBetweenRoundsSeconds ? (
              <span className="kh-tag" data-tone="NEUTRAL">
                {plan.circuit.restBetweenRoundsSeconds}s
              </span>
            ) : null}
          </div>
        )}

        {plan.items.length > 0 && (
          <ul className="space-y-2 border-t border-line pt-2.5">
            {plan.items.map((item, idx) => {
              const meta = [
                item.reps ? `${item.reps} ${t.prep.repsShort}` : null,
                item.durationSeconds ? formatPrepDurationSeconds(item.durationSeconds) : null,
                item.restSeconds ? `${t.prep.rest} ${item.restSeconds}s` : null,
                item.restAfterExerciseSeconds ? `${t.prep.restAfterExercise} ${item.restAfterExerciseSeconds}s` : null,
              ].filter(Boolean).join(' · ');

              return (
                <li key={item.id} className="rounded-xl bg-inset px-2.5 py-2 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="min-w-0 flex-1 break-words whitespace-normal font-bold leading-snug text-ink">
                      <span className="mr-1.5 font-extrabold text-muted tabular-nums">{idx + 1}.</span>
                      {item.name}
                    </span>
                    {meta && (
                      <span className="flex-none font-semibold tabular-nums text-muted">{meta}</span>
                    )}
                  </div>
                  {item.sets && item.sets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.sets.map((set, sIdx) => (
                        <span key={sIdx} className="kh-tag tabular-nums" data-tone={tone}>
                          {formatPrepSet(set)}
                        </span>
                      ))}
                    </div>
                  )}
                  {item.notes && (
                    <p className="break-words whitespace-pre-wrap text-xs font-medium text-muted">
                      {item.notes}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {plan.notes && (
          <p className="break-words whitespace-pre-wrap border-t border-line pt-2 text-xs font-medium text-muted">
            {plan.notes}
          </p>
        )}
      </div>
    );
  };

  const renderNoteLines = (notes: string | undefined, compact = false) => {
    const lines = parseNoteLines(notes);
    if (lines.length === 0) return null;
    return (
      <div className={compact ? 'space-y-1.5' : 'kh-inner space-y-2 p-3'}>
        {!compact && (
          <div className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-muted">
            {t.coach.plan.exercisesNotesLabel}
          </div>
        )}
        <ul className="space-y-1.5">
          {lines.map((line, idx) => (
            <li
              key={idx}
              className="flex items-baseline gap-2 rounded-xl bg-inset px-2.5 py-2 text-xs font-semibold leading-snug text-ink"
            >
              <span className="flex-none font-extrabold text-muted tabular-nums">{idx + 1}.</span>
              <span className="min-w-0 flex-1 break-words whitespace-normal">{line}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const renderProgramBody = (
    coaches: CoachPerson[],
    customLabel: string | undefined,
    notes: string | undefined,
    prepPlan: PrepPlan | undefined,
    tone: string,
    categoryIcon: PrepIconId,
  ) => {
    const lines = parseNoteLines(notes);
    const hasPlanItems = Boolean(prepPlan && (prepPlan.items.length > 0 || prepPlan.name));
    return (
      <div className="space-y-3">
        {renderPlaceAndCoaches(coaches)}
        {customLabel && (
          <div className="text-sm font-bold text-ink">{customLabel}</div>
        )}
        {renderNoteLines(notes, false)}
        {prepPlan && renderPrepPlan(prepPlan, tone, categoryIcon)}
        {lines.length === 0 && !hasPlanItems && (
          <EmptyHint variant="inset">{t.coach.schedule.noProgramNotes}</EmptyHint>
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

  let modalNode: ReactNode;

  // Case 1: Single tapped subgroup lane on a split block
  if (block.splitBySubgroup && subgroupId) {
    const lane = getBlockSubgroupLanes(block, group).find((l) => l.id === subgroupId);
    const laneKind = lane?.detail?.kind ?? block.kind;
    const laneActivity = lane?.detail?.activity ?? block.activity;
    const info = resolveActivity(laneKind, laneActivity, lane?.detail?.title);
    const coaches = resolveCoaches([
      lane?.detail?.coachIdOverride ?? block.coachIdOverride ?? lane?.defaultCoachId,
    ]);
    const prepPlan = resolveLinkedPrepPlan(
      laneKind,
      lane?.detail?.prepPlanId,
      lane?.detail?.title,
      lane?.detail?.inlinePrepPlan,
    );

    modalNode = (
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
        wide={Boolean(prepPlan)}
        fitContent={!prepPlan}
        onClose={onClose}
        footer={footer}
      >
        {renderProgramBody(coaches, info.customLabel, lane?.detail?.notes, prepPlan, info.tone, info.categoryIcon)}
      </Modal>
    );
  } else if (block.splitBySubgroup) {
    // Case 3: Whole split block (e.g. tapped from Week view without a specific subgroup)
    const lanes = getBlockSubgroupLanes(block, group);
    modalNode = (
      <Modal
        eyebrow={group.name}
        title={t.coach.schedule.programDetails}
        subtitle={timeSubtitle}
        tone={group.tone}
        wide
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
            const prepPlan = resolveLinkedPrepPlan(
              laneKind,
              lane.detail?.prepPlanId,
              lane.detail?.title,
              lane.detail?.inlinePrepPlan,
            );
            const lines = parseNoteLines(lane.detail?.notes);

            return (
              <div key={lane.id} className="kh-inner p-3 space-y-2">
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
                {renderNoteLines(lane.detail?.notes, true)}
                {prepPlan && renderPrepPlan(prepPlan, info.tone, info.categoryIcon)}
                {lines.length === 0 && !prepPlan && (
                  <EmptyHint variant="inset">{t.coach.schedule.noProgramNotes}</EmptyHint>
                )}
              </div>
            );
          })}
        </div>
      </Modal>
    );
  } else {
    // Case 2: Shared (non-split) block
    const info = resolveActivity(block.kind, block.activity, block.title);
    const coaches = resolveCoaches([block.coachIdOverride]);
    const prepPlan = resolveLinkedPrepPlan(block.kind, block.prepPlanId, block.title, block.inlinePrepPlan);

    modalNode = (
      <Modal
        eyebrow={athleteName ? `${group.name} · ${athleteName}` : group.name}
        title={info.title}
        subtitle={timeSubtitle}
        tone={info.tone}
        headerLeading={
          <span className="kh-tile-icon" data-tone={info.tone} data-tone-ink>
            {info.largeIcon}
          </span>
        }
        wide={Boolean(prepPlan)}
        fitContent={!prepPlan}
        onClose={onClose}
        footer={footer}
      >
        {renderProgramBody(coaches, info.customLabel, block.notes, prepPlan, info.tone, info.categoryIcon)}
      </Modal>
    );
  }

  return (
    <>
      {modalNode}
      {fullscreenPlan && (
        <PrepFullscreenSheet
          open
          onClose={() => setFullscreenPlan(null)}
          title={fullscreenPlan.plan.name}
          subtitle={(() => {
            const dur = computePrepDurationMinutes(fullscreenPlan.plan);
            return [
              t.prep.modes[fullscreenPlan.plan.mode],
              dur > 0 ? `${dur} ${t.common.min}` : null,
            ].filter(Boolean).join(' · ');
          })()}
          icon={fullscreenPlan.icon}
          tone={fullscreenPlan.tone}
          mode={fullscreenPlan.plan.mode}
          items={fullscreenPlan.plan.items}
          tabata={fullscreenPlan.plan.tabata}
          circuit={fullscreenPlan.plan.circuit}
          notes={fullscreenPlan.plan.notes}
        />
      )}
    </>
  );
}
