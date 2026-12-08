import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { useTileExpanded } from '../../utils/expandedStore';
import { Collapse } from '../common/Collapse';

/** Option 1 (Training Tile) stats card: pastel `--tone-bg` outer tile with crisp `.kh-inner` body. */
export function StatCard({
  id,
  keyPrefix = 'stats:',
  title,
  icon,
  tone,
  headerMeta,
  defaultOpen = false,
  summary,
  children,
}: {
  id: string;
  keyPrefix?: string;
  title: string;
  icon: ReactNode;
  tone: string;
  headerMeta?: ReactNode;
  defaultOpen?: boolean;
  summary?: ReactNode;
  children: ReactNode;
}) {
  const { toggleExpanded } = useApp();
  const key = `${keyPrefix}${id}`;
  const storeKey = defaultOpen ? `collapsed:${key}` : key;
  const stored = useTileExpanded(storeKey);
  const open = defaultOpen ? !stored : stored;

  return (
    <section className="kh-tile overflow-hidden" data-tone={tone} aria-label={title}>
      <button
        type="button"
        className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left"
        onClick={() => toggleExpanded(storeKey)}
        aria-expanded={open}
      >
        <span className="kh-tile-icon !size-7" data-tone-ink>{icon}</span>
        <span className="min-w-0 flex-1 truncate text-base font-extrabold tracking-tight" data-tone-ink>{title}</span>
        {headerMeta !== undefined && headerMeta !== null && (
          <span className="flex-none text-xs font-bold tabular-nums opacity-85" data-tone-ink>{headerMeta}</span>
        )}
        <ChevronDown
          size={17}
          className={cn('kh-tile-chevron flex-none transition-transform duration-200', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      {summary !== undefined && summary !== null && (
        <div className="px-2.5 pb-2.5">
          <div className="kh-inner px-3.5 py-3 text-ink">{summary}</div>
        </div>
      )}
      <Collapse open={open}>
        <div className="px-2.5 pb-2.5">
          <div className="kh-inner px-3.5 py-3.5 text-ink">{children}</div>
        </div>
      </Collapse>
    </section>
  );
}
