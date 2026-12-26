import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {batchHatMeshes} from "../src/game/hatBatch.ts";

test("identical indexed ornaments instance under the original parent, reversible without scene traversal of detached originals",()=>{
 const parent=new THREE.Group(),mat=new THREE.MeshStandardMaterial(),geo=new THREE.BoxGeometry(1,1,1);
 const a=new THREE.Mesh(geo,mat),b=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),mat);
 a.position.x=-2;b.position.x=2;parent.add(a,b);
 const batch=batchHatMeshes([parent]);
 assert.deepEqual(batch.stats,{sources:2,batches:1,drawsSaved:1});
 assert.equal(parent.children.length,1);const mesh=parent.children[0];assert.ok(mesh.isInstancedMesh);assert.equal(mesh.count,2);assert.equal(mesh.geometry,geo);assert.equal(mesh.material,mat);
 assert.equal(a.parent,null);assert.equal(b.parent,null);
 const matrix=new THREE.Matrix4();mesh.getMatrixAt(1,matrix);assert.equal(matrix.elements[12],2);
 batch.showOriginal(true);assert.deepEqual(parent.children,[a,b]);
 batch.showOriginal(false);assert.deepEqual(parent.children,[mesh]);
 let released=0;mesh.addEventListener("dispose",()=>released++);
 batch.dispose();batch.dispose();assert.equal(released,1);assert.deepEqual(parent.children,[a,b]);
});
test("mixed compatible geometry remains indexed, with exact submitted triangles; only added geometry disposed",()=>{
 const parent=new THREE.Group(),mat=new THREE.MeshStandardMaterial(),a=new THREE.Mesh(new THREE.ConeGeometry(1,2,7),mat),b=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),mat);
 a.rotation.z=.3;b.position.y=2;parent.add(a,b);const triangles=(a.geometry.index.count+b.geometry.index.count)/3;
 let originalDisposals=0;for(const m of [a,b])m.geometry.addEventListener("dispose",()=>originalDisposals++);
 const batch=batchHatMeshes([parent]),merged=parent.children[0];
 assert.equal(batch.stats.drawsSaved,1);assert.ok(merged.geometry.index);assert.equal(merged.geometry.index.count/3,triangles);assert.equal(merged.material,mat);
 let addedDisposals=0;merged.geometry.addEventListener("dispose",()=>addedDisposals++);
 batch.dispose();assert.equal(addedDisposals,1);assert.equal(originalDisposals,0);assert.deepEqual(parent.children,[a,b]);
});
test("no cross-parent merge; animated spinner remains under original group, unsupported/transparent/reflected sources stay",()=>{
 const hat=new THREE.Group(),spinner=new THREE.Group(),mat=new THREE.MeshStandardMaterial(),transparent=new THREE.MeshStandardMaterial({transparent:true});
 const a=new THREE.Mesh(new THREE.BoxGeometry(),mat),b=new THREE.Mesh(new THREE.BoxGeometry(),mat),leaf=new THREE.Mesh(new THREE.BoxGeometry(),mat);
 const ghost=new THREE.Mesh(new THREE.BoxGeometry(),transparent),mirror=new THREE.Mesh(new THREE.BoxGeometry(),mat),unindexed=new THREE.Mesh(new THREE.BoxGeometry().toNonIndexed(),mat);
 mirror.scale.x=-1;hat.add(spinner,leaf,ghost,mirror,unindexed);spinner.add(a,b);spinner.rotation.y=.7;
 const batch=batchHatMeshes([hat,spinner]);
 assert.equal(batch.stats.drawsSaved,1);assert.equal(spinner.parent,hat);assert.equal(spinner.rotation.y,.7);assert.equal(spinner.children.length,1);
 for(const m of [leaf,ghost,mirror,unindexed])assert.equal(m.parent,hat);
 batch.dispose();assert.deepEqual(spinner.children,[a,b]);
});
