import * as THREE from 'three';

// Driver-eye anchor was chosen from the exact embedded SUV's physical bounds:
// windshield lower/upper Y1.336/1.797, seat maxY1.514 and wheel pivot
// (.388,1.251,.173) after model scale/lift; +Z forward, +X driver side.
// Actual first rendered frame had a broad orange cabin backface and no
// instrument sightline. Exact source-ray screening moves the eye back 16cm
// and inboard 6.8cm, with four-degree aim: 27/81 clear world rays, eight
// source screen rays and eight wheel rays, while retaining central road.
// A real scene camera, never a textured overlay of a dashboard.
export const CABIN_EYE = Object.freeze([.32,1.60,-.31]);
export const CABIN_FOV=72;
export const CABIN_NEAR=.095;
export const EXTERIOR_NEAR=.42;

export function cabinPose(root,eye,look,{steer=0,speed=0}={}){
 const turn=THREE.MathUtils.clamp(Number.isFinite(steer)?steer:0,-1,1),v=THREE.MathUtils.clamp(Math.abs(speed||0)/28,0,1);
 // Small driver gaze lead; no eye movement through the seat/roof/door.
 eye.set(...CABIN_EYE);look.set(CABIN_EYE[0]+turn*.65,CABIN_EYE[1]-1.52-v*.03,22);
 root.updateWorldMatrix(true,false);eye.applyMatrix4(root.matrixWorld);look.applyMatrix4(root.matrixWorld);
 return {eye,look};
}

function selectGlass(model) {
 const result=[];
 for(const name of ['glass_windshield','glass_side_L','glass_side_R','glass_rear']){
  const group=model.getObjectByName(name);
  group?.traverse(mesh=>{if(!mesh.isMesh)return;const original=mesh.material,mats=Array.isArray(original)?original:[original];if(mats.some(m=>m?.name==='glass'))result.push({mesh,original,mats});});
 }
 return result;
}

