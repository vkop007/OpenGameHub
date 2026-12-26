import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { acquireFrostlineKTX2 } from './shared-ktx2.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {createNightHeadlights} from './nightfall.js';
import {createCabinController} from './cockpit.js';

/**
 * FROSTLINE's field-modified rescue SUV.
 * The coachwork/wheel geometry is Tevy's unbranded Mid-Size SUV v1, CC0 1.0.
 * See vehicle/CREDITS.md for the pinned source and decoder notices. All modifications
 * and effects below are original: paint, clearcoat, alpine livery, a lifted stance,
 * winter tread, real rotating/steering wheel groups, spare, grille protection, rack,
 * working lamps, accumulated road salt and snow spray.
 *
 * +Z forward, ground origin at y=0. Local resources only; no network service or
 * cross-origin login is required. Await ready before displaying the initial view.
 */
const LENGTH = 4.88;
const MODEL_SCALE = LENGTH / 4.65;
const LIFT = 0.128;
const STOCK_RADIUS = 0.355;
const WHEEL_SCALE = 1.20;
const WHEEL_RADIUS = STOCK_RADIUS * WHEEL_SCALE * MODEL_SCALE;
const SOURCE = 'vehicle/rescue-suv.glb';
const EPS = 1e-4;
const damp = THREE.MathUtils.damp;
const clamp = THREE.MathUtils.clamp;

function localAsset(path) {
  const base = import.meta.env?.BASE_URL || './';
  return new URL(base + path, document.baseURI).href;
}

function physical(color, roughness = 0.5, metalness = 0, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness, metalness, envMapIntensity: 1.0, ...extra
  });
}

