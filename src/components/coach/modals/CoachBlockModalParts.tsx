import { Clock, Columns2, Plus, X } from 'lucide-react';
import type { JSX } from 'react';
import { useApp } from '../../../context/AppContext';
import { apparatusForCoachDiscipline } from '../../../data/apparatus';
import { prepCategoryName } from '../../../data/prepCategories';
import type {
  Apparatus,
  CoachGroup,
  CoachPerson,
  CoachPlace,
  CoachPlannedBlock,
  CoachSubgroupBlockDetail,
  PrepCategory,
  PrepPlan,
} from '../../../types';
import { cn } from '../../../utils/cn';
import { getCoachGroupPlanSuggestions } from '../../../utils/coachPlanSuggestions';
import { parseTimeMinutes, type resolveEffectiveGroupDay } from '../../../utils/coachSchedule';
import { formatMinutes } from '../../../utils/dates';
import { normalizeCoachBlockItems, resolveCoachBlockItems } from '../../../utils/planItems';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { ChipChoice, Field, Segmented } from '../../common/Controls';
import { TimePickerField } from '../../common/DateTimeFields';
import { PlanItemsEditor } from '../../common/PlanItemsEditor';
import { PrepIcon } from '../../common/PrepIcon';
import { SearchSelectField } from '../../common/SearchSelectField';
import { CoachNoteLinesEditor } from '../CoachNoteLinesEditor';
import { AdvancedDisclosure } from './CoachModalParts';

export function computeChainedStartTime(
  resolvedDay: ReturnType<typeof resolveEffectiveGroupDay> | null,
  sessionId: string | undefined,
  defaultStartTime: string | undefined,
  groupStartTime: string | undefined,
  existingStartTime?: string,
): string {
  if (existingStartTime) return existingStartTime;
  if (defaultStartTime) return defaultStartTime;
  if (resolvedDay && !resolvedDay.isRest) {
    const sessions = sessionId ? resolvedDay.sessions.filter((s) => s.id === sessionId) : resolvedDay.sessions;
    const allBlocks = sessions.flatMap((s) => s.blocks);
    if (allBlocks.length > 0) {
      return allBlocks.reduce((latest, b) => (parseTimeMinutes(b.endTime) > parseTimeMinutes(latest.endTime) ? b : latest)).endTime;
    }
  }
  return groupStartTime ?? '16:00';
}

export function buildInitialBySubgroup(
  group: CoachGroup | undefined,
  existingBlock?: CoachPlannedBlock,
): Record<string, CoachSubgroupBlockDetail> {
  const out: Record<string, CoachSubgroupBlockDetail> = {};
  const aps = group ? apparatusForCoachDiscipline(group.discipline) : (['FX', 'PH'] as Apparatus[]);
  if (group && group.subgroups.length > 0) {
    group.subgroups.forEach((sg, idx) => {
      const prev = existingBlock?.bySubgroup?.[sg.id];
      out[sg.id] = prev ? { ...prev } : { kind: 'APPARATUS', activity: aps[idx % aps.length] ?? 'FX' };
    });
  } else if (existingBlock?.bySubgroup && Object.keys(existingBlock.bySubgroup).length > 0) {
    for (const [k, v] of Object.entries(existingBlock.bySubgroup)) {
      out[k] = { ...v };
    }
  } else {
    out['1'] = { kind: 'APPARATUS', activity: aps[0] ?? 'FX' };
    out['2'] = { kind: 'APPARATUS', activity: aps[1 % aps.length] ?? 'PH' };
  }
  return out;
}

export type ActivityKind = 'APPARATUS' | 'PREP';

export interface BatchTileChoice {
  key: string;
  kind: ActivityKind;
  activity: string;
  tone: string;
}

export interface QueuedBlockPreviewItem {
  tile: BatchTileChoice;
  startTime: string;
  endTime: string;
  cat: PrepCategory | undefined;
  label: string;
}

export interface ParallelLaneEntry {
  id: string;
  label: string;
  short: string;
  isPermanent: boolean;
  detail: CoachSubgroupBlockDetail;
}

