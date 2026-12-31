import React from "react";
import Link from "next/link";
import { MANIFEST_JSON_SCHEMA } from "@opengamehub/game-discovery";
import { PageHeader } from "@/components/page-header";
import { CodeWindow } from "@/components/code-window";
import { buttonStyles } from "@/components/ui/button";
import {
  ArrowRight, ArrowUpRight, BookOpen, Box, ChevronDown, CircleAlert,
  Code2, FileJson, FolderOpen, GitPullRequest, ShieldCheck
} from "lucide-react";

export const metadata = {
  title: "Documentation — OpenGameHub",
  description:
    "Technical documentation for OpenGameHub: supported frameworks, build adapters, manifest schema, asset rules, security isolation, and troubleshooting."
};

const REPO_URL = "https://github.com/vkop007/OpenGameHub";

const TOC = [
  { id: "engines", label: "Supported engines", icon: Box },
  { id: "adapters", label: "Build adapters", icon: Code2 },
  { id: "rules", label: "Folder and asset rules", icon: FolderOpen },
  { id: "schema", label: "Manifest schema", icon: FileJson },
  { id: "errors", label: "Common errors", icon: CircleAlert }
] as const;

function DocNavigation() {
  return (
    <nav aria-label="On this page" className="min-w-0">
      <ul className="space-y-1">
        {TOC.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="group flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-raised hover:text-fg"
            >
              <Icon className="size-4 shrink-0 text-subtle transition-colors group-hover:text-accent" aria-hidden="true" />
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function DocSection({
  id,
  index,
  title,
  intro,
  children
}: {
  id: string;
  index: number;
  title: string;
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="min-w-0 space-y-5 border-t border-line pt-9 first:border-t-0 first:pt-0 sm:space-y-6 sm:pt-12"
    >
      <div className="space-y-3">
        <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-widest text-accent">
          <span className="h-px w-5 bg-accent" aria-hidden="true" />
          Chapter {String(index).padStart(2, "0")}
        </span>
        <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight sm:text-[1.875rem]">
          <a href={`#${id}`} className="group inline-flex flex-wrap items-center gap-2">
            {title}
            <span aria-hidden="true" className="font-mono text-lg font-normal text-subtle opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">#</span>
          </a>
        </h2>
        <p className="max-w-2xl text-[15px] leading-7 text-muted">{intro}</p>
      </div>
      {children}
    </section>
  );
}

/** Label on the left, detail on the right, hairline between rows. */
function DefinitionList({ items }: { items: { term: React.ReactNode; detail: React.ReactNode }[] }) {
  return (
    <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line-strong bg-panel">
      {items.map((item, i) => (
        <div key={i} className="grid min-w-0 gap-2 px-4 py-4 md:grid-cols-[minmax(10rem,0.8fr)_minmax(0,1.7fr)] md:gap-7 md:px-5 md:py-5">
          <dt className="min-w-0 break-words text-sm font-semibold leading-6 text-fg [overflow-wrap:anywhere]">{item.term}</dt>
          <dd className="min-w-0 break-words text-sm leading-7 text-muted [overflow-wrap:anywhere]">{item.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

const SCHEMA = JSON.stringify(MANIFEST_JSON_SCHEMA, null, 2);

export default function DocsPage() {
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Docs" }]}
        eyebrow="Developer reference"
        eyebrowIcon={<BookOpen className="size-3.5" />}
        titleTestId="docs-heading"
        title="Developer documentation"
        description="How OpenGameHub discovers, validates, builds and sandboxes community browser games into self-contained static bundles."
        aside={
          <a href={`${REPO_URL}/blob/main/README.md`} target="_blank" rel="noreferrer" className={buttonStyles({ variant: "secondary" })}>
            View source <ArrowUpRight className="size-4" aria-hidden="true" />
          </a>
        }
      />

      <div className="page-shell grid items-start gap-8 pb-16 pt-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12 lg:pb-20 lg:pt-12">
        <aside className="min-w-0 lg:sticky lg:top-24">
          <details className="group overflow-hidden rounded-xl border border-line-strong bg-panel lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-sm font-semibold text-fg [&::-webkit-details-marker]:hidden">
              On this page
              <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t border-line px-2 py-2"><DocNavigation /></div>
          </details>
          <div className="hidden lg:block">
            <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-subtle">Reference</p>
            <DocNavigation />
            <div className="mt-7 border-t border-line pt-5">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-subtle">Get involved</p>
              <Link href="/contribute" className="mt-3 flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-raised hover:text-fg">
                <GitPullRequest className="size-4 shrink-0 text-accent" aria-hidden="true" />
                Contributor guide
              </Link>
              <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer" className="flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-raised hover:text-fg">
                <ArrowUpRight className="size-4 shrink-0 text-subtle" aria-hidden="true" />
                Report an issue
              </a>
            </div>
          </div>
        </aside>

        <article aria-label="Developer documentation" className="min-w-0 max-w-4xl space-y-10 sm:space-y-12">
          <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-accent-line bg-accent-soft p-4 sm:p-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-accent-line text-accent">
                <GitPullRequest className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-fg">Building your first contribution?</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">Start with the practical submission guide, then return here for the technical details.</p>
              </div>
            </div>
            <Link href="/contribute" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent transition-colors hover:text-accent-strong">
              Get started <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <DocSection
            id="engines"
            index={1}
            title="Supported engines and frameworks"
            intro={<>Detection happens automatically from <code>package.json</code> dependencies, Vite configs and entry HTML or JS files. The V1 platform supports the web-native stacks below.</>}
          >
            <DefinitionList items={[
              {
                term: "3D engines",
                detail: <>Three.js (<code>three</code>), React Three Fiber (<code>@react-three/fiber</code>), Babylon.js (<code>@babylonjs/core</code>), PlayCanvas (<code>playcanvas</code>)</>
              },
              {
                term: "2D engines",
                detail: <>Phaser (<code>phaser</code>), PixiJS (<code>pixi.js</code>), HTML5 Canvas 2D</>
              },
              {
                term: "Godot Web",
                detail: <>Use a single-threaded static Web export with matching HTML, JS, WASM and PCK files. Set <code>{'"engine": "godot"'}</code> in the manifest.</>
              },
              {
                term: "App frameworks",
                detail: "Vanilla HTML, JS or TS, React with Vite, Vue with Vite, Svelte with Vite"
              }
            ]} />
            <div className="flex items-start gap-3 rounded-lg border border-line bg-panel px-4 py-3.5 text-sm leading-relaxed text-muted">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
              <p><span className="font-semibold text-fg">Not supported in V1:</span> Unity WebGL, raw Godot projects, native binaries and server-dependent games.</p>
            </div>
          </DocSection>

          <DocSection
            id="adapters"
            index={2}
            title="Build adapters"
            intro="Every supported project compiles through one of two isolated adapters, then passes a sandbox verification step."
          >
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-line-strong bg-panel p-5">
                <span className="rounded border border-line-strong px-2 py-1 font-mono text-xs text-accent">static</span>
                <h3 className="mt-4 text-base font-semibold">Static HTML</h3>
                <p className="mt-2 text-sm leading-7 text-muted">
                  Validates <code>index.html</code>, excludes dev config files, rewrites root-relative asset paths to <code>./</code> and verifies that every referenced file exists.
                </p>
              </div>
              <div className="rounded-xl border border-line-strong bg-panel p-5">
                <span className="rounded border border-line-strong px-2 py-1 font-mono text-xs text-accent">vite</span>
                <h3 className="mt-4 text-base font-semibold">Vite</h3>
                <p className="mt-2 text-sm leading-7 text-muted">
                  Builds in an isolated temporary directory with <code>base: &quot;./&quot;</code> and writes static files to <code>/_games/&lt;id&gt;/&lt;version&gt;/</code>.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-line-strong bg-panel px-4 py-4 sm:px-5">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold">Sandbox verification</h3>
                <p className="mt-1 text-sm leading-7 text-muted">Runs asset checks and script sanitization, then loads the game in an iframe without <code>allow-same-origin</code>.</p>
              </div>
            </div>
          </DocSection>

          <DocSection
            id="rules"
            index={3}
            title="Folder and asset rules"
            intro="Three rules cover almost every validation failure."
          >
            <DefinitionList items={[
              {
                term: "Slug naming",
                detail: <>Folder names in <code>/games</code> use lowercase kebab-case (<code>a-z0-9-</code>, 2 to 64 characters), for example <code>games/stormwake-arena/</code>.</>
              },
              {
                term: "Relative asset paths",
                detail: <>Games run from <code>/_games/&lt;slug&gt;/&lt;version&gt;/index.html</code>. Use <code className="text-fg">./assets/sprite.png</code>, not <code>/assets/sprite.png</code>.</>
              },
              {
                term: "Sandboxed iframe",
                detail: <>Games run with <code>sandbox=&quot;allow-scripts allow-pointer-lock&quot;</code> and never <code>allow-same-origin</code>, which keeps the parent page and its storage out of reach.</>
              }
            ]} />
          </DocSection>

          <DocSection
            id="schema"
            index={4}
            title="Manifest schema"
            intro={<><code>opengamehub.json</code> is optional. When present it is validated against this JSON schema by <code>pnpm game:validate</code>. Custom shell commands are not allowed.</>}
          >
            <CodeWindow
              title="opengamehub.schema.json"
              language="JSON"
              copyText={SCHEMA}
              preClassName="max-h-[30rem] text-[12.5px] leading-6"
            >
              {SCHEMA}
            </CodeWindow>
          </DocSection>

          <DocSection
            id="errors"
            index={5}
            title="Common validation errors"
            intro="CI validates every pull request. These are the failures contributors hit most often."
          >
            <DefinitionList items={[
              {
                term: <span className="font-mono text-[12px] font-medium text-danger">MISSING_ENTRY_HTML</span>,
                detail: <>Make sure <code>index.html</code> exists at the root of <code>games/&lt;your-game&gt;/</code>.</>
              },
              {
                term: <span className="font-mono text-[12px] font-medium text-danger">MANIFEST_FORBIDDEN_COMMAND_KEY</span>,
                detail: <>Remove shell overrides such as <code>buildCommand</code> or <code>scripts</code> from <code>opengamehub.json</code>.</>
              },
              {
                term: "Missing referenced assets",
                detail: <>Check that every <code>&lt;script src&gt;</code> and <code>&lt;link href&gt;</code> points to a relative file that exists inside your game folder.</>
              }
            ]} />
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line-strong bg-panel p-5">
              <div>
                <h3 className="text-sm font-semibold">Need a hand preparing your build?</h3>
                <p className="mt-1 text-sm text-muted">Use the AI migration prompt to check compatibility.</p>
              </div>
              <Link href="/contribute#ai-prompt" className={buttonStyles({ variant: "secondary", size: "sm" })}>
                View migration prompt <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </DocSection>
        </article>
      </div>
    </>
  );
}
