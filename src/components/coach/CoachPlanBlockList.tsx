import {
  ArrowRight, ChevronDown, Clock, GripVertical, Pencil, Plus, Trash2, X,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import type {
  Apparatus,
  CoachGroup,
  CoachPerson,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachSubgroupBlockDetail,
  PrepCategory,
  PrepPlan,
} from '../../types';
import { cn } from '../../utils/cn';
import { getBlockSubgroupLanes } from '../../utils/coachSchedule';
import { formatMinutes } from '../../utils/dates';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { ChipChoice, Field, Segmented } from '../common/Controls';
import { PrepIcon } from '../common/PrepIcon';
import { SearchSelectField } from '../common/SearchSelectField';
import { EmptyHint } from '../common/Tile';
import { DurationKeypadModal } from '../common/TimeKeypadModal';

export interface CoachSessionBlocksProps {
  group: CoachGroup;
  session: CoachPlannedSession;
  allBlockIdsInDay: string[];
  expandedBlockId: string | null;
  apparatusList: Apparatus[];
  prepCategories: PrepCategory[];
  prepCatMap: Map<string, PrepCategory>;
  personMap: Map<string, CoachPerson>;
  orderedPrepPlans: PrepPlan[];
  onToggleBlock: (blockId: string) => void;
  onUpdateBlock: (nextBlock: CoachPlannedBlock, recalculate?: boolean) => void;
  onDeleteBlock: (block: CoachPlannedBlock) => void;
  onReorder: (from: number, to: number) => void;
  onOpenBlockModal: (blockId: string) => void;
  onNextBlock?: (nextBlockId: string) => void;
  onFinishDay?: () => void;
  registerBlockEl?: (blockId: string) => (el: HTMLElement | null) => void;
}

export function CoachSessionBlocks({
  group,
  session,
  allBlockIdsInDay,
  expandedBlockId,
  apparatusList,
  prepCategories,
  prepCatMap,
  personMap,
  orderedPrepPlans,
  onToggleBlock,
  onUpdateBlock,
  onDeleteBlock,
  onReorder,
  onOpenBlockModal,
  onNextBlock,
  onFinishDay,
  registerBlockEl,
}: CoachSessionBlocksProps) {
  const { state, t, lang, code, apparatusName } = useApp();
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(session.blocks.length, onReorder);
  const [durationBlockId, setDurationBlockId] = useState<string | null>(null);

  const blockTone = (block: CoachPlannedBlock): string => {
    if (block.splitBySubgroup) return group.tone;
    if (block.kind === 'APPARATUS') return block.activity;
    return prepCatMap.get(block.activity)?.tone ?? 'COND';
  };

  const blockTitle = (block: CoachPlannedBlock): string => {
    if (block.splitBySubgroup) {
      const lanes = getBlockSubgroupLanes(block, group);
      if (lanes.length > 0) {
        return lanes
          .map((l) => {
            const d = l.detail;
            if (!d) return l.short;
            const act = d.kind === 'APPARATUS'
              ? code(d.activity as Apparatus)
              : (prepCatMap.get(d.activity) ? prepCategoryName(prepCatMap.get(d.activity)!, lang) : d.title || d.activity);
            return `${l.short}: ${act}`;
          })
          .join(' · ');
      }
    }
    if (block.kind === 'APPARATUS') return apparatusName(block.activity as Apparatus);
    const cat = prepCatMap.get(block.activity);
    return block.title || (cat ? prepCategoryName(cat, lang) : t.nav.prep);
  };

  const blockIcon = (block: CoachPlannedBlock) => {
    if (block.splitBySubgroup) {
      const lanes = getBlockSubgroupLanes(block, group);
      const first = lanes[0]?.detail;
      if (first?.kind === 'APPARATUS') return <ApparatusIcon apparatus={first.activity as Apparatus} size={18} />;
      if (first?.kind === 'PREP') {
        return <PrepIcon id={prepCatMap.get(first.activity)?.icon ?? 'DUMBBELL'} size={18} />;
      }
    }
    if (block.kind === 'APPARATUS') return <ApparatusIcon apparatus={block.activity as Apparatus} size={18} />;
    return <PrepIcon id={prepCatMap.get(block.activity)?.icon ?? 'DUMBBELL'} size={18} />;
  };

  const blockSubtitle = (block: CoachPlannedBlock): string => {
    const parts = [`${block.startTime}–${block.endTime} · ${formatMinutes(block.minutes)}`];
    const coach = block.coachIdOverride ? personMap.get(block.coachIdOverride) : undefined;
    if (coach) parts.push(coach.name);
    if (!block.splitBySubgroup && block.notes?.trim()) parts.push(block.notes.trim());
    return parts.join(' · ');
  };

  const toggleSplit = (block: CoachPlannedBlock, nextSplit: boolean) => {
    const nextBySub = { ...(block.bySubgroup ?? {}) };
    if (nextSplit) {
      if (group.subgroups.length > 0) {
        group.subgroups.forEach((sg, idx) => {
          if (!nextBySub[sg.id]) {
            nextBySub[sg.id] = {
              kind: block.kind,
              activity: block.kind === 'APPARATUS' ? (apparatusList[idx % apparatusList.length] ?? 'FX') : block.activity,
              prepPlanId: block.prepPlanId,
            };
          }
        });
      } else if (Object.keys(nextBySub).length === 0) {
        nextBySub['1'] = {
          kind: block.kind,
          activity: block.kind === 'APPARATUS' ? (apparatusList[0] ?? 'FX') : block.activity,
          prepPlanId: block.prepPlanId,
        };
        nextBySub['2'] = {
          kind: block.kind,
          activity: block.kind === 'APPARATUS' ? (apparatusList[1 % apparatusList.length] ?? 'FX') : block.activity,
          prepPlanId: block.prepPlanId,
        };
      }
    }
    onUpdateBlock({
      ...block,
      splitBySubgroup: nextSplit,
      bySubgroup: nextSplit ? nextBySub : block.bySubgroup,
    });
  };

  const updateSubgroupLane = (
    block: CoachPlannedBlock,
    subgroupId: string,
    patch: Partial<CoachSubgroupBlockDetail>,
  ) => {
    const cur = block.bySubgroup?.[subgroupId] ?? { kind: 'APPARATUS' as const, activity: apparatusList[0] ?? 'FX' };
    onUpdateBlock({
      ...block,
      bySubgroup: {
        ...(block.bySubgroup ?? {}),
        [subgroupId]: { ...cur, ...patch },
      },
    });
  };

  const addAdHocLane = (block: CoachPlannedBlock) => {
    const existing = block.bySubgroup ?? {};
    const keys = Object.keys(existing).map((k) => Number.parseInt(k, 10)).filter(Number.isFinite);
    const nextIdx = (keys.length > 0 ? Math.max(...keys) : 0) + 1;
    const nextAp = apparatusList[(nextIdx - 1) % apparatusList.length] ?? 'FX';
    onUpdateBlock({
      ...block,
      splitBySubgroup: true,
      bySubgroup: {
        ...existing,
        [String(nextIdx)]: { kind: 'APPARATUS', activity: nextAp },
      },
    });
  };

  const removeAdHocLane = (block: CoachPlannedBlock, laneId: string) => {
    const nextBySub = { ...(block.bySubgroup ?? {}) };
    delete nextBySub[laneId];
    onUpdateBlock({
      ...block,
      bySubgroup: nextBySub,
    });
  };

  if (!session.blocks.length) {
    return <EmptyHint variant="inset">{t.plan.emptySession}</EmptyHint>;
  }

  const durationBlock = durationBlockId ? session.blocks.find((b) => b.id === durationBlockId) : undefined;
  const prepPlanOptions = orderedPrepPlans.map((p) => ({
    id: p.id,
    label: p.name,
    trailing: p.groupIds?.includes(group.id) ? <span className="kh-tag" data-tone={group.tone}>★</span> : undefined,
  }));
  const coachOptions = state.coachPeople.map((p) => ({ value: p.id, label: p.name, tone: p.tone }));
  const placeOptions = state.coachPlaces.map((pl) => ({ value: pl.id, label: pl.name, tone: pl.tone ?? 'NEUTRAL' }));

  return (
    <div className="space-y-2">
      {session.blocks.map((block, index) => {
        const open = expandedBlockId === block.id;
        const dragging = dragIndex === index;
        const tone = blockTone(block);
        const title = blockTitle(block);
        const lanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : [];
        const dayIndex = allBlockIdsInDay.indexOf(block.id);
        const nextBlockId = dayIndex >= 0 && dayIndex < allBlockIdsInDay.length - 1 ? allBlockIdsInDay[dayIndex + 1] : undefined;

        const setRefs = (el: HTMLDivElement | null) => {
          registerRow(index)(el);
          registerBlockEl?.(block.id)(el);
        };

        return (
          <div
            key={block.id}
            ref={setRefs}
            data-tone={tone}
            {...getRowDragProps(index)}
            className={cn('kh-tile transition-shadow', dragging && 'shadow-lg ring-2 ring-tone-border')}
          >
            <div className="flex min-h-[3.75rem] items-center gap-1 pl-2 pr-1.5">
              <button
                type="button"
                className="kh-tile-btn !size-8 cursor-grab active:cursor-grabbing"
                aria-label={`${t.common.dragToReorder}: ${title}`}
                title={t.common.dragToReorder}
                {...getHandleProps(index)}
              >
                <GripVertical size={15} />
              </button>
              <button
                type="button"
                onClick={() => onToggleBlock(block.id)}
                aria-expanded={open}
                className="flex min-w-0 flex-1 items-center gap-2.5 py-2 text-left"
              >
                <span className="kh-tile-icon !size-8" data-tone-ink>{blockIcon(block)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words whitespace-normal text-[0.9375rem] font-extrabold leading-tight" data-tone-ink>{title}</span>
                  <span className="mt-0.5 block truncate text-xs font-semibold opacity-80">{blockSubtitle(block)}</span>
                </span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                className="kh-tile-btn pressable !size-8"
                onClick={() => onToggleBlock(block.id)}
                aria-label={open ? t.common.collapse : t.common.expand}
                aria-expanded={open}
              >
                <ChevronDown size={15} className={cn('opacity-55 transition-transform duration-200', open && 'rotate-180')} />
              </button>
            </div>

            <Collapse open={open}>
              <div className="px-2.5 pb-2.5">
                <div className="kh-inner space-y-3 p-3">
                  {/* Top row: Duration tap button, Pencil modal escape hatch, Trash2 instant delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      className="kh-btn pressable tabular-nums"
                      data-size="sm"
                      onClick={() => setDurationBlockId(block.id)}
                      aria-label={`${title} ${t.coach.schedule.durationLabel}`}
                      title={t.coach.schedule.durationLabel}
                    >
                      <Clock size={14} /> {formatMinutes(block.minutes)}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className="kh-mini-btn pressable"
                        onClick={() => onOpenBlockModal(block.id)}
                        aria-label={t.common.edit}
                        title={t.common.edit}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="kh-mini-btn pressable"
                        onClick={() => onDeleteBlock(block)}
                        aria-label={t.common.remove}
                        title={t.common.remove}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Shared vs Split by subgroup */}
                  <Segmented
                    value={block.splitBySubgroup ? 'SPLIT' : 'SHARED'}
                    onChange={(v) => toggleSplit(block, v === 'SPLIT')}
                    label={t.coach.plan.subgroupMode}
                    options={[
                      { value: 'SHARED', label: t.coach.plan.shared },
                      { value: 'SPLIT', label: t.coach.plan.splitBySubgroup },
                    ]}
                  />

                  {!block.splitBySubgroup ? (
                    <div className="space-y-2.5">
                      {block.kind === 'APPARATUS' ? (
                        <div className="flex flex-wrap gap-1.5">
                          {apparatusList.map((ap) => (
                            <button
                              key={ap}
                              type="button"
                              className="kh-chip pressable"
                              data-tone={ap}
                              aria-pressed={block.activity === ap}
                              aria-label={apparatusName(ap)}
                              title={apparatusName(ap)}
                              onClick={() => onUpdateBlock({ ...block, activity: ap })}
                            >
                              <ApparatusIcon apparatus={ap} size={15} />
                              <span>{code(ap)}</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            {prepCategories.map((cat) => (
                              <button
                                key={cat.id}
                                type="button"
                                className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                                data-tone={cat.tone}
                                aria-pressed={block.activity === cat.id}
                                onClick={() => onUpdateBlock({
                                  ...block,
                                  activity: cat.id,
                                  title: prepCategoryName(cat, lang),
                                })}
                              >
                                <PrepIcon id={cat.icon} size={13} /> {prepCategoryName(cat, lang)}
                              </button>
                            ))}
                          </div>
                          {orderedPrepPlans.length > 0 && (
                            <SearchSelectField
                              size="sm"
                              value={block.prepPlanId}
                              onChange={(id) => {
                                const plan = id ? orderedPrepPlans.find((p) => p.id === id) : undefined;
                                onUpdateBlock({
                                  ...block,
                                  prepPlanId: id,
                                  activity: plan ? plan.categoryId : block.activity,
                                  title: plan ? plan.name : block.title,
                                });
                              }}
                              placeholder={t.coach.plan.selectPrepPlan}
                              emptyOptionLabel={t.common.none}
                              ariaLabel={t.coach.schedule.linkedPrepPlan}
                              tone={tone}
                              options={prepPlanOptions}
                            />
                          )}
                        </div>
                      )}

                      <input
                        type="text"
                        className="kh-input !min-h-9 !text-xs"
                        value={block.notes ?? ''}
                        onChange={(e) => onUpdateBlock({ ...block, notes: e.target.value })}
                        placeholder={t.coach.plan.notesPlaceholder}
                      />

                      {(coachOptions.length > 0 || placeOptions.length > 0) && (
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {coachOptions.length > 0 && (
                            <Field label={t.coach.plan.coachOverride}>
                              <ChipChoice
                                compact
                                value={block.coachIdOverride}
                                onChange={(id) => onUpdateBlock({ ...block, coachIdOverride: id })}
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
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className={cn('grid gap-2', lanes.length > 1 && 'sm:grid-cols-2')}>
                        {lanes.map((lane) => {
                          const sub = lane.detail ?? { kind: 'APPARATUS' as const, activity: apparatusList[0] ?? 'FX' };
                          const laneTone = sub.kind === 'APPARATUS' ? sub.activity : (prepCatMap.get(sub.activity)?.tone ?? 'COND');
                          return (
                            <div key={lane.id} data-tone={laneTone} className="kh-tile space-y-2 p-2.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-extrabold" data-tone-ink>{lane.label}</span>
                                <div className="flex items-center gap-1">
                                  <Segmented
                                    value={sub.kind}
                                    onTile
                                    onChange={(k) =>
                                      updateSubgroupLane(block, lane.id, {
                                        kind: k,
                                        activity: k === 'APPARATUS' ? (apparatusList[0] ?? 'FX') : (prepCategories[0]?.id ?? 'conditioning'),
                                        prepPlanId: undefined,
                                      })
                                    }
                                    label={lane.label}
                                    className="!w-auto"
                                    options={[
                                      { value: 'APPARATUS', label: t.coach.schedule.apparatusShort },
                                      { value: 'PREP', label: t.coach.nav.prep },
                                    ]}
                                  />
                                  {group.subgroups.length === 0 && lanes.length > 2 && (
                                    <button
                                      type="button"
                                      className="kh-tile-btn pressable !size-7"
                                      aria-label={t.common.remove}
                                      title={t.common.remove}
                                      onClick={() => removeAdHocLane(block, lane.id)}
                                    >
                                      <X size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {sub.kind === 'APPARATUS' ? (
                                <div className="flex flex-wrap gap-1">
                                  {apparatusList.map((ap) => (
                                    <button
                                      key={ap}
                                      type="button"
                                      data-tone={ap}
                                      aria-pressed={sub.activity === ap}
                                      onClick={() => updateSubgroupLane(block, lane.id, { activity: ap })}
                                      className="kh-chip pressable !min-h-7 !px-2 !text-xs"
                                    >
                                      {code(ap)}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <SearchSelectField
                                  size="sm"
                                  value={sub.prepPlanId}
                                  onChange={(id) => {
                                    const plan = id ? orderedPrepPlans.find((p) => p.id === id) : undefined;
                                    updateSubgroupLane(block, lane.id, {
                                      prepPlanId: id,
                                      activity: plan ? plan.categoryId : sub.activity,
                                      title: plan?.name,
                                    });
                                  }}
                                  placeholder={t.coach.plan.selectPrepPlan}
                                  emptyOptionLabel={t.common.none}
                                  ariaLabel={t.coach.schedule.linkedPrepPlan}
                                  tone={laneTone}
                                  options={prepPlanOptions}
                                />
                              )}

                              <input
                                type="text"
                                className="kh-input !min-h-8 !text-xs"
                                value={sub.notes ?? ''}
                                onChange={(e) => updateSubgroupLane(block, lane.id, { notes: e.target.value })}
                                placeholder={t.coach.plan.notesPlaceholder}
                              />

                              {coachOptions.length > 0 && (
                                <Field label={t.coach.plan.coachOverride}>
                                  <ChipChoice
                                    compact
                                    value={sub.coachIdOverride}
                                    onChange={(id) => updateSubgroupLane(block, lane.id, { coachIdOverride: id })}
                                    label={t.coach.plan.coachOverride}
                                    options={coachOptions}
                                  />
                                </Field>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {group.subgroups.length === 0 && (
                        <button
                          type="button"
                          className="kh-btn pressable w-full"
                          data-size="sm"
                          onClick={() => addAdHocLane(block)}
                        >
                          <Plus size={14} /> {t.coach.schedule.addParallelLane}
                        </button>
                      )}
                    </div>
                  )}

                  {(nextBlockId && onNextBlock) ? (
                    <button
                      type="button"
                      className="kh-btn pressable w-full"
                      data-variant="tone"
                      data-tone={tone}
                      onClick={() => onNextBlock(nextBlockId)}
                    >
                      {t.common.next} <ArrowRight size={16} />
                    </button>
                  ) : onFinishDay ? (
                    <button
                      type="button"
                      className="kh-btn pressable w-full"
                      data-variant="solid"
                      onClick={onFinishDay}
                    >
                      {t.common.next} <ArrowRight size={16} />
                    </button>
                  ) : null}
                </div>
              </div>
            </Collapse>
          </div>
        );
      })}

      {durationBlock && (
        <DurationKeypadModal
          title={t.coach.schedule.durationLabel}
          initialMinutes={durationBlock.minutes}
          min={5}
          max={240}
          tone={blockTone(durationBlock)}
          onSave={(minutes) => onUpdateBlock({ ...durationBlock, minutes }, true)}
          onClose={() => setDurationBlockId(null)}
        />
      )}
    </div>
  );
}
