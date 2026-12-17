import { useEffect, useRef, useState, type ReactNode } from 'react';
import { scheduleExpandScroll, type ScrollFocusAlign } from '../../utils/scrollToTile';
import { prefersReducedMotion } from '../../utils/spring';

/**
 * Inline expand / collapse without measuring heights (grid 0fr -> 1fr). The children are mounted the first time
 * the row opens and removed again once it has finished closing, so collapsed rows cost nothing.
 */
export function Collapse({
  open,
  keepMounted = false,
  autoScroll = true,
  scrollAlign = 'center',
  children,
}: {
  open: boolean;
  keepMounted?: boolean;
  autoScroll?: boolean;
  scrollAlign?: ScrollFocusAlign;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(open || keepMounted);
  const rootRef = useRef<HTMLDivElement>(null);
  const prevOpenRef = useRef(open);

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;
    if (!wasOpen && open && autoScroll) {
      return scheduleExpandScroll(() => rootRef.current?.parentElement ?? rootRef.current, { align: scrollAlign });
    }
    return undefined;
  }, [open, autoScroll, scrollAlign]);

  const reduced = prefersReducedMotion();
  if ((open || keepMounted) && !mounted && !reduced) setMounted(true);
  const showChildren = open || keepMounted || (mounted && !reduced);
  return (
    <div
      ref={rootRef}
      className="kh-collapse"
      data-open={open}
      onTransitionEnd={(event) => {
        if (!keepMounted && !open && event.target === event.currentTarget) setMounted(false);
      }}
    >
      <div inert={!open}>{showChildren ? children : null}</div>
    </div>
  );
}
