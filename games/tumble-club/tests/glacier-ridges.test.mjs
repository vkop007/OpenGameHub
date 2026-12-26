import {test} from "node:test";
import assert from "node:assert/strict";
import {createGlacierRidges} from "../src/game/glacierRidges.ts";
import {WATER_Y} from "../src/game/core.ts";
test("one bounded static shadowless fogged Frost horizon mesh, no texture or play corridor",()=>{
 const mesh=createGlacierRidges(260),p=mesh.geometry.getAttribute("position"),c=mesh.geometry.getAttribute("color");
 assert.equal(p.count/3,704);assert.equal(c.count,p.count);assert.ok(!mesh.castShadow&&!mesh.receiveShadow&&mesh.material.fog&&mesh.material.vertexColors&&!mesh.material.map&&!mesh.material.toneMapped);
 assert.equal(mesh.children.length,0);assert.equal(mesh.geometry.userData.own,true);
 for(let i=0;i<p.count;i++){
  assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)));
  assert.ok(Math.abs(p.getX(i))>44,"distant-only corridor");
  assert.ok(p.getY(i)>WATER_Y-.61&&p.getY(i)<WATER_Y+47);
  for(const x of [c.getX(i),c.getY(i),c.getZ(i)])assert.ok(x>=0&&x<=1);
 }
 mesh.geometry.dispose();mesh.material.dispose();
});
test("deterministic original shape, no random terrain choice; finite and source-bounded for all course lengths",()=>{
 const a=createGlacierRidges(267),b=createGlacierRidges(267);
 assert.deepEqual(a.geometry.getAttribute("position").array,b.geometry.getAttribute("position").array);
 assert.deepEqual(a.geometry.getAttribute("color").array,b.geometry.getAttribute("color").array);
 for(const l of [NaN,2,10000]){
  const m=createGlacierRidges(l);assert.ok(Number.isFinite(m.geometry.boundingSphere.radius)&&m.geometry.boundingSphere.radius<430);
  assert.equal(m.geometry.getAttribute("position").count,a.geometry.getAttribute("position").count);m.geometry.dispose();m.material.dispose();
 }
 a.geometry.dispose();a.material.dispose();b.geometry.dispose();b.material.dispose();
});
test("existing near course stays outside ridge geometry; both ranges belong to forward horizon not foreground overlap",()=>{
 const m=createGlacierRidges(267),p=m.geometry.getAttribute("position");
 let left=0,right=0,near=0,far=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i);if(x<0)left++;else right++;if(Math.abs(x)<115)near++;else far++;
 }
 assert.equal(left,right);assert.ok(near>0&&far>0);assert.ok(m.geometry.boundingBox.min.z<-350&&m.geometry.boundingBox.max.z>50);m.geometry.dispose();m.material.dispose();
});
