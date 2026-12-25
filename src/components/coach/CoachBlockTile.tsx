import type { HTMLAttributes, ReactElement, ReactNode } from 'react';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPlannedBlock, Language, PrepCategory } from '../../types';
import { cn } from '../../utils/cn';
import { getBlockSubgroupLanes } from '../../utils/coachSchedule';
import { formatMinutes } from '../../utils/dates';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { PrepIcon } from '../common/PrepIcon';

export interface ResolvedCoachActivity {
  tone: string;
  label: string;
  cat?: PrepCategory;
}

export function resolveCoachActivity(
  kind: 'APPARATUS' | 'PREP',
  activity: string,
  title: string | undefined,
  prepCatMap: Map<string, PrepCategory>,
  code: (ap: Apparatus) => string,
  lang: Language,
  fallbackTone = 'COND',
): ResolvedCoachActivity {
  if (kind === 'APPARATUS') {
    return {
      tone: activity,
      label: code(activity as Apparatus),
      cat: undefined,
    };
  }
  const cat = prepCatMap.get(activity);
  return {
    tone: cat?.tone ?? fallbackTone,
    label: cat ? prepCategoryName(cat, lang) : title || activity,
    cat,
  };
}

export function SubgroupHeaderStrip({
  subgroups,
  useShort = false,
  compact = false,
}: {
  subgroups: ReadonlyArray<{ id: string; name: string; short: string }>;
  useShort?: boolean;
  compact?: boolean;
}): ReactElement | null {
  if (subgroups.length === 0) return null;

  return (
    <div
      className={cn('grid', compact ? 'gap-1' : 'gap-1.5')}
      style={{ gridTemplateColumns: `repeat(${subgroups.length}, minmax(0, 1fr))` }}
    >
      {subgroups.map((sg) => (
        <div
          key={sg.id}
          className={cn(
            'bg-inset text-center font-extrabold text-muted',
            compact ? 'rounded-md px-1 py-0.5 text-[10px]' : 'rounded-lg px-2 py-0.5 text-[11px]',
          )}
        >
          {useShort ? sg.short : sg.name}
        </div>
      ))}
    </div>
  );
}

export interface CoachBlockTileProps {
  group: CoachGroup;
  block: CoachPlannedBlock;
  prepCatMap: Map<string, PrepCategory>;
  code: (ap: Apparatus) => string;
  lang: Language;
  fallbackTone?: string;
  activeNow?: boolean;
  /** Timeline pixel height when placed inside the proportional timeline grid. */
  heightPx?: number;
  /** Compact density for Week view tiles. */
  compact?: boolean;
  /** Show top-left badge (e.g. NOW) on the tile or first split lane. */
  leadingBadge?: { label: string; tone: string };
  /** Show subgroup short code inside split lanes when group has no permanent subgroups. */
  showAdHocLaneLabel?: boolean;
  /** Optional place badge displayed below time range on non-split blocks. */
  placeBadge?: { name: string; tone?: string };
  /** Optional individual gymnast name badge displayed on Schedule tiles for athlete overrides. */
  athleteBadge?: string;
  /** Optional drag handle rendered at top-left (receives the tile/first-lane tone). */
  renderDragHandle?: (tone: string) => ReactNode;
  /** Optional edit button rendered at bottom-right (receives the tile/last-lane tone). */
  renderTrailingAction?: (tone: string) => ReactNode;
  wrapperRef?: (el: HTMLDivElement | null) => void;
  wrapperProps?: HTMLAttributes<HTMLDivElement>;
  wrapperClassName?: string;
  onSelect: (subgroupId?: string) => void;
}

