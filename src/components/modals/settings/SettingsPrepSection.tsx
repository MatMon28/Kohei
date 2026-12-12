import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { deletePrepCategory, restorePrepCategoryBundle, snapshotPrepCategoryDelete } from '../../../context/actions';
import { defaultPrepDock, MAX_DOCK_BUTTONS } from '../../../context/appStorage';
import { prepCategoryName, sortPrepCategories } from '../../../data/prepCategories';
import type { PrepCategory, Settings } from '../../../types';
import { fmt } from '../../../utils/search';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { Collapse } from '../../common/Collapse';
import { PrepTabIcon } from '../../common/Header';
import { PrepIcon } from '../../common/PrepIcon';
import { PrepCategoryForm } from '../../prep/PrepCategoryForm';
import { DockReorderEditor, SettingsSection, SubSection, VisibilityTileButton, type DockEditorItem } from './SettingsParts';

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

  const toDockItem = (cat: PrepCategory): DockEditorItem<string> => ({
    id: cat.id,
    label: prepCategoryName(cat, lang),
    tone: cat.tone,
    icon: <PrepIcon id={cat.icon} size={16} />,
    chipIcon: <PrepIcon id={cat.icon} size={14} />,
  });

  const dockItems = prepDock
    .map((id) => categoriesById.get(id))
    .filter((c): c is PrepCategory => Boolean(c))
    .map(toDockItem);
  const availableItems = available.map(toDockItem);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<PrepCategory | undefined>(undefined);

  const openNewForm = () => {
    setEditingCategory(undefined);
    setFormOpen(true);
  };

  const openEditForm = (cat: PrepCategory) => {
    setEditingCategory(cat);
    setFormOpen(true);
  };

  const removeCustomCategory = async (cat: PrepCategory) => {
    if (cat.isBuiltin) return;
    const ok = await confirm({
      title: t.confirm.deleteTitle,
      message: fmt(t.prep.deleteCategoryMsg, { name: prepCategoryName(cat, lang) }),
      danger: true,
    });
    if (!ok) return;
    const snap = snapshotPrepCategoryDelete(state, cat.id);
    mutate((s) => deletePrepCategory(s, cat.id));
    if (snap) {
      offerRemovalUndo(() => mutate((s) => restorePrepCategoryBundle(s, snap)));
    }
  };

  const customCategories = sortedCategories.filter((c) => !c.isBuiltin);

  return (
    <SettingsSection icon={<PrepTabIcon size={17} />} tone="HB" title={t.settings.prepPage} defaultOpen={false}>
      <SubSection title={t.settings.dock} hint={`${t.settings.dockHint} (${fmt(t.settings.dockCount, { n: prepDock.length })})`}>
        <DockReorderEditor
          items={dockItems}
          available={availableItems}
          maxItems={MAX_DOCK_BUTTONS}
          dragLabel={t.common.dragToReorder}
          removeLabel={t.common.remove}
          fullLabel={t.settings.dockFull}
          resetLabel={t.settings.resetDock}
          onReorder={reorderPrepDock}
          onRemove={(id) => patch({ prepDockButtons: prepDock.filter((entry) => entry !== id) })}
          onAdd={(id) => {
            if (prepDock.length < MAX_DOCK_BUTTONS) {
              patch({ prepDockButtons: [...prepDock, id] });
            }
          }}
          onReset={() => patch({ prepDockButtons: defaultIds })}
        />
      </SubSection>

      <SubSection title={t.settings.prepCategoriesTitle} hint={t.settings.prepCategoriesHint}>
        <div className="grid grid-cols-3 gap-1.5">
          {sortedCategories.map((cat) => {
            const active = !hiddenSet.has(cat.id);
            return (
              <VisibilityTileButton
                key={cat.id}
                active={active}
                tone={cat.tone}
                icon={<PrepIcon id={cat.icon} size={18} />}
                label={prepCategoryName(cat, lang)}
                onToggle={() => {
                  const next = active
                    ? [...(settings.hiddenPrepCategories ?? []), cat.id]
                    : (settings.hiddenPrepCategories ?? []).filter((id) => id !== cat.id);
                  patch({ hiddenPrepCategories: next });
                }}
              />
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

        <Collapse open={formOpen}>
          <PrepCategoryForm
            key={editingCategory?.id ?? 'new'}
            variant="compact"
            initialCategory={editingCategory}
            onSaved={() => {
              setFormOpen(false);
              setEditingCategory(undefined);
            }}
            onCancel={() => setFormOpen(false)}
          />
        </Collapse>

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
                  title={t.common.edit}
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-7"
                  onClick={() => void removeCustomCategory(cat)}
                  aria-label={t.common.delete}
                  title={t.common.delete}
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