// Actual source screen primitive comprises four narrow vent slots plus
// two real dashboard display surfaces. Bounds are in the scaled player
// model frame, obtained from the original normalized GLB position data.
// Reuse that geometry, assign projected UVs only to the player mesh;
// no fabricated plane in front of the camera.
const PANEL_FIELD=Object.freeze({minX:-.66,maxX:.66,minY:1.15,maxY:1.35});
const CLUSTER=Object.freeze({minX:.2193,maxX:.5184,minY:1.2496,maxY:1.3361});
const CONSOLE=Object.freeze({minX:-.1594,maxX:.1594,minY:1.1634,maxY:1.3489});
export function panelUv(x,y,target=new THREE.Vector2()){
 // Looking forward (+Z), screen-right is local -X. Mirror the projection
 // itself rather than drawing reversed glyphs on the actual source mesh.
 return target.set((PANEL_FIELD.maxX-x)/(PANEL_FIELD.maxX-PANEL_FIELD.minX),(y-PANEL_FIELD.minY)/(PANEL_FIELD.maxY-PANEL_FIELD.minY));
}
function createInstrumentDisplay(root,interior){
 if(typeof document==='undefined'||!interior)return null;
 let screen=null;interior.traverse(o=>{if(o.isMesh&&!Array.isArray(o.material)&&o.material?.name==='screen')screen=o;});
 if(!screen)return null;
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160;
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
 const displayMaterial=new THREE.MeshStandardMaterial({color:0x050607,roughness:.46,metalness:.08,emissive:0xffffff,emissiveIntensity:1.08,emissiveMap:map,side:THREE.DoubleSide});
 displayMaterial.name='SAR 07 active source instrument screen';
 const oldGeometry=screen.geometry,oldMaterial=screen.material,geometry=oldGeometry.clone(),positions=geometry.getAttribute('position'),uv=new Float32Array(positions.count*2),p=new THREE.Vector3(),t=new THREE.Vector2();
 root.updateWorldMatrix(true,false);screen.updateWorldMatrix(true,false);
 const inverse=root.matrixWorld.clone().invert().multiply(screen.matrixWorld);
 for(let i=0;i<positions.count;i++){p.fromBufferAttribute(positions,i).applyMatrix4(inverse);panelUv(p.x,p.y,t);uv[i*2]=t.x;uv[i*2+1]=t.y;}
 geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 let active=false,last='';
 const x=u=>panelUv(u,PANEL_FIELD.minY).x*canvas.width,y=u=>(1-panelUv(PANEL_FIELD.minX,u).y)*canvas.height;
 function drawRect(b,cb){
  const ox=x(b.maxX),oy=y(b.maxY),w=x(b.minX)-ox,h=y(b.minY)-oy;ctx.save();ctx.beginPath();ctx.rect(ox+2,oy+2,w-4,h-4);ctx.clip();ctx.translate(ox,oy);ctx.fillStyle='#09151b';ctx.fillRect(0,0,w,h);cb(w,h);ctx.restore();
 }
 function text(label,x,y,size,color='#d9edf5',align='left',weight=600,family='system-ui, sans-serif'){
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.font=weight+' '+size+'px '+family;ctx.fillText(label,x,y);
 }
 function draw(state={}){
  if(!active)return;
  const signedKmh=Math.round((state.speed||0)*3.6),speed=Math.abs(signedKmh),gear=signedKmh<-.5?'R':signedKmh>.5?'D':'N';
  const checkpoint=Math.min(6,(state.checkpoint||0)+1),integrity=Math.max(0,Math.min(100,Math.round(state.integrity??100))),weather=state.profile==='whiteout'?'WHITEOUT':state.profile==='nightfall'?'NIGHTFALL':'ALPINE';
  const sig=[speed,gear,checkpoint,integrity,weather].join('/');
  if(sig===last)return;last=sig;
  ctx.fillStyle='#010203';ctx.fillRect(0,0,canvas.width,canvas.height);
  drawRect(CLUSTER,(w,h)=>{
   // The mounted cluster's middle is occluded by the real hub.
   // Keep speed/units/gear in its upper-right visible column; the
   // existing wheel and camera remain physically unchanged.
   ctx.fillStyle='#12262f';ctx.fillRect(0,0,w,h);ctx.fillStyle='#49bad8';ctx.fillRect(199,59,Math.max(2,24*Math.min(1,speed/100)),2);
   text(weather,86,7,8,'#8eafbd','center');text(String(speed),211,19,18,'#f0f7f8','center',700,'ui-monospace, monospace');text('km/h',211,35,7,'#9fb9c4','center');text(gear,211,50,12,'#7cdcf1','center',700);
  });
  drawRect(CONSOLE,(w,h)=>{
   const phases=['RELAY CONTACT','CREW PICKUP','SUPPLY CACHE','ICE PASS','RIDGE RELAY','RESCUE BASE'];
   // Keep informative rows above the actual captured viewport cut
   // and left of the existing HUD overlap. Lower source glass remains
   // physically modeled dark trim, not a separate on-screen overlay.
   ctx.fillStyle='#0c2027';ctx.fillRect(0,0,w,h);ctx.fillStyle='#39d0cd';ctx.fillRect(7,7,4,58);
   text('SAR 07 / DISPATCH',16,10,10,'#8bcbd6');text(phases[checkpoint-1]||'MISSION',16,24,12,'#e4f5f8');text('CHECKPOINT '+checkpoint+' / 6',16,38,10,'#9bb6c4');
   text('CONDITION',16,50,10,'#7fa7b5');text(integrity+'%',132,50,14,'#d7eef4','right',700);ctx.fillStyle='#233d48';ctx.fillRect(16,63,116,3);ctx.fillStyle=integrity<40?'#ff9464':'#65d1c8';ctx.fillRect(16,63,116*integrity/100,3);
  });
  map.needsUpdate=true;
 }
 function setActive(value){if(active===value)return;active=value;screen.material=active?displayMaterial:oldMaterial;screen.geometry=active?geometry:oldGeometry;if(active){last='';draw();}}
 return {setActive,draw,stats:()=>({active,width:canvas.width,height:canvas.height,sourceGeometry:true})};
}

