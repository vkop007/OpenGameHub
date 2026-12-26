import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { readRegistryFile } from "../packages/game-registry/src/index.ts";
import { scanGamesDirectory } from "../packages/game-discovery/src/index.ts";
import { assertCompleteReleaseRegistry } from "./registry-release-gate.ts";
import { runLiveBrowserTests } from "../tests/e2e/platform.spec.ts";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const NEXT_SERVER_APP_DIR = path.join(ROOT_DIR, "apps", "web", ".next", "server", "app");
const PUBLIC_DIR = path.join(ROOT_DIR, "apps", "web", "public");
const REGISTRY_PATH = path.join(ROOT_DIR, "generated", "games.json");

// Ignore serialized React payloads; these checks target the HTML elements a
// browser actually parses. Runtime interactivity is covered by the live suite.
function markup(html: string) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
}

function attributes(html: string, name: string) {
  return Array.from(html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, "g")), (match) => match[1]);
}

function decodeHtml(text: string) {
  return text.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function readPage(route: string) {
  const filename = route === "/" ? "index" : route.slice(1);
  const file = path.join(NEXT_SERVER_APP_DIR, `${filename}.html`);
  assert.ok(fs.existsSync(file), `Missing prerendered route ${route}`);
  return markup(fs.readFileSync(file, "utf8"));
}

function verifyInternalLinks(pages: Map<string, string>) {
  for (const [route, html] of pages) {
    const ids = attributes(html, "id");
    assert.equal(ids.length, new Set(ids).size, `Duplicate HTML IDs on ${route}`);
    assert.ok(ids.includes("main"), `Missing main landmark on ${route}`);
    assert.ok(html.includes('href="#main"'), `Missing skip-to-content link on ${route}`);
    assert.equal((html.match(/<h1(?:\s|>)/g) ?? []).length, 1, `Expected one primary heading on ${route}`);

    for (const tag of html.matchAll(/<a\b[^>]*>/g)) {
      const href = attributes(tag[0], "href")[0];
      if (!href || href.startsWith("mailto:") || href.startsWith("tel:")) continue;
      const url = new URL(decodeHtml(href), `http://opengamehub.test${route}`);
      if (url.origin !== "http://opengamehub.test") continue;
      const destination = url.pathname.replace(/\/$/, "") || "/";
      const target = pages.get(destination);
      assert.ok(target, `Broken internal link on ${route}: ${href}`);
      if (url.hash.length > 1) {
        assert.ok(
          attributes(target, "id").includes(decodeURIComponent(url.hash.slice(1))),
          `Broken anchor on ${route}: ${href}`
        );
      }
    }
  }
}

async function runBrowserE2EVerification() {
  console.log("=== Running OpenGameHub Production HTML & E2E Checks ===\n");

  const registry = readRegistryFile(REGISTRY_PATH);
  assertCompleteReleaseRegistry(registry, scanGamesDirectory(path.join(ROOT_DIR, "games")));
  console.log(`✔ Registry release gate: all ${registry.games.length} discovered games published at current versions; zero failures`);

  // 1. Verify Homepage (/) prerendered HTML & DOM elements
  const indexHtml = readPage("/");

  assert.ok(!/fonts\.(?:googleapis|gstatic)\.com/i.test(indexHtml), "Homepage must not request Google font stylesheets or preconnects");
  for (const fontName of ["Geist-Variable.woff2", "GeistMono-Variable.woff2"]) {
    const bytes = fs.readFileSync(path.join(PUBLIC_DIR, "fonts", fontName));
    assert.equal(bytes.subarray(0, 4).toString("ascii"), "wOF2", `Invalid local WOFF2 ${fontName}`);
  }
  assert.ok(indexHtml.includes('data-testid="hero-heading"'), "Homepage missing hero heading");
  assert.ok(indexHtml.includes('data-testid="game-search-input"'), "Homepage missing search input");
  assert.ok(indexHtml.includes('data-testid="category-filter-select"'), "Homepage missing category filter");
  assert.ok(indexHtml.includes('data-testid="engine-filter-select"'), "Homepage missing engine filter");

  // Ensure homepage does NOT load any game iframe or game bundle JS
  assert.ok(!indexHtml.includes('data-testid="game-iframe"'), "Homepage must not eagerly mount game iframes");
  for (const g of registry.games) {
    assert.ok(
      indexHtml.includes(`data-testid="game-card-${g.id}"`),
      `Homepage missing game card for ${g.id}`
    );
  }
  console.log("✔ E2E Check 1: Homepage renders all registry game cards, search/filter controls, and lazy-loads iframes");

  // 2. Verify Game Library (/games)
  const gamesHtml = readPage("/games");
  assert.ok(gamesHtml.includes('data-testid="library-heading"'));
  assert.ok(gamesHtml.includes('data-testid="games-grid"'));
  for (const control of ["game-search-input", "category-filter-select", "engine-filter-select", "sort-select", "games-count-summary"]) {
    assert.ok(gamesHtml.includes(`data-testid="${control}"`), `Library missing ${control}`);
  }
  assert.ok(gamesHtml.includes('id="game-search"'), "Library search deep link must exist");
  assert.ok(!gamesHtml.includes('data-testid="game-iframe"'), "Library must not eagerly mount game iframes");
  for (const game of registry.games) {
    assert.ok(gamesHtml.includes(`data-testid="game-card-${game.id}"`), `Library missing game card for ${game.id}`);
  }
  const pages = new Map([["/", indexHtml], ["/games", gamesHtml]]);
  console.log("✔ E2E Check 2: Game Library (/games) renders responsive grid, search, category, engine, and sort controls");

  // 3. Verify Game Details & Embedded Player (/games/[slug]) and /play redirect for every published game
  for (const g of registry.games) {
    const detailRoute = `/games/${g.id}`;
    const detailHtml = readPage(detailRoute);
    pages.set(detailRoute, detailHtml);
    assert.ok(decodeHtml(detailHtml).includes(g.name), `Detail page missing game title ${g.name}`);
    assert.ok(!detailHtml.includes('data-testid="game-iframe"'), `Detail page must not eagerly mount the game iframe for ${g.id}`);
    assert.ok(detailHtml.includes('data-testid="player-start-button"'), `Detail page missing play action for ${g.id}`);
    assert.ok(detailHtml.includes("Published bundle"), `Detail page must label total bundle size truthfully for ${g.id}`);
    assert.ok(!detailHtml.includes("Download size"), `Published bundle must not be called initial download for ${g.id}`);
    assert.ok(detailHtml.includes(`data-game-src="${g.playUrl}"`), `Player destination for ${g.id} must point to ${g.playUrl}`);
    assert.ok(detailHtml.includes('data-testid="player-restart-button"'), "Player missing restart control");
    assert.ok(detailHtml.includes('data-testid="player-fullscreen-button"'), "Player missing fullscreen control");

    const playHtmlPath = path.join(NEXT_SERVER_APP_DIR, "play", `${g.id}.html`);
    assert.ok(fs.existsSync(playHtmlPath), `Missing player redirect page for ${g.id}`);

    if (g.thumbnail?.startsWith("/")) {
      assert.ok(fs.existsSync(path.join(PUBLIC_DIR, g.thumbnail.slice(1))), `Missing game thumbnail for ${g.id}`);
    }

    // Verify underlying static game entry and referenced assets exist in apps/web/public/_games
    const staticEntryFile = path.join(PUBLIC_DIR, g.playUrl.replace(/^\//, ""));
    assert.ok(fs.existsSync(staticEntryFile), `Missing static built entry ${staticEntryFile}`);
    const gameEntryHtml = fs.readFileSync(staticEntryFile, "utf8");
    assert.ok(gameEntryHtml.toLowerCase().includes("<html"), `Invalid HTML in ${staticEntryFile}`);
  }
  console.log(
    `✔ E2E Check 3: Verified Game Details with Embedded Player (/games/[slug]), /play redirect, and static bundles for all ${registry.games.length} games`
  );

  // 4. Verify Contribute (/contribute), Docs (/docs), and 404 Not Found (/not-found) pages
  const contributeHtml = readPage("/contribute");
  pages.set("/contribute", contributeHtml);
  assert.ok(contributeHtml.includes('data-testid="contribute-heading"'));
  assert.ok(contributeHtml.includes('data-testid="copy-prompt-button"'));
  assert.ok(contributeHtml.includes('data-testid="ai-migration-prompt-content"'));

  const docsHtml = readPage("/docs");
  pages.set("/docs", docsHtml);
  assert.ok(docsHtml.includes('data-testid="docs-heading"'));
  assert.ok(docsHtml.includes("opengamehub.json"));

  const notFoundHtml = readPage("/_not-found");
  pages.set("/_not-found", notFoundHtml);
  assert.ok(notFoundHtml.includes('data-testid="not-found-heading"'));
  console.log("✔ E2E Check 4: Verified /contribute (with copyable AI prompt), /docs, and 404 Not Found pages");

  verifyInternalLinks(pages);
  console.log("✔ E2E Check 5: All internal navigation and anchor targets resolve; pages have unique IDs, one primary heading and skip links");

  if (process.env.OGH_BROWSER_E2E === "1") {
    await runLiveBrowserTests(registry.games);
  } else {
    console.log("ℹ Live browser checks not requested (set OGH_BROWSER_E2E=1 with Playwright/Chromium installed).");
  }

  console.log("\nAll requested E2E checks passed!");
}

runBrowserE2EVerification().catch((err) => {
  console.error("E2E verification failed:", err);
  process.exit(1);
});
