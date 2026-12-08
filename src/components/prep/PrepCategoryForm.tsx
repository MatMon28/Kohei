import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { upsertPrepCategory } from '../../context/actions';
import { PREP_ICONS, PREP_TONES, prepCategoryName } from '../../data/prepCategories';
import type { AppState, PrepCategory, PrepIconId, PrepTone } from '../../types';
import { uid } from '../../utils/ids';
import { ColorSwatchPicker } from '../common/ColorSwatchPicker';
import { Field } from '../common/Controls';
import { PrepIcon } from '../common/PrepIcon';

/**
 * Shared create/edit form for custom Prep categories.
 * Supports `variant="card"` (full modal form) and `variant="compact"` (inline picker/settings form).
 */
export function PrepCategoryForm({
  variant = 'compact',
  initialCategory,
  defaultIcon = 'DUMBBELL',
  defaultTone = 'COND',
  onSaved,
  onMutateExtra,
  onCancel,
}: {
  variant?: 'card' | 'compact';
  initialCategory?: PrepCategory;
  defaultIcon?: PrepIconId;
  defaultTone?: PrepTone;
  onSaved?: (cat: PrepCategory) => void;
  onMutateExtra?: (nextState: AppState, cat: PrepCategory) => AppState;
  onCancel: () => void;
}) {
  const { state, lang, t, mutate } = useApp();
  const [name, setName] = useState(() => (initialCategory ? prepCategoryName(initialCategory, lang) : ''));
  const [icon, setIcon] = useState<PrepIconId>(() => initialCategory?.icon ?? defaultIcon);
  const [tone, setTone] = useState<PrepTone>(() => initialCategory?.tone ?? defaultTone);

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const maxOrder = state.prepCategories.reduce((m, c) => Math.max(m, c.order), 0);
    const nextCat: PrepCategory = {
      id: initialCategory?.id ?? `cat_${uid()}`,
      nameEn: initialCategory ? (lang === 'en' ? trimmed : initialCategory.nameEn) : trimmed,
      nameIt: initialCategory ? (lang === 'it' ? trimmed : initialCategory.nameIt) : trimmed,
      icon,
      tone,
      isBuiltin: initialCategory?.isBuiltin ?? false,
      order: initialCategory?.order ?? maxOrder + 1,
    };
    mutate((s) => {
      const nextState = upsertPrepCategory(s, nextCat);
      return onMutateExtra ? onMutateExtra(nextState, nextCat) : nextState;
    });
    onSaved?.(nextCat);
  };

  if (variant === 'card') {
    return (
      <div className="kh-card space-y-3 p-3.5">
        <div className="text-sm font-extrabold">{initialCategory ? t.prep.editCategory : t.prep.newCategory}</div>
        <Field label={t.prep.categoryName}>
          <input
            type="text"
            className="kh-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.prep.categoryNamePlaceholder}
            autoFocus
          />
        </Field>
        <Field label={t.prep.categoryIcon}>
          <div className="grid grid-cols-5 gap-1.5">
            {PREP_ICONS.map((ic) => (
              <button
                key={ic}
                type="button"
                className="kh-chip pressable justify-center py-2"
                data-tone={tone}
                aria-pressed={icon === ic}
                onClick={() => setIcon(ic)}
              >
                <PrepIcon id={ic} size={18} />
              </button>
            ))}
          </div>
        </Field>
        <Field label={t.prep.categoryTone}>
          <ColorSwatchPicker tones={PREP_TONES} value={tone} onChange={setTone} ariaLabel={t.prep.categoryTone} />
        </Field>
        <div className="flex gap-2 pt-1">
          <button type="button" className="kh-btn pressable flex-1" onClick={onCancel}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone={tone}
            disabled={!name.trim()}
            onClick={handleSave}
          >
            {t.common.save}
          </button>
        </div>
      </div>
    );
  }

  return (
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
      <div className="flex flex-wrap gap-1.5">
        {PREP_ICONS.map((ic) => (
          <button
            key={ic}
            type="button"
            className="kh-chip pressable !h-8 !w-8 justify-center !p-0"
            data-tone={tone}
            aria-pressed={icon === ic}
            onClick={() => setIcon(ic)}
            aria-label={ic}
          >
            <PrepIcon id={ic} size={14} />
          </button>
        ))}
      </div>
      <ColorSwatchPicker tones={PREP_TONES} value={tone} onChange={setTone} ariaLabel={t.prep.categoryTone} />
      <div className="flex justify-end gap-1.5">
        <button type="button" className="kh-btn pressable" data-size="sm" onClick={onCancel}>
          {t.common.cancel}
        </button>
        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          data-variant="solid"
          disabled={!name.trim()}
          onClick={handleSave}
        >
          {t.common.save}
        </button>
      </div>
    </div>
  );
}
