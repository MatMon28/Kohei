import { MoreHorizontal, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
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
          onClick={() => setCreating((v) => !v)}
        >
          {creating ? <X size={13} /> : <Plus size={13} strokeWidth={2.8} />} {t.settings.prepNewCategory}
        </button>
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

  const compactModes = useMemo(
    () => pickCompactModes(state.settings.recentPrepModes, value),
    [state.settings.recentPrepModes, value],
  );
  const visible = showAll ? PREP_PLAN_MODES : compactModes;
  const chipClass = compact ? 'kh-chip pressable !h-7 !px-2.5 !text-xs' : 'kh-chip pressable';

  return (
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
      {!showAll && PREP_PLAN_MODES.length > compactModes.length && (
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
    </div>
  );
}
