import { CalendarClock, Check } from 'lucide-react';
import { useMemo } from 'react';
import { useAppState } from '../../../context/AppContext';
import { prepCategoryName } from '../../../data/prepCategories';
import type { Apparatus, CoachGroup } from '../../../types';
import { sortGroupAthletesForRoster, type GroupResolvedLiveRotation } from '../../../utils/coachGroupMode';
import { getBlockSubgroupLanes } from '../../../utils/coachScheduleSplit';
import { cn } from '../../../utils/cn';
import { formatDay } from '../../../utils/dates';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { Modal } from '../../common/Modal';
import { PrepIcon } from '../../common/PrepIcon';
import { EmptyHint } from '../../common/Tile';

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
    size === 'xs' ? 'size-6 rounded-lg' : size === 'sm' ? 'size-7 rounded-xl' : 'size-8 rounded-xl';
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
 * including paired subgroup lanes rendered side by side.
 */
export function GroupFullScheduleModal({
  group,
  date,
  live,
  onClose,
}: {
  group: CoachGroup;
  date: string;
  live: GroupResolvedLiveRotation;
  onClose: () => void;
}) {
  const { state, lang, t, apparatusName } = useAppState();
  const gm = t.coach.groupMode;
  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const prepPlanMap = useMemo(() => new Map(state.prepPlans.map((p) => [p.id, p])), [state.prepPlans]);

  const activityLabel = (kind: 'APPARATUS' | 'PREP', activity: string, planId?: string, title?: string) => {
    if (title?.trim()) return title.trim();
    if (kind === 'APPARATUS') return apparatusName(activity as Apparatus);
    const plan = planId ? prepPlanMap.get(planId) : undefined;
    if (plan?.name) return plan.name;
    const cat = prepCatMap.get(activity);
    return cat ? prepCategoryName(cat, lang) : t.nav.prep;
  };

  return (
    <Modal
      title={gm.fullScheduleTitle}
      eyebrow={`${group.name} · ${formatDay(date, lang, 'short')}`}
      onClose={onClose}
      tone={group.tone}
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
          {live.sessions.map((sess) => (
            <div key={sess.id} className="space-y-2">
              {live.sessions.length > 1 && (
                <div className="flex items-center justify-between px-1 text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
                  <span>{sess.name || group.name}</span>
                  <span className="tabular-nums">{sess.startTime}–{sess.endTime}</span>
                </div>
              )}
              <div className="space-y-2">
                {sess.blocks.map((blk) => {
                  const isNow = live.nowBlock?.id === blk.id;
                  const isNext = live.nextBlock?.id === blk.id;
                  const lanes = blk.splitBySubgroup ? getBlockSubgroupLanes(blk, group) : [];
                  return (
                    <div
                      key={blk.id}
                      data-tone={isNow ? group.tone : undefined}
                      className={cn(
                        'kh-card space-y-2 p-3',
                        isNow && 'ring-2 ring-tone-border',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold tabular-nums text-muted">
                          {blk.startTime}–{blk.endTime} · {blk.minutes} {t.common.min}
                        </span>
                        {isNow && (
                          <span className="kh-tag !py-0 text-[10px] font-extrabold" data-tone="OK">
                            <span data-tone-ink>{gm.nowLabel}</span>
                          </span>
                        )}
                        {!isNow && isNext && (
                          <span className="kh-tag !py-0 text-[10px] font-extrabold" data-tone={group.tone}>
                            <span data-tone-ink>{gm.nextLabel}</span>
                          </span>
                        )}
                      </div>

                      {blk.splitBySubgroup && lanes.length > 0 ? (
                        <div
                          className="grid gap-2"
                          style={{ gridTemplateColumns: `repeat(${Math.min(lanes.length, 3)}, minmax(0, 1fr))` }}
                        >
                          {lanes.map((lane) => {
                            const kind = lane.detail?.kind ?? blk.kind;
                            const activity = lane.detail?.activity ?? blk.activity;
                            const label = activityLabel(kind, activity, lane.detail?.prepPlanId, lane.detail?.title);
                            const notes = lane.detail?.notes ?? blk.notes;
                            const laneTone =
                              kind === 'APPARATUS'
                                ? activity
                                : (prepCatMap.get(activity)?.tone ?? 'COND');
                            return (
                              <div
                                key={lane.id}
                                data-tone={laneTone}
                                className="kh-tile flex flex-col gap-1.5 p-2.5"
                              >
                                <div className="flex items-center gap-1.5">
                                  <ActivityIconBadge kind={kind} activity={activity} size="sm" />
                                  <span className="min-w-0 flex-1 truncate text-xs font-extrabold" data-tone-ink>
                                    {lane.label}
                                  </span>
                                </div>
                                <div className="truncate text-xs font-bold" data-tone-ink>{label}</div>
                                {notes && (
                                  <div className="line-clamp-2 text-[11px] opacity-80">{notes}</div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex items-start gap-2.5">
                          <ActivityIconBadge kind={blk.kind} activity={blk.activity} size="md" />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-extrabold">
                              {activityLabel(blk.kind, blk.activity, blk.prepPlanId, blk.title)}
                            </div>
                            {blk.notes && (
                              <p className="mt-0.5 whitespace-pre-wrap text-xs text-muted">{blk.notes}</p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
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
  const groups = state.coachGroups.filter((g) => !g.isTemporary);
  const list = groups.length > 0 ? groups : state.coachGroups;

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
              <span className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" data-tone={g.tone} className="size-3 flex-none rounded-full bg-tone-accent" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-extrabold" data-tone-ink={active ? '' : undefined}>
                    {g.name}
                  </span>
                  <span className="block text-xs font-semibold text-muted tabular-nums">
                    {r.presentAthletes.length}/{r.allOrdered.length} {t.coach.groups.athletes.toLowerCase()}
                  </span>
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
