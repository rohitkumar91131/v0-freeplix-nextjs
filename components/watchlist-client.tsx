'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Header from '@/components/header';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Bookmark,
  CheckCircle,
  Trash2,
  GripVerticalIcon,
  LayoutGrid,
  ListOrdered,
  ChevronUp,
  ChevronDown,
} from '@/components/icons';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { sortWatchlistItems } from '@/lib/watchlist-order';
import type { ServerWatchlistItem } from '@/lib/user-data-server';

interface WatchlistClientProps {
  initialItems: ServerWatchlistItem[];
  authenticated: boolean;
}

type ViewMode = 'grid' | 'list';

interface ActiveDragState {
  key: string;
  item: ServerWatchlistItem;
  startIndex: number;
  currentIndex: number;
  pointerX: number;
  pointerY: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

function itemKey(item: { id: number; type: 'movie' | 'tv' }): string {
  return `${item.type}-${String(item.id)}`;
}

function reorderArray<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export default function WatchlistClient({ initialItems, authenticated }: WatchlistClientProps) {
  const {
    mongoSynced,
    watchlist,
    removeFromWatchlist,
    addToAlreadyWatched,
    reorderWatchlist,
  } = useBackendActions();

  const [hydrated, setHydrated] = useState(false);
  const [hasLocallyReordered, setHasLocallyReordered] = useState(false);
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(new Set());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [dragItems, setDragItems] = useState<ServerWatchlistItem[] | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragItemsRef = useRef<ServerWatchlistItem[] | null>(null);
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const suppressNextClickRef = useRef(false);
  const autoScrollRafRef = useRef<number | null>(null);

  useEffect(() => {
    setHydrated(true);
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (autoScrollRafRef.current !== null) cancelAnimationFrame(autoScrollRafRef.current);
    };
  }, []);

