"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { PlaylistItem } from "@/lib/types";
import { PlaylistItemRow } from "./playlist-item-row";

interface PlaylistItemListProps {
  items: PlaylistItem[];
  selectedIds: Set<string>;
  onToggle: (videoId: string) => void;
  onSelectMany: (videoIds: string[]) => void;
  onClear: () => void;
  disabled?: boolean;
}

export function PlaylistItemList({
  items,
  selectedIds,
  onToggle,
  onSelectMany,
  onClear,
  disabled,
}: PlaylistItemListProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return items;
    return items.filter((item) => item.title.toLowerCase().includes(trimmed));
  }, [items, query]);

  const visibleAvailableIds = useMemo(
    () => filtered.filter((item) => item.status === "available").map((item) => item.video_id),
    [filtered]
  );

  const handleSelectAllVisible = () => onSelectMany(visibleAvailableIds);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <label htmlFor="playlist-search" className="sr-only">
            Search this playlist
          </label>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-tertiary" aria-hidden="true" />
          <input
            id="playlist-search"
            type="text"
            placeholder="Search this playlist"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            disabled={disabled}
            className="w-full rounded-lg border border-border-strong bg-surface-solid py-1.5 pl-8 pr-3 text-sm text-text-primary placeholder:text-text-tertiary focus:border-accent disabled:opacity-60"
          />
        </div>
        <div className="flex items-center gap-3 text-xs font-medium">
          <button
            type="button"
            onClick={handleSelectAllVisible}
            disabled={disabled || visibleAvailableIds.length === 0}
            className="text-text-secondary transition-colors hover:text-text-primary disabled:opacity-40"
          >
            Select {query ? "matching" : "all"}
          </button>
          <span className="text-border-strong">·</span>
          <button
            type="button"
            onClick={onClear}
            disabled={disabled || selectedIds.size === 0}
            className="text-text-secondary transition-colors hover:text-text-primary disabled:opacity-40"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="max-h-80 overflow-y-auto rounded-xl border border-border">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
            <p className="text-sm text-text-tertiary">No items match &ldquo;{query}&rdquo;.</p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-sm font-medium text-accent transition-colors hover:text-accent-hover"
            >
              Clear search
            </button>
          </div>
        ) : (
          filtered.map((item, index) => (
            <div key={item.video_id} className="stagger-item" style={{ "--stagger-index": Math.min(index, 8) } as React.CSSProperties}>
              <PlaylistItemRow
                item={item}
                selected={selectedIds.has(item.video_id)}
                onToggle={disabled ? () => {} : onToggle}
              />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
