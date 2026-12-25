'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';

interface VirtualMediaGridProps<T> {
  items: T[];
  getItemKey: (item: T) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  hasMore?: boolean;
  loading?: boolean;
  onEndReached?: () => void;
  /** Resets GSAP row entrance tracking when category/filter changes */
  resetKey?: string;
}

const OVERSCAN_BEFORE = 2;
const OVERSCAN_AFTER = 3;

function getResponsiveLayout(width: number): { columns: number; gap: number } {
  if (width >= 1024) return { columns: 4, gap: 24 };
  if (width >= 768) return { columns: 3, gap: 16 };
  if (width >= 640) return { columns: 2, gap: 16 };
  return { columns: 2, gap: 12 };
}

function VirtualRow({
  rowKey,
  shouldAnimate,
  onAnimated,
  onMeasureNode,
  children,
}: {
  rowKey: string;
  shouldAnimate: boolean;
  onAnimated: (key: string) => void;
  onMeasureNode?: (node: HTMLDivElement | null) => void;
  children: React.ReactNode;
}) {
  const localRef = useRef<HTMLDivElement | null>(null);
  const initialAnimateRef = useRef(shouldAnimate);
  const rowKeyRef = useRef(rowKey);
  const onAnimatedRef = useRef(onAnimated);
  onAnimatedRef.current = onAnimated;

  useEffect(() => {
    const el = localRef.current;
    if (!el || !initialAnimateRef.current) return;

    onAnimatedRef.current(rowKeyRef.current);

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const tween = gsap.fromTo(
      el,
      { y: 14 },
      {
        y: 0,
        duration: 0.28,
        ease: 'power3.out',
        clearProps: 'transform',
        overwrite: 'auto',
      }
    );

    return () => {
      tween.kill();
      gsap.set(el, { clearProps: 'transform,opacity' });
    };
  }, []);

  const setRefs = (node: HTMLDivElement | null) => {
    localRef.current = node;
    onMeasureNode?.(node);
  };

  return (
    <div
      ref={setRefs}
      className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6"
    >
      {children}
    </div>
  );
}

