import { ChevronLeft, MoreHorizontal, Plus, X } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type { PrepCategory, PrepPlanMode } from '../../types';
import { PREP_PLAN_MODES } from '../../utils/prep';
import { PrepIcon } from '../common/PrepIcon';
import { PrepCategoryForm } from './PrepCategoryForm';

const DEFAULT_MODES_FALLBACK: PrepPlanMode[] = ['SIMPLE', 'SETS_REPS', 'TIMED'];

function pickCompactCategories(
  sorted: PrepCategory[],
  recentIds: string[] | undefined,
  selectedId: string,
): PrepCategory[] {
  const byId = new Map(sorted.map((c) => [c.id, c]));
  const picked: PrepCategory[] = [];
  const seen = new Set<string>();
  const add = (cat?: PrepCategory) => {
    if (!cat || seen.has(cat.id)) return;
    seen.add(cat.id);
    picked.push(cat);
  };

  for (const id of recentIds ?? []) {
    if (picked.length >= 3) break;
    add(byId.get(id));
  }
  for (const cat of sorted) {
    if (picked.length >= 3) break;
    add(cat);
  }
  const selected = byId.get(selectedId);
  if (selected && !seen.has(selected.id)) {
    if (picked.length >= 3) picked.pop();
    picked.unshift(selected);
  }
  return picked;
}

function pickCompactModes(
  recentModes: PrepPlanMode[] | undefined,
  selectedMode: PrepPlanMode,
): PrepPlanMode[] {
  const picked: PrepPlanMode[] = [];
  const seen = new Set<PrepPlanMode>();
  const add = (m: PrepPlanMode) => {
    if (seen.has(m)) return;
    seen.add(m);
    picked.push(m);
  };
  for (const m of recentModes ?? []) {
    if (picked.length >= 3) break;
    if (PREP_PLAN_MODES.includes(m)) add(m);
  }
  for (const m of DEFAULT_MODES_FALLBACK) {
    if (picked.length >= 3) break;
    add(m);
  }
  for (const m of PREP_PLAN_MODES) {
    if (picked.length >= 3) break;
    add(m);
  }
  if (!seen.has(selectedMode)) {
    if (picked.length >= 3) picked.pop();
    picked.unshift(selectedMode);
  }
  return picked;
}

/**
 * Compact Prep Category selector: shows the last 3 used categories (always including the active selection),
 * a `...` toggle to reveal all categories, and an inline `+ New category` creator.
 */
export function PrepCategoryPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (categoryId: string) => void;
}) {
  const { state, t, lang } = useApp();
  const [showAll, setShowAll] = useState(false);
  const [creating, setCreating] = useState(false);

  const sorted = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);
  const compact = useMemo(
    () => pickCompactCategories(sorted, state.settings.recentPrepCategories, value),
    [sorted, state.settings.recentPrepCategories, value],
  );
  const visible = showAll ? sorted : compact;
  const hasMore = sorted.length > compact.length;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {visible.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className="kh-chip pressable"
            data-tone={cat.tone}
            aria-pressed={value === cat.id}
            onClick={() => onChange(cat.id)}
          >
            <PrepIcon id={cat.icon} size={14} /> {prepCategoryName(cat, lang)}
          </button>
        ))}
        {!showAll && hasMore && (
          <button
            type="button"
            className="kh-chip pressable"
            onClick={() => setShowAll(true)}
            aria-label={t.settings.prepShowAllCategories}
            title={t.settings.prepShowAllCategories}
          >
            <MoreHorizontal size={14} />
          </button>
        )}
        <button
          type="button"
          className="kh-chip pressable"
          aria-expanded={creating}
          aria-label={t.settings.prepNewCategory}
          title={t.settings.prepNewCategory}
          onClick={() => setCreating((v) => !v)}
        >
          {creating ? <X size={14} /> : <Plus size={14} strokeWidth={2.8} />}
        </button>
        {showAll && hasMore && (
          <button
            type="button"
            className="kh-chip pressable"
            onClick={() => setShowAll(false)}
            aria-label={t.prep.collapseCategories}
            title={t.prep.collapseCategories}
          >
            <ChevronLeft size={14} />
          </button>
        )}
      </div>

      {creating && (
        <PrepCategoryForm
          variant="compact"
          onMutateExtra={(nextState, cat) => ({
            ...nextState,
            settings: {
              ...nextState.settings,
              recentPrepCategories: [cat.id, ...(nextState.settings.recentPrepCategories ?? []).filter((x) => x !== cat.id)].slice(0, 10),
            },
          })}
          onSaved={(cat) => {
            onChange(cat.id);
            setCreating(false);
          }}
          onCancel={() => setCreating(false)}
        />
      )}
    </div>
  );
}

/**
 * Compact Prep Mode selector: shows the last 3 used modes (always including the active mode)
 * plus a `...` toggle to reveal all remaining modes inline.
 */
export function PrepModePicker({
  value,
  tone,
  compact = false,
  onChange,
}: {
  value: PrepPlanMode;
  tone: string;
  compact?: boolean;
  onChange: (mode: PrepPlanMode) => void;
}) {
  const { state, t } = useApp();
  const [showAll, setShowAll] = useState(false);
  const [allFit, setAllFit] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);

  const compactModes = useMemo(
    () => pickCompactModes(state.settings.recentPrepModes, value),
    [state.settings.recentPrepModes, value],
  );
  const chipClass = compact ? 'kh-chip pressable !h-7 !px-2.5 !text-xs' : 'kh-chip pressable';

  useLayoutEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;
    const update = () => {
      const cw = container.clientWidth;
      const mw = measure.scrollWidth;
      setAllFit(cw > 0 && mw > 0 && mw <= cw);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(container);
    return () => ro.disconnect();
  }, [compact, t.prep.modes]);

  const canCompact = !allFit && PREP_PLAN_MODES.length > compactModes.length;
  const visible = allFit || showAll ? PREP_PLAN_MODES : compactModes;

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 -z-10 inline-flex items-center gap-1.5 whitespace-nowrap"
      >
        {PREP_PLAN_MODES.map((m) => (
          <span key={m} className={chipClass}>
            {t.prep.modes[m]}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {visible.map((m) => (
          <button
            key={m}
            type="button"
            className={chipClass}
            data-tone={tone}
            aria-pressed={value === m}
            onClick={() => onChange(m)}
          >
            {t.prep.modes[m]}
          </button>
        ))}
        {!showAll && canCompact && (
          <button
            type="button"
            className={chipClass}
            onClick={() => setShowAll(true)}
            aria-label={t.settings.prepShowAllModes}
            title={t.settings.prepShowAllModes}
          >
            <MoreHorizontal size={14} />
          </button>
        )}
        {showAll && canCompact && (
          <button
            type="button"
            className={chipClass}
            onClick={() => setShowAll(false)}
            aria-label={t.prep.collapseModes}
            title={t.prep.collapseModes}
          >
            <ChevronLeft size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
