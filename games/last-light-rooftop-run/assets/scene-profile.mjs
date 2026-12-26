// Optional local City Night skyline for the original native Neon Zenith course.
// The immutable engine calls fetch('./assets/manifest.json') once and then
// FileLoader calls fetch(Request) for the selected HDR. We prevalidate only
// the explicitly chosen local alternative, route those two exact requests
// and release the scoped adapter. Unrelated requests are never rerouted.
const ORIGINAL_MANIFEST='./assets/manifest.json';
export const NIGHT_SKY=Object.freeze({
 manifest:Object.freeze({url:'./assets/manifest-night.json',bytes:3992,fnv:'131658dc',sha256:'8fc0a0cce1a96928f2d070249e07729566be9944322655168065d5f09604f209'}),
 hdr:Object.freeze({url:'./assets/hdri/shanghai_bund/shanghai-bund-night-skyline_2k.hdr',bytes:4691333,fnv:'d0a4ece3',sha256:'26f662632ff532d9527e4d87e93c2dff1c9bfb3e24a9cc8ab881f93ee3e97bf6'}),
 id:'shanghai_bund_night_skyline',
 path:'assets/hdri/shanghai_bund/shanghai-bund-night-skyline_2k.hdr'
});
export function requestedSkyline(search) {
 const q=search instanceof URLSearchParams?search:new URLSearchParams(search??'');
 // Only the authored nighttime course may choose this environment profile.
 return q.get('skyline')==='night'&&q.get('level')==='3'?'night':'original';
}
export function skylinePageUrl(profile,course,href=location.href){
 const u=new URL(href), c=['1','2','3'].includes(String(course))?String(course):'1';
 for(const key of ['view','clean','scenic','inspect','cam','bench','skyline'])u.searchParams.delete(key);
 u.searchParams.set('level',c);
 if(profile==='night'&&c==='3')u.searchParams.set('skyline','night');
 return u;
}
export function fnv32(buffer){
 const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);let h=0x811c9dc5;
 for(let i=0;i<bytes.length;i++)h=Math.imul(h^bytes[i],0x01000193);
 return (h>>>0).toString(16).padStart(8,'0');
}
export async function verifySkylineBytes(buffer,spec,crypto){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==spec.bytes)return false;
 // Prefer exact SHA-256 in secure contexts. FNV32 is a local accidental-
 // corruption check for browsers/opaque origins without SubtleCrypto;
 // packaging separately verifies both source and derivative SHA-256.
 if(crypto?.subtle?.digest){
  let digest=null;
  try{digest=await crypto.subtle.digest('SHA-256',buffer)}catch{/* fallback */}
  if(digest)return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')===spec.sha256;
 }
 return fnv32(buffer)===spec.fnv;
}
export function createSkylineController(env,{preloadTimeoutMs=15000,routeTimeoutMs=30000}={}){
 const requested=requestedSkyline(new URL(env.location.href).searchParams);
 let state=Object.freeze({requested,status:requested==='night'?'pending':'original',manifestServed:false,hdrServed:false,reason:null});
 let pending=null,abort=null,restoreRoute=null,disposed=false;
 const publish=fields=>{state=Object.freeze({...state,...fields});return state;};
 const getState=()=>state;
 function dispose(){
  disposed=true;try{abort?.abort()}catch{}
  restoreRoute?.('disposed');restoreRoute=null;
 }
 async function prepareImpl(){
  if(requested!=='night'||disposed)return state;
  const originalFetch=env.fetch;
  if(typeof originalFetch!=='function'||typeof env.AbortController!=='function'||typeof env.Request!=='function'||typeof env.Response!=='function'||typeof env.TextDecoder!=='function')return publish({status:'fallback',reason:'local skyline preflight unavailable'});
  abort=new env.AbortController();let deadline;
  const fail=(reason)=>new Error(reason);
  const original=args=>Reflect.apply(originalFetch,env,args);
  const checked=async(spec,reason)=>{
   let response,buffer;
   try{response=await original([spec.url,{signal:abort.signal}]);if(!response.ok)throw fail(reason);buffer=await response.arrayBuffer();}
   catch{throw fail(reason)}
   if(!(await verifySkylineBytes(buffer,spec,env.crypto)))throw fail(reason);
   return buffer;
  };
  async function preload(){
   const manifest=await checked(NIGHT_SKY.manifest,'alternate manifest unavailable or corrupt');
   let json;
   try{json=JSON.parse(new env.TextDecoder().decode(manifest));}catch{throw fail('alternate manifest invalid')}
   if(json?.hdri?.id!==NIGHT_SKY.id||json?.hdri?.path!==NIGHT_SKY.path||json?.hdri?.license!=='CC0')throw fail('alternate manifest invalid');
   const hdr=await checked(NIGHT_SKY.hdr,'alternate skyline unavailable or corrupt');
   return {manifest,hdr};
  }
  let validated;
  try{
   const timeout=new Promise((_,reject)=>{deadline=env.setTimeout(()=>{abort?.abort();reject(fail('alternate skyline timed out'))},preloadTimeoutMs)});
   validated=await Promise.race([preload(),timeout]);
  }catch(error){return publish({status:'fallback',reason:String(error?.message||'alternate skyline unavailable')});}
  finally{env.clearTimeout(deadline);abort=null;}
  if(disposed)return publish({status:'fallback',reason:'startup closed'});
  let manifestBytes=validated.manifest,hdrBytes=validated.hdr;validated=null;
  let routeTimer=null,manifestUsed=false,closed=false;
  const hdrUrl=new URL(NIGHT_SKY.hdr.url,env.document?.baseURI||env.location.href).href;
  const close=(reason)=>{
   if(closed)return;closed=true;
   // Do not overwrite another owner if it changed fetch meanwhile.
   if(env.fetch===route)try{env.fetch=originalFetch;}catch{/* closed route delegates original */}
   env.clearTimeout(routeTimer);env.removeEventListener?.('pagehide',onPageHide);
   manifestBytes=null;hdrBytes=null;restoreRoute=null;
   if(reason==='consumed')publish({status:'night',manifestServed:true,hdrServed:true,reason:null});
   else if(manifestUsed)publish({status:'night',manifestServed:true,reason:'verified alternate may load natively'});
   else publish({status:'fallback',reason:'alternate routing closed before native manifest'});
  };
  const onPageHide=()=>close('pagehide');
  // Exact known native call shapes from supplied bundle; no matching broad
  // URLs, prefixes, methods, arbitrary paths, or caller-provided profile IDs.
  const route=function(...args){
   const [input]=args;
   if(!closed&&!manifestUsed&&args.length===1&&input===ORIGINAL_MANIFEST){
    try{
     const result=new env.Response(manifestBytes,{status:200,headers:{'Content-Type':'application/json','Content-Length':String(NIGHT_SKY.manifest.bytes)}});
     manifestBytes=null;manifestUsed=true;publish({status:'routing',manifestServed:true});
     return Promise.resolve(result);
    }catch{close('manifest response failed');return original(args);}
   }
   if(!closed&&manifestUsed&&args.length===1&&input instanceof env.Request&&input.method==='GET'&&input.url===hdrUrl){
    try{
     const result=new env.Response(hdrBytes,{status:200,headers:{'Content-Type':'application/octet-stream','Content-Length':String(NIGHT_SKY.hdr.bytes)}});
     close('consumed');return Promise.resolve(result);
    }catch{close('HDR response failed');return original(args);}
   }
   return original(args);
  };
  try{
   if(env.fetch!==originalFetch)throw fail('native fetch changed while preparing skyline');
   env.fetch=route;if(env.fetch!==route)throw fail('local skyline routing unavailable');
   restoreRoute=close;
   routeTimer=env.setTimeout(()=>close('routing timeout'),routeTimeoutMs);
   env.addEventListener?.('pagehide',onPageHide,{once:true});
   return publish({status:'verified',reason:null});
  }catch{close('routing install failed');return publish({status:'fallback',reason:'local skyline routing unavailable'});}
 }
 function prepare(){if(!pending)pending=prepareImpl();return pending;}
 return {prepare,getState,dispose};
}
const controller=typeof window==='undefined'?null:createSkylineController(window);
export function prepareSkyline(){return controller?.prepare()??Promise.resolve({requested:'original',status:'original'});}
export function getSkylineState(){return controller?.getState()??{requested:'original',status:'original'};}
export function disposeSkyline(){controller?.dispose();}

