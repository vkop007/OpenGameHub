import {
  COURSES, courseId, createRunJournal, parseCheckpoint, formatTime, formatDelta
} from './run-insights.mjs';
import { makeResolutionGovernor } from './adaptive-resolution.mjs';
import { openScenicGallery, initializeScenicGallery } from './scenic-gallery.mjs';
import { createAtlasPresenter } from './course-atlas.mjs';
import { createMissionLighting } from './mission-lighting.mjs';
import { createChallengePresenter } from './run-challenge.mjs';
import { createSkylineMenu, requestedSkyline } from './scene-profile.mjs';
import { createRecoveryController, createRecoveryPresenter } from './recovery-feedback.mjs';

/*
 * LAST LIGHT 1.2.0 session tools. Reads public engine state and existing HUD
 * text; acts only through the original post-effects settings checkbox.
 * No renderer, Rapier, camera, timer or minified engine changes.
 */
const query = new URLSearchParams(location.search);
const debugView = query.get('clean') === '1' || query.has('view') || query.has('inspect') || query.get('bench') === '1';

if (query.get('scenic') === '1' && query.has('view') && !query.has('inspect') && query.get('bench') !== '1') {
  initializeScenicGallery(query);
} else if (!debugView) initializeSession();

function initializeSession() {
  const $ = id => document.getElementById(id);
  const journal = createRunJournal();
  const recoveryController = createRecoveryController(window);
  recoveryController.install();
  const recoveryPresenter = createRecoveryPresenter({tracker: recoveryController.tracker,
    card: $('recovery-cue'), title: $('recovery-cue-title'), detail: $('recovery-cue-detail'), debrief: $('recovery-finish')});
  const fx = $('set-postfx'), autoBox = $('auto-postfx'), fxStatus = $('auto-fx-status');
  const guidance = $('show-route-guide'), routeGuide = $('route-guide');
  const atlasToggle = $('show-live-atlas');
  const atlas = createAtlasPresenter({briefSvg:$('course-atlas-svg'),briefMeta:$('course-atlas-meta'),
    liveSvg:$('live-atlas-svg'),liveCard:$('live-atlas'),liveReadout:$('live-atlas-readout'),
    checkbox:atlasToggle,hud:$('hud'),stats:$('hud-stats')});
  const segmentList = $('route-segments'), nextGate = $('route-next-name'), deltaLabel = $('route-delta');
  const gateList = $('course-gates');
  let renderedCourse = null, previousHudKey = '', previousStatsKey = '', previousDebriefKey = '';
  let auto = false, expectedFx = fx.checked, manualBeforeAuto = fx.checked, applying = false;
  let governor = null, raf = 0, lastFrame = null, lastReason = '';
  let highDpi = false;
  let disposed = false;
  const inputCodes = new Set(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','KeyC','KeyQ']);

  function setText(el, value) { if (el.textContent !== value) el.textContent = value; }
  function engineState() {
    try { return window.__GAME?.getState?.() ?? 'loading'; }
    catch { return 'loading'; }
  }
  function activeCourse() {
    const button = document.querySelector('.level-tab.active');
    return courseId(button?.dataset.level);
  }
  function actualTimer() {
    try {
      const ms = window.__GAME?.getTimerMs?.();
      return Number.isFinite(ms) ? ms : null;
    } catch { return null; }
  }
  const missionLighting=createMissionLighting({
    buttons:Array.from(document.querySelectorAll('[data-mission-look]')),status:$('mission-look-status'),
    getState:engineState,getCourse:activeCourse,getReady:()=>window.__READY===true,
    getGui:()=>document.querySelector('.lil-gui.root')
  });
  const skylineMenu=createSkylineMenu({root:$('skyline-options'),buttons:Array.from(document.querySelectorAll('[data-skyline]')),status:$('skyline-status'),getReady:()=>window.__READY===true,getCourse:activeCourse,getGameState:engineState});
  if(requestedSkyline(query)==='night')document.addEventListener('click',skylineMenu.interceptCourse,true);
  const challenge=createChallengePresenter({mode:$('challenge-mode'),seconds:$('challenge-seconds'),secondsRow:$('challenge-seconds-row'),
    hint:$('challenge-hint'),summary:$('challenge-summary'),hud:$('challenge-hud'),heading:$('challenge-heading'),
    readout:$('challenge-readout'),finish:$('challenge-finish'),gameHud:$('hud'),getState:engineState,getCourse:activeCourse});
  // Existing course buttons synchronously rebuild native lighting. Run the
  // look adapter only after the original event handlers finish.
  for(const button of document.querySelectorAll('.level-tab, #btn-next-level'))button.addEventListener('click',()=>queueMicrotask(()=>{missionLighting.update();skylineMenu.update();}));
  function finishRows() {
    return Array.from(document.querySelectorAll('#finish-splits .finish-split-row')).map(row => ({
      name: row.children[0]?.textContent?.trim(),
      time: row.children[1]?.textContent?.trim()
    }));
  }

  function renderBriefing(course) {
    const profile = COURSES[course];
    if (renderedCourse !== course) {
      renderedCourse = course;
      document.body.dataset.activeCourse = String(course);
      setText($('course-brief-count'), profile.gates.length + ' gates');
      setText($('course-brief-text'), profile.brief);
      setText($('course-brief-tip'), profile.tip);
      gateList.replaceChildren(...profile.gates.map((name, i) => {
        const li = document.createElement('li'), index = document.createElement('span');
        index.className = 'gate-index'; index.textContent = String(i + 1).padStart(2, '0');
        li.append(index, document.createTextNode(name)); return li;
      }));
      const finish = document.createElement('li'), flag = document.createElement('span');
      flag.className = 'gate-index'; flag.textContent = '✳';
      finish.append(flag, document.createTextNode('Beacon finish'));
      gateList.append(finish);
      previousHudKey = previousStatsKey = previousDebriefKey = '';
    }

    const stats = journal.getStats(course);
    const key = JSON.stringify(stats);
    if (key === previousStatsKey) return stats;
    previousStatsKey = key;
    const summary = stats.attempts
      ? stats.attempts + ' timed ' + (stats.attempts === 1 ? 'attempt' : 'attempts') + ' · ' + stats.completed + ' completed' +
        (stats.bestMs !== null ? ' · Best ' + formatTime(stats.bestMs) : '')
      : 'No timed attempts yet.';
    setText($('session-journal-line'), summary);
    const last = stats.last;
    setText($('session-journal-last'), last ? (last.completed ? 'Last: ' : 'Last observed: ') + formatTime(last.timeMs) + ' · ' +
      last.reached + '/' + last.total + ' gates · ' + (last.completed ? 'Finished' : 'Not finished') : '');
    return stats;
  }

  function renderRoute(course, checkpoint, state) {
    const actual = checkpoint && checkpoint.total === COURSES[course].gates.length;
    const visible = guidance.checked && actual && ['ready', 'running'].includes(state) &&
      !$('hud').classList.contains('hidden');
    routeGuide.classList.toggle('hidden', !visible);
    if (!visible) { previousHudKey = ''; return; }

    const reached = checkpoint.reached, total = checkpoint.total;
    const active = journal.current;
    const comparison = active && active.comparisonGate === reached ? active.comparison : null;
    const key = [course, reached, total, active?.id, comparison].join('/');
    if (key === previousHudKey) return;
    previousHudKey = key;
    setText($('route-guide-count'), reached + ' / ' + total);
    const next = COURSES[course].gates[reached] ?? 'Spire beacon';
    setText(nextGate, next);
    segmentList.replaceChildren(...Array.from({ length: total + 1 }, (_, i) => {
      const li = document.createElement('li');
      if (i < reached) li.className = 'reached';
      else if (i === reached) li.className = 'next';
      return li;
    }));
    const comparisonLabel = formatDelta(comparison);
    deltaLabel.classList.toggle('hidden', !comparisonLabel);
    deltaLabel.classList.toggle('ahead', comparison < 0);
    deltaLabel.classList.toggle('behind', comparison > 0);
    setText(deltaLabel, comparisonLabel ? (comparisonLabel === 'Matched last split' ? comparisonLabel : comparisonLabel + ' vs last') : '');
  }

  function renderDebrief(course, stats, state) {
    if (state !== 'finished') { previousDebriefKey = ''; return; }
    const key = JSON.stringify(stats);
    if (key === previousDebriefKey) return;
    previousDebriefKey = key;
    const last = stats.last;
    setText($('session-finish-summary'), stats.attempts
      ? stats.attempts + ' timed ' + (stats.attempts === 1 ? 'attempt' : 'attempts') + ' · ' +
        stats.completed + ' completed' + (stats.bestMs === null ? '' : ' · Session best ' + formatTime(stats.bestMs))
      : 'No timed attempts recorded this session.');
    let comparison = '';
    if (last?.completed && last.previousCompletedMs != null) {
      const delta = last.timeMs - last.previousCompletedMs;
      comparison = Math.abs(delta) < 10 ? 'Matched the previous completed run.'
        : (Math.abs(delta) / 1000).toFixed(2) + 's ' + (delta < 0 ? 'faster' : 'slower') + ' than the previous completed run.';
    }
    setText($('session-finish-compare'), comparison);
  }

  function syncFxStatus(reason = lastReason) {
    lastReason = reason;
    if (highDpi) reason = 'High-DPI display: manual only';
    setText(fxStatus, (auto ? 'Auto' : 'Manual') + ' · Effects ' + (fx.checked ? 'On' : 'Off') +
      (reason ? ' · ' + reason : ''));
  }
  function applyFx(enabled) {
    if (fx.checked !== enabled) {
      applying = true;
      try {
        fx.checked = enabled;
        // The original game registers a change listener on this exact
        // checkbox; it handles the renderer and its existing settings.
        fx.dispatchEvent(new Event('change', { bubbles: true }));
      } finally { applying = false; }
    }
    expectedFx = fx.checked;
  }
  function disableAuto(restore, reason = '') {
    if (auto) {
      auto = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0; lastFrame = null;
      governor?.reset(); governor = null;
      autoBox.checked = false;
      if (restore) applyFx(manualBeforeAuto);
      else expectedFx = fx.checked;
    }
    syncFxStatus(reason);
  }
  function syncDisplayCompatibility() {
    // Original r175 setPostFx() caps native DPR at 1.5 with effects on,
    // but at 2.0 with effects off. Above 1.5, turning effects off could
    // increase raster pixel work; it is not a reliably lower-cost tier.
    // Keep the player's manual choices available. A monitor/zoom change
    // while Auto is active restores that explicit manual baseline.
    const unsupported = Number(window.devicePixelRatio || 1) > 1.5;
    if (unsupported === highDpi && autoBox.disabled === unsupported) return !unsupported;
    highDpi = unsupported;
    autoBox.disabled = unsupported;
    if (unsupported) disableAuto(true, '');
    else syncFxStatus('');
    return !unsupported;
  }
  function frame(now) {
    if (!auto || disposed) return;
    if (window.__READY !== true) { disableAuto(false, 'Graphics interrupted'); return; }
    if (!syncDisplayCompatibility()) return;
    // The P hotkey changes the real checkbox programmatically. Respect it
    // as explicit manual control even when it doesn't dispatch an event.
    if (fx.checked !== expectedFx) { disableAuto(false, 'Player override'); return; }
    const state = engineState();
    const active = !document.hidden && (state === 'running' || state === 'ready') &&
      window.__READY === true && $('settings-menu').classList.contains('hidden');
    const dt = lastFrame == null ? 0 : now - lastFrame;
    lastFrame = now;
    // Tab/visibility change resets below. A visible software-rendered
    // frame can exceed 250ms; cap it to the governor's maximum rather than
    // perpetually dismissing sustained low frame rates as a suspension.
    const sample = Number.isFinite(dt) && dt > 0 ? Math.min(250, dt) : 0;
    const decision = governor.sample(sample, active);
    if (decision) {
      applyFx(decision.scale === 1);
      syncFxStatus(decision.direction === 'down' ? 'Reduced on slow frames' : 'Restored on smooth frames');
    }
    if (auto) raf = requestAnimationFrame(frame);
  }
  function enableAuto() {
    if (auto || !window.__READY || !syncDisplayCompatibility()) { autoBox.checked = auto; return; }
    manualBeforeAuto = expectedFx = fx.checked;
    auto = true; lastFrame = null;
    governor = makeResolutionGovernor({
      levels: [1, .5], initialIndex: fx.checked ? 0 : 1, targetFps: 45,
      windowFrames: 30, slowWindows: 2, fastWindows: 5, cooldownWindows: 2
    });
    syncFxStatus('Sampling');
    raf = requestAnimationFrame(frame);
  }
  $('btn-scenic-gallery')?.addEventListener('click', () => {
    if (window.__READY === true && engineState() === 'menu') openScenicGallery(activeCourse());
  });
  autoBox.addEventListener('change', () => {
    if (autoBox.checked) enableAuto();
    else disableAuto(true);
  });
  fx.addEventListener('change', () => {
    if (applying) return;
    if (auto) disableAuto(false, 'Player override');
    else syncFxStatus('');
  });
  document.addEventListener('visibilitychange', () => { lastFrame = null; governor?.reset(); });
  window.addEventListener('resize', () => { lastFrame = null; governor?.reset(); syncDisplayCompatibility(); });

  // Native UI key activation must not queue a parkour action in the
  // original engine's window-level key listener. Stop bubbling driving
  // keys only after they reach an interactive element inside a visible
  // menu/dialog; the browser's default button/range actions still work.
  const isolateMenuInput = event => {
    if (!inputCodes.has(event.code)) return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (!target.closest('button, input, select, summary, a[href]')) return;
    if (target.closest('.menu-overlay:not(.hidden), .modal-overlay:not(.hidden)')) event.stopPropagation();
  };
  document.addEventListener('keydown', isolateMenuInput);
  document.addEventListener('keyup', isolateMenuInput);

  function sampleGame() {
    if (disposed || window.__READY !== true) return;
    syncDisplayCompatibility();
    const course = activeCourse(), state = engineState(), timer = actualTimer();
    if (!course || timer === null) return;
    const cp = parseCheckpoint($('hud-checkpoint-indicator').textContent);
    missionLighting.update(course,state);
    skylineMenu.update(course,state);
    journal.update({
      course, state, timerMs: timer, checkpoint: cp,
      splitToast: $('hud-split-toast').textContent,
      finishSplits: state === 'finished' ? finishRows() : null
    });
    const stats = renderBriefing(course);
    challenge.update({course,state,checkpoint:cp,timerMs:timer,current:journal.current,session:stats});
    renderRoute(course, cp, state);
    atlas.update(course, cp, state, () => window.__GAME?.getPlayerPos?.());
    renderDebrief(course, stats, state);
    recoveryPresenter.update({course,state,timerMs:timer,hudVisible:!$('hud').classList.contains('hidden')});
    if (!auto && expectedFx !== fx.checked) {
      expectedFx = fx.checked;
      syncFxStatus('');
    }
  }

  // Checkpoints and game-state transitions use the game's real data;
  // sampling 4Hz avoids per-frame text mutations, readbacks or polling GPU.
  const timer = window.setInterval(sampleGame, 250);
  guidance.addEventListener('change', sampleGame);
  atlasToggle.addEventListener('change', sampleGame);
  window.addEventListener('pagehide', event => {
    if (event.persisted) { lastFrame = null; governor?.reset(); return; }
    // Auto is session-only. In a standalone context where the original
    // game can save preferences, restore the explicit manual choice on
    // normal navigation. The sandbox never grants it storage access.
    disableAuto(true);
    disposed = true;
    recoveryController.dispose();
    window.clearInterval(timer);
    document.removeEventListener('keydown', isolateMenuInput);
    document.removeEventListener('keyup', isolateMenuInput);
    document.removeEventListener('click',skylineMenu.interceptCourse,true);
  });
  syncDisplayCompatibility();
  syncFxStatus('');
}