export function CoachBlockTile({
  group,
  block,
  prepCatMap,
  code,
  lang,
  fallbackTone,
  activeNow = false,
  heightPx,
  compact = false,
  leadingBadge,
  showAdHocLaneLabel = false,
  placeBadge,
  athleteBadge,
  renderDragHandle,
  renderTrailingAction,
  wrapperRef,
  wrapperProps,
  wrapperClassName,
  onSelect,
}: CoachBlockTileProps): ReactElement {
  const isTimeline = heightPx !== undefined;
  const isShort = isTimeline && (heightPx < 54 || block.minutes <= 25);
  const lanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : [];
  const timeRange = `${block.startTime}–${block.endTime}`;
  const isSplit = block.splitBySubgroup && lanes.length > 0;
  const tileSize = isShort || compact ? 'xs' : 'sm';
  const resolvedFallback = fallbackTone ?? group.tone;

  const minHeightClass = isTimeline
    ? 'h-full'
    : compact
      ? 'min-h-[58px]'
      : leadingBadge || placeBadge || athleteBadge || renderTrailingAction
        ? 'min-h-[68px]'
        : 'min-h-[64px]';

  if (!isSplit) {
    const { tone, label, cat } = resolveCoachActivity(
      block.kind,
      block.activity,
      block.title,
      prepCatMap,
      code,
      lang,
      resolvedFallback,
    );
    const iconSize = isShort ? 16 : isTimeline ? 22 : compact ? 18 : 24;

    return (
      <div
        ref={wrapperRef}
        {...wrapperProps}
        className={cn('relative', isTimeline && 'h-full', wrapperClassName)}
      >
        {renderDragHandle?.(tone)}
        <button
          type="button"
          data-tone={tone}
          data-size={tileSize}
          aria-label={athleteBadge ? `${athleteBadge} · ${label} ${timeRange}` : `${label} ${timeRange}`}
          onClick={() => onSelect()}
          className={cn(
            'kh-tile pressable relative flex w-full text-center transition-transform',
            minHeightClass,
            isShort
              ? 'flex-row items-center justify-center gap-1.5 px-6'
              : cn(
                  'flex-col items-center justify-center gap-1',
                  compact
                    ? 'px-2 py-2'
                    : leadingBadge
                      ? 'px-8 pt-5 pb-2.5'
                      : placeBadge || renderTrailingAction
                        ? 'px-8 py-2.5'
                        : 'px-2 py-2.5',
                ),
            activeNow && 'kh-schedule-block-now',
          )}
        >
          {leadingBadge && (
            <span className="kh-tag absolute left-2.5 top-2 !px-1.5 !py-0 text-[10px]" data-tone={leadingBadge.tone}>
              {leadingBadge.label}
            </span>
          )}
          <span
            className={cn(
              'pointer-events-none absolute text-[10px] font-extrabold tabular-nums leading-none opacity-80',
              compact || isShort ? 'right-2.5 top-1.5' : 'right-3 top-2',
            )}
            data-tone-ink
          >
            {formatMinutes(block.minutes)}
          </span>
          <span className="flex flex-none items-center justify-center" data-tone-ink>
            {block.kind === 'APPARATUS' ? (
              <ApparatusIcon apparatus={block.activity as Apparatus} size={iconSize} />
            ) : (
              <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={iconSize} />
            )}
          </span>
          <span
            className={cn(
              'font-extrabold tabular-nums leading-none opacity-85',
              isShort ? 'text-[11px]' : compact ? 'text-[10px]' : 'text-xs',
            )}
            data-tone-ink
          >
            {timeRange}
          </span>
          {athleteBadge && (
            <span
              data-athlete-badge
              className="kh-tag max-w-full truncate !px-1.5 !py-0 text-[10px]"
              data-tone={group.tone}
            >
              {athleteBadge}
            </span>
          )}
          {placeBadge && (
            <span className="kh-tag mt-0.5 !px-1.5 !py-0 text-[10px]" data-tone={placeBadge.tone ?? 'NEUTRAL'}>
              {placeBadge.name}
            </span>
          )}
        </button>
        {renderTrailingAction?.(tone)}
      </div>
    );
  }

  const firstDetail = lanes[0]?.detail;
  const firstLaneTone = firstDetail
    ? resolveCoachActivity(firstDetail.kind, firstDetail.activity, firstDetail.title, prepCatMap, code, lang, resolvedFallback).tone
    : resolvedFallback;
  const lastDetail = lanes[lanes.length - 1]?.detail;
  const lastLaneTone = lastDetail
    ? resolveCoachActivity(lastDetail.kind, lastDetail.activity, lastDetail.title, prepCatMap, code, lang, resolvedFallback).tone
    : resolvedFallback;
  const splitIconSize = isShort ? 14 : compact ? 16 : leadingBadge || renderTrailingAction ? 22 : 20;

  return (
    <div
      ref={wrapperRef}
      {...wrapperProps}
      className={cn('relative grid', compact ? 'gap-1' : 'gap-1.5', isTimeline && 'h-full', wrapperClassName)}
      style={{ ...wrapperProps?.style, gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` }}
    >
      {renderDragHandle?.(firstLaneTone)}
      {lanes.map((lane, idx) => {
        const sub = lane.detail;
        const durationBadge = (
          <span
            className={cn(
              'pointer-events-none absolute font-extrabold tabular-nums leading-none opacity-75',
              isShort || compact ? 'right-2 top-1.5 text-[9px]' : 'right-2.5 top-2 text-[10px]',
            )}
            data-tone-ink
          >
            {formatMinutes(block.minutes)}
          </span>
        );

        const padClass = isShort
          ? 'flex-row items-center justify-center gap-1 px-4'
          : cn(
              'flex-col items-center justify-center gap-1',
              compact
                ? 'px-1 py-2'
                : leadingBadge || showAdHocLaneLabel || renderTrailingAction
                  ? 'px-2 pt-5 pb-2.5'
                  : 'px-1.5 py-2',
            );

        if (!sub) {
          return (
            <button
              key={lane.id}
              type="button"
              data-tone="NEUTRAL"
              data-size={tileSize}
              aria-label={`${lane.label} ${timeRange}`}
              onClick={() => onSelect(lane.id)}
              className={cn(
                'kh-tile pressable relative flex w-full text-center',
                minHeightClass,
                padClass,
                activeNow && 'kh-schedule-block-now',
              )}
            >
              {idx === 0 && leadingBadge && (
                <span className="kh-tag absolute left-2 top-2 !px-1.5 !py-0 text-[10px]" data-tone={leadingBadge.tone}>
                  {leadingBadge.label}
                </span>
              )}
              {durationBadge}
              {(showAdHocLaneLabel && (group.subgroups.length === 0 || Boolean(lane.detail?.laneName?.trim()) || !lane.isPermanent)) && (
                <span className="max-w-full truncate text-[10px] font-extrabold uppercase opacity-75" data-tone-ink>
                  {lane.short}
                </span>
              )}
              <span className="text-xs font-extrabold opacity-60" data-tone-ink>
                —
              </span>
              <span
                className={cn(
                  'font-extrabold tabular-nums leading-none opacity-80',
                  compact ? 'text-[9px]' : 'text-[10px]',
                )}
                data-tone-ink
              >
                {timeRange}
              </span>
            </button>
          );
        }

        const { tone, label, cat } = resolveCoachActivity(
          sub.kind,
          sub.activity,
          sub.title,
          prepCatMap,
          code,
          lang,
          resolvedFallback,
        );

        return (
          <button
            key={lane.id}
            type="button"
            data-tone={tone}
            data-size={tileSize}
            aria-label={`${lane.label} ${label} ${timeRange}`}
            onClick={() => onSelect(lane.id)}
            className={cn(
              'kh-tile pressable relative flex w-full text-center',
              minHeightClass,
              padClass,
              activeNow && 'kh-schedule-block-now',
            )}
          >
            {idx === 0 && leadingBadge && (
              <span className="kh-tag absolute left-2 top-2 !px-1.5 !py-0 text-[10px]" data-tone={leadingBadge.tone}>
                {leadingBadge.label}
              </span>
            )}
            {durationBadge}
            {(showAdHocLaneLabel && (group.subgroups.length === 0 || Boolean(lane.detail?.laneName?.trim()) || !lane.isPermanent)) && (
              <span className="max-w-full truncate text-[10px] font-extrabold uppercase opacity-80" data-tone-ink>
                {lane.short}
              </span>
            )}
            <span className="flex flex-none items-center justify-center" data-tone-ink>
              {sub.kind === 'APPARATUS' ? (
                <ApparatusIcon apparatus={sub.activity as Apparatus} size={splitIconSize} />
              ) : (
                <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={splitIconSize} />
              )}
            </span>
            <span
              className={cn(
                'font-extrabold tabular-nums leading-none opacity-85',
                compact ? 'text-[9px]' : 'text-[10px]',
              )}
              data-tone-ink
            >
              {timeRange}
            </span>
          </button>
        );
      })}
      {renderTrailingAction?.(lastLaneTone)}
    </div>
  );
}
