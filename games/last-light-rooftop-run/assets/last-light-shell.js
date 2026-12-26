/*
 * LAST LIGHT 1.1.0 — browser/player shell extension.
 * Owns only DOM accessibility, local loading feedback and the optional
 * OpenGameHub bridge and one terminal graphics-failure latch shared by the
 * native engine guards. Healthy controls are unchanged; recovery is manual.
 */
const NS = 'opengamehub:bridge:v1';
const $ = id => document.getElementById(id);
const canvas = $('game-canvas');
const loading = $('loading-screen');
const progressBar = $('loading-bar-fill');
const help = $('runtime-help');
const settings = $('settings-menu');
const resumeHint = $('hud-click-resume');
const overlays = [help, settings, $('pause-menu'), $('finish-screen'), $('main-menu')];
const courses = [1, 2, 3].map(level => $('btn-level-' + level));
let port = null;
let previousOverlay = null;
let errorText = '';
let lastProgress = -1;
let readySent = false;
let lastStatus = '';
let lastLoadChange = performance.now();
let lastLoadLabel = '';
let stopped = false;
let hadPointerLock = false;

function shown(element) {
  return !!element && !element.classList.contains('hidden');
}

function activeOverlay() {
  return overlays.find(shown) ?? null;
}

function mayFocus() {
  // Opaque iframes prohibit focus-without-user-activation. Before a real
  // action, normal Tab/click navigation is available without stealing focus.
  return navigator.userActivation ? navigator.userActivation.hasBeenActive : document.hasFocus();
}

function focusElement(element) {
  if (!mayFocus() || !element || element.classList.contains('hidden') || element.disabled) return;
  try { element.focus(); } catch { /* older browser fallback */ }
}

function synchronizeCourseSelection() {
  for (const button of courses) {
    button?.setAttribute('aria-pressed', String(button.classList.contains('active')));
  }
}

function synchronizeFocus() {
  if (shown(loading) && !shown(help)) return;
  const current = activeOverlay();
  if (current === previousOverlay) return;
  const from = previousOverlay;
  previousOverlay = current;
  if (!current) {
    // No menu/modal is now visible. Let keyboard actions go to the game view.
    if (mayFocus() && window.__READY && ['ready', 'running'].includes(gameState())) {
      try { canvas.focus({ preventScroll: true }); } catch { canvas.focus(); }
    }
    return;
  }
  switch (current.id) {
    case 'settings-menu': focusElement($('set-sensitivity')); break;
    case 'pause-menu': focusElement($(from?.id === 'settings-menu' ? 'btn-settings-pause' : 'btn-resume')); break;
    case 'finish-screen': focusElement(shown($('btn-next-level')) ? $('btn-next-level') : $('btn-play-again')); break;
    case 'runtime-help': focusElement(current.querySelector('[data-reload-game]')); break;
    case 'main-menu':
      // Keep keyboard users at the control that opened settings on return.
      focusElement($(from?.id === 'settings-menu' ? 'btn-open-settings' : 'btn-start-run'));
      break;
  }
}

function trapDialogTab(event) {
  if (event.key !== 'Tab') return;
  const dialog = activeOverlay();
  if (!dialog || !['dialog', 'alertdialog'].includes(dialog.getAttribute('role'))) return;
  const fields = Array.from(dialog.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex="0"]'
  )).filter(element => element.getClientRects().length > 0 && !element.classList.contains('hidden'));
  if (!fields.length) return;
  const first = fields[0], last = fields[fields.length - 1], active = document.activeElement;
  if (event.shiftKey && (active === first || !dialog.contains(active))) {
    event.preventDefault(); focusElement(last);
  } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
    event.preventDefault(); focusElement(first);
  }
}

function send(type, payload) {
  const data = { namespace: NS, type, payload };
  try {
    if (port) port.postMessage(data);
    else if (window.parent !== window) window.parent.postMessage(data, '*');
  } catch {
    // The parent can replace/reload its iframe during a run.
  }
}

function gameState() {
  try { return window.__GAME?.getState?.() ?? 'loading'; }
  catch { return 'loading'; }
}

function report(force = false) {
  if (errorText) {
    if (force) send('GAME_ERROR', { message: errorText });
    return;
  }

  if (window.__READY !== true) {
    const progress = Number.parseFloat(progressBar?.style.width || '0');
    if (Number.isFinite(progress) && (force || progress !== lastProgress)) {
      lastProgress = progress;
      send('LOADING_PROGRESS', { progress: Math.min(99, Math.max(0, progress)) });
    }
    return;
  }

  if (!readySent || force) {
    readySent = true;
    send('GAME_READY');
  }

  const raw = gameState();
  const states = { menu: 'menu', ready: 'playing', running: 'playing', paused: 'paused', finished: 'gameover' };
  const state = states[raw];
  if (!state) return;
  const level = courses.find(button => button?.classList.contains('active'))?.querySelector('.level-name')?.textContent?.trim();
  const checkpoint = $('hud-checkpoint-indicator')?.textContent?.trim();
  const status = {
    state,
    // A time trial has no invented high-score metric. Report course/checkpoint
    // metadata without converting elapsed milliseconds to a misleading score.
    level: level ? (state === 'playing' && checkpoint ? level + ' · ' + checkpoint : level) : undefined
  };
  const key = JSON.stringify(status);
  if (force || key !== lastStatus) {
    lastStatus = key;
    send('GAME_STATUS', status);
  }
}

function requestPause() {
  if (errorText) return;
  const state = gameState();
  if (state !== 'running' && state !== 'ready') return;
  // Exercise the original game's Escape control, never alter physics/state
  // internals directly. Visibility/background pauses avoid surprise run time.
  if (!shown(settings)) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', bubbles: true }));
  }
}

