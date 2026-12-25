'use client';

import { Button } from '@/components/ui/button';
import { ChevronDown, X } from '@/components/icons';
import { useState } from 'react';

export type FilterType = 'all' | 'movies' | 'tv';
export type SortType = 'popularity' | 'rating' | 'newest';

interface AdvancedSearchFiltersProps {
  activeFilter: FilterType;
  sortBy: SortType;
  onFilterChange: (filter: FilterType) => void;
  onSortChange: (sort: SortType) => void;
  onReset: () => void;
}

export default function AdvancedSearchFilters({
  activeFilter,
  sortBy,
  onFilterChange,
  onSortChange,
  onReset,
}: AdvancedSearchFiltersProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const filters: { value: FilterType; label: string; icon: string }[] = [
    { value: 'all', label: 'All', icon: '📺' },
    { value: 'movies', label: 'Movies', icon: '🎬' },
    { value: 'tv', label: 'Web Series', icon: '📹' },
  ];

  const sorts: { value: SortType; label: string }[] = [
    { value: 'popularity', label: 'Most Popular' },
    { value: 'rating', label: 'Highest Rated' },
    { value: 'newest', label: 'Newest First' },
  ];

  const isFiltered = activeFilter !== 'all' || sortBy !== 'popularity';

  return (
    <div className="space-y-3">
      {/* Main Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        {filters.map((filter) => (
          <Button
            key={filter.value}
            variant={activeFilter === filter.value ? 'default' : 'outline'}
            size="sm"
            onClick={() => onFilterChange(filter.value)}
            className="transition-all"
          >
            <span className="mr-1">{filter.icon}</span>
            {filter.label}
          </Button>
        ))}
      </div>

      {/* Sort Options */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium text-muted-foreground">Sort by:</span>
        <div className="flex gap-2 flex-wrap">
          {sorts.map((sort) => (
            <Button
              key={sort.value}
              variant={sortBy === sort.value ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => onSortChange(sort.value)}
              className="text-xs transition-all"
            >
              {sort.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Advanced Options Toggle */}
      <div className="flex items-center gap-2 pt-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronDown
            className={`w-3 h-3 mr-1 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
          />
          Advanced Options
        </Button>
        {isFiltered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            <X className="w-3 h-3 mr-1" />
            Reset
          </Button>
        )}
      </div>

      {/* Advanced Options */}
      {showAdvanced && (
        <div className="p-3 bg-muted rounded-lg border space-y-3 text-sm">
          <div>
            <p className="font-medium mb-2 text-foreground">Content Type</p>
            <p className="text-muted-foreground">
              {activeFilter === 'all'
                ? 'Showing all content'
                : activeFilter === 'movies'
                  ? 'Showing movies only'
                  : 'Showing TV series only'}
            </p>
          </div>
          <div>
            <p className="font-medium mb-2 text-foreground">Sorting</p>
            <p className="text-muted-foreground">
              {sortBy === 'popularity'
                ? 'Most popular titles first'
                : sortBy === 'rating'
                  ? 'Highest rated first'
                  : 'Recently released first'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