  const showStatus = useCallback((message: string) => {
    setStatusMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setStatusMessage(null), 2400);
  }, []);

  const baseItems = useMemo(() => {
    const raw = authenticated
      ? mongoSynced || hasLocallyReordered
        ? watchlist
        : initialItems
      : hydrated
        ? watchlist
        : initialItems;
    return sortWatchlistItems(raw);
  }, [authenticated, mongoSynced, hasLocallyReordered, watchlist, initialItems, hydrated]);

  const displayedItems = useMemo(() => {
    const source = dragItems ?? baseItems;
    return source.filter((item) => !removedKeys.has(itemKey(item)));
  }, [dragItems, baseItems, removedKeys]);

  const setItemNodeRef = useCallback((key: string, node: HTMLDivElement | null) => {
    if (node) {
      itemRefs.current.set(key, node);
    } else {
      itemRefs.current.delete(key);
    }
  }, []);

  const handleRemove = (item: { id: number; type: 'movie' | 'tv'; title: string }) => {
    const key = itemKey(item);
    setRemovedKeys((prev) => new Set(prev).add(key));
    removeFromWatchlist(item.id, item.type);
    showStatus(`Removed "${item.title}" from Watchlist`);
  };

  const handleMarkAsWatched = (item: ServerWatchlistItem) => {
    const key = itemKey(item);
    setRemovedKeys((prev) => new Set(prev).add(key));
    addToAlreadyWatched({
      id: item.id,
      type: item.type,
      title: item.title,
      poster_path: item.poster_path,
      addedAt: Date.now(),
    });
    showStatus(`Marked "${item.title}" as Watched`);
  };

  const handleStepMove = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= displayedItems.length) return;
    const item = displayedItems[index];
    const reordered = reorderArray(displayedItems, index, targetIndex);
    setHasLocallyReordered(true);
    reorderWatchlist(reordered);
    showStatus(`Moved "${item.title}" to #${targetIndex + 1}`);
  };

  const findTargetIndexAtPoint = useCallback(
    (clientX: number, clientY: number, currentList: ServerWatchlistItem[], draggedKey: string) => {
      let directHitIndex = -1;
      let closestIndex = -1;
      let closestDistSq = Infinity;

      for (let i = 0; i < currentList.length; i++) {
        const key = itemKey(currentList[i]);
        const el = itemRefs.current.get(key);
        if (!el) continue;
        const rect = el.getBoundingClientRect();

        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          directHitIndex = i;
          break;
        }

        if (key === draggedKey) continue;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const distSq = dx * dx + dy * dy;
        const maxDist = Math.max(rect.width, rect.height) * 0.72;
        if (distSq < closestDistSq && distSq <= maxDist * maxDist) {
          closestDistSq = distSq;
          closestIndex = i;
        }
      }

      if (directHitIndex !== -1) return directHitIndex;
      return closestIndex;
    },
    []
  );

  const startPointerDrag = useCallback(
    (
      e: React.PointerEvent,
      item: ServerWatchlistItem,
      index: number,
      immediate: boolean
    ) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (displayedItems.length < 2) return;

      const key = itemKey(item);
      const cardEl = itemRefs.current.get(key);
      if (!cardEl) return;

      const rect = cardEl.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const offsetX = startX - rect.left;
      const offsetY = startY - rect.top;

      let dragActivated = false;

      const activateDrag = (clientX: number, clientY: number) => {
        dragActivated = true;
        suppressNextClickRef.current = true;
        const initialList = [...displayedItems];
        dragItemsRef.current = initialList;
        setDragItems(initialList);

        const nextDrag: ActiveDragState = {
          key,
          item,
          startIndex: index,
          currentIndex: index,
          pointerX: clientX,
          pointerY: clientY,
          offsetX,
          offsetY,
          width: rect.width,
          height: rect.height,
        };
        activeDragRef.current = nextDrag;
        setActiveDrag(nextDrag);

        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';

        // Edge auto-scroll loop while dragging
        const tickAutoScroll = () => {
          const drag = activeDragRef.current;
          if (!drag) {
            autoScrollRafRef.current = null;
            return;
          }
          const edgeThreshold = 84;
          const topThreshold = 132;
          const viewportHeight = window.innerHeight;
          let scrollDelta = 0;

          if (drag.pointerY < topThreshold) {
            const ratio = Math.min(1, (topThreshold - drag.pointerY) / topThreshold);
            scrollDelta = -Math.ceil(14 * ratio);
          } else if (drag.pointerY > viewportHeight - edgeThreshold) {
            const ratio = Math.min(
              1,
              (drag.pointerY - (viewportHeight - edgeThreshold)) / edgeThreshold
            );
            scrollDelta = Math.ceil(14 * ratio);
          }

          if (scrollDelta !== 0) {
            window.scrollBy(0, scrollDelta);
          }
          autoScrollRafRef.current = requestAnimationFrame(tickAutoScroll);
        };
        autoScrollRafRef.current = requestAnimationFrame(tickAutoScroll);
      };

      if (immediate) {
        e.preventDefault();
        e.stopPropagation();
        activateDrag(startX, startY);
      }

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (!dragActivated) {
          const dx = moveEvent.clientX - startX;
          const dy = moveEvent.clientY - startY;
          if (Math.hypot(dx, dy) < 6) return;
          activateDrag(moveEvent.clientX, moveEvent.clientY);
        }

        if (moveEvent.cancelable) {
          moveEvent.preventDefault();
        }

        const currentDrag = activeDragRef.current;
        const currentList = dragItemsRef.current;
        if (!currentDrag || !currentList) return;

        const targetIndex = findTargetIndexAtPoint(
          moveEvent.clientX,
          moveEvent.clientY,
          currentList,
          currentDrag.key
        );

        let updatedIndex = currentDrag.currentIndex;
        if (targetIndex !== -1 && targetIndex !== currentDrag.currentIndex) {
          const nextList = reorderArray(currentList, currentDrag.currentIndex, targetIndex);
          dragItemsRef.current = nextList;
          setDragItems(nextList);
          updatedIndex = targetIndex;
        }

        const updatedDrag: ActiveDragState = {
          ...currentDrag,
          currentIndex: updatedIndex,
          pointerX: moveEvent.clientX,
          pointerY: moveEvent.clientY,
        };
        activeDragRef.current = updatedDrag;
        setActiveDrag(updatedDrag);
      };

      const finishDrag = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', finishDrag);
        window.removeEventListener('pointercancel', finishDrag);

        if (autoScrollRafRef.current !== null) {
          cancelAnimationFrame(autoScrollRafRef.current);
          autoScrollRafRef.current = null;
        }

        document.body.style.userSelect = '';
        document.body.style.cursor = '';

        const finalDrag = activeDragRef.current;
        const finalList = dragItemsRef.current;

        activeDragRef.current = null;
        dragItemsRef.current = null;
        setActiveDrag(null);
        setDragItems(null);

        if (finalDrag && finalList && finalDrag.currentIndex !== finalDrag.startIndex) {
          setHasLocallyReordered(true);
          reorderWatchlist(finalList);
          showStatus(
            `Moved "${finalDrag.item.title}" to #${finalDrag.currentIndex + 1}`
          );
        }

        if (dragActivated) {
          setTimeout(() => {
            suppressNextClickRef.current = false;
          }, 80);
        }
      };

      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', finishDrag);
      window.addEventListener('pointercancel', finishDrag);
    },
    [displayedItems, findTargetIndexAtPoint, reorderWatchlist, showStatus]
  );

  if (displayedItems.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <h1 className="text-3xl font-bold mb-8">Watchlist</h1>
          <div className="text-center py-12">
            <Bookmark className="w-12 h-12 text-gray-400 mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground text-lg">No items in watchlist</p>
            <p className="text-sm text-muted-foreground mt-2">
              Add movies and TV shows to watch later
            </p>
            <Button asChild className="mt-6">
              <Link href="/">Browse Content</Link>
            </Button>
          </div>
        </main>
        {statusMessage && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-zinc-900/95 border border-white/15 text-white text-xs sm:text-sm font-medium shadow-2xl whitespace-nowrap">
            {statusMessage}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        {/* Header Row: Title + Hint + Grid/List View Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7 pr-14">
          <div>
            <h1 className="text-3xl font-bold">Watchlist ({displayedItems.length})</h1>
            {displayedItems.length > 1 && (
              <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 flex items-center gap-1.5">
                <GripVerticalIcon className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" />
                Drag and drop items by their handle to change serial order
              </p>
            )}
          </div>

          <div
            className="inline-flex items-center p-1 rounded-xl border border-white/10 bg-white/[0.05] w-fit"
            role="group"
            aria-label="Watchlist layout"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#0A84FF] text-white shadow-sm'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#0A84FF] text-white shadow-sm'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5" />
              Ranked List
            </button>
          </div>
        </div>

        {/* ── GRID VIEW ─────────────────────────────────────────────────── */}
        {viewMode === 'grid' ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
            {displayedItems.map((item, index) => {
              const key = itemKey(item);
              const imageUrl = getTMDBImageUrl(item.poster_path, 'w342');
              const isDraggingThis = activeDrag?.key === key;
              const serialNumber = index + 1;

              return (
                <div
                  key={key}
                  ref={(node) => setItemNodeRef(key, node)}
                  data-watchlist-key={key}
                  data-serial={serialNumber}
                  onPointerDown={(e) => {
                    // On desktop mouse, allow dragging from anywhere on the card (except action buttons)
                    if (e.pointerType !== 'mouse') return;
                    const target = e.target as HTMLElement;
                    if (target.closest('button')) return;
                    startPointerDrag(e, item, index, false);
                  }}
                  className={`group h-full transition-all duration-200 ${
                    isDraggingThis ? 'opacity-30 scale-[0.97]' : 'opacity-100'
                  }`}
                >
                  <Card
                    className={`relative overflow-hidden hover:shadow-lg transition-all h-full flex flex-col p-0 gap-0 ${
                      isDraggingThis
                        ? 'border-2 border-dashed border-[#0A84FF] bg-[#0A84FF]/10'
                        : activeDrag
                          ? 'border-white/10'
                          : ''
                    }`}
                  >
                    <Link
                      href={`/detail/${item.type}/${item.id}`}
                      draggable={false}
                      onClick={(e) => {
                        if (suppressNextClickRef.current) {
                          e.preventDefault();
                        }
                      }}
                      className="flex-1 flex flex-col cursor-pointer select-none"
                      aria-label={`#${serialNumber} ${item.title}`}
                    >
                      <div className="relative aspect-[2/3] overflow-hidden bg-muted">
                        {imageUrl ? (
                          <Image
                            src={imageUrl}
                            alt={item.title}
                            fill
                            draggable={false}
                            className="object-cover group-hover:scale-105 transition-transform duration-300 pointer-events-none"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                            No Image
                          </div>
                        )}
                        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/65 to-transparent pointer-events-none" />
                      </div>
                      <div className="p-3 sm:p-4 flex-1 flex flex-col gap-2">
                        <h3 className="font-semibold text-xs sm:text-sm line-clamp-2">
                          {item.title}
                        </h3>
                        <div className="flex items-center justify-between gap-2 mt-auto">
                          <span className="text-[11px] sm:text-xs bg-muted px-2 py-0.5 sm:py-1 rounded">
                            {item.type === 'movie' ? 'Movie' : 'TV Show'}
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums text-white/55">
                            #{serialNumber}
                          </span>
                        </div>
                      </div>
                    </Link>

                    {/* Top-left: Serial Number + Drag Handle */}
                    <button
                      type="button"
                      aria-label={`Drag ${item.title}, serial number ${serialNumber}`}
                      title="Drag to reorder"
                      onPointerDown={(e) => startPointerDrag(e, item, index, true)}
                      className="absolute top-2 left-2 z-20 h-8 sm:h-9 px-2 sm:px-2.5 rounded-full bg-black/80 hover:bg-[#0A84FF] active:bg-[#0A84FF] border border-white/15 text-white shadow-md flex items-center gap-1 cursor-grab active:cursor-grabbing touch-none select-none transition-colors"
                    >
                      <GripVerticalIcon className="w-3.5 h-3.5 text-white/75 shrink-0" />
                      <span className="text-xs font-bold tabular-nums leading-none">
                        #{serialNumber}
                      </span>
                    </button>

                    {/* Top-right: Mark as Watched & Remove */}
                    <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Mark ${item.title} as watched`}
                        title="Mark as Watched"
                        className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-black/75 hover:bg-green-600 active:bg-green-600 text-white shadow-md"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleMarkAsWatched(item);
                        }}
                      >
                        <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                      </Button>

                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove ${item.title} from watchlist`}
                        title="Remove from Watchlist"
                        className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-black/75 hover:bg-red-600 active:bg-red-600 text-white shadow-md"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleRemove(item);
                        }}
                      >
                        <Trash2 className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                      </Button>
                    </div>
                  </Card>
                </div>
              );
            })}
          </div>
        ) : (
          /* ── RANKED LIST VIEW ──────────────────────────────────────────── */
          <div className="space-y-2.5 max-w-3xl">
            {displayedItems.map((item, index) => {
              const key = itemKey(item);
              const imageUrl = getTMDBImageUrl(item.poster_path, 'w185');
              const isDraggingThis = activeDrag?.key === key;
              const serialNumber = index + 1;

              return (
                <div
                  key={key}
                  ref={(node) => setItemNodeRef(key, node)}
                  data-watchlist-key={key}
                  data-serial={serialNumber}
                  onPointerDown={(e) => {
                    if (e.pointerType !== 'mouse') return;
                    const target = e.target as HTMLElement;
                    if (target.closest('button')) return;
                    startPointerDrag(e, item, index, false);
                  }}
                  className={`flex items-center gap-2.5 sm:gap-3.5 rounded-2xl border p-2.5 sm:p-3 transition-all duration-200 ${
                    isDraggingThis
                      ? 'opacity-30 border-2 border-dashed border-[#0A84FF] bg-[#0A84FF]/10 scale-[0.99]'
                      : 'border-white/10 bg-card/85 hover:bg-card hover:border-white/20'
                  }`}
                >
                  {/* Drag Handle */}
                  <button
                    type="button"
                    aria-label={`Drag ${item.title}, serial number ${serialNumber}`}
                    title="Drag to reorder"
                    onPointerDown={(e) => startPointerDrag(e, item, index, true)}
                    className="h-10 w-8 rounded-xl bg-white/[0.05] hover:bg-[#0A84FF]/25 hover:text-[#60A5FA] text-white/60 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none select-none shrink-0 transition-colors"
                  >
                    <GripVerticalIcon className="w-4 h-4" />
                  </button>

                  {/* Serial Number Badge */}
                  <div className="min-w-[34px] h-8 px-2 rounded-lg bg-[#0A84FF]/15 border border-[#0A84FF]/30 text-[#60A5FA] font-bold text-xs sm:text-sm tabular-nums flex items-center justify-center shrink-0">
                    #{serialNumber}
                  </div>

                  {/* Poster + Title Link */}
                  <Link
                    href={`/detail/${item.type}/${item.id}`}
                    draggable={false}
                    onClick={(e) => {
                      if (suppressNextClickRef.current) e.preventDefault();
                    }}
                    className="flex items-center gap-3 flex-1 min-w-0 select-none"
                  >
                    <div className="relative w-11 h-16 rounded-lg overflow-hidden bg-muted shrink-0 ring-1 ring-white/10">
                      {imageUrl ? (
                        <Image
                          src={imageUrl}
                          alt={item.title}
                          fill
                          sizes="44px"
                          draggable={false}
                          className="object-cover pointer-events-none"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-muted-foreground">
                          No Img
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-sm sm:text-base text-white truncate">
                        {item.title}
                      </h3>
                      <span className="inline-block mt-1 text-[11px] bg-muted px-2 py-0.5 rounded text-white/70">
                        {item.type === 'movie' ? 'Movie' : 'TV Show'}
                      </span>
                    </div>
                  </Link>

                  {/* Step Up/Down + Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={index === 0}
                      aria-label={`Move ${item.title} up`}
                      title="Move Up"
                      className="h-8 w-8 rounded-full bg-white/[0.05] hover:bg-white/15 text-white/75 disabled:opacity-25"
                      onClick={() => handleStepMove(index, -1)}
                    >
                      <ChevronUp className="w-4 h-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={index === displayedItems.length - 1}
                      aria-label={`Move ${item.title} down`}
                      title="Move Down"
                      className="h-8 w-8 rounded-full bg-white/[0.05] hover:bg-white/15 text-white/75 disabled:opacity-25"
                      onClick={() => handleStepMove(index, 1)}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Mark ${item.title} as watched`}
                      title="Mark as Watched"
                      className="h-8 w-8 rounded-full bg-white/[0.05] hover:bg-green-600 text-white/80 hover:text-white"
                      onClick={() => handleMarkAsWatched(item)}
                    >
                      <CheckCircle className="w-4 h-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove ${item.title} from watchlist`}
                      title="Remove from Watchlist"
                      className="h-8 w-8 rounded-full bg-white/[0.05] hover:bg-red-600 text-white/80 hover:text-white"
                      onClick={() => handleRemove(item)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ── Floating Lifted Drag Ghost Overlay ──────────────────────────── */}
      {activeDrag && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 z-50 pointer-events-none"
          style={{
            width: activeDrag.width,
            height: activeDrag.height,
            transform: `translate3d(${activeDrag.pointerX - activeDrag.offsetX}px, ${
              activeDrag.pointerY - activeDrag.offsetY
            }px, 0) scale(1.03)`,
            willChange: 'transform',
          }}
        >
          {viewMode === 'grid' ? (
            <Card className="relative overflow-hidden h-full flex flex-col p-0 gap-0 ring-2 ring-[#0A84FF] shadow-[0_24px_60px_rgba(0,0,0,0.85)] bg-card">
              <div className="relative aspect-[2/3] overflow-hidden bg-muted">
                {getTMDBImageUrl(activeDrag.item.poster_path, 'w342') ? (
                  <Image
                    src={getTMDBImageUrl(activeDrag.item.poster_path, 'w342')!}
                    alt={activeDrag.item.title}
                    fill
                    className="object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                    No Image
                  </div>
                )}
              </div>
              <div className="p-3 sm:p-4 flex-1 flex flex-col gap-2">
                <h3 className="font-semibold text-xs sm:text-sm line-clamp-2">
                  {activeDrag.item.title}
                </h3>
                <div className="flex items-center justify-between mt-auto">
                  <span className="text-[11px] sm:text-xs bg-muted px-2 py-0.5 sm:py-1 rounded">
                    {activeDrag.item.type === 'movie' ? 'Movie' : 'TV Show'}
                  </span>
                  <span className="text-[11px] font-bold tabular-nums text-[#60A5FA]">
                    #{activeDrag.currentIndex + 1}
                  </span>
                </div>
              </div>
              <div className="absolute top-2 left-2 h-8 sm:h-9 px-2.5 rounded-full bg-[#0A84FF] text-white shadow-lg flex items-center gap-1">
                <GripVerticalIcon className="w-3.5 h-3.5" />
                <span className="text-xs font-bold tabular-nums">
                  #{activeDrag.currentIndex + 1}
                </span>
              </div>
            </Card>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border-2 border-[#0A84FF] bg-[#18181c]/95 backdrop-blur-xl p-2.5 sm:p-3 shadow-[0_20px_50px_rgba(0,0,0,0.85)] h-full">
              <div className="h-10 w-8 rounded-xl bg-[#0A84FF]/25 text-[#60A5FA] flex items-center justify-center shrink-0">
                <GripVerticalIcon className="w-4 h-4" />
              </div>
              <div className="min-w-[34px] h-8 px-2 rounded-lg bg-[#0A84FF] text-white font-bold text-xs sm:text-sm tabular-nums flex items-center justify-center shrink-0">
                #{activeDrag.currentIndex + 1}
              </div>
              <div className="relative w-11 h-16 rounded-lg overflow-hidden bg-muted shrink-0">
                {getTMDBImageUrl(activeDrag.item.poster_path, 'w185') ? (
                  <Image
                    src={getTMDBImageUrl(activeDrag.item.poster_path, 'w185')!}
                    alt={activeDrag.item.title}
                    fill
                    sizes="44px"
                    className="object-cover"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm sm:text-base text-white truncate">
                  {activeDrag.item.title}
                </p>
                <span className="text-[11px] text-white/60">
                  {activeDrag.item.type === 'movie' ? 'Movie' : 'TV Show'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-zinc-900/95 border border-white/15 text-white text-xs sm:text-sm font-medium shadow-2xl whitespace-nowrap"
        >
          {statusMessage}
        </div>
      )}
    </div>
  );
}
