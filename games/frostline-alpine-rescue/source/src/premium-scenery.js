import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { acquireFrostlineKTX2 } from './shared-ktx2.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { CREW_SCOUT,prepareCrewScout,disposeCrewScoutSource } from './crew-scout.js';

const FILES={boulder:'boulder_01-lods.glb',cliff:'rock_face_01-lods.glb',barrier:'concrete_road_barrier_02-lods.glb',medical:'medical_box.glb',utility:'utility_box_01.glb'};
function url(file){return new URL((import.meta.env?.BASE_URL||'./')+'premium-assets/'+file,document.baseURI).href;}

/** All models are local CC0 Poly Haven assets, with explicit credits and
 * one shared PBR texture set per packed two-LOD model. */
export async function loadPremiumAssets(renderer=null){
  const loader=new GLTFLoader(),assets={};
  const compact=typeof matchMedia==='function'&&(matchMedia('(pointer: coarse)').matches||Math.min(screen.width,screen.height)<460);
  function reduceMobileTextures(root){
    if(!compact)return;const sources=new Set();
    root.traverse(o=>{if(!o.isMesh)return;for(const material of Array.isArray(o.material)?o.material:[o.material])for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap']){
      const texture=material?.[key],source=texture?.source,image=texture?.image;
      if(!source||sources.has(source)||!image||Math.max(image.width,image.height)<=512)continue;sources.add(source);
      const c=document.createElement('canvas'),r=512/Math.max(image.width,image.height);c.width=Math.round(image.width*r);c.height=Math.round(image.height*r);const ctx=c.getContext('2d');if(!ctx)continue;
      ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,c.width,c.height);texture.image=c;texture.needsUpdate=true;
    }});
  }
  // Acquire alongside the rover, before waiting for ordinary static props,
  // so even a fast rover shares the same one-worker boot transcoder.
  const compressed=renderer?acquireFrostlineKTX2(renderer):null;
  try {
    await Promise.all(Object.entries(FILES).map(async ([key,file])=>{
      try{assets[key]=(await loader.loadAsync(url(file))).scene;reduceMobileTextures(assets[key]);}
      catch(error){console.warn('Optional alpine detail unavailable:',key,error?.message||error);assets[key]=null;}
    }));
    if(compressed){
      const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(compressed.loader);
      const names=[['hiker','hiker-lod1.glb'],['marshal','race-marshal-lod1.glb'],['snowmobile',CREW_SCOUT.file]];
      await Promise.all(names.map(async ([key,file])=>{try{const gltf=await loader.loadAsync(url(file));if(key==='snowmobile'){const prepared=prepareCrewScout(gltf);disposeCrewScoutSource(gltf.scene,!!prepared);assets[key]=prepared;if(!prepared)console.warn('Optional stranded scout snowmobile unavailable: source validation');}else assets[key]={scene:gltf.scene,animations:gltf.animations};}catch(error){console.warn(key==='snowmobile'?'Optional stranded scout snowmobile unavailable:':'Optional rigged alpine crew unavailable:',key,error?.message||error);assets[key]=null;}}));
    }
    return assets;
  } finally { compressed?.release(); }
}

function oneMesh(root){let result=null;root?.traverse(o=>{if(!result&&o.isMesh)result=o;});return result;}
function bounds(geo){if(!geo.boundingBox)geo.computeBoundingBox();return geo.boundingBox.clone();}

/** Align packed LOD meshes to the same physical bounds so a swap doesn't jump.
 * Boulder matches the existing procedural placement envelope; other assets
 * keep real proportions and origin. */
export function getScannedLods(root,{normalize=false}={}){
  const hero=oneMesh(root?.getObjectByName('hero')),medium=oneMesh(root?.getObjectByName('medium'));
  if(!hero||!medium)return null;
  const g0=hero.geometry.clone(),g1=medium.geometry.clone(),bbox=bounds(g0),center=bbox.getCenter(new THREE.Vector3()),size=bbox.getSize(new THREE.Vector3());
  if(normalize){
    for(const g of [g0,g1]){g.translate(-center.x,-center.y,-center.z);g.scale(2/Math.max(size.x,.005),2/Math.max(size.y,.005),2/Math.max(size.z,.005));g.computeBoundingBox();g.computeBoundingSphere();}
  }
  return {hero:g0,medium:g1,material:hero.material.clone(),bbox,size,center};
}

