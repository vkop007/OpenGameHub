import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";
import fs from "node:fs";
import type { PublishedGameEntry } from "../../packages/game-registry/src/index.ts";
import { runPlayerBridgeRegression } from "./player-bridge.spec.ts";

// Optional live-browser suite. The static production-output checks run on every
// CI invocation; set OGH_BROWSER_E2E=1 with Playwright and Chromium installed to
// exercise the same production site's keyboard, pointer, search and clipboard UI.
type Page = import("playwright").Page;
type Launcher = typeof import("playwright").chromium;

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "../..");

async function availablePort() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
  return address.port;
}

async function startProductionServer() {
  if (process.env.OGH_E2E_BASE_URL) {
    return { url: process.env.OGH_E2E_BASE_URL.replace(/\/$/, ""), stop() {} };
  }

  const port = await availablePort();
  const web = path.join(ROOT, "apps", "web");
  const server = spawn(
    process.execPath,
    [path.join(web, "node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "-p", String(port)],
    { cwd: web, stdio: ["ignore", "pipe", "pipe"] }
  );
  let logs = "";
  server.stdout.on("data", (data) => { logs += String(data); });
  server.stderr.on("data", (data) => { logs += String(data); });
  const url = `http://127.0.0.1:${port}`;
  try {
    for (let tries = 0; tries < 120; tries++) {
      if (server.exitCode !== null) break;
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
        if (response.ok) return { url, stop: () => server.kill() };
      } catch {
        // Next may still be starting.
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`Production server did not become ready.\n${logs}`);
  } catch (error) {
    server.kill();
    throw error;
  }
}

async function assertLocalFonts(page: Page) {
  const fonts = await page.evaluate(async () => {
    const sans = await document.fonts.load('400 16px "Geist"', "OpenGameHub");
    const mono = await document.fonts.load('500 16px "Geist Mono"', "OpenGameHub");
    await document.fonts.ready;
    const resources = performance.getEntriesByType("resource").map((e) => new URL(e.name));
    return {
      sans: sans.some((f) => f.status === "loaded"),
      mono: mono.some((f) => f.status === "loaded"),
      paths: resources.filter((u) => u.origin === location.origin).map((u) => u.pathname),
      externalFonts: resources.filter((u) => /(?:fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname)).length
    };
  });
  assert.ok(fonts.sans && fonts.mono, "Both Geist families must decode and load locally");
  assert.ok(fonts.paths.includes("/fonts/Geist-Variable.woff2") && fonts.paths.includes("/fonts/GeistMono-Variable.woff2"), "Both fonts must use same-origin resources");
  assert.equal(fonts.externalFonts, 0, "No external font requests");
}

async function assertVisible(page: Page, testId: string) {
  await page.getByTestId(testId).waitFor({ state: "visible" });
}

async function assertCardIds(page: Page, expected: string[]) {
  const cards = page.getByTestId(/^game-card-/);
  // Poll after React rerenders, including any debounced search.
  await page.waitForFunction((ids) => {
    const actual = [...document.querySelectorAll('[data-testid^="game-card-"]')]
      .map((card) => card.getAttribute("data-testid"));
    return JSON.stringify(actual) === JSON.stringify(ids.map((id) => `game-card-${id}`));
  }, expected);
  assert.equal(await cards.count(), expected.length);
}

async function verifyCardImages(page: Page, games: PublishedGameEntry[]) {
  for (const game of games) {
    if (!game.thumbnail) continue;
    const image = page.getByTestId(`game-card-${game.id}`).locator("img");
    await image.scrollIntoViewIfNeeded();
    const decoded = await image.evaluate(async (element: HTMLImageElement) => {
      await element.decode();
      return element.complete && element.naturalWidth > 0 && element.naturalHeight > 0;
    });
    assert.ok(decoded, `Game artwork failed to decode: ${game.id}`);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function assertNoOverflow(page: Page) {
  const width = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }));
  assert.ok(
    width.document <= width.viewport + 1 && width.body <= width.viewport + 1,
    `Horizontal page overflow at ${page.url()}: ${JSON.stringify(width)}`
  );
}

async function open(page: Page, url: string, expectedStatus = 200) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  assert.equal(response?.status(), expectedStatus, `Unexpected status for ${url}`);
}

async function capture(page: Page, file: string) {
  const folder = process.env.OGH_E2E_SCREENSHOT_DIR;
  if (!folder) return;
  fs.mkdirSync(folder, { recursive: true });
  await page.screenshot({ path: path.join(folder, file), fullPage: true, animations: "disabled" });
}