// Menu-only opt-in, explicit standard-course switching behavior, no timed
// state mutation. The native renderer still owns all gameplay and controls.
export function createSkylineMenu({root,buttons,status,getReady,getCourse,getGameState,getProfileState=getSkylineState,navigate=href=>location.replace(href),href=()=>location.href}){
 function update(course=getCourse(),gameState=getGameState()){
  const ready=getReady(),visible=ready&&String(course)==='3',s=getProfileState(),night=visible&&s.requested==='night'&&s.status==='night';
  root.classList.toggle('hidden',!visible);
  for(const b of buttons){b.setAttribute('aria-pressed',String(b.dataset.skyline===(night?'night':'original')));b.disabled=!visible||gameState!=='menu';}
  const text=s.requested==='night'&&s.status==='fallback'?'City Night unavailable · original skyline retained. Retry or choose Original.':night?'City Night · real illuminated photo skyline and native scene reflections.':'Original skyline · choose City Night for Neon Zenith.';
  if(status.textContent!==text)status.textContent=text;
 }
 function select(choice){
  if(!getReady()||String(getCourse())!=='3'||getGameState()!=='menu')return;
  const s=getProfileState();
  if(choice==='night'&&!(s.requested==='night'&&s.status==='night'))navigate(skylinePageUrl('night',3,href()).href);
  else if(choice==='original'&&s.requested==='night')navigate(skylinePageUrl('original',3,href()).href);
 }
 function interceptCourse(event){
  if(!getReady()||getGameState()!=='menu'||getProfileState().requested!=='night')return;
  const button=event.target?.closest?.('.level-tab[data-level]'),course=button?.dataset?.level;
  if(course!=='1'&&course!=='2')return;
  event.preventDefault();event.stopImmediatePropagation();navigate(skylinePageUrl('original',course,href()).href);
 }
 for(const b of buttons)b.addEventListener('click',()=>select(b.dataset.skyline));
 update();return {update,interceptCourse};
}