export default function VirtualMediaGrid<T>({
  items,
  getItemKey,
  renderItem,
  hasMore = false,
  loading = false,
  onEndReached,
  resetKey = 'default',
}: VirtualMediaGridProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const firstRowRef = useRef<HTMLDivElement | null>(null);
  const animatedRowsRef = useRef<Set<string>>(new Set());
  const endReachedLockRef = useRef(false);

  const [mounted, setMounted] = useState(false);
  const [columns, setColumns] = useState(2);
  const [gap, setGap] = useState(12);
  const [rowHeight, setRowHeight] = useState(340);
  const [visibleRange, setVisibleRange] = useState({ startRow: 0, endRow: 8 });

  // Reset entrance memory when filter/tab changes
  useEffect(() => {
    animatedRowsRef.current.clear();
  }, [resetKey]);

  const rowCount = Math.ceil(items.length / columns);
  const rowStride = rowHeight + gap;

  // Release end-reached lock whenever loading finishes or item count grows
  useEffect(() => {
    if (!loading) {
      endReachedLockRef.current = false;
    }
  }, [loading, items.length]);

  // Measure viewport breakpoints and initial row height estimate
  useEffect(() => {
    setMounted(true);

    const updateLayout = () => {
      const vw = window.innerWidth;
      const layout = getResponsiveLayout(vw);
      setColumns(layout.columns);
      setGap(layout.gap);

      const containerWidth = containerRef.current?.clientWidth || Math.min(vw - 32, 1280);
      const cardWidth = (containerWidth - layout.gap * (layout.columns - 1)) / layout.columns;
      // Estimate poster aspect-[2/3] + card footer (~92px mobile / ~108px desktop)
      const footerHeight = vw < 640 ? 92 : 108;
      setRowHeight((prev) => (prev > 0 && firstRowRef.current ? prev : Math.round(cardWidth * 1.5 + footerHeight)));
    };

    updateLayout();
    window.addEventListener('resize', updateLayout, { passive: true });
    return () => window.removeEventListener('resize', updateLayout);
  }, []);

  // Dynamically measure actual rendered row height via ResizeObserver
  useEffect(() => {
    if (!mounted) return;
    const rowNode = firstRowRef.current;
    if (!rowNode || typeof ResizeObserver === 'undefined') return;

    const measure = () => {
      const h = rowNode.getBoundingClientRect().height;
      if (h > 80) {
        setRowHeight((prev) => (Math.abs(prev - h) > 2 ? Math.round(h) : prev));
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(rowNode);
    return () => ro.disconnect();
  }, [mounted, columns, items.length]);

  // Passive rAF-throttled window scroll listener for 60fps mobile virtualization
  useEffect(() => {
    if (!mounted) return;
    let rafId: number | null = null;

    const computeVisibleRows = () => {
      rafId = null;
      const container = containerRef.current;
      if (!container || rowCount === 0) return;

      const rect = container.getBoundingClientRect();
      const scrollOffset = Math.max(0, -rect.top);
      const viewportHeight = window.innerHeight;

      const nextStart = Math.max(0, Math.floor(scrollOffset / rowStride) - OVERSCAN_BEFORE);
      const nextEnd = Math.min(
        rowCount - 1,
        Math.ceil((scrollOffset + viewportHeight) / rowStride) + OVERSCAN_AFTER
      );

      setVisibleRange((prev) =>
        prev.startRow === nextStart && prev.endRow === nextEnd
          ? prev
          : { startRow: nextStart, endRow: nextEnd }
      );

      // Prefetch next page smoothly when within 3 rows of the end
      if (
        hasMore &&
        !loading &&
        onEndReached &&
        !endReachedLockRef.current &&
        nextEnd >= rowCount - 3
      ) {
        endReachedLockRef.current = true;
        onEndReached();
      }
    };

    const scheduleCompute = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(computeVisibleRows);
    };

    computeVisibleRows();
    window.addEventListener('scroll', scheduleCompute, { passive: true });
    window.addEventListener('resize', scheduleCompute, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleCompute);
      window.removeEventListener('resize', scheduleCompute);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [mounted, rowCount, rowStride, hasMore, loading, onEndReached]);

  const markRowAnimated = useMemo(
    () => (key: string) => {
      animatedRowsRef.current.add(key);
    },
    []
  );

  // SSR render: full standard responsive grid for zero hydration mismatch & instant first paint
  if (!mounted) {
    return (
      <div
        ref={containerRef}
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6"
      >
        {items.map((item, idx) => (
          <React.Fragment key={getItemKey(item)}>{renderItem(item, idx)}</React.Fragment>
        ))}
      </div>
    );
  }

  const clampedStart = Math.max(0, Math.min(visibleRange.startRow, Math.max(0, rowCount - 1)));
  const clampedEnd = Math.max(clampedStart, Math.min(visibleRange.endRow, rowCount - 1));

  const topPadding = clampedStart * rowStride;
  const bottomPadding = Math.max(0, (rowCount - 1 - clampedEnd) * rowStride);

  const renderedRows: React.ReactNode[] = [];
  for (let rowIndex = clampedStart; rowIndex <= clampedEnd; rowIndex++) {
    const startIdx = rowIndex * columns;
    const rowItems = items.slice(startIdx, startIdx + columns);
    if (rowItems.length === 0) continue;

    const firstKey = getItemKey(rowItems[0]);
    const rowKey = `${resetKey}-r${rowIndex}-${firstKey}`;
    // Skip entrance animation on the very first 2 rows so initial SSR paint stays instant
    const shouldAnimate = rowIndex >= 2 && !animatedRowsRef.current.has(rowKey);

    renderedRows.push(
      <VirtualRow
        key={rowKey}
        rowKey={rowKey}
        shouldAnimate={shouldAnimate}
        onAnimated={markRowAnimated}
        onMeasureNode={
          rowIndex === clampedStart
            ? (node) => {
                firstRowRef.current = node;
              }
            : undefined
        }
      >
        {rowItems.map((item, offset) => (
          <React.Fragment key={getItemKey(item)}>
            {renderItem(item, startIdx + offset)}
          </React.Fragment>
        ))}
      </VirtualRow>
    );
  }

  return (
    <div
      ref={containerRef}
      className="flex flex-col"
      style={{
        gap: `${gap}px`,
        paddingTop: `${topPadding}px`,
        paddingBottom: `${bottomPadding}px`,
      }}
    >
      {renderedRows}
    </div>
  );
}
