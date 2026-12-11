import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPlannedBlock, CoachPlannedSession } from '../../types';
import { cn } from '../../utils/cn';
import {
  blockMatchesCoachFilter,
  blockMatchesPlaceFilter,
  getBlockSubgroupLanes,
  isBlockActiveNow,
  nowMinutesOf,
  resolveEffectiveGroupDay,
} from '../../utils/coachSchedule';
import { formatDay, formatMinutes, todayKey } from '../../utils/dates';
import { weekDaysOf } from '../../utils/planning';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint } from '../common/Tile';

export interface CoachScheduleWeekViewProps {
  weekStart: string;
  groups: CoachGroup[];
  layoutMode: 'TIMELINE' | 'CARDS';
  placeIds: string[];
  coachIds: string[];
  nowMinutes?: number;
  todayDate?: string;
  onSelectDay: (date: string) => void;
  onOpenBlockDetail: (params: {
    group: CoachGroup;
    session: CoachPlannedSession;
    block: CoachPlannedBlock;
    subgroupId?: string;
  }) => void;
  onAddBlock: (date: string, groupId?: string) => void;
}

export function CoachScheduleWeekView({
  weekStart,
  groups,
  layoutMode,
  placeIds,
  coachIds,
  nowMinutes,
  todayDate,
  onSelectDay,
  onOpenBlockDetail,
  onAddBlock,
}: CoachScheduleWeekViewProps) {
  const { state, lang, code, t } = useApp();
  const dates = useMemo(() => weekDaysOf(weekStart), [weekStart]);
  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const effectiveToday = todayDate ?? todayKey();
  const effectiveNow = nowMinutes ?? nowMinutesOf();
  const singleGroupId = groups.length === 1 ? groups[0].id : undefined;

  if (groups.length === 0) {
    return (
      <section className="kh-card p-4">
        <EmptyHint>{t.coach.schedule.noGroupsSelected}</EmptyHint>
      </section>
    );
  }

  const resolveActivity = (kind: 'APPARATUS' | 'PREP', activity: string, title?: string) => {
    if (kind === 'APPARATUS') {
      return {
        tone: activity,
        label: code(activity as Apparatus),
        cat: undefined,
      };
    }
    const cat = prepCatMap.get(activity);
    return {
      tone: cat?.tone ?? 'COND',
      label: cat ? prepCategoryName(cat, lang) : title || activity,
      cat,
    };
  };

  const getDayGroupEntries = (date: string) =>
    groups
      .map((group) => {
        const resolved = resolveEffectiveGroupDay(state, group, date);
        if (resolved.isRest || resolved.sessions.length === 0) return null;
        const sessions = resolved.sessions
          .filter((sess) => !sess.isRest)
          .map((sess) => ({
            session: sess,
            blocks: sess.blocks.filter(
              (b) =>
                blockMatchesPlaceFilter(b, sess, group, placeIds) &&
                blockMatchesCoachFilter(b, group, coachIds),
            ),
          }))
          .filter((entry) => entry.blocks.length > 0);
        if (sessions.length === 0) return null;
        return { group, sessions };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const renderWeekBlock = (date: string, group: CoachGroup, session: CoachPlannedSession, block: CoachPlannedBlock) => {
    const activeNow = isBlockActiveNow(block, date, effectiveNow, effectiveToday);
    const lanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : [];
    const timeRange = `${block.startTime}–${block.endTime}`;

    if (!block.splitBySubgroup || lanes.length === 0) {
      const { tone, label, cat } = resolveActivity(block.kind, block.activity, block.title);
      return (
        <button
          key={`${date}:${group.id}:${session.id}:${block.id}`}
          type="button"
          data-tone={tone}
          aria-label={`${label} ${timeRange}`}
          onClick={() => onOpenBlockDetail({ group, session, block })}
          className={cn(
            'kh-tile pressable relative flex min-h-[58px] w-full flex-col items-center justify-center gap-1 px-2 py-2 text-center',
            activeNow && 'kh-schedule-block-now',
          )}
        >
          <span
            className="pointer-events-none absolute right-1.5 top-1 text-[10px] font-extrabold tabular-nums leading-none opacity-75"
            data-tone-ink
          >
            {formatMinutes(block.minutes)}
          </span>
          <span className="flex flex-none items-center justify-center" data-tone-ink>
            {block.kind === 'APPARATUS' ? (
              <ApparatusIcon apparatus={block.activity as Apparatus} size={18} />
            ) : (
              <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={18} />
            )}
          </span>
          <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
            {timeRange}
          </span>
        </button>
      );
    }

    return (
      <div
        key={`${date}:${group.id}:${session.id}:${block.id}`}
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` }}
      >
        {lanes.map((lane) => {
          const sub = lane.detail;
          const durationBadge = (
            <span
              className="pointer-events-none absolute right-1 top-1 text-[9px] font-extrabold tabular-nums leading-none opacity-75"
              data-tone-ink
            >
              {formatMinutes(block.minutes)}
            </span>
          );

          if (!sub) {
            return (
              <button
                key={lane.id}
                type="button"
                data-tone="NEUTRAL"
                aria-label={`${lane.label} ${timeRange}`}
                onClick={() => onOpenBlockDetail({ group, session, block, subgroupId: lane.id })}
                className={cn(
                  'kh-tile pressable relative flex min-h-[58px] w-full flex-col items-center justify-center gap-1 px-1 py-2 text-center',
                  activeNow && 'kh-schedule-block-now',
                )}
              >
                {durationBadge}
                <span className="text-xs font-extrabold opacity-60" data-tone-ink>—</span>
                <span className="text-[9px] font-extrabold tabular-nums leading-none opacity-80" data-tone-ink>
                  {timeRange}
                </span>
              </button>
            );
          }

          const { tone, label, cat } = resolveActivity(sub.kind, sub.activity, sub.title);
          return (
            <button
              key={lane.id}
              type="button"
              data-tone={tone}
              aria-label={`${label} ${timeRange}`}
              onClick={() => onOpenBlockDetail({ group, session, block, subgroupId: lane.id })}
              className={cn(
                'kh-tile pressable relative flex min-h-[58px] w-full flex-col items-center justify-center gap-1 px-1 py-2 text-center',
                activeNow && 'kh-schedule-block-now',
              )}
            >
              {durationBadge}
              <span className="flex flex-none items-center justify-center" data-tone-ink>
                {sub.kind === 'APPARATUS' ? (
                  <ApparatusIcon apparatus={sub.activity as Apparatus} size={16} />
                ) : (
                  <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={16} />
                )}
              </span>
              <span className="text-[9px] font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                {timeRange}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const renderGroupSubgroupStrip = (group: CoachGroup) =>
    group.subgroups.length > 0 ? (
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${group.subgroups.length}, minmax(0, 1fr))` }}
      >
        {group.subgroups.map((sg) => (
          <div
            key={sg.id}
            className="rounded-md bg-inset px-1 py-0.5 text-center text-[10px] font-extrabold text-muted"
          >
            {sg.short}
          </div>
        ))}
      </div>
    ) : null;

  if (layoutMode === 'CARDS') {
    return (
      <div className="grid gap-2.5 md:grid-cols-2">
        {dates.map((date) => {
          const isToday = date === effectiveToday;
          const dayGroups = getDayGroupEntries(date);

          return (
            <section
              key={date}
              data-tone={isToday ? 'SR' : undefined}
              className={cn('kh-card space-y-2 p-3', isToday && 'border-2')}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-tone={isToday ? 'SR' : undefined}
                  onClick={() => onSelectDay(date)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-left text-xs font-extrabold capitalize',
                    isToday ? 'kh-tile' : 'bg-inset text-ink hover:bg-hover',
                  )}
                >
                  <span data-tone-ink={isToday || undefined}>{formatDay(date, lang, 'long')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddBlock(date, singleGroupId)}
                  className="kh-mini-btn pressable !size-7 flex-none"
                  aria-label={t.coach.schedule.addSlot}
                  title={t.coach.schedule.addSlot}
                >
                  <Plus size={14} />
                </button>
              </div>

              {dayGroups.length === 0 ? (
                <div className="rounded-lg bg-inset px-2.5 py-2 text-xs font-semibold text-muted">
                  {t.coach.schedule.noSessionsForDay}
                </div>
              ) : (
                <div className="space-y-2">
                  {dayGroups.map(({ group, sessions }) => (
                    <div key={group.id} className="space-y-1.5">
                      <div className="truncate px-1 text-[11px] font-extrabold text-muted">{group.name}</div>
                      {renderGroupSubgroupStrip(group)}
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {sessions.flatMap(({ session, blocks }) =>
                          blocks.map((block) => renderWeekBlock(date, group, session, block)),
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  }

  // TIMELINE: 7-column Week Grid
  return (
    <div className="kh-card overflow-auto max-h-[75dvh] px-3 pb-3 pt-0" data-no-swipe>
      <div className="min-w-[780px] lg:min-w-0">
        {/* Flush Sticky Day-Header Row */}
        <div className="kh-schedule-sticky-head -mx-3 grid grid-cols-7 gap-2 border-b border-line px-3 pb-2 pt-3">
          {dates.map((date) => {
            const isToday = date === effectiveToday;
            return (
              <button
                key={date}
                type="button"
                data-tone={isToday ? 'SR' : undefined}
                onClick={() => onSelectDay(date)}
                className={cn(
                  'w-full rounded-lg px-2 py-1 text-center text-xs font-extrabold capitalize',
                  isToday ? 'kh-tile' : 'bg-inset text-ink hover:bg-hover',
                )}
              >
                <span data-tone-ink={isToday || undefined}>{formatDay(date, lang, 'short')}</span>
              </button>
            );
          })}
        </div>

        {/* Per-Day Columns */}
        <div className="mt-2 grid grid-cols-7 gap-2">
          {dates.map((date) => {
            const dayGroups = getDayGroupEntries(date);

            return (
              <div key={date} className="flex flex-col space-y-2 rounded-xl bg-inset p-1.5">
                {dayGroups.map(({ group, sessions }) => (
                  <div key={group.id} className="space-y-1">
                    <div className="truncate px-1 text-[11px] font-extrabold text-muted">{group.name}</div>
                    {renderGroupSubgroupStrip(group)}
                    {sessions.flatMap(({ session, blocks }) =>
                      blocks.map((block) => renderWeekBlock(date, group, session, block)),
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => onAddBlock(date, singleGroupId)}
                  className="kh-btn pressable mt-auto w-full !min-h-7 !text-[11px]"
                >
                  <Plus size={12} /> {t.common.add}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
