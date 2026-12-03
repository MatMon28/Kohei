import { MoreHorizontal, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { upsertPrepCategory } from '../../context/actions';
import { PREP_ICONS, PREP_TONES, prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type { PrepCategory, PrepIconId, PrepPlanMode, PrepTone } from '../../types';
import { uid } from '../../utils/ids';
import { PREP_PLAN_MODES } from '../../utils/prep';
import { PrepIcon } from '../common/PrepIcon';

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
  const { state, mutate, t, lang } = useApp();
  const [showAll, setShowAll] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<PrepIconId>('DUMBBELL');
  const [tone, setTone] = useState<PrepTone>('COND');

  const sorted = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);
  const compact = useMemo(
    () => pickCompactCategories(sorted, state.settings.recentPrepCategories, value),
    [sorted, state.settings.recentPrepCategories, value],
  );
  const visible = showAll ? sorted : compact;
  const hasMore = sorted.length > compact.length;

  const createCategory = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const maxOrder = state.prepCategories.reduce((m, c) => Math.max(m, c.order), 0);
    const id = `cat_${uid()}`;
    const nextCat: PrepCategory = {
      id,
      nameEn: trimmed,
      nameIt: trimmed,
      icon,
      tone,
      isBuiltin: false,
      order: maxOrder + 1,
    };
    mutate((s) => {
      const nextState = upsertPrepCategory(s, nextCat);
      return {
        ...nextState,
        settings: {
          ...nextState.settings,
          recentPrepCategories: [id, ...(nextState.settings.recentPrepCategories ?? []).filter((x) => x !== id)].slice(0, 10),
        },
      };
    });
    onChange(id);
    setName('');
    setCreating(false);
  };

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
        <div className="kh-inner space-y-2.5 p-3">
          <input
            type="text"
            className="kh-input w-full"
            data-size="sm"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.prep.categoryNamePlaceholder}
            aria-label={t.prep.categoryName}
            autoFocus
          />
          <div className="flex flex-wrap gap-1">
            {PREP_ICONS.map((ic) => (
              <button
                key={ic}
                type="button"
                className="kh-mini-btn pressable"
                data-tone={tone}
                aria-pressed={icon === ic}
                onClick={() => setIcon(ic)}
                aria-label={ic}
              >
                <PrepIcon id={ic} size={14} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PREP_TONES.map((tn) => (
              <button
                key={tn}
                type="button"
                className="kh-chip pressable !h-7 !px-2.5 !text-xs"
                data-tone={tn}
                aria-pressed={tone === tn}
                onClick={() => setTone(tn)}
              >
                {tn}
              </button>
            ))}
          </div>
          <div className="flex justify-end gap-1.5">
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => setCreating(false)}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              data-variant="solid"
              disabled={!name.trim()}
              onClick={createCategory}
            >
              {t.common.save}
            </button>
          </div>
        </div>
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