function weathering(material, yOffset) {
  // Position-based fBm produces vertical grit streaks and salt scatter across
  // actual curved bodywork. Unlike a flat screen effect, the dirt adheres to
  // the metal, varies in roughness, and stays on the vehicle as it turns.
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoadSalt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRoadSalt=position+vec3(0.0,${yOffset.toFixed(5)},0.0);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRoadSalt;
float roadHash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,39.425)))*43758.5453);}
float roadNoise(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(roadHash(i),roadHash(i+vec3(1,0,0)),f.x),
                 mix(roadHash(i+vec3(0,1,0)),roadHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(roadHash(i+vec3(0,0,1)),roadHash(i+vec3(1,0,1)),f.x),
                 mix(roadHash(i+vec3(0,1,1)),roadHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float saltHeight=1.0-smoothstep(0.35,1.04,vRoadSalt.y);
float broadSalt=roadNoise(vRoadSalt*vec3(11.,5.,8.));
float streak=roadNoise(vRoadSalt*vec3(68.,4.,42.));
float grains=smoothstep(0.50,0.80,roadNoise(vRoadSalt*vec3(100.,78.,100.)));
float grit=saltHeight*(0.24+0.44*broadSalt+0.32*streak)*(0.75+grains*0.20);
vec3 roadSalt=mix(vec3(0.095,0.108,0.113),vec3(0.43,0.45,0.43),grains);
diffuseColor.rgb=mix(diffuseColor.rgb,roadSalt,grit*0.40);
diffuseColor.rgb*=0.965+0.065*roadNoise(vRoadSalt*20.0);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,0.76,grit*0.50);`);
  };
  material.customProgramCacheKey = () => 'frostline-road-salt-clearcoat-' + yOffset;
  material.needsUpdate = true;
}

// A rigid equipment batch is combined by material to avoid creating a draw call
// for every individual latch, fastener, rail or LED.
function createKitBatch(parent) {
  const map = new Map();
  function add(g, m, p, rot = [0,0,0]) {
    g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]); g.translate(...p);
    if (g.index) { const old = g; g = old.toNonIndexed(); old.dispose(); }
    g.clearGroups();
    if (!map.has(m)) map.set(m, []);
    map.get(m).push(g);
  }
  function box(w,h,d,p,m,bevel=0.025,rot=[0,0,0]) {
    const r=Math.min(bevel,w/3,h/3,d/3);
    add(r>0.005?new RoundedBoxGeometry(w,h,d,2,r):new THREE.BoxGeometry(w,h,d),m,p,rot);
  }
  function tube(a,b,r,m,n=12) {
    const p=new THREE.Vector3(...a), q=new THREE.Vector3(...b), delta=q.clone().sub(p);
    const g=new THREE.CylinderGeometry(r,r,delta.length(),n);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
    add(g,m,p.add(q).multiplyScalar(0.5).toArray());
  }
  function finish() {
    for (const [m,geos] of map) {
      const g=geos.length===1?geos[0]:mergeGeometries(geos,false);
      if(geos.length>1) for(const p of geos)p.dispose();
      if(!g) continue;
      g.computeBoundingSphere();
      const mesh=new THREE.Mesh(g,m);
      mesh.castShadow = !m.userData.glow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
  return {add,box,tube,finish};
}

function addTreads(roll) {
  // 32 pairs of directional lugs with open channels between. The underlying
  // stock tire's normal map remains intact and the original alloy rim rotates.
  const treadGeo=new THREE.BoxGeometry(0.073,0.016,0.057);
  const rubber=physical(0x232426,0.9,0,{envMapIntensity:0.22});
  const count=32*4;
  const treads=new THREE.InstancedMesh(treadGeo,rubber,count);
  const dummy=new THREE.Object3D();
  const radius=STOCK_RADIUS-0.001;
  let n=0;
  for(let i=0;i<32;i++){
    const a=i*Math.PI*2/32;
    for(let j=0;j<4;j++) {
      const x=(j-1.5)*0.056;
      const phase=a+Math.abs(j-1.5)*0.018;
      dummy.position.set(x,Math.cos(phase)*radius,Math.sin(phase)*radius);
      dummy.rotation.set(phase,(j<2?1:-1)*0.22, (j===0?0.19:j===3?-0.19:0));
      dummy.scale.set(j===0||j===3?0.75:1,1,1);
      dummy.updateMatrix();
      treads.setMatrixAt(n,dummy.matrix);
      const salt=0.91+0.09*Math.sin(i*7.51+j*3.12);
      treads.setColorAt(n,new THREE.Color(salt,salt,salt));
      n++;
    }
  }
  treads.castShadow=true;treads.receiveShadow=true;
  treads.instanceMatrix.needsUpdate=true;
  treads.computeBoundingSphere();
  roll.add(treads);
}

function createCanvasTexture(draw,w,h) {
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');
  if(!ctx) throw new Error('Vehicle decal canvas is unavailable.');
  draw(ctx,w,h);
  const t=new THREE.CanvasTexture(canvas);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  return t;
}

function applyDecals(root,paintMesh) {
  if(!paintMesh) return;
  const sideTexture=createCanvasTexture((c,w,h)=>{
    c.clearRect(0,0,w,h);
    c.fillStyle='#e3e8e6';
    c.beginPath();c.moveTo(28,188);c.lineTo(114,26);c.lineTo(190,188);
    c.lineTo(152,188);c.lineTo(114,100);c.lineTo(68,188);c.closePath();c.fill();
    c.fillRect(25,206,174,6);
    c.fillStyle='#e8ede9';c.font='700 81px Arial, sans-serif';
    c.fillText('FROSTLINE',230,124);
    c.font='600 31px Arial, sans-serif';c.letterSpacing='4px';
    c.fillText('ALPINE SEARCH & RESCUE',237,178);
    c.fillStyle='#ffd49a';c.fillRect(238,198,w-265,4);
  },1024,256);
  const sideMat=physical(0xffffff,0.49,0.07,{map:sideTexture,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,clearcoat:0.24,envMapIntensity:0.8});
  const geoSize=new THREE.Vector3(1.42,0.33,0.36);
  for(const sign of [-1,1]){
    const decal=new THREE.Mesh(new DecalGeometry(paintMesh,new THREE.Vector3(sign*0.93,1.04,-0.11),
      new THREE.Euler(0,sign*Math.PI/2,0),geoSize),sideMat);
    decal.renderOrder=3;root.add(decal);
  }

  const plate=createCanvasTexture((c,w,h)=>{
    c.fillStyle='#d5dbd9';c.fillRect(0,0,w,h);
    c.fillStyle='#202b30';c.fillRect(0,0,w,11);
    c.fillStyle='#1a242a';c.textAlign='center';c.font='bold 54px Arial, sans-serif';c.fillText('SAR  07',w/2,68);
    c.fillStyle='#a54722';c.font='bold 17px Arial, sans-serif';c.fillText('FROSTLINE  •  ALPINE RESCUE',w/2,97);
  },384,120);
  const plateMat=physical(0xffffff,0.5,0.06,{map:plate,polygonOffset:true,polygonOffsetFactor:-2});
  const plateMesh=new THREE.Mesh(new THREE.PlaneGeometry(0.46,0.144),plateMat);
  plateMesh.position.set(-0.47,0.945,-2.445);plateMesh.rotation.y=Math.PI;root.add(plateMesh);

  // Thin alpha-cutoff snow/salt deposits on the cold roof/trailing bonnet.
  const texture=createCanvasTexture((c,w,h)=>{
    const im=c.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=x/w,v=y/h;
      const envelope=Math.exp(-Math.pow((u-.52)*2.3,4)-Math.pow((v-.54)*2.9,4));
      const drift=Math.sin(u*29+v*12)*.13+Math.sin(u*61-v*17)*.11+Math.sin(u*88+v*110)*.06;
      const amount=clamp((envelope+drift-.70)*2.2,0,1);
      const n=(x*73+y*131+((x^y)*17))%41;
      const i=4*(y*w+x);im.data[i]=217+n*.7;im.data[i+1]=225+n*.54;im.data[i+2]=232+n*.45;
      im.data[i+3]=Math.round(amount*195);
    }
    c.putImageData(im,0,0);
  },256,128);
  const snowMat=physical(0xffffff,0.94,0,{
    map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,
    alphaTest:0.09,envMapIntensity:0.28
  });
  for(const [x,y,z,w,d] of [[-.62,1.86,-1.15,.29,1.35],[.61,1.86,-1.25,.28,1.16],[.68,1.23,1.53,.20,.87]]){
    const snow=new THREE.Mesh(new DecalGeometry(paintMesh,new THREE.Vector3(x,y,z),
      new THREE.Euler(-Math.PI/2,0,0),new THREE.Vector3(w,d,.32)),snowMat);
    snow.renderOrder=4;root.add(snow);
  }
}

function addEmergencyKit(root,spare) {
  const rack=physical(0x252b2d,.47,.48,{clearcoat:.13});
  const steel=physical(0x7c888d,.32,.78,{clearcoat:.10});
  const caseMat=physical(0x353d3b,.63,.12);
  const boxLid=physical(0x4d5651,.54,.18);
  const strap=physical(0x26292a,.91,0);
  const amber=physical(0xd4861e,.16,.04,{emissive:0xffa22a,emissiveIntensity:1.3,clearcoat:.72,clearcoatRoughness:.06});
  amber.userData.glow=true;
  const winch=physical(0x59636a,.36,.67);
  const traction=physical(0xad7221,.56,.03);
  const snow=physical(0xc4cbd1,.87,0);
  const boxCase=physical(0x2e373c,.53,.11);
  const kit=createKitBatch(root);
  const {box,tube,add}=kit;

  // Low-profile expedition rails seated on the source model's preexisting roof rails.
  for(const x of [-.64,.64]){
    tube([x,2.01,-1.72],[x,2.01,.01],.035,rack);
    tube([x,2.12,-1.61],[x,2.12,-.10],.032,rack);
    for(const z of [-1.58,-.88,-.16]) tube([x,1.95,z],[x,2.13,z],.024,rack);
  }
  for(const z of [-1.64,-1.21,-.76,-.32,.02]){
    box(1.26,.045,.095,[0,2.01,z],rack,.016);
    for(const x of [-.58,.58]) box(.075,.055,.13,[x,1.97,z],rack,.014);
  }
  // Wide smoked-lens emergency light module and inset LED cells.
  box(.97,.102,.19,[0,2.105,.015],rack,.038);
  box(.92,.052,.182,[0,2.15,.015],physical(0x4c3b27,.2,.1,{clearcoat:.78}),.022);
  for(let n=0;n<8;n++)box(.085,.038,.177,[-.37+n*.106,2.153,.015],amber,.012);
  tube([-.57,2.13,-1.61],[.57,2.13,-1.61],.036,rack);
  // Durable latching rescue kit cases with soft weathered finish and proper straps.
  box(.71,.204,.61,[-.20,2.14,-1.12],caseMat,.047);
  box(.73,.078,.64,[-.20,2.258,-1.12],boxLid,.035);
  for(const x of [-.48,-.13,.10]){
    box(.043,.024,.53,[x,2.303,-1.12],boxCase,.009);
    box(.06,.07,.025,[x,2.17,-1.448],rack,.010);
    box(.043,.036,.01,[x,2.18,-1.466],steel,.006);
  }
  for(const x of [-.41,.035]){
    box(.043,.013,.64,[x,2.313,-1.12],strap,.006);
    box(.043,.243,.012,[x,2.183,-1.45],strap,.004);
  }
  box(.31,.22,.44,[.40,2.14,-1.15],boxCase,.040);
  box(.315,.04,.45,[.4,2.268,-1.15],rack,.017);
  box(.08,.051,.16,[.4,2.298,-1.15],rack,.015);
  // A strapped compact shelter roll & rescue recovery boards on the rail.
  add(new THREE.CylinderGeometry(.122,.122,.76,24),caseMat,[0,2.15,-.48],[0,0,Math.PI/2]);
  for(const x of [-.27,.27])add(new THREE.CylinderGeometry(.126,.126,.052,24),strap,[x,2.15,-.48],[0,0,Math.PI/2]);
  box(.14,.035,.90,[.62,2.14,-.77],traction,.016);
  for(let j=0;j<11;j++)box(.13,.018,.04,[.62,2.166,-1.16+j*.076],traction,.004);
  // Small irregular wind-driven roof snow deposits, flush rather than rounded props.
  for(let j=0;j<13;j++){
    const x=-.55+(j%5)*.25,z=-1.25+Math.sin(j*3.1)*.18;
    box(.10+((j*11)%7)*.012,.007,.03+((j*5)%6)*.009,[x,2.317,z],snow,.002,[0,Math.sin(j)*.34,0]);
  }
  tube([-.58,2.12,-1.52],[-.58,2.57,-1.59],.010,steel,7);
  box(.07,.035,.08,[-.58,2.125,-1.52],rack,.012);

  // Substantial but restrained tubular front protection and skid plate.
  box(1.58,.155,.18,[0,.64,2.43],rack,.045);
  box(1.13,.105,.085,[0,.47,2.42],steel,.023);
  tube([-.77,.69,2.49],[-.68,.97,2.51],.044,rack);
  tube([-.68,.97,2.51],[.68,.97,2.51],.044,rack);
  tube([.68,.97,2.51],[.77,.69,2.49],.044,rack);
  for(const x of [-.37,.37])tube([x,.65,2.48],[x,.97,2.49],.028,rack);
  box(.39,.096,.095,[0,.67,2.54],winch,.022);
  box(.26,.046,.023,[0,.667,2.592],steel,.011);
  for(const x of [-.65,.65]) {
    add(new THREE.TorusGeometry(.049,.012,8,18),steel,[x,.48,2.42],[0,0,0]);
    box(.11,.07,.09,[x,.55,2.4],rack,.015);
  }
  // Underbody and running boards add visual ground clearance, not an oversized lift.
  for(const s of [-1,1]){
    box(.14,.057,1.8,[s*.99,.46,-.03],rack,.023);
    box(.13,.024,1.59,[s*1.00,.42,-.03],steel,.008);
    for(let i=0;i<8;i++)box(.126,.013,.036,[s, .478,-.72+i*.19],rack,.003);
  }
  // Spare carrier and hitch; rear kit contrasts the modern coachwork with field-duty hardware.
  box(1.59,.13,.18,[0,.52,-2.44],rack,.03);
  box(.17,.39,.12,[.36,.77,-2.5],rack,.03);
  box(.39,.21,.08,[.35,1.07,-2.54],rack,.022);
  box(.13,.13,.12,[-.63,.49,-2.5],steel,.015);
  box(.13,.13,.12,[.63,.49,-2.5],steel,.015);
  box(.14,.09,.18,[0,.41,-2.5],rack,.018);
  add(new THREE.SphereGeometry(.048,12,8),steel,[0,.48,-2.59]);
  kit.finish();

  if(spare){
    const carrier=new THREE.Group();
    carrier.position.set(.35,1.08,-2.57);carrier.rotation.y=Math.PI/2;
    carrier.scale.setScalar(WHEEL_SCALE*MODEL_SCALE*.91);
    carrier.add(spare);root.add(carrier);
  }
  return amber;
}

function createSnowSpray(root) {
  // Faint, pooled world-space spray. No per-frame allocations or physics
  // bodies. The car's inverse transform keeps already-emitted particles behind it
  // as it drives; pause/resets do not leave a stale trail.
  const count=56, pos=new Float32Array(count*3), colors=new Float32Array(count*3);
  const lifetimes=new Float32Array(count);
  const pointsWorld=Array.from({length:count},()=>new THREE.Vector3());
  const velocities=Array.from({length:count},()=>new THREE.Vector3());
  for(let i=0;i<count;i++){pos[i*3+1]=-100;colors.set([.88,.92,.96],i*3);}
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3).setUsage(THREE.DynamicDrawUsage));
  const texture=createCanvasTexture((ctx,w,h)=>{
    const g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.48);
    g.addColorStop(0,'rgba(255,255,255,.94)');g.addColorStop(.31,'rgba(255,255,255,.58)');
    g.addColorStop(.72,'rgba(255,255,255,.15)');g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  },32,32);
  const material=new THREE.PointsMaterial({size:.32,map:texture,transparent:true,opacity:.34,
    depthWrite:false,vertexColors:true,sizeAttenuation:true,color:0xffffff});
  const points=new THREE.Points(geometry,material);points.frustumCulled=false;points.renderOrder=1;root.add(points);
  const inv=new THREE.Quaternion(),scratch=new THREE.Vector3(),last=new THREE.Vector3();
  let counter=0,cursor=0,initialized=false;
  return ({speed,dt,offRoad,slip,brake})=>{
    if(!initialized||last.distanceTo(root.position)>8){lifetimes.fill(0);initialized=true;}
    last.copy(root.position);inv.copy(root.quaternion).invert();
    const velocity=Math.abs(speed);
    const rate=velocity>2?(offRoad?18:5)*clamp(velocity/12,.15,1.8)+Math.abs(slip||0)*16+brake*4:0;
    counter+=rate*dt;
    while(counter>=1){
      counter-=1;const i=cursor++%count;const sign=i%2?1:-1;
      const spread=(Math.random()-.5)*.42;
      pointsWorld[i].set(sign*.95+spread,.18,-1.48).applyQuaternion(root.quaternion).add(root.position);
      velocities[i].set(sign*(.65+Math.random()*.8),.54+Math.random()*.8,-.8-Math.random()*1.0).applyQuaternion(root.quaternion);
      lifetimes[i]=.55+Math.random()*.42;
    }
    for(let i=0;i<count;i++){
      const o=i*3;lifetimes[i]-=dt;
      if(lifetimes[i]<=0){pos[o]=0;pos[o+1]=-100;pos[o+2]=0;continue;}
      const v=velocities[i];v.y-=1.0*dt;v.multiplyScalar(Math.exp(-1.8*dt));
      pointsWorld[i].addScaledVector(v,dt);
      scratch.copy(pointsWorld[i]).sub(root.position).applyQuaternion(inv);
      pos[o]=scratch.x;pos[o+1]=scratch.y;pos[o+2]=scratch.z;
      const a=clamp(lifetimes[i]*2.2,0,1);
      colors[o]=.80*a;colors[o+1]=.85*a;colors[o+2]=.90*a;
    }
    geometry.attributes.position.needsUpdate=true;geometry.attributes.color.needsUpdate=true;
  };
}

async function loadCoachwork(root, renderer, wheels, brakeLights) {
  if(!renderer)throw new Error('Frostline requires a WebGL renderer for its local compressed vehicle texture.');
  const compressed=acquireFrostlineKTX2(renderer);
  let gltf;
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(compressed.loader);
    gltf=await loader.loadAsync(localAsset(SOURCE));
  } finally { compressed.release(); }
  const model=gltf.scene;
  model.scale.setScalar(MODEL_SCALE);model.position.y=LIFT;root.add(model);
  let paintMesh=null,paintAlready=false;
  const seen=new Set();
  model.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=true;o.receiveShadow=true;
    const mats=Array.isArray(o.material)?o.material:[o.material];
    for(const m of mats){
      if(!m||seen.has(m))continue;seen.add(m);
      const name=m.name||'';
      if(name==='paint_body'){
        m.color.set(0xa95128);m.metalness=0.36;m.roughness=0.31;
        m.clearcoat=.84;m.clearcoatRoughness=.105;m.envMapIntensity=1.23;
        weathering(m,.9375); paintMesh=o;paintAlready=true;
      }else if(name==='paint'){
        m.color.set(0xa95128);m.metalness=.36;m.roughness=.31;m.clearcoat=.85;m.clearcoatRoughness=.11;
      }else if(name==='glass'){
        // Tinted physical coating: actual environment reflections without
        // an expensive full-screen transmission pass on each frame.
        m.color.set(0x23353b);m.transmission=0;m.metalness=.20;m.roughness=.115;
        m.clearcoat=.92;m.clearcoatRoughness=.052;m.envMapIntensity=1.55;
      }else if(name.includes('light_front')){
        m.emissive.set(0xd3ecff);m.emissiveIntensity=3.35;
      }else if(name.includes('light_rear')){
        m.emissive.set(0xc52e1b);m.emissiveIntensity=.7;brakeLights.push(m);
      }else if(name==='tire'){
        m.roughness=.90;m.color.set(0x25272a);m.envMapIntensity=.22;
        if(m.normalMap)m.normalScale.set(.9,.9);
      }else if(name.includes('rim_paint')){
        m.color.set(0x4b555a);m.roughness=.35;
      }else if(name.includes('rim_machined')){
        m.color.set(0x9ba5aa);m.roughness=.29;
      }
      for(const k of ['map','normalMap','aoMap','roughnessMap'])if(m[k])m[k].anisotropy=4;
      m.needsUpdate=true;
    }
  });
  if(!paintAlready)throw new Error('Rescue SUV model did not contain editable coachwork.');
  for(const name of ['glass_rear','glass_side_L','glass_side_R','glass_windshield']){
    model.getObjectByName(name)?.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  }

  let spare=null;
  for(const label of ['FL','FR','RL','RR']){
    const wheel=model.getObjectByName('wheel_'+label);
    if(!wheel)throw new Error('Rescue SUV wheel missing: '+label);
    const parent=wheel.parent, pos=wheel.position.clone(), sign=Math.sign(pos.x);
    const pivot=new THREE.Group(),roll=new THREE.Group();
    pivot.position.copy(pos);pivot.position.x*=1.075;
    pivot.position.y=STOCK_RADIUS*WHEEL_SCALE-LIFT/MODEL_SCALE;
    pivot.add(roll);parent.add(pivot);
    roll.scale.set(1.10,WHEEL_SCALE,WHEEL_SCALE);
    wheel.position.set(0,0,0);roll.add(wheel);
    addTreads(roll);
    wheels.push({pivot,roll,baseY:pivot.position.y,front:label[0]==='F',phase:label[1]==='L'?0:1.9});
    // Reposition source-calipers radially to match the enlarged wheel, never spin
    // the brakes along with the rim.
    const caliper=model.getObjectByName('caliper_'+label);
    if(caliper){
      const offset=caliper.position.clone().sub(pos);
      caliper.position.copy(pivot.position).add(new THREE.Vector3(offset.x*1.10,offset.y*WHEEL_SCALE,offset.z*WHEEL_SCALE));
      const cp=new THREE.Group();cp.position.copy(pivot.position);parent.add(cp);
      caliper.position.sub(cp.position);cp.add(caliper);
      wheels[wheels.length-1].caliperPivot=cp;
      caliper.scale.multiplyScalar(1.10);
    }
    if(label==='FL'){
      spare=new THREE.Group();
      spare.add(wheel.clone(true));addTreads(spare);
    }
  }
  model.updateMatrixWorld(true);root.updateMatrixWorld(true);
  applyDecals(root,paintMesh);
  const amber=addEmergencyKit(root,spare);

  const beam=new THREE.SpotLight(0xc9e2ff,78,34,.37,.55,2);
  beam.position.set(0,.95,2.30);beam.target.position.set(0,.0,18);
  root.add(beam,beam.target);
  return {amber,beam,model};
}

export function createVehicle({renderer}={}) {
  const root=new THREE.Group();root.name='Frostline / SAR 07';
  root.userData.cabinHeight=1.91;
  root.userData.roofHeight=2.36;
  root.userData.length=5.32;
  root.userData.width=2.27;
  root.userData.wheelRadius=WHEEL_RADIUS;
  const wheels=[],brakeLights=[];
  let amber=null,beam=null,coachwork=null,nightHeadlights=null,cabin=null,emitSpray=()=>{};
  let angle=0,steering=0,brakeGlow=.7;
  const ready=loadCoachwork(root,renderer,wheels,brakeLights).then(kit=>{
    amber=kit.amber;beam=kit.beam;coachwork=kit.model;nightHeadlights=createNightHeadlights(root,beam);try{const sourceCabin=createCabinController(root,coachwork);if(sourceCabin.available&&sourceCabin.stats().instruments?.sourceGeometry===true)cabin=sourceCabin;}catch{/* Optional camera must never block required coachwork. */}emitSpray=createSnowSpray(root);return root;
  });
  function update({speed=0,steer=0,dt=0,throttle=0,brake=0,time=0,offRoad=false,slip=0,acceleration=0}={}) {
    const step=clamp(Number.isFinite(dt)?dt:0,0,.1), v=Number.isFinite(speed)?speed:0;
    angle=(angle+v*step/WHEEL_RADIUS)%(Math.PI*2);
    const steeringTarget=clamp(Number.isFinite(steer)?steer:0,-1,1)*(.48-.13*clamp(Math.abs(v)/24,0,1));
    steering=damp(steering,steeringTarget,10,step);cabin?.setWheel(steering);
    const travel=clamp(Math.abs(v)*.001+Number(offRoad)*.018,0,.04);
    for(const {pivot,roll,baseY,front,caliperPivot,phase} of wheels){
      pivot.rotation.y=front?steering:0;
      const jounce=Math.sin(time*(offRoad?18:8)+phase+(front?.8:3.2))*travel;
      pivot.position.y=baseY+jounce;
      roll.rotation.x=angle;
      if(caliperPivot){caliperPivot.rotation.y=pivot.rotation.y;caliperPivot.position.y=pivot.position.y;}
    }
    brakeGlow=damp(brakeGlow,.7+clamp(Math.abs(brake),0,1)*3.2+(v<-1?.3:0),13,step);
    for(const m of brakeLights)m.emissiveIntensity=brakeGlow;
    if(amber)amber.emissiveIntensity=1.25+.45*Math.sin(time*2.0);
    emitSpray({speed:v,dt:step,offRoad,slip,brake:clamp(brake,0,1)});
  }
  // Reuse the exact credited PBR source coachwork for stationary service
  // traffic near rescue landmarks. No second network asset or texture copy,
  // no active-player decals/lights/snow-particle objects. Paint variants use
  // one cloned material per authored paint slot, sharing original maps.
  function createSupportVehicle({paint=0x848d87,stranded=false}={}) {
    if(!coachwork)return null;
    const group=new THREE.Group();group.name=stranded?'Stranded alpine service SUV':'Rescue support SUV';
    const model=coachwork.clone(true),materials=new Map();
    model.traverse(o=>{
      if(!o.isMesh)return;
      const recolor=m=>{
        if(!m)return m;
        const isPaint=['paint_body','paint'].includes(m.name),isLamp=m.name?.includes('light_front')||m.name?.includes('light_rear');
        if(!isPaint&&!isLamp)return m;
        if(!materials.has(m)){
          const copy=m.clone();
          if(isPaint){copy.color.set(paint);copy.roughness=.37;copy.clearcoat=.64;copy.clearcoatRoughness=.18;if(m.name==='paint_body')weathering(copy,.96);}
          else copy.emissiveIntensity=m.name.includes('light_front')?.12:.42;
          materials.set(m,copy);
        }
        return materials.get(m);
      };
      o.material=Array.isArray(o.material)?o.material.map(recolor):recolor(o.material);
      const sourceMaterials=Array.isArray(o.material)?o.material:[o.material];
      // Give the real coachwork one physically consistent local sun shadow,
      // without submitting every accessory/wheel detail into the shadow pass.
      o.castShadow=sourceMaterials.some(m=>m?.name==='paint_body');o.receiveShadow=true;
    });
    group.add(model);
    // A simple amber safety beacon and dirty utility roof rails distinguish
    // these road-service SUVs from the player's orange field rescue rover.
    const steel=physical(0x333b40,.62,.48),lamp=new THREE.MeshStandardMaterial({color:0xffa633,emissive:0xffa633,emissiveIntensity:1.65,roughness:.32});
    group.updateMatrixWorld(true);const roofY=new THREE.Box3().setFromObject(model).max.y;
    const rack=new THREE.Mesh(new THREE.BoxGeometry(1.28,.065,1.22),steel);rack.position.set(0,roofY+.065,-.15);group.add(rack);
    for(const x of [-.47,.47])for(const z of [-.58,.29]){const mount=new THREE.Mesh(new RoundedBoxGeometry(.13,.10,.16,2,.025),steel);mount.position.set(x,roofY+.012,z);group.add(mount);}
    const beacon=new THREE.Mesh(new RoundedBoxGeometry(.78,.14,.24,2,.035),lamp);beacon.position.set(0,roofY+.16,.37);group.add(beacon);
    const crossbar=new THREE.Mesh(new THREE.BoxGeometry(1.25,.06,.06),steel);crossbar.position.set(0,roofY+.108,.32);group.add(crossbar);
    return group;
  }
  return {root,ready,update,createSupportVehicle,setMissionProfile:id=>nightHeadlights?.setProfile(id),setGraphicsQuality:tier=>nightHeadlights?.setQuality(tier),nightHeadlightStats:()=>nightHeadlights?.stats()??null,
    setCabinView:value=>cabin?.setActive(value)??false,updateCabinDisplay:state=>cabin?.updateDisplay(state),cabinPose:(eye,look,state)=>cabin?.pose(eye,look,state),cabinStats:()=>cabin?.stats()??{available:false},get cabinAvailable(){return !!cabin?.available;},get headlight(){return beam;}};
}
