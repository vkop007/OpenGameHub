import React from "react";
import Link from "next/link";
import type { PublishedGameEntry } from "@opengamehub/game-registry";
import { ENGINE_LABELS } from "@/lib/registry";
import { ArrowRight, Code2, Gamepad2, Play, Plus } from "lucide-react";

export function formatBundleSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Keep cover art unfiltered; larger layouts can add their own legibility overlay. */
export function GameThumbnail({
  game,
  className = "",
  loading = "lazy"
}: {
  game: PublishedGameEntry;
  className?: string;
  loading?: "eager" | "lazy";
}) {
  return (
    <div className={`relative isolate overflow-hidden bg-raised ${className}`}>
      {game.thumbnail ? (
        <img
          src={game.thumbnail}
          alt={`${game.name} preview`}
          loading={loading}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out-expo group-hover:scale-[1.035]"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-[linear-gradient(135deg,var(--color-raised),var(--color-panel))]">
          <Gamepad2 aria-hidden="true" className="size-12 text-subtle" strokeWidth={1.25} />
        </div>
      )}
    </div>
  );
}

export function GameCard({ game }: { game: PublishedGameEntry }) {
  const engineLabel = ENGINE_LABELS[game.engine] ?? game.engine;
  const href = `/games/${game.id}`;

  return (
    <article
      data-testid={`game-card-${game.id}`}
      data-purpose="game-card"
      className="group relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-panel transition-[border-color,box-shadow] duration-200 hover:border-line-strong focus-within:border-accent-line"
    >
      <div aria-hidden="true">
        <GameThumbnail game={game} className="aspect-video border-b border-line" />
      </div>

      <div className="flex flex-1 flex-col px-4 pb-4 pt-4 sm:px-5 sm:pb-5">
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted">
          <span className="capitalize text-accent">{game.category}</span>
          <span aria-hidden="true" className="size-1 rounded-full bg-subtle/50" />
          <span>{engineLabel}</span>
        </div>

        <h3 className="text-lg font-semibold leading-snug tracking-tight">
          <Link
            href={href}
            data-testid={`details-button-${game.id}`}
            className="rounded-sm transition-colors after:absolute after:inset-0 after:rounded-2xl after:content-[''] hover:text-accent focus-visible:after:outline-2 focus-visible:after:outline-accent focus-visible:after:-outline-offset-2"
          >
            {game.name}
          </Link>
        </h3>

        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">
          {game.description}
        </p>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <div className="min-w-0 space-y-1 text-xs leading-tight">
              <p className="truncate text-muted" title={`Created by @${game.author}`}>
                @{game.author}
              </p>
              <p className="text-subtle" title="Total published bundle, not initial download">{formatBundleSize(game.bundleSizeBytes)} bundle</p>
            </div>

            <Link
              href={href}
              data-testid={`play-button-${game.id}`}
              aria-label={`Play ${game.name}`}
              className="relative z-10 inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-line-strong bg-raised px-3.5 text-sm font-semibold text-fg transition-colors hover:border-accent hover:bg-accent hover:text-accent-ink focus-visible:border-accent group-hover:border-accent-line"
            >
              <Play aria-hidden="true" className="size-3.5 fill-current" />
              Play
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

/** A clearly separate contributor invitation, rather than a fake game listing. */
export function SubmitGameCard({ className }: { className?: string }) {
  return (
    <Link
      href="/contribute"
      data-testid="submit-game-card"
      className={`group flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-line-strong bg-panel px-4 py-4 transition-colors hover:border-accent-line sm:px-6 ${className ?? ""}`}
    >
      <div className="flex min-w-0 flex-1 basis-[15rem] items-center gap-3 sm:gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-line bg-raised text-accent">
          <Code2 aria-hidden="true" className="size-5" strokeWidth={1.75} />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-fg">Made a browser game?</span>
          <span className="mt-1 block text-sm leading-relaxed text-muted">
            Share it with the community. One folder, one pull request.
          </span>
        </span>
      </div>
      <span className="inline-flex items-center gap-2 text-sm font-medium text-accent">
        <Plus aria-hidden="true" className="size-4" />
        Submit your game
        <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
