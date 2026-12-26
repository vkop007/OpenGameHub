import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Braces,
  FolderOpen,
  Gamepad2,
  GitPullRequest,
  Globe2,
  Play,
  ShieldCheck,
  TerminalSquare
} from "lucide-react";
import type { PublishedGameEntry } from "@opengamehub/game-registry";
import { getPublishedGames, ENGINE_LABELS } from "@/lib/registry";
import { GameExplorer } from "@/components/game-explorer";
import { buttonStyles } from "@/components/ui/button";

const TECH_STACK = [
  "Three.js",
  "React Three Fiber",
  "Babylon.js",
  "PlayCanvas",
  "Phaser",
  "PixiJS",
  "Canvas 2D",
  "React",
  "Vue",
  "Svelte",
  "Vanilla JS"
];

const STEPS = [
  {
    title: "Bring your game",
    body: "Add your HTML5 or Vite project to its own folder in the repository.",
    icon: FolderOpen
  },
  {
    title: "Validate the build",
    body: "Run the CLI to detect your stack, check assets and build your game.",
    icon: TerminalSquare
  },
  {
    title: "Share it with players",
    body: "Open a pull request. Once it merges, the publishing pipeline does the rest.",
    icon: GitPullRequest
  }
];

/** Prefer a deliberately curated pick, then a game with custom cover art. */
function pickFeaturedGame(games: PublishedGameEntry[]) {
  return (
    games.find((game) => game.id === "tumble-club") ??
    games.find((game) => /\.(png|jpe?g|webp|avif)$/i.test(game.thumbnail)) ??
    games[0]
  );
}

