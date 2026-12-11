import { useEffect, useRef, useState, type RefObject } from 'react';

export function useInfiniteSlice<T>(
  items: readonly T[],
  resetKey: string,
  pageSize = 25,
): {
  visibleItems: T[];
  hasMore: boolean;
  sentinelRef: RefObject<HTMLDivElement | null>;
} {
  const [seenKey, setSeenKey] = useState(resetKey);
  const [visibleCount, setVisibleCount] = useState(pageSize);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setVisibleCount(pageSize);
  }

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const hasMore = visibleCount < items.length;

  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === 'undefined') return;
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => count + pageSize);
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, visibleCount, pageSize]);

  return {
    visibleItems: items.slice(0, visibleCount),
    hasMore,
    sentinelRef,
  };
}
