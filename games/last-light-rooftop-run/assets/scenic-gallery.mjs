import { COURSES, courseId } from './run-insights.mjs';

// Authored presets read from the game's original viewPresets arrays. This
// is an interface for the supplied camera positions, not newly fabricated
// geometry, a free-fly camera, or a renderer replacement.
export const SCENIC_VIEWS = Object.freeze({
  1: Object.freeze([
    'Starting Rooftop & Skyline', 'HVAC Terrace & Slide Rig', 'Scaffolding & Glass Atrium',
    'Skybridge & Crane Canyon', 'Last Light Spire & Beacon'
  ]),
  2: Object.freeze([
    'Helipad Launch', 'Twin Wall-Run Alley', 'Crane Boom & Containers',
    'Zig-Zag Wall-Run Canyon', 'Apex Spire Beacon'
  ]),
  3: Object.freeze([
    'Midnight Penthouse Launch', 'Neon Billboard Wall-Run Canyon', 'Broken Skybridge & Cranes',
    'Glass Prism Gauntlet', 'Zenith Tower 82m Beacon'
  ])
});

function normalPageUrl(course, currentHref = location.href) {
  const url = new URL(currentHref);
  for (const key of ['view', 'clean', 'scenic', 'inspect', 'cam', 'bench']) url.searchParams.delete(key);
  url.searchParams.set('level', String(courseId(course) ?? 1));
  return url;
}

export function scenicPageUrl(course, index = 1, currentHref = location.href) {
  const id = courseId(course) ?? 1;
  const url = normalPageUrl(id, currentHref);
  const view = Math.max(1, Math.min(SCENIC_VIEWS[id].length, Number(index) || 1));
  url.searchParams.set('scenic', '1');
  url.searchParams.set('view', String(Math.round(view)));
  url.searchParams.set('clean', '1');
  return url;
}

export function openScenicGallery(course) {
  // Dedicated clean-view navigation prevents using the original debug
  // teleportToView API during an active timed run. Users explicitly choose
  // this separate mode; its launch button warns of the reload.
  location.replace(scenicPageUrl(course).href);
}

export function initializeScenicGallery(query) {
  const $ = id => document.getElementById(id);
  const course = courseId(query.get('level')) ?? 1;
  const views = SCENIC_VIEWS[course];
  let index = Math.round(Math.max(1, Math.min(views.length, Number(query.get('view')) || 1)));
  let hidden = false, started = false, timer = 0, observer = null;
  const gallery = $('scenic-gallery'), labButton = $('scenic-lighting');
  const controls = $('scenic-reveal');
  const developerGui = () => document.querySelector('.lil-gui.root');
  const isLabOpen = () => {
    const gui = developerGui();
    return !!gui && getComputedStyle(gui).display !== 'none';
  };

  function syncLabels() {
    $('scenic-index').textContent = String(index).padStart(2, '0') + ' / ' + String(views.length).padStart(2, '0');
    $('scenic-view-title').textContent = views[index - 1];
    $('scenic-course-label').textContent = COURSES[course].title + ' · Authored camera view';
    $('scenic-prev').disabled = index <= 1;
    $('scenic-next').disabled = index >= views.length;
  }
  function syncLab() {
    const gui = developerGui(), open = isLabOpen();
    labButton.disabled = !gui;
    labButton.setAttribute('aria-pressed', String(open));
    labButton.textContent = open ? 'CLOSE LAB' : 'LIGHTING LAB';
    gallery.classList.toggle('lighting-open', open);
  }
  function setView(candidate) {
    // The original engine's preview-only camera hook has been verified
    // in its supplied bundle. It is intentionally never invoked from
    // the regular run UI or a timed gameplay state.
    if (!started || window.__GAME?.getState?.() !== 'menu' ||
        typeof window.__GAME?.teleportToView !== 'function') return;
    const next = Math.max(1, Math.min(views.length, candidate));
    if (next === index) return;
    window.__GAME.teleportToView(next);
    index = next;
    syncLabels();
  }
  function toggleLab() {
    if (!developerGui()) return;
    // Backquote is the original game's explicit debug/lighting UI action.
    // Use it rather than reaching into renderer internals or rewriting
    // shader code. The native lil-gui controls still own actual lighting.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backquote', key: '`', bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Backquote', key: '`', bubbles: true }));
    syncLab();
  }
  function setHidden(value) {
    hidden = !!value;
    if (hidden && isLabOpen()) toggleLab();
    gallery.classList.toggle('scenic-minimal', hidden);
    controls.classList.toggle('hidden', !hidden);
    if (hidden) controls.focus({ preventScroll: true });
    else $('scenic-hide').focus({ preventScroll: true });
  }
  function exit() {
    location.replace(normalPageUrl(course).href);
  }
  function onKey(event) {
    if (!started || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (event.target instanceof HTMLElement &&
        (event.target.closest('.lil-gui') || ['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))) return;
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      event.preventDefault(); event.stopPropagation();
      setView(index + (event.code === 'ArrowLeft' ? -1 : 1));
    } else if (event.code === 'KeyH') {
      event.preventDefault(); event.stopPropagation();
      setHidden(!hidden);
    } else if (event.code === 'Escape') {
      // Restore access to return controls, not a surprise page reload.
      if (isLabOpen()) toggleLab();
      else if (hidden) setHidden(false);
      else $('scenic-exit').focus({ preventScroll:true });
      event.stopPropagation();
    }
  }
  $('scenic-prev').addEventListener('click', () => setView(index - 1));
  $('scenic-next').addEventListener('click', () => setView(index + 1));
  labButton.addEventListener('click', toggleLab);
  $('scenic-hide').addEventListener('click', () => setHidden(true));
  controls.addEventListener('click', () => setHidden(false));
  $('scenic-exit').addEventListener('click', exit);
  document.addEventListener('keydown', onKey);
  timer = window.setInterval(() => {
    if (started || window.__READY !== true) return;
    started = true;
    window.clearInterval(timer);
    document.body.dataset.scenic = 'true';
    document.body.dataset.activeCourse = String(course);
    gallery.classList.remove('hidden');
    syncLabels(); syncLab();
    const gui = developerGui();
    if (gui) {
      // Retain all native controls and callbacks, only give the existing
      // developer panel a cleaner scenic-only appearance.
      const heading = gui.querySelector(':scope > .title');
      if (heading) heading.textContent = 'LIGHTING LAB · Original renderer';
      gui.setAttribute('aria-label', 'Original renderer lighting controls');
      observer = new MutationObserver(syncLab);
      observer.observe(gui, { attributes: true, attributeFilter: ['style','class'] });
    }
  }, 150);
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    window.clearInterval(timer); observer?.disconnect();
    document.removeEventListener('keydown', onKey);
  });
}
