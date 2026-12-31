import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getGameBySlug,
  getPublishedGames,
  getRelatedGames,
  ENGINE_LABELS,
  FRAMEWORK_LABELS
} from "@/lib/registry";
import { UniversalGamePlayer } from "@opengamehub/game-player";
import { Breadcrumbs } from "@/components/page-header";
import { ShareButton } from "@/components/share-button";
import { GameCard, formatBundleSize } from "@/components/game-card";
import { buttonStyles } from "@/components/ui/button";
import { ArrowRight, ArrowUpRight, Code2, FileText, Keyboard, ShieldCheck } from "lucide-react";

const REPO_URL = "https://github.com/vkop007/OpenGameHub";

export function generateStaticParams() {
  return getPublishedGames().map((game) => ({
    slug: game.id
  }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const game = getGameBySlug(slug);
  if (!game) return { title: "Game not found | OpenGameHub" };

  return {
    title: `${game.name} | OpenGameHub`,
    description: game.description,
    openGraph: {
      type: "website",
      siteName: "OpenGameHub",
      title: `${game.name} | OpenGameHub`,
      description: game.description
    },
    twitter: {
      card: "summary",
      title: `${game.name} | OpenGameHub`,
      description: game.description
    }
  };
}

/** "Shift to Dive" -> { keys: "Shift", action: "Dive" }. */
function parseControl(control: string): { keys: string[]; action: string } {
  const match = control.match(/^(.+?)\s+to\s+(.+)$/i) ?? control.match(/^([A-Z0-9`+-]+)\s+(.+)$/);
  if (!match) return { keys: [], action: control };
  const action = match[2];
  return {
    keys: match[1].split(/\s+(?:\/|or)\s+/i),
    action: action.charAt(0).toUpperCase() + action.slice(1)
  };
}

export default async function GameDetailsPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const game = getGameBySlug(slug);
  if (!game) notFound();

  const relatedGames = getRelatedGames(game, 3);
  const engineDisplay = ENGINE_LABELS[game.engine] ?? game.engine;
  const frameworkDisplay = FRAMEWORK_LABELS[game.framework] ?? game.framework;
  const sourceHref = `${REPO_URL}/tree/main/games/${game.id}`;
  const licenseHref = game.id === "stormwake-arena"
    ? `${REPO_URL}/blob/main/games/${game.id}/LICENSE.txt`
    : undefined;

  const details: { label: string; value: React.ReactNode }[] = [
    { label: "Engine", value: engineDisplay },
    { label: "Framework", value: frameworkDisplay },
    { label: "Build", value: <span className="capitalize">{game.buildAdapter}</span> },
    { label: "Published bundle", value: <span title="Total published game files, including optional assets. Initial download may be smaller.">{formatBundleSize(game.bundleSizeBytes)}</span> },
    { label: "Aspect ratio", value: game.aspectRatio },
    { label: "Version", value: `v${game.version}` }
  ];
  if (licenseHref) details.push({ label: "License", value: "Proprietary" });

  return (
    <div className="page-shell pb-16 pt-6 sm:pb-20 sm:pt-8">
      <Breadcrumbs
        trail={[
          { label: "Home", href: "/" },
          { label: "Games", href: "/games" },
          { label: game.name }
        ]}
      />

      <header className="mb-7 mt-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-5 sm:mb-8 sm:mt-9">
        <div className="min-w-0 space-y-3">
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-accent">
            {game.category.replace(/-/g, " ")}
            <span aria-hidden="true" className="size-1 rounded-full bg-subtle" />
            <span className="text-subtle">Browser game</span>
          </p>
          <h1
            data-testid="detail-game-title"
            className="break-words text-[2rem] font-bold leading-[1.08] tracking-[-0.035em] sm:text-4xl lg:text-[2.75rem]"
          >
            {game.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-md border border-line-strong bg-raised text-[10px] font-semibold uppercase text-fg">
                {game.author.slice(0, 2)}
              </span>
              <span>By <span className="font-medium text-fg">@{game.author}</span></span>
            </span>
            <span aria-hidden="true" className="text-subtle">·</span>
            <span data-testid="detail-game-engine">{engineDisplay}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ShareButton title={`${game.name} on OpenGameHub`} />
          <a
            href={licenseHref ?? sourceHref}
            target="_blank"
            rel="noreferrer"
            className={buttonStyles({ variant: "secondary", size: "md" })}
          >
            {licenseHref ? (
              <><FileText className="size-4 text-muted" aria-hidden="true" />Game license</>
            ) : (
              <><Code2 className="size-4 text-muted" aria-hidden="true" />Source code</>
            )}
            <ArrowUpRight className="size-3.5 text-subtle" aria-hidden="true" />
          </a>
        </div>
      </header>

      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_19rem] xl:gap-8">
        <div className="min-w-0 space-y-8 sm:space-y-10">
          <section id="player-stage" aria-label={`Play ${game.name}`} className="scroll-mt-24">
            <UniversalGamePlayer
              game={game}
              backHref="/games"
              showHeader={false}
              showControlsFooter={false}
            />
          </section>
          {game.controls.length > 0 && (
            <section aria-labelledby="controls-title">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg border border-line-strong bg-raised text-muted">
                  <Keyboard className="size-5" />
                </span>
                <div>
                  <h2 id="controls-title" className="scroll-mt-24 text-xl font-semibold tracking-tight">How to play</h2>
                  <p className="text-sm leading-relaxed text-subtle">Controls provided by the game&apos;s creator.</p>
                </div>
              </div>
              <ul
                data-testid="detail-controls"
                className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2"
              >
                {game.controls.map((control) => {
                  const { keys, action } = parseControl(control);
                  return (
                    <li key={control} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-panel px-4 py-3.5">
                      <span className="min-w-0 flex-1 text-sm leading-snug text-muted">{action}</span>
                      {keys.length > 0 && (
                        <span className="flex max-w-full flex-wrap justify-end gap-1.5">
                          {keys.map((key, index) => (
                            <kbd key={`${key}-${index}`} className="kbd min-h-6 max-w-full whitespace-normal text-xs text-fg">
                              {key}
                            </kbd>
                          ))}
                        </span>
                      )}
                    </li>
                  );
                })}
                {game.controls.length % 2 === 1 && (
                  <li aria-hidden="true" className="hidden bg-panel sm:block" />
                )}
              </ul>
            </section>
          )}
        </div>

        <aside aria-label="Game information" className="min-w-0 space-y-4">
          <section aria-labelledby="about-title" className="rounded-xl border border-line bg-panel p-5">
            <h2 id="about-title" className="text-lg font-semibold tracking-tight">About this game</h2>
            <p data-testid="detail-game-description" className="mt-3 text-sm leading-relaxed text-muted">
              {game.description}
            </p>
            {game.tags.length > 0 && (
              <ul aria-label="Game tags" className="mt-5 flex flex-wrap gap-1.5">
                {game.tags.map((tag) => (
                  <li key={tag} className="rounded-md border border-line bg-raised px-2.5 py-1 text-xs font-medium text-muted">
                    {tag.replace(/-/g, " ")}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section id="source" aria-labelledby="details-title" className="rounded-xl border border-line bg-panel p-5">
            <h2 id="details-title" className="text-lg font-semibold tracking-tight">Game details</h2>
            <dl className="mt-3 divide-y divide-line">
              {details.map((row) => (
                <div key={row.label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm last:pb-0">
                  <dt className="text-subtle">{row.label}</dt>
                  <dd className="break-words text-right font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-subtle">Bundle size includes optional game assets. Actual initial transfer depends on compression, caching and selected modes.</p>
          </section>

          <div className="flex items-start gap-3 px-1 py-2 text-sm leading-relaxed text-subtle">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-accent" />
            <p>Runs in a sandboxed iframe, separate from OpenGameHub. No installation required.</p>
          </div>
        </aside>
      </div>

      {relatedGames.length > 0 && (
        <section aria-labelledby="related-title" className="mt-12 border-t border-line pt-8 sm:mt-14 sm:pt-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="related-title" className="text-2xl font-semibold tracking-tight">More to play</h2>
              <p className="mt-1 text-sm text-muted">Find your next favorite in the library.</p>
            </div>
            <Link href="/games" className="inline-flex items-center gap-2 text-sm font-medium text-accent transition-colors hover:text-accent-strong">
              Browse all games
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relatedGames.map((related) => <GameCard key={related.id} game={related} />)}
          </div>
        </section>
      )}
    </div>
  );
}