export function ActivitySectionPicker({
  section,
  onSectionChange,
  sectionLabel,
  apparatusLabel,
  prepLabel,
  apparatusOptions,
  prepCategories,
  orderedPrepPlans,
  prepPlanId,
  onPrepPlanChange,
  prepPlanLabel,
  noneLabel,
  lang,
  code,
  selectedKind,
  selectedActivity,
  onSelectSingle,
  selectedTiles,
  onToggleBatchTile,
  compact,
}: {
  section: ActivityKind;
  onSectionChange: (next: ActivityKind) => void;
  sectionLabel: string;
  apparatusLabel: string;
  prepLabel: string;
  apparatusOptions: Apparatus[];
  prepCategories: PrepCategory[];
  orderedPrepPlans: PrepPlan[];
  prepPlanId: string;
  onPrepPlanChange: (id: string) => void;
  prepPlanLabel: string;
  noneLabel: string;
  lang: Parameters<typeof prepCategoryName>[1];
  code: (ap: Apparatus) => string;
  selectedKind?: ActivityKind;
  selectedActivity?: string;
  onSelectSingle?: (kind: ActivityKind, activity: string) => void;
  selectedTiles?: BatchTileChoice[];
  onToggleBatchTile?: (tile: BatchTileChoice) => void;
  compact?: boolean;
}): JSX.Element {
  const { apparatusName } = useApp();
  const iconSize = 18;

  return (
    <div className="space-y-2.5">
      <Segmented
        value={section}
        onChange={onSectionChange}
        label={sectionLabel}
        options={[
          { value: 'APPARATUS', label: apparatusLabel },
          { value: 'PREP', label: prepLabel },
        ]}
      />

      {section === 'APPARATUS' ? (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {apparatusOptions.map((ap) => {
            const batchIdx = selectedTiles ? selectedTiles.findIndex((x) => x.key === `APP:${ap}`) : -1;
            const isSelected = selectedTiles ? batchIdx >= 0 : selectedKind === 'APPARATUS' && selectedActivity === ap;
            const label = apparatusName(ap);
            return (
              <button
                key={ap}
                type="button"
                data-tone={isSelected ? ap : undefined}
                aria-pressed={isSelected}
                aria-label={label}
                title={label}
                onClick={() => (onToggleBatchTile
                  ? onToggleBatchTile({ key: `APP:${ap}`, kind: 'APPARATUS', activity: ap, tone: ap })
                  : onSelectSingle?.('APPARATUS', ap))}
                className={cn(
                  'pressable relative flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                  compact ? 'min-h-[3.75rem] p-1.5' : 'min-h-[4.25rem]',
                  isSelected
                    ? 'border-tone-border bg-tone text-tone-ink'
                    : 'border-line bg-inset text-muted hover:bg-hover',
                )}
              >
                {batchIdx >= 0 && (
                  <span className="absolute right-1 top-1 min-w-4 rounded-full bg-tone-accent px-1 text-[10px] font-extrabold leading-4 text-on-ink tabular-nums">
                    {batchIdx + 1}
                  </span>
                )}
                <span data-tone-ink={isSelected ? '' : undefined}><ApparatusIcon apparatus={ap} size={iconSize} /></span>
                <span
                  className="line-clamp-1 text-[11px] font-extrabold leading-tight"
                  data-tone-ink={isSelected ? '' : undefined}
                >
                  {code(ap)}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {prepCategories.map((cat) => {
              const batchIdx = selectedTiles ? selectedTiles.findIndex((x) => x.key === `PREP:${cat.id}`) : -1;
              const isSelected = selectedTiles ? batchIdx >= 0 : selectedKind === 'PREP' && selectedActivity === cat.id;
              const label = prepCategoryName(cat, lang);
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-tone={isSelected ? cat.tone : undefined}
                  aria-pressed={isSelected}
                  aria-label={label}
                  title={label}
                  onClick={() => (onToggleBatchTile
                    ? onToggleBatchTile({ key: `PREP:${cat.id}`, kind: 'PREP', activity: cat.id, tone: cat.tone })
                    : onSelectSingle?.('PREP', cat.id))}
                  className={cn(
                    'pressable relative flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                    compact ? 'min-h-[3.75rem] p-1.5' : 'min-h-[4.25rem]',
                    isSelected
                      ? 'border-tone-border bg-tone text-tone-ink'
                      : 'border-line bg-inset text-muted hover:bg-hover',
                  )}
                >
                  {batchIdx >= 0 && (
                    <span className="absolute right-1 top-1 min-w-4 rounded-full bg-tone-accent px-1 text-[10px] font-extrabold leading-4 text-on-ink tabular-nums">
                      {batchIdx + 1}
                    </span>
                  )}
                  <span data-tone-ink={isSelected ? '' : undefined}><PrepIcon id={cat.icon} size={iconSize} /></span>
                  <span
                    className="line-clamp-2 text-[11px] font-extrabold leading-tight"
                    data-tone-ink={isSelected ? '' : undefined}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          {orderedPrepPlans.length > 0 && (
            <Field label={prepPlanLabel}>
              <SearchSelectField
                inlineSearch
                size={compact ? 'sm' : undefined}
                value={prepPlanId || undefined}
                onChange={(id) => onPrepPlanChange(id ?? '')}
                placeholder={prepPlanLabel}
                emptyOptionLabel={noneLabel}
                ariaLabel={prepPlanLabel}
                options={orderedPrepPlans.map((plan) => ({ id: plan.id, label: plan.name }))}
              />
            </Field>
          )}
        </div>
      )}
    </div>
  );
}

export function QueuedBlocksPreview({ items, title, onRemove }: {
  items: QueuedBlockPreviewItem[];
  title: string;
  onRemove: (tile: BatchTileChoice) => void;
}): JSX.Element {
  const { t } = useApp();

  return (
    <div className="kh-inner space-y-1.5 p-2.5">
      <div className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">{title}</div>
      <div className="space-y-1">
        {items.map(({ tile, startTime: st, endTime: et, cat, label }, idx) => (
          <div key={tile.key} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-card px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="w-4 text-center text-[11px] font-extrabold tabular-nums text-muted">{idx + 1}</span>
              <span className="flex-none" data-tone={tile.tone} data-tone-ink>
                {tile.kind === 'APPARATUS' ? <ApparatusIcon apparatus={tile.activity as Apparatus} size={14} /> : cat ? <PrepIcon id={cat.icon} size={14} /> : null}
              </span>
              <span className="truncate text-xs font-extrabold text-ink">{label}</span>
            </div>
            <div className="flex flex-none items-center gap-2">
              <span className="text-[11px] font-bold tabular-nums text-muted">
                {st}–{et}
              </span>
              <button
                type="button"
                className="kh-mini-btn pressable !size-6"
                aria-label={t.common.remove}
                title={t.common.remove}
                onClick={() => onRemove(tile)}
              >
                <X size={12} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ParallelLanesEditor({
  laneEntries,
  groupId,
  groupTone,
  canAddLane,
  apparatusOptions,
  prepCategories,
  orderedPrepPlans,
  onUpdateLane,
  onAddLane,
  onRemoveLane,
}: {
  laneEntries: ParallelLaneEntry[];
  groupId: string;
  groupTone: string;
  canAddLane: boolean;
  apparatusOptions: Apparatus[];
  prepCategories: PrepCategory[];
  orderedPrepPlans: PrepPlan[];
  onUpdateLane: (laneId: string, next: CoachSubgroupBlockDetail) => void;
  onAddLane: () => void;
  onRemoveLane: (laneId: string) => void;
}): JSX.Element {
  const { state, t, lang, code } = useApp();

  return (
    <div className="space-y-2.5">
      {laneEntries.map((lane) => {
        const detail = lane.detail;
        return (
          <div key={lane.id} className="kh-inner space-y-2.5 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="kh-tag" data-tone={groupTone}>
                {lane.isPermanent ? lane.label : `${t.coach.schedule.parallelLane} ${lane.label}`}
              </span>
              {!lane.isPermanent && laneEntries.length > 2 && (
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-7"
                  aria-label={t.common.remove}
                  title={t.common.remove}
                  onClick={() => onRemoveLane(lane.id)}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <ActivitySectionPicker
              compact
              section={detail.kind}
              onSectionChange={(nextKind) =>
                onUpdateLane(lane.id, {
                  ...detail,
                  kind: nextKind,
                  activity:
                    nextKind === 'APPARATUS'
                      ? apparatusOptions[0] ?? 'FX'
                      : prepCategories[0]?.id ?? 'conditioning',
                })
              }
              sectionLabel={lane.label}
              apparatusLabel={t.common.apparatus}
              prepLabel={t.nav.prep}
              apparatusOptions={apparatusOptions}
              prepCategories={prepCategories}
              orderedPrepPlans={orderedPrepPlans}
              prepPlanId={detail.prepPlanId ?? ''}
              onPrepPlanChange={(id) =>
                onUpdateLane(lane.id, { ...detail, prepPlanId: id || undefined })
              }
              prepPlanLabel={t.coach.schedule.linkPrepPlan}
              noneLabel={t.common.none}
              lang={lang}
              code={code}
              selectedKind={detail.kind}
              selectedActivity={detail.activity}
              onSelectSingle={(nextKind, nextActivity) =>
                onUpdateLane(lane.id, { ...detail, kind: nextKind, activity: nextActivity })
              }
            />

            {detail.kind === 'APPARATUS' ? (
              <PlanItemsEditor
                items={resolveCoachBlockItems(detail.items, detail.notes)}
                apparatus={detail.activity as Apparatus}
                tone={detail.activity}
                label={t.coach.plan.planItemsLabel}
                suggestionsByKind={
                  groupId
                    ? {
                        ROUTINE: getCoachGroupPlanSuggestions(state, groupId, 'ROUTINE', detail.activity),
                        SKILL: getCoachGroupPlanSuggestions(state, groupId, 'SKILL', detail.activity),
                        NOTE: getCoachGroupPlanSuggestions(state, groupId, 'NOTE', detail.activity),
                      }
                    : undefined
                }
                onChange={(nextItems) => {
                  const normalized = normalizeCoachBlockItems(nextItems, detail.activity);
                  onUpdateLane(lane.id, { ...detail, items: normalized.items, notes: normalized.notes });
                }}
              />
            ) : (
              <CoachNoteLinesEditor
                notes={detail.notes}
                onChange={(next) => onUpdateLane(lane.id, { ...detail, notes: next, items: undefined })}
                label={t.coach.plan.exercisesNotesLabel}
              />
            )}
          </div>
        );
      })}

      {canAddLane && (
        <button type="button" className="kh-btn pressable w-full" data-size="sm" onClick={onAddLane}>
          <Plus size={14} /> {t.coach.schedule.addParallelLane}
        </button>
      )}
    </div>
  );
}

export function CoachBlockTimingCard({
  startTime,
  endTime,
  durationMinutes,
  splitBySubgroup,
  hideSplit = false,
  tone,
  onStartTimeChange,
  onEndTimeChange,
  onOpenDurationKeypad,
  onToggleSplit,
}: {
  startTime: string;
  endTime: string;
  durationMinutes: number;
  splitBySubgroup: boolean;
  hideSplit?: boolean;
  tone: string;
  onStartTimeChange: (hhmm: string) => void;
  onEndTimeChange: (hhmm: string) => void;
  onOpenDurationKeypad: () => void;
  onToggleSplit: () => void;
}): JSX.Element {
  const { t } = useApp();

  return (
    <div className="kh-inner space-y-2.5 p-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label={t.coach.schedule.startTime}>
          <TimePickerField value={startTime} onChange={onStartTimeChange} label={t.coach.schedule.startTime} tone={tone} />
        </Field>
        <Field label={t.coach.schedule.endTime}>
          <TimePickerField value={endTime} onChange={onEndTimeChange} label={t.coach.schedule.endTime} tone={tone} />
        </Field>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <Field label={t.coach.schedule.durationLabel}>
          <button
            type="button"
            onClick={onOpenDurationKeypad}
            aria-label={`${t.coach.schedule.durationLabel}: ${formatMinutes(durationMinutes)}`}
            className="kh-input pressable flex items-center justify-between gap-2 font-extrabold tabular-nums !min-h-10"
          >
            <span>{formatMinutes(durationMinutes)}</span>
            <Clock size={15} className="text-muted" aria-hidden="true" />
          </button>
        </Field>

        {!hideSplit && (
          <button
            type="button"
            aria-pressed={splitBySubgroup}
            onClick={onToggleSplit}
            className="kh-chip pressable !min-h-9 !px-3"
            data-tone={tone}
            title={t.coach.schedule.splitBySubgroup}
          >
            <Columns2 size={15} />
            <span className="text-xs font-extrabold">{t.coach.schedule.splitBySubgroup}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function CoachBlockAdvancedSection({
  places,
  people,
  groupTone,
  placeId,
  coachIdOverride,
  isEditMode,
  notes,
  title,
  onPlaceChange,
  onCoachChange,
  onNotesChange,
  onTitleChange,
}: {
  places: CoachPlace[];
  people: CoachPerson[];
  groupTone: string;
  placeId: string;
  coachIdOverride: string;
  isEditMode: boolean;
  notes: string;
  title: string;
  onPlaceChange: (val: string) => void;
  onCoachChange: (val: string) => void;
  onNotesChange: (val: string) => void;
  onTitleChange: (val: string) => void;
}): JSX.Element {
  const { t } = useApp();

  return (
    <AdvancedDisclosure label={t.common.advancedOptions}>
      {places.length > 0 && (
        <Field label={t.coach.groups.defaultPlace}>
          <ChipChoice
            compact
            label={t.coach.groups.defaultPlace}
            value={placeId || undefined}
            onChange={(val) => onPlaceChange(val ?? '')}
            options={places.map((p) => ({ value: p.id, label: p.name, tone: p.tone ?? groupTone }))}
          />
        </Field>
      )}

      {people.length > 0 && (
        <Field label={t.coach.schedule.coachOverride}>
          <ChipChoice
            compact
            label={t.coach.schedule.coachOverride}
            value={coachIdOverride || undefined}
            onChange={(val) => onCoachChange(val ?? '')}
            options={people.map((p) => ({ value: p.id, label: p.name, tone: p.tone }))}
          />
        </Field>
      )}

      {!isEditMode && (
        <CoachNoteLinesEditor
          notes={notes}
          onChange={(next) => onNotesChange(next ?? '')}
          label={t.coach.plan.exercisesNotesLabel}
        />
      )}

      {isEditMode && (
        <Field label={t.common.name}>
          <input
            type="text"
            className="kh-input"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder={t.common.optional}
          />
        </Field>
      )}
    </AdvancedDisclosure>
  );
}
