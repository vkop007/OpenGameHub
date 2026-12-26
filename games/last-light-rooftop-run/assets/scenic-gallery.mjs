import { COURSES, courseId } from './run-insights.mjs';
import { AUTHORED_SUN, scenicLook, applyNativeLighting, nativeLightingSnapshot, findNativeControl, NATIVE_CONTROL_LIMITS } from './scenic-lighting-presets.mjs';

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
  let lightingObserver = null, refreshTimer = 0, nativeSnapshot = '', sunSnapshot = '', applyingLook = false;
  let selectedLook = 'authored';
  const gallery = $('scenic-gallery'), labButton = $('scenic-lighting');
  const lookButtons = Array.from(document.querySelectorAll('#scenic-looks [data-look]'));
  const lookStatus = $('scenic-look-status');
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
    if (window.__READY !== true || !started || window.__GAME?.getState?.() !== 'menu' ||
        typeof window.__GAME?.teleportToView !== 'function') return;
    const next = Math.max(1, Math.min(views.length, candidate));
    if (next === index) return;
    window.__GAME.teleportToView(next);
    index = next;
    syncLabels();
  }
  function refreshCurrentView() {
    // Sun elevation's original native setter only changes its direction
    // vector; re-applying this exact preview camera refreshes the original
    // directional shadow focus, without changing camera/mission state.
    if (window.__READY === true && started && window.__GAME?.getState?.() === 'menu' &&
        typeof window.__GAME?.teleportToView === 'function') window.__GAME.teleportToView(index);
  }
  function updateLookSelection(value, status) {
    selectedLook=value;
    lookButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.look===selectedLook)));
    lookStatus.textContent=status??({authored:'Authored scene',contrast:'Crisp key light · clearer distance',haze:'Softer key light · atmospheric distance',custom:'Custom native lighting'}[value]??'Custom native lighting');
  }
  function captureLightingSnapshots() {
    const gui=developerGui();
    nativeSnapshot=nativeLightingSnapshot(gui);
    sunSnapshot=nativeLightingSnapshot(gui,['sunElevation','sunAzimuth']);
  }
  function refreshSunSoon() {
    window.clearTimeout(refreshTimer);
    refreshTimer=window.setTimeout(refreshCurrentView,40);
  }
  function handleNativeLightingChange(event) {
    if(window.__READY!==true||applyingLook||!started)return;
    const gui=developerGui();if(!gui)return;
    const current=nativeLightingSnapshot(gui),sun=nativeLightingSnapshot(gui,['sunElevation','sunAzimuth']);
    if(sun!==sunSnapshot)refreshSunSoon();
    if(current!==nativeSnapshot||event?.target?.closest?.('.controller')?.querySelector('.name')?.textContent.trim()==='postFx')updateLookSelection('custom');
    nativeSnapshot=current;sunSnapshot=sun;
  }
  function selectLook(id) {
    if(window.__READY!==true||!started||window.__GAME?.getState?.()!=='menu')return;
    if(id==='authored'){
      // Original authored values (including L3 density .0023) may sit
      // between native debug slider steps: reload the exact authored scene
      // rather than applying an approximate inverse. No timed run here.
      location.replace(scenicPageUrl(course,index).href);return;
    }
    const preset=scenicLook(course,id),gui=developerGui();if(!preset||!gui)return;
    applyingLook=true;
    let applied=false;
    try{applied=applyNativeLighting(gui,preset);captureLightingSnapshots();}
    finally{applyingLook=false;}
    if(applied){refreshCurrentView();updateLookSelection(id);}
    else updateLookSelection('custom','Native controls unavailable; reset original to restore.');
  }
  function toggleLab() {
    if (window.__READY !== true || !developerGui()) return;
    // Backquote is the original game's explicit debug/lighting UI action.
    // Use it rather than reaching into renderer internals or rewriting
    // shader code. The native lil-gui controls still own actual lighting.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backquote', key: '`', bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Backquote', key: '`', bubbles: true }));
    syncLab();
  }
  function setHidden(value) {
    if (window.__READY !== true) return;
    hidden = !!value;
    if (hidden && isLabOpen()) toggleLab();
    gallery.classList.toggle('scenic-minimal', hidden);
    controls.classList.toggle('hidden', !hidden);
    if (hidden) controls.focus({ preventScroll: true });
    else $('scenic-hide').focus({ preventScroll: true });
  }
  function exit() {
    if (window.__READY !== true) return;
    location.replace(normalPageUrl(course).href);
  }
  function onKey(event) {
    if (window.__READY !== true || !started || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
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
  lookButtons.forEach(button=>button.addEventListener('click',()=>selectLook(button.dataset.look)));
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
      // Native debug panel used the L1 sun angle label on every course.
      // Synchronize only those exact authored per-course values (same
      // underlying sun direction), then refresh the current preview focus.
      const available=Object.keys(NATIVE_CONTROL_LIMITS).every(key=>findNativeControl(gui,key));
      if(available){
        applyingLook=true;
        try{applyNativeLighting(gui,AUTHORED_SUN[course]);captureLightingSnapshots();refreshCurrentView();}
        finally{applyingLook=false;}
        gui.addEventListener('input',handleNativeLightingChange);
        gui.addEventListener('change',handleNativeLightingChange);
        // The native slider changes its fill width, but not necessarily an
        // input event. Observe its actual widget; no render-loop polling.
        lightingObserver=new MutationObserver(records=>{
          if(records.some(r=>r.target.classList.contains('fill')))handleNativeLightingChange();
        });
        lightingObserver.observe(gui,{attributes:true,subtree:true,attributeFilter:['style']});
      }
      for(const node of gui.querySelectorAll('.title')){
        if(node.textContent.trim()==='Golden Hour Lighting')node.textContent='SCENE LIGHTING';
        if(node.textContent.trim()==='Post-FX & Debug')node.textContent='IMAGE EFFECTS';
      }
      for(const controller of gui.querySelectorAll('.controller')){
        if(controller.querySelector('.name')?.textContent.includes('Toggle Physics Wireframes'))controller.hidden=true;
      }
      lookButtons.forEach(button=>button.disabled=!available);
      if(!available)lookStatus.textContent='Native look presets unavailable';
      else updateLookSelection('authored');
    } else {
      lookButtons.forEach(button=>button.disabled=true);
      lookStatus.textContent='Native look presets unavailable';
    }
  }, 150);
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    window.clearInterval(timer);window.clearTimeout(refreshTimer);observer?.disconnect();lightingObserver?.disconnect();
    const gui=developerGui();gui?.removeEventListener('input',handleNativeLightingChange);gui?.removeEventListener('change',handleNativeLightingChange);
    document.removeEventListener('keydown', onKey);
  });
}