/** Photographic stone plus physical-looking settled snow on upward slopes.
 * World-space normals (incl. instancing transforms), local texture/scene sky
 * only; no screen pass. Preserve source normal detail on exposed faces. */
export function snowCoatedStone(material,snowMap,{amount=1,cool=.72}={}){
  material.side=THREE.DoubleSide;material.roughness=1;material.metalness=0;
  material.name='Scanned alpine granite with settled snow';
  material.customProgramCacheKey=()=> 'frostline-scan-snow-v1/'+amount+'/'+cool;
  material.onBeforeCompile=shader=>{
    shader.uniforms.scanSnowMap={value:snowMap};shader.uniforms.scanSnowAmount={value:amount};shader.uniforms.scanCool={value:cool};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 scanWorldNormal;
      varying vec3 scanWorldPos;`).replace('#include <defaultnormal_vertex>',`#include <defaultnormal_vertex>
      scanWorldNormal=normalize(inverseTransformDirection(transformedNormal,viewMatrix));`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vec4 scanWP=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
      scanWP=instanceMatrix*scanWP;
      #endif
      scanWorldPos=(modelMatrix*scanWP).xyz;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D scanSnowMap;uniform float scanSnowAmount;uniform float scanCool;
      varying vec3 scanWorldNormal;varying vec3 scanWorldPos;
      float scanHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,73.9)))*43758.5453);}
      float scanNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(scanHash(i),scanHash(i+vec3(1,0,0)),f.x),mix(scanHash(i+vec3(0,1,0)),scanHash(i+vec3(1,1,0)),f.x),f.y),
        mix(mix(scanHash(i+vec3(0,0,1)),scanHash(i+vec3(1,0,1)),f.x),mix(scanHash(i+vec3(0,1,1)),scanHash(i+vec3(1,1,1)),f.x),f.y),f.z);
      }`).replace('#include <map_fragment>',`#include <map_fragment>
      vec3 scanN=normalize(scanWorldNormal);
      float snowNoise=.68*scanNoise(scanWorldPos*.48)+.32*scanNoise(scanWorldPos*2.1);
      float scanCap=smoothstep(.28,.77,scanN.y+(snowNoise-.47)*.65)*scanSnowAmount;
      vec3 stoneTint=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))),scanCool)*vec3(.78,.86,.94);
      vec3 snowTint=texture2D(scanSnowMap,scanWorldPos.xz*.23).rgb*vec3(.88,.94,1.);
      diffuseColor.rgb=mix(stoneTint,snowTint,clamp(scanCap,0.,.96));`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.98,clamp(scanCap,0.,1.));`).replace('#include <normal_fragment_maps>',`vec3 scanBaseNormal=normal;
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,scanBaseNormal,clamp(scanCap*.68,0.,.8)));`);
  };
  return material;
}

/** Merge static multi-part prop in its source scene coordinates, preserving
 * authored UVs and physical textures. No new materials/textures per clone. */
export function staticProp(root){
  if(!root)return null;root.updateMatrixWorld(true);const geos=[],mats=new Set();
  root.traverse(o=>{if(o.isMesh&&!Array.isArray(o.material)){geos.push(o.geometry.clone().applyMatrix4(o.matrixWorld));mats.add(o.material)}});
  if(!geos.length||mats.size!==1){geos.forEach(g=>g.dispose());return null;}
  const geo=geos.length===1?geos[0]:mergeGeometries(geos,false);
  if(geos.length>1)geos.forEach(g=>g.dispose());if(!geo)return null;
  geo.computeBoundingBox();geo.computeBoundingSphere();return {geometry:geo,material:[...mats][0],size:geo.boundingBox.getSize(new THREE.Vector3()),center:geo.boundingBox.getCenter(new THREE.Vector3()),minY:geo.boundingBox.min.y};
}

export function detailMesh(prop,{name='',x=0,y=0,z=0,scale=1,angle=0,shadow=true}={}){
  if(!prop)return null;const mesh=new THREE.Mesh(prop.geometry,prop.material);mesh.name=name;mesh.scale.setScalar(scale);mesh.rotation.y=angle;
  mesh.position.set(x,y-prop.minY*scale,z);mesh.castShadow=shadow;mesh.receiveShadow=true;return mesh;
}

/** Selected roadside rocks: at most one representative per 85m along each
 * shoulder, existing placement footprint unchanged. Don't turn the entire
 * procedural rock scatter into expensive photographic meshes. */
export function chooseHeroRocks(rocks,road,sectorSize=85){
  const candidates=new Map();
  for(const rock of rocks){
    const near=road.nearest(rock.x,rock.z);
    const radius=Math.max(rock.sx,rock.sz);if(near.distance<13||near.distance>38||radius<1.35)continue;
    const p=road.route[Math.min(road.route.length-1,Math.max(0,Math.round(near.progress/road.distances.at(-1)*(road.route.length-1))))];
    const side=rock.x>=p.x?1:-1,sector=Math.floor(near.progress/sectorSize)+':'+side;
    // Prefer a large visible silhouette on the close shoulder over tiny
    // stones or distant mountains. Deterministic, stable selection.
    const score=radius*1.6-near.distance*.08;
    if(!candidates.has(sector)||candidates.get(sector).score<score)candidates.set(sector,{rock,score,near});
  }
  return new Set([...candidates.values()].map(x=>x.rock));
}

/** Keep close landmark detail local: selected models swap into the existing
 * scene only where they are useful. The fallback and detail never draw at
 * the same time. Hysteresis keeps a distant landmark from flickering. */
export function createDetailController(){
  let enabled=true,quality='medium',camera=null;const entries=[],protectedRoots=[];
  const pos=new THREE.Vector3();
  function register({root,legacy=null,detail,lods=null,distance={low:42,medium:115,high:175},shadow=false,animate=null,facing=false}){
    if(!detail)return;
    entries.push({root,legacy,detail,lods,distance,shadow,animate,facing,active:false,tier:'medium'});
    if(legacy)protectedRoots.push(legacy);protectedRoots.push(detail);
    detail.visible=false;if(legacy)legacy.visible=true;
  }
  function update(nextCamera=camera,nextQuality=quality,dt=0){
    if(nextCamera)camera=nextCamera;quality=nextQuality;
    for(const e of entries){
      e.root.getWorldPosition(pos);const d=camera?Math.hypot(pos.x-camera.x,pos.z-camera.z):Infinity;
      const limit=e.distance[quality]??e.distance.medium;
      const facingDot=e.facing&&camera?((camera.x-pos.x)*Math.sin(e.root.rotation.y)+(camera.z-pos.z)*Math.cos(e.root.rotation.y))/Math.max(.01,d):1;
      const active=enabled&&d<limit+(e.active?10:0)&&facingDot>(e.active?-.25:-.05);
      e.active=active;e.detail.visible=active;if(e.legacy)e.legacy.visible=!active;
      if(active&&dt>0&&e.animate){let visible=true;for(let o=e.root;o;o=o.parent)if(!o.visible){visible=false;break;}if(visible)e.animate(Math.min(dt,.1));}
      if(e.lods){
        const heroDistance=quality==='high'?105:quality==='medium'?75:0;
        const tier=active&&heroDistance>0&&d<heroDistance+(e.tier==='hero'?8:0)?'hero':'medium';
        if(tier!==e.tier){e.detail.geometry=e.lods[tier];e.tier=tier;}
        e.detail.castShadow=active&&e.shadow&&quality!=='low'&&d<75;
      }
    }
  }
  return {register,update,protectedRoots,setEnabled:value=>{enabled=!!value;update();},stats:()=>({enabled,entries:entries.length,visible:entries.filter(e=>e.active).length,hero:entries.filter(e=>e.active&&e.tier==='hero').length,animated:entries.filter(e=>e.active&&e.animate).length})};
}

/** Local batching for toggled legacy groups. Does not move meshes out of
 * their parent, preserving LOD visibility and contact/collision ownership.
 * Only ordinary float-position/normal geometry with matching attributes. */
export function mergeLocalStatic(group){
  group.updateMatrixWorld(true);const inv=group.matrixWorld.clone().invert(),parts=new Map();
  group.traverse(o=>{
    if(!o.isMesh||Array.isArray(o.material)||o.material.transparent||o.isSkinnedMesh||o.geometry.attributes.position?.array?.constructor!==Float32Array||o.material.onBeforeCompile!==THREE.Material.prototype.onBeforeCompile)return;
    const attrs=Object.keys(o.geometry.attributes).sort().join(',');const key=o.material.uuid+'|'+attrs+'|'+!!o.geometry.index+'|'+o.castShadow+'|'+o.receiveShadow;
    if(!parts.has(key))parts.set(key,[]);parts.get(key).push(o);
  });
  let removed=0;
  for(const list of parts.values()){
    if(list.length<2)continue;
    const geos=list.map(o=>o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld)));
    const geometry=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());if(!geometry)continue;
    const mesh=new THREE.Mesh(geometry,list[0].material);mesh.castShadow=list[0].castShadow;mesh.receiveShadow=list[0].receiveShadow;group.add(mesh);
    for(const o of list)o.removeFromParent();removed+=list.length-1;
  }
  return removed;
}

/** One verified Tevy CC0 rig/atlas, cloned skeleton state per stranded hiker.
 * Only update mixers while their actual objective and distance LOD are visible.
 * An occasional wave communicates their location, without constant looping. */
export function createHiker(asset,{variant=0,role='hiker'}={}){
  if(!asset?.scene||!asset.animations?.length)return null;
  const model=cloneSkeleton(asset.scene);model.updateMatrixWorld(true);
  model.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.update();o.computeBoundingBox();o.castShadow=true;o.receiveShadow=true;}});
  const bounds=new THREE.Box3().setFromObject(model,true),size=bounds.getSize(new THREE.Vector3());
  if(!Number.isFinite(size.y)||size.y<.05)return null;
  const group=new THREE.Group();group.name=role==='marshal'?'Supply technician / Tevy rig':'Stranded hiker / Tevy rig';const scale=(variant?1.72:1.82)/size.y;
  model.scale.multiplyScalar(scale);model.position.x-=bounds.getCenter(new THREE.Vector3()).x*scale;model.position.y-=bounds.min.y*scale;group.add(model);
  const mixer=new THREE.AnimationMixer(model),clips=asset.animations;
  const idleClip=clips.find(c=>c.name==='idle')||clips.find(c=>c.name.includes('idle'))||clips[0];
  const look=clips.find(c=>c.name==='look_around');const waveClip=clips.find(c=>c.name==='wave');const walkClip=clips.find(c=>c.name==='walk');
  const idle=mixer.clipAction(variant&&look?look:idleClip);idle.play();idle.time=variant?1.7:.35;
  const wave=waveClip?mixer.clipAction(waveClip):null,walk=walkClip?mixer.clipAction(walkClip):null;
  if(wave){wave.setLoop(THREE.LoopOnce,1);wave.clampWhenFinished=true;}
  let clock=0,nextWave=variant?7.8:3.5,returnAt=Infinity,active=idle,mode='idle';mixer.update(1/60);
  function transition(action,fade=.24){if(!action||action===active)return;action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play().crossFadeFrom(active,fade,false);active=action;}
  function setMotion(next,pace=0){
    next=next==='walk'&&walk?'walk':next==='stand'?'stand':'idle';
    if(next!==mode){mode=next;returnAt=Infinity;if(mode==='walk')transition(walk,.19);else{transition(idle,.24);nextWave=clock+4.2;}}
    if(mode==='walk')walk.setEffectiveTimeScale(THREE.MathUtils.clamp(pace/1.32,.52,1.65));
  }
  function update(dt){
    clock+=dt;
    if(mode==='idle'){
      if(wave&&clock>=nextWave&&returnAt===Infinity){transition(wave,.27);returnAt=clock+waveClip.duration-.34;}
      if(clock>=returnAt){transition(idle,.34);returnAt=Infinity;nextWave=clock+(variant?11.4:9.8);}
    }
    mixer.update(dt);
  }
  const hand=model.getObjectByName('hand_R');
  function getHandPosition(target=new THREE.Vector3()){if(!hand)return null;model.updateMatrixWorld(true);return hand.getWorldPosition(target);}
  return {root:group,update,mixer,setMotion,getHandPosition,mode:()=>mode};
}

/** Repeated same-source crates/cabinets share one geometry/material and one
 * instanced draw call within their mission-owned parent. No atlas copy. */
export function instanceLocalProps(group){
  const list=group.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh);
  if(list.length<2||!list.every(o=>o.geometry===list[0].geometry&&o.material===list[0].material&&o.castShadow===list[0].castShadow&&o.receiveShadow===list[0].receiveShadow))return null;
  const first=list[0],mesh=new THREE.InstancedMesh(first.geometry,first.material,list.length);mesh.name=first.name+' / local instances';mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
  list.forEach((o,i)=>{o.updateMatrix();mesh.setMatrixAt(i,o.matrix);o.removeFromParent();});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();group.add(mesh);return mesh;
}
