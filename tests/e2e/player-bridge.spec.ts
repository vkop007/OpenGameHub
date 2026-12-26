import assert from "node:assert/strict";
import type { Page, Route } from "playwright";
import type { PublishedGameEntry } from "../../packages/game-registry/src/index.ts";

/** Optional live E2E. Receives the existing suite's prepared, dedicated page.
 * The game-entry route is replaced with inert HTML, never a real WebGL game;
 * server, browser, timeouts and general platform checks stay owned by the suite.
 * Install as tests/e2e/player-bridge.spec.ts. */
export async function runPlayerBridgeRegression(page: Page, baseUrl: string, game: PublishedGameEntry) {
  const namespace = "opengamehub:bridge:v1";
  const errorMessage = "QA graphics unavailable. Enable hardware acceleration or try a WebGL 2 browser.";
  const entryUrl = new URL(game.playUrl, baseUrl).href;
  const detailUrl = `${baseUrl}/games/${game.id}`;
  let entryRequests = 0;
  let legacy = false;
  const uncaught: string[] = [];
  const onPageError = (error: Error) => uncaught.push(error.message);
  page.on("pageerror", onPageError);

  // Last-registered exact route takes precedence over preparePage's optional
  // generic stub; this isolated test does not affect the remaining games.
  const fulfillFixture = async (route: Route) => {
    const attempt = ++entryRequests;
    const mode = legacy ? "legacy" : attempt === 1 ? "fail" : "ready";
    await route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" },
      body: `<!doctype html><html><body><button id="action">Interact</button><output id="count">0</output>
<script>
const NS = ${JSON.stringify(namespace)}, MODE = ${JSON.stringify(mode)};
let port, count = 0;
window.qaReceivedPort = false;
const send = (type, payload) => port.postMessage({namespace:NS,type,payload});
if (MODE !== 'legacy') window.addEventListener('message', e => {
  if (e.source !== parent || e.data?.namespace !== NS || e.data?.type !== 'BRIDGE_INIT' || !e.ports?.[0]) return;
  port = e.ports[0]; port.start(); window.qaReceivedPort = true;
  send('LOADING_PROGRESS', {progress:25}); send('GAME_READY');
  send('GAME_STATUS', {score:${attempt === 1 ? 42 : 7},state:'playing'});
});
document.querySelector('#action').onclick = () => {
  document.querySelector('#count').textContent = ++count;
  if (MODE !== 'fail') return;
  send('GAME_ERROR', {message:${JSON.stringify(errorMessage)}});
  // Actual queued events from the failing document must not resurrect state.
  send('GAME_READY'); send('GAME_STATUS', {score:999});
  parent.postMessage({namespace:NS,type:'GAME_ERROR',payload:{message:'late error'}}, '*');
  parent.postMessage({namespace:NS,type:'GAME_STATUS',payload:{score:998}}, '*');
};
</script></body></html>`
    });
  };
  await page.route(entryUrl, fulfillFixture);
  try {
    const openDetail = async () => {
      const response = await page.goto(detailUrl, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200);
    };
    const frame = page.getByTestId("game-iframe");
    const start = page.getByTestId("player-start-button");
    const error = page.getByTestId("player-error-overlay");
    const score = page.getByTestId("player-live-score");
    const loading = page.getByTestId("player-loading-overlay");
    const child = async () => {
      const element = await frame.elementHandle();
      assert.ok(element);
      const value = await element.contentFrame();
      assert.ok(value);
      return value;
    };

    await openDetail();
    await start.waitFor({ state: "visible" });
    assert.equal(await frame.count(), 0);
    assert.equal(entryRequests, 0);
    await page.evaluate((ns) => window.postMessage({ namespace: ns, type: "GAME_ERROR", payload: { message: "wrong source" } }, "*"), namespace);
    await page.waitForTimeout(100);
    assert.equal(await error.count(), 0, "Top-window message must not be treated as a child event");

    await start.click();
    await frame.waitFor({ state: "visible" });
    await score.waitFor({ state: "visible" });
    assert.match((await score.textContent()) || "", /42/);
    assert.equal(await frame.getAttribute("sandbox"), "allow-scripts allow-pointer-lock");
    let gameFrame = await child();
    assert.equal(await gameFrame.evaluate(() => self.origin), "null");
    assert.equal(await gameFrame.evaluate(() => (window as Window & { qaReceivedPort?: boolean }).qaReceivedPort), true);
    await page.evaluate(() => {
      (window as Window & { qaRetiredWindow?: Window | null }).qaRetiredWindow = document.querySelector<HTMLIFrameElement>('[data-testid="game-iframe"]')?.contentWindow;
    });

    await gameFrame.locator("#action").focus();
    assert.equal(await page.evaluate(() => document.activeElement === document.querySelector('[data-testid="game-iframe"]')), true);
    await gameFrame.locator("#action").click();
    await error.waitFor({ state: "visible" });
    assert.match((await error.getByRole("alert").textContent()) || "", /QA graphics unavailable/);
    assert.equal(await loading.count(), 0);
    assert.equal(await score.count(), 0, "Terminal failure clears old game status");
    assert.equal(await frame.count(), 0, "Terminal failure unmounts the failed game runtime");
    const retry = error.getByRole("button", { name: "Try again" });
    await page.waitForFunction(() => document.activeElement?.getAttribute("data-testid") === "player-retry-button");
    await page.waitForTimeout(150);
    assert.equal(await score.count(), 0, "Queued old status may not resurrect after failure");
    assert.match((await error.textContent()) || "", /QA graphics unavailable/);

    await retry.press("Enter");
    await frame.waitFor({ state: "visible" });
    await score.waitFor({ state: "visible" });
    gameFrame = await child();
    assert.equal(entryRequests, 2);
    assert.match((await score.textContent()) || "", /7/);
    assert.equal(await error.count(), 0);
    assert.equal(await gameFrame.evaluate(() => self.origin), "null");
    assert.equal(await gameFrame.evaluate(() => (window as Window & { qaReceivedPort?: boolean }).qaReceivedPort), true);
    // A synthetic retired WindowProxy-source event models already-queued old
    // messages delivered after the successful replacement iframe has loaded.
    const fresh = await page.evaluate((ns) => {
      const source = (window as Window & { qaRetiredWindow?: Window | null }).qaRetiredWindow;
      const current = document.querySelector<HTMLIFrameElement>('[data-testid="game-iframe"]')?.contentWindow;
      if (!source || source === current) return false;
      for (const data of [
        { namespace: ns, type: "GAME_ERROR", payload: { message: "retired source" } },
        { namespace: ns, type: "GAME_STATUS", payload: { score: 1234 } }
      ]) window.dispatchEvent(new MessageEvent("message", { data, source, origin: "null" }));
      return true;
    }, namespace);
    assert.ok(fresh, "Retry must create a fresh WindowProxy");
    await gameFrame.evaluate(() => parent.postMessage({ namespace: "invalid", type: "GAME_ERROR" }, "*"));
    await page.waitForTimeout(100);
    assert.equal(await error.count(), 0);
    assert.match((await score.textContent()) || "", /7/);

    const injection = '<img src=x onerror=alert(1)>' + "QA text ".repeat(80);
    await gameFrame.evaluate(({ ns, value }) => parent.postMessage({ namespace: ns, type: "GAME_ERROR", payload: { message: value } }, "*"), { ns: namespace, value: injection });
    await error.waitFor({ state: "visible" });
    assert.equal(await error.getByRole("alert").locator("p").textContent(), injection.slice(0, 300));
    assert.equal(await error.locator("img").count(), 0);
    assert.equal(await frame.count(), 0);

    // Legacy games that do not implement any bridge must still become playable
    // on iframe document load, and toolbar restart must remount a clean game.
    legacy = true;
    entryRequests = 0;
    await openDetail();
    await start.waitFor({ state: "visible" });
    assert.equal(await frame.count(), 0);
    await start.click();
    await frame.waitFor({ state: "visible" });
    await page.waitForFunction(() => document.querySelector('[data-testid="game-iframe"]')?.getAttribute("aria-hidden") === "false");
    await loading.waitFor({ state: "detached" });
    assert.equal(await frame.getAttribute("tabindex"), "0");
    gameFrame = await child();
    assert.equal(await gameFrame.evaluate(() => (window as Window & { qaReceivedPort?: boolean }).qaReceivedPort), false);
    await gameFrame.locator("#action").click();
    assert.equal(await gameFrame.locator("#count").textContent(), "1");
    assert.equal(await error.count(), 0);
    const oldElement = await frame.elementHandle();
    await page.getByTestId("player-restart-button").click();
    await page.waitForFunction((old) => !!old && !old.isConnected, oldElement);
    await frame.waitFor({ state: "visible" });
    await page.waitForFunction(() => document.querySelector('[data-testid="game-iframe"]')?.getAttribute("aria-hidden") === "false");
    gameFrame = await child();
    assert.equal(await gameFrame.locator("#count").textContent(), "0");
    await gameFrame.locator("#action").click();
    assert.equal(await gameFrame.locator("#count").textContent(), "1");
    assert.equal(entryRequests, 2);
    assert.deepEqual(uncaught, [], "Shared Player fixture must not produce uncaught page errors");
    console.log("✔ Live player bridge: terminal teardown, keyboard retry, stale/wrong-source filtering, bounded escaped errors, and legacy restart");
  } finally {
    await page.unroute(entryUrl, fulfillFixture);
    page.off("pageerror", onPageError);
  }
}
