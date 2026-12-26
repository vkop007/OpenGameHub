import "./style.css";

const ICONS = {
  mountain: '<path d="m2 19 7-10 3 4 4-7 6 13H2Z"/><path d="m7 12 2 2 2-2m3-2 2 2 2-2"/>',
  snow: '<path d="M12 2v20M4.2 6.5l15.6 11M4.2 17.5l15.6-11M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M20 14l-4 1 1 4M7 19l1-4-4-1m13-9-1 4 4 1"/>',
  play: '<path fill="currentColor" stroke="none" d="M6 3.7a.8.8 0 0 1 1.2-.7l13 8.2a.9.9 0 0 1 0 1.6L7.2 21A.8.8 0 0 1 6 20.3Z"/>',
  pause: '<path d="M9 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h3V4Zm9 0h-3v16h3a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1Z"/>',
  quality: '<path d="M4 4h16v12H4zM8 20h8M12 16v4M7 11l2-2 2 2 3-4 3 4"/>',
  camera: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="m7 6 2-3h6l2 3"/><circle cx="12" cy="13" r="4"/>',
  sound: '<path d="M3 9v6h4l5 4V5L7 9H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9v6h4l5 4V5L7 9H3Zm13 0 5 6m0-6-5 6"/>',
  recover: '<path d="M4 11a8 8 0 1 1 1.7 6M4 4v7h7m-2 2 3 3 4-5"/>',
  arrow: '<path d="m12 2 7 18-7-4-7 4 7-18Z" fill="currentColor" stroke="rgba(255,255,255,.65)" stroke-width=".8"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
  alert: '<path d="M12 3 2 21h20L12 3Zm0 6v5m0 3v.3"/>',
  check: '<path d="m5 12 4 4 10-11"/>',
  fail: '<path d="M12 5v9m0 4v.3"/><circle cx="12" cy="12" r="10"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  up: '<path d="m5 15 7-7 7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  brake: '<circle cx="12" cy="12" r="7"/><path d="M12 8v5m0 3v.1M3 5a12 12 0 0 0 0 14M21 5a12 12 0 0 1 0 14"/>'
};
const svg = (name, extra = "") => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICONS[name]}</svg>`;
const qualityOptions = () => '<option value="auto">Auto</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>';
const qualityControl = (id) => `<label class="fr-quality-label" for="${id}">${svg("quality")} Graphics quality</label><select class="fr-select" id="${id}" data-quality>${qualityOptions()}</select>`;
const hint = (key, label) => `<span class="fr-keyhint"><kbd class="fr-key">${key}</kbd><span>${label}</span></span>`;
const action = (id, title, icon, key = "") => `<button type="button" class="fr-icon-btn" data-action="${id}" aria-label="${title}" title="${title}${key ? ` (${key})` : ""}">${svg(icon)}</button>`;
const touch = (name, label, icon) => `<button type="button" class="fr-touch-btn" data-control="${name}" aria-label="${label}" aria-pressed="false">${svg(icon)}<span>${label}</span></button>`;

const finite = (number, fallback = 0) => Number.isFinite(number) ? number : fallback;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const text = (el, value) => { const next = String(value); if (el.textContent !== next) el.textContent = next; };
const clock = (seconds, round = Math.floor) => {
  const total = Math.max(0, round(finite(seconds)));
  return `${Math.floor(total / 60).toString().padStart(2, "0")}:${(total % 60).toString().padStart(2, "0")}`;
};
const distanceLabel = (distance) => !Number.isFinite(distance) ? "—" : distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.max(0, Math.round(distance))} m`;

