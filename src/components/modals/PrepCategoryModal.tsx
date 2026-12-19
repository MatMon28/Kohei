import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { deletePrepCategory, restorePrepCategoryBundle, snapshotPrepCategoryDelete } from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { PrepCategory } from '../../types';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint } from '../common/Tile';
import { PrepCategoryForm } from '../prep/PrepCategoryForm';

export function PrepCategoryModal({ dockId, onClose }: { dockId?: string; onClose: () => void }) {
  const { state, t, lang, mutate, confirm } = useApp();
  const [editingCategory, setEditingCategory] = useState<PrepCategory | undefined>(undefined);
  const [showForm, setShowForm] = useState(false);

  const builtin = state.prepCategories.filter((c) => c.isBuiltin);
  const custom = state.prepCategories.filter((c) => !c.isBuiltin);

  const startCreate = () => {
    setEditingCategory(undefined);
    setShowForm(true);
  };

  const startEdit = (cat: PrepCategory) => {
    setEditingCategory(cat);
    setShowForm(true);
  };

  const removeCustom = async (cat: PrepCategory) => {
    if (await confirm({
      title: t.confirm.deleteTitle,
      message: fmt(t.prep.deleteCategoryMsg, { name: prepCategoryName(cat, lang) }),
      danger: true,
    })) {
      const snap = snapshotPrepCategoryDelete(state, cat.id);
      mutate((s) => deletePrepCategory(s, cat.id));
      if (snap) {
        offerRemovalUndo(() => mutate((s) => restorePrepCategoryBundle(s, snap)));
      }
      if (editingCategory?.id === cat.id) {
        setShowForm(false);
        setEditingCategory(undefined);
      }
    }
  };

  return (
    <Modal title={t.prep.manageCategories} onClose={onClose} dockId={dockId}>
      <div className="space-y-4">
        {showForm ? (
          <PrepCategoryForm
            key={editingCategory?.id ?? 'new'}
            variant="card"
            initialCategory={editingCategory}
            defaultIcon="ZAP"
            onSaved={() => {
              setShowForm(false);
              setEditingCategory(undefined);
            }}
            onCancel={() => setShowForm(false)}
          />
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
                  <button type="button" className="kh-mini-btn pressable" onClick={() => startEdit(cat)} title={t.common.edit} aria-label={t.common.edit}>
                    <Pencil size={15} />
                  </button>
                  <button type="button" className="kh-mini-btn pressable" onClick={() => void removeCustom(cat)} title={t.common.delete} aria-label={t.common.delete}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyHint variant="inset">—</EmptyHint>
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