export async function runLiveBrowserTests(games: PublishedGameEntry[]) {
  let chromium: Launcher;
  try {
    ({ chromium } = require("playwright"));
  } catch {
    throw new Error("OGH_BROWSER_E2E=1 requires Playwright. Install it and its Chromium browser before retrying.");
  }

  const server = await startProductionServer();
  // Constrained software-rendering environments can validate the real player
  // UI with a tiny frame document while still fetching every real game bundle
  // separately. This never replaces game-build or gameplay verification.
  const stubGameFrames = process.env.OGH_E2E_STUB_GAMES === "1";
  const preparePage = async (page: Page) => {
    if (stubGameFrames) {
      await page.route("**/_games/**/index.html", (route) => route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><body style='background:#1b1d22;color:white;font:16px sans-serif'>Isolated player test frame</body></html>"
      }));
    }
  };
  if (stubGameFrames) console.log("ℹ Validating player UI with a lightweight frame fixture; real game bundle URLs tested separately.");
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
    args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"]
  }).catch((error) => {
    server.stop();
    throw error;
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: server.url });
    const page = await context.newPage();
    await preparePage(page);
    page.setDefaultTimeout(12000);
    page.setDefaultNavigationTimeout(25000);
    const platformErrors: string[] = [];
    const rememberError = (error: Error) => platformErrors.push(error.message);
    page.on("pageerror", rememberError);

    await page.route(/^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//, (route) => route.abort());
    await open(page, server.url);
    await assertVisible(page, "hero-heading");
    await assertLocalFonts(page);
    for (const game of games) await assertVisible(page, `game-card-${game.id}`);
    assert.equal(await page.getByTestId("game-iframe").count(), 0, "Home must not eagerly load game iframes");
    await assertNoOverflow(page);
    await verifyCardImages(page, games);
    await capture(page, "home-desktop.png");

    await page.getByTestId("hero-browse-games").click();
    await assertVisible(page, "library-heading");
    assert.equal(new URL(page.url()).pathname, "/games");
    assert.equal(await page.getByTestId("nav-games").getAttribute("aria-current"), "page");
    const search = page.getByTestId("game-search-input");
    const initialIds = await page.getByTestId(/^game-card-/).evaluateAll((cards) =>
      cards.map((card) => card.getAttribute("data-testid")!.replace(/^game-card-/, ""))
    );
    assert.equal(initialIds.length, games.length);
    assert.deepEqual(new Set(initialIds), new Set(games.map((game) => game.id)));
    const byId = new Map(games.map((game) => [game.id, game]));
    const featured = byId.get(initialIds[0])!;

    // Keyboard accessibility and search even after a route transition.
    await page.keyboard.press("Control+k");
    assert.equal(
      await search.evaluate((element) => document.activeElement === element),
      true,
      "Ctrl+K must focus library search"
    );
    await search.fill(featured.name);
    await assertVisible(page, `game-card-${featured.id}`);
    await search.fill("non-existent-xyz-game-0000");
    await assertVisible(page, "empty-results-state");
    assert.equal(await page.getByTestId(/^game-card-/).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Open a random game" }).isDisabled(), true);
    await page.getByTestId("reset-filters-button").click();
    await assertCardIds(page, initialIds);

    // Use actual registry metadata, not a fixture that goes stale as games are added.
    const category = featured.category.toLowerCase();
    const categoryPill = page.getByTestId(`category-pill-${category}`);
    if (await categoryPill.count() && await categoryPill.isVisible()) {
      await categoryPill.click();
      assert.equal(await categoryPill.getAttribute("aria-pressed"), "true");
    } else {
      await page.getByTestId("category-filter-select").selectOption(category);
    }
    await assertCardIds(page, initialIds.filter((id) => {
      const game = byId.get(id)!;
      return game.category.toLowerCase() === category || game.tags.some((tag) => tag.toLowerCase() === category);
    }));
    await page.getByTestId("reset-filters-button").click();

    await page.getByTestId("engine-filter-select").selectOption(featured.engine);
    await assertCardIds(page, initialIds.filter((id) => byId.get(id)!.engine === featured.engine));
    await page.getByTestId("reset-filters-button").click();

    await page.getByTestId("sort-select").selectOption("name-asc");
    await assertCardIds(page, [...initialIds].sort((a, b) => byId.get(a)!.name.localeCompare(byId.get(b)!.name)));
    await page.getByTestId("sort-select").selectOption("name-desc");
    await assertCardIds(page, [...initialIds].sort((a, b) => byId.get(b)!.name.localeCompare(byId.get(a)!.name)));
    await page.getByTestId("sort-select").selectOption("size-asc");
    await assertCardIds(page, [...initialIds].sort((a, b) => byId.get(a)!.bundleSizeBytes - byId.get(b)!.bundleSizeBytes));
    await page.getByTestId("reset-filters-button").click();
    await assertCardIds(page, initialIds);
    await assertNoOverflow(page);
    await verifyCardImages(page, games);
    await capture(page, "library-desktop.png");

    await page.getByRole("link", { name: "Search games", exact: true }).click();
    assert.equal(await search.evaluate((element) => document.activeElement === element), true);
    await search.fill(featured.name);
    await assertVisible(page, `game-card-${featured.id}`);
    if (await page.getByTestId(/^game-card-/).count() === 1) {
      await page.getByRole("button", { name: "Open a random game" }).click();
      await assertVisible(page, "detail-game-title");
      assert.equal(new URL(page.url()).pathname, `/games/${featured.id}`);
    }

    await open(page, `${server.url}/contribute`);
    await assertVisible(page, "contribute-heading");
    const prompt = await page.getByTestId("ai-migration-prompt-content").textContent();
    assert.ok(prompt && prompt.length > 200, "AI migration prompt must contain complete instructions");
    await page.getByTestId("copy-prompt-button").click();
    await page.getByTestId("copy-prompt-button").filter({ hasText: /copied/i }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), prompt, "Copy must include the entire AI prompt");
    await assertNoOverflow(page);
    await capture(page, "contribute-desktop.png");

    await page.getByTestId("nav-docs").click();
    await assertVisible(page, "docs-heading");
    assert.ok(await page.locator("#schema").count(), "Documentation manifest deep link must exist");
    await assertNoOverflow(page);
    await capture(page, "docs-desktop.png");
    await open(page, `${server.url}/games/non-existent-game-slug-0000`, 404);
    await assertVisible(page, "not-found-heading");

    assert.deepEqual(platformErrors, [], "Platform pages must render without uncaught JavaScript errors");
    // Contributed game runtimes are isolated from the website. Test the player
    // integration and route contract separately rather than treating game JS
    // errors on browsers without GPU/audio as platform hydration failures.
    page.off("pageerror", rememberError);
    for (const game of games) {
      const runtimeRequests: string[] = [];
      const trackRuntimeRequest = (request: { url(): string }) => {
        if (new URL(request.url()).pathname.startsWith("/_games/")) runtimeRequests.push(request.url());
      };
      page.on("request", trackRuntimeRequest);
      await open(page, `${server.url}/games/${game.id}`);
      await assertVisible(page, "detail-game-title");
      assert.equal(await page.getByTestId("detail-game-title").textContent(), game.name);
      const iframe = page.getByTestId("game-iframe");
      const start = page.getByTestId("player-start-button");
      await start.waitFor({ state: "visible" });
      assert.equal(await iframe.count(), 0, `Detail page eagerly mounted the game frame for ${game.name}`);
      assert.equal(await page.getByTestId("player-stage-container").getAttribute("data-game-src"), game.playUrl);
      const staticBundle = await context.request.get(new URL(game.playUrl, server.url).href);
      assert.ok(staticBundle.ok(), `Game entry file is not served for ${game.name}`);
      if (game.id === featured.id) {
        await capture(page, "game-desktop.png");
        const share = page.getByTestId("share-game-button");
        await share.click();
        await share.filter({ hasText: /link copied/i }).waitFor();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${server.url}/games/${game.id}`);
      }
      assert.deepEqual(runtimeRequests, [], `Game runtime was requested before Play on ${game.name}`);
      const requestedEntry = page.waitForRequest((request) => new URL(request.url()).pathname === game.playUrl);
      await start.click();
      await requestedEntry;
      await iframe.waitFor({ state: "visible" });
      assert.equal(await iframe.getAttribute("sandbox"), "allow-scripts allow-pointer-lock");
      assert.equal(await iframe.getAttribute("src"), game.playUrl);
      assert.ok(runtimeRequests.some((url) => new URL(url).pathname === game.playUrl), `Play did not request the entry for ${game.name}`);
      page.off("request", trackRuntimeRequest);
      const previousIframe = await iframe.elementHandle();
      await page.getByTestId("player-restart-button").click();
      await page.waitForFunction((oldFrame) => oldFrame !== null && !oldFrame.isConnected, previousIframe);
      await iframe.waitFor({ state: "visible" });
      assert.equal(await iframe.getAttribute("src"), game.playUrl);
      await assertVisible(page, "player-fullscreen-button");
      await assertNoOverflow(page);
      if (game.id === featured.id) {
        const fullscreen = page.getByTestId("player-fullscreen-button");
        const playingFrame = await iframe.elementHandle();
        await fullscreen.click();
        await fullscreen.waitFor({ state: "hidden" });
        assert.equal(await page.getByTestId("player-restart-button").isVisible(), false);
        await assertVisible(page, "game-iframe");
        if (await page.evaluate(() => Boolean(document.fullscreenElement))) {
          await page.evaluate(() => document.exitFullscreen());
        } else {
          await page.getByRole("button", { name: "Exit fullscreen" }).click();
        }
        await fullscreen.waitFor({ state: "visible" });
        assert.ok(await playingFrame?.evaluate((frame) => frame.isConnected), "Fullscreen must preserve gameplay");
      }
      await open(page, `${server.url}/play/${game.id}`);
      assert.equal(new URL(page.url()).pathname, `/games/${game.id}`, "Legacy play link must redirect");
    }

    await context.close();
    // Keep the bridge fixture isolated from the fullscreen window and running games.
    const bridgePage = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce"
    });
    await preparePage(bridgePage);
    bridgePage.setDefaultTimeout(12000);
    bridgePage.setDefaultNavigationTimeout(25000);
    try {
      await runPlayerBridgeRegression(bridgePage, server.url, featured);
    } finally {
      await bridgePage.close();
    }
    const mobileContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
      reducedMotion: "reduce"
    });
    const mobile = await mobileContext.newPage();
    await preparePage(mobile);
    mobile.setDefaultTimeout(12000);
    mobile.setDefaultNavigationTimeout(25000);
    await mobile.route(/^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//, (route) => route.abort());
    await open(mobile, server.url);
    await assertLocalFonts(mobile);
    await assertVisible(mobile, "hero-heading");
    await assertNoOverflow(mobile);
    await verifyCardImages(mobile, games);
    await capture(mobile, "home-mobile.png");

    const menu = mobile.getByRole("button", { name: /open menu/i });
    await menu.click();
    const closeMenu = mobile.getByRole("button", { name: /close menu/i });
    assert.equal(await closeMenu.getAttribute("aria-expanded"), "true");
    await mobile.keyboard.press("Escape");
    await menu.waitFor({ state: "visible" });
    assert.equal(await menu.getAttribute("aria-expanded"), "false");
    await menu.click();
    await mobile.getByRole("navigation", { name: /mobile/i }).getByRole("link", { name: /^games$/i }).click();
    await assertVisible(mobile, "library-heading");
    assert.equal(await menu.getAttribute("aria-expanded"), "false", "Navigation must close the mobile menu");
    await assertNoOverflow(mobile);
    const mobileCategory = mobile.getByTestId("category-filter-select");
    await mobileCategory.waitFor({ state: "visible" });
    await mobileCategory.selectOption(category);
    await assertCardIds(mobile, initialIds.filter((id) => {
      const game = byId.get(id)!;
      return game.category.toLowerCase() === category || game.tags.some((tag) => tag.toLowerCase() === category);
    }));
    await mobile.getByTestId("reset-filters-button").click();
    await assertCardIds(mobile, initialIds);
    await verifyCardImages(mobile, games);
    await capture(mobile, "library-mobile.png");

    for (const [route, testId, file] of [
      ["/contribute", "contribute-heading", "contribute-mobile.png"],
      ["/docs", "docs-heading", "docs-mobile.png"],
      [`/games/${featured.id}`, "detail-game-title", "game-mobile.png"]
    ]) {
      await open(mobile, `${server.url}${route}`);
      await assertVisible(mobile, testId);
      await assertNoOverflow(mobile);
      await capture(mobile, file);
    }
    // Simulate browsers that lack fullscreen on arbitrary elements.
    await mobile.evaluate(() => Object.defineProperty(Element.prototype, "requestFullscreen", { value: undefined }));
    await mobile.getByTestId("player-fullscreen-button").click();
    await assertVisible(mobile, "game-iframe");
    assert.equal(await mobile.getByTestId("player-preview").count(), 0);
    assert.equal(await mobile.getByTestId("player-restart-button").isVisible(), false);
    await mobile.getByRole("button", { name: "Exit fullscreen" }).click();
    await assertVisible(mobile, "player-restart-button");
    await mobileContext.close();
    console.log("✔ Live browser: desktop and mobile navigation, search/filter/sort/reset, full-prompt copy, 404, player controls, strict sandbox, bundles, redirects, decoded game artwork and responsive layouts");
  } finally {
    await browser.close();
    server.stop();
  }
}
