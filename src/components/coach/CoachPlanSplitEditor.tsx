import { ChevronDown, Clock, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import type {
  Apparatus,
  CoachGroup,
  CoachPlannedBlock,
  CoachSubgroupBlockDetail,
  PrepCategory,
  PrepPlan,
} from '../../types';
import { cn } from '../../utils/cn';
import { getBlockSubgroupLanes } from '../../utils/coachScheduleSplit';
import { formatMinutes } from '../../utils/dates';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { ChipChoice } from '../common/Controls';
import { PrepIcon } from '../common/PrepIcon';
import { SearchSelectField } from '../common/SearchSelectField';
import { AdvancedDisclosure } from './modals/CoachModalParts';

export interface CoachPlanSplitEditorProps {
  group: CoachGroup;
  block: CoachPlannedBlock;
  open: boolean;
  selectedLaneId: string | null;
  apparatusList: Apparatus[];
  prepCategories: PrepCategory[];
  prepCatMap: Map<string, PrepCategory>;
  orderedPrepPlans: PrepPlan[];
  coachOptions: Array<{ value: string; label: string; tone?: string }>;
  placeOptions: Array<{ value: string; label: string; tone?: string }>;
  dragHandleProps: ButtonHTMLAttributes<HTMLButtonElement>;
  onSelectLane: (laneId: string) => void;
  onCollapse: () => void;
  onOpenDuration: () => void;
  onAddLane: () => void;
  onUpdateLane: (laneId: string, patch: Partial<CoachSubgroupBlockDetail>) => void;
  onDeleteLane: (laneId: string) => void;
  onUpdateBlock: (next: CoachPlannedBlock) => void;
  onDeleteBlock: () => void;
  nextAction?: ReactNode;
}

export function CoachPlanSplitEditor({
  group,
  block,
  open,
  selectedLaneId,
  apparatusList,
  prepCategories,
  prepCatMap,
  orderedPrepPlans,
  coachOptions,
  placeOptions,
  dragHandleProps,
  onSelectLane,
  onCollapse,
  onOpenDuration,
  onAddLane,
  onUpdateLane,
  onDeleteLane,
  onUpdateBlock,
  onDeleteBlock,
  nextAction,
}: CoachPlanSplitEditorProps) {
  const { t, lang, code, apparatusName } = useApp();
  const [activityOpen, setActivityOpen] = useState(false);

  const lanes = getBlockSubgroupLanes(block, group);
  const activeLane = lanes.find((l) => l.id === selectedLaneId) ?? lanes[0];
  const activeDetail: CoachSubgroupBlockDetail = activeLane?.detail ?? {
    kind: block.kind,
    activity: block.activity,
    prepPlanId: block.prepPlanId,
    title: block.title,
    notes: block.notes,
    coachIdOverride: block.coachIdOverride,
  };

  const laneGridCols =
    lanes.length <= 2
      ? 'grid-cols-2'
      : lanes.length === 3
        ? 'grid-cols-3'
        : 'grid-cols-2 sm:grid-cols-4';

  const detailTone = (d: CoachSubgroupBlockDetail): string =>
    d.kind === 'APPARATUS' ? d.activity : (prepCatMap.get(d.activity)?.tone ?? 'COND');

  const detailActivityLabel = (d: CoachSubgroupBlockDetail): string => {
    if (d.kind === 'APPARATUS') return apparatusName(d.activity as Apparatus);
    const cat = prepCatMap.get(d.activity);
    return cat ? prepCategoryName(cat, lang) : (d.title || d.activity);
  };

  const detailShortLabel = (d: CoachSubgroupBlockDetail): string => {
    if (d.kind === 'APPARATUS') return code(d.activity as Apparatus);
    const cat = prepCatMap.get(d.activity);
    return cat ? prepCategoryName(cat, lang) : (d.title || d.activity);
  };

  const detailIcon = (d: CoachSubgroupBlockDetail, size = 18) => {
    if (d.kind === 'APPARATUS') return <ApparatusIcon apparatus={d.activity as Apparatus} size={size} />;
    return <PrepIcon id={prepCatMap.get(d.activity)?.icon ?? 'DUMBBELL'} size={size} />;
  };

  const activeTone = detailTone(activeDetail);
  const prepPlanOptions = orderedPrepPlans.map((p) => ({
    id: p.id,
    label: p.name,
    trailing: p.groupIds?.includes(group.id) ? <span className="kh-tag" data-tone={group.tone}>★</span> : undefined,
  }));

  return (
    <div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="kh-tile-btn !size-8 flex-none cursor-grab active:cursor-grabbing"
          aria-label={t.common.dragToReorder}
          title={t.common.dragToReorder}
          {...dragHandleProps}
        >
          <GripVertical size={15} />
        </button>

        <div className={cn('grid flex-1 gap-1.5', laneGridCols)}>
          {lanes.map((lane) => {
            const sub: CoachSubgroupBlockDetail = lane.detail ?? {
              kind: block.kind,
              activity: block.activity,
            };
            const isSelected = open && activeLane?.id === lane.id;
            const tone = detailTone(sub);
            return (
              <button
                key={lane.id}
                type="button"
                data-tone={tone}
                aria-expanded={isSelected}
                onClick={() => {
                  if (isSelected) {
                    onCollapse();
                  } else {
                    onSelectLane(lane.id);
                  }
                }}
                className={cn(
                  'kh-tile pressable flex min-w-0 flex-col items-center justify-between gap-1 p-2 text-center transition-shadow',
                  isSelected && 'ring-2 ring-tone-border',
                )}
              >
                <span className="w-full truncate text-[11px] font-extrabold leading-tight" data-tone-ink>
                  {lane.label}
                </span>
                <span className="flex flex-col items-center gap-0.5" data-tone-ink>
                  {detailIcon(sub, 18)}
                  <span className="line-clamp-1 text-xs font-extrabold leading-tight">
                    {detailShortLabel(sub)}
                  </span>
                </span>
                <span className="line-clamp-1 text-[10px] font-semibold opacity-75 tabular-nums">
                  {block.startTime}–{block.endTime} · {formatMinutes(block.minutes, t.common.min)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <Collapse open={open}>
        <div className="pt-2">
          <div className="kh-inner space-y-3 p-3">
            {/* Top bar: Duration, + Split, Whole-block delete */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="kh-btn pressable tabular-nums"
                data-size="sm"
                onClick={onOpenDuration}
                aria-label={t.coach.schedule.durationLabel}
                title={t.coach.schedule.durationLabel}
              >
                <Clock size={14} /> {formatMinutes(block.minutes, t.common.min)}
              </button>
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                onClick={onAddLane}
              >
                <Plus size={14} /> {t.coach.plan.addSplitLane}
              </button>
              <button
                type="button"
                className="kh-mini-btn pressable ml-auto"
                onClick={onDeleteBlock}
                aria-label={t.common.delete}
                title={t.common.delete}
              >
                <Trash2 size={15} />
              </button>
            </div>

            {activeLane && (
              <div className="space-y-2.5">
                <input
                  type="text"
                  className="kh-input !min-h-9 !text-xs"
                  value={activeDetail.laneName ?? ''}
                  onChange={(e) => onUpdateLane(activeLane.id, { laneName: e.target.value })}
                  placeholder={t.coach.plan.laneNamePlaceholder}
                  aria-label={t.coach.plan.laneNamePlaceholder}
                />

                {/* Collapsible Change activity */}
                <div className="overflow-hidden rounded-2xl border border-line bg-card/70">
                  <button
                    type="button"
                    aria-expanded={activityOpen}
                    onClick={() => setActivityOpen((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-hover"
                  >
                    <span className="flex min-w-0 items-center gap-2" data-tone={activeTone}>
                      <span data-tone-ink>{detailIcon(activeDetail, 16)}</span>
                      <span className="truncate text-xs font-extrabold">{detailActivityLabel(activeDetail)}</span>
                      <span className="text-[11px] font-semibold text-muted">· {t.coach.plan.changeActivity}</span>
                    </span>
                    <ChevronDown
                      size={15}
                      className={cn('flex-none text-muted transition-transform duration-200', activityOpen && 'rotate-180')}
                      aria-hidden="true"
                    />
                  </button>
                  <Collapse open={activityOpen}>
                    <div className="space-y-2 border-t border-line p-2.5">
                      {apparatusList.length > 0 && (
                        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                          {apparatusList.map((ap) => {
                            const active = activeDetail.kind === 'APPARATUS' && activeDetail.activity === ap;
                            const label = apparatusName(ap);
                            return (
                              <button
                                key={ap}
                                type="button"
                                data-tone={active ? ap : undefined}
                                aria-pressed={active}
                                aria-label={label}
                                title={label}
                                onClick={() => {
                                  onUpdateLane(activeLane.id, {
                                    kind: 'APPARATUS',
                                    activity: ap,
                                    prepPlanId: undefined,
                                    title: undefined,
                                  });
                                  setActivityOpen(false);
                                }}
                                className={cn(
                                  'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                                  active
                                    ? 'border-tone-border bg-tone text-tone-ink'
                                    : 'border-line bg-inset text-muted hover:bg-hover',
                                )}
                              >
                                <span data-tone-ink={active ? '' : undefined}>
                                  <ApparatusIcon apparatus={ap} size={17} />
                                </span>
                                <span
                                  className="line-clamp-1 text-[11px] font-extrabold leading-tight"
                                  data-tone-ink={active ? '' : undefined}
                                >
                                  {code(ap)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {prepCategories.length > 0 && (
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {prepCategories.map((cat) => {
                            const active = activeDetail.kind === 'PREP' && activeDetail.activity === cat.id;
                            const label = prepCategoryName(cat, lang);
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                data-tone={active ? cat.tone : undefined}
                                aria-pressed={active}
                                aria-label={label}
                                title={label}
                                onClick={() => {
                                  onUpdateLane(activeLane.id, {
                                    kind: 'PREP',
                                    activity: cat.id,
                                    title: label,
                                    prepPlanId: undefined,
                                  });
                                  setActivityOpen(false);
                                }}
                                className={cn(
                                  'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                                  active
                                    ? 'border-tone-border bg-tone text-tone-ink'
                                    : 'border-line bg-inset text-muted hover:bg-hover',
                                )}
                              >
                                <span data-tone-ink={active ? '' : undefined}>
                                  <PrepIcon id={cat.icon} size={16} />
                                </span>
                                <span
                                  className="line-clamp-2 text-[11px] font-extrabold leading-tight"
                                  data-tone-ink={active ? '' : undefined}
                                >
                                  {label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </Collapse>
                </div>

                {activeDetail.kind === 'PREP' && orderedPrepPlans.length > 0 && (
                  <SearchSelectField
                    size="sm"
                    value={activeDetail.prepPlanId}
                    onChange={(id) => {
                      const plan = id ? orderedPrepPlans.find((p) => p.id === id) : undefined;
                      onUpdateLane(activeLane.id, {
                        prepPlanId: id,
                        activity: plan ? plan.categoryId : activeDetail.activity,
                        title: plan ? plan.name : activeDetail.title,
                      });
                    }}
                    placeholder={t.coach.plan.selectPrepPlan}
                    emptyOptionLabel={t.common.none}
                    ariaLabel={t.coach.schedule.linkedPrepPlan}
                    tone={activeTone}
                    options={prepPlanOptions}
                  />
                )}

                <input
                  type="text"
                  className="kh-input !min-h-9 !text-xs"
                  value={activeDetail.notes ?? ''}
                  onChange={(e) => onUpdateLane(activeLane.id, { notes: e.target.value })}
                  placeholder={t.coach.plan.notesPlaceholder}
                />

                {(coachOptions.length > 0 || placeOptions.length > 0) && (
                  <AdvancedDisclosure label={t.common.advancedOptions}>
                    {coachOptions.length > 0 && (
                      <ChipChoice
                        compact
                        value={activeDetail.coachIdOverride}
                        onChange={(id) => onUpdateLane(activeLane.id, { coachIdOverride: id })}
                        label={t.coach.plan.coachOverride}
                        options={coachOptions}
                      />
                    )}
                    {placeOptions.length > 0 && (
                      <ChipChoice
                        compact
                        value={block.placeId}
                        onChange={(id) => onUpdateBlock({ ...block, placeId: id })}
                        label={t.coach.groups.defaultPlace}
                        options={placeOptions}
                      />
                    )}
                  </AdvancedDisclosure>
                )}

                <button
                  type="button"
                  className="kh-btn pressable"
                  data-variant="danger"
                  data-size="sm"
                  onClick={() => onDeleteLane(activeLane.id)}
                >
                  <Trash2 size={14} /> {t.coach.plan.deleteLane}
                </button>
              </div>
            )}

            {nextAction}
          </div>
        </div>
      </Collapse>
    </div>
  );
}
