import { useMemo, type ReactElement } from 'react';
import { useApp } from '../../../context/AppContext';
import { ALL_APPARATUS } from '../../../data/apparatus';
import { prepCategoryName } from '../../../data/prepCategories';
import type {
  Apparatus, CoachPlannedBlock, Language, PrepCategory, PrepPlan,
  SharedPlanBundle, SharedPlanDay, SharedPlanEntityMapping, SharedPlanImportDefaults,
} from '../../../types';
import { formatMinutes } from '../../../utils/dates';
import { computePrepDurationMinutes } from '../../../utils/prep';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { Segmented, Switch, SwitchRow } from '../../common/Controls';
import { PrepIcon } from '../../common/PrepIcon';
import { AdvancedDisclosure } from './CoachModalParts';

const APPARATUS_SET = new Set<string>(ALL_APPARATUS);

function parseNoteLines(notes?: string): string[] {
  return notes ? notes.split('\n').map((line) => line.trim()).filter(Boolean) : [];
}

function resolveActivityMeta(
  kind: 'APPARATUS' | 'PREP',
  activity: string,
  prepCatMap: Map<string, PrepCategory>,
  apparatusName: (ap: Apparatus) => string,
  lang: Language,
): { label: string; tone?: string; apparatus?: Apparatus; category?: PrepCategory } {
  if (kind === 'APPARATUS' && APPARATUS_SET.has(activity)) {
    const ap = activity as Apparatus;
    return { label: apparatusName(ap), tone: ap, apparatus: ap };
  }
  const cat = prepCatMap.get(activity);
  return cat ? { label: prepCategoryName(cat, lang), tone: cat.tone, category: cat } : { label: activity };
}

function RotationEntryContent({
  kind, activity, title, notes, prepPlanId, inlinePrepPlan, leading,
  prepCatMap, prepPlanMap, apparatusName, lang, minLabel,
}: {
  kind: 'APPARATUS' | 'PREP';
  activity: string;
  title?: string;
  notes?: string;
  prepPlanId?: string;
  inlinePrepPlan?: PrepPlan;
  leading: ReactElement;
  prepCatMap: Map<string, PrepCategory>;
  prepPlanMap: Map<string, PrepPlan>;
  apparatusName: (ap: Apparatus) => string;
  lang: Language;
  minLabel: string;
}): ReactElement {
  const meta = resolveActivityMeta(kind, activity, prepCatMap, apparatusName, lang);
  const noteLines = parseNoteLines(notes);
  const plan = (prepPlanId ? prepPlanMap.get(prepPlanId) : undefined) ?? inlinePrepPlan;
  const planCat = plan ? prepCatMap.get(plan.categoryId) : undefined;
  const planDur = plan ? computePrepDurationMinutes(plan) : 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {leading}
        <span
          className="kh-tag inline-flex items-center gap-1 !px-1.5 !py-0.5 !text-[11px] font-bold"
          data-tone={meta.tone}
        >
          {meta.apparatus && <ApparatusIcon apparatus={meta.apparatus} size={12} />}
          {meta.category && <PrepIcon id={meta.category.icon} size={12} />}
          <span>{meta.label}</span>
        </span>
        {title && <span className="text-xs font-bold text-ink">{title}</span>}
        {plan && (
          <span
            className="kh-tag inline-flex max-w-full items-center gap-1 !px-2 !py-0.5 !text-[11px] font-bold"
            data-tone={planCat?.tone}
          >
            {planCat && <PrepIcon id={planCat.icon} size={12} />}
            <span className="truncate">{plan.name}</span>
            {planDur > 0 && (
              <span className="shrink-0 opacity-75 tabular-nums">· {formatMinutes(planDur, minLabel)}</span>
            )}
          </span>
        )}
      </div>
      {noteLines.length > 0 && (
        <div className="space-y-0.5 pl-1">
          {noteLines.map((line, i) => (
            <div key={i} className="text-[11px] leading-snug text-muted">{line}</div>
          ))}
        </div>
      )}
    </>
  );
}

