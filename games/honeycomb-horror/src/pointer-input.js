/** Pointer capabilities do not reveal whether a physical keyboard exists.
 * Explain the current touch-only limitation, never block an external mouse
 * or keyboard/hybrid user based on viewport dimensions or user agent.
 */
export function installInputCapabilityNotice(host,doc){
  const note=doc.getElementById('input-capability');
  if(!note||typeof host.matchMedia!=='function')return ()=>{};
  const coarse=host.matchMedia('(pointer: coarse)'),fine=host.matchMedia('(any-pointer: fine)');
  const update=()=>{note.hidden=!(coarse.matches||host.navigator?.maxTouchPoints>0)||fine.matches;};
  update();
  for(const query of [coarse,fine]){
    if(query.addEventListener)query.addEventListener('change',update);
    else query.addListener?.(update);
  }
  return ()=>{for(const query of [coarse,fine]){
    if(query.removeEventListener)query.removeEventListener('change',update);
    else query.removeListener?.(update);
  }};
}

/** Unlocked press is classified once. A real drag can never be a click,
 * even if the pointer returns to its original position before release.
 */
export function createUnlockedMouseGesture(threshold=4){
  let press=null;
  return {
    begin(x,y){press={x,y,lastX:x,lastY:y,dragged:false};},
    move(x,y){
      if(!press)return null;
      const dx=x-press.lastX,dy=y-press.lastY;
      press.lastX=x;press.lastY=y;
      if(press.dragged)return {dx,dy};
      if(Math.hypot(x-press.x,y-press.y)<threshold)return null;
      press.dragged=true;
      return {dx:x-press.x,dy:y-press.y};
    },
    end(x,y,validTarget){
      if(!press)return false;
      const click=validTarget&&!press.dragged&&Math.hypot(x-press.x,y-press.y)<threshold;
      press=null;
      return click;
    },
    cancel(){press=null;}
  };
}
/** Actual production mouse path. Licensed game interactions remain in
 * main.js; this module only distinguishes input intent and look deltas.
 * Pointer Lock may be absent, denied synchronously, rejected asynchronously
 * or report an error via the document. Read actual lock state, never fake it.
 */
export function bindMouseLook({canvas,host,doc,canPlay,onActivate,onInteract,onLook,onMode,onFocusReset=()=>{}}){
  const gesture=createUnlockedMouseGesture();
  const locked=()=>doc.pointerLockElement===canvas;
  let lastLocked=locked();
  const sync=()=>{const next=locked();gesture.cancel();if(lastLocked&&!next)onFocusReset();lastLocked=next;onMode(next);};
  const down=e=>{
    if(e.button!==0||!canPlay())return;
    onActivate();
    if(locked()){gesture.cancel();onInteract();return;}
    gesture.begin(e.clientX,e.clientY);
  };
  const move=e=>{
    if(!canPlay()){gesture.cancel();return;}
    if(locked()){onLook(e.movementX,e.movementY,.0022);return;}
    // Mouse may have been released outside the iframe, without our mouseup.
    if(typeof e.buttons==='number'&&!(e.buttons&1)){gesture.cancel();return;}
    const delta=gesture.move(e.clientX,e.clientY);
    if(delta)onLook(delta.dx,delta.dy,.004);
  };
  const up=e=>{
    if(e.button!==0)return;
    if(locked()||!canPlay()){gesture.cancel();return;}
    if(gesture.end(e.clientX,e.clientY,e.target===canvas))onInteract();
  };
  const cancel=()=>gesture.cancel();
  const loseFocus=()=>{cancel();onFocusReset();};
  const hidden=()=>{if(doc.hidden)loseFocus();};
  canvas.addEventListener('mousedown',down);
  host.addEventListener('mousemove',move);
  host.addEventListener('mouseup',up);
  host.addEventListener('blur',loseFocus);
  doc.addEventListener('visibilitychange',hidden);
  doc.addEventListener('pointerlockchange',sync);
  doc.addEventListener('pointerlockerror',sync);
  sync();
  return {
    cancel,
    requestLock(){
      // Keep the request inside the original trusted gesture. Both legacy
      // void and modern promise return types are valid.
      if(typeof canvas.requestPointerLock!=='function'){sync();return;}
      try{const pending=canvas.requestPointerLock();pending?.catch?.(sync);}
      catch{sync();}
    },
    dispose(){
      cancel();canvas.removeEventListener('mousedown',down);
      host.removeEventListener('mousemove',move);host.removeEventListener('mouseup',up);
      host.removeEventListener('blur',loseFocus);doc.removeEventListener('visibilitychange',hidden);
      doc.removeEventListener('pointerlockchange',sync);doc.removeEventListener('pointerlockerror',sync);
    }
  };
}
