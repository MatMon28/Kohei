import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { useTileExpanded } from '../../utils/expandedStore';
import { Collapse } from '../common/Collapse';

/** Compressed-first stats card: headline and compact visual always visible, breakdown on expand. */
export function StatCard({
  id,
  keyPrefix = 'stats:',
  title,
  icon,
  tone,
  summary,
  children,
}: {
  id: string;
  keyPrefix?: string;
  title: string;
  icon: ReactNode;
  tone: string;
  summary: ReactNode;
  children: ReactNode;
}) {
  const { toggleExpanded, t } = useApp();
  const key = `${keyPrefix}${id}`;
  const open = useTileExpanded(key);
  return (
    <section className="kh-card" data-tone={tone} aria-label={title}>
      <button type="button" className="flex w-full items-center gap-3 px-4 pb-2 pt-3.5 text-left" onClick={() => toggleExpanded(key)} aria-expanded={open}>
        <span data-tone-ink className="grid size-9 flex-none place-items-center rounded-full bg-tone text-tone-ink">{icon}</span>
        <span className="min-w-0 flex-1 truncate text-base font-extrabold tracking-tight">{title}</span>
        <span className="flex-none text-xs font-bold text-muted">{open ? t.common.hide : t.common.show}</span>
        <ChevronDown size={15} className={cn('flex-none text-muted/60 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <div className="px-4 pb-4 text-ink">{summary}</div>
      <Collapse open={open}>
        <div className="border-t border-line px-4 py-4 text-ink">{children}</div>
      </Collapse>
    </section>
  );
}
