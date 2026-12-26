import assert from 'node:assert/strict';
import {prepareHudRoute,decideRouteInput} from './hud-route-controller.mjs';

/** Playwright addInitScript: observe only actual visible HUD Canvas2D drawing
 * calls. Every native method is invoked unchanged; no game/scene/time mutation.
 * The QA steering controller later reads the same route polyline and vehicle
 * marker that the game's GPS actually draws, not hidden simulation internals. */
export function installHudTelemetry(){
 const p=CanvasRenderingContext2D.prototype;
 const states=new WeakMap();window.__qaHudMap=null;
 const isMap=ctx=>ctx.canvas instanceof HTMLCanvasElement&&ctx.canvas.matches('canvas[data-map]');
 const get=ctx=>{let s=states.get(ctx);if(!s){s={path:[],route:null,marker:null,heading:null,seq:0};states.set(ctx,s);}return s;};
 const wrap=(name,observe)=>{const native=p[name];p[name]=function(...args){const result=native.apply(this,args);if(isMap(this))observe(get(this),args,this);return result;};};
 wrap('clearRect',s=>{s.path=[];s.route=null;s.marker=null;s.heading=null;});
 wrap('beginPath',s=>{s.path=[];});
 wrap('moveTo',(s,[x,y])=>{s.path=[[x,y]];});
 wrap('lineTo',(s,[x,y])=>{s.path.push([x,y]);});
 wrap('stroke',s=>{if(s.path.length>20&&(!s.route||s.path.length>=s.route.length))s.route=s.path.map(p=>p.slice());});
 wrap('translate',(s,[x,y])=>{s.marker=[x,y];});
 wrap('rotate',(s,[a],ctx)=>{if(!s.route||!s.marker||!Number.isFinite(a))return;s.heading=-a;s.seq++;const r=ctx.canvas.getBoundingClientRect();window.__qaHudMap={route:s.route,marker:s.marker.slice(),heading:s.heading,seq:s.seq,canvas:[ctx.canvas.width,ctx.canvas.height],rect:[r.x,r.y,r.width,r.height]};});
}

/** Bounded actual production route proof after the ordinary native core gate.
 * Start a fresh Standard mission through real UI and navigate the actual
 * displayed map with genuine keyboard input. Never use recovery or teleport.
 * If props/host/input prevent reaching the actual crew stop, report partial. */
