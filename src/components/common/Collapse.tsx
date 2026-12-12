import { useState, type ReactNode } from 'react';
import { prefersReducedMotion } from '../../utils/spring';

/**
 * Inline expand / collapse without measuring heights (grid 0fr -> 1fr). The children are mounted the first time
 * the row opens and removed again once it has finished closing, so collapsed rows cost nothing.
 */
export function Collapse({ open, keepMounted = false, children }: { open: boolean; keepMounted?: boolean; children: ReactNode }) {
  const [mounted, setMounted] = useState(open || keepMounted);
  const reduced = prefersReducedMotion();
  if ((open || keepMounted) && !mounted && !reduced) setMounted(true);
  const showChildren = open || keepMounted || (mounted && !reduced);
  return (
    <div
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
