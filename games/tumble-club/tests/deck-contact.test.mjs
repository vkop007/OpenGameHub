import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {deckPixels,deckGeometry,deckEligible,DeckFinish} from "../src/game/deckFinish.ts";
import {contactShadowPixels,makeContactShadowTexture,contactShadowProfile} from "../src/game/contactShadow.ts";
test("original deck texture deterministic and periodically darker seam, theme colors preserved",()=>{
 const n=256;
 for(const style of ["cove","frost","forge"]){
  const data=deckPixels(style,n);assert.equal(data.length,n*n*4);assert.deepEqual(data,deckPixels(style,n));
  const sample=(x,y,k=0)=>data[(y*n+x)*4+k];
  for(let y=0;y<n;y+=9){assert.ok(Math.abs(sample(0,y)-sample(n-1,y))<=7);assert.equal(sample(5,y,3),255);}
  assert.ok(sample(0,100)<sample(125,100)-25);
  if(style==="cove")assert.ok(sample(125,100,0)>sample(125,100,2)+45);
  if(style==="frost")assert.ok(sample(125,100,2)>sample(125,100,0));
 }
});
test("secondary metre-scale UV leaves original vertex, index, normal, and UV buffers exact",()=>{
 const g=new THREE.BoxGeometry(14,.3,8,2,1,2),copy=deckGeometry(g);
 for(const name of Object.keys(g.attributes))assert.deepEqual(copy.getAttribute(name).array,g.getAttribute(name).array);
 assert.deepEqual(copy.index.array,g.index.array);assert.equal(g.getAttribute("uv1"),undefined);
 const a=copy.getAttribute("position"),uv=copy.getAttribute("uv1");
 for(let i=0;i<a.count;i++){
   assert.ok(Math.abs(uv.getX(i)-(a.getX(i)/2.8+.5))<1e-6);
   assert.ok(Math.abs(uv.getY(i)-(a.getZ(i)/2.8+.5))<1e-6);
 }
 g.dispose();copy.dispose();
});
test("actual deck finish applies only explicit valid grip surfaces, shares clones, preserves geometry topology and resets",()=>{
 const g=new THREE.BoxGeometry(6,.3,8),mat=new THREE.MeshPhysicalMaterial({color:0xfff1d6,roughness:.45,clearcoat:.4});
 const mesh=()=>{const m=new THREE.Mesh(g,mat);m.userData.deckFinish=true;return m;};
 const a=mesh(),b=mesh(),ice=mesh(),belt=mesh(),untagged=new THREE.Mesh(g,mat);
 const ss=[{mesh:a,tag:"start"},{mesh:b,tag:"lift"},{mesh:ice,tag:"ice",friction:.16},{mesh:belt,tag:"belt",belt:3},{mesh:untagged}];
 assert.equal(deckEligible(ss[2]),false);assert.equal(deckEligible(ss[3]),false);
 const art=new DeckFinish();
 for(const style of ["cove","frost","forge"]){
  art.dress({level:{style},surfaces:ss});
  assert.equal(art.snapshot.decks,2);assert.equal(art.snapshot.geometries,1);assert.equal(art.snapshot.materials,1);assert.equal(art.snapshot.triangles,24);
  assert.equal(a.material,b.material);assert.equal(a.geometry,b.geometry);assert.notEqual(a.material,mat);assert.notEqual(a.geometry,g);
  assert.equal(a.material.isMeshPhysicalMaterial,undefined);
  assert.ok(a.material.roughness>=.70);assert.equal(a.material.color.getHex(),mat.color.getHex());
  assert.equal(a.material.map.colorSpace,THREE.SRGBColorSpace);assert.equal(a.material.map.channel,1);
  assert.equal(a.material.map.generateMipmaps,true);assert.equal(a.material.map.minFilter,THREE.LinearMipmapLinearFilter);
  assert.equal(a.geometry.getAttribute("position").count,g.getAttribute("position").count);
  assert.equal(ice.material,mat);assert.equal(belt.material,mat);assert.equal(untagged.material,mat);
 }
 art.dispose();assert.equal(a.material,mat);assert.equal(a.geometry,g);assert.equal(b.material,mat);assert.equal(art.snapshot.decks,0);
 g.dispose();mat.dispose();
});
test("pre-existing themed StageArt stationary material is included, preserve actual Frost/Forge map and UV while replacing Cove",()=>{
 const g=new THREE.BoxGeometry(8,.3,9),authored=new THREE.DataTexture(new Uint8Array(16),2,2);
 const mat=new THREE.MeshPhysicalMaterial({color:0xeef6ff,map:authored,roughness:.5,metalness:.1,clearcoat:.25});
 const top=new THREE.Mesh(g,mat);top.userData.deckFinish=true;
 const art=new DeckFinish(),course={level:{style:"cove"},surfaces:[{mesh:top,tag:"start"}]};
 for(const style of ["cove","frost","forge"]){
  course.level.style=style;art.dress(course);assert.equal(art.snapshot.decks,1);
  assert.notEqual(top.material,mat);assert.ok(top.material.isMeshStandardMaterial);
  if(style==="cove"){assert.notEqual(top.material.map,authored);assert.ok(top.geometry.attributes.uv1);assert.notEqual(top.geometry,g);}
  else{assert.equal(top.material.map,authored);assert.equal(top.geometry,g);assert.equal(top.material.metalness,mat.metalness);}
 }
 art.dispose();assert.equal(top.material,mat);assert.equal(top.geometry,g);g.dispose();mat.dispose();authored.dispose();
});
test("single existing contact quad texture has dark center, smooth alpha falloff and finite altitude profile",()=>{
 const size=128,data=contactShadowPixels(size),alpha=(x,y)=>data[(y*size+x)*4+3];
 assert.ok(alpha(64,64)>=185);assert.ok(alpha(92,64)<alpha(64,64)/2);assert.equal(alpha(127,127),0);
 const tex=makeContactShadowTexture();assert.equal(tex.image.data.length,size*size*4);assert.ok(tex.generateMipmaps);tex.dispose();
 const ground=contactShadowProfile(0,true),jump=contactShadowProfile(2,false),high=contactShadowProfile(8,false),invalid=contactShadowProfile(NaN,false);
 assert.ok(ground.opacity>jump.opacity&&jump.opacity>high.opacity);assert.ok(ground.x<jump.x&&jump.y<high.y);
 assert.ok(Object.values(invalid).every(Number.isFinite));assert.ok(invalid.opacity<.01);
});
