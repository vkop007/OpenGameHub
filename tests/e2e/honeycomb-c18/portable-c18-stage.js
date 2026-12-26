// Matched actual isolated entry chamber: original versus physically scaled/phase-anchored real masonry; same grouped detailed door and exact original PBR/fog/lighting. Unrelated rooms/outdoor/actors omitted.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {mergeKnownRigidDoor} from '/exact/src/rigid-door.js';
import {buildMazeGraph,buildMaze3D,getDoorWorldFrame,ENTRANCE_KEY,ENTRY_DOOR_DIR} from '/exact/src/maze.js';
import {buildMaze3D as buildStockMaze} from '/baseline/src/maze.js';
import {chooseWorldPbrMaps} from '/exact/src/packed-pbr.js';
import {createHorrorAtmosphere,patchHorrorAtmosphere,createFlashlightCookie} from '/exact/src/horror-atmosphere.js';
import {createWetnessTexture,patchWetSurface} from '/exact/src/wet-surfaces.js';
import {createWebGL2Renderer} from '/exact/src/game-boot.js';
async function main(){
 const renderer=createWebGL2Renderer(THREE,{antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.info.autoReset=false;document.body.appendChild(renderer.domElement);
 const manifest=await(await fetch('/exact/assets/manifest.json')).json(),loader=new THREE.TextureLoader(),gltfLoader=new GLTFLoader(),local=p=>'/exact/'+p;
 async function texture(path,col,rx,ry){if(!path)return null;const t=await loader.loadAsync(local(path));t.colorSpace=col?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}
 async function material(asset,rx,ry,overrides){const m=manifest.textures[asset].maps;const [map,normalMap,roughnessMap,armMap]=await Promise.all([texture(m.map,true,rx,ry),texture(m.normalMap,false,rx,ry),texture(m.roughnessMap,false,rx,ry),texture(m.armMap,false,rx,ry)]);const packed=chooseWorldPbrMaps(THREE,m,armMap,roughnessMap,{enabled:true,canRG8:renderer.capabilities.isWebGL2&&renderer.getContext().RG8!==undefined});if(!packed.packed)throw Error('PBR pack '+asset+':'+packed.reason);return new THREE.MeshStandardMaterial({map,normalMap,aoMap:packed.aoMap,roughnessMap:packed.roughnessMap,aoMapIntensity:.75,roughness:.92,metalness:.06,...overrides});}
 const [wall,floor,doorLeaf,forestDiffuse,doorGltf,hdr]=await Promise.all([material('castle_brick_07',2.2,1.7,{color:new THREE.Color(0xbec4ce),roughness:.90}),material('cobblestone_05',1,1,{color:new THREE.Color(0xaeb5bf),roughness:.85}),material('metal_plate',1.1,1.4,{color:new THREE.Color(0xa8b0ba),roughness:.56,metalness:.62}),texture(manifest.textures.brown_mud_leaves_01.maps.map,true,1,1),gltfLoader.loadAsync(local(manifest.models.wooden_horror_door.path)),new RGBELoader().loadAsync(local(manifest.hdri.dikhololo_night.path))]);
 const merged=mergeKnownRigidDoor(doorGltf,THREE,mergeGeometries);if(!merged.merged)throw Error(merged.reason);
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x010204);scene.fog=new THREE.FogExp2(0x010204,.048);const pmrem=new THREE.PMREMGenerator(renderer);hdr.mapping=THREE.EquirectangularReflectionMapping;scene.environment=pmrem.fromEquirectangular(hdr).texture;scene.environmentIntensity=.03;pmrem.dispose();
 const graph=buildMazeGraph(),room=graph.rooms.get(ENTRANCE_KEY),entry=getDoorWorldFrame(room,ENTRY_DOOR_DIR),reducedGraph={rooms:new Map([[room.key,room]])};
 const mats={wall,floor,doorLeaf,ceiling:new THREE.MeshStandardMaterial({color:0x161920,roughness:.96,metalness:.1}),doorFrame:new THREE.MeshStandardMaterial({color:0x262b33,roughness:.55,metalness:.78})};
 const wetState={value:1},sediment={value:1},wetTexture=createWetnessTexture(THREE);patchWetSurface(THREE,wall,'wall',wetTexture,wetState);patchWetSurface(THREE,floor,'floor',wetTexture,wetState,{value:new THREE.Vector2(room.center.x-.20,room.center.z+1.70)},forestDiffuse,sediment);
 const worlds=[buildStockMaze,buildMaze3D].map(build=>{const mesh=build(reducedGraph,mats,merged.gltf,{facilityMarkers:true});scene.add(mesh.group);const door=mesh.doors.find(d=>d.doorRole==='entry');if(!door)throw Error('Entry door missing');return {group:mesh.group,doors:mesh.doors,door};});
 const moon=new THREE.DirectionalLight(0x9ec5ff,0);moon.position.set(42,68,-36);scene.add(moon);scene.add(new THREE.HemisphereLight(0x121926,0x05070a,.025));
 const lampOutside=entry.center.clone().addScaledVector(entry.normal,1.05).addScaledVector(entry.tangent,1.95);
 const glow=new THREE.PointLight(0xff8c33,1.6,5,2);glow.position.set(lampOutside.x,2.55,lampOutside.z);scene.add(glow);
 const camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.08,80);camera.position.copy(entry.center).addScaledVector(entry.normal,-3.5).addScaledVector(entry.tangent,-.55);camera.position.y=1.7;camera.lookAt(entry.center.clone().setY(2.05));camera.updateMatrixWorld(true);scene.add(camera);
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
 atmosphere.honeyLampCenter.value.set(lampOutside.x,2.48,lampOutside.z);atmosphere.honeyLampRadius.value=2.15;atmosphere.honeyLampDensity.value=.046;atmosphere.honeyLampColor.value.setHex(0x9c6a41);atmosphere.honeyPlanePoint.value.copy(entry.center);atmosphere.honeyPlaneNormal.value.copy(entry.normal);atmosphere.honeyPlaneEnabled.value=1;
 scene.traverse(o=>{for(const m of [o.material].flat()){if(!m||handheld.has(m)||m.transparent||(m.alphaTest||0)>.05||(m.emissiveIntensity>.4&&m.emissive?.getHex()!==0)||patched.has(m))continue;if(patchHorrorAtmosphere(THREE,m,atmosphere))patched.add(m);}});
 window.__CAPTURE=variant=>{
  for(let i=0;i<worlds.length;i++)worlds[i].group.visible=i===variant;
  const world=worlds[variant];world.group.updateMatrixWorld(true);
  renderer.info.reset();const t=performance.now();renderer.render(scene,camera);
  const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,bytes=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  let encoded='';for(let i=0;i<bytes.length;i+=8192)encoded+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const groups=world.group.children.filter(o=>o.isInstancedMesh),jamb=groups[5];
  let meshes=0;world.door.doorModel.traverse(o=>{if(o.isMesh)meshes++});
  return {rgba:btoa(encoded),w,h,variant,ms:performance.now()-t,gpuError:gl.getError(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,doorMeshes:meshes,doorId:world.door.id,progress:world.door.progress,instancedGroups:groups.length,jambInstances:jamb.count,jambVertices:jamb.geometry.attributes.position.count,jambPotentialTriangles:jamb.count*jamb.geometry.index.count/3,sharedWall:jamb.material===wall,camera:camera.position.toArray(),rotation:camera.rotation.toArray(),wallRepeat:wall.map.repeat.toArray()};
 };
 window.__STAGE_READY=true;
}
main().catch(e=>{window.__FAILED=String(e.stack||e);console.error(e)});
