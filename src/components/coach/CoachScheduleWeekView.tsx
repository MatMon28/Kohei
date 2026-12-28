import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { useAppState } from '../../context/AppContext';
import type { CoachCompetition, CoachGroup, CoachPlannedBlock, CoachPlannedSession } from '../../types';
import { cn } from '../../utils/cn';
import { getGroupCompetitionsForDate } from '../../utils/coachCompetitions';
import {
  blockMatchesCoachFilter,
  blockMatchesPlaceFilter,
  isBlockActiveNow,
  nowMinutesOf,
  resolveScheduleDayForGroup,
} from '../../utils/coachSchedule';
import { formatDay, todayKey } from '../../utils/dates';
import { weekDaysOf } from '../../utils/planning';
import { EmptyHint } from '../common/Tile';
import { CoachBlockTile, SubgroupHeaderStrip } from './CoachBlockTile';
import { CoachScheduleCompetitionTile } from './CoachCompetitionBanner';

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
    date: string;
    group: CoachGroup;
    session: CoachPlannedSession;
    block: CoachPlannedBlock;
    subgroupId?: string;
    athleteId?: string;
    athleteName?: string;
  }) => void;
  onOpenCompetition?: (comp: CoachCompetition) => void;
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
  onOpenCompetition,
  onAddBlock,
}: CoachScheduleWeekViewProps) {
  const { state, lang, code, t } = useAppState();
  const {
    prepCategories,
    coachAthletes,
    coachRecurringPlans,
    coachDayPlans,
    coachAthleteRecurringPlans,
    coachAthleteDayPlans,
    coachCompetitions,
  } = state;
  const dates = useMemo(() => weekDaysOf(weekStart), [weekStart]);
  const prepCatMap = useMemo(() => new Map(prepCategories.map((c) => [c.id, c])), [prepCategories]);
  const effectiveToday = todayDate ?? todayKey();
  const effectiveNow = nowMinutes ?? nowMinutesOf();
  const singleGroupId = groups.length === 1 ? groups[0].id : undefined;

  const weekEntriesByDate = useMemo(() => {
    const byDate = new Map<
      string,
      Array<{
        group: CoachGroup;
        sessions: Array<{
          session: CoachPlannedSession;
          blocks: CoachPlannedBlock[];
          athleteId?: string;
          athleteName?: string;
        }>;
      }>
    >();
    const scheduleSlice = {
      coachAthletes,
      coachRecurringPlans,
      coachDayPlans,
      coachAthleteRecurringPlans,
      coachAthleteDayPlans,
      coachCompetitions,
    };
    for (const date of dates) {
      const list: Array<{
        group: CoachGroup;
        sessions: Array<{
          session: CoachPlannedSession;
          blocks: CoachPlannedBlock[];
          athleteId?: string;
          athleteName?: string;
        }>;
      }> = [];
      for (const group of groups) {
        const displaySessions = resolveScheduleDayForGroup(scheduleSlice, group, date);
        const sessions = displaySessions
          .filter((ds) => !ds.session.isRest)
          .map((ds) => ({
            session: ds.session,
            athleteId: ds.athleteId,
            athleteName: ds.athleteName,
            blocks: ds.session.blocks.filter(
              (b) =>
                blockMatchesPlaceFilter(b, ds.session, group, placeIds) &&
                blockMatchesCoachFilter(b, group, coachIds),
            ),
          }))
          .filter((entry) => entry.blocks.length > 0);
        if (sessions.length > 0) list.push({ group, sessions });
      }
      byDate.set(date, list);
    }
    return byDate;
  }, [
    dates,
    groups,
    coachAthletes,
    coachRecurringPlans,
    coachDayPlans,
    coachAthleteRecurringPlans,
    coachAthleteDayPlans,
    coachCompetitions,
    placeIds,
    coachIds,
  ]);

  const weekCompetitionsByDate = useMemo(() => {
    const byDate = new Map<string, Array<{ group: CoachGroup; competition: CoachCompetition }>>();
    for (const date of dates) {
      const list: Array<{ group: CoachGroup; competition: CoachCompetition }> = [];
      for (const group of groups) {
        const comps = getGroupCompetitionsForDate(coachCompetitions, group.id, date);
        for (const competition of comps) {
          list.push({ group, competition });
        }
      }
      byDate.set(date, list);
    }
    return byDate;
  }, [dates, groups, coachCompetitions]);

  if (groups.length === 0) {
    return (
      <section className="kh-card p-4">
        <EmptyHint>{t.coach.schedule.noGroupsSelected}</EmptyHint>
      </section>
    );
  }

  const getDayGroupEntries = (date: string) => weekEntriesByDate.get(date) ?? [];
  const getDayCompetitions = (date: string) => weekCompetitionsByDate.get(date) ?? [];

  const renderWeekBlock = (
    date: string,
    group: CoachGroup,
    session: CoachPlannedSession,
    block: CoachPlannedBlock,
    athleteId?: string,
    athleteName?: string,
  ) => (
    <CoachBlockTile
      key={`${date}:${group.id}:${athleteId ?? 'group'}:${session.id}:${block.id}`}
      group={group}
      block={block}
      prepCatMap={prepCatMap}
      code={code}
      lang={lang}
      activeNow={isBlockActiveNow(block, date, effectiveNow, effectiveToday)}
      athleteBadge={athleteName}
      compact
      onSelect={(subgroupId) =>
        onOpenBlockDetail({ date, group, session, block, subgroupId, athleteId, athleteName })
      }
    />
  );

  if (layoutMode === 'CARDS') {
    return (
      <div className="grid gap-2.5 md:grid-cols-2">
        {dates.map((date) => {
          const isToday = date === effectiveToday;
          const dayGroups = getDayGroupEntries(date);
          const dayCompetitions = getDayCompetitions(date);
          const isCompOnly = dayGroups.length === 0 && dayCompetitions.length > 0;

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
                  data-size={isToday ? 'xs' : undefined}
                  onClick={() => onSelectDay(date)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-left text-xs font-extrabold capitalize',
                    isToday ? 'kh-tile' : 'bg-inset text-ink hover:bg-hover',
                  )}
                >
                  <span data-tone-ink={isToday || undefined}>{formatDay(date, lang, 'long')}</span>
                </button>
                {!isCompOnly && (
                  <button
                    type="button"
                    onClick={() => onAddBlock(date, singleGroupId)}
                    className="kh-mini-btn pressable !size-7 flex-none"
                    aria-label={t.coach.schedule.addSlot}
                    title={t.coach.schedule.addSlot}
                  >
                    <Plus size={14} />
                  </button>
                )}
              </div>

              {dayCompetitions.length > 0 && (
                <div className="space-y-1.5">
                  {dayCompetitions.map(({ group, competition }) => (
                    <CoachScheduleCompetitionTile
                      key={competition.id}
                      competition={competition}
                      groupName={groups.length > 1 ? group.name : undefined}
                      compact
                      onSelect={() => onOpenCompetition?.(competition)}
                    />
                  ))}
                </div>
              )}

              {dayGroups.length === 0 ? (
                !isCompOnly && <EmptyHint variant="inset">{t.coach.schedule.noSessionsForDay}</EmptyHint>
              ) : (
                <div className="space-y-2">
                  {dayGroups.map(({ group, sessions }) => (
                    <div key={group.id} className="space-y-1.5">
                      <div className="truncate px-1 text-[11px] font-extrabold text-muted">{group.name}</div>
                      <SubgroupHeaderStrip subgroups={group.subgroups} useShort compact />
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {sessions.flatMap(({ session, blocks, athleteId, athleteName }) =>
                          blocks.map((block) => renderWeekBlock(date, group, session, block, athleteId, athleteName)),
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
    <div className="kh-card overflow-auto max-h-[75dvh] px-3 pb-3 pt-0">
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
                data-size={isToday ? 'xs' : undefined}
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
            const dayCompetitions = getDayCompetitions(date);
            const isCompOnly = dayGroups.length === 0 && dayCompetitions.length > 0;

            return (
              <div key={date} className="flex flex-col space-y-2 rounded-xl bg-inset p-1.5">
                {dayCompetitions.length > 0 && (
                  <div className="space-y-1">
                    {dayCompetitions.map(({ group, competition }) => (
                      <CoachScheduleCompetitionTile
                        key={competition.id}
                        competition={competition}
                        groupName={groups.length > 1 ? group.name : undefined}
                        compact
                        onSelect={() => onOpenCompetition?.(competition)}
                      />
                    ))}
                  </div>
                )}

                {dayGroups.map(({ group, sessions }) => (
                  <div key={group.id} className="space-y-1">
                    <div className="truncate px-1 text-[11px] font-extrabold text-muted">{group.name}</div>
                    <SubgroupHeaderStrip subgroups={group.subgroups} useShort compact />
                    {sessions.flatMap(({ session, blocks, athleteId, athleteName }) =>
                      blocks.map((block) => renderWeekBlock(date, group, session, block, athleteId, athleteName)),
                    )}
                  </div>
                ))}

                {!isCompOnly && (
                  <button
                    type="button"
                    onClick={() => onAddBlock(date, singleGroupId)}
                    className="kh-btn pressable mt-auto w-full !min-h-7 !text-[11px]"
                  >
                    <Plus size={12} /> {t.common.add}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
