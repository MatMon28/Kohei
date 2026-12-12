import { Check, Pencil, Plus, X } from 'lucide-react';
import { type JSX, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { deleteCoachCategory, upsertCoachCategory } from '../../../context/actions';
import { restoreCoachCategoryBundle, snapshotCoachCategoryDelete } from '../../../context/coachUndoActions';
import type { CoachCategory } from '../../../types';
import { uid } from '../../../utils/ids';
import { offerRemovalUndo } from '../../../utils/undoRemoval';

export type CoachCategoryPickerProps =
  | {
      mode: 'single';
      value: string;
      onChange: (categoryId: string) => void;
    }
  | {
      mode: 'multi';
      values: string[];
      onChange: (categoryIds: string[]) => void;
    };

export function CoachCategoryPicker(props: CoachCategoryPickerProps): JSX.Element {
  const { state, mutate, confirm, t } = useApp();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');

  const handleToggleEdit = () => {
    setEditing((prev) => {
      if (prev) {
        setAdding(false);
        setNewName('');
      }
      return !prev;
    });
  };

  const handleCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const newId = uid();
    const maxOrder = state.coachCategories.reduce((m, c) => Math.max(m, c.order), 0);
    mutate((s) =>
      upsertCoachCategory(s, {
        id: newId,
        name: trimmed,
        isBuiltin: false,
        order: maxOrder + 1,
        updatedAt: new Date().toISOString(),
      }),
    );
    if (props.mode === 'single') {
      props.onChange(newId);
    } else {
      props.onChange([...props.values, newId]);
    }
    setNewName('');
    setAdding(false);
  };

  const handleDelete = async (cat: CoachCategory) => {
    if (cat.isBuiltin) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: cat.name, danger: true }))) return;
    const snap = snapshotCoachCategoryDelete(state, cat.id);
    mutate((s) => deleteCoachCategory(s, cat.id));
    if (snap) offerRemovalUndo(() => mutate((s) => restoreCoachCategoryBundle(s, snap)), { label: t.common.deleted });
    if (props.mode === 'single') {
      if (props.value === cat.id) props.onChange('');
    } else if (props.values.includes(cat.id)) {
      props.onChange(props.values.filter((id) => id !== cat.id));
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
          {t.category.title}
        </span>
        <button
          type="button"
          className="kh-mini-btn pressable !size-7"
          aria-label={editing ? t.coach.groups.doneEditingCategories : t.coach.groups.editCategories}
          title={editing ? t.coach.groups.doneEditingCategories : t.coach.groups.editCategories}
          onClick={handleToggleEdit}
        >
          {editing ? <Check size={14} /> : <Pencil size={13} />}
        </button>
      </div>

      {!editing ? (
        <div className="flex flex-wrap gap-1.5">
          {state.coachCategories.map((c) => {
            const selected = props.mode === 'single' ? props.value === c.id : props.values.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                aria-pressed={selected}
                onClick={() => {
                  if (props.mode === 'single') {
                    props.onChange(props.value === c.id ? '' : c.id);
                  } else {
                    props.onChange(
                      props.values.includes(c.id)
                        ? props.values.filter((id) => id !== c.id)
                        : [...props.values, c.id],
                    );
                  }
                }}
              >
                {c.name}
              </button>
            );
          })}
          {state.coachCategories.length === 0 && (
            <button
              type="button"
              className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
              aria-label={t.coach.groups.addCategory}
              title={t.coach.groups.addCategory}
              onClick={() => {
                setEditing(true);
                setAdding(true);
              }}
            >
              <Plus size={13} />
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {state.coachCategories.map((c) => (
              <span
                key={c.id}
                className="kh-chip !min-h-7 !px-2.5 !text-xs inline-flex items-center gap-1"
              >
                <span>{c.name}</span>
                {!c.isBuiltin && (
                  <button
                    type="button"
                    className="pressable -mr-1 inline-flex items-center justify-center rounded-full p-0.5 hover:bg-black/10"
                    aria-label={t.common.delete}
                    title={t.common.delete}
                    onClick={() => void handleDelete(c)}
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            ))}
            <button
              type="button"
              className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
              aria-label={t.coach.groups.addCategory}
              title={t.coach.groups.addCategory}
              aria-pressed={adding}
              onClick={() => setAdding((v) => !v)}
            >
              <Plus size={13} />
            </button>
          </div>

          {adding && (
            <div className="flex gap-2">
              <input
                type="text"
                className="kh-input flex-1"
                data-size="sm"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.coach.groups.categoryPlaceholder}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreate();
                  }
                }}
              />
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                data-variant="solid"
                disabled={!newName.trim()}
                onClick={handleCreate}
              >
                <Plus size={14} /> {t.common.add}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