export function createUI({
  onStart, onRestart, onPause, onResume, onQuality, onInput, onRecover, onCamera, onSound, onMenu
} = {}) {
  const root = document.getElementById("ui");
  if (!root) throw new Error("Frostline UI host #ui is missing");
  root.innerHTML = `
    <section class="fr-menu fr-screen" aria-label="Frostline title screen" data-screen="menu">
      <div class="fr-menu-inner">
        <div class="fr-mission-mark">
          <div class="fr-logo">${svg("mountain")}</div>
          <div><div class="fr-kicker">Alpine operations</div><span class="fr-menu-meta">Emergency supply run · Mission 01</span></div>
        </div>
        <h1 class="fr-menu-title">FROSTLINE<span>ALPINE RESCUE</span></h1>
        <p class="fr-lead">Take the wheel of a rescue rover. Drive the mountain pass, reach each rally beacon and deliver supplies before the storm closes in.</p>
        <div class="fr-brief">
          <div class="fr-brief-top"><span class="fr-kicker">Mission briefing</span><span class="fr-condition">${svg("snow")} Winter conditions</span></div>
          <p>Follow the marked route and clear all checkpoints within <strong>3:30</strong>. Keep your speed under control on the snow and use recovery if you leave the course.</p>
        </div>
        <div class="fr-actions">
          <button class="fr-btn fr-btn-primary" type="button" data-action="start">${svg("play", 'class="fr-launch"')} Deploy rescue rover</button>
          <div class="fr-select-row">${qualityControl("fr-menu-quality")}</div>
        </div>
        <div class="fr-controls-summary" aria-label="Keyboard controls">
          ${hint("WASD", "Drive")}
          ${hint("SPACE", "Brake")}
          ${hint("R", "Recover")}
          ${hint("C", "Camera")}
          ${hint("ESC", "Pause")}
          ${hint("M", "Sound")}
        </div>
        <p class="fr-touch-hint">Use the on-screen steering and pedal controls to drive.</p>
      </div>
      <div class="fr-menu-footer" aria-hidden="true">OpenGameHub Originals<strong>Mountain rescue</strong></div>
    </section>
    <section class="fr-hud fr-screen" data-screen="playing" aria-label="Driving heads-up display" hidden>
      <div class="fr-mission fr-hud-panel">
        <div class="fr-hud-label">Emergency supply run</div>
        <strong class="fr-objective" data-objective>Reach next beacon</strong>
        <div class="fr-objective-data"><span>Checkpoints <b data-checkpoints>0 / 6</b></span><strong data-distance>—</strong></div>
        <div class="fr-progress" data-progress aria-hidden="true"></div>
      </div>
      <div class="fr-timer fr-hud-panel" data-timer><span class="fr-hud-label">Time remaining</span><span class="fr-clock" data-time>03:30</span></div>
      <div class="fr-hud-actions" aria-label="Driving options">
        ${action("recover", "Recover to route", "recover", "R")}
        ${action("camera", "Change camera", "camera", "C")}
        ${action("sound", "Toggle sound", "sound", "M")}
        ${action("pause", "Pause mission", "pause", "Esc")}
      </div>
      <div class="fr-hud-notice" data-notice role="status" aria-live="polite" hidden>${svg("alert")} <span></span></div>
      <div class="fr-nav" data-navigation aria-label="Next checkpoint direction" hidden>
        ${svg("arrow", 'class="fr-nav-icon"')}<span class="fr-nav-text">Next beacon</span>
      </div>
      <div class="fr-map fr-hud-panel">
        <div class="fr-map-title"><span class="fr-hud-label">Route map</span>${svg("map")}</div>
        <canvas data-map width="200" height="168" aria-label="Route and your vehicle position"></canvas>
        <div class="fr-map-footer">Your vehicle</div>
      </div>
      <div class="fr-dash fr-hud-panel">
        <div class="fr-dash-heading"><span class="fr-hud-label">Rover</span><span class="fr-status-led" data-surface>On route</span></div>
        <div class="fr-speed-area">
          <svg viewBox="0 0 160 100" class="fr-speed-gauge" aria-hidden="true">
            <path class="fr-gauge-track" d="M20 81a61 61 0 1 1 120 0" pathLength="100"/>
            <path class="fr-gauge-progress" d="M20 81a61 61 0 1 1 120 0" pathLength="100" data-gauge/>
            <path d="M20 83h9m10-43 7 5M80 11v9m41 20-7 5m26 38h-9" fill="none" stroke="rgba(197,223,239,.34)" stroke-width="1.3"/>
          </svg>
          <div class="fr-speed-center"><span class="fr-speed" data-speed>0</span><span class="fr-speed-unit">KM/H</span></div>
        </div>
        <div class="fr-dash-footer"><span data-gear>FWD</span><span data-camera>CHASE</span></div>
      </div>
      <div class="fr-touch" data-touch aria-label="Touch driving controls">
        <div class="fr-touch-group steer">${touch("left","Left","left")}${touch("right","Right","right")}</div>
        <div class="fr-touch-group pedals">${touch("reverse","Reverse","down")}${touch("forward","Drive","up")}${touch("brake","Brake","brake")}</div>
      </div>
    </section>
    <section class="fr-dialog fr-screen" data-screen="paused" role="dialog" aria-modal="true" aria-labelledby="fr-pause-title" hidden>
      <div class="fr-dialog-box">
        <div class="fr-kicker">Alpine operations</div>
        <h2 id="fr-pause-title">Mission paused</h2>
        <p>The rescue mission is on hold. Resume when you're ready to drive.</p>
        <div class="fr-dialog-actions">
          <button class="fr-btn fr-btn-primary" type="button" data-action="resume">${svg("play")} Resume mission</button>
          <button class="fr-btn" type="button" data-action="restart">${svg("recover")} Restart mission</button>
          <button class="fr-btn" type="button" data-action="menu">Return to title</button>
        </div>
        <div class="fr-dialog-settings">${qualityControl("fr-pause-quality")}</div>
      </div>
    </section>
    <section class="fr-dialog fr-screen" data-screen="result" role="dialog" aria-modal="true" aria-labelledby="fr-result-title" hidden>
      <div class="fr-dialog-box">
        <div class="fr-result-mark" data-result-mark>${svg("check")}</div>
        <div class="fr-kicker" data-result-kicker>Mission report</div>
        <h2 id="fr-result-title" data-result-title>Supplies delivered</h2>
        <p data-result-reason>Your rescue run is complete.</p>
        <dl class="fr-results" data-result-stats><div><dt>Elapsed time</dt><dd data-result-time>—</dd></div><div><dt>Checkpoints</dt><dd data-result-checkpoints>—</dd></div><div data-result-score-panel hidden><dt>Score</dt><dd data-result-score>—</dd></div></dl>
        <p class="fr-result-best" data-result-best hidden></p>
        <div class="fr-dialog-actions">
          <button class="fr-btn fr-btn-primary" type="button" data-action="restart">${svg("recover")} Drive again</button>
          <button class="fr-btn" type="button" data-action="menu">Return to title</button>
        </div>
      </div>
    </section>
  `;

  const el = (name) => root.querySelector(`[data-${name}]`);
  const modalScreens = Object.fromEntries([...root.querySelectorAll("[data-screen]")].map(node => [node.dataset.screen,node]));
  const selects = [...root.querySelectorAll("[data-quality]")];
  const map = el("map");
  const mapCtx = map.getContext("2d");
  const gauge = el("gauge");
  const notice = el("notice");
  const noticeText = notice.querySelector("span");
  const nav = el("navigation");
  const routeArrow = nav.querySelector("svg");
  const actionSound = root.querySelector('[data-action="sound"]');
  const actionCamera = root.querySelector('[data-action="camera"]');
  const progress = el("progress");
  let activeScreen = "menu";
  let lastTotal = -1;
  let lastCheckpoint = -1;
  let lastMapDraw = 0;
  let routeRef = null;
  let routeBounds = null;
  let quality = "auto";
  let lastSound = null;
  let lastCamera = "";
  let lastState = {};
  const cleanup = [];
  let destroyed = false;

  const input = {forward:false,reverse:false,left:false,right:false,brake:false};
  const pointers = new Map();
  const buttons = [...root.querySelectorAll("[data-control]")];
  const touchContainer = el("touch");
  const coarse = typeof matchMedia === "function" && matchMedia("(any-pointer: coarse)").matches;
  const touchEnabled = typeof onInput === "function" && (coarse || navigator.maxTouchPoints > 0);
  if (touchEnabled) touchContainer.classList.add("has-input");
  else touchContainer.hidden = true;

  function listen(node, event, callback, options) {
    node.addEventListener(event, callback, options);
    cleanup.push(() => node.removeEventListener(event, callback, options));
  }
  function emitInput() {
    for (const key of Object.keys(input)) input[key] = [...pointers.values()].some(value => value === key);
    for (const button of buttons) {
      const held = input[button.dataset.control];
      button.classList.toggle("is-held", held);
      button.setAttribute("aria-pressed", String(held));
    }
    onInput?.({...input});
  }
  function clearInput() {
    if (pointers.size || Object.values(input).some(Boolean)) {
      pointers.clear();
      emitInput();
    }
  }
  if (touchEnabled) {
    buttons.forEach(button => {
      listen(button,"pointerdown",event => {
        if (activeScreen !== "playing") return;
        event.preventDefault();
        button.setPointerCapture?.(event.pointerId);
        pointers.set(event.pointerId,button.dataset.control);
        emitInput();
      });
      const release = event => {
        if (pointers.delete(event.pointerId)) emitInput();
      };
      listen(button,"pointerup",release);
      listen(button,"pointercancel",release);
      listen(button,"lostpointercapture",release);
      listen(button,"contextmenu",event => event.preventDefault());
    });
    listen(window,"blur",clearInput);
    listen(document,"visibilitychange",() => { if (document.hidden) clearInput(); });
  }

  function setQuality(next) {
    if (!["auto","high","medium","low"].includes(next)) return;
    quality = next;
    for (const select of selects) if (select.value !== quality) select.value = quality;
  }
  for (const select of selects) listen(select,"change",() => {
    setQuality(select.value);
    onQuality?.(quality);
  });

  function show(screen) {
    if (destroyed) return;
    activeScreen = screen;
    if (screen !== "playing") clearInput();
    Object.entries(modalScreens).forEach(([name,node]) => { node.hidden = name !== screen; });
    if (screen === "playing") {
      // Game keyboard input belongs to the canvas, not to the start/resume button.
      document.getElementById("game-canvas")?.focus({preventScroll:true});
      lastMapDraw = 0;
    } else {
      const first = modalScreens[screen].querySelector(".fr-btn-primary");
      // Avoid leaving focus inside a now-hidden screen, while preserving initial page scroll position.
      first?.focus({preventScroll:true});
    }
  }
  function showMenu() { show("menu"); }
  function showPlaying() { show("playing"); }
  function showPaused() { show("paused"); }
  function showResult(result = {}) {
    const complete = !!(result.success ?? result.completed);
    const total = Math.max(0, finite(result.checkpointCount, finite(lastState.checkpointCount, 6)));
    const reached = clamp(finite(result.checkpoint, finite(lastState.checkpoint)),0,total);
    const elapsed = result.elapsed ?? lastState.elapsed;
    const best = result.bestTime ?? lastState.bestTime;
    const mark = el("result-mark");
    mark.classList.toggle("is-fail", !complete);
    mark.innerHTML = svg(complete ? "check" : "fail");
    text(el("result-kicker"), complete ? "Mission complete" : "Mission report");
    text(el("result-title"), complete ? "Supplies delivered" : "Mission incomplete");
    text(el("result-reason"), result.reason || (complete
      ? "You reached the rescue point with the supplies intact."
      : "The rescue run was not completed. Try the route again."));
    text(el("result-time"),Number.isFinite(elapsed) ? clock(elapsed) : "—");
    text(el("result-checkpoints"),`${reached} / ${total}`);
    const score = result.score ?? lastState.score;
    const scorePanel = el("result-score-panel");
    const hasScore = Number.isFinite(score);
    scorePanel.hidden = !hasScore;
    el("result-stats").classList.toggle("has-score", hasScore);
    if (hasScore) text(el("result-score"),Math.round(score).toLocaleString("en-US"));
    const bestEl = el("result-best");
    bestEl.hidden = !Number.isFinite(best);
    const newBest = complete && result.isNewBest === true;
    bestEl.classList.toggle("is-new-best",newBest);
    if (!bestEl.hidden) text(bestEl,`${newBest ? "New personal best" : "Best run"} · ${clock(best)}`);
    show("result");
  }

  const actionHandlers = {
    start: () => onStart?.(),
    restart: () => onRestart?.(),
    pause: () => onPause?.(),
    resume: () => onResume?.(),
    recover: () => onRecover?.(),
    camera: () => onCamera?.(),
    sound: () => onSound?.(),
    menu: () => {
      // Ask the engine to pause rather than silently running behind the title screen.
      if (activeScreen === "playing") onPause?.();
      onMenu?.();
      showMenu();
    }
  };
  for (const button of root.querySelectorAll("[data-action]")) {
    const handler = actionHandlers[button.dataset.action];
    listen(button,"click",() => {
      if (typeof handler !== "function") return;
      handler();
      if (activeScreen === "playing" && ["recover","camera","sound"].includes(button.dataset.action))
        document.getElementById("game-canvas")?.focus({preventScroll:true});
    });
  }
  if (typeof onRecover !== "function") root.querySelector('[data-action="recover"]').hidden = true;
  if (typeof onCamera !== "function") actionCamera.hidden = true;
  if (typeof onSound !== "function") actionSound.hidden = true;
  // Focus trap on modal pause/result screens; browser keyboard navigation remains native on the game HUD.
  listen(root,"keydown",event => {
    if (event.key !== "Tab" || (activeScreen !== "paused" && activeScreen !== "result")) return;
    const items = [...modalScreens[activeScreen].querySelectorAll("button:not([disabled]), select")];
    if (!items.length) return;
    const first = items[0], last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  function buildBounds(route) {
    const clean = route.filter(point => Number.isFinite(point?.x) && Number.isFinite(point?.z));
    if (!clean.length) return null;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const point of clean) {
      minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x);
      minZ = Math.min(minZ, point.z); maxZ = Math.max(maxZ, point.z);
    }
    return {minX,minZ,maxX,maxZ,route:clean};
  }
  function drawMap(state) {
    if (!mapCtx || !Array.isArray(state.route) || !state.route.length) return;
    if (routeRef !== state.route || !routeBounds) {
      routeRef = state.route;
      routeBounds = buildBounds(state.route);
    }
    const bounds = routeBounds;
    if (!bounds) return;
    const {minX,minZ,maxX,maxZ} = bounds;
    const dpr = clamp(window.devicePixelRatio || 1,1,2);
    const rect = map.getBoundingClientRect();
    const width = Math.max(100,Math.round(rect.width * dpr));
    const height = Math.max(85,Math.round(rect.height * dpr));
    if (map.width !== width || map.height !== height) { map.width=width; map.height=height; }
    const ctx = mapCtx;
    ctx.clearRect(0,0,width,height);
    const pad = Math.max(9,8*dpr);
    const scale = Math.min((width-pad*2)/Math.max(maxX-minX,1), (height-pad*2)/Math.max(maxZ-minZ,1));
    const centerX = (minX+maxX)/2;
    const centerZ = (minZ+maxZ)/2;
    const point = p => [width/2-(p.x-centerX)*scale,height/2-(p.z-centerZ)*scale];
    ctx.strokeStyle = "rgba(145,185,210,.085)";
    ctx.lineWidth = .8*dpr;
    for (let x = width/8; x < width; x += width/8) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,height); ctx.stroke(); }
    for (let y = height/8; y < height; y += height/8) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(width,y); ctx.stroke(); }
    const route = bounds.route;
    ctx.beginPath();
    route.forEach((p,index) => { const [x,y] = point(p); if(index===0)ctx.moveTo(x,y); else ctx.lineTo(x,y); });
    ctx.strokeStyle = "rgba(125,174,201,.18)"; ctx.lineWidth = 6*dpr; ctx.lineJoin="round"; ctx.lineCap="round"; ctx.stroke();
    ctx.strokeStyle = "#9fc3d6"; ctx.lineWidth = 1.8*dpr; ctx.stroke();
    const end = point(route.at(-1));
    ctx.fillStyle = "#addef4";
    ctx.fillRect(end[0]-2*dpr,end[1]-2*dpr,4*dpr,4*dpr);
    // Only draw known checkpoint coordinates, never invent approximate waypoint markers.
    if (Array.isArray(state.checkpoints)) {
      state.checkpoints.forEach((checkpoint,i) => {
        if (!Number.isFinite(checkpoint?.x) || !Number.isFinite(checkpoint?.z)) return;
        const [x,y]=point(checkpoint);
        ctx.beginPath(); ctx.arc(x,y,2.5*dpr,0,Math.PI*2);
        ctx.fillStyle = i < finite(state.checkpoint) ? "#ffad57" : "#b1e2fa"; ctx.fill();
      });
    }
    if (Number.isFinite(state.position?.x) && Number.isFinite(state.position?.z)) {
      const [rawX,rawY]=point(state.position);
      const x=clamp(rawX,pad,width-pad), y=clamp(rawY,pad,height-pad);
      ctx.save(); ctx.translate(x,y); ctx.rotate(-finite(state.heading));
      ctx.beginPath(); ctx.moveTo(0,-5*dpr); ctx.lineTo(3.8*dpr,4*dpr); ctx.lineTo(0,2*dpr); ctx.lineTo(-3.8*dpr,4*dpr); ctx.closePath();
      ctx.fillStyle = "#ffad57"; ctx.strokeStyle = "#f7dfc6"; ctx.lineWidth = dpr; ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }

  function update(state = {}) {
    if (destroyed) return;
    lastState = {...lastState,...state};
    state = lastState;
    const count = clamp(Math.floor(finite(state.checkpointCount,6)),0,50);
    const completed = clamp(Math.floor(finite(state.checkpoint)),0,count);
    text(el("checkpoints"),`${completed} / ${count}`);
    text(el("objective"), completed >= count && count > 0 ? "Route cleared" : "Reach next beacon");
    text(el("distance"), distanceLabel(state.distance));
    if (lastTotal !== count) {
      progress.replaceChildren(...Array.from({length:count},() => document.createElement("span")));
      lastTotal = count; lastCheckpoint = -1;
    }
    if (lastCheckpoint !== completed) {
      [...progress.children].forEach((segment,i) => {
        segment.className = i < completed ? "is-done" : i === completed ? "is-current" : "";
      });
      lastCheckpoint = completed;
    }
    const remain = finite(state.remaining,210);
    text(el("time"),clock(remain,Math.ceil));
    el("timer").classList.toggle("is-urgent",remain <= 30);
    const kmh = finite(state.speed);
    text(el("speed"),Math.round(Math.abs(kmh)));
    gauge.style.strokeDasharray = `${(100 * clamp(Math.abs(kmh)/120,0,1)).toFixed(1)} 100`;
    text(el("gear"),kmh < -.5 ? "REV" : "FWD");
    const surf = el("surface");
    text(surf,state.offRoad ? "Off route" : "On route");
    surf.classList.toggle("is-offroad",!!state.offRoad);
    const camera = String(state.camera || "CHASE").toUpperCase();
    if (lastCamera !== camera) {
      text(el("camera"),camera);
      actionCamera.title = `Change camera (C) · ${camera}`;
      lastCamera = camera;
    }
    if (typeof state.sound === "boolean" && lastSound !== state.sound) {
      lastSound = state.sound;
      actionSound.innerHTML = svg(state.sound ? "sound" : "mute");
      actionSound.setAttribute("aria-pressed",String(!state.sound));
      actionSound.setAttribute("aria-label", state.sound ? "Mute sound" : "Unmute sound");
      actionSound.title = state.sound ? "Mute sound (M)" : "Unmute sound (M)";
    }
    if (state.quality !== undefined) setQuality(state.quality);
    const message = state.message || (state.offRoad ? "Off route · surface grip reduced" : "");
    notice.hidden = !message;
    if (message) text(noticeText,message);
    const direction = state.direction;
    nav.hidden = !Number.isFinite(direction) || completed >= count;
    if (!nav.hidden) routeArrow.style.transform = `rotate(${direction}rad)`;
    if (activeScreen === "playing") {
      const now = performance.now();
      if (now - lastMapDraw >= 64 || lastMapDraw === 0) {
        drawMap(state);
        lastMapDraw = now;
      }
    }
  }
  function destroy() {
    clearInput();
    destroyed = true;
    cleanup.splice(0).forEach(fn=>fn());
    root.replaceChildren();
  }
  update({remaining:210,checkpoint:0,checkpointCount:6,speed:0});
  return {showMenu,showPlaying,showPaused,showResult,update,destroy};
}
