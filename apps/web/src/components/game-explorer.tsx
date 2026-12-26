"use client";

import React, { useMemo, useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { PublishedGameEntry } from "@opengamehub/game-registry";
import { ENGINE_LABELS, FRAMEWORK_LABELS } from "@/lib/registry";
import { GameCard, SubmitGameCard } from "@/components/game-card";
import { buttonStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Search, RotateCcw, ChevronDown, X, Shuffle, SearchX, Gamepad2 } from "lucide-react";

type SortKey = "featured" | "name-asc" | "name-desc" | "size-asc";

export interface GameExplorerProps {
  games: PublishedGameEntry[];
  initialCategory?: string;
  initialEngine?: string;
}

// Recognize game genres and play styles from tags, not technology or feature tags.
const GENRE_TAGS = new Set([
  "3d", "action", "adventure", "arcade", "experimental", "horror", "multiplayer",
  "parkour", "puzzle", "racing", "rpg", "shooter", "simulation", "sports",
  "strategy", "survival", "time-trial"
]);

const categoryLabel = (category: string) => {
  if (category === "all") return "All games";
  if (category === "3d") return "3D";
  if (category === "rpg") return "RPG";
  return category.replace(/-/g, " ").replace(/^./, (letter) => letter.toUpperCase());
};

const matchesCategory = (game: PublishedGameEntry, category: string) =>
  category === "all" ||
  game.category.toLowerCase() === category ||
  game.tags.some((tag) => tag.toLowerCase() === category);

function SelectField({
  label,
  testId,
  value,
  onChange,
  children,
  className
}: {
  label: string;
  testId: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <select
        aria-label={label}
        data-testid={testId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-line-strong bg-canvas/60 pl-3 pr-9 text-sm text-fg transition-colors hover:border-white/25 focus:border-accent-line focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        {children}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
    </div>
  );
}

export function GameExplorer({
  games,
  initialCategory = "all",
  initialEngine = "all"
}: GameExplorerProps) {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedEngine, setSelectedEngine] = useState(initialEngine);
  const [sortBy, setSortBy] = useState<SortKey>("featured");
  const [keyboardHint, setKeyboardHint] = useState("Ctrl K");

  // The global search link targets #game-search. Keep keyboard access local,
  // including when browsing the embedded library on the homepage.
  useEffect(() => {
    setKeyboardHint(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K");
    const focusSearch = () => {
      if (window.location.hash === "#game-search") {
        searchInputRef.current?.focus({ preventScroll: true });
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    focusSearch();
    window.addEventListener("hashchange", focusSearch);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("hashchange", focusSearch);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const categories = useMemo(() => {
    const found = new Set<string>();
    for (const game of games) {
      if (game.category) found.add(game.category.toLowerCase());
      for (const tag of game.tags) {
        if (GENRE_TAGS.has(tag.toLowerCase())) found.add(tag.toLowerCase());
      }
    }
    return [
      { value: "all", count: games.length },
      ...Array.from(found).sort().map((value) => ({
        value,
        count: games.filter((game) => matchesCategory(game, value)).length
      }))
    ];
  }, [games]);

  const engines = useMemo(
    () => Array.from(new Set(games.map((game) => game.engine))).sort(),
    [games]
  );

  const filteredGames = useMemo(() => {
    const terms = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = games.filter((game) => {
      if (!matchesCategory(game, selectedCategory)) return false;
      if (selectedEngine !== "all" && game.engine !== selectedEngine) return false;
      if (!terms.length) return true;

      const searchable = [
        game.name,
        game.id,
        game.description,
        game.category,
        game.engine,
        ENGINE_LABELS[game.engine],
        game.framework,
        FRAMEWORK_LABELS[game.framework],
        `@${game.author}`,
        ...game.tags
      ].filter(Boolean).join(" ").toLowerCase();

      return terms.every((term) => searchable.includes(term));
    });

    list.sort((a, b) => {
      if (sortBy === "name-asc") return a.name.localeCompare(b.name);
      if (sortBy === "name-desc") return b.name.localeCompare(a.name);
      if (sortBy === "size-asc") return a.bundleSizeBytes - b.bundleSizeBytes;
      return 0;
    });
    return list;
  }, [games, searchQuery, selectedCategory, selectedEngine, sortBy]);

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("all");
    setSelectedEngine("all");
    setSortBy("featured");
    searchInputRef.current?.focus({ preventScroll: true });
  };

  const handleRandomGame = () => {
    const random = filteredGames[Math.floor(Math.random() * filteredGames.length)];
    if (random) router.push(`/games/${random.id}`);
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" || selectedCategory !== "all" || selectedEngine !== "all";
  const isFiltered = hasActiveFilters || sortBy !== "featured";

  return (
    <div className="space-y-5">
      {/* One shared discovery surface: search, filters, and a quick way to pick a game. */}
      <div className="rounded-xl border border-line bg-panel p-3 sm:p-4">
        <div className="grid items-center gap-2.5 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="relative min-w-0">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-subtle"
            />
            <input
              ref={searchInputRef}
              id="game-search"
              type="search"
              data-testid="game-search-input"
              aria-label="Search games"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search games, authors or engines"
              className="h-11 w-full scroll-mt-24 rounded-lg border border-line-strong bg-canvas/60 pl-10 pr-11 text-sm text-fg placeholder:text-subtle transition-colors hover:border-white/25 focus:border-accent-line focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:pr-24 [&::-webkit-search-cancel-button]:hidden"
            />
            <div className="absolute inset-y-0 right-2.5 flex items-center gap-2">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="grid size-7 place-items-center rounded-md text-subtle transition-colors hover:bg-white/10 hover:text-fg"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              )}
              {!searchQuery && (
                <span className="kbd hidden sm:inline-flex" aria-hidden="true">
                  {keyboardHint}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[1fr_1fr_auto] lg:flex">
            {/* The compact category field replaces the genre shortcuts on narrow viewports. */}
            <SelectField
              label="Filter by category"
              testId="category-filter-select"
              value={selectedCategory}
              onChange={setSelectedCategory}
              className="sm:hidden"
            >
              {categories.map(({ value, count }) => (
                <option key={value} value={value}>
                  {categoryLabel(value)} ({count})
                </option>
              ))}
            </SelectField>

            <SelectField
              label="Filter by engine"
              testId="engine-filter-select"
              value={selectedEngine}
              onChange={setSelectedEngine}
              className="lg:w-[9.75rem]"
            >
              <option value="all">All engines</option>
              {engines.map((engine) => (
                <option key={engine} value={engine}>
                  {ENGINE_LABELS[engine] ?? engine}
                </option>
              ))}
            </SelectField>

            <SelectField
              label="Sort games"
              testId="sort-select"
              value={sortBy}
              onChange={(value) => setSortBy(value as SortKey)}
              className="lg:w-[10.25rem]"
            >
              <option value="featured">Default order</option>
              <option value="name-asc">Title A–Z</option>
              <option value="name-desc">Title Z–A</option>
              <option value="size-asc">Smallest first</option>
            </SelectField>

            <button
              type="button"
              onClick={handleRandomGame}
              disabled={filteredGames.length === 0}
              title="Open a random matching game"
              aria-label="Open a random game"
              className={buttonStyles({
                variant: "secondary",
                className: "h-11 min-w-0 rounded-lg px-2.5 sm:px-3.5"
              })}
            >
              <Shuffle aria-hidden="true" className="size-4 text-accent" />
              <span className="sm:hidden">Random</span>
              <span className="hidden sm:inline">Surprise me</span>
            </button>
          </div>
        </div>

        <div className="mt-3 hidden border-t border-line pt-3 sm:block">
          <div role="group" aria-label="Categories" className="flex flex-wrap gap-2">
            {categories.map(({ value, count }) => {
              const active = selectedCategory === value;
              return (
                <button
                  key={value}
                  type="button"
                  data-testid={`category-pill-${value}`}
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(value)}
                  className={cn(
                    "inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition-colors",
                    active
                      ? "border-accent-line bg-accent-soft text-accent"
                      : "border-transparent text-muted hover:border-line-strong hover:bg-raised hover:text-fg"
                  )}
                >
                  {categoryLabel(value)}
                  <span className={cn("text-xs tabular-nums", active ? "text-accent" : "text-subtle")}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* A live result count and one consistent reset action, independent of layout. */}
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-3">
        <p data-testid="games-count-summary" aria-live="polite" aria-atomic="true" className="text-sm text-muted">
          {hasActiveFilters ? (
            <>Showing <span className="font-semibold text-fg tabular-nums">{filteredGames.length}</span> of {games.length} {games.length === 1 ? "game" : "games"}</>
          ) : (
            <><span className="font-semibold text-fg tabular-nums">{games.length}</span> {games.length === 1 ? "game" : "games"} available</>
          )}
        </p>
        {isFiltered && (
          <button
            type="button"
            data-testid="reset-filters-button"
            onClick={resetFilters}
            className="inline-flex min-h-7 items-center gap-1.5 rounded text-sm font-medium text-muted transition-colors hover:text-accent"
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
            Reset filters
          </button>
        )}
      </div>

      {filteredGames.length > 0 ? (
        <div
          data-testid="games-grid"
          data-purpose="games-grid"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5"
        >
          {filteredGames.map((game) => <GameCard key={game.id} game={game} />)}
        </div>
      ) : (
        <div data-testid="empty-results-state" className="flex flex-col items-center rounded-xl border border-line bg-panel px-5 py-14 text-center sm:py-16">
          <div className="grid size-12 place-items-center rounded-xl border border-line-strong bg-raised text-muted">
            {games.length ? (
              <SearchX aria-hidden="true" className="size-5" />
            ) : (
              <Gamepad2 aria-hidden="true" className="size-5" />
            )}
          </div>
          <h3 className="mt-4 text-lg font-semibold tracking-tight">
            {games.length ? "No games match your search" : "The library is getting started"}
          </h3>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            {games.length
              ? "Try a different keyword or remove the filters to find your next game."
              : "There are no published games yet. The first community contribution will appear here."}
          </p>
          {isFiltered && (
            <button type="button" onClick={resetFilters} className={buttonStyles({ variant: "secondary", className: "mt-5" })}>
              <RotateCcw aria-hidden="true" className="size-4" />
              Clear filters
            </button>
          )}
        </div>
      )}

      {!isFiltered && <SubmitGameCard />}
    </div>
  );
}