// Preserve source body geometry and front-facing exterior coachwork.
// Only inward-facing (actual backface) paint receives a matte charcoal cabin
// liner treatment when the driver is inside; support clones and chase/hood
// retain their original exact material references.
function createTrimMaterial(original,kind){
 const material=original.clone(),previous=original.onBeforeCompile,oldKey=original.customProgramCacheKey();
 if(kind!=='body'){
  material.color.setHex(kind==='leather'?0x333a40:0x30383c);
  material.roughness=.79;material.metalness=.02;
 }
 material.name=original.name+' / cockpit liner';
 material.onBeforeCompile=(shader,renderer)=>{
  previous.call(original,shader,renderer);
  if(kind==='body'){
   shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
     #include <metalnessmap_fragment>
     if(!gl_FrontFacing){
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.040,.046),.94);
       roughnessFactor=.83;metalnessFactor=.015;
     }`).replace('#include <lights_physical_fragment>',`
       #include <lights_physical_fragment>
       #ifdef USE_CLEARCOAT
         if(!gl_FrontFacing){material.clearcoat=.025;material.clearcoatRoughness=.84;}
       #endif
     `);
  }else{
   // Derivative-faded subtle material-origin grain on the actual existing
   // source cabin surfaces. No extra texture read and no fake geometry.
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 cabinGrainPos;').replace('#include <begin_vertex>','#include <begin_vertex>\ncabinGrainPos=position;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
     #include <common>
     varying vec3 cabinGrainPos;
     float cabinHash(vec3 p){return fract(sin(dot(p,vec3(17.13,81.73,34.51)))*43758.5453);}
   `).replace('#include <metalnessmap_fragment>',`
     #include <metalnessmap_fragment>
     float cabinG=cabinHash(floor(cabinGrainPos*185.));
     float cabinFade=1.-smoothstep(.003,.012,max(length(dFdx(cabinGrainPos)),length(dFdy(cabinGrainPos))));
     diffuseColor.rgb*=mix(1.,.93+.14*cabinG,cabinFade);
     roughnessFactor=clamp(roughnessFactor+(cabinG-.5)*cabinFade*.08,.70,.90);
   `);
  }
 };
 material.customProgramCacheKey=()=>oldKey+'/player-cabin-liner-'+kind;
 material.needsUpdate=true;return material;
}
function selectCabinTrim(model){
 const entries=[],replacement=new Map(),seen=new Set();
 for(const groupName of ['body','interior','steering_wheel']){
  model.getObjectByName(groupName)?.traverse(mesh=>{
   if(!mesh.isMesh||seen.has(mesh))return;seen.add(mesh);
   const original=mesh.material,mats=Array.isArray(original)?original:[original];
   const inside=mats.map(m=>{
     if(!m)return m;const kind=m.name==='paint_body'&&groupName==='body'?'body':groupName!=='body'&&m.name==='leather'?'leather':groupName!=='body'&&m.name==='interior'?'interior':null;
     if(!kind)return m;if(!replacement.has(m))replacement.set(m,createTrimMaterial(m,kind));return replacement.get(m);
   });
   if(inside.some((m,i)=>m!==mats[i]))entries.push({mesh,original,interior:Array.isArray(original)?inside:inside[0]});
  });
 }
 return entries;
}

/** Player's actual source cabin. Restore exact exterior materials on exit.
 * Shared support SUV clones remain on the original opaque exterior glass.
 * Thin, double sided tinted solid-surface glass: no transmission/refraction
 * render target, no full-screen effect. Source windshield trim untouched. */
export function createCabinController(root,model){
 const glass=selectGlass(model),wheel=model.getObjectByName('steering_wheel'),interior=model.getObjectByName('interior');
 const available=!!(glass.length&&wheel&&interior),instruments=available?createInstrumentDisplay(root,interior):null,trim=available?selectCabinTrim(model):[],baseWheel=wheel?.quaternion.clone(),spinQ=new THREE.Quaternion(),axis=new THREE.Vector3(0,0,1);
 const windshield=new THREE.MeshBasicMaterial({color:0xb8d5df,transparent:true,opacity:.035,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false});
 windshield.name='Frostline cabin clear glass';
 let active=false,wheelAngle=0;
 const makeGlass=mats=>mats.map(m=>m?.name==='glass'?windshield:m);
 for(const entry of glass){const cabin=makeGlass(entry.mats);entry.interior=Array.isArray(entry.original)?cabin:cabin[0];}
 function setActive(value){const next=available&&!!value;if(next===active)return active;active=next;for(const {mesh,original,interior} of [...glass,...trim])mesh.material=active?interior:original;instruments?.setActive(active);applyWheel();return active;}
 function applyWheel(){if(!wheel)return;spinQ.setFromAxisAngle(axis,active?wheelAngle*4.7:0);wheel.quaternion.copy(baseWheel).multiply(spinQ);}
 function setWheel(angle){wheelAngle=THREE.MathUtils.clamp(Number.isFinite(angle)?angle:0,-.60,.60);if(active)applyWheel();}
 return {available,setActive,setWheel,updateDisplay:state=>instruments?.draw(state),pose:(eye,look,values)=>cabinPose(root,eye,look,values),stats:()=>({available,active,glassMeshes:glass.length,wheel:!!wheel,interior:!!interior,trimMeshes:trim.length,trimActive:active&&trim.length>0,instruments:instruments?.stats()??null})};
}
