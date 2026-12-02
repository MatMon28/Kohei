import { Check, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { fmt } from '../../utils/search';

export type SelectorMode = 'routine' | 'vault' | 'skills';

interface SelectorActionBarProps {
  mode: SelectorMode;
  count: number;
  onAdd: () => void;
  onRemove?: () => void;
  /** Wrap as a standalone rounded bar (used in SkillDetailModal and ImageLightbox). */
  standalone?: boolean;
}

/** Shared Add / Added (+ copy) action bar used by ElementSelectorModal, SkillDetailModal, and ImageLightbox. */
export function SelectorActionBar({ mode, count, onAdd, onRemove, standalone }: SelectorActionBarProps) {
  const { t } = useApp();
  const wrapperClass = standalone
    ? `w-full overflow-hidden rounded-[var(--inner-radius)] border ${count > 0 ? 'border-tone-border' : 'border-line'}`
    : `border-t ${count > 0 ? 'border-tone-border' : 'border-line'}`;

  return (
    <div className={wrapperClass}>
      {count === 0 ? (
        <button
          type="button"
          className="flex min-h-10 w-full items-center justify-center gap-1.5 bg-inset px-3 text-xs font-extrabold text-ink transition-colors hover:bg-hover"
          onClick={onAdd}
        >
          <Plus size={15} strokeWidth={2.8} />
          {mode === 'vault' ? t.selector.selectVault : t.selector.addElement}
        </button>
      ) : (
        <div className="flex items-stretch bg-tone text-tone-ink">
          <button
            type="button"
            className="flex min-h-10 flex-1 items-center justify-center gap-1.5 px-3 text-xs font-extrabold hover:brightness-95"
            onClick={onRemove}
          >
            <Check size={15} strokeWidth={3} />
            {mode === 'routine' && count > 1
              ? fmt(t.selector.addedCount, { n: count })
              : t.selector.added}
          </button>
          {mode === 'routine' && (
            <button
              type="button"
              className="flex w-11 flex-none items-center justify-center border-l border-tone-border hover:brightness-95"
              aria-label={t.selector.addDuplicate}
              title={t.selector.addDuplicate}
              onClick={onAdd}
            >
              <Plus size={16} strokeWidth={2.8} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