export async function runActualRoute({page,frame,report,save,nativeStep,click,select,assertState}){
 const routeProof={scope:'actual native RAF and trusted keyboard following only actual visible HUD map polyline/marker and public HUD readouts, no game simulation state mutation/recovery/teleport',views:[],events:[],trustedEvents:[],pass:false};report.routeProof=routeProof;save();
 // The ordinary core script finishes in a real Whiteout run. Use normal menu.
 await page.keyboard.press('p');await assertState(frame,'route QA pause existing run',d=>d.state==='paused',1);
 await click(page,frame,'[data-screen="paused"] [data-action="menu"]');await assertState(frame,'route QA return menu',d=>d.state==='menu',1);
 await page.setViewportSize({width:480,height:280});
 await frame.waitForFunction(()=>innerWidth===480&&innerHeight===280&&document.querySelector('#game').clientWidth===480,undefined,{polling:100,timeout:15000});
 await select(frame,'#fr-menu-quality','low');await select(frame,'[data-profile-select]','standard');await assertState(frame,'route QA Standard Low menu',d=>d.quality==='low'&&d.profile==='standard',1);
 await frame.evaluate(()=>{window.__qaRouteKeyEvents=[];for(const type of ['keydown','keyup'])document.addEventListener(type,e=>{if(['KeyW','KeyA','KeyD','Space'].includes(e.code))window.__qaRouteKeyEvents.push({type:e.type,code:e.code,trusted:e.isTrusted});},true);});
 await click(page,frame,'[data-action="start"]');await assertState(frame,'route QA genuine fresh Standard deploy',d=>d.state==='playing'&&d.profile==='standard'&&d.checkpoint==='0'&&d.crewOnboard==='false',1);await nativeStep(frame);
 const read=()=>frame.evaluate(()=>{
   const root=document.querySelector('#game'),map=document.querySelector('[data-map]'),panel=document.querySelector('[data-delivery]'),r=map.getBoundingClientRect();const distanceText=document.querySelector('[data-distance]').textContent.trim(),m=distanceText.match(/^([0-9]+)\s*m$/);const hud=window.__qaHudMap;
   return {state:root.dataset.state,quality:root.dataset.quality,checkpoint:Number(root.dataset.checkpoint),speedKmh:Number(root.dataset.speed),elapsed:Number(root.dataset.elapsed),routeProgress:Number(root.dataset.routeProgress),hold:Number(root.dataset.hold),integrity:Number(root.dataset.integrity),crewOnboard:root.dataset.crewOnboard==='true',distance:m?Number(m[1]):null,distanceText,advice:panel.hidden?null:panel.dataset.advice||null,title:panel.hidden?null:document.querySelector('[data-delivery-title]').textContent,amount:panel.hidden?null:document.querySelector('[data-delivery-amount]').textContent,mapVisible:r.width>0&&r.height>0&&getComputedStyle(map).display!=='none'&&getComputedStyle(map).visibility!=='hidden',hud,viewport:[innerWidth,innerHeight],recoveriesVisible:document.querySelector('[data-notice]')?.textContent||''};
 });
 const initial=await read();assert.deepEqual(initial.viewport,[480,280]);assert(initial.mapVisible,'actual route map not visible');assert(initial.hud?.route?.length>20,'actual emitted HUD route missing');assert(initial.hud.marker?.length===2&&Number.isFinite(initial.hud.heading),'actual emitted vehicle marker missing');assert.equal(initial.checkpoint,0);
 const route=prepareHudRoute(initial.hud.route);routeProof.mapProof={visible:true,routePoints:initial.hud.route.length,canvas:initial.hud.canvas,actualMapCSS:initial.hud.rect,viewport:initial.viewport,actualEmittedRoute:initial.hud.route,routePixelLength:route.length};
 let held=new Set(),prior={},relay=null,firstPrepare=null,firstBrake=null,hold=null,crew=null,previousSeq=initial.hud.seq,previousElapsed=initial.elapsed;const begin=Date.now();
 try{
   for(let i=0;i<210&&Date.now()-begin<450000;i++){
     const v=await read();assert(v.mapVisible&&v.hud?.route?.length===initial.hud.route.length,'actual visible map observation lost');assert(i===0?v.hud.seq>=previousSeq:v.hud.seq>previousSeq,'actual fresh map emission missing');previousSeq=v.hud.seq;if(i>0)assert(v.elapsed-previousElapsed<=.35&&v.elapsed>=previousElapsed,'unexpected timer jump; no recovery/teleport allowed');previousElapsed=v.elapsed;assert(!/Recovered to safe route|OFF COURSE/i.test(v.recoveriesVisible),'actual recovery notice, not an unassisted route');assert(v.state==='playing','route stopped: '+v.state);assert(Number.isFinite(v.distance),'actual HUD distance unavailable');
     if(v.checkpoint>=1&&!relay){relay={frame:i,elapsed:v.elapsed,progress:v.routeProgress};routeProof.events.push({label:'real relay objective completed',...relay});}
     if(v.checkpoint===1&&v.advice==='prepare'&&v.distance>28&&!firstPrepare){firstPrepare={frame:i,elapsed:v.elapsed,distance:v.distance,title:v.title,amount:v.amount};routeProof.events.push({label:'actual early Prepare HUD',...firstPrepare});}
     if(v.checkpoint===1&&v.advice==='brake'&&v.distance>28&&!firstBrake){firstBrake={frame:i,elapsed:v.elapsed,distance:v.distance,title:v.title,amount:v.amount};routeProof.events.push({label:'actual early Brake HUD',...firstBrake});}
     if(v.checkpoint===1&&v.hold>0&&!hold){hold={frame:i,elapsed:v.elapsed,distance:v.distance,progress:v.hold,title:v.title,amount:v.amount};routeProof.events.push({label:'actual marked-zone hold started',...hold});}
     if(v.checkpoint>=2&&v.crewOnboard){crew={frame:i,elapsed:v.elapsed,progress:v.routeProgress,integrity:v.integrity};routeProof.events.push({label:'actual original crew transfer complete',...crew});save();break;}
     prior=decideRouteInput(route,{marker:v.hud.marker,heading:v.hud.heading,routeProgress:v.routeProgress,speedKmh:v.speedKmh,checkpoint:v.checkpoint,distance:v.distance,elapsed:v.elapsed,advice:v.advice},prior);
     const desired=new Set(prior.keys);for(const key of held)if(!desired.has(key))await page.keyboard.up(key);for(const key of desired)if(!held.has(key))await page.keyboard.down(key);held=desired;
     routeProof.views.push({i,checkpoint:v.checkpoint,elapsed:v.elapsed,progress:v.routeProgress,speedKmh:v.speedKmh,distance:v.distance,advice:v.advice,title:v.title,hold:v.hold,integrity:v.integrity,marker:v.hud.marker,heading:v.hud.heading,mapSeq:v.hud.seq,keys:[...held],cueAt:prior.cueAt,stopMode:prior.stopMode,steerError:prior.error,notice:v.recoveriesVisible});
     if(i%6===0||v.advice||v.hold>0)save();if(i%20===0)console.log('ACTUAL ROUTE',i,v.checkpoint,v.elapsed,v.routeProgress,v.speedKmh,v.distance,v.advice);
     await nativeStep(frame);
   }
 }finally{for(const key of held)await page.keyboard.up(key);routeProof.trustedEvents=await frame.evaluate(()=>window.__qaRouteKeyEvents.slice()).catch(()=>[]);save();}
 assert(routeProof.trustedEvents.some(e=>e.code==='KeyW'&&e.type==='keydown'&&e.trusted));assert(routeProof.trustedEvents.some(e=>['KeyA','KeyD'].includes(e.code)&&e.type==='keydown'&&e.trusted));assert(routeProof.trustedEvents.some(e=>e.code==='Space'&&e.type==='keydown'&&e.trusted));assert(routeProof.trustedEvents.every(e=>e.trusted));
 assert(relay,'actual relay was not reached');assert(firstPrepare,'actual Prepare early HUD not reached');assert(firstBrake,'actual Brake early HUD not reached');assert(hold,'actual original hold zone not reached');assert(crew,'actual crew transfer incomplete within bounded real route');assert.equal(firstPrepare.title,'Prepare to brake');assert.equal(firstBrake.title,'Brake for marked stop');assert(firstBrake.distance>28);assert(hold.distance<=14);assert.equal(hold.title,'Hold position');assert(hold.progress>0);assert(crew.progress>.31);routeProof.pass=true;save();console.log('ACTUAL ROUTE COMPLETE',JSON.stringify({relay,firstPrepare,firstBrake,hold,crew,frames:routeProof.views.length}));
}
