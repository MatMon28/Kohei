import { GripVertical, Pencil } from 'lucide-react';
import type {
  Apparatus,
  CoachGroup,
  CoachPlace,
  CoachPlannedBlock,
  CoachPlannedSession,
  PrepCategory,
} from '../../types';
import { prepCategoryName } from '../../data/prepCategories';
import { cn } from '../../utils/cn';
import { getBlockSubgroupLanes, isBlockActiveNow } from '../../utils/coachSchedule';
import { formatMinutes } from '../../utils/dates';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { PrepIcon } from '../common/PrepIcon';

export interface LiveRotationEntry {
  group: CoachGroup;
  session: CoachPlannedSession;
  currentBlock?: CoachPlannedBlock;
  nextBlock?: CoachPlannedBlock;
}

export interface BlockDetailTarget {
  groupId: string;
  sessionId: string;
  blockId: string;
  subgroupId?: string;
}

export function blockActivityLabel(
  block: CoachPlannedBlock,
  code: (ap: Apparatus) => string,
  prepById: Map<string, { nameEn: string; nameIt?: string }>,
  lang: 'en' | 'it',
): string {
  if (!block.splitBySubgroup) {
    if (block.kind === 'APPARATUS') return code(block.activity as Apparatus);
    const cat = prepById.get(block.activity);
    return cat ? prepCategoryName(cat as Parameters<typeof prepCategoryName>[0], lang) : block.title || block.activity;
  }
  return Object.entries(block.bySubgroup ?? {})
    .map(([, sub]) => {
      if (sub.kind === 'APPARATUS') return code(sub.activity as Apparatus);
      const cat = prepById.get(sub.activity);
      return cat ? prepCategoryName(cat as Parameters<typeof prepCategoryName>[0], lang) : sub.title || sub.activity;
    })
    .join(' / ');
}

function resolveBlockActivity(
  kind: 'APPARATUS' | 'PREP',
  activity: string,
  title: string | undefined,
  prepById: Map<string, PrepCategory>,
  code: (ap: Apparatus) => string,
  lang: 'en' | 'it',
  fallbackTone = 'COND',
) {
  if (kind === 'APPARATUS') {
    return {
      tone: activity,
      label: code(activity as Apparatus),
      cat: undefined,
    };
  }
  const cat = prepById.get(activity);
  return {
    tone: cat?.tone ?? fallbackTone,
    label: cat ? prepCategoryName(cat, lang) : title || activity,
    cat,
  };
}

