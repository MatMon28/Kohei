import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { deletePrepCategory, upsertPrepCategory } from '../../context/actions';
import { PREP_ICONS, PREP_TONES, prepCategoryName } from '../../data/prepCategories';
import type { PrepCategory, PrepIconId, PrepTone } from '../../types';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { Field } from '../common/Controls';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';

export function PrepCategoryModal({ dockId, onClose }: { dockId?: string; onClose: () => void }) {
  const { state, t, lang, mutate, confirm } = useApp();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<PrepIconId>('DUMBBELL');
  const [tone, setTone] = useState<PrepTone>('COND');

  const builtin = state.prepCategories.filter((c) => c.isBuiltin);
  const custom = state.prepCategories.filter((c) => !c.isBuiltin);

  const startCreate = () => {
    setEditingId(null);
    setName('');
    setIcon('ZAP');
    setTone('COND');
    setShowForm(true);
  };

  const startEdit = (cat: PrepCategory) => {
    setEditingId(cat.id);
    setName(prepCategoryName(cat, lang));
    setIcon(cat.icon);
    setTone(cat.tone);
    setShowForm(true);
  };

  const saveForm = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const existing = editingId ? state.prepCategories.find((c) => c.id === editingId) : undefined;
    const maxOrder = state.prepCategories.reduce((m, c) => Math.max(m, c.order), 0);
    const next: PrepCategory = {
      id: existing?.id ?? `custom_${uid()}`,
      nameEn: trimmed,
      nameIt: lang === 'it' ? trimmed : existing?.nameIt,
      icon,
      tone,
      isBuiltin: false,
      order: existing?.order ?? maxOrder + 1,
    };
    mutate((s) => upsertPrepCategory(s, next));
    setShowForm(false);
    setEditingId(null);
  };

  const removeCustom = async (cat: PrepCategory) => {
    if (await confirm({
      title: t.confirm.deleteTitle,
      message: fmt(t.prep.deleteCategoryMsg, { name: prepCategoryName(cat, lang) }),
      danger: true,
    })) {
      mutate((s) => deletePrepCategory(s, cat.id));
      if (editingId === cat.id) {
        setShowForm(false);
        setEditingId(null);
      }
    }
  };

  return (
    <Modal title={t.prep.manageCategories} onClose={onClose} dockId={dockId}>
      <div className="space-y-4">
        {showForm ? (
          <div className="kh-card space-y-3 p-3.5">
            <div className="text-sm font-extrabold">{editingId ? t.prep.editCategory : t.prep.newCategory}</div>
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
              <div className="flex flex-wrap gap-2">
                {PREP_TONES.map((tn) => (
                  <button
                    key={tn}
                    type="button"
                    data-tone={tn}
                    data-tone-ink
                    aria-pressed={tone === tn}
                    onClick={() => setTone(tn)}
                    className="kh-chip pressable h-9 w-9 justify-center p-0 bg-tone border-tone-border text-tone-ink"
                    aria-label={tn}
                  >
                    {tone === tn ? (
                      <Check size={15} strokeWidth={3} />
                    ) : (
                      <span className="size-3.5 rounded-full bg-tone-accent" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            </Field>
            <div className="flex gap-2 pt-1">
              <button type="button" className="kh-btn pressable flex-1" onClick={() => setShowForm(false)}>
                {t.common.cancel}
              </button>
              <button
                type="button"
                className="kh-btn pressable flex-1"
                data-variant="tone"
                data-tone={tone}
                disabled={!name.trim()}
                onClick={saveForm}
              >
                {t.common.save}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="kh-btn pressable w-full" data-variant="tone" data-tone="COND" onClick={startCreate}>
            <Plus size={16} /> {t.prep.newCategory}
          </button>
        )}

        <div className="space-y-2">
          <div className="kh-label">{t.prep.customCategories}</div>
          {custom.length > 0 ? (
            <div className="space-y-1.5">
              {custom.map((cat) => (
                <div key={cat.id} className="kh-inner flex items-center gap-2.5 px-3 py-2">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-tone text-tone-ink" data-tone={cat.tone}>
                    <PrepIcon id={cat.icon} size={16} />
                  </span>
                  <span className="min-w-0 flex-1 break-words whitespace-normal text-sm font-bold leading-snug">
                    {prepCategoryName(cat, lang)}
                  </span>
                  <button type="button" className="kh-icon-btn pressable" onClick={() => startEdit(cat)} aria-label={t.common.edit}>
                    <Pencil size={15} />
                  </button>
                  <button type="button" className="kh-icon-btn pressable" onClick={() => void removeCustom(cat)} aria-label={t.common.delete}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl bg-inset px-3 py-2.5 text-center text-xs font-medium text-muted">—</p>
          )}
        </div>

        <div className="space-y-2">
          <div className="kh-label">{t.prep.builtinCategories}</div>
          <div className="space-y-1.5">
            {builtin.map((cat) => (
              <div key={cat.id} className="kh-inner flex items-center gap-2.5 px-3 py-2">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-tone text-tone-ink" data-tone={cat.tone}>
                  <PrepIcon id={cat.icon} size={16} />
                </span>
                <span className="min-w-0 flex-1 break-words whitespace-normal text-sm font-bold leading-snug">
                  {prepCategoryName(cat, lang)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
