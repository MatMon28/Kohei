import { CalendarClock, Check, MapPin, Maximize2, User } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useAppState } from '../../../context/AppContext';
import { prepCategoryName } from '../../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPerson, CoachPlace, PrepIconId, PrepPlan } from '../../../types';
import { sortGroupAthletesForRoster, type GroupResolvedLiveRotation } from '../../../utils/coachGroupMode';
import { isGroupArchived } from '../../../utils/coachGroups';
import { getBlockSubgroupLanes, parseNoteLines } from '../../../utils/coachScheduleSplit';
import { cn } from '../../../utils/cn';
import { formatDay, formatMinutes } from '../../../utils/dates';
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
import { SubgroupHeaderStrip } from '../CoachBlockTile';

/**
 * Icon-only tinted apparatus or Prep badge (zero text abbreviations like FX/PH).
 */
export function ActivityIconBadge({
  kind,
  activity,
  size = 'md',
  title,
}: {
  kind: 'APPARATUS' | 'PREP';
  activity: string;
  size?: 'xs' | 'sm' | 'md';
  title?: string;
}) {
  const { state, lang, apparatusName } = useAppState();
  const cat = kind === 'PREP' ? state.prepCategories.find((c) => c.id === activity) : undefined;
  const tone = kind === 'APPARATUS' ? activity : (cat?.tone ?? 'COND');
  const label =
    title ??
    (kind === 'APPARATUS'
      ? apparatusName(activity as Apparatus)
      : (cat ? prepCategoryName(cat, lang) : activity));
  const boxCls =
    size === 'xs' ? 'size-6 rounded-full' : size === 'sm' ? 'size-7 rounded-full' : 'size-8 rounded-full';
  const iconSize = size === 'xs' ? 14 : size === 'sm' ? 15 : 17;

  return (
    <span
      data-tone={tone}
      title={label}
      aria-label={label}
      className={cn('grid flex-none place-items-center bg-tone text-tone-ink', boxCls)}
    >
      <span data-tone-ink className="grid place-items-center">
        {kind === 'APPARATUS' ? (
          <ApparatusIcon apparatus={activity as Apparatus} size={iconSize} />
        ) : (
          <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={iconSize} />
        )}
      </span>
    </span>
  );
}

/**
 * Full-day schedule modal showing the active group's complete rotation timeline,
 * coherent with Coach Mode's `CoachTrainingRotations` and `CoachBlockDetailModal`.
 */
