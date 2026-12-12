import type { PointerEvent as ReactPointerEvent, ReactElement } from 'react';
import { cn } from '../../utils/cn';
import type { WidgetResizeSnapHint } from '../../utils/widgetResizeSnap';

/** Drag-resize separator bar shared by floating Focus and Coach widget panes. */
export function WidgetResizeHandle({
  snapHint,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: {
  snapHint: WidgetResizeSnapHint;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => void;
}): ReactElement {
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      style={{ touchAction: 'none' }}
      className="flex h-4 w-full flex-none cursor-row-resize items-center justify-center select-none"
    >
      <span
        className={cn(
          'h-[4px] rounded-full transition-[width,background-color] duration-150',
          snapHint ? 'w-16 bg-ink/65' : 'w-11 bg-muted/45',
        )}
      />
    </div>
  );
}