export function CoachLiveRotationsSection({
  liveRotations,
  liveLabel,
  placeMap,
  prepCatMap,
  code,
  lang,
  onSelectDetail,
}: {
  liveRotations: LiveRotationEntry[];
  liveLabel: string;
  placeMap: Map<string, CoachPlace>;
  prepCatMap: Map<string, PrepCategory>;
  code: (ap: Apparatus) => string;
  lang: 'en' | 'it';
  onSelectDetail: (target: BlockDetailTarget) => void;
}) {
  if (liveRotations.length === 0) return null;

  return (
    <section data-tone="OK" className="kh-card space-y-2 p-3.5" aria-label={liveLabel}>
      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.06em] text-ok-accent">
        <span className="size-2 rounded-full bg-ok-accent" aria-hidden="true" />
        <span>{liveLabel}</span>
      </div>
      <div className="space-y-2">
        {liveRotations.map(({ group, session, currentBlock, nextBlock }) => {
          const place = (currentBlock?.placeId ?? session.placeId)
            ? placeMap.get(currentBlock?.placeId ?? session.placeId ?? '')
            : undefined;
          const currentLanes = currentBlock?.splitBySubgroup ? getBlockSubgroupLanes(currentBlock, group) : [];
          const nextLanes = nextBlock?.splitBySubgroup ? getBlockSubgroupLanes(nextBlock, group) : [];
          return (
            <div key={session.id} className="kh-inner space-y-2 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-ink">{group.name}</span>
                {place && <span className="kh-tag" data-tone={place.tone ?? 'NEUTRAL'}>{place.name}</span>}
              </div>
              {currentBlock ? (
                !currentBlock.splitBySubgroup || currentLanes.length === 0 ? (() => {
                  const { tone, label, cat } = resolveBlockActivity(
                    currentBlock.kind,
                    currentBlock.activity,
                    currentBlock.title,
                    prepCatMap,
                    code,
                    lang,
                    group.tone,
                  );
                  const timeRange = `${currentBlock.startTime}–${currentBlock.endTime}`;
                  return (
                    <button
                      type="button"
                      data-tone={tone}
                      aria-label={`${label} ${timeRange}`}
                      onClick={() => onSelectDetail({ groupId: group.id, sessionId: session.id, blockId: currentBlock.id })}
                      className="kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-8 pt-5 pb-2.5 text-center kh-schedule-block-now"
                    >
                      <span className="kh-tag absolute left-1.5 top-1.5 !px-1.5 !py-0 text-[10px]" data-tone="OK">
                        NOW
                      </span>
                      <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                        {formatMinutes(currentBlock.minutes)}
                      </span>
                      <span className="flex flex-none items-center justify-center" data-tone-ink>
                        {currentBlock.kind === 'APPARATUS' ? (
                          <ApparatusIcon apparatus={currentBlock.activity as Apparatus} size={22} />
                        ) : (
                          <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={22} />
                        )}
                      </span>
                      <span className="text-xs font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                        {timeRange}
                      </span>
                    </button>
                  );
                })() : (
                  <div className="space-y-1">
                    {group.subgroups.length > 0 && (
                      <div
                        className="grid gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${currentLanes.length}, minmax(0, 1fr))` }}
                      >
                        {currentLanes.map((lane) => (
                          <div
                            key={lane.id}
                            className="rounded-md bg-inset px-1.5 py-0.5 text-center text-[10px] font-extrabold text-muted"
                          >
                            {lane.short}
                          </div>
                        ))}
                      </div>
                    )}
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: `repeat(${currentLanes.length}, minmax(0, 1fr))` }}
                    >
                      {currentLanes.map((lane, idx) => {
                        const sub = lane.detail;
                        const timeRange = `${currentBlock.startTime}–${currentBlock.endTime}`;
                        if (!sub) {
                          return (
                            <button
                              key={lane.id}
                              type="button"
                              data-tone="NEUTRAL"
                              aria-label={`${lane.label} ${timeRange}`}
                              onClick={() => onSelectDetail({ groupId: group.id, sessionId: session.id, blockId: currentBlock.id, subgroupId: lane.id })}
                              className="kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-1.5 pt-5 pb-2 text-center kh-schedule-block-now"
                            >
                              {idx === 0 && (
                                <span className="kh-tag absolute left-1.5 top-1.5 !px-1.5 !py-0 text-[10px]" data-tone="OK">
                                  NOW
                                </span>
                              )}
                              <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-75" data-tone-ink>
                                {formatMinutes(currentBlock.minutes)}
                              </span>
                              <span className="text-xs font-extrabold opacity-60" data-tone-ink>—</span>
                              <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-80" data-tone-ink>
                                {timeRange}
                              </span>
                            </button>
                          );
                        }
                        const { tone, label, cat } = resolveBlockActivity(
                          sub.kind,
                          sub.activity,
                          sub.title,
                          prepCatMap,
                          code,
                          lang,
                          group.tone,
                        );
                        return (
                          <button
                            key={lane.id}
                            type="button"
                            data-tone={tone}
                            aria-label={`${lane.label} ${label} ${timeRange}`}
                            onClick={() => onSelectDetail({ groupId: group.id, sessionId: session.id, blockId: currentBlock.id, subgroupId: lane.id })}
                            className="kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-1.5 pt-5 pb-2 text-center kh-schedule-block-now"
                          >
                            {idx === 0 && (
                              <span className="kh-tag absolute left-1.5 top-1.5 !px-1.5 !py-0 text-[10px]" data-tone="OK">
                                NOW
                              </span>
                            )}
                            <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                              {formatMinutes(currentBlock.minutes)}
                            </span>
                            <span className="flex flex-none items-center justify-center" data-tone-ink>
                              {sub.kind === 'APPARATUS' ? (
                                <ApparatusIcon apparatus={sub.activity as Apparatus} size={22} />
                              ) : (
                                <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={22} />
                              )}
                            </span>
                            <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                              {timeRange}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : (
                <div className="text-xs font-semibold text-muted tabular-nums">
                  {session.startTime}–{session.endTime}
                </div>
              )}
              {nextBlock && (
                !nextBlock.splitBySubgroup || nextLanes.length === 0 ? (() => {
                  const { tone, label, cat } = resolveBlockActivity(
                    nextBlock.kind,
                    nextBlock.activity,
                    nextBlock.title,
                    prepCatMap,
                    code,
                    lang,
                    group.tone,
                  );
                  const timeRange = `${nextBlock.startTime}–${nextBlock.endTime}`;
                  return (
                    <button
                      type="button"
                      data-tone={tone}
                      aria-label={`NEXT ${label} ${timeRange}`}
                      onClick={() => onSelectDetail({ groupId: group.id, sessionId: session.id, blockId: nextBlock.id })}
                      className="kh-tile pressable relative flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left"
                    >
                      <div className="flex min-w-0 items-center gap-1.5" data-tone-ink>
                        <span className="kh-tag flex-none !px-1.5 !py-0 text-[10px]" data-tone="NEUTRAL">
                          NEXT
                        </span>
                        <span className="flex flex-none items-center justify-center">
                          {nextBlock.kind === 'APPARATUS' ? (
                            <ApparatusIcon apparatus={nextBlock.activity as Apparatus} size={16} />
                          ) : (
                            <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={16} />
                          )}
                        </span>
                        <span className="flex-none text-xs font-extrabold tabular-nums opacity-85">
                          {timeRange}
                        </span>
                        <span className="truncate text-xs font-extrabold">{label}</span>
                      </div>
                      <span className="flex-none text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                        {formatMinutes(nextBlock.minutes)}
                      </span>
                    </button>
                  );
                })() : (
                  <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${nextLanes.length}, minmax(0, 1fr))` }}
                  >
                    {nextLanes.map((lane, idx) => {
                      const sub = lane.detail;
                      const timeRange = `${nextBlock.startTime}–${nextBlock.endTime}`;
                      if (!sub) {
                        return (
                          <button
                            key={lane.id}
                            type="button"
                            data-tone="NEUTRAL"
                            aria-label={`NEXT ${lane.label} ${timeRange}`}
                            onClick={() => onSelectDetail({ groupId: group.id, sessionId: session.id, blockId: nextBlock.id, subgroupId: lane.id })}
                            className="kh-tile pressable flex w-full items-center justify-between gap-1 px-2 py-1.5 text-left"
                          >
                            <span className="flex min-w-0 items-center gap-1 text-[11px] font-extrabold opacity-75" data-tone-ink>
                              {idx === 0 && (
                                <span className="kh-tag flex-none !px-1 !py-0 text-[9px]" data-tone="NEUTRAL">
                                  NEXT
                                </span>
                              )}
                              <span>—</span>
                              <span className="tabular-nums">{timeRange}</span>
                            </span>
                            <span className="flex-none text-[10px] font-extrabold tabular-nums opacity-75" data-tone-ink>
                              {formatMinutes(nextBlock.minutes)}
                            </span>
                          </button>
                        );
                      }
                      const { tone, label, cat } = resolveBlockActivity(
                        sub.kind,
                        sub.activity,
                        sub.title,
                        prepCatMap,
                        code,
                        lang,
                        group.tone,
                      );
                      return (
                        <button
                          key={lane.id}
                          type="button"
                          data-tone={tone}
                          aria-label={`NEXT ${lane.label} ${label} ${timeRange}`}
                          onClick={() => onSelectDetail({ groupId: group.id, sessionId: session.id, blockId: nextBlock.id, subgroupId: lane.id })}
                          className="kh-tile pressable flex w-full items-center justify-between gap-1 px-2 py-1.5 text-left"
                        >
                          <span className="flex min-w-0 items-center gap-1" data-tone-ink>
                            {idx === 0 && (
                              <span className="kh-tag flex-none !px-1 !py-0 text-[9px]" data-tone="NEUTRAL">
                                NEXT
                              </span>
                            )}
                            <span className="flex flex-none items-center justify-center">
                              {sub.kind === 'APPARATUS' ? (
                                <ApparatusIcon apparatus={sub.activity as Apparatus} size={15} />
                              ) : (
                                <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={15} />
                              )}
                            </span>
                            <span className="truncate text-[10px] font-extrabold tabular-nums opacity-85">
                              {timeRange}
                            </span>
                          </span>
                          <span className="flex-none text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                            {formatMinutes(nextBlock.minutes)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function TrainingSessionBlocksList({
  blocks,
  group,
  selectedDate,
  nowMinutes,
  today,
  prepCatMap,
  placeMap,
  code,
  lang,
  dragLabel,
  editLabel,
  onOpenDetail,
  onEdit,
  onReorder,
}: {
  blocks: CoachPlannedBlock[];
  group: CoachGroup;
  selectedDate: string;
  nowMinutes: number;
  today: string;
  prepCatMap: Map<string, PrepCategory>;
  placeMap: Map<string, CoachPlace>;
  code: (ap: Apparatus) => string;
  lang: 'en' | 'it';
  dragLabel: string;
  editLabel: string;
  onOpenDetail: (blockId: string, subgroupId?: string) => void;
  onEdit: (blockId: string) => void;
  onReorder: (from: number, to: number) => void;
}) {
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(blocks.length, onReorder);

  return (
    <div className="space-y-2">
      {group.subgroups.length > 0 && (
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${group.subgroups.length}, minmax(0, 1fr))` }}
        >
          {group.subgroups.map((sg) => (
            <div
              key={sg.id}
              className="rounded-lg bg-inset px-2 py-0.5 text-center text-[11px] font-extrabold text-muted"
            >
              {sg.name}
            </div>
          ))}
        </div>
      )}
      <div className="space-y-1.5">
        {blocks.map((block, index) => {
          const dragging = dragIndex === index;
          const activeNow = isBlockActiveNow(block, selectedDate, nowMinutes, today);
          const lanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : [];
          const timeRange = `${block.startTime}–${block.endTime}`;
          const place = block.placeId ? placeMap.get(block.placeId) : undefined;

          if (!block.splitBySubgroup || lanes.length === 0) {
            const { tone, label, cat } = resolveBlockActivity(
              block.kind,
              block.activity,
              block.title,
              prepCatMap,
              code,
              lang,
              group.tone,
            );
            return (
              <div
                key={block.id}
                ref={registerRow(index)}
                {...getRowDragProps(index)}
                className={cn(
                  'relative transition-shadow',
                  dragging && 'shadow-lg ring-2 ring-tone-border rounded-2xl',
                )}
              >
                {blocks.length > 1 && (
                  <button
                    type="button"
                    data-tone={tone}
                    className="kh-tile-btn pressable absolute left-1.5 top-1.5 z-10 !size-6 opacity-75 hover:opacity-100 cursor-grab active:cursor-grabbing"
                    aria-label={dragLabel}
                    title={dragLabel}
                    onClick={(e) => e.stopPropagation()}
                    {...getHandleProps(index)}
                  >
                    <GripVertical size={13} />
                  </button>
                )}
                <button
                  type="button"
                  data-tone={tone}
                  aria-label={`${label} ${timeRange}`}
                  onClick={() => onOpenDetail(block.id)}
                  className={cn(
                    'kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-8 py-2.5 text-center',
                    activeNow && 'kh-schedule-block-now',
                  )}
                >
                  <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                    {formatMinutes(block.minutes)}
                  </span>
                  <span className="flex flex-none items-center justify-center" data-tone-ink>
                    {block.kind === 'APPARATUS' ? (
                      <ApparatusIcon apparatus={block.activity as Apparatus} size={24} />
                    ) : (
                      <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={24} />
                    )}
                  </span>
                  <span className="text-xs font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                    {timeRange}
                  </span>
                  {place && (
                    <span className="kh-tag mt-0.5 !px-1.5 !py-0 text-[10px]" data-tone={place.tone ?? 'NEUTRAL'}>
                      {place.name}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  data-tone={tone}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(block.id);
                  }}
                  className="kh-tile-btn pressable absolute bottom-1.5 right-1.5 z-10 !size-6"
                  aria-label={editLabel}
                  title={editLabel}
                >
                  <Pencil size={13} />
                </button>
              </div>
            );
          }

          const firstTone = lanes[0]?.detail
            ? resolveBlockActivity(
                lanes[0].detail.kind,
                lanes[0].detail.activity,
                lanes[0].detail.title,
                prepCatMap,
                code,
                lang,
                group.tone,
              ).tone
            : 'NEUTRAL';
          const lastDetail = lanes[lanes.length - 1]?.detail;
          const lastTone = lastDetail
            ? resolveBlockActivity(
                lastDetail.kind,
                lastDetail.activity,
                lastDetail.title,
                prepCatMap,
                code,
                lang,
                group.tone,
              ).tone
            : 'NEUTRAL';

          return (
            <div
              key={block.id}
              ref={registerRow(index)}
              {...getRowDragProps(index)}
              className={cn(
                'relative grid gap-1.5 transition-shadow',
                dragging && 'shadow-lg ring-2 ring-tone-border rounded-2xl',
              )}
              style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` }}
            >
              {blocks.length > 1 && (
                <button
                  type="button"
                  data-tone={firstTone}
                  className="kh-tile-btn pressable absolute left-1.5 top-1.5 z-10 !size-6 opacity-75 hover:opacity-100 cursor-grab active:cursor-grabbing"
                  aria-label={dragLabel}
                  title={dragLabel}
                  onClick={(e) => e.stopPropagation()}
                  {...getHandleProps(index)}
                >
                  <GripVertical size={13} />
                </button>
              )}
              {lanes.map((lane) => {
                const sub = lane.detail;
                if (!sub) {
                  return (
                    <button
                      key={lane.id}
                      type="button"
                      data-tone="NEUTRAL"
                      aria-label={`${lane.label} ${timeRange}`}
                      onClick={() => onOpenDetail(block.id, lane.id)}
                      className={cn(
                        'kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-2 pt-5 pb-2.5 text-center',
                        activeNow && 'kh-schedule-block-now',
                      )}
                    >
                      <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-75" data-tone-ink>
                        {formatMinutes(block.minutes)}
                      </span>
                      {group.subgroups.length === 0 && (
                        <span className="text-[10px] font-extrabold uppercase opacity-75" data-tone-ink>
                          {lane.short}
                        </span>
                      )}
                      <span className="text-xs font-extrabold opacity-60" data-tone-ink>—</span>
                      <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-80" data-tone-ink>
                        {timeRange}
                      </span>
                    </button>
                  );
                }

                const { tone, label, cat } = resolveBlockActivity(
                  sub.kind,
                  sub.activity,
                  sub.title,
                  prepCatMap,
                  code,
                  lang,
                  group.tone,
                );
                return (
                  <button
                    key={lane.id}
                    type="button"
                    data-tone={tone}
                    aria-label={`${lane.label} ${label} ${timeRange}`}
                    onClick={() => onOpenDetail(block.id, lane.id)}
                    className={cn(
                      'kh-tile pressable relative flex min-h-[68px] w-full flex-col items-center justify-center gap-1 px-2 pt-5 pb-2.5 text-center',
                      activeNow && 'kh-schedule-block-now',
                    )}
                  >
                    <span className="absolute right-2 top-1.5 text-[10px] font-extrabold tabular-nums opacity-80" data-tone-ink>
                      {formatMinutes(block.minutes)}
                    </span>
                    {group.subgroups.length === 0 && (
                      <span className="text-[10px] font-extrabold uppercase opacity-80" data-tone-ink>
                        {lane.short}
                      </span>
                    )}
                    <span className="flex flex-none items-center justify-center" data-tone-ink>
                      {sub.kind === 'APPARATUS' ? (
                        <ApparatusIcon apparatus={sub.activity as Apparatus} size={22} />
                      ) : (
                        <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={22} />
                      )}
                    </span>
                    <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                      {timeRange}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                data-tone={lastTone}
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(block.id);
                }}
                className="kh-tile-btn pressable absolute bottom-1.5 right-1.5 z-10 !size-6"
                aria-label={editLabel}
                title={editLabel}
              >
                <Pencil size={13} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
