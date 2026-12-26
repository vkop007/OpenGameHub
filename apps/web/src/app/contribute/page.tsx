import React from "react";
import Link from "next/link";
import { AI_MIGRATION_PROMPT_TEXT } from "@/lib/ai-prompt";
import { CopyPromptBlock } from "@/components/copy-prompt-block";
import { CodeWindow } from "@/components/code-window";
import { PageHeader, SectionHeading } from "@/components/page-header";
import { buttonStyles } from "@/components/ui/button";
import {
  ArrowRight, ArrowUpRight, Check, Code2, FolderPlus, GitBranch, GitFork,
  GitPullRequest, ShieldCheck, Sparkles, Terminal
} from "lucide-react";

export const metadata = {
  title: "Contribute a game — OpenGameHub",
  description:
    "Learn how to contribute your browser game to OpenGameHub using our one-folder architecture and AI Game Migration Prompt."
};

const REPO_URL = "https://github.com/vkop007/OpenGameHub";

const STEPS = [
  {
    title: "Fork and clone",
    body: "Fork OpenGameHub on GitHub and clone it to your machine.",
    icon: GitFork,
    href: `${REPO_URL}/fork`,
    action: "Fork repository",
    external: true
  },
  {
    title: "Add your folder",
    body: "Copy your static HTML or Vite project into games/your-slug/.",
    icon: FolderPlus,
    href: "#structure",
    action: "View folder example"
  },
  {
    title: "Test locally",
    body: "Run game:validate and game:build to confirm a clean, warning-free result.",
    icon: Terminal,
    href: "#commands",
    action: "View commands"
  },
  {
    title: "Open a pull request",
    body: "CI checks the sandbox and publishes your build once it merges.",
    icon: GitPullRequest,
    href: `${REPO_URL}/pulls`,
    action: "GitHub pull requests",
    external: true
  }
];

const BENEFITS = [
  "Engine detection for Three.js, R3F, Babylon.js, PlayCanvas, Phaser, PixiJS and Canvas 2D",
  "Optional opengamehub.json for a custom title, controls and tags",
  "Relative asset paths verified for the published index.html",
  "Every game runs in its own sandboxed iframe"
];

const CHECKLIST = [
  "Only files inside games/your-slug/ are changed.",
  "Game assets resolve from relative paths.",
  "Your game builds and opens locally in the sandboxed player."
];

const COMMANDS = [
  { command: "pnpm install", detail: "Install the workspace dependencies." },
  { command: "pnpm games:scan", detail: "Scan every game folder to discover its engine." },
  { command: "pnpm game:validate your-slug", detail: "Check the manifest, assets and project rules." },
  { command: "pnpm game:build your-slug", detail: "Build the game into public/_games/." },
  { command: "pnpm dev", detail: "Run OpenGameHub locally and test the player." }
];

