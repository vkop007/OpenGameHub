/**
 * Minimal game-owned OpenGameHub bridge and recoverable graphics bootstrap.
 * The sandbox remains opaque. Only the actual embedding parent can provide
 * the versioned bridge port; status messages contain no user/game secrets.
 */
export const BRIDGE_NAMESPACE='opengamehub:bridge:v1';
export function createGameBridge(host){
  let port=null,terminal=null;
  const embedded=host.parent&&host.parent!==host;
  function deliver(message){
    if(port){
      try{port.postMessage(message);return;}catch{try{port.close?.();}catch{}port=null;}
    }
    if(embedded)try{host.parent.postMessage(message,'*');}catch{}
  }
  function onMessage(event){
    const data=event.data;
    if(!embedded||event.source!==host.parent||!data||typeof data!=='object'||Array.isArray(data)||
      data.namespace!==BRIDGE_NAMESPACE||data.type!=='BRIDGE_INIT')return;
    const next=event.ports?.[0];
    if(!next||typeof next.postMessage!=='function')return;
    if(port!==next){try{port?.close?.();}catch{} port=next;}
    try{port.start?.();}catch{}
    // An early graphics failure or fast boot might occur before the parent
    // iframe load handshake. Replay the terminal status to its new channel.
    if(terminal)deliver(terminal);
  }
  host.addEventListener('message',onMessage);
  function send(type,payload){
    if(!['GAME_READY','GAME_ERROR'].includes(type))return;
    const message={namespace:BRIDGE_NAMESPACE,type};
    if(type==='GAME_ERROR')message.payload={message:String(payload?.message||'Game initialization failed.').slice(0,300)};
    terminal=message;deliver(message);
  }
  return {ready:()=>send('GAME_READY'),error:message=>send('GAME_ERROR',{message}),
    dispose(){host.removeEventListener?.('message',onMessage);try{port?.close?.();}catch{}port=null;}};
}

let singleton=null;
export function initializeGameBridge(host=window){return singleton||(singleton=createGameBridge(host));}
export function reportGameReady(){
  if(window.__BOOT_FAILED)return;
  window.__READY=true;
  initializeGameBridge().ready();
}

export class WebGLUnavailableError extends Error {
  constructor(cause){super('WebGL 2 graphics are unavailable.',{cause});this.name='WebGLUnavailableError';}
}

/**
 * Request exactly the r170 WebGL2 context attributes on the SAME canvas
 * handed to Three. A second getContext call by Three reuses that context,
 * retaining its original renderer alpha/default semantics. No throw escapes
 * to the user if the browser/device denies WebGL2; bootstrap owns recovery.
 */
export function createWebGL2Renderer(THREE,options={},doc=document){
  const canvas=doc.createElement('canvas');canvas.style.display='block';
  const attrs={alpha:true,depth:options.depth??true,stencil:options.stencil??false,
    antialias:options.antialias??false,premultipliedAlpha:options.premultipliedAlpha??true,
    preserveDrawingBuffer:options.preserveDrawingBuffer??false,
    powerPreference:options.powerPreference??'default',failIfMajorPerformanceCaveat:options.failIfMajorPerformanceCaveat??false};
  try{
    if(!canvas.getContext('webgl2',attrs))throw new WebGLUnavailableError();
    return new THREE.WebGLRenderer({...options,canvas});
  }catch(error){
    if(error instanceof WebGLUnavailableError)throw error;
    throw new WebGLUnavailableError(error);
  }
}

export const WEBGL_RECOVERY='WebGL 2 graphics are unavailable. Enable hardware acceleration in your browser settings, update to a recent WebGL 2-compatible browser, then reload Honeycomb.';
export const LOAD_RECOVERY='Honeycomb could not initialize its graphics or local game files. Reload the game; if the problem persists, enable hardware acceleration or try a recent WebGL 2-compatible browser.';
export const CONTEXT_RECOVERY='The graphics context was interrupted. Reload Honeycomb to restart safely; if this repeats, enable browser hardware acceleration or try another WebGL 2-compatible browser.';

export function showBootFailure(message,title='Unable to start'){
  if(window.__BOOT_FAILED)return;
  window.__BOOT_FAILED=true;window.__READY=false;
  const safe=String(message||LOAD_RECOVERY).slice(0,300);
  const overlay=document.getElementById('overlay'),box=document.getElementById('overlay-content');
  if(overlay)overlay.style.display='flex';
  if(box){
    const heading=document.createElement('h1');heading.textContent=title;heading.style.color='#fca5a5';
    const detail=document.createElement('p');detail.textContent=safe;
    const retry=document.createElement('button');retry.type='button';retry.className='btn';retry.textContent='Reload Game';
    retry.addEventListener('click',()=>window.location.reload());
    box.replaceChildren(heading,detail,retry);
  }
  for(const id of ['hud','controls-hint','crosshair','interact-prompt','minimap-wrap']){
    const element=document.getElementById(id);if(element)element.style.display='none';
  }
  initializeGameBridge().error(safe);
}
