import test from "node:test";
import assert from "node:assert/strict";
import {buildSync} from "esbuild";
import {fileURLToPath} from "node:url";
/** Run the actual production owner against actual Three.js EventDispatcher
 * identities. The bundle is an in-memory CPU fixture, not a WebGL renderer. */
const root=fileURLToPath(new URL("../",import.meta.url));
const bundle=buildSync({stdin:{contents:
  'export * as THREE from "three";export {CourseResourceOwner} from "./src/game/courseResources.ts";export {sphereGeo,toyMat,sharedCoreResources} from "./src/game/core.ts";export {sharedCourseBoxGeometries} from "./src/game/course.ts";',
  resolveDir:root,sourcefile:"course-ownership-fixture.ts",loader:"ts"},bundle:true,format:"esm",platform:"node",write:false,logLevel:"silent"});
const {THREE,CourseResourceOwner,sphereGeo,toyMat,sharedCoreResources,sharedCourseBoxGeometries}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const events=r=>{let n=0;r.addEventListener("dispose",()=>n++);return()=>n;};
const zero={geometries:0,materials:0,textures:0};
test("raw unique resource captures once, existing original replacement event suppresses double disposal, shared cache untouched",()=>{
 const raw=new THREE.Group(),active=new THREE.Scene();
 const geo=new THREE.BoxGeometry(1,2,3),texture=new THREE.Texture(),mat=new THREE.MeshBasicMaterial({map:texture});
 const sharedGeo=sphereGeo(1.333,12,8),sharedMat=toyMat(0x14f7ac);
 raw.add(new THREE.Mesh(geo,mat),new THREE.Mesh(sharedGeo,sharedMat));
 const nG=events(geo),nM=events(mat),nT=events(texture),nSg=events(sharedGeo),nSm=events(sharedMat);
 const owner=new CourseResourceOwner(raw);assert.deepEqual(owner.snapshot.original,{geometries:1,materials:1,textures:1});
 geo.dispose();assert.deepEqual(owner.snapshot.alreadyDisposed,{geometries:1,materials:0,textures:0});assert.deepEqual(owner.snapshot.pending,{geometries:0,materials:1,textures:1});
 owner.retire(active);owner.retire(active);assert.equal(nG(),1);assert.equal(nM(),1);assert.equal(nT(),1);assert.equal(nSg(),0);assert.equal(nSm(),0);
 assert.deepEqual(owner.snapshot.pending,zero);assert.deepEqual(owner.snapshot.released,{geometries:0,materials:1,textures:1});assert.deepEqual(owner.snapshot.failed,zero);
});
test("unexpected active-scene identity sharing is protected; raw instance/sprite geometry not adopted",()=>{
 const raw=new THREE.Group(),active=new THREE.Scene(),geo=new THREE.BoxGeometry(2,2,2),tex=new THREE.Texture(),mat=new THREE.MeshBasicMaterial({map:tex});
 raw.add(new THREE.Mesh(geo,mat));active.add(new THREE.Mesh(geo,mat));
 const nG=events(geo),nM=events(mat),nT=events(tex),owner=new CourseResourceOwner(raw);
 const instGeo=new THREE.BoxGeometry(1,1,1),instMat=new THREE.MeshBasicMaterial(),spriteMat=new THREE.SpriteMaterial();
 const special=new THREE.Group();special.add(new THREE.InstancedMesh(instGeo,instMat,1),new THREE.Sprite(spriteMat));
 const specialOwner=new CourseResourceOwner(special);assert.deepEqual(specialOwner.snapshot.original,zero);specialOwner.retire(active);
 owner.retire(active);assert.deepEqual(owner.snapshot.protected,{geometries:1,materials:1,textures:1});assert.deepEqual(owner.snapshot.released,zero);assert.equal(nG(),0);assert.equal(nM(),0);assert.equal(nT(),0);
});
test("owned texture wrapper disposed without retiring a different live wrapper sharing immutable Texture.source",()=>{
 const raw=new THREE.Group(),active=new THREE.Scene(),base=new THREE.Texture(),owned=base.clone(),live=base.clone();
 assert.equal(owned.source,live.source);assert.notEqual(owned,live);
 raw.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({map:owned})));
 active.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({map:live})));
 const ownEvents=events(owned),baseEvents=events(base),liveEvents=events(live),owner=new CourseResourceOwner(raw);
 owner.retire(active);assert.equal(ownEvents(),1);assert.equal(baseEvents(),0);assert.equal(liveEvents(),0);assert.deepEqual(owner.snapshot.failed,zero);
});

test("shared cache diagnostic returns a fresh exact set without allocations or ownership mutation",()=>{
 const raw=new THREE.Group(),sharedGeo=sphereGeo(1.444,12,8),sharedMat=toyMat(0x73cbaa);
 raw.add(new THREE.Mesh(sharedGeo,sharedMat));const owner=new CourseResourceOwner(raw);
 const expected=new Set([...sharedCoreResources(),...sharedCourseBoxGeometries()]);
 const snap=owner.snapshot;let calls=0;const native=Math.random;Math.random=()=>{calls++;return native();};
 let first,second;try{first=owner.sharedSnapshot();second=owner.sharedSnapshot();}finally{Math.random=native;}
 assert.notEqual(first,second);assert.deepEqual(first,expected);assert.deepEqual(second,expected);assert.equal(calls,0);
 first.clear();assert.deepEqual(owner.sharedSnapshot(),expected);assert.deepEqual(owner.snapshot,snap);
 assert.ok(second.has(sharedGeo)&&second.has(sharedMat));
});