function receivePlatform(data) {
  if (errorText || !data || data.namespace !== NS) return;
  if (data.type === 'PAUSE_REQUEST') requestPause();
  else if (data.type === 'RESUME_REQUEST' && gameState() === 'paused') {
    // Pointer lock requires a user-initiated click. Do not fake a successful
    // resume or repeatedly request the lock from an untrusted message.
    focusElement($('btn-resume'));
  }
}

window.addEventListener('message', event => {
  if (event.source !== window.parent || event.data?.namespace !== NS) return;
  if (event.data.type === 'BRIDGE_INIT' && event.ports?.[0]) {
    try {
      port?.close();
      port = event.ports[0];
      port.onmessage = message => receivePlatform(message.data);
      port.start();
      report(true);
    } catch { /* direct parent messaging remains available */ }
  } else {
    receivePlatform(event.data);
  }
});

document.addEventListener('keydown', trapDialogTab, true);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) requestPause();
});

document.addEventListener('pointerlockerror', () => {
  if (errorText) return;
  if (resumeHint) resumeHint.textContent = 'Mouse capture was unavailable. Click the game view to retry, or use a compatible controller.';
});
document.addEventListener('pointerlockchange', () => {
  if (errorText) return;
  const locked = document.pointerLockElement === canvas;
  if (locked && resumeHint) {
    resumeHint.textContent = 'Click the game view to capture mouse · Esc to pause';
  } else if (hadPointerLock && !locked) {
    // Browser Escape may release pointer lock without delivering a keydown
    // to the game. Pause via its existing control if a run is still active,
    // but don't interfere with normal pause/finish/menu transitions.
    setTimeout(requestPause, 0);
  }
  hadPointerLock = locked;
});

// The existing shell owns one terminal latch until an explicit manual Retry.
// Native engine checks use this same ESM instance. No automatic restoration.
export function isTerminalGraphicsFailure() { return !!errorText; }
export function checkGraphicsTerminal(renderer) {
  if (errorText) return true;
  let lost = false;
  try { lost = renderer?.getContext?.()?.isContextLost?.() === true; }
  catch { /* no confirmed graphics loss; retain the existing error path */ }
  if (lost) {
    requestPause();
    showRuntimeHelp('GRAPHICS INTERRUPTED',
      'The browser graphics context was interrupted. Retry the game to restore your view.');
  }
  return !!errorText;
}

export function showRuntimeHelp(title, message) {
  if (errorText) return;
  errorText = message;
  $('runtime-help-title').textContent = title;
  $('runtime-help-message').textContent = message;
  window.__READY = false;
  loading.classList.add('hidden');
  help.classList.remove('hidden');
  for (const id of ['game-canvas','file-protocol-guard','loading-screen','main-menu','hud','pause-menu','settings-menu','finish-screen','scenic-gallery']) {
    const element = $(id);
    if (element) element.inert = true;
  }
  // The original native debug panel is appended separately to the body.
  for (const panel of document.querySelectorAll('.lil-gui.root')) { panel.inert = true; panel.style.display = 'none'; }
  synchronizeFocus();
  send('GAME_ERROR', { message });
}

canvas?.addEventListener('webglcontextcreationerror', () => {
  showRuntimeHelp('GRAPHICS UNAVAILABLE',
    'LAST LIGHT requires WebGL 2. Enable hardware acceleration or try a compatible browser, then retry the game.');
});
canvas?.addEventListener('webglcontextlost', () => {
  // The existing Three.js renderer owns its context restoration handler.
  // Give players an explicit recovery action rather than a frozen canvas.
  requestPause();
  showRuntimeHelp('GRAPHICS INTERRUPTED',
    'The browser graphics context was interrupted. Retry the game to restore your view.');
});
window.addEventListener('error', event => {
  if (event.target === $('last-light-engine')) {
    showRuntimeHelp('GAME COULD NOT LOAD', 'The local game files could not load. Retry the game.');
  }
}, true);

for (const button of document.querySelectorAll('[data-reload-game]')) {
  button.addEventListener('click', () => window.location.reload());
}
// The strict opaque-origin iframe deliberately excludes storage permission.
try { void window.localStorage; }
catch { $('session-note')?.classList.remove('hidden'); }

function updateLoadingWatchdog() {
  if (!shown(loading) || window.__READY === true || errorText) return;
  const label = String(progressBar?.style.width ?? '') + ':' + String($('loading-status')?.textContent ?? '');
  if (label !== lastLoadLabel) {
    lastLoadLabel = label;
    lastLoadChange = performance.now();
    $('loading-retry')?.classList.add('hidden');
  } else if (performance.now() - lastLoadChange > 60_000) {
    // Slow shader compilation on software GPUs is legitimate. This is
    // intentionally only a non-destructive retry option, not a forced error.
    $('loading-retry')?.classList.remove('hidden');
  }
}

const observer = new MutationObserver(() => {
  synchronizeCourseSelection();
  synchronizeFocus();
});
for (const element of [...overlays, ...courses, loading]) {
  if (element) observer.observe(element, { attributes: true, attributeFilter: ['class'] });
}
synchronizeCourseSelection();

// Observe the explicit state/readiness API at a low cadence instead of
// listening to the frame-rate HUD mutations (timer text changes every frame).
const heartbeat = window.setInterval(() => {
  if (stopped) return;
  updateLoadingWatchdog();
  report();
  synchronizeFocus();
}, 500);
report(true);
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  stopped = true;
  window.clearInterval(heartbeat);
  observer.disconnect();
  port?.close();
});
