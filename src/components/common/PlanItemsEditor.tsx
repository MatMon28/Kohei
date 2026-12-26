import { Plus, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { useApp } from '../../context/AppContext';
import { ENVIRONMENTS, ROUTINE_TYPES } from '../../data/apparatus';
import type {
  Apparatus,
  EnvironmentTag,
  RoutineType,
  TargetCountMode,
} from '../../types';
import { cn } from '../../utils/cn';
import { uid } from '../../utils/ids';
import {
  clampPlanTarget,
  sortPlanItems,
  type PlanItemEntry,
  type PlanItemKind,
  type PlanItemSuggestion,
} from '../../utils/planItems';
import { fmt, matches } from '../../utils/search';
import { Segmented, Stepper } from './Controls';

export interface PlanItemsEditorProps {
  items: readonly PlanItemEntry[];
  onChange: (nextItems: PlanItemEntry[]) => void;
  apparatus: Apparatus;
  tone?: string;
  label?: string;
  suggestionsByKind?: Partial<Record<PlanItemKind, readonly PlanItemSuggestion[]>>;
}

const INTERACTIVE_OUTSIDE_SELECTOR =
  'button, input, textarea, [role="button"], [role="radio"], [role="option"], [data-plan-item-badge]';

function defaultTargetForKind(kind: PlanItemKind): number {
  return kind === 'SKILL' ? 3 : 1;
}

export function PlanItemsEditor({
  items,
  onChange,
  apparatus,
  tone,
  label,
  suggestionsByKind,
}: PlanItemsEditorProps): JSX.Element {
  const { t } = useApp();
  const isVault = apparatus === 'VT';
  const resolvedTone = tone ?? apparatus;

  const orderedItems = useMemo(() => sortPlanItems(items), [items]);

  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const expandedRowRef = useRef<HTMLDivElement | null>(null);

  const [draftKind, setDraftKind] = useState<PlanItemKind>('ROUTINE');
  const [draftText, setDraftText] = useState('');
  const [draftTarget, setDraftTarget] = useState<number>(1);
  const [draftCountMode, setDraftCountMode] = useState<TargetCountMode>('ATTEMPTS');
  const [draftLength, setDraftLength] = useState<RoutineType | undefined>('FULL');
  const [draftEnv, setDraftEnv] = useState<EnvironmentTag | undefined>(undefined);
  const [draftRoutineId, setDraftRoutineId] = useState<string | undefined>(undefined);
  const [draftSkillId, setDraftSkillId] = useState<string | undefined>(undefined);

  const [inputFocused, setInputFocused] = useState(false);
  const [suggestionsDismissed, setSuggestionsDismissed] = useState(false);

  const effectiveDraftLength = isVault ? undefined : draftLength;

  // Clear expandedRowId if the expanded item was removed externally.
  const activeExpandedId =
    expandedRowId && orderedItems.some((item) => item.id === expandedRowId && item.kind !== 'NOTE')
      ? expandedRowId
      : null;

  // Auto-collapse expanded inline row editor on any outside interaction, while letting
  // clicks on controls below (add input, kind switcher, another row's badge) fire cleanly in 1 tap.
  useEffect(() => {
    if (!activeExpandedId) return;

    const isInsideExpanded = (target: EventTarget | null): boolean =>
      Boolean(target instanceof Node && expandedRowRef.current?.contains(target));

    const isBadge = (target: EventTarget | null): boolean =>
      Boolean(target instanceof Element && target.closest('[data-plan-item-badge]'));

    const onPointerDown = (e: PointerEvent) => {
      if (isInsideExpanded(e.target)) return;
      if (e.target instanceof Element && e.target.closest(INTERACTIVE_OUTSIDE_SELECTOR)) return;
      setExpandedRowId(null);
    };

    const onClick = (e: MouseEvent) => {
      if (isInsideExpanded(e.target) || isBadge(e.target)) return;
      setExpandedRowId(null);
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isInsideExpanded(e.target) || isBadge(e.target)) return;
      setExpandedRowId(null);
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('focusin', onFocusIn, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('focusin', onFocusIn, true);
    };
  }, [activeExpandedId]);

  const handleKindChange = (nextKind: PlanItemKind) => {
    setDraftKind(nextKind);
    setDraftTarget(defaultTargetForKind(nextKind));
    setDraftCountMode('ATTEMPTS');
    setDraftLength(nextKind === 'ROUTINE' && !isVault ? 'FULL' : undefined);
    setDraftEnv(undefined);
    setDraftRoutineId(undefined);
    setDraftSkillId(undefined);
    setSuggestionsDismissed(false);
  };

  const emitOrdered = useCallback(
    (next: PlanItemEntry[]) => {
      onChange(sortPlanItems(next));
    },
    [onChange],
  );

  const patchItem = (id: string, patch: Partial<PlanItemEntry>) => {
    emitOrdered(orderedItems.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeItem = (id: string) => {
    if (expandedRowId === id) setExpandedRowId(null);
    emitOrdered(orderedItems.filter((item) => item.id !== id));
  };

  const commitDraft = () => {
    const clean = draftText.trim();
    if (!clean) return;

    let nextItem: PlanItemEntry;
    if (draftKind === 'NOTE') {
      nextItem = { id: uid(), kind: 'NOTE', text: clean };
    } else if (draftKind === 'ROUTINE') {
      nextItem = {
        id: uid(),
        kind: 'ROUTINE',
        text: clean,
        target: clampPlanTarget(draftTarget, 1),
        countMode: draftCountMode,
        ...(effectiveDraftLength ? { length: effectiveDraftLength } : {}),
        ...(draftRoutineId ? { routineId: draftRoutineId } : {}),
      };
    } else {
      nextItem = {
        id: uid(),
        kind: 'SKILL',
        text: clean,
        target: clampPlanTarget(draftTarget, 3),
        countMode: draftCountMode,
        ...(draftEnv ? { environmentTag: draftEnv } : {}),
        ...(draftSkillId ? { skillId: draftSkillId } : {}),
      };
    }

    emitOrdered([...orderedItems, nextItem]);
    setDraftText('');
    setDraftRoutineId(undefined);
    setDraftSkillId(undefined);
    setSuggestionsDismissed(true);
  };

  const applySuggestion = (sug: PlanItemSuggestion) => {
    setDraftText(sug.text);
    if (sug.kind === 'ROUTINE') {
      setDraftTarget(clampPlanTarget(sug.target, 1));
      setDraftCountMode(sug.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS');
      setDraftLength(isVault ? undefined : (sug.length ?? 'FULL'));
      setDraftRoutineId(sug.routineId);
      setDraftSkillId(undefined);
    } else if (sug.kind === 'SKILL') {
      setDraftTarget(clampPlanTarget(sug.target, 3));
      setDraftCountMode(sug.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS');
      setDraftEnv(sug.environmentTag);
      setDraftSkillId(sug.skillId);
      setDraftRoutineId(undefined);
    } else {
      setDraftRoutineId(undefined);
      setDraftSkillId(undefined);
    }
    setSuggestionsDismissed(true);
  };

  const filteredSuggestions = useMemo(() => {
    const pool = suggestionsByKind?.[draftKind] ?? [];
    if (pool.length === 0) return [];
    const query = draftText.trim();
    if (!query) {
      const personal = pool.filter((s) => s.isPersonal !== false);
      return (personal.length > 0 ? personal : pool).slice(0, 8);
    }
    const matched = pool.filter((s) =>
      matches(query, s.text, s.alt, s.sub, s.codeNumber, s.eponym),
    );
    const personal = matched.filter((s) => s.isPersonal !== false);
    const catalog = matched.filter((s) => s.isPersonal === false);
    return [...personal, ...catalog].slice(0, 10);
  }, [suggestionsByKind, draftKind, draftText]);

  const showSuggestions = inputFocused && !suggestionsDismissed && filteredSuggestions.length > 0;

  const placeholder =
    draftKind === 'ROUTINE'
      ? t.plan.routineNamePlaceholder
      : draftKind === 'SKILL'
        ? t.plan.skillNamePlaceholder
        : t.plan.notePlaceholder;

  const kindTagTone = (kind: PlanItemKind): string => {
    if (kind === 'ROUTINE') return resolvedTone;
    if (kind === 'SKILL') return 'INDIGO';
    return 'NEUTRAL';
  };

  const kindTagLabel = (kind: PlanItemKind): string => {
    if (kind === 'ROUTINE') return t.terms.routine;
    if (kind === 'SKILL') return t.terms.skill;
    return t.plan.kindNote;
  };

  const itemInlineTag = (item: PlanItemEntry): string | undefined => {
    if (item.kind === 'ROUTINE' && !isVault && item.length) {
      return t.routineType[item.length];
    }
    if (item.kind === 'SKILL' && item.environmentTag) {
      return t.env[item.environmentTag];
    }
    return undefined;
  };

  const suggestionInlineTag = (sug: PlanItemSuggestion): string | undefined => {
    if (sug.kind === 'ROUTINE' && !isVault && sug.length) {
      return t.routineType[sug.length];
    }
    if (sug.kind === 'SKILL' && sug.environmentTag) {
      return t.env[sug.environmentTag];
    }
    return sug.sub;
  };

  const countModeOptions: Array<{ value: TargetCountMode; label: string }> = [
    { value: 'ATTEMPTS', label: t.plan.attemptsMode },
    { value: 'NAILED', label: t.plan.nailedShort },
  ];

  return (
    <div className="space-y-2">
      {label && <div className="kh-label !mb-0">{label}</div>}

      {/* Ordered item rows: all Routines -> all Skills -> all Notes */}
      {orderedItems.length > 0 && (
        <div className="space-y-1.5" data-plan-items-list>
          {orderedItems.map((item) => {
            const isExpanded = activeExpandedId === item.id;
            const inlineTag = itemInlineTag(item);
            const hasTarget = item.kind === 'ROUTINE' || item.kind === 'SKILL';
            const targetVal = clampPlanTarget(item.target, defaultTargetForKind(item.kind));
            const countModeVal: TargetCountMode = item.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS';

            return (
              <div
                key={item.id}
                ref={isExpanded ? expandedRowRef : undefined}
                data-plan-item-kind={item.kind}
                className="space-y-1.5"
              >
                <div className="flex min-h-10 items-center gap-1.5 rounded-2xl border border-line bg-card px-2.5 py-1.5">
                  <span className="kh-tag flex-none" data-tone={kindTagTone(item.kind)}>
                    <span data-tone-ink>{kindTagLabel(item.kind)}</span>
                  </span>

                  <span className="min-w-0 flex-1 break-words whitespace-normal text-[13px] font-extrabold leading-snug text-ink">
                    {item.text}
                    {inlineTag && (
                      <span className="font-semibold text-muted"> · {inlineTag}</span>
                    )}
                  </span>

                  {hasTarget && (
                    <button
                      type="button"
                      data-plan-item-badge={item.id}
                      data-tone={countModeVal === 'NAILED' ? 'OK' : resolvedTone}
                      aria-expanded={isExpanded}
                      aria-pressed={isExpanded}
                      aria-label={fmt(t.plan.editTargetLabel, { name: item.text })}
                      title={fmt(t.plan.editTargetLabel, { name: item.text })}
                      onClick={() => setExpandedRowId((prev) => (prev === item.id ? null : item.id))}
                      className="kh-chip pressable !min-h-7 flex-none !px-2 !text-xs font-extrabold tabular-nums"
                    >
                      {targetVal}×
                    </button>
                  )}

                  <button
                    type="button"
                    className="kh-mini-btn pressable !size-7 flex-none"
                    onClick={() => removeItem(item.id)}
                    aria-label={t.common.remove}
                    title={t.common.remove}
                  >
                    <X size={15} />
                  </button>
                </div>

                {/* Auto-collapsing inline target & tag editor */}
                {hasTarget && isExpanded && (
                  <div className="space-y-2 rounded-2xl bg-inset p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Stepper
                        compact
                        raised
                        value={targetVal}
                        min={1}
                        max={50}
                        onChange={(target) => patchItem(item.id, { target })}
                        label={`${item.text} ${t.plan.targetReps}`}
                      />
                      <Segmented<TargetCountMode>
                        variant="pill"
                        uniform
                        value={countModeVal}
                        onChange={(countMode) => patchItem(item.id, { countMode })}
                        label={item.text}
                        className="ml-auto [&>button]:!min-h-7 [&>button]:!px-2.5 [&>button]:!text-xs"
                        options={countModeOptions}
                      />
                    </div>

                    {item.kind === 'ROUTINE' && !isVault && (
                      <div
                        role="group"
                        aria-label={t.routineType.title}
                        data-no-swipe
                        className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5"
                      >
                        {ROUTINE_TYPES.map((len) => (
                          <button
                            key={len}
                            type="button"
                            className="kh-chip pressable !min-h-8 flex-none whitespace-nowrap !px-2.5 !text-xs"
                            data-tone={resolvedTone}
                            aria-pressed={item.length === len}
                            onClick={() =>
                              patchItem(item.id, { length: item.length === len ? undefined : len })
                            }
                          >
                            {t.routineType[len]}
                          </button>
                        ))}
                      </div>
                    )}

                    {item.kind === 'SKILL' && (
                      <div
                        role="group"
                        aria-label={t.env.title}
                        data-no-swipe
                        className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5"
                      >
                        {ENVIRONMENTS.map((env) => (
                          <button
                            key={env}
                            type="button"
                            className="kh-chip pressable !min-h-8 flex-none whitespace-nowrap !px-2.5 !text-xs"
                            data-tone={resolvedTone}
                            aria-pressed={item.environmentTag === env}
                            onClick={() =>
                              patchItem(item.id, {
                                environmentTag: item.environmentTag === env ? undefined : env,
                              })
                            }
                          >
                            {t.env[env]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add form (below the list) */}
      <div className="space-y-1.5">
        <Segmented<PlanItemKind>
          value={draftKind}
          onChange={handleKindChange}
          label={t.plan.itemKindLabel}
          uniform
          tone={resolvedTone}
          className="w-full [&>button]:!min-h-8 [&>button]:!px-2.5 [&>button]:!text-xs"
          options={[
            { value: 'ROUTINE', label: t.terms.routine },
            { value: 'SKILL', label: t.terms.skill },
            { value: 'NOTE', label: t.plan.kindNote },
          ]}
        />

        <div className="relative">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              data-size="sm"
              className="kh-input min-w-0 flex-1"
              value={draftText}
              onFocus={() => {
                setInputFocused(true);
                setSuggestionsDismissed(false);
              }}
              onBlur={() => setInputFocused(false)}
              onChange={(e) => {
                setDraftText(e.target.value);
                setDraftRoutineId(undefined);
                setDraftSkillId(undefined);
                setSuggestionsDismissed(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitDraft();
                } else if (e.key === 'Escape') {
                  setSuggestionsDismissed(true);
                }
              }}
              placeholder={placeholder}
              aria-label={placeholder}
            />
            <button
              type="button"
              className="kh-btn pressable !min-h-10 !w-10 flex-none !px-0"
              data-variant="solid"
              disabled={!draftText.trim()}
              aria-label={t.common.add}
              title={t.common.add}
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={commitDraft}
            >
              <Plus size={18} />
            </button>
          </div>

          {showSuggestions && (
            <div
              role="listbox"
              aria-label={t.plan.suggestionsLabel}
              className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-2xl border border-line bg-card p-1 shadow-lg"
            >
              {filteredSuggestions.map((sug) => {
                const sub = suggestionInlineTag(sug);
                const showBadge = sug.kind === 'ROUTINE' || sug.kind === 'SKILL';
                const sugTarget = clampPlanTarget(sug.target, defaultTargetForKind(sug.kind));
                return (
                  <button
                    key={sug.key}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      applySuggestion(sug);
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applySuggestion(sug)}
                    className={cn(
                      'flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-hover',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate font-bold text-ink">
                      {sug.text}
                      {sub && <span className="font-semibold text-muted"> · {sub}</span>}
                    </span>
                    {showBadge && (
                      <span
                        className="kh-tag flex-none tabular-nums"
                        data-tone={sug.countMode === 'NAILED' ? 'OK' : undefined}
                      >
                        {sugTarget}×
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Target & tag panel BELOW the input (hidden when Note is selected) */}
        {draftKind !== 'NOTE' && (
          <div className="space-y-2 rounded-2xl bg-inset p-2">
            <div className="flex flex-wrap items-center gap-2">
              <Stepper
                compact
                raised
                value={draftTarget}
                min={1}
                max={50}
                onChange={setDraftTarget}
                label={t.plan.targetReps}
              />
              <Segmented<TargetCountMode>
                variant="pill"
                uniform
                value={draftCountMode}
                onChange={setDraftCountMode}
                label={t.plan.targetReps}
                className="ml-auto [&>button]:!min-h-7 [&>button]:!px-2.5 [&>button]:!text-xs"
                options={countModeOptions}
              />
            </div>

            {draftKind === 'ROUTINE' && !isVault && (
              <div
                role="group"
                aria-label={t.routineType.title}
                data-no-swipe
                className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5"
              >
                {ROUTINE_TYPES.map((len) => (
                  <button
                    key={len}
                    type="button"
                    className="kh-chip pressable !min-h-8 flex-none whitespace-nowrap !px-2.5 !text-xs"
                    data-tone={resolvedTone}
                    aria-pressed={effectiveDraftLength === len}
                    onClick={() => setDraftLength((prev) => (prev === len ? undefined : len))}
                  >
                    {t.routineType[len]}
                  </button>
                ))}
              </div>
            )}

            {draftKind === 'SKILL' && (
              <div
                role="group"
                aria-label={t.env.title}
                data-no-swipe
                className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5"
              >
                {ENVIRONMENTS.map((env) => (
                  <button
                    key={env}
                    type="button"
                    className="kh-chip pressable !min-h-8 flex-none whitespace-nowrap !px-2.5 !text-xs"
                    data-tone={resolvedTone}
                    aria-pressed={draftEnv === env}
                    onClick={() => setDraftEnv((prev) => (prev === env ? undefined : env))}
                  >
                    {t.env[env]}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
