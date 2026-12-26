import React from "react";
import { Gamepad2 } from "lucide-react";
import { getPublishedGames } from "@/lib/registry";
import { GameExplorer } from "@/components/game-explorer";
import { PageHeader } from "@/components/page-header";

export const metadata = {
  title: "Explore games — OpenGameHub",
  description: "Discover free, community-contributed browser games. Play instantly on OpenGameHub, no downloads required."
};

export default function GamesLibraryPage() {
  const games = getPublishedGames();

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Games" }]}
        eyebrow="The library"
        titleTestId="library-heading"
        title="Explore games"
        description="Discover new worlds, replay your favorites, and try something unexpected. Every game is free to play right in your browser."
        aside={
          <div className="inline-flex items-center gap-3 rounded-xl border border-line bg-panel p-3.5 pr-5">
            <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-accent-line bg-accent-soft text-accent">
              <Gamepad2 aria-hidden="true" className="size-5" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-xl font-semibold leading-none tracking-tight text-fg tabular-nums">{games.length}</p>
              <p className="mt-1.5 text-xs text-muted">{games.length === 1 ? "Game" : "Games"} ready to play</p>
            </div>
          </div>
        }
      />

      <section aria-label="Browse the game library" className="page-shell pb-16 pt-8 sm:pb-20 sm:pt-10">
        <GameExplorer games={games} />
      </section>
    </>
  );
}
