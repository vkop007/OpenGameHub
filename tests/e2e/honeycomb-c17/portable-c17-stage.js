// Exact actual isolated entry causeway/entrance geometry and PBR source,
// original vs physical deck UVs only. One actual near-spawn look-down pose;
// unrelated room interiors/dressing/forest/actors omitted, not full game.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {mergeKnownRigidDoor} from '/exact/src/rigid-door.js';
import {buildMazeGraph,buildMaze3D,getDoorWorldFrame,findRoomAt,ENTRANCE_KEY,EXIT_KEY,ENTRY_DOOR_DIR,EXIT_DOOR_DIR} from '/exact/src/maze.js';
import {WaterBoundarySystem as Stock} from '/baseline/src/water.js';
import {WaterBoundarySystem as Candidate} from '/exact/src/water.js';
import {chooseWorldPbrMaps} from '/exact/src/packed-pbr.js';
import {createHorrorAtmosphere,patchHorrorAtmosphere,createFlashlightCookie} from '/exact/src/horror-atmosphere.js';
import {createWetnessTexture,patchWetSurface} from '/exact/src/wet-surfaces.js';
import {createWebGL2Renderer} from '/exact/src/game-boot.js';
window.__REPORT={};
function normalizeModel(id, root, spec) {
  const container = new THREE.Group();
  container.name = id;

  if (spec.rotationFix) {
    root.rotation.set(spec.rotationFix[0], spec.rotationFix[1], spec.rotationFix[2]);
  }
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  let scaleApplied = 1;
  if (size.y > 1e-4 && spec.expectedHeight) {
    scaleApplied = spec.expectedHeight / size.y;
    root.scale.multiplyScalar(scaleApplied);
  }
  root.updateMatrixWorld(true);

  const box2 = new THREE.Box3().setFromObject(root);
  const size2 = new THREE.Vector3();
  const center2 = new THREE.Vector3();
  box2.getSize(size2);
  box2.getCenter(center2);

  root.position.x -= center2.x;
  root.position.z -= center2.z;
  root.position.y -= box2.min.y;
  root.updateMatrixWorld(true);

  let tris = 0;
  const matSet = new Set();
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      const g = obj.geometry;
      tris += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => {
        if (!mat) return;
        matSet.add(mat.name || mat.type);
        mat.envMapIntensity = 0.55;
        if (id === 'fir_tree_opt' && mat.color) {
          mat.color.multiplyScalar(0.88);
          mat.alphaTest = mat.transparent ? 0.35 : 0;
          mat.transparent = false;
        }
      });
    }
  });

  container.add(root);
  const finalBox = new THREE.Box3().setFromObject(container);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);

  window.__REPORT[id] = {
    size: [+finalSize.x.toFixed(2), +finalSize.y.toFixed(2), +finalSize.z.toFixed(2)],
    minY: +finalBox.min.y.toFixed(3),
    tris: Math.round(tris),
    materials: matSet.size,
    scaleApplied: +scaleApplied.toFixed(3)
  };
  return container;
}

