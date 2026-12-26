import {
  AlertTriangle, ArrowRight, ChevronDown, Clock, Columns2, GripVertical, Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { formatInjuryLabel } from '../../context/actions';
import { useApp } from '../../context/AppContext';
import { normalizeCoachSettings } from '../../context/appStorage';
import { prepCategoryName } from '../../data/prepCategories';
import type {
  Apparatus,
  CoachGroup,
  CoachInjury,
  CoachPerson,
  CoachPlannedBlock,
  CoachPlannedSession,
  PrepCategory,
  PrepPlan,
} from '../../types';
import { cn } from '../../utils/cn';
import {
  addSplitLane,
  createSplitBlock,
  getBlockSubgroupLanes,
  parseNoteLines,
  removeSplitLane,
  updateSplitLane,
} from '../../utils/coachScheduleSplit';
import { getCoachGroupPlanSuggestions } from '../../utils/coachPlanSuggestions';
import { normalizeCoachBlockItems, resolveCoachBlockItems } from '../../utils/planItems';
import { formatMinutes } from '../../utils/dates';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { ChipChoice, Field } from '../common/Controls';
import { PlanItemsEditor } from '../common/PlanItemsEditor';
import { PrepIcon } from '../common/PrepIcon';
import { SearchSelectField } from '../common/SearchSelectField';
import { DurationKeypadModal } from '../common/TimeKeypadModal';
import { CoachNoteLinesEditor } from './CoachNoteLinesEditor';
import { CoachPlanSplitEditor } from './CoachPlanSplitEditor';
import { AdvancedDisclosure } from './modals/CoachModalParts';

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
  disableSplit?: boolean;
  activeInjuries?: CoachInjury[];
  onToggleBlock: (blockId: string) => void;
  onUpdateBlock: (nextBlock: CoachPlannedBlock, recalculate?: boolean) => void;
  onDeleteBlock: (block: CoachPlannedBlock) => void;
  onReorder: (from: number, to: number) => void;
  onOpenBlockModal?: (blockId: string) => void;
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
  disableSplit = false,
  activeInjuries,
  onToggleBlock,
  onUpdateBlock,
  onDeleteBlock,
  onReorder,
  onNextBlock,
  onFinishDay,
  registerBlockEl,
}: CoachSessionBlocksProps) {
  const { state, mutate, t, lang, code, apparatusName } = useApp();
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(session.blocks.length, onReorder);
  const [durationBlockId, setDurationBlockId] = useState<string | null>(null);
  const [selectedLaneByBlock, setSelectedLaneByBlock] = useState<Record<string, string>>({});
  const [activityOpenByBlock, setActivityOpenByBlock] = useState<Record<string, boolean>>({});

  const coachSettings = normalizeCoachSettings(state.settings.coach);

  const saveLastSplitCount = (count: number) => {
    const normalized = Math.max(2, Math.round(count));
    mutate((s) => ({
      ...s,
      settings: {
        ...s.settings,
        coach: {
          ...normalizeCoachSettings(s.settings.coach),
          lastSplitCount: normalized,
        },
      },
    }));
  };

  const blockTone = (block: CoachPlannedBlock): string => {
    if (block.splitBySubgroup) return group.tone;
    if (block.kind === 'APPARATUS') return block.activity;
    return prepCatMap.get(block.activity)?.tone ?? 'COND';
  };

  const blockTitle = (block: CoachPlannedBlock): string => {
    if (block.kind === 'APPARATUS') return apparatusName(block.activity as Apparatus);
    const cat = prepCatMap.get(block.activity);
    return block.title || (cat ? prepCategoryName(cat, lang) : t.nav.prep);
  };

  const blockActivityLabel = (block: CoachPlannedBlock): string | null => {
    if (block.kind === 'APPARATUS') return apparatusName(block.activity as Apparatus);
    const cat = prepCatMap.get(block.activity);
    return cat ? prepCategoryName(cat, lang) : null;
  };

  const blockIcon = (block: CoachPlannedBlock, size = 18) => {
    if (block.kind === 'APPARATUS') return <ApparatusIcon apparatus={block.activity as Apparatus} size={size} />;
    return <PrepIcon id={prepCatMap.get(block.activity)?.icon ?? 'DUMBBELL'} size={size} />;
  };

  const blockSubtitle = (block: CoachPlannedBlock): string => {
    const parts = [`${block.startTime}–${block.endTime} · ${formatMinutes(block.minutes, t.common.min)}`];
    const coach = block.coachIdOverride ? personMap.get(block.coachIdOverride) : undefined;
    if (coach) parts.push(coach.name);
    if (!block.splitBySubgroup) {
      const noteLines = parseNoteLines(block.notes);
      if (noteLines.length > 0) parts.push(noteLines.join(' · '));
    }
    return parts.join(' · ');
  };

  if (!session.blocks.length) {
    return null;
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
        const dayIndex = allBlockIdsInDay.indexOf(block.id);
        const nextBlockId = dayIndex >= 0 && dayIndex < allBlockIdsInDay.length - 1 ? allBlockIdsInDay[dayIndex + 1] : undefined;

        const nextAction = (nextBlockId && onNextBlock) ? (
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
        ) : null;

        const setRefs = (el: HTMLDivElement | null) => {
          registerRow(index)(el);
          registerBlockEl?.(block.id)(el);
        };

        if (block.splitBySubgroup) {
          const lanes = getBlockSubgroupLanes(block, group);
          const selectedLaneId = selectedLaneByBlock[block.id] ?? lanes[0]?.id ?? null;
          const activeLaneIdx = lanes.findIndex((l) => l.id === selectedLaneId);
          const nextLane = activeLaneIdx >= 0 && activeLaneIdx < lanes.length - 1 ? lanes[activeLaneIdx + 1] : undefined;
          const activeLane = activeLaneIdx >= 0 ? lanes[activeLaneIdx] : undefined;
          const activeLaneTone = activeLane?.detail
            ? (activeLane.detail.kind === 'APPARATUS'
              ? activeLane.detail.activity
              : (prepCatMap.get(activeLane.detail.activity)?.tone ?? 'COND'))
            : (block.kind === 'APPARATUS' ? block.activity : (prepCatMap.get(block.activity)?.tone ?? 'COND'));
          const splitNextAction = nextLane ? (
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="tone"
              data-tone={activeLaneTone}
              onClick={() => setSelectedLaneByBlock((prev) => ({ ...prev, [block.id]: nextLane.id }))}
            >
              {t.common.next} <ArrowRight size={16} />
            </button>
          ) : null;

          return (
            <div
              key={block.id}
              ref={setRefs}
              {...getRowDragProps(index)}
              className={cn('transition-shadow', dragging && 'rounded-2xl shadow-lg ring-2 ring-tone-border')}
            >
              <CoachPlanSplitEditor
                group={group}
                block={block}
                open={open}
                selectedLaneId={selectedLaneId}
                apparatusList={apparatusList}
                prepCategories={prepCategories}
                prepCatMap={prepCatMap}
                orderedPrepPlans={orderedPrepPlans}
                coachOptions={coachOptions}
                placeOptions={placeOptions}
                dragHandleProps={getHandleProps(index)}
                onSelectLane={(laneId) => {
                  setSelectedLaneByBlock((prev) => ({ ...prev, [block.id]: laneId }));
                  if (!open) onToggleBlock(block.id);
                }}
                onCollapse={() => onToggleBlock(block.id)}
                onOpenDuration={() => setDurationBlockId(block.id)}
                onAddLane={() => {
                  const currentLane = lanes.find((l) => l.id === selectedLaneId) ?? lanes[0];
                  const res = addSplitLane(block, group, currentLane?.detail);
                  saveLastSplitCount(res.laneCount);
                  setSelectedLaneByBlock((prev) => ({ ...prev, [block.id]: res.laneId }));
                  onUpdateBlock(res.block);
                }}
                onUpdateLane={(laneId, patch) => onUpdateBlock(updateSplitLane(block, laneId, patch))}
                onDeleteLane={(laneId) => {
                  const prevBlock = block;
                  const res = removeSplitLane(block, group, laneId);
                  if (res.remainingCount >= 2) {
                    saveLastSplitCount(res.remainingCount);
                    const nextLanes = getBlockSubgroupLanes(res.block, group);
                    setSelectedLaneByBlock((prev) => ({ ...prev, [block.id]: nextLanes[0]?.id ?? '' }));
                  }
                  onUpdateBlock(res.block);
                  offerRemovalUndo(() => onUpdateBlock(prevBlock), { label: t.common.deleted });
                }}
                onUpdateBlock={(next) => onUpdateBlock(next)}
                onDeleteBlock={() => onDeleteBlock(block)}
                onNextLane={nextLane ? () => setSelectedLaneByBlock((prev) => ({ ...prev, [block.id]: nextLane.id })) : undefined}
                nextAction={splitNextAction ?? nextAction}
              />
            </div>
          );
        }

        const title = blockTitle(block);
        const activityLabel = blockActivityLabel(block);
        const activityOpen = Boolean(activityOpenByBlock[block.id]);
        const matchingInjuries =
          block.kind === 'APPARATUS' && activeInjuries?.length
            ? activeInjuries.filter((inj) => inj.restrictedApparatus.includes(block.activity as Apparatus))
            : [];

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
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="break-words whitespace-normal text-[0.9375rem] font-extrabold leading-tight" data-tone-ink>{title}</span>
                    {matchingInjuries.map((inj) => (
                      <span
                        key={inj.id}
                        className="kh-tag !py-0 text-[10px]"
                        data-tone="FAIL"
                        data-injury-restriction={inj.id}
                      >
                        <AlertTriangle size={10} />
                        <span>{formatInjuryLabel(inj, t.areas) || t.coach.plan.injuryRestricted}</span>
                      </span>
                    ))}
                  </span>
                  <span className="mt-0.5 block truncate text-xs font-semibold opacity-80">{blockSubtitle(block)}</span>
                </span>
              </button>
              <span
                aria-hidden="true"
                className="kh-tile-btn pressable !size-8 cursor-pointer"
                onClick={() => onToggleBlock(block.id)}
              >
                <ChevronDown size={15} className={cn('opacity-55 transition-transform duration-200', open && 'rotate-180')} />
              </span>
            </div>

            <Collapse open={open}>
              <div className="px-2.5 pb-2.5">
                <div className="kh-inner space-y-3 p-3">
                  {/* Top row: Duration tap button, Split button, Trash2 instant delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      className="kh-btn pressable tabular-nums"
                      data-size="sm"
                      onClick={() => setDurationBlockId(block.id)}
                      aria-label={`${title} ${t.coach.schedule.durationLabel}`}
                      title={t.coach.schedule.durationLabel}
                    >
                      <Clock size={14} /> {formatMinutes(block.minutes, t.common.min)}
                    </button>
                    <div className="flex items-center gap-1.5">
                      {!disableSplit && (
                        <button
                          type="button"
                          className="kh-btn pressable"
                          data-size="sm"
                          onClick={() => {
                            const targetCount = coachSettings.lastSplitCount ?? Math.max(2, group.subgroups.length);
                            const split = createSplitBlock(block, group, targetCount);
                            const firstLaneId = getBlockSubgroupLanes(split, group)[0]?.id;
                            if (firstLaneId) {
                              setSelectedLaneByBlock((prev) => ({ ...prev, [block.id]: firstLaneId }));
                            }
                            onUpdateBlock(split);
                          }}
                        >
                          <Columns2 size={14} /> {t.coach.plan.splitBlock}
                        </button>
                      )}
                      <button
                        type="button"
                        className="kh-mini-btn pressable"
                        onClick={() => onDeleteBlock(block)}
                        aria-label={t.common.delete}
                        title={t.common.delete}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Collapsible Change activity */}
                  <div className="overflow-hidden rounded-2xl border border-line bg-card/70">
                    <button
                      type="button"
                      aria-expanded={activityOpen}
                      onClick={() => setActivityOpenByBlock((prev) => ({ ...prev, [block.id]: !prev[block.id] }))}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-hover"
                    >
                      <span className="flex min-w-0 items-center gap-2" data-tone={tone}>
                        <span data-tone-ink>{blockIcon(block, 16)}</span>
                        {activityLabel ? (
                          <>
                            <span className="truncate text-xs font-extrabold">{activityLabel}</span>
                            <span className="text-[11px] font-semibold text-muted">· {t.coach.plan.changeActivity}</span>
                          </>
                        ) : (
                          <span className="truncate text-xs font-extrabold">{t.coach.plan.changeActivity}</span>
                        )}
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
                              const active = block.kind === 'APPARATUS' && block.activity === ap;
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
                                      block.items !== undefined
                                        ? normalizeCoachBlockItems(block.items, ap)
                                        : { items: undefined, notes: block.notes };
                                    onUpdateBlock({
                                      ...block,
                                      kind: 'APPARATUS',
                                      activity: ap,
                                      prepPlanId: undefined,
                                      title: undefined,
                                      items: normalized.items,
                                      notes: normalized.notes,
                                    });
                                    setActivityOpenByBlock((prev) => ({ ...prev, [block.id]: false }));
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
                              const active = block.kind === 'PREP' && block.activity === cat.id;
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
                                    onUpdateBlock({
                                      ...block,
                                      kind: 'PREP',
                                      activity: cat.id,
                                      title: label,
                                      prepPlanId: undefined,
                                      items: undefined,
                                    });
                                    setActivityOpenByBlock((prev) => ({ ...prev, [block.id]: false }));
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

                  {block.kind === 'PREP' && orderedPrepPlans.length > 0 && (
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

                  {block.kind === 'APPARATUS' ? (
                    <PlanItemsEditor
                      items={resolveCoachBlockItems(block.items, block.notes)}
                      apparatus={block.activity as Apparatus}
                      tone={block.activity}
                      label={t.coach.plan.planItemsLabel}
                      suggestionsByKind={{
                        ROUTINE: getCoachGroupPlanSuggestions(state, group.id, 'ROUTINE', block.activity),
                        SKILL: getCoachGroupPlanSuggestions(state, group.id, 'SKILL', block.activity),
                        NOTE: getCoachGroupPlanSuggestions(state, group.id, 'NOTE', block.activity),
                      }}
                      onChange={(nextItems) => {
                        const normalized = normalizeCoachBlockItems(nextItems, block.activity);
                        onUpdateBlock({ ...block, items: normalized.items, notes: normalized.notes });
                      }}
                    />
                  ) : (
                    <CoachNoteLinesEditor
                      notes={block.notes}
                      onChange={(notes) => onUpdateBlock({ ...block, notes, items: undefined })}
                      label={t.coach.plan.exercisesNotesLabel}
                    />
                  )}

                  {(coachOptions.length > 0 || placeOptions.length > 0) && (
                    <AdvancedDisclosure label={t.common.advancedOptions}>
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
                    </AdvancedDisclosure>
                  )}

                  {nextAction}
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
