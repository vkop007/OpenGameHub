import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as THREE from 'three';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {CABIN_NEAR,CABIN_FOV,cabinPose} from '../src/cockpit.js';

// Actual canonical locally bundled, licensed coachwork -- no fabricated
// shape. CPU-only decoder of its original compressed positions/indices
// for cockpit sightline regression, no GPU or material/texture duplication.
test('real source GLB has clear central road-view rays and visible dashboard/wheel from the driver eye',async()=>{
 const src=fs.readFileSync(new URL('../../vehicle/rescue-suv.glb',import.meta.url)),length=src.readUInt32LE(12),g=JSON.parse(src.subarray(20,20+length)),raw=src.subarray(28+length);
 await MeshoptDecoder.ready;
 const cache=new Map(),types={5120:[1,'getInt8',127],5121:[1,'getUint8',255],5122:[2,'getInt16',32767],5123:[2,'getUint16',65535],5125:[4,'getUint32',4294967295],5126:[4,'getFloat32',1]},items={VEC2:2,VEC3:3,VEC4:4,SCALAR:1};
 function decode(i){
  if(cache.has(i))return cache.get(i);
  const a=g.accessors[i],v=g.bufferViews[a.bufferView],e=v.extensions?.EXT_meshopt_compression,[bs,fn,scale]=types[a.componentType],n=items[a.type],stride=v.byteStride||e?.byteStride||n*bs;
  const b=e?(()=>{const t=new Uint8Array(e.count*e.byteStride);MeshoptDecoder.decodeGltfBuffer(t,e.count,e.byteStride,raw.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter);return t;})():raw.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);
  const d=new DataView(b.buffer,b.byteOffset,b.byteLength),offset=a.byteOffset||0,result=[];
  for(let j=0;j<a.count;j++)for(let k=0;k<n;k++)result.push(d[fn](offset+j*stride+k*bs,true)/(a.normalized?scale:1));
  cache.set(i,result);return result;
 }
 const root=new THREE.Group(),model=new THREE.Group();model.scale.setScalar(4.88/4.65);model.position.y=.128;root.add(model);
 const names=new Set(['body','glass_windshield','glass_side_L','glass_side_R','interior','steering_wheel','steering_wheel_mesh','mirror_L','mirror_R']);
 const nodes=g.nodes.map(n=>{
  const o=new THREE.Group();o.name=n.name;
  if(n.translation)o.position.fromArray(n.translation);if(n.scale)o.scale.fromArray(n.scale);if(n.rotation)o.quaternion.fromArray(n.rotation);
  if(n.mesh!=null&&names.has(n.name))for(const p of g.meshes[n.mesh].primitives){
   const mat=g.materials[p.material].name;if(mat==='glass')continue; // actual thin glass is transparent in cabin mode
   const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(decode(p.attributes.POSITION),3));geometry.setIndex(decode(p.indices));
   const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mesh.name=n.name+'/'+mat;o.add(mesh);
  }
  return o;
 });
 g.nodes.forEach((n,i)=>{for(const c of n.children||[])nodes[i].add(nodes[c]);});for(const i of g.scenes[g.scene||0].nodes)model.add(nodes[i]);root.updateMatrixWorld(true);
 const c=new THREE.PerspectiveCamera(CABIN_FOV,16/9,CABIN_NEAR,100),eye=new THREE.Vector3(),look=new THREE.Vector3();cabinPose(root,eye,look,{speed:15,steer:0});c.position.copy(eye);c.lookAt(look);c.updateMatrixWorld(true);
 const ray=new THREE.Raycaster();const hit=(x,y)=>{ray.setFromCamera(new THREE.Vector2(x,y),c);ray.near=CABIN_NEAR;return ray.intersectObject(root,true)[0];};
 // Refined actual eye trades a little below-horizon hood clearance for
 // seeing the genuine dashboard/wheel. All three center road rays clear;
 // at least one just-below-center ray still clears the source coachwork.
 for(const x of [-.32,0,.32])assert.equal(hit(x,0),undefined,'center source road ray blocked '+x);
 assert([-.32,0,.32].some(x=>!hit(x,-.18)));
 let roadPixels=0,screenPixels=0,wheelPixels=0;
 for(const y of [.5,.3,.1,-.1,-.25,-.45,-.65,-.83,-.96])for(const x of [-.8,-.6,-.4,-.2,0,.2,.4,.6,.8]){const name=hit(x,y)?.object.name||'';if(!name)roadPixels++;if(name.includes('interior/screen'))screenPixels++;if(name.includes('steering_wheel'))wheelPixels++;}
 assert(roadPixels>=25&&screenPixels>=4&&wheelPixels>=4,[roadPixels,screenPixels,wheelPixels].join('/'));
});
