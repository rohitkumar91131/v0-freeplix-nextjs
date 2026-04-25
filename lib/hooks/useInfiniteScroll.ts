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
    threshold = 0.8,
  } = options;

  const [displayedItems, setDisplayedItems] = useState<T[]>(items.slice(0, initialSize));
  const [hasMore, setHasMore] = useState(items.length > initialSize);
  const observerTarget = useRef<HTMLDivElement>(null);

  // Update displayed items when source items change
  useEffect(() => {
    setDisplayedItems(items.slice(0, initialSize));
    setHasMore(items.length > initialSize);
  }, [items, initialSize]);

  const loadMore = useCallback(() => {
    setDisplayedItems((prev) => {
      const nextIndex = prev.length + loadMoreSize;
      const newItems = items.slice(0, nextIndex);
      setHasMore(nextIndex < items.length);
      return newItems;
    });
  }, [items, loadMoreSize]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore) {
          loadMore();
        }
      },
      { threshold }
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    return () => {
      if (observerTarget.current) {
        observer.unobserve(observerTarget.current);
      }
    };
  }, [hasMore, loadMore, threshold]);

  return {
    displayedItems,
    hasMore,
    loadMore,
    observerTarget,
  };
}