export default function ContributePage() {
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Contribute" }]}
        eyebrow="Contributor guide"
        eyebrowIcon={<GitBranch className="size-3.5" />}
        titleTestId="contribute-heading"
        title="One game. One folder."
        description={
          <>
            Publish your browser game on OpenGameHub. You never touch the website, root config or deploy files.
            Add a self-contained folder to <code>games/your-slug/</code> and open a pull request.
          </>
        }
        aside={
          <div className="flex flex-wrap gap-2.5">
            <a
              href={`${REPO_URL}/fork`}
              target="_blank"
              rel="noreferrer"
              className={buttonStyles({ variant: "primary", size: "lg" })}
            >
              <GitFork className="size-4" aria-hidden="true" />
              Fork repository
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
            <Link href="/docs" className={buttonStyles({ variant: "secondary", size: "lg" })}>
              Read docs
            </Link>
          </div>
        }
      />

      <div className="page-shell space-y-12 pb-16 pt-8 sm:space-y-16 sm:pb-20 sm:pt-12">
        <section id="submission-steps" aria-labelledby="steps-title" className="space-y-6">
          <SectionHeading
            id="steps-title"
            title="From your machine to the game library"
            description="Four steps to make your game playable. Our build pipeline handles the publishing."
          />
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ title, body, icon: Icon, href, action, external }, i) => (
              <li key={title} className="flex min-w-0 flex-col rounded-xl border border-line-strong bg-panel p-5">
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-lg border border-line-strong bg-raised text-accent">
                    <Icon className="size-[18px]" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs font-medium tabular-nums tracking-wider text-subtle">
                    {String(i + 1).padStart(2, "0")} / 04
                  </span>
                </div>
                <h3 className="mt-5 text-base font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted">{body}</p>
                <a
                  href={href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noreferrer" : undefined}
                  className="mt-5 inline-flex min-h-10 items-center gap-1.5 border-t border-line pt-3 text-sm font-semibold text-accent transition-colors hover:text-accent-strong"
                >
                  {action}
                  {external ? <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" /> : <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />}
                </a>
              </li>
            ))}
          </ol>
        </section>

        <section id="structure" aria-labelledby="structure-title" className="grid min-w-0 items-start gap-7 border-t border-line pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:gap-14 sm:pt-12">
          <div className="min-w-0 space-y-6">
            <SectionHeading
              id="structure-title"
              title="Keep your project's existing structure"
              description="Whether you use src/scenes, a public folder or a flat index.html plus game.js, discovery reads your real dependencies and entry point."
            />
            <ul className="space-y-4">
              {BENEFITS.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm leading-6 text-muted">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-accent-line bg-accent-soft text-accent">
                    <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link href="/docs#engines" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent transition-colors hover:text-accent-strong">
              Check supported engines <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-subtle">Example folder</p>
              <span className="rounded-md border border-line-strong bg-panel px-2 py-1 text-[11px] font-medium text-muted">Vite + Three.js</span>
            </div>
            <CodeWindow title="games/tumble-club" preClassName="text-xs leading-7 sm:text-[13px]">
              <span className="text-subtle">opengamehub/</span>
              {"\n"}
              <span className="text-subtle">└── </span>
              <span className="text-fg">games/</span>
              {"\n"}
              <span className="text-subtle">    └── </span>
              <span className="font-semibold text-accent">tumble-club/</span>
              {"\n"}
              <span className="text-subtle">        ├── </span>package.json
              {"\n"}
              <span className="text-subtle">        ├── </span>vite.config.ts
              {"\n"}
              <span className="text-subtle">        ├── </span>
              <span className="text-fg">opengamehub.json</span>
              <span className="text-subtle">  # optional</span>
              {"\n"}
              <span className="text-subtle">        ├── </span>index.html
              {"\n"}
              <span className="text-subtle">        └── </span>src/
            </CodeWindow>
            <div className="flex items-start gap-3 rounded-lg border border-line bg-panel px-4 py-3 text-sm leading-6 text-muted">
              <ShieldCheck className="mt-1 size-4 shrink-0 text-accent" aria-hidden="true" />
              <p>Keep changes inside your own game folder. The platform and other community games stay untouched.</p>
            </div>
          </div>
        </section>

        <section id="ai-prompt" aria-labelledby="ai-prompt-title" className="min-w-0 space-y-6 border-t border-line pt-10 sm:pt-12">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:items-end lg:gap-14">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-accent">
                <Sparkles className="size-4" aria-hidden="true" />
                Optional developer tool
              </span>
              <h2 id="ai-prompt-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">AI migration prompt</h2>
              <p className="max-w-xl text-[15px] leading-7 text-muted">
                Paste this into Cursor, Claude Code or Gemini with your game open. It helps adjust asset paths and build output while preserving your existing gameplay.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <Link href="/docs#rules" className={buttonStyles({ variant: "secondary", size: "sm" })}>
                Technical rules <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
              <a href={`${REPO_URL}/blob/main/docs/AI_GAME_MIGRATION_PROMPT.md`} target="_blank" rel="noreferrer" className={buttonStyles({ variant: "ghost", size: "sm" })}>
                Open on GitHub <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
          <CopyPromptBlock title="docs/AI_GAME_MIGRATION_PROMPT.md" content={AI_MIGRATION_PROMPT_TEXT} />
        </section>

        <section id="commands" aria-labelledby="commands-title" className="min-w-0 space-y-6 border-t border-line pt-10 sm:pt-12">
          <SectionHeading
            id="commands-title"
            title="Local commands"
            description="Everything you need to check your game before opening a pull request. Replace your-slug with your actual game folder name."
          />
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
            <CodeWindow
              title="terminal"
              language="Shell"
              copyText={COMMANDS.map(({ command }) => command).join("\n")}
            >
              {COMMANDS.map(({ command }, i) => (
                <React.Fragment key={command}>
                  {i > 0 && "\n"}
                  <span className="text-subtle">$ </span>
                  <span className="text-fg">{command}</span>
                </React.Fragment>
              ))}
            </CodeWindow>
            <dl className="overflow-hidden rounded-xl border border-line-strong bg-panel divide-y divide-line">
              {COMMANDS.map(({ command, detail }) => (
                <div key={command} className="grid min-w-0 gap-1.5 px-4 py-3 sm:px-5">
                  <dt className="font-mono text-xs font-medium text-accent [overflow-wrap:anywhere]">{command}</dt>
                  <dd className="text-sm leading-relaxed text-muted">{detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="flex min-w-0 flex-col gap-7 rounded-xl border border-line-strong bg-panel p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
          <div className="flex min-w-0 items-start gap-4">
            <span className="hidden size-11 shrink-0 place-items-center rounded-xl border border-accent-line bg-accent-soft text-accent sm:grid">
              <GitPullRequest className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Ready to submit?</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">Check these three things before opening your pull request.</p>
              <ul className="mt-4 space-y-3">
                {CHECKLIST.map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed text-muted">
                    <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <a href={`${REPO_URL}/pulls`} target="_blank" rel="noreferrer" className={buttonStyles({ variant: "primary" })}>
              Open GitHub <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
            <Link href="/docs" className={buttonStyles({ variant: "secondary" })}>
              <Code2 className="size-4" aria-hidden="true" /> Reference
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
