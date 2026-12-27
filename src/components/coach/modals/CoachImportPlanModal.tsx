import {
  AlertCircle, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight, FileUp,
} from 'lucide-react';
import {
  useCallback, useEffect, useMemo, useRef, useState,
  type ChangeEvent, type ReactElement,
} from 'react';
import { useApp } from '../../../context/AppContext';
import type {
  PrepCategory, SharedPlanBundle, SharedPlanDay, SharedPlanGroupTarget,
  SharedPlanImportDefaults, SharedPlanImportOptions, WeekdayKey,
} from '../../../types';
import { cn } from '../../../utils/cn';
import { isGroupArchived } from '../../../utils/coachGroups';
import { parseSharedPlanInput } from '../../../utils/coachPlanShare';
import { applySharedPlanImport, computeSharedPlanImportDefaults } from '../../../utils/coachPlanShareImport';
import { formatDay, shiftDay, todayKey } from '../../../utils/dates';
import { orderedWeekdays, weekDaysOf, weekdayKeyOf, weekStartOf } from '../../../utils/planning';
import { fmt } from '../../../utils/search';
import { Collapse } from '../../common/Collapse';
import { Field } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { CoachImportAdvancedSection, SharedPlanDayRotations } from './CoachImportPlanParts';
import {
  CoachImportReorderList, SharedDayActivityTags, summarizeSharedDay,
} from './CoachImportReorderList';

export interface CoachImportPlanModalProps {
  /** Raw link, token, or JSON string when opened via OS share/link; omitted for manual paste/file import. */
  initialRaw?: string;
  /** Optional pre-parsed bundle (useful for tests or direct invocation). */
  initialBundle?: SharedPlanBundle;
  defaultWeekStart?: string;
  onImported?: (result: { targetGroupId: string; focusDate: string }) => void;
  onClose: () => void;
}

const EMPTY_DRAFT: SharedPlanImportDefaults = {
  targetGroup: { mode: 'TEMPORARY' },
  rankedGroupIds: [],
  applyMode: 'OVERRIDE',
  saveAsTemplate: false,
  savePrepPlanIds: [],
  placeMappings: {},
  coachMappings: {},
  dayAssignments: {},
};