async function main(){
 const renderer=createWebGL2Renderer(THREE,{antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.info.autoReset=false;document.body.appendChild(renderer.domElement);
 const manifest=await(await fetch('/exact/assets/manifest.json')).json(),loader=new THREE.TextureLoader(),gltfLoader=new GLTFLoader(),local=p=>'/exact/'+p;
 async function texture(path,col,rx,ry){if(!path)return null;const t=await loader.loadAsync(local(path));t.colorSpace=col?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}
 async function material(asset,rx,ry,overrides){const m=manifest.textures[asset].maps;const [map,normalMap,roughnessMap,armMap]=await Promise.all([texture(m.map,true,rx,ry),texture(m.normalMap,false,rx,ry),texture(m.roughnessMap,false,rx,ry),texture(m.armMap,false,rx,ry)]);const packed=chooseWorldPbrMaps(THREE,m,armMap,roughnessMap,{enabled:true,canRG8:renderer.capabilities.isWebGL2&&renderer.getContext().RG8!==undefined});if(!packed.packed)throw Error('PBR pack '+asset+':'+packed.reason);return new THREE.MeshStandardMaterial({map,normalMap,aoMap:packed.aoMap,roughnessMap:packed.roughnessMap,aoMapIntensity:.75,roughness:.92,metalness:.06,...overrides});}
 async function model(id){const spec=manifest.models[id],gltf=await gltfLoader.loadAsync(local(spec.path));return normalizeModel(id,gltf.scene,spec);}
 const [wallMat,floorMat,forestMat,doorLeafMat,doorGltf,hdr,lanternModel]=await Promise.all([material('castle_brick_07',2.2,1.7,{color:new THREE.Color(0xbec4ce),roughness:.90}),material('cobblestone_05',1,1,{color:new THREE.Color(0xaeb5bf),roughness:.85}),material('brown_mud_leaves_01',1,1,{color:new THREE.Color(0x9aa396),roughness:.94}),material('metal_plate',1.1,1.4,{color:new THREE.Color(0xa8b0ba),roughness:.56,metalness:.62}),gltfLoader.loadAsync(local(manifest.models.wooden_horror_door.path)),new RGBELoader().loadAsync(local(manifest.hdri.dikhololo_night.path)),model('Lantern_01')]);
 const merged=mergeKnownRigidDoor(doorGltf,THREE,mergeGeometries);if(!merged.merged)throw Error(merged.reason);
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x010204);scene.fog=new THREE.FogExp2(0x010204,.048);const pmrem=new THREE.PMREMGenerator(renderer);hdr.mapping=THREE.EquirectangularReflectionMapping;scene.environment=pmrem.fromEquirectangular(hdr).texture;scene.environmentIntensity=.03;pmrem.dispose();
 const graph=buildMazeGraph(),entranceRoom=graph.rooms.get(ENTRANCE_KEY),exitRoom=graph.rooms.get(EXIT_KEY),entryFrame=getDoorWorldFrame(entranceRoom,ENTRY_DOOR_DIR),exitFrame=getDoorWorldFrame(exitRoom,EXIT_DOOR_DIR),reducedGraph={rooms:new Map([[entranceRoom.key,entranceRoom]])};
 const causewayMat=floorMat.clone(),curbMat=new THREE.MeshStandardMaterial({color:0x3b424c,roughness:.9,metalness:.1});
 const mats={wall:wallMat,floor:floorMat,doorLeaf:doorLeafMat,ceiling:new THREE.MeshStandardMaterial({color:0x161920,roughness:.96,metalness:.1}),doorFrame:new THREE.MeshStandardMaterial({color:0x262b33,roughness:.55,metalness:.78})};
 const wetState={value:1},sediment={value:1},wetTexture=createWetnessTexture(THREE);patchWetSurface(THREE,wallMat,'wall',wetTexture,wetState);patchWetSurface(THREE,floorMat,'floor',wetTexture,wetState,{value:new THREE.Vector2(entranceRoom.center.x-.20,entranceRoom.center.z+1.70)},forestMat.map,sediment);
 const maze=buildMaze3D(reducedGraph,mats,merged.gltf,{facilityMarkers:true});scene.add(maze.group);
 const worlds=[Stock,Candidate].map(Cls=>{const w=new Cls(scene,entryFrame,exitFrame,{forestGround:forestMat,causeway:causewayMat,curb:curbMat},(x,z)=>findRoomAt(x,z,graph));for(const c of w.crocodiles)c.root.visible=false;return w});
 const moon=new THREE.DirectionalLight(0x9ec5ff,0);moon.position.set(42,68,-36);scene.add(moon);scene.add(new THREE.HemisphereLight(0x121926,0x05070a,.025));const exteriorProps=new THREE.Group();scene.add(exteriorProps);
  // Entrance Lantern mounted right beside the Entry Door so the door is clearly framed on spawn
  const entLanternPos = entryFrame.center.clone()
    .addScaledVector(entryFrame.normal, 1.05)
    .addScaledVector(entryFrame.tangent, 1.95);
  const postMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 2.35, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.9 })
  );
  postMesh.position.set(entLanternPos.x, 1.175, entLanternPos.z);
  exteriorProps.add(postMesh);

  const entranceLantern = lanternModel.clone();
  entranceLantern.position.set(entLanternPos.x, 2.35, entLanternPos.z);
  exteriorProps.add(entranceLantern);

  const lanternFlame = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd078 })
  );
  lanternFlame.position.set(entLanternPos.x, 2.53, entLanternPos.z);
  exteriorProps.add(lanternFlame);

  // Ultra-dim ember glow only right on the lantern/exit so flashlight remains the sole real light source
  const entranceGlow = new THREE.PointLight(0xff8c33, 1.6, 5.0, 2.0);
  entranceGlow.position.set(entLanternPos.x, 2.55, entLanternPos.z);
  scene.add(entranceGlow);

  const exitLight = new THREE.PointLight(0x2ee655, 2.0, 6.5, 2.0);
  exitLight.position.set(exitRoom.center.x, 3.0, exitRoom.center.z);
  scene.add(exitLight);

 
 const camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.08,80);camera.position.copy(entryFrame.center).addScaledVector(entryFrame.normal,7.6);camera.position.y=1.7;camera.rotation.order='YXZ';camera.rotation.y=Math.atan2(entryFrame.normal.x,entryFrame.normal.z);camera.rotation.x=-.24;camera.updateMatrixWorld(true);scene.add(camera);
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


 const atmosphere=createHorrorAtmosphere(THREE),patched=new Set(),handheld=new Set(),waters=new Set(worlds.map(w=>w.waterMesh.material));torchGroup.traverse(o=>{if(o.material)for(const m of [o.material].flat())handheld.add(m);});camera.getWorldDirection(atmosphere.honeyTorchDir.value);
 const exp=THREE.MathUtils.clamp(-atmosphere.honeyFloorFalloff.value*(camera.position.y-atmosphere.honeyFloorBase.value),-8,1.2);atmosphere.honeyCameraExponent.value=exp;atmosphere.honeyCameraDensity.value=Math.exp(exp);atmosphere.honeyTorchStrength.value=1;atmosphere.honeyLampCenter.value.set(entLanternPos.x,2.48,entLanternPos.z);atmosphere.honeyLampRadius.value=2.15;atmosphere.honeyLampDensity.value=.046;atmosphere.honeyLampColor.value.setHex(0x9c6a41);atmosphere.honeyPlanePoint.value.copy(entryFrame.center);atmosphere.honeyPlaneNormal.value.copy(entryFrame.normal);atmosphere.honeyPlaneEnabled.value=1;
 scene.traverse(o=>{for(const m of [o.material].flat()){if(!m||handheld.has(m)||waters.has(m)||m.transparent||(m.alphaTest||0)>.05||(m.emissiveIntensity>.4&&m.emissive?.getHex()!==0)||patched.has(m))continue;if(patchHorrorAtmosphere(THREE,m,atmosphere))patched.add(m);}});
 window.__CAPTURE=variant=>{
  for(let i=0;i<worlds.length;i++)worlds[i].group.visible=i===variant;
  const world=worlds[variant],deck=world.group.children[3].children[0],uv=deck.geometry.attributes.uv,n=deck.geometry.attributes.normal,topUV=[];
  for(let i=0;i<uv.count;i++)if(n.getY(i)===1)topUV.push([uv.getX(i),uv.getY(i)]);
  renderer.info.reset();const t=performance.now();renderer.render(scene,camera);
  const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,bytes=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  let encoded='';for(let i=0;i<bytes.length;i+=8192)encoded+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {rgba:btoa(encoded),w,h,variant,ms:performance.now()-t,gpuError:gl.getError(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,topUV,deckDimensions:deck.geometry.parameters,deckPosition:deck.position.toArray(),materialShared:deck.material===causewayMat&&causewayMat.map===floorMat.map&&causewayMat.normalMap===floorMat.normalMap&&causewayMat.aoMap===floorMat.aoMap&&causewayMat.roughnessMap===floorMat.roughnessMap,camera:camera.position.toArray(),rotation:camera.rotation.toArray(),waterPosition:world.waterMesh.position.toArray()};
 };
 window.__STAGE_READY=true;
}
main().catch(e=>{window.__FAILED=String(e.stack||e);console.error(e)});
