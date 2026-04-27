import { useState, useCallback, useEffect, useRef } from 'react';

interface UseInfiniteScrollOptions {
  initialSize?: number;
  loadMoreSize?: number;
  threshold?: number;
}

export function useInfiniteScroll<T>(
  items: T[],
  options: UseInfiniteScrollOptions = {}
) {
  const {
    initialSize = 12,
    loadMoreSize = 12,
    threshold = 0.1,
  } = options;

  const [displayedItems, setDisplayedItems] = useState<T[]>(items.slice(0, initialSize));
  const [hasMore, setHasMore] = useState(items.length > initialSize);
  // The sentinel is always mounted so observerTarget.current is never null after first render
  const observerTarget = useRef<HTMLDivElement>(null);
  const hasMoreRef = useRef(hasMore);

  // Keep hasMoreRef in sync so the observer callback always reads the latest value
  useEffect(() => {
    hasMoreRef.current = hasMore;
  });

  // Update displayed items when source items change
  useEffect(() => {
    setDisplayedItems(items.slice(0, initialSize));
    setHasMore(items.length > initialSize);
  }, [items, initialSize]);

  const loadMore = useCallback(() => {
    setDisplayedItems((prev) => {
      const nextIndex = prev.length + loadMoreSize;
      const newItems = items.slice(0, nextIndex);
      const moreLeft = nextIndex < items.length;
      setHasMore(moreLeft);
      hasMoreRef.current = moreLeft;
      return newItems;
    });
  }, [items, loadMoreSize]);

  // Set up the observer once — it uses hasMoreRef so it never goes stale
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMoreRef.current) {
          loadMore();
        }
      },
      { threshold }
    );

    const target = observerTarget.current;
    if (target) observer.observe(target);

    return () => {
      if (target) observer.unobserve(target);
    };
  // loadMore and threshold are the only things that should recreate the observer
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadMore, threshold]);

  return {
    displayedItems,
    hasMore,
    loadMore,
    observerTarget,
  };
}