export function GroupFullScheduleModal({
  group,
  athleteName,
  date,
  live,
  onClose,
}: {
  group: CoachGroup;
  athleteName?: string;
  date: string;
  live: GroupResolvedLiveRotation;
  onClose: () => void;
}) {
  const { state, lang, t, apparatusName } = useAppState();
  const gm = t.coach.groupMode;
  const [fullscreenPlan, setFullscreenPlan] = useState<{
    plan: PrepPlan;
    tone: string;
    icon: PrepIconId;
  } | null>(null);

  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const prepPlanMap = useMemo(() => new Map(state.prepPlans.map((p) => [p.id, p])), [state.prepPlans]);
  const personMap = useMemo(() => new Map(state.coachPeople.map((p) => [p.id, p])), [state.coachPeople]);
  const placeMap = useMemo(() => new Map(state.coachPlaces.map((p) => [p.id, p])), [state.coachPlaces]);

  const resolveActivity = (
    kind: 'APPARATUS' | 'PREP',
    activity: string,
    customTitle?: string,
  ): {
    title: string;
    customLabel?: string;
    tone: string;
    categoryIcon: PrepIconId;
    icon: ReactNode;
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
        icon: <ApparatusIcon apparatus={app} size={20} />,
        smallIcon: <ApparatusIcon apparatus={app} size={15} />,
      };
    }
    const prepCat = prepCatMap.get(activity);
    const title = prepCat ? prepCategoryName(prepCat, lang) : customTitle || t.nav.prep;
    const trimmed = customTitle?.trim();
    const iconId = prepCat?.icon ?? 'DUMBBELL';
    return {
      title,
      customLabel: trimmed && trimmed !== title ? trimmed : undefined,
      tone: prepCat?.tone ?? group.tone,
      categoryIcon: iconId,
      icon: <PrepIcon id={iconId} size={20} />,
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

  const renderPlaceAndCoaches = (place: CoachPlace | undefined, coaches: CoachPerson[]) => {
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

  const renderNoteLines = (notes: string | undefined) => {
    const lines = parseNoteLines(notes);
    if (lines.length === 0) return null;
    return (
      <div className="kh-inner space-y-1.5 p-2.5">
        <ul className="space-y-1.5">
          {lines.map((line, idx) => (
            <li
              key={idx}
              className="flex items-baseline gap-2 rounded-xl bg-inset px-2.5 py-1.5 text-xs font-semibold leading-snug text-ink"
            >
              <span className="flex-none font-extrabold text-muted tabular-nums">{idx + 1}.</span>
              <span className="min-w-0 flex-1 break-words whitespace-normal">{line}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const renderPrepPlan = (plan: PrepPlan, tone: string, categoryIcon: PrepIconId) => {
    const duration = computePrepDurationMinutes(plan);
    const sheetIcon = prepCatMap.get(plan.categoryId)?.icon ?? categoryIcon;

    return (
      <div className="kh-inner space-y-2.5 p-3">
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
          <ul className="space-y-1.5 border-t border-line pt-2">
            {plan.items.map((item, idx) => {
              const meta = [
                item.reps ? `${item.reps} ${t.prep.repsShort}` : null,
                item.durationSeconds ? formatPrepDurationSeconds(item.durationSeconds) : null,
                item.restSeconds ? `${t.prep.rest} ${item.restSeconds}s` : null,
                item.restAfterExerciseSeconds ? `${t.prep.restAfterExercise} ${item.restAfterExerciseSeconds}s` : null,
              ].filter(Boolean).join(' · ');

              return (
                <li key={item.id} className="space-y-1.5 rounded-xl bg-inset px-2.5 py-2">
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

  return (
    <>
      <Modal
        title={gm.fullScheduleTitle}
        eyebrow={
          athleteName
            ? `${group.name} · ${athleteName} · ${formatDay(date, lang, 'short')}`
            : `${group.name} · ${formatDay(date, lang, 'short')}`
        }
        onClose={onClose}
        tone={group.tone}
        wide
        tall
        headerAction={
          <span className="kh-tile-icon" data-tone={group.tone} data-tone-ink aria-hidden="true">
            <CalendarClock size={18} />
          </span>
        }
        footer={
          <button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onClose}>
            {t.common.done}
          </button>
        }
      >
        {live.isRest ? (
          <EmptyHint variant="inset">{gm.restDayToday}</EmptyHint>
        ) : live.sessions.length === 0 ? (
          <EmptyHint variant="inset">{gm.noRotationsToday}</EmptyHint>
        ) : (
          <div className="space-y-4">
            {live.sessions.map((sess) => {
              const hasAnySplitPermanent =
                group.subgroups.length > 0 && sess.blocks.some((b) => b.splitBySubgroup);
              return (
                <div key={sess.id} className="space-y-2.5">
                  {live.sessions.length > 1 && (
                    <div className="flex items-center justify-between px-1 text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
                      <span>{sess.name || group.name}</span>
                      <span className="tabular-nums">{sess.startTime}–{sess.endTime}</span>
                    </div>
                  )}
                  {hasAnySplitPermanent && <SubgroupHeaderStrip subgroups={group.subgroups} />}
                  <div className="space-y-2.5">
                    {sess.blocks.map((blk) => {
                      const isNow = live.nowBlock?.id === blk.id;
                      const isNext = !isNow && live.nextBlock?.id === blk.id;
                      const placeId = blk.placeId ?? sess.placeId ?? group.defaultPlaceId;
                      const place = placeId ? placeMap.get(placeId) : undefined;
                      const timeSubtitle = `${blk.startTime}–${blk.endTime} · ${formatMinutes(blk.minutes)}`;
                      const lanes = blk.splitBySubgroup ? getBlockSubgroupLanes(blk, group) : [];

                      if (blk.splitBySubgroup && lanes.length > 0) {
                        const resolvedLanes = lanes.map((lane) => {
                          const kind = lane.detail?.kind ?? blk.kind;
                          const activity = lane.detail?.activity ?? blk.activity;
                          const info = resolveActivity(kind, activity, lane.detail?.title);
                          const coaches = resolveCoaches([
                            lane.detail?.coachIdOverride ?? blk.coachIdOverride ?? lane.defaultCoachId,
                          ]);
                          const prepPlan = resolveLinkedPrepPlan(
                            kind,
                            lane.detail?.prepPlanId,
                            lane.detail?.title,
                            lane.detail?.inlinePrepPlan,
                          );
                          const notes = lane.detail?.notes?.trim() ? lane.detail.notes : blk.notes;
                          return { lane, info, coaches, prepPlan, notes };
                        });
                        const anyHasRichPlan = resolvedLanes.some((r) => Boolean(r.prepPlan));
                        const laneGridClass = anyHasRichPlan
                          ? (lanes.length >= 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2')
                          : undefined;

                        return (
                          <div key={blk.id} className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                              <span className="text-xs font-extrabold tabular-nums text-muted">
                                {timeSubtitle}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {place && (
                                  <span className="kh-tag !py-0 text-[10px]" data-tone={place.tone ?? group.tone}>
                                    <MapPin size={11} />
                                    {place.name}
                                  </span>
                                )}
                                {isNow && (
                                  <span className="kh-tag !py-0 text-[10px] font-extrabold" data-tone="OK">
                                    <span data-tone-ink>{gm.nowLabel}</span>
                                  </span>
                                )}
                                {isNext && (
                                  <span className="kh-tag !py-0 text-[10px] font-extrabold" data-tone="NEUTRAL">
                                    {gm.nextLabel}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div
                              className={cn('grid gap-2', laneGridClass)}
                              style={laneGridClass ? undefined : { gridTemplateColumns: `repeat(${Math.min(lanes.length, 3)}, minmax(0, 1fr))` }}
                            >
                              {resolvedLanes.map(({ lane, info, coaches, prepPlan, notes }) => (
                                <div
                                  key={lane.id}
                                  data-tone={info.tone}
                                  className={cn(
                                    'kh-tile flex flex-col gap-2 p-3',
                                    isNow && 'kh-schedule-block-now',
                                  )}
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="kh-tile-icon !size-8 flex-none" data-tone={info.tone} data-tone-ink>
                                      {info.smallIcon}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-[10px] font-extrabold uppercase tracking-[0.05em] opacity-80" data-tone-ink>
                                        {lane.label}
                                      </div>
                                      <div className="break-words whitespace-normal text-sm font-extrabold leading-tight" data-tone-ink>
                                        {info.title}
                                      </div>
                                    </div>
                                  </div>
                                  {info.customLabel && (
                                    <div className="text-xs font-bold opacity-90" data-tone-ink>
                                      {info.customLabel}
                                    </div>
                                  )}
                                  {coaches.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      {coaches.map((coach) => (
                                        <span key={coach.id} className="kh-tag" data-tone={coach.tone}>
                                          <User size={11} />
                                          {coach.name}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  {renderNoteLines(notes)}
                                  {prepPlan && renderPrepPlan(prepPlan, info.tone, info.categoryIcon)}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      }

                      const info = resolveActivity(blk.kind, blk.activity, blk.title);
                      const coaches = resolveCoaches([blk.coachIdOverride]);
                      const prepPlan = resolveLinkedPrepPlan(blk.kind, blk.prepPlanId, blk.title, blk.inlinePrepPlan);

                      return (
                        <div
                          key={blk.id}
                          data-tone={info.tone}
                          className={cn(
                            'kh-tile space-y-2.5 p-3',
                            isNow && 'kh-schedule-block-now',
                          )}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="kh-tile-icon flex-none" data-tone={info.tone} data-tone-ink>
                              {info.icon}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="break-words whitespace-normal text-[0.9375rem] font-extrabold leading-tight" data-tone-ink>
                                {info.title}
                              </div>
                              <div className="mt-0.5 text-xs font-extrabold tabular-nums opacity-85" data-tone-ink>
                                {timeSubtitle}
                              </div>
                            </div>
                            {isNow && (
                              <span className="kh-tag flex-none !py-0 text-[10px] font-extrabold" data-tone="OK">
                                <span data-tone-ink>{gm.nowLabel}</span>
                              </span>
                            )}
                            {isNext && (
                              <span className="kh-tag flex-none !py-0 text-[10px] font-extrabold" data-tone="NEUTRAL">
                                {gm.nextLabel}
                              </span>
                            )}
                          </div>
                          {info.customLabel && (
                            <div className="text-xs font-bold opacity-90" data-tone-ink>
                              {info.customLabel}
                            </div>
                          )}
                          {renderPlaceAndCoaches(place, coaches)}
                          {renderNoteLines(blk.notes)}
                          {prepPlan && renderPrepPlan(prepPlan, info.tone, info.categoryIcon)}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>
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

/** Clean modal for switching active Coach group inside Multi-Gymnast (Group) Mode. */
export function GroupPickerModal({
  activeGroupId,
  date,
  onSelect,
  onClose,
}: {
  activeGroupId: string;
  date: string;
  onSelect: (groupId: string) => void;
  onClose: () => void;
}) {
  const { state, t } = useAppState();
  const gm = t.coach.groupMode;
  const groups = state.coachGroups.filter((g) => !g.isTemporary && !isGroupArchived(g));
  const list = groups.length > 0 ? groups : state.coachGroups.filter((g) => !isGroupArchived(g));

  return (
    <Modal title={gm.switchGroupTitle} onClose={onClose} fitContent>
      <div className="space-y-2">
        {list.map((g) => {
          const r = sortGroupAthletesForRoster(g, state.coachAthletes, state.coachAttendance, date);
          const disabled = r.allOrdered.length === 0;
          const active = g.id === activeGroupId;
          return (
            <button
              key={g.id}
              type="button"
              disabled={disabled}
              data-tone={g.tone}
              aria-pressed={active}
              onClick={() => {
                onSelect(g.id);
                onClose();
              }}
              className={cn(
                'pressable flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-colors',
                disabled && 'cursor-not-allowed opacity-45',
                active
                  ? 'kh-tile border-tone-border ring-2 ring-tone-border'
                  : 'border-line bg-inset hover:bg-hover',
              )}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-extrabold" data-tone-ink={active ? '' : undefined}>
                  {g.name}
                </span>
                <span className="block text-xs font-semibold text-muted tabular-nums">
                  {r.presentAthletes.length}/{r.allOrdered.length} {t.coach.groups.athletes.toLowerCase()}
                </span>
              </span>
              {active && (
                <span className="grid size-6 flex-none place-items-center rounded-full bg-card text-ink">
                  <Check size={13} strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