export function SharedPlanDayRotations({
  day, bundle, prepCatMap, prepPlanMap, apparatusName, lang, restLabel, minLabel,
}: {
  day: SharedPlanDay;
  bundle: SharedPlanBundle;
  prepCatMap: Map<string, PrepCategory>;
  prepPlanMap: Map<string, PrepPlan>;
  apparatusName: (ap: Apparatus) => string;
  lang: Language;
  restLabel: string;
  minLabel: string;
}): ReactElement {
  const subgroupMap = useMemo(
    () => new Map(bundle.group.subgroups.map((s) => [s.id, s])),
    [bundle.group.subgroups],
  );

  if (day.isRest) {
    return <div className="text-xs font-semibold text-muted">{restLabel}</div>;
  }

  const shared = { prepCatMap, prepPlanMap, apparatusName, lang, minLabel };

  const renderBlock = (block: CoachPlannedBlock) => {
    const lanes = block.bySubgroup
      ? Object.entries(block.bySubgroup).filter(([, lane]) => lane !== undefined)
      : [];

    if (lanes.length > 0) {
      return (
        <div key={block.id} className="space-y-1.5 rounded-xl bg-inset/70 p-2">
          <div className="text-[11px] font-bold tabular-nums text-muted">
            {block.startTime}–{block.endTime}
          </div>
          <div className="space-y-1.5">
            {lanes.map(([key, lane], idx) => {
              if (!lane) return null;
              const sub = subgroupMap.get(key);
              const label = lane.laneName || sub?.short || sub?.name || `#${idx + 1}`;
              return (
                <div key={key} className="space-y-1 rounded-lg bg-card/80 px-2 py-1.5">
                  <RotationEntryContent
                    {...shared}
                    kind={lane.kind}
                    activity={lane.activity}
                    title={lane.title}
                    notes={lane.notes}
                    prepPlanId={lane.prepPlanId}
                    inlinePrepPlan={lane.inlinePrepPlan}
                    leading={<span className="text-[10px] font-extrabold uppercase text-muted">{label}</span>}
                  />
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    return (
      <div key={block.id} className="space-y-1 rounded-xl bg-inset/70 px-2.5 py-2">
        <RotationEntryContent
          {...shared}
          kind={block.kind}
          activity={block.activity}
          title={block.title}
          notes={block.notes}
          prepPlanId={block.prepPlanId}
          inlinePrepPlan={block.inlinePrepPlan}
          leading={<span className="text-[11px] font-bold tabular-nums text-muted">{block.startTime}–{block.endTime}</span>}
        />
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {day.sessions.map((session) => (
        <div key={session.id} className="space-y-1.5">
          {day.sessions.length > 1 && session.name && (
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{session.name}</div>
          )}
          {session.blocks.map(renderBlock)}
        </div>
      ))}
    </div>
  );
}

function EntityMappingRow({
  name, mapping, options, importAsNewLabel, ignoreLabel, tone, onChange,
}: {
  name: string;
  mapping: SharedPlanEntityMapping;
  options: Array<{ id: string; name: string }>;
  importAsNewLabel: string;
  ignoreLabel: string;
  tone?: string;
  onChange: (next: SharedPlanEntityMapping) => void;
}): ReactElement {
  const chipClass = 'kh-chip pressable !min-h-8 !px-2.5 !text-xs font-bold';
  return (
    <div className="space-y-1.5 rounded-xl bg-card/70 px-2.5 py-2">
      <div className="truncate text-xs font-extrabold text-ink">{name}</div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={name}>
        <button
          type="button"
          className={chipClass}
          data-tone={mapping.mode === 'NEW' ? tone : undefined}
          aria-pressed={mapping.mode === 'NEW'}
          onClick={() => onChange({ mode: 'NEW' })}
        >
          {importAsNewLabel}
        </button>
        {options.map((opt) => {
          const active = mapping.mode === 'EXISTING' && mapping.id === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              className={chipClass}
              data-tone={active ? tone : undefined}
              aria-pressed={active}
              onClick={() => onChange({ mode: 'EXISTING', id: opt.id })}
            >
              {opt.name}
            </button>
          );
        })}
        <button
          type="button"
          className={chipClass}
          aria-pressed={mapping.mode === 'NONE'}
          onClick={() => onChange({ mode: 'NONE' })}
        >
          {ignoreLabel}
        </button>
      </div>
    </div>
  );
}

export function CoachImportAdvancedSection({
  bundle,
  draft,
  effectiveApplyMode,
  isTempTarget,
  resolvedTone,
  prepCatMap,
  coachPlaces,
  coachPeople,
  onChangeApplyMode,
  onChangeSaveAsTemplate,
  onTogglePrepPlanSave,
  onChangePlaceMapping,
  onChangeCoachMapping,
}: {
  bundle: SharedPlanBundle;
  draft: SharedPlanImportDefaults;
  effectiveApplyMode: 'OVERRIDE' | 'RECURRING';
  isTempTarget: boolean;
  resolvedTone: string | undefined;
  prepCatMap: Map<string, PrepCategory>;
  coachPlaces: Array<{ id: string; name: string }>;
  coachPeople: Array<{ id: string; name: string }>;
  onChangeApplyMode: (next: 'OVERRIDE' | 'RECURRING') => void;
  onChangeSaveAsTemplate: (checked: boolean) => void;
  onTogglePrepPlanSave: (planId: string, checked: boolean) => void;
  onChangePlaceMapping: (placeId: string, next: SharedPlanEntityMapping) => void;
  onChangeCoachMapping: (coachId: string, next: SharedPlanEntityMapping) => void;
}): ReactElement {
  const { t } = useApp();

  return (
    <AdvancedDisclosure label={t.coach.share.advancedLabel} defaultOpen={false}>
      <div>
        <span className="kh-label">{t.coach.share.applyAsLabel}</span>
        <Segmented
          value={effectiveApplyMode}
          label={t.coach.share.applyAsLabel}
          uniform
          tone={resolvedTone}
          options={[
            { value: 'OVERRIDE', label: t.coach.share.applyThisWeek },
            {
              value: 'RECURRING',
              label: t.coach.share.applyRecurring,
              title: isTempTarget ? t.coach.share.recurringDisabledTemp : undefined,
              ariaLabel: isTempTarget
                ? `${t.coach.share.applyRecurring} (${t.coach.share.recurringDisabledTemp})`
                : t.coach.share.applyRecurring,
              className: isTempTarget ? 'cursor-not-allowed opacity-45' : undefined,
            },
          ]}
          onChange={(next) => {
            if (isTempTarget && next === 'RECURRING') return;
            onChangeApplyMode(next);
          }}
        />
        {isTempTarget && (
          <p className="mt-1.5 text-[11px] font-medium text-muted">
            {t.coach.share.recurringDisabledTemp}
          </p>
        )}
      </div>

      <SwitchRow
        label={t.coach.share.saveToMyPlans}
        checked={draft.saveAsTemplate}
        onChange={onChangeSaveAsTemplate}
      />

      {bundle.prepPlans.length > 0 && (
        <div className="space-y-2 border-t border-line pt-3">
          <div>
            <div className="kh-label !mb-0">{t.coach.share.saveToPrepLibrary}</div>
            <div className="text-[11px] font-medium text-muted">
              {t.coach.share.saveToPrepLibraryHint}
            </div>
          </div>
          <div className="space-y-2">
            {bundle.prepPlans.map((plan) => {
              const cat = prepCatMap.get(plan.categoryId);
              const dur = computePrepDurationMinutes(plan);
              const checked = draft.savePrepPlanIds.includes(plan.id);
              return (
                <div key={plan.id} className="flex items-center gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {cat && (
                      <span
                        className="kh-tag shrink-0 inline-flex items-center justify-center !p-1"
                        data-tone={cat.tone}
                        aria-hidden="true"
                      >
                        <PrepIcon id={cat.icon} size={13} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-ink">{plan.name}</div>
                      {dur > 0 && (
                        <div className="text-[11px] font-medium tabular-nums text-muted">
                          {formatMinutes(dur, t.common.min)}
                        </div>
                      )}
                    </div>
                  </div>
                  <Switch
                    checked={checked}
                    label={plan.name}
                    onChange={(next) => onTogglePrepPlanSave(plan.id, next)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(bundle.places.length > 0 || bundle.coaches.length > 0) && (
        <div className="space-y-3 border-t border-line pt-3">
          <div className="kh-label !mb-0">{t.coach.share.placesAndCoaches}</div>

          {bundle.places.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-muted">{t.coach.share.placesLabel}</div>
              {bundle.places.map((place) => (
                <EntityMappingRow
                  key={place.id}
                  name={place.name}
                  mapping={draft.placeMappings[place.id] ?? { mode: 'NEW' }}
                  options={coachPlaces}
                  importAsNewLabel={t.coach.share.importAsNew}
                  ignoreLabel={t.coach.share.ignoreMapping}
                  tone={resolvedTone}
                  onChange={(next) => onChangePlaceMapping(place.id, next)}
                />
              ))}
            </div>
          )}

          {bundle.coaches.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-muted">{t.coach.share.coachesLabel}</div>
              {bundle.coaches.map((coach) => (
                <EntityMappingRow
                  key={coach.id}
                  name={coach.name}
                  mapping={draft.coachMappings[coach.id] ?? { mode: 'NEW' }}
                  options={coachPeople}
                  importAsNewLabel={t.coach.share.importAsNew}
                  ignoreLabel={t.coach.share.ignoreMapping}
                  tone={resolvedTone}
                  onChange={(next) => onChangeCoachMapping(coach.id, next)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </AdvancedDisclosure>
  );
}
