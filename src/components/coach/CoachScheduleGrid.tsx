import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPlannedBlock, CoachPlannedSession } from '../../types';
import { cn } from '../../utils/cn';
import { formatTimeMinutes, getBlockSubgroupLanes, groupsShareTimeDivisions, parseTimeMinutes } from '../../utils/coachSchedule';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { EmptyHint } from '../common/Tile';

export interface ScheduleGroupEntry {
  group: CoachGroup;
  sessions: CoachPlannedSession[];
}

export function CoachScheduleGrid({
  entries,
  date,
  placeFilterId,
}: {
  entries: ScheduleGroupEntry[];
  date: string;
  placeFilterId?: string;
}) {
  const { state, openModal, code, lang, t } = useApp();

  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const personMap = useMemo(() => new Map(state.coachPeople.map((p) => [p.id, p])), [state.coachPeople]);
  const placeMap = useMemo(() => new Map(state.coachPlaces.map((p) => [p.id, p])), [state.coachPlaces]);

  const filteredEntries = useMemo(
    () =>
      entries
        .map((e) => ({
          group: e.group,
          sessions: e.sessions
            .filter((s) => !s.isRest)
            .map((s) => ({
              ...s,
              blocks: placeFilterId
                ? s.blocks.filter((b) => (b.placeId ?? s.placeId ?? e.group.defaultPlaceId) === placeFilterId)
                : s.blocks,
            })),
        }))
        .filter((e) => e.sessions.length > 0),
    [entries, placeFilterId],
  );

  const aligned = useMemo(
    () => filteredEntries.length <= 1 || groupsShareTimeDivisions(filteredEntries),
    [filteredEntries],
  );

  const renderBlockCard = (
    group: CoachGroup,
    session: CoachPlannedSession,
    block: CoachPlannedBlock,
    compact = false,
  ) => {
    const place = (block.placeId ?? session.placeId) ? placeMap.get(block.placeId ?? session.placeId ?? '') : undefined;
    const onEdit = () =>
      openModal({
        type: 'coachBlock',
        groupId: group.id,
        date,
        sessionId: session.id,
        blockId: block.id,
      });

    const lanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : [];
    if (!block.splitBySubgroup || lanes.length === 0) {
      const tone = block.kind === 'APPARATUS' ? block.activity : (prepCatMap.get(block.activity)?.tone ?? 'COND');
      const actName =
        block.kind === 'APPARATUS'
          ? code(block.activity as Apparatus)
          : prepCatMap.get(block.activity)
            ? prepCategoryName(prepCatMap.get(block.activity)!, lang)
            : block.title || block.activity;
      const coach = block.coachIdOverride ? personMap.get(block.coachIdOverride) : undefined;

      return (
        <button
          key={block.id}
          type="button"
          data-tone={tone}
          onClick={onEdit}
          className={cn(
            'kh-tile pressable flex w-full flex-col justify-between gap-1 text-left transition-transform',
            compact ? 'h-full p-2' : 'p-2.5',
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5 font-extrabold text-sm" data-tone-ink>
              {block.kind === 'APPARATUS' && <ApparatusIcon apparatus={block.activity as Apparatus} size={15} />}
              <span className="truncate">{actName}</span>
            </span>
            <span className="text-[11px] font-extrabold tabular-nums opacity-75" data-tone-ink>
              {block.startTime}–{block.endTime}
            </span>
          </div>
          {(block.notes || coach || place) && (
            <div className="flex flex-wrap items-center gap-1 text-[11px] font-semibold opacity-75" data-tone-ink>
              {block.notes && <span className="truncate">{block.notes}</span>}
              {coach && <span className="kh-tag" data-tone={coach.tone}>{coach.initials}</span>}
              {place && <span className="kh-tag" data-tone={place.tone ?? 'NEUTRAL'}>{place.name}</span>}
            </div>
          )}
        </button>
      );
    }

    // Split by subgroup / parallel lanes: strictly side-by-side under parent group
    return (
      <div
        key={block.id}
        className={cn('grid gap-1.5', compact && 'h-full')}
        style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` }}
      >
        {lanes.map((lane) => {
          const sub = lane.detail;
          const tone = sub
            ? sub.kind === 'APPARATUS'
              ? sub.activity
              : (prepCatMap.get(sub.activity)?.tone ?? 'COND')
            : 'NEUTRAL';
          const actName = sub
            ? sub.kind === 'APPARATUS'
              ? code(sub.activity as Apparatus)
              : prepCatMap.get(sub.activity)
                ? prepCategoryName(prepCatMap.get(sub.activity)!, lang)
                : sub.title || sub.activity
            : '—';
          const coachId = sub?.coachIdOverride ?? block.coachIdOverride ?? lane.defaultCoachId;
          const coach = coachId ? personMap.get(coachId) : undefined;
          return (
            <button
              key={lane.id}
              type="button"
              data-tone={tone}
              onClick={onEdit}
              className="kh-tile pressable flex h-full flex-col justify-between gap-1 p-2 text-left"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="kh-tag !px-1.5 !py-0 text-[10px]" data-tone={group.tone}>{lane.short}</span>
                <span className="text-[10px] font-bold tabular-nums opacity-75" data-tone-ink>{block.startTime}</span>
              </div>
              <div className="flex items-center gap-1 text-xs font-extrabold" data-tone-ink>
                {sub?.kind === 'APPARATUS' && <ApparatusIcon apparatus={sub.activity as Apparatus} size={13} />}
                <span className="truncate">{actName}</span>
              </div>
              {(sub?.notes || coach) && (
                <div className="flex flex-wrap items-center gap-1 text-[10px] font-semibold opacity-75" data-tone-ink>
                  {sub?.notes && <span className="truncate">{sub.notes}</span>}
                  {coach && <span className="kh-tag !px-1 !py-0 text-[9px]" data-tone={coach.tone}>{coach.initials}</span>}
                </div>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  if (filteredEntries.length === 0) {
    return (
      <section className="kh-card p-4">
        <EmptyHint>{t.coach.schedule.noSessionsForDay}</EmptyHint>
      </section>
    );
  }

  // Aligned Matrix (single group fills 100% width, or multiple groups sharing identical time divisions)
  if (aligned) {
    return (
      <div className={cn('grid gap-3', filteredEntries.length > 1 && 'md:grid-cols-2 lg:grid-cols-3')}>
        {filteredEntries.map(({ group, sessions }) => (
          <section key={group.id} data-tone={group.tone} className="kh-card space-y-2.5 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-ink">{group.name}</div>
                {group.subgroups.length > 0 && (
                  <div className="mt-1 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${group.subgroups.length}, minmax(0, 1fr))` }}>
                    {group.subgroups.map((sg) => (
                      <div key={sg.id} className="rounded-lg bg-inset px-2 py-0.5 text-center text-[11px] font-extrabold text-muted">
                        {sg.name}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="kh-mini-btn pressable !size-8 flex-none"
                aria-label={t.coach.schedule.addSlot}
                onClick={() => openModal({ type: 'coachBlock', groupId: group.id, date })}
              >
                <Plus size={16} />
              </button>
            </div>

            <div className="space-y-2">
              {sessions.map((session) =>
                session.blocks.length > 0 ? (
                  <div key={session.id} className="space-y-1.5">
                    {session.blocks.map((block) => renderBlockCard(group, session, block))}
                  </div>
                ) : (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => openModal({ type: 'coachBlock', groupId: group.id, date, sessionId: session.id })}
                    className="kh-inner pressable flex w-full items-center justify-center gap-1.5 py-4 text-xs font-extrabold text-muted"
                  >
                    <Plus size={14} /> {t.coach.schedule.addSlot} ({session.startTime}–{session.endTime})
                  </button>
                ),
              )}
            </div>
          </section>
        ))}
      </div>
    );
  }

  // Proportional Time-Axis Grid (multiple groups with different start/end times or divisions)
  let minMin = 24 * 60;
  let maxMin = 0;
  for (const { sessions } of filteredEntries) {
    for (const s of sessions) {
      minMin = Math.min(minMin, parseTimeMinutes(s.startTime));
      maxMin = Math.max(maxMin, parseTimeMinutes(s.endTime));
      for (const b of s.blocks) {
        minMin = Math.min(minMin, parseTimeMinutes(b.startTime));
        maxMin = Math.max(maxMin, parseTimeMinutes(b.endTime));
      }
    }
  }
  minMin = Math.floor(minMin / 30) * 30;
  maxMin = Math.max(minMin + 60, Math.ceil(maxMin / 30) * 30);
  const pxPerMin = 1.9;
  const totalHeight = (maxMin - minMin) * pxPerMin;

  const ticks: number[] = [];
  for (let m = minMin; m <= maxMin; m += 30) ticks.push(m);

  return (
    <div className="kh-card overflow-x-auto p-3" data-no-swipe>
      <div className="min-w-[600px]">
        {/* Group Header Row */}
        <div
          className="grid gap-2 pb-2 border-b border-line"
          style={{ gridTemplateColumns: `3.25rem repeat(${filteredEntries.length}, minmax(10rem, 1fr))` }}
        >
          <div className="text-[11px] font-extrabold uppercase text-muted self-end">{t.coach.schedule.timeCol}</div>
          {filteredEntries.map(({ group }) => (
            <div key={group.id} className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-extrabold text-ink">{group.name}</span>
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-7"
                  aria-label={t.coach.schedule.addSlot}
                  onClick={() => openModal({ type: 'coachBlock', groupId: group.id, date })}
                >
                  <Plus size={14} />
                </button>
              </div>
              {group.subgroups.length > 0 && (
                <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${group.subgroups.length}, minmax(0, 1fr))` }}>
                  {group.subgroups.map((sg) => (
                    <div key={sg.id} className="rounded-md bg-inset px-1.5 py-0.5 text-center text-[10px] font-extrabold text-muted">
                      {sg.short}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Proportional Time Grid */}
        <div
          className="relative grid gap-2 mt-2"
          style={{
            height: `${totalHeight}px`,
            gridTemplateColumns: `3.25rem repeat(${filteredEntries.length}, minmax(10rem, 1fr))`,
          }}
        >
          {/* Time Ruler */}
          <div className="relative h-full">
            {ticks.map((m) => (
              <div
                key={m}
                className="absolute left-0 right-0 -translate-y-1/2 text-[10px] font-bold tabular-nums text-muted"
                style={{ top: `${(m - minMin) * pxPerMin}px` }}
              >
                {formatTimeMinutes(m)}
              </div>
            ))}
          </div>

          {/* Group Columns */}
          {filteredEntries.map(({ group, sessions }) => (
            <div key={group.id} className="relative h-full rounded-xl bg-inset/50">
              {ticks.map((m) => (
                <div
                  key={m}
                  className="pointer-events-none absolute left-0 right-0 border-t border-line/50"
                  style={{ top: `${(m - minMin) * pxPerMin}px` }}
                />
              ))}
              {sessions.map((session) =>
                session.blocks.map((block) => {
                  const top = (parseTimeMinutes(block.startTime) - minMin) * pxPerMin;
                  const height = Math.max(36, (parseTimeMinutes(block.endTime) - parseTimeMinutes(block.startTime)) * pxPerMin - 3);
                  return (
                    <div
                      key={block.id}
                      className="absolute left-1 right-1"
                      style={{ top: `${top}px`, height: `${height}px` }}
                    >
                      {renderBlockCard(group, session, block, true)}
                    </div>
                  );
                }),
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
