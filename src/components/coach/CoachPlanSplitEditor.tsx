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
import { getCoachGroupPlanSuggestions } from '../../utils/coachPlanSuggestions';
import { normalizeCoachBlockItems, resolveCoachBlockItems } from '../../utils/planItems';
import { formatMinutes } from '../../utils/dates';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { ChipChoice, Field } from '../common/Controls';
import { PlanItemsEditor } from '../common/PlanItemsEditor';
import { PrepIcon } from '../common/PrepIcon';
import { SearchSelectField } from '../common/SearchSelectField';
import { CoachNoteLinesEditor } from './CoachNoteLinesEditor';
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
  onNextLane?: () => void;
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
  const { state, t, lang, code, apparatusName } = useApp();
  const [activityOpen, setActivityOpen] = useState(false);

  const lanes = getBlockSubgroupLanes(block, group);
  const activeLane = lanes.find((l) => l.id === selectedLaneId) ?? lanes[0];
  const activeDetail: CoachSubgroupBlockDetail = activeLane?.detail ?? {
    kind: block.kind,
    activity: block.activity,
    prepPlanId: block.prepPlanId,
    title: block.title,
    notes: block.notes,
    items: block.items,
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
      <div className={cn('grid gap-1.5', laneGridCols)}>
        {lanes.map((lane, idx) => {
          const sub: CoachSubgroupBlockDetail = lane.detail ?? {
            kind: block.kind,
            activity: block.activity,
          };
          const isSelected = open && activeLane?.id === lane.id;
          const tone = detailTone(sub);
          return (
            <div key={lane.id} className="relative min-w-0">
              {idx === 0 && (
                <button
                  type="button"
                  data-tone={tone}
                  data-tone-ink
                  className="kh-tile-btn absolute left-1 top-1 z-10 !size-6 cursor-grab active:cursor-grabbing opacity-75 hover:opacity-100"
                  aria-label={t.common.dragToReorder}
                  title={t.common.dragToReorder}
                  {...dragHandleProps}
                  onClick={(e) => e.stopPropagation()}
                >
                  <GripVertical size={13} />
                </button>
              )}
              <button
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
                  'kh-tile pressable relative flex min-h-[4.5rem] w-full min-w-0 flex-col items-center justify-center gap-1 px-2 pt-5 pb-2 text-center transition-shadow',
                  isSelected && 'ring-2 ring-tone-border',
                )}
              >
                <ChevronDown
                  size={13}
                  className={cn(
                    'pointer-events-none absolute right-1.5 top-1.5 opacity-60 transition-transform duration-200',
                    isSelected && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
                <span className="w-full truncate px-4 text-[11px] font-extrabold leading-tight" data-tone-ink>
                  {lane.label}
                </span>
                <span className="flex items-center justify-center gap-1" data-tone-ink>
                  {detailIcon(sub, 16)}
                  <span className="truncate text-xs font-extrabold leading-tight">
                    {detailShortLabel(sub)}
                  </span>
                </span>
                <span className="max-w-full truncate text-[10px] font-semibold opacity-75 tabular-nums" data-tone-ink>
                  {block.startTime}–{block.endTime}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      <Collapse open={open}>
        <div className="pt-1.5">
          <div data-tone={activeTone} className="kh-tile p-2.5">
            <div className="kh-inner space-y-3 p-3">
              {/* Top bar: Duration, + Split, Active-lane delete */}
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
                {activeLane && (
                  <button
                    type="button"
                    className="kh-mini-btn pressable ml-auto"
                    onClick={() => onDeleteLane(activeLane.id)}
                    aria-label={t.coach.plan.deleteLane}
                    title={t.coach.plan.deleteLane}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>

              {activeLane && (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    className="kh-input !min-h-9 !text-xs"
                    value={activeDetail.laneName ?? ''}
                    onChange={(e) => onUpdateLane(activeLane.id, { laneName: e.target.value })}
                    onBlur={() => {
                      const trimmed = (activeDetail.laneName ?? '').trim();
                      if (trimmed !== (activeDetail.laneName ?? '')) {
                        onUpdateLane(activeLane.id, { laneName: trimmed });
                      }
                    }}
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
                        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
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
                                  const normalized =
                                    activeDetail.items !== undefined
                                      ? normalizeCoachBlockItems(activeDetail.items, ap)
                                      : { items: undefined, notes: activeDetail.notes };
                                  onUpdateLane(activeLane.id, {
                                    kind: 'APPARATUS',
                                    activity: ap,
                                    prepPlanId: undefined,
                                    title: undefined,
                                    items: normalized.items,
                                    notes: normalized.notes,
                                  });
                                  setActivityOpen(false);
                                }}
                                className={cn(
                                  'pressable flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                                  active
                                    ? 'border-tone-border bg-tone text-tone-ink'
                                    : 'border-line bg-inset text-muted hover:bg-hover',
                                )}
                              >
                                <span data-tone-ink={active ? '' : undefined}>
                                  <ApparatusIcon apparatus={ap} size={18} />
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
                        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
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
                                    items: undefined,
                                  });
                                  setActivityOpen(false);
                                }}
                                className={cn(
                                  'pressable flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                                  active
                                    ? 'border-tone-border bg-tone text-tone-ink'
                                    : 'border-line bg-inset text-muted hover:bg-hover',
                                )}
                              >
                                <span data-tone-ink={active ? '' : undefined}>
                                  <PrepIcon id={cat.icon} size={18} />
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

                  {activeDetail.kind === 'APPARATUS' ? (
                    <PlanItemsEditor
                      items={resolveCoachBlockItems(activeDetail.items, activeDetail.notes)}
                      apparatus={activeDetail.activity as Apparatus}
                      tone={activeDetail.activity}
                      label={t.coach.plan.planItemsLabel}
                      suggestionsByKind={{
                        ROUTINE: getCoachGroupPlanSuggestions(state, group.id, 'ROUTINE', activeDetail.activity),
                        SKILL: getCoachGroupPlanSuggestions(state, group.id, 'SKILL', activeDetail.activity),
                        NOTE: getCoachGroupPlanSuggestions(state, group.id, 'NOTE', activeDetail.activity),
                      }}
                      onChange={(nextItems) => {
                        const normalized = normalizeCoachBlockItems(nextItems, activeDetail.activity);
                        onUpdateLane(activeLane.id, { items: normalized.items, notes: normalized.notes });
                      }}
                    />
                  ) : (
                    <CoachNoteLinesEditor
                      notes={activeDetail.notes}
                      onChange={(notes) => onUpdateLane(activeLane.id, { notes, items: undefined })}
                      label={t.coach.plan.exercisesNotesLabel}
                    />
                  )}

                  {(coachOptions.length > 0 || placeOptions.length > 0) && (
                    <AdvancedDisclosure label={t.common.advancedOptions}>
                      {coachOptions.length > 0 && (
                        <Field label={t.coach.plan.coachOverride}>
                          <ChipChoice
                            compact
                            value={activeDetail.coachIdOverride}
                            onChange={(id) => onUpdateLane(activeLane.id, { coachIdOverride: id })}
                            label={t.coach.plan.coachOverride}
                            options={coachOptions}
                          />
                        </Field>
                      )}
                      {placeOptions.length > 0 && (
                        <Field label={t.coach.groups.defaultPlace}>
                          <ChipChoice
                            compact
                            value={block.placeId}
                            onChange={(id) => onUpdateBlock({ ...block, placeId: id })}
                            label={t.coach.groups.defaultPlace}
                            options={placeOptions}
                          />
                        </Field>
                      )}
                    </AdvancedDisclosure>
                  )}
                </div>
              )}

              <button
                type="button"
                className="kh-btn pressable w-full"
                data-variant="danger"
                data-size="sm"
                onClick={onDeleteBlock}
              >
                <Trash2 size={14} /> {t.coach.plan.deleteAllSplit}
              </button>

              {nextAction}
            </div>
          </div>
        </div>
      </Collapse>
    </div>
  );
}
