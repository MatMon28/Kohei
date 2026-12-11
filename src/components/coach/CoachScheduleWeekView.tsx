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
  resolveEffectiveGroupDay,
} from '../../utils/coachSchedule';
import { formatDay, todayKey } from '../../utils/dates';
import { weekDaysOf } from '../../utils/planning';
import { EmptyHint } from '../common/Tile';

export interface CoachScheduleWeekViewProps {
  weekStart: string;
  groups: CoachGroup[];
  layoutMode: 'TIMELINE' | 'CARDS';
  placeIds: string[];
  coachIds: string[];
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
  onSelectDay,
  onOpenBlockDetail,
  onAddBlock,
}: CoachScheduleWeekViewProps) {
  const { state, lang, code, t } = useApp();
  const dates = useMemo(() => weekDaysOf(weekStart), [weekStart]);
  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const today = todayKey();
  const singleGroupId = groups.length === 1 ? groups[0].id : undefined;

  if (groups.length === 0) {
    return (
      <section className="kh-card p-4">
        <EmptyHint>{t.coach.schedule.noGroupsSelected}</EmptyHint>
      </section>
    );
  }

  const getBlockSummary = (group: CoachGroup, block: CoachPlannedBlock): string => {
    if (block.splitBySubgroup) {
      return getBlockSubgroupLanes(block, group)
        .map((lane) => {
          const sub = lane.detail;
          if (!sub) return null;
          const cat = sub.kind === 'PREP' ? prepCatMap.get(sub.activity) : undefined;
          const label =
            sub.kind === 'APPARATUS'
              ? code(sub.activity as Apparatus)
              : cat
                ? prepCategoryName(cat, lang)
                : sub.title || sub.activity;
          return `${lane.short}:${label}`;
        })
        .filter(Boolean)
        .join(' ');
    }
    if (block.kind === 'APPARATUS') {
      return code(block.activity as Apparatus);
    }
    const cat = prepCatMap.get(block.activity);
    return cat ? prepCategoryName(cat, lang) : block.title || block.activity;
  };

  const getBlockTone = (group: CoachGroup, block: CoachPlannedBlock): string => {
    if (block.splitBySubgroup) return group.tone;
    if (block.kind === 'APPARATUS') return block.activity;
    return prepCatMap.get(block.activity)?.tone ?? 'COND';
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

  const renderCompactBlock = (date: string, group: CoachGroup, session: CoachPlannedSession, block: CoachPlannedBlock) => (
    <button
      key={`${date}:${group.id}:${session.id}:${block.id}`}
      type="button"
      data-tone={getBlockTone(group, block)}
      onClick={() => onOpenBlockDetail({ group, session, block })}
      className="kh-tile pressable w-full p-1.5 text-left text-[11px]"
    >
      <div className="font-bold tabular-nums opacity-75" data-tone-ink>
        {block.startTime}
      </div>
      <div className="truncate font-extrabold" data-tone-ink>
        {getBlockSummary(group, block)}
      </div>
    </button>
  );

  if (layoutMode === 'CARDS') {
    return (
      <div className="grid gap-2.5 md:grid-cols-2">
        {dates.map((date) => {
          const isToday = date === today;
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
                    <div key={group.id} className="space-y-1">
                      <div className="truncate px-1 text-[11px] font-extrabold text-muted">{group.name}</div>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {sessions.flatMap(({ session, blocks }) =>
                          blocks.map((block) => renderCompactBlock(date, group, session, block)),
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
    <div className="overflow-x-auto" data-no-swipe>
      <div className="grid min-w-[780px] grid-cols-7 gap-2 lg:min-w-0">
        {dates.map((date) => {
          const isToday = date === today;
          const dayGroups = getDayGroupEntries(date);

          return (
            <div
              key={date}
              data-tone={isToday ? 'SR' : undefined}
              className={cn('kh-card space-y-2 p-2', isToday && 'border-2')}
            >
              <button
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

              {dayGroups.map(({ group, sessions }) => (
                <div key={group.id} className="space-y-1">
                  <div className="truncate px-1 text-[11px] font-extrabold text-muted">{group.name}</div>
                  {sessions.flatMap(({ session, blocks }) =>
                    blocks.map((block) => renderCompactBlock(date, group, session, block)),
                  )}
                </div>
              ))}

              <button
                type="button"
                onClick={() => onAddBlock(date, singleGroupId)}
                className="kh-btn pressable w-full !min-h-7 !text-[11px]"
              >
                <Plus size={12} /> {t.common.add}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
