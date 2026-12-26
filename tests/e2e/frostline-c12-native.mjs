import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const pw=require(process.env.OGH_PLAYWRIGHT_MODULE||'playwright');
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
// Run from the repository root on the exact candidate branch, not main.
const root=path.resolve(process.env.OGH_FROSTLINE_ROOT||'apps/web/public/_games/frostline-alpine-rescue/2.12.0');
const sourceManifest=path.resolve(process.env.OGH_FROSTLINE_MANIFEST||'games/frostline-alpine-rescue/opengamehub.json');
const expectedManifestPath=path.resolve(process.env.OGH_FROSTLINE_EXPECTED_MANIFEST||path.join(path.dirname(fileURLToPath(import.meta.url)),'portable-c12-expected-manifest.json'));
const out=path.resolve(process.env.OGH_FROSTLINE_REPORT||'frostline-c12-native-report.json');
const entry='index-6zzqJRf6.js';
const expectedEntrySha='c305ad3b588b0ea7a4cc42a4d1f7d484408a86223b2f8cfa9d54059379ce136a';
const actualEntrySha=createHash('sha256').update(fs.readFileSync(path.join(root,'assets',entry))).digest('hex');
assert.equal(actualEntrySha,expectedEntrySha,'wrong candidate byte hash');
const sourceManifestBuffer=fs.readFileSync(sourceManifest);
assert.equal(createHash('sha256').update(sourceManifestBuffer).digest('hex'),'536d66ed379ee59ba9aec91d271d6719b4ae8d9b84a680a9f1d39466120d9454','wrong source manifest SHA256');
assert.equal(JSON.parse(sourceManifestBuffer.toString()).version,'2.12.0','wrong source candidate version');
const manifestBuffer=fs.readFileSync(expectedManifestPath);
const expectedManifestSha=createHash('sha256').update(manifestBuffer).digest('hex');
assert.equal(expectedManifestSha,'051a26f171f75483a0b17bde69173b5612e91320d98b694a7e433fd00cae1069','wrong independently pinned QA manifest');
const expectedFiles=JSON.parse(manifestBuffer.toString());
assert.equal(expectedFiles.length,113);
const actualPaths=[];
function walk(dir,relative=''){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const rel=relative?relative+'/'+ent.name:ent.name;assert(!ent.isSymbolicLink(),'unexpected symlink '+rel);if(ent.isDirectory())walk(path.join(dir,ent.name),rel);else {assert(ent.isFile(),'unexpected non-file '+rel);actualPaths.push(rel);}}}
walk(root);
assert.deepEqual(actualPaths.sort(),expectedFiles.map(e=>e.path).sort(),'published actual all file paths changed');
let servedBytes=0;for(const e of expectedFiles){assert(!path.isAbsolute(e.path)&&!e.path.split('/').includes('..'));const buffer=fs.readFileSync(path.join(root,e.path));assert.equal(buffer.length,e.bytes,'published byte size '+e.path);assert.equal(createHash('sha256').update(buffer).digest('hex'),e.sha256,'published file SHA '+e.path);servedBytes+=buffer.length;}
assert.equal(servedBytes,34513437,'published total bytes differ');
assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('./assets/'+entry),'wrong exact index entry');
fs.mkdirSync(path.dirname(out),{recursive:true});
const report={mode:'controlled native requestAnimationFrame scheduling; actual timestamp/renderer/keyboard and genuine compact multitouch, no direct game state mutation',nativeFrames:[],entry,actualEntrySha,expectedEntrySha,expectedManifestSha,publishedProof:{files:expectedFiles.length,bytes:servedBytes,allPathBytesShaExact:true},uiSelectMethod:'Playwright locator.selectOption; actual DOM change event, no direct simulation mutation (not claimed trusted native select gesture)',checks:[],errors:[],missing:[],remote:[],requests:{},date:new Date().toISOString()};
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.wasm':'application/wasm','.glb':'model/gltf-binary','.webp':'image/webp','.jpg':'image/jpeg','.hdr':'application/octet-stream'};
const server=http.createServer((req,res)=>{
 if(req.url==='/favicon.ico'){res.statusCode=204;res.end();return;}
 if(req.url==='/wrapper.html'){
  res.setHeader('Content-Type','text/html');
  res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;overflow:hidden;width:100%;height:100%}iframe{width:100%;height:100%;border:0;display:block}</style><script>window.messages=[];window.port=null;window.addEventListener("message",e=>{if(e.source===document.getElementById("game-frame")?.contentWindow)messages.push(e.data)});function initialize(){const c=new MessageChannel();port=c.port1;port.onmessage=e=>messages.push(e.data);document.getElementById("game-frame").contentWindow.postMessage({namespace:"opengamehub:bridge:v1",type:"BRIDGE_INIT"},"*",[c.port2])}</script><iframe id="game-frame" sandbox="allow-scripts allow-pointer-lock" src="/index.html" onload="initialize()"></iframe>');
  return;
 }
 const rel=decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/,''),f=path.resolve(root,rel);
 if(!(f===root||f.startsWith(root+'/'))||!fs.existsSync(f)||!fs.statSync(f).isFile()){
  report.missing.push(req.url);res.statusCode=404;res.end();return;
 }
 const size=fs.statSync(f).size;report.requests[rel]=size;
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Cross-Origin-Resource-Policy','cross-origin');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Cache-Control','public, max-age=31536000, immutable');
 res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');
 fs.createReadStream(f).pipe(res);
});
report.pass=false;fs.writeFileSync(out,JSON.stringify(report,null,2));
const persistPartial=setInterval(()=>fs.writeFileSync(out,JSON.stringify(report,null,2)),10000);persistPartial.unref();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const browser=await pw.chromium.launch({...(process.env.OGH_CHROMIUM_EXECUTABLE?{executablePath:process.env.OGH_CHROMIUM_EXECUTABLE}:{}),headless:true,timeout:45000,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
report.browserVersion=browser.version();fs.writeFileSync(out,JSON.stringify(report,null,2));
let ctx;
async function check(frame,label,predicate,timeout=80000) {
 const start=Date.now();let d;
 while(Date.now()-start<timeout){
  d=await frame.evaluate(()=>({...document.querySelector('#game').dataset}));
  if(predicate(d)){report.checks.push({label,pass:true,observed:d});console.log('PASS',label,JSON.stringify(d));fs.writeFileSync(out,JSON.stringify(report,null,2));return d}
  await sleep(200);
 }
 throw Error(label+' timed out: '+JSON.stringify(d));
}
async function click(page,frame,selector) {
 const xy=await frame.evaluate(s=>{const el=document.querySelector(s);if(!el)throw Error('No '+s);el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]},selector);
 await page.mouse.click(xy[0],xy[1]);
}
async function select(frame,selector,value){
 assert.deepEqual(await frame.locator(selector).selectOption(value),[value],'actual select value');
}
async function nativeStep(frame){
 await sleep(275);
 const result=await frame.evaluate(()=>window.__qaNativeStep());
 report.nativeFrames.push(result);
 return result;
}
async function assertState(frame,label,predicate,maxSteps=1){
 for(let i=0;i<=maxSteps;i++){
  const d=await frame.evaluate(()=>({...document.querySelector('#game').dataset}));
  if(predicate(d)){report.checks.push({label,pass:true,observed:d});console.log('PASS',label,JSON.stringify(d));fs.writeFileSync(out,JSON.stringify(report,null,2));return d;}
  if(i===maxSteps)throw Error(label+' not met after bounded native frames: '+JSON.stringify(d));
  await nativeStep(frame);
 }
}
try{
 ctx=await browser.newContext({viewport:{width:390,height:220},screen:{width:390,height:220},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 await ctx.addInitScript(()=>{
   const native=window.requestAnimationFrame.bind(window);
   let nextId=0,queued=new Map();
   // Queue callbacks as the browser normally does. Deliver one requested
   // native animation frame at a time, with its true native timestamp.
   // All callbacks, game integration, actual renderer and input are untouched.
   window.requestAnimationFrame=cb=>{const id=++nextId;queued.set(id,cb);return id;};
   window.cancelAnimationFrame=id=>queued.delete(id);
   window.__qaNativeStep=()=>new Promise(resolve=>native(timestamp=>{
     const callbacks=[...queued.values()];queued.clear();
     for(const callback of callbacks)callback(timestamp);
     resolve({timestamp,callbacks:callbacks.length});
   }));
   window.__qaPending=()=>queued.size;
 });
 await ctx.route('**/*',route=>{const u=route.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==url){report.remote.push(u);return route.abort()}return route.continue()});
 const page=await ctx.newPage();page.setDefaultTimeout(80000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if((m.type()==='error'&&!m.text().includes('focus-without-user-activation'))||/Measured relief unavailable|Geological micro-relief unavailable|Geological macro cover unavailable|Optional rigged alpine crew unavailable/.test(m.text()))report.errors.push(m.text().slice(0,1000))});
 await page.goto(url+'/wrapper.html',{waitUntil:'domcontentloaded',timeout:90000});
 const frame=page.frames().find(f=>f.parentFrame()===page.mainFrame())||await page.waitForEvent('frameattached');await frame.waitForFunction(()=>document.querySelector('#game')&&window.__qaPending()>0,undefined,{timeout:60000,polling:100});
 report.viewport={top:await page.evaluate(()=>({width:innerWidth,height:innerHeight,screen: [screen.width,screen.height],touch:navigator.maxTouchPoints})),frame:await frame.evaluate(()=>({width:innerWidth,height:innerHeight,touch:navigator.maxTouchPoints,coarse:matchMedia('(any-pointer: coarse)').matches}))};
 fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('ACTUAL COMPACT VIEWPORT',JSON.stringify(report.viewport));
 assert.equal(report.viewport.top.width,390);assert.equal(report.viewport.top.height,220);
 assert(report.viewport.top.touch>0);assert.equal(report.viewport.frame.width,390);assert.equal(report.viewport.frame.height,220);assert(report.viewport.frame.touch>0);assert.equal(report.viewport.frame.coarse,true);
 await nativeStep(frame);fs.writeFileSync(out,JSON.stringify(report,null,2));
 await frame.waitForFunction(()=>document.querySelector('#game').dataset.ready==='true'||document.querySelector('#game').dataset.state==='error',undefined,{polling:100,timeout:180000});
 const initial=await frame.evaluate(()=>({dataset:{...document.querySelector('#game').dataset},origin:window.origin,gl:!!document.querySelector('#game-canvas').getContext('webgl2')}));
 assert.equal(initial.dataset.ready,'true');
 report.nativeDriver=await frame.evaluate(()=>{const gl=document.querySelector('#game-canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),version:gl.getParameter(gl.VERSION),glError:gl.getError()};});
 assert.equal(report.nativeDriver.glError,0);assert.equal(initial.origin,'null');assert(initial.gl);assert((await page.evaluate(()=>messages)).some(m=>m.type==='GAME_READY'));
 assert.equal(initial.dataset.roughnessPacked,'8');assert.equal(initial.dataset.roughnessLogicalMipBytesSaved,'22369616');assert(Number.isFinite(Number(initial.dataset.roughnessPackMs)));report.checks.push({label:'actual exact loader packed all eight real RG8 world maps and allocation diagnostic',pass:true,observed:{packed:initial.dataset.roughnessPacked,logicalMipBytesSaved:initial.dataset.roughnessLogicalMipBytesSaved,packMs:initial.dataset.roughnessPackMs}});
 const backing=await frame.evaluate(()=>{const c=document.querySelector('#game-canvas');return {width:c.width,height:c.height,clientWidth:c.clientWidth,clientHeight:c.clientHeight,touch:navigator.maxTouchPoints};});
 assert(backing.width<=390*1.5&&backing.height<=220*1.5);
 report.checks.push({label:'strict opaque actual 390x220 touch-capable viewport, real local WebGL2 and ready bridge',pass:true,observed:{backing,viewport:report.viewport}});fs.writeFileSync(out,JSON.stringify(report,null,2));
 await select(frame,'#fr-menu-quality','low');await assertState(frame,'low preset',d=>d.quality==='low');
 await assertState(frame,'original Standard day sky and single beam',d=>d.profile==='standard'&&d.skyProfile==='standard'&&d.headlightCount==='1',0);
 const options=await frame.evaluate(()=>[...document.querySelector('[data-profile-select]').options].map(o=>o.value));assert.deepEqual(options,['standard','whiteout','nightfall']);report.checks.push({label:'three complete mission choices in actual compact selector',pass:true});
 await select(frame,'[data-profile-select]','nightfall');await assertState(frame,'real Nightfall select actual sky and twin native headlights',d=>d.profile==='nightfall'&&d.skyProfile==='nightfall'&&d.headlightCount==='2'&&d.headlightCookie==='false',1);
 await click(page,frame,'[data-action="start"]');await assertState(frame,'real Nightfall deploy',d=>d.state==='playing'&&d.profile==='nightfall'&&d.headlightCount==='2',1);
 await nativeStep(frame);
 // Real compact mobile touch multi-input and release/cancel: no direct
 // input-state edits; read actual UI aria-pressed and nav transform.
 const cdp=await ctx.newCDPSession(page);
 await frame.evaluate(()=>{window.__qaTouchEvents=[];for(const type of ['pointerdown','pointerup','pointercancel'])document.addEventListener(type,e=>{const control=e.target?.closest?.('[data-control]')?.dataset.control;if(control)window.__qaTouchEvents.push({type:e.type,control,trusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId});},true);});
 const touchPoint=async (name,id)=>{const p=await frame.evaluate(n=>{const el=document.querySelector('[data-control="'+n+'"]'),r=el?.getBoundingClientRect();if(!el||!r||r.width<20||r.height<20||r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight)throw Error('touch button not fully visible '+n);return {x:r.x+r.width/2,y:r.y+r.height/2};},name);return {...p,id};};
 const pressed=async()=>frame.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[data-control]')].map(e=>[e.dataset.control,e.getAttribute('aria-pressed')==='true'])));
 const direction=async()=>frame.evaluate(()=>parseFloat(document.querySelector('.fr-nav-icon').style.transform.replace('rotate(','')));
 const neutral=async()=>Object.values(await pressed()).every(v=>!v);
 const startDir=await direction();assert(Number.isFinite(startDir),'nav direction unavailable');const pedal=await touchPoint('forward',1),steer=await touchPoint('right',2);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pedal,steer]});
 await frame.waitForFunction(()=>['forward','right'].every(n=>document.querySelector('[data-control="'+n+'"]').getAttribute('aria-pressed')==='true'),undefined,{polling:100,timeout:3000});const held=await pressed();assert(held.forward&&held.right);
 const moved=await assertState(frame,'real compact multitouch pedal accelerated rover',d=>Number(d.speed)>=6,7);
 await nativeStep(frame);const afterDir=await direction();assert(Math.abs(Math.atan2(Math.sin(afterDir-startDir),Math.cos(afterDir-startDir)))>.025,'actual touch steering did not change nav heading');
 report.checks.push({label:'actual simultaneous touch steer/pedal changes route direction',pass:true,observed:{startDir,afterDir,held,moved}});fs.writeFileSync(out,JSON.stringify(report,null,2));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await frame.waitForFunction(()=>[...document.querySelectorAll('[data-control]')].every(e=>e.getAttribute('aria-pressed')==='false'),undefined,{polling:100,timeout:3000});assert(await neutral(),'pointercancel left active touch input');
 const cancelEvents=await frame.evaluate(()=>window.__qaTouchEvents);for(const control of ['forward','right'])assert(cancelEvents.some(e=>e.type==='pointercancel'&&e.control===control&&e.trusted&&e.pointerType==='touch'),'trusted touch pointercancel missing '+control);
 report.checks.push({label:'actual trusted touchCancel on both buttons clears all held controls',pass:true,observed:cancelEvents});fs.writeFileSync(out,JSON.stringify(report,null,2));
 const touchBrake=await touchPoint('brake',3);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchBrake]});await frame.waitForFunction(()=>document.querySelector('[data-control="brake"]').getAttribute('aria-pressed')==='true',undefined,{polling:100,timeout:3000});assert((await pressed()).brake);
 await assertState(frame,'real touch brake stops rover',d=>Math.abs(Number(d.speed))<=2,9);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await frame.waitForFunction(()=>[...document.querySelectorAll('[data-control]')].every(e=>e.getAttribute('aria-pressed')==='false'),undefined,{polling:100,timeout:3000});assert(await neutral(),'touchEnd brake remained held');
 const events=await frame.evaluate(()=>window.__qaTouchEvents);assert(events.some(e=>e.type==='pointerup'&&e.control==='brake'&&e.trusted&&e.pointerType==='touch'),'trusted brake pointerup missing');report.checks.push({label:'actual trusted touchEnd returns all pedals neutral',pass:true,observed:events});fs.writeFileSync(out,JSON.stringify(report,null,2));

 await page.keyboard.down('w');
 const accelerated=await assertState(frame,'actual W accelerated with native frames',d=>Number(d.speed)>=10&&Number(d.routeProgress)>.009,10);
 await page.keyboard.up('w');await page.keyboard.down('Space');
 const stopped=await assertState(frame,'actual Space brake full stop threshold',d=>Math.abs(Number(d.speed))<=2,8);await page.keyboard.up('Space');
 await page.keyboard.press('c');await nativeStep(frame);assert.equal(await frame.locator('[data-camera]').textContent(),'HOOD');report.checks.push({label:'actual C selects original hood camera',pass:true});
 await page.keyboard.press('c');await nativeStep(frame);assert.equal(await frame.locator('[data-camera]').textContent(),'CHASE');report.checks.push({label:'actual C restores chase camera',pass:true});fs.writeFileSync(out,JSON.stringify(report,null,2));
 await page.keyboard.press('p');const paused=await assertState(frame,'actual P pause',d=>d.state==='paused',1);
 await nativeStep(frame);await assertState(frame,'paused clock remains frozen after native rendered step',d=>d.state==='paused'&&d.elapsed===paused.elapsed,0);
 await click(page,frame,'[data-screen="paused"] [data-action="resume"]');await assertState(frame,'actual resume',d=>d.state==='playing',1);
 await page.keyboard.press('r');await assertState(frame,'actual recovery cost and preserved objective',d=>Number(d.elapsed)>=Number(paused.elapsed)+7.8&&Number(d.integrity)<=95&&d.checkpoint==='0',2);
 await page.keyboard.press('p');await assertState(frame,'pause before restart',d=>d.state==='paused',1);
 await click(page,frame,'[data-screen="paused"] [data-action="restart"]');await assertState(frame,'actual restart resets mission',d=>d.state==='playing'&&d.checkpoint==='0'&&d.integrity==='100'&&d.crewOnboard==='false',1);
 await page.keyboard.press('p');await assertState(frame,'pause before menu',d=>d.state==='paused',1);
 await click(page,frame,'[data-screen="paused"] [data-action="menu"]');await assertState(frame,'actual return to mission menu',d=>d.state==='menu',1);
 await select(frame,'[data-profile-select]','standard');await assertState(frame,'return to Standard restores original sky and single day beam',d=>d.profile==='standard'&&d.skyProfile==='standard'&&d.headlightCount==='1',1);
 await click(page,frame,'[data-action="start"]');await assertState(frame,'real Standard deploy',d=>d.state==='playing'&&d.profile==='standard'&&d.headlightCount==='1',1);
 await page.keyboard.press('p');await assertState(frame,'pause Standard for profile selection',d=>d.state==='paused',1);
 await click(page,frame,'[data-screen="paused"] [data-action="menu"]');await assertState(frame,'return to profile picker',d=>d.state==='menu',1);
 await select(frame,'[data-profile-select]','whiteout');await assertState(frame,'Whiteout restore original profile and single beam',d=>d.profile==='whiteout'&&d.skyProfile==='whiteout'&&d.headlightCount==='1',1);
 await click(page,frame,'[data-action="start"]');await assertState(frame,'actual Whiteout deploy',d=>d.state==='playing'&&d.profile==='whiteout'&&d.headlightCount==='1',1);await nativeStep(frame);
 assert.equal(report.requests['cinematic/nightfall-environment.hdr'],952192);assert.equal(report.requests['cinematic/nightfall-sky.jpg'],63699);assert.equal(report.requests['world-assets/site/beam_wall_01_diff_1k.jpg'],224751);assert.equal(report.requests['world-assets/site/grey_roof_tiles_02_diff_1k.jpg'],402212);assert.equal(report.requests['premium-assets/race-marshal-lod1.glb'],655812);assert.equal(report.requests['terrain-assets/geology-normal-rg8.bin'],688128);assert.equal(report.requests['terrain-assets/san-juan-relief-r16.bin'],1152000);assert.equal(report.requests['terrain-assets/geology-cover-ba8.bin'],undefined);assert.equal(report.requests['terrain-assets/geology-cover.json'],undefined);
 for(const id of ['snow_02','snow_05','asphalt_snow','rock_face_04','pine_bark','wood_planks','corrugated_metal','facade_concrete']){const file='world-assets/'+id+'-rough.webp';assert.equal(report.requests[file],fs.statSync(path.join(root,file)).size);}
 assert.deepEqual(report.remote,[]);assert.deepEqual(report.missing,[]);assert.deepEqual(report.errors,[]);
 report.checks.push({label:'all eight original local roughness WebP requests and verified unchanged sky/site/rig/terrain, no held BA/cockpit dependencies, no errors or remote',pass:true});report.pass=true;fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('ROUGHNESS RG8 NATIVE COMPACT TOUCH PASS',report.checks.length,'checks',report.nativeFrames.length,'native frames');
}catch(e){report.pass=false;report.failure=e.message;console.log('FOCUSED FAILED',e.message);process.exitCode=1}
finally{clearInterval(persistPartial);fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('REPORT',out,report.pass,report.checks.length,'checks');if(ctx)await ctx.close();await browser.close();server.close();}
