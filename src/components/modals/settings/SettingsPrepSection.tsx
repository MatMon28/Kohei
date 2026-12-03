import { GripVertical, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { deletePrepCategory, upsertPrepCategory } from '../../../context/actions';
import { defaultPrepDock, MAX_DOCK_BUTTONS } from '../../../context/appStorage';
import { PREP_ICONS, PREP_TONES, prepCategoryName, sortPrepCategories } from '../../../data/prepCategories';
import type { PrepCategory, PrepIconId, PrepTone, Settings } from '../../../types';
import { cn } from '../../../utils/cn';
import { uid } from '../../../utils/ids';
import { fmt } from '../../../utils/search';
import { usePointerReorder } from '../../../utils/usePointerReorder';
import { PrepTabIcon } from '../../common/Header';
import { PrepIcon } from '../../common/PrepIcon';
import { SettingsSection, SubSection } from './SettingsParts';

export function SettingsPrepSection({
  patch,
}: {
  patch: (change: Partial<Settings>) => void;
}) {
  const { state, mutate, t, lang, confirm } = useApp();
  const { settings } = state;

  const sortedCategories = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);
  const categoriesById = useMemo(() => new Map(sortedCategories.map((c) => [c.id, c])), [sortedCategories]);

  const defaultIds = useMemo(() => defaultPrepDock(sortedCategories.map((c) => c.id)), [sortedCategories]);
  const prepDock = useMemo(() => {
    const raw = settings.prepDockButtons;
    if (!raw || raw.length === 0) return defaultIds;
    const valid = raw.filter((id) => categoriesById.has(id));
    return valid.length > 0 ? valid.slice(0, MAX_DOCK_BUTTONS) : defaultIds;
  }, [settings.prepDockButtons, categoriesById, defaultIds]);

  const available = sortedCategories.filter((c) => !prepDock.includes(c.id));
  const hiddenSet = new Set(settings.hiddenPrepCategories ?? []);

  const reorderPrepDock = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= prepDock.length || to >= prepDock.length) return;
    const next = [...prepDock];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    patch({ prepDockButtons: next });
  };
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(prepDock.length, reorderPrepDock);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<PrepIconId>('DUMBBELL');
  const [tone, setTone] = useState<PrepTone>('COND');

  const openNewForm = () => {
    setEditingId(null);
    setName('');
    setIcon('DUMBBELL');
    setTone('COND');
    setFormOpen(true);
  };

  const openEditForm = (cat: PrepCategory) => {
    setEditingId(cat.id);
    setName(prepCategoryName(cat, lang));
    setIcon(cat.icon);
    setTone(cat.tone);
    setFormOpen(true);
  };

  const saveCategory = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const existing = editingId ? state.prepCategories.find((c) => c.id === editingId) : undefined;
    const maxOrder = state.prepCategories.reduce((m, c) => Math.max(m, c.order), 0);
    const nextCat: PrepCategory = {
      id: existing?.id ?? `cat_${uid()}`,
      nameEn: existing ? (lang === 'en' ? trimmed : existing.nameEn) : trimmed,
      nameIt: existing ? (lang === 'it' ? trimmed : existing.nameIt) : trimmed,
      icon,
      tone,
      isBuiltin: existing?.isBuiltin ?? false,
      order: existing?.order ?? maxOrder + 1,
    };
    mutate((s) => upsertPrepCategory(s, nextCat));
    setFormOpen(false);
    setEditingId(null);
    setName('');
  };

  const removeCustomCategory = async (cat: PrepCategory) => {
    if (cat.isBuiltin) return;
    const ok = await confirm({
      title: t.confirm.deleteTitle,
      message: fmt(t.prep.deleteCategoryMsg, { name: prepCategoryName(cat, lang) }),
      danger: true,
    });
    if (ok) mutate((s) => deletePrepCategory(s, cat.id));
  };

  const customCategories = sortedCategories.filter((c) => !c.isBuiltin);

  return (
    <SettingsSection icon={<PrepTabIcon size={17} />} tone="HB" title={t.settings.prepPage} defaultOpen={false}>
      <SubSection title={t.settings.dock} hint={`${t.settings.dockHint} (${fmt(t.settings.dockCount, { n: prepDock.length })})`}>
        <ol className="space-y-1.5">
          {prepDock.map((catId, index) => {
            const cat = categoriesById.get(catId);
            if (!cat) return null;
            const label = prepCategoryName(cat, lang);
            const dragging = dragIndex === index;
            return (
              <li
                key={cat.id}
                ref={registerRow(index)}
                {...getRowDragProps(index)}
                className={cn('flex items-center gap-1.5 rounded-2xl bg-inset p-1.5 transition-shadow', dragging && 'shadow-lg ring-2 ring-tone-border')}
              >
                <button
                  type="button"
                  className="kh-mini-btn !size-8 cursor-grab active:cursor-grabbing text-muted"
                  aria-label={`${t.common.dragToReorder}: ${label}`}
                  title={t.common.dragToReorder}
                  {...getHandleProps(index)}
                >
                  <GripVertical size={15} />
                </button>
                <span
                  data-tone={cat.tone}
                  data-tone-ink
                  className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink shadow-[inset_0_0_0_var(--tile-border-width)_var(--tone-border)]"
                >
                  <PrepIcon id={cat.icon} size={16} />
                </span>
                <span className="min-w-0 flex-1 break-words whitespace-normal text-xs font-extrabold leading-snug">
                  {label}
                </span>
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-8"
                  disabled={prepDock.length <= 1}
                  onClick={() => patch({ prepDockButtons: prepDock.filter((id) => id !== cat.id) })}
                  aria-label={`${t.common.remove}: ${label}`}
                >
                  <X size={15} />
                </button>
              </li>
            );
          })}
        </ol>

        {available.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {available.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="kh-chip pressable"
                data-tone={cat.tone}
                disabled={prepDock.length >= MAX_DOCK_BUTTONS}
                title={prepDock.length >= MAX_DOCK_BUTTONS ? t.settings.dockFull : undefined}
                onClick={() => {
                  if (prepDock.length < MAX_DOCK_BUTTONS) {
                    patch({ prepDockButtons: [...prepDock, cat.id] });
                  }
                }}
              >
                <Plus size={13} strokeWidth={2.8} /> <PrepIcon id={cat.icon} size={14} /> {prepCategoryName(cat, lang)}
              </button>
            ))}
          </div>
        )}

        {prepDock.length >= MAX_DOCK_BUTTONS && available.length > 0 && (
          <p className="text-xs font-medium text-muted">{t.settings.dockFull}</p>
        )}

        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          onClick={() => patch({ prepDockButtons: defaultIds })}
        >
          {t.settings.resetDock}
        </button>
      </SubSection>

      <SubSection title={t.settings.prepCategoriesTitle} hint={t.settings.prepCategoriesHint}>
        <div className="grid grid-cols-3 gap-1.5">
          {sortedCategories.map((cat) => {
            const active = !hiddenSet.has(cat.id);
            const label = prepCategoryName(cat, lang);
            return (
              <button
                key={cat.id}
                type="button"
                data-tone={active ? cat.tone : undefined}
                aria-pressed={active}
                onClick={() => {
                  const next = active
                    ? [...(settings.hiddenPrepCategories ?? []), cat.id]
                    : (settings.hiddenPrepCategories ?? []).filter((id) => id !== cat.id);
                  patch({ hiddenPrepCategories: next });
                }}
                className={cn(
                  'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                  active
                    ? 'border-tone-border bg-tone text-tone-ink'
                    : 'border-line bg-inset text-muted opacity-65 hover:bg-hover',
                )}
              >
                <span data-tone-ink={active ? '' : undefined}><PrepIcon id={cat.icon} size={18} /></span>
                <span className="line-clamp-2 text-[11px] font-extrabold leading-tight">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-1">
          <button
            type="button"
            className="kh-btn pressable"
            data-size="sm"
            onClick={() => (formOpen ? setFormOpen(false) : openNewForm())}
          >
            {formOpen ? <X size={14} /> : <Plus size={14} strokeWidth={2.8} />} {t.settings.prepNewCategory}
          </button>
        </div>

        {formOpen && (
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
              <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => setFormOpen(false)}>
                {t.common.cancel}
              </button>
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                data-variant="solid"
                disabled={!name.trim()}
                onClick={saveCategory}
              >
                {t.common.save}
              </button>
            </div>
          </div>
        )}

        {customCategories.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {customCategories.map((cat) => (
              <div key={cat.id} className="flex items-center gap-2 rounded-2xl bg-inset px-2.5 py-1.5">
                <span data-tone={cat.tone} data-tone-ink className="grid size-7 flex-none place-items-center rounded-full bg-tone text-tone-ink">
                  <PrepIcon id={cat.icon} size={14} />
                </span>
                <span className="min-w-0 flex-1 truncate text-xs font-extrabold">{prepCategoryName(cat, lang)}</span>
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-7"
                  onClick={() => openEditForm(cat)}
                  aria-label={t.common.edit}
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-7 !text-fail-accent"
                  onClick={() => void removeCustomCategory(cat)}
                  aria-label={t.common.delete}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </SubSection>
    </SettingsSection>
  );
}