function FeaturedGame({ game }: { game: PublishedGameEntry }) {
  return (
    <Link
      href={`/games/${game.id}`}
      aria-label={`Play ${game.name}`}
      className="group block min-w-0 overflow-hidden rounded-2xl border border-line-strong bg-panel transition-[border-color,box-shadow] duration-300 hover:border-accent-line hover:shadow-lift"
    >
      <div className="relative aspect-video overflow-hidden bg-raised">
        {game.thumbnail ? (
          <img
            src={game.thumbnail}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center bg-raised text-muted">
            <Gamepad2 aria-hidden="true" className="size-16 opacity-60" strokeWidth={1.3} />
          </div>
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-4">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-canvas/90 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.11em] text-accent shadow-sm backdrop-blur-sm">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
            Featured game
          </span>
          <span className="rounded-md bg-canvas/90 px-2.5 py-1.5 text-xs font-medium capitalize text-fg shadow-sm backdrop-blur-sm">
            {game.category}
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-line p-4 sm:p-5">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold leading-tight tracking-[-0.025em] sm:text-2xl" title={game.name}>
            {game.name}
          </h2>
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">{game.description}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-subtle">
            <span>{ENGINE_LABELS[game.engine] ?? game.engine}</span>
            <span aria-hidden="true" className="size-1 rounded-full bg-line-strong" />
            <span className="truncate">By {game.author}</span>
          </div>
        </div>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink transition-colors group-hover:bg-accent-strong sm:h-11 sm:w-auto sm:gap-2 sm:px-4">
          <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />
          <span className="sr-only sm:not-sr-only sm:text-sm sm:font-semibold">Play now</span>
        </span>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const games = getPublishedGames();
  const featured = pickFeaturedGame(games);
  const engineCount = new Set(games.map((game) => game.engine)).size;

  return (
    <div className="relative">
      <section aria-labelledby="hero-title" data-purpose="hero-banner" className="border-b border-line">
        <div className={`page-shell grid items-center gap-8 py-9 sm:gap-10 sm:py-12 lg:gap-12 lg:py-14 ${featured ? "lg:grid-cols-[0.92fr_1.28fr]" : "max-w-3xl"}`}>
          <div className="min-w-0 max-w-xl">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-accent">
              <Gamepad2 aria-hidden="true" className="size-4" />
              The open-source arcade
            </span>
            <h1
              id="hero-title"
              data-testid="hero-heading"
              className="mt-5 text-[clamp(2.75rem,5.3vw,4.3rem)] font-semibold leading-[1.04] tracking-[-0.055em]"
            >
              Great games.<br />Open to everyone<span className="text-accent">.</span>
            </h1>
            <p className="mt-5 max-w-[29rem] text-base leading-relaxed text-muted sm:text-lg">
              Discover browser games built by the community. Jump straight into the action, or bring your own game to the world.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-3 sm:mt-8">
              <Link href="/games" data-testid="hero-browse-games" className={buttonStyles({ variant: "primary", size: "lg" })}>
                Explore games
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link href="/contribute" data-testid="hero-contribute-cta" className={buttonStyles({ variant: "secondary", size: "lg" })}>
                Contribute
                <ArrowUpRight aria-hidden="true" className="size-4 text-muted" />
              </Link>
            </div>
            <dl className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted sm:mt-9">
              <div className="flex items-baseline gap-1.5">
                <dd className="order-first text-lg font-semibold tabular-nums text-fg">{games.length}</dd>
                <dt>{games.length === 1 ? "playable game" : "playable games"}</dt>
              </div>
              <div className="flex items-baseline gap-1.5 border-l border-line pl-5 sm:pl-6">
                <dd className="order-first text-lg font-semibold tabular-nums text-fg">{engineCount}</dd>
                <dt>{engineCount === 1 ? "engine" : "engines"}</dt>
              </div>
            </dl>
          </div>
          {featured && <FeaturedGame game={featured} />}
        </div>
      </section>

      <section aria-label="How to play on OpenGameHub" className="border-b border-line bg-sunken">
        <ul className="page-shell grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            { icon: Globe2, title: "Play in your browser", description: "No downloads or installations" },
            { icon: ShieldCheck, title: "Isolated gameplay", description: "Games run in sandboxed frames" },
            { icon: Braces, title: "Built in the open", description: "Community-driven, MIT licensed" }
          ].map(({ icon: Icon, title, description }, index) => (
            <li key={title} className={`flex items-center gap-3 py-4 sm:gap-3.5 sm:py-5 ${index > 0 ? "sm:pl-6 lg:pl-8" : ""}`}>
              <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-panel text-accent">
                <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-snug">{title}</p>
                <p className="mt-0.5 text-xs leading-snug text-subtle">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="games-directory" aria-labelledby="directory-title" data-purpose="games-catalog" className="page-shell scroll-mt-24 py-12 sm:py-14 lg:py-16">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3 sm:mb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-accent">Discover</p>
            <h2 id="directory-title" className="mt-2 text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">Find your next game</h2>
            <p className="mt-2 text-sm text-muted sm:text-base">Explore the collection and find something new to play.</p>
          </div>
          <Link href="/games" className="group inline-flex items-center gap-2 rounded-md text-sm font-semibold text-accent transition-colors hover:text-accent-strong">
            View game library
            <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <GameExplorer games={games} />
      </section>

      <section aria-labelledby="contribution-title" data-purpose="contribution-guide" className="border-t border-line bg-sunken">
        <div className="page-shell py-12 sm:py-16">
          <div className="overflow-hidden rounded-2xl border border-line-strong bg-panel">
            <div className="grid gap-7 p-6 sm:p-8 lg:grid-cols-[1fr_1.1fr] lg:gap-10 lg:p-10">
              <div className="max-w-lg self-center">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-accent">
                  <Braces aria-hidden="true" className="size-4" /> For game developers
                </p>
                <h2 id="contribution-title" className="mt-4 text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-4xl">
                  Your game deserves an audience.
                </h2>
                <p className="mt-4 text-base leading-relaxed text-muted">
                  OpenGameHub is a platform for every builder. One game, one folder. Publish your browser game without touching the platform code.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link href="/contribute" className={buttonStyles({ variant: "primary", size: "lg" })}>
                    Submit a game <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                  <Link href="/docs" className={buttonStyles({ variant: "secondary", size: "lg" })}>
                    Documentation <ArrowUpRight aria-hidden="true" className="size-4 text-muted" />
                  </Link>
                </div>
              </div>
              <ol className="divide-y divide-line rounded-xl border border-line bg-canvas px-5 sm:px-6">
                {STEPS.map(({ title, body, icon: Icon }, i) => (
                  <li key={title} className="flex gap-4 py-5 sm:items-center">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-line-strong bg-panel text-accent">
                      <Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-semibold tracking-tight">{title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
                    </div>
                    <span aria-hidden="true" className="hidden self-start pt-1 font-mono text-xs tabular-nums text-subtle sm:block">0{i + 1}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="border-t border-line bg-canvas/40 px-6 py-5 sm:px-8 lg:px-10">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
                <p className="shrink-0 text-xs font-semibold uppercase tracking-[0.09em] text-subtle">Supported technologies</p>
                <ul aria-label="Supported technologies" className="flex flex-wrap gap-2">
                  {TECH_STACK.map((tech) => (
                    <li key={tech} className="rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs font-medium text-muted">{tech}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
