// Matched real C18 stock and C19 candidate WaterBoundarySystem exterior pier.
// Uses exact current native PBR maps, HDR, flashlight and lake/beacon. The
// unrelated maze, forest, entry causeway and crocodiles are omitted from this
// isolated stage, not from the actual controlled core.
import * as THREE from 'three';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {WaterBoundarySystem as StockWater} from '/baseline/src/water.js';
import {WaterBoundarySystem} from '/exact/src/water.js';
import {loadPierDeckMaterial} from '/exact/src/pier-deck.js';
import {buildMazeGraph,getDoorWorldFrame,findRoomAt,ENTRANCE_KEY,EXIT_KEY,ENTRY_DOOR_DIR,EXIT_DOOR_DIR} from '/exact/src/maze.js';
import {createHorrorAtmosphere,patchHorrorAtmosphere,createFlashlightCookie} from '/exact/src/horror-atmosphere.js';
import {createWebGL2Renderer} from '/exact/src/game-boot.js';
async function main(){
 const renderer=createWebGL2Renderer(THREE,{antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.info.autoReset=false;document.body.appendChild(renderer.domElement);
 const manifest=await(await fetch('/exact/assets/manifest.json')).json();
 const loader=new THREE.TextureLoader();
 async function texture(p,col,rx,ry){const t=await loader.loadAsync('/exact/'+p);t.colorSpace=col?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t}
 const [deckMat,hdr]=await Promise.all([loadPierDeckMaterial(THREE,manifest.pierDeck,texture),new RGBELoader().loadAsync('/exact/'+manifest.hdri.dikhololo_night.path)]);
 if(!deckMat)throw Error('exact C19 original local PBR material failed');
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x010204);scene.fog=new THREE.FogExp2(0x010204,.048);const pmrem=new THREE.PMREMGenerator(renderer);hdr.mapping=THREE.EquirectangularReflectionMapping;scene.environment=pmrem.fromEquirectangular(hdr).texture;scene.environmentIntensity=.03;pmrem.dispose();
 const graph=buildMazeGraph(),entranceRoom=graph.rooms.get(ENTRANCE_KEY),exitRoom=graph.rooms.get(EXIT_KEY),entry=getDoorWorldFrame(entranceRoom,ENTRY_DOOR_DIR),exit=getDoorWorldFrame(exitRoom,EXIT_DOOR_DIR);
 const curb=new THREE.MeshStandardMaterial({color:0x3b424c,roughness:.9,metalness:.1});
 const sharedUnused=new THREE.MeshStandardMaterial();
 const worlds=[StockWater,WaterBoundarySystem].map((Water,i)=>{
  const water=new Water(scene,entry,exit,{forestGround:sharedUnused,causeway:sharedUnused,curb,pierDeck:i===1?deckMat:null},(x,z)=>!!findRoomAt(x,z,graph));
  const pier=water.exitBeaconLight.parent,deck=pier.children[0],bed=water.group.children[0];
  const meshes=pier.children.filter(x=>x.isMesh);
  if(!deck.isMesh||!bed.isMesh||meshes.length!==13||deck.geometry.index.count!==36)throw Error('actual pier shape mismatch');
  scene.remove(water.group);
  return {water,pier,deck,bed,meshes};
 });
 // Same actual stock lake and bed for both variants. Native full constructor
 // above also proves the actual candidate deck and beacon are selected.
 scene.add(worlds[0].bed,worlds[0].water.waterMesh,...worlds.map(w=>w.pier));
 const moon=new THREE.DirectionalLight(0x9ec5ff,0);moon.position.set(42,68,-36);scene.add(moon);scene.add(new THREE.HemisphereLight(0x121926,0x05070a,.025));
 const camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.08,80);camera.position.copy(exit.center).addScaledVector(exit.normal,5).setY(1.7);camera.lookAt(exit.center.clone().addScaledVector(exit.normal,18).setY(1.15));camera.updateMatrixWorld(true);scene.add(camera);
 const cookieEnabled=true;
  // First-person flashlight
  const torchGroup = new THREE.Group();
  torchGroup.position.set(0.28, -0.26, -0.45);
  camera.add(torchGroup);

  const torchBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.032, 0.24, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e2329, roughness: 0.45, metalness: 0.8 })
  );
  torchBody.rotation.x = Math.PI / 2;
  torchGroup.add(torchBody);
  // Dark anodized flashlight: ribbed rubber grip and separate reflector
  // housing. Small first-person hardware detail, not a replacement asset.
  const gripMaterial=new THREE.MeshStandardMaterial({color:0x11171a,roughness:.88,metalness:.05});
  const gripRings=new THREE.InstancedMesh(new THREE.TorusGeometry(.0315,.0034,6,20),gripMaterial,5);
  const gripTransform=new THREE.Matrix4();
  for(let i=0;i<5;i++)gripRings.setMatrixAt(i,gripTransform.makeTranslation(0,0,.075-i*.021));
  gripRings.instanceMatrix.needsUpdate=true;gripRings.computeBoundingSphere();torchGroup.add(gripRings);
  const bezel=new THREE.Mesh(new THREE.CylinderGeometry(.041,.033,.048,24),new THREE.MeshStandardMaterial({color:0x232b30,roughness:.36,metalness:.76}));
  bezel.rotation.x=Math.PI/2;bezel.position.z=-.115;torchGroup.add(bezel);
  const lip=new THREE.Mesh(new THREE.TorusGeometry(.0345,.0044,8,24),new THREE.MeshStandardMaterial({color:0x141d23,roughness:.39,metalness:.68}));
  lip.position.z=-.142;torchGroup.add(lip);

  const torchLens = new THREE.Mesh(
    new THREE.CircleGeometry(0.031,24),
    new THREE.MeshBasicMaterial({ color: 0xfff3d1 })
  );
  torchLens.position.z = -0.143;
  torchLens.rotation.y = Math.PI;
  torchGroup.add(torchLens);

  // Focused high-contrast horror flashlight beam — sole illumination in pitch darkness
  const spotMain = new THREE.SpotLight(0xfff2d6, 195, 44, Math.PI * 0.17, 0.56, 1.35);
  spotMain.position.set(0, 0, -0.145);
  if(cookieEnabled)spotMain.map=createFlashlightCookie(THREE);
  spotMain.castShadow = true;
  spotMain.shadow.mapSize.set(512, 512);
  spotMain.shadow.camera.near = 0.2;
  spotMain.shadow.camera.far = 42;
  spotMain.shadow.bias = -0.0004;
  torchGroup.add(spotMain);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, -0.25, -10);
  torchGroup.add(spotTarget);
  spotMain.target = spotTarget;

  const spotSpill = new THREE.SpotLight(0xcbdcf5, 18, 16, Math.PI * 0.30, 0.85, 1.6);
  spotSpill.position.set(0, 0, -0.14);
  torchGroup.add(spotSpill);
  spotSpill.target = spotTarget;

  const nearFill = new THREE.PointLight(0xffe9c7, 1.35, 4.8, 2.0);
  nearFill.position.set(0, 0, -0.2);
  torchGroup.add(nearFill);



 const atmosphere=createHorrorAtmosphere(THREE),patched=new Set(),handheld=new Set();torchGroup.traverse(o=>{if(o.material)for(const m of [o.material].flat())handheld.add(m);});
 camera.getWorldDirection(atmosphere.honeyTorchDir.value);
 const exp=THREE.MathUtils.clamp(-atmosphere.honeyFloorFalloff.value*(camera.position.y-atmosphere.honeyFloorBase.value),-8,1.2);atmosphere.honeyCameraExponent.value=exp;atmosphere.honeyCameraDensity.value=Math.exp(exp);atmosphere.honeyTorchStrength.value=1;
 const exitMist=exitRoom.center.clone().setY(2.65);
 if(camera.position.distanceToSquared(exitMist)<144){atmosphere.honeyLampCenter.value.copy(exitMist);atmosphere.honeyLampRadius.value=2.25;atmosphere.honeyLampDensity.value=.038;atmosphere.honeyLampColor.value.setHex(0x477f61);atmosphere.honeyPlaneEnabled.value=0;}else{atmosphere.honeyLampRadius.value=0;atmosphere.honeyLampDensity.value=0;}
 scene.traverse(o=>{for(const m of [o.material].flat()){if(!m||handheld.has(m)||m===worlds[0].water.waterMesh.material||m.transparent||(m.alphaTest||0)>.05||(m.emissiveIntensity>.4&&m.emissive?.getHex()!==0)||patched.has(m))continue;if(patchHorrorAtmosphere(THREE,m,atmosphere))patched.add(m);}});
 const a=worlds[0].deck.geometry,b=worlds[1].deck.geometry;
 const sameArray=(x,y)=>x.length===y.length&&x.every((n,i)=>n===y[i]);
 const unchangedGeometry=sameArray(a.attributes.position.array,b.attributes.position.array)&&sameArray(a.attributes.normal.array,b.attributes.normal.array)&&sameArray(a.index.array,b.index.array);
 const sameTransforms=worlds[0].meshes.every((m,i)=>{const n=worlds[1].meshes[i];return sameArray(m.position.toArray(),n.position.toArray())&&sameArray(m.rotation.toArray(),n.rotation.toArray())&&sameArray(m.scale.toArray(),n.scale.toArray())});
 window.__CAPTURE=variant=>{
  for(let i=0;i<worlds.length;i++)worlds[i].pier.visible=i===variant;
  const world=worlds[variant];world.pier.updateMatrixWorld(true);
  renderer.info.reset();const t=performance.now();renderer.render(scene,camera);
  const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,bytes=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  let encoded='';for(let i=0;i<bytes.length;i+=8192)encoded+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const g=world.deck.geometry,m=world.deck.material,uv=g.attributes.uv,n=g.attributes.normal;let minu=Infinity,maxu=-Infinity,minv=Infinity,maxv=-Infinity;
  for(let i=0;i<uv.count;i++)if(n.getY(i)>.5){minu=Math.min(minu,uv.getX(i));maxu=Math.max(maxu,uv.getX(i));minv=Math.min(minv,uv.getY(i));maxv=Math.max(maxv,uv.getY(i));}
  return {rgba:btoa(encoded),w,h,variant,ms:performance.now()-t,gpuError:gl.getError(),contextLost:gl.isContextLost(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,meshCount:world.meshes.length,deckTriangles:g.index.count/3,deckVertices:g.attributes.position.count,topSpan:[maxu-minu,maxv-minv],unchangedGeometry,sameTransforms,woodSelected:m===deckMat,maps:[m.map,m.normalMap,m.roughnessMap].map(x=>x?{w:x.image.width,h:x.image.height,colorSpace:x.colorSpace,repeat:x.repeat.toArray(),anisotropy:x.anisotropy}:null),sharedArm:!!m.aoMap&&m.aoMap===m.roughnessMap,oldPileMaterial:world.meshes[1].material.color.getHex(),beacon:[world.water.exitBeaconLight.position.toArray(),world.water.exitBeaconLight.intensity],camera:camera.position.toArray(),rotation:camera.rotation.toArray()};
 };
 window.__STAGE_READY=true;
}
main().catch(e=>{window.__FAILED=String(e.stack||e);console.error(e)});