export function CoachImportPlanModal({
  initialRaw, initialBundle, defaultWeekStart, onImported, onClose,
}: CoachImportPlanModalProps): ReactElement {
  const { state, mutate, apparatusName, lang, t } = useApp();
  const mondayFirst = state.settings.weekStartsOnMonday;

  const initialWeek = useMemo(
    () => weekStartOf(defaultWeekStart ?? todayKey(), mondayFirst),
    [defaultWeekStart, mondayFirst],
  );

  const [bundle, setBundle] = useState<SharedPlanBundle | null>(() => initialBundle ?? null);
  const [targetWeekStart, setTargetWeekStart] = useState<string>(initialWeek);
  const [decoding, setDecoding] = useState<boolean>(() => !initialBundle && Boolean(initialRaw));
  const [parseError, setParseError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  const [draft, setDraft] = useState<SharedPlanImportDefaults>(() =>
    initialBundle
      ? computeSharedPlanImportDefaults(state, initialBundle, initialWeek)
      : EMPTY_DRAFT,
  );
  const [reordering, setReordering] = useState(false);
  const [expandedWeekdays, setExpandedWeekdays] = useState<Partial<Record<WeekdayKey, boolean>>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const latestStateRef = useRef(state);
  const latestWeekStartRef = useRef(targetWeekStart);

  useEffect(() => {
    latestStateRef.current = state;
    latestWeekStartRef.current = targetWeekStart;
  }, [state, targetWeekStart]);

  const applyParsedBundle = useCallback((parsed: SharedPlanBundle) => {
    setBundle(parsed);
    setParseError(null);
    setDraft(computeSharedPlanImportDefaults(latestStateRef.current, parsed, latestWeekStartRef.current));
    setReordering(false);
    setExpandedWeekdays({});
  }, []);

  useEffect(() => {
    if (initialBundle || !initialRaw) return;
    let cancelled = false;
    void parseSharedPlanInput(initialRaw)
      .then((parsed) => {
        if (cancelled) return;
        applyParsedBundle(parsed);
        setDecoding(false);
      })
      .catch(() => {
        if (cancelled) return;
        setParseError(t.coach.share.invalidPlanError);
        setDecoding(false);
      });
    return () => { cancelled = true; };
  }, [applyParsedBundle, initialBundle, initialRaw, t.coach.share.invalidPlanError]);

  const tryParseManual = async (raw: string) => {
    if (!raw.trim() || manualBusy) return;
    setManualBusy(true);
    setParseError(null);
    try {
      applyParsedBundle(await parseSharedPlanInput(raw));
    } catch {
      setParseError(t.coach.share.invalidPlanError);
    } finally {
      setManualBusy(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || manualBusy) return;
    const text = await file.text().catch(() => '');
    await tryParseManual(text);
  };

  const prepCatMap = useMemo(() => {
    const map = new Map<string, PrepCategory>();
    for (const cat of state.prepCategories) map.set(cat.id, cat);
    if (bundle) {
      for (const cat of bundle.prepCategories) {
        if (!map.has(cat.id)) map.set(cat.id, cat);
      }
    }
    return map;
  }, [bundle, state.prepCategories]);

  const prepPlanMap = useMemo(
    () => new Map((bundle?.prepPlans ?? []).map((p) => [p.id, p])),
    [bundle],
  );

  const savedGroupById = useMemo(
    () => new Map(state.coachGroups.filter((g) => !g.isTemporary && !isGroupArchived(g)).map((g) => [g.id, g])),
    [state.coachGroups],
  );

  const orderedSavedGroups = useMemo(() => {
    const out = [];
    const seen = new Set<string>();
    for (const id of draft.rankedGroupIds) {
      const group = savedGroupById.get(id);
      if (group) { out.push(group); seen.add(group.id); }
    }
    for (const group of savedGroupById.values()) {
      if (!seen.has(group.id)) out.push(group);
    }
    return out;
  }, [draft.rankedGroupIds, savedGroupById]);

  const canonicalWeekdays = useMemo(() => orderedWeekdays(mondayFirst), [mondayFirst]);
  const weekDates = useMemo(() => weekDaysOf(targetWeekStart), [targetWeekStart]);
  const dateByWeekday = useMemo(() => {
    const map: Partial<Record<WeekdayKey, string>> = {};
    for (const date of weekDates) map[weekdayKeyOf(date)] = date;
    return map;
  }, [weekDates]);

  const assignedEntries = useMemo(() => {
    if (!bundle) return [];
    const out: Array<{
      weekday: WeekdayKey;
      date: string | undefined;
      day: SharedPlanDay;
      summary: ReturnType<typeof summarizeSharedDay>;
    }> = [];
    for (const wd of canonicalWeekdays) {
      const idx = draft.dayAssignments[wd];
      if (typeof idx !== 'number' || idx < 0 || idx >= bundle.days.length) continue;
      const day = bundle.days[idx];
      if (!day) continue;
      out.push({ weekday: wd, date: dateByWeekday[wd], day, summary: summarizeSharedDay(day, prepCatMap) });
    }
    return out;
  }, [bundle, canonicalWeekdays, dateByWeekday, draft.dayAssignments, prepCatMap]);

  if (!bundle) {
    return (
      <Modal title={t.coach.share.manualTitle} onClose={onClose}>
        <div className="space-y-4">
          {decoding ? (
            <div className="py-8 text-center text-sm font-semibold text-muted">…</div>
          ) : (
            <>
              {parseError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-fail-border bg-fail px-3 py-2.5 text-xs font-semibold text-fail-ink"
                >
                  <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{parseError}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <Field label={t.coach.share.pasteLabel}>
                  <textarea
                    className="kh-input min-h-[88px] w-full resize-y py-2 text-sm"
                    placeholder={t.coach.share.pastePlaceholder}
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                  />
                </Field>
                <button
                  type="button"
                  data-variant="solid"
                  data-size="lg"
                  disabled={!manualInput.trim() || manualBusy}
                  className="kh-btn pressable w-full"
                  onClick={() => void tryParseManual(manualInput)}
                >
                  {t.coach.share.openLinkBtn}
                </button>
              </div>

              <div className="kh-inner space-y-2 rounded-xl p-3">
                <span className="kh-label">{t.coach.share.orPickFile}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e)}
                />
                <button
                  type="button"
                  disabled={manualBusy}
                  className="kh-btn pressable w-full border border-line"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FileUp size={15} />
                  <span>{t.coach.share.pickFileBtn}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>
    );
  }

  const isTempTarget = draft.targetGroup.mode === 'TEMPORARY';
  const selectedSavedGroup = draft.targetGroup.mode === 'EXISTING'
    ? savedGroupById.get(draft.targetGroup.groupId)
    : undefined;
  const effectiveApplyMode: 'OVERRIDE' | 'RECURRING' = isTempTarget ? 'OVERRIDE' : draft.applyMode;
  const hideDates = effectiveApplyMode === 'RECURRING';
  const resolvedTone = selectedSavedGroup?.tone ?? bundle.group.tone;
  const tempGroupLabel = `${bundle.group.name} (${t.coach.share.temporarySuffix})`;
  const selectedGroupDisplayName = selectedSavedGroup?.name ?? tempGroupLabel;

  const exactMatchGroup = draft.exactGroupMatchId ? savedGroupById.get(draft.exactGroupMatchId) : undefined;
  const otherSavedGroups = exactMatchGroup
    ? orderedSavedGroups.filter((g) => g.id !== exactMatchGroup.id)
    : orderedSavedGroups;

  const daysCountLabel = assignedEntries.length === 1
    ? t.plan.singleDayLabel
    : fmt(t.plan.daysCount, { n: assignedEntries.length });
  const weekRangeLabel = weekDates.length === 7
    ? `${formatDay(weekDates[0], lang, 'short')} – ${formatDay(weekDates[6], lang, 'short')}`
    : '';
  const isSingleAssignedDay = assignedEntries.length === 1;

  const setTargetGroup = (targetGroup: SharedPlanGroupTarget) =>
    setDraft((prev) => ({
      ...prev,
      targetGroup,
      applyMode: targetGroup.mode === 'TEMPORARY' ? 'OVERRIDE' : prev.applyMode,
    }));

  const togglePrepPlanSave = (planId: string, checked: boolean) =>
    setDraft((prev) => ({
      ...prev,
      savePrepPlanIds: checked
        ? prev.savePrepPlanIds.includes(planId) ? prev.savePrepPlanIds : [...prev.savePrepPlanIds, planId]
        : prev.savePrepPlanIds.filter((id) => id !== planId),
    }));

  const handleImport = () => {
    if (assignedEntries.length === 0) return;
    const options: SharedPlanImportOptions = {
      targetGroup: draft.targetGroup,
      targetWeekStart,
      applyMode: effectiveApplyMode,
      saveAsTemplate: draft.saveAsTemplate,
      savePrepPlanIds: draft.savePrepPlanIds,
      placeMappings: draft.placeMappings,
      coachMappings: draft.coachMappings,
      dayAssignments: draft.dayAssignments,
    };
    const res = applySharedPlanImport(state, bundle, options);
    mutate((s) => ({
      ...s,
      coachGroups: res.state.coachGroups,
      coachPlaces: res.state.coachPlaces,
      coachPeople: res.state.coachPeople,
      prepCategories: res.state.prepCategories,
      prepPlans: res.state.prepPlans,
      coachDayPlans: res.state.coachDayPlans,
      coachRecurringPlans: res.state.coachRecurringPlans,
      coachPlanTemplates: res.state.coachPlanTemplates,
    }));
    onImported?.({ targetGroupId: res.targetGroupId, focusDate: res.focusDate });
    onClose();
  };

  return (
    <Modal
      title={t.coach.share.importTitle}
      eyebrow={`${bundle.group.name} · ${daysCountLabel}`}
      tone={resolvedTone}
      wide
      onClose={onClose}
      footer={(
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="tone"
          data-tone={resolvedTone}
          data-size="lg"
          disabled={assignedEntries.length === 0}
          onClick={handleImport}
        >
          {fmt(t.coach.share.importAction, { name: selectedGroupDisplayName })}
        </button>
      )}
    >
      <div className="space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="kh-label !mb-0">{t.coach.share.receivedPlanLabel}</span>
            <button
              type="button"
              className="kh-chip pressable !min-h-8 !px-2.5 text-xs font-bold"
              data-tone={reordering ? resolvedTone : undefined}
              aria-pressed={reordering}
              onClick={() => setReordering((v) => !v)}
            >
              <ArrowUpDown size={13} />
              <span>{reordering ? t.coach.share.doneBtn : t.coach.share.reorderBtn}</span>
            </button>
          </div>

          {effectiveApplyMode !== 'RECURRING' && weekRangeLabel && (
            <div className="kh-inner flex items-center justify-between gap-2 rounded-xl px-2 py-1.5">
              <button
                type="button"
                className="kh-mini-btn pressable"
                aria-label={t.plan.prevWeek}
                title={t.plan.prevWeek}
                onClick={() => setTargetWeekStart((prev) => shiftDay(prev, -7))}
              >
                <ChevronLeft size={16} />
              </button>
              <span className="truncate text-xs font-extrabold tabular-nums text-ink">
                {weekRangeLabel}
              </span>
              <button
                type="button"
                className="kh-mini-btn pressable"
                aria-label={t.plan.nextWeek}
                title={t.plan.nextWeek}
                onClick={() => setTargetWeekStart((prev) => shiftDay(prev, 7))}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}

          {reordering ? (
            <CoachImportReorderList
              bundle={bundle}
              weekStart={targetWeekStart}
              hideDates={hideDates}
              dayAssignments={draft.dayAssignments}
              onChangeAssignments={(next) => setDraft((prev) => ({ ...prev, dayAssignments: next }))}
              prepCatMap={prepCatMap}
            />
          ) : assignedEntries.length === 0 ? (
            <div className="kh-inner rounded-xl px-3 py-4 text-center text-xs font-semibold text-muted">
              {t.coach.share.noDaysSelected}
            </div>
          ) : (
            <div className="space-y-2">
              {assignedEntries.map(({ weekday, date, day, summary }) => {
                const rotations = (
                  <SharedPlanDayRotations
                    day={day}
                    bundle={bundle}
                    prepCatMap={prepCatMap}
                    prepPlanMap={prepPlanMap}
                    apparatusName={apparatusName}
                    lang={lang}
                    restLabel={t.plan.rest}
                    minLabel={t.common.min}
                  />
                );

                if (isSingleAssignedDay) {
                  return (
                    <div key={weekday} className="space-y-2.5 rounded-2xl border border-line bg-card p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-extrabold text-ink">{t.plan.weekdays[weekday]}</span>
                          {!hideDates && date && (
                            <span className="text-xs font-medium tabular-nums text-muted">
                              {formatDay(date, lang, 'tiny')}
                            </span>
                          )}
                          {summary.timeRange && (
                            <span className="text-xs font-semibold tabular-nums text-muted">· {summary.timeRange}</span>
                          )}
                        </div>
                        <SharedDayActivityTags summary={summary} apparatusName={apparatusName} lang={lang} />
                      </div>
                      {rotations}
                    </div>
                  );
                }

                const isOpen = Boolean(expandedWeekdays[weekday]);
                return (
                  <div key={weekday} className="rounded-2xl border border-line bg-card">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedWeekdays((prev) => ({ ...prev, [weekday]: !prev[weekday] }))}
                      className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-extrabold text-ink">{t.plan.weekdaysShort[weekday]}</span>
                          {!hideDates && date && (
                            <span className="text-[11px] font-medium tabular-nums text-muted">
                              {formatDay(date, lang, 'tiny')}
                            </span>
                          )}
                          {day.isRest ? (
                            <span className="kh-tag !px-1.5 !py-0.5 !text-[10px] font-bold">{t.plan.rest}</span>
                          ) : summary.timeRange ? (
                            <span className="text-[11px] font-semibold tabular-nums text-muted">
                              {summary.timeRange}
                            </span>
                          ) : null}
                        </div>
                        {!day.isRest && (
                          <SharedDayActivityTags summary={summary} apparatusName={apparatusName} lang={lang} />
                        )}
                      </div>
                      <ChevronDown
                        size={15}
                        className={cn(
                          'shrink-0 text-muted opacity-65 transition-transform duration-200',
                          isOpen && 'rotate-180',
                        )}
                        aria-hidden="true"
                      />
                    </button>
                    <Collapse open={isOpen}>
                      <div className="border-t border-line p-2.5">{rotations}</div>
                    </Collapse>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <span className="kh-label">{t.coach.share.targetGroupLabel}</span>
          <div role="group" aria-label={t.coach.share.targetGroupLabel} className="flex flex-wrap gap-1.5">
            {exactMatchGroup && (
              <button
                type="button"
                className="kh-chip pressable"
                data-tone={exactMatchGroup.tone}
                aria-pressed={draft.targetGroup.mode === 'EXISTING' && draft.targetGroup.groupId === exactMatchGroup.id}
                onClick={() => setTargetGroup({ mode: 'EXISTING', groupId: exactMatchGroup.id })}
              >
                <span>{exactMatchGroup.name}</span>
                <span className="kh-tag !px-1.5 !py-0 !text-[10px] font-bold">
                  {t.coach.share.exactMatchTag}
                </span>
              </button>
            )}

            <button
              type="button"
              className="kh-chip pressable"
              data-tone={bundle.group.tone}
              aria-pressed={draft.targetGroup.mode === 'TEMPORARY'}
              onClick={() => setTargetGroup({ mode: 'TEMPORARY' })}
            >
              {tempGroupLabel}
            </button>

            {otherSavedGroups.map((group) => (
              <button
                key={group.id}
                type="button"
                className="kh-chip pressable"
                data-tone={group.tone}
                aria-pressed={draft.targetGroup.mode === 'EXISTING' && draft.targetGroup.groupId === group.id}
                onClick={() => setTargetGroup({ mode: 'EXISTING', groupId: group.id })}
              >
                {group.name}
              </button>
            ))}
          </div>
        </div>

        <CoachImportAdvancedSection
          bundle={bundle}
          draft={draft}
          effectiveApplyMode={effectiveApplyMode}
          isTempTarget={isTempTarget}
          resolvedTone={resolvedTone}
          prepCatMap={prepCatMap}
          coachPlaces={state.coachPlaces}
          coachPeople={state.coachPeople}
          onChangeApplyMode={(next) => setDraft((prev) => ({ ...prev, applyMode: next }))}
          onChangeSaveAsTemplate={(checked) => setDraft((prev) => ({ ...prev, saveAsTemplate: checked }))}
          onTogglePrepPlanSave={togglePrepPlanSave}
          onChangePlaceMapping={(placeId, next) =>
            setDraft((prev) => ({
              ...prev,
              placeMappings: { ...prev.placeMappings, [placeId]: next },
            }))
          }
          onChangeCoachMapping={(coachId, next) =>
            setDraft((prev) => ({
              ...prev,
              coachMappings: { ...prev.coachMappings, [coachId]: next },
            }))
          }
        />
      </div>
    </Modal>
  );
}
