import { Maximize2, RectangleHorizontal, SquareSplitVertical, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import type { FocusToolSize } from '../../storage/focusSession';
import { cn } from '../../utils/cn';

/**
 * Compact per-widget header bar with Strip / Half / Full layout switches and Close button.
 * Works across all 9 styles (using `data-tone-ink` for Minimal tinting).
 */
export function FocusWidgetHeader({
  title,
  icon,
  size,
  onSizeChange,
  onClose,
  extraActions,
  compact = false,
}: {
  title: string;
  icon: ReactNode;
  size: FocusToolSize;
  onSizeChange: (next: FocusToolSize) => void;
  onClose: () => void;
  extraActions?: ReactNode;
  compact?: boolean;
}) {
  const { t } = useApp();

  return (
    <div className={cn('flex flex-none items-center gap-1.5', compact ? 'px-2.5 py-1.5' : 'px-3 py-2')}>
      <span className="grid size-6 flex-none place-items-center" data-tone-ink aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-xs font-extrabold uppercase tracking-[0.06em]" data-tone-ink>
        {title}
      </span>
      {extraActions}
      <div className="flex flex-none items-center gap-0.5" role="group" aria-label={t.focus.layoutControls}>
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          aria-pressed={size === 'STRIP'}
          onClick={() => onSizeChange('STRIP')}
          aria-label={t.focus.layoutStrip}
          title={t.focus.layoutStrip}
          data-toggle-hold-label={t.focus.layoutStrip}
        >
          <RectangleHorizontal size={13} />
        </button>
        <button
          type="button"
          className={cn(
            'kh-tile-btn pressable !size-7',
            size === 'HALF' && 'bg-card text-ink ring-1 ring-tone-border',
          )}
          aria-pressed={size === 'HALF'}
          onClick={() => onSizeChange('HALF')}
          aria-label={t.focus.layoutHalf}
          title={t.focus.layoutHalf}
          data-toggle-hold-label={t.focus.layoutHalf}
        >
          <SquareSplitVertical size={13} />
        </button>
        {!compact && (
          <button
            type="button"
            className={cn(
              'kh-tile-btn pressable !size-7',
              size === 'FULL' && 'bg-card text-ink ring-1 ring-tone-border',
            )}
            aria-pressed={size === 'FULL'}
            onClick={() => onSizeChange('FULL')}
            aria-label={t.focus.layoutFull}
            title={t.focus.layoutFull}
            data-toggle-hold-label={t.focus.layoutFull}
          >
            <Maximize2 size={13} />
          </button>
        )}
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={onClose}
          aria-label={t.common.close}
          title={t.common.close}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

/**
 * Shared compact `STRIP` bar for Focus widgets with tone icon, custom summary children,
 * optional trailing actions, expand-to-Half button, and Close button.
 */
export function FocusWidgetStrip({
  tone,
  widgetAttrs,
  icon,
  children,
  actions,
  onExpandHalf,
  onClose,
}: {
  tone: string;
  widgetAttrs: Record<string, string>;
  icon: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  onExpandHalf: () => void;
  onClose: () => void;
}) {
  const { t } = useApp();

  return (
    <section
      data-tone={tone}
      {...widgetAttrs}
      className="kh-tile flex items-center gap-2 px-2.5 py-1.5"
    >
      <span className="grid size-7 flex-none place-items-center" data-tone-ink aria-hidden="true">
        {icon}
      </span>
      {children}
      <div className="flex flex-none items-center gap-1">
        {actions}
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={onExpandHalf}
          aria-label={t.focus.layoutHalf}
          title={t.focus.layoutHalf}
        >
          <Maximize2 size={13} />
        </button>
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={onClose}
          aria-label={t.common.close}
          title={t.common.close}
        >
          <X size={14} />
        </button>
      </div>
    </section>
  );
}
