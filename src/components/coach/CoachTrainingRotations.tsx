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
import { isBlockActiveNow } from '../../utils/coachSchedule';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { CoachBlockTile, SubgroupHeaderStrip } from './CoachBlockTile';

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

export function CoachLiveRotationsSection({
  liveRotations,
  liveLabel,
  nowBadge,
  nextBadge,
  placeMap,
  prepCatMap,
  code,
  lang,
  onSelectDetail,
}: {
  liveRotations: LiveRotationEntry[];
  liveLabel: string;
  nowBadge: string;
  nextBadge: string;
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
          return (
            <div key={session.id} className="kh-inner space-y-2 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-ink">{group.name}</span>
                {place && <span className="kh-tag" data-tone={place.tone ?? 'NEUTRAL'}>{place.name}</span>}
              </div>
              {currentBlock ? (
                <div className="space-y-1">
                  {currentBlock.splitBySubgroup && group.subgroups.length > 0 && (
                    <SubgroupHeaderStrip subgroups={group.subgroups} useShort compact />
                  )}
                  <CoachBlockTile
                    group={group}
                    block={currentBlock}
                    prepCatMap={prepCatMap}
                    code={code}
                    lang={lang}
                    activeNow
                    leadingBadge={{ label: nowBadge, tone: 'OK' }}
                    onSelect={(subgroupId) =>
                      onSelectDetail({
                        groupId: group.id,
                        sessionId: session.id,
                        blockId: currentBlock.id,
                        ...(subgroupId ? { subgroupId } : {}),
                      })
                    }
                  />
                </div>
              ) : (
                <div className="text-xs font-semibold text-muted tabular-nums">
                  {session.startTime}–{session.endTime}
                </div>
              )}
              {nextBlock && (
                <CoachBlockTile
                  group={group}
                  block={nextBlock}
                  prepCatMap={prepCatMap}
                  code={code}
                  lang={lang}
                  compact
                  showAdHocLaneLabel
                  leadingBadge={{ label: nextBadge, tone: 'NEUTRAL' }}
                  onSelect={(subgroupId) =>
                    onSelectDetail({
                      groupId: group.id,
                      sessionId: session.id,
                      blockId: nextBlock.id,
                      ...(subgroupId ? { subgroupId } : {}),
                    })
                  }
                />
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
      <SubgroupHeaderStrip subgroups={group.subgroups} />
      <div className="space-y-1.5">
        {blocks.map((block, index) => {
          const dragging = dragIndex === index;
          const activeNow = isBlockActiveNow(block, selectedDate, nowMinutes, today);
          const place = block.placeId ? placeMap.get(block.placeId) : undefined;

          return (
            <CoachBlockTile
              key={block.id}
              group={group}
              block={block}
              prepCatMap={prepCatMap}
              code={code}
              lang={lang}
              activeNow={activeNow}
              showAdHocLaneLabel
              placeBadge={place ? { name: place.name, tone: place.tone } : undefined}
              wrapperRef={registerRow(index)}
              wrapperProps={getRowDragProps(index)}
              wrapperClassName={cn(
                'transition-shadow',
                dragging && 'shadow-lg ring-2 ring-tone-border rounded-[var(--inner-radius)]',
              )}
              renderDragHandle={
                blocks.length > 1
                  ? (tone) => (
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
                    )
                  : undefined
              }
              renderTrailingAction={(tone) => (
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
              )}
              onSelect={(subgroupId) => onOpenDetail(block.id, subgroupId)}
            />
          );
        })}
      </div>
    </div>
  );
}
