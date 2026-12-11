import { Undo2 } from 'lucide-react';
import { useEffect, useState, type RefObject } from 'react';
import { useAppUi } from '../../context/AppContext';
import { TAB_TONE } from '../../data/apparatus';
import { cn } from '../../utils/cn';

/**
 * Shared coloured return-arrow button used in Training's DayNavigator and Plan's week navigator
 * whenever the user is viewing a day/week other than today/current week.
 */
export function ReturnToTodayButton({
  label,
  onClick,
  tone,
  className,
}: {
  label: string;
  onClick: () => void;
  tone?: string;
  className?: string;
}) {
  const { activeTab } = useAppUi();
  const resolvedTone = tone ?? TAB_TONE[activeTab] ?? 'FX';
  return (
    <button
      type="button"
      className={cn('kh-btn pressable h-11 w-11 shrink-0 !rounded-full !p-0', className)}
      data-variant="tone"
      data-tone={resolvedTone}
      data-tone-ink
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      <Undo2 size={18} />
    </button>
  );
}

/**
 * Returns true when the container is wide enough to place the return button to the left
 * of the navigator pill without crowding/truncating it.
 */
export function useFitsSideButton(ref: RefObject<HTMLElement | null>, minWidth = 368): boolean {
  const [fits, setFits] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setFits(el.clientWidth >= minWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, minWidth]);

  return fits;
}
