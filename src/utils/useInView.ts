import { useEffect, useRef, useState, type RefObject } from 'react';

const OBSERVER_SUPPORTED = typeof IntersectionObserver !== 'undefined';

/** Defers rendering remote/local mask artwork until the element nears the viewport. */
export function useInView<T extends HTMLElement>(rootMargin = '200px'): [RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(!OBSERVER_SUPPORTED);

  useEffect(() => {
    if (!OBSERVER_SUPPORTED || inView) return;
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [inView, rootMargin]);

  return [ref, inView];
}
