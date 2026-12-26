import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {getScannedLods,chooseHeroRocks,staticProp,detailMesh,createDetailController,mergeLocalStatic} from '../src/premium-scenery.js';
import {buildRoad} from '../src/world.js';

test('scanned LODs align to same placement envelope and share material',()=>{
 const root=new THREE.Group(),m=new THREE.MeshStandardMaterial();
 let h=new THREE.Mesh(new THREE.BoxGeometry(3,1.5,2),m),l=new THREE.Mesh(new THREE.BoxGeometry(3,1.5,2,1,1,1),m);h.name='hero';l.name='medium';root.add(h,l);
 const lod=getScannedLods(root,{normalize:true});assert(lod);
 assert.equal(lod.hero.boundingBox.min.x,-1);assert.equal(lod.hero.boundingBox.max.y,1);assert.equal(lod.medium.boundingBox.max.z,1);
 assert.equal(h.geometry.parameters.width,3);assert.notEqual(lod.material,m);
});

test('roadside scan placement is deterministic and selects no rocks in safe driving lane',()=>{
 const road=buildRoad(),rocks=[];
 for(let i=5;i<road.route.length-2;i+=8){const p=road.route[i],f=road.frame(i);for(const side of [-1,1])for(const distance of [6,18,21,50])rocks.push({x:p.x+f.nx*distance*side,z:p.z+f.nz*distance*side,sx:2,sy:1,sz:1.8});}
 const a=chooseHeroRocks(rocks,road),b=chooseHeroRocks(rocks,road);assert.deepEqual([...a],[...b]);assert(a.size>15&&a.size<70);for(const rock of a){const n=road.nearest(rock.x,rock.z);assert(n.distance>=13&&n.distance<=38);}
});

test('static multi-part PBR prop preserves authored transform and sit height',()=>{
 const root=new THREE.Group(),m=new THREE.MeshStandardMaterial();const a=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),m),b=new THREE.Mesh(new THREE.BoxGeometry(.5,.5,.5),m);b.position.set(1,1,0);root.add(a,b);const prop=staticProp(root);assert(prop);assert.equal(prop.geometry.index.count,72);assert(prop.size.x>1.5);
 const detail=detailMesh(prop,{y:3,scale:2});assert.equal(detail.position.y+prop.minY*detail.scale.y,3);assert.equal(detail.material,m);
});

test('scenic LOD never draws fallback plus detail together and Low never keeps hero mesh',()=>{
 const root=new THREE.Group(),a=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial()),b=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());const lods={hero:new THREE.BoxGeometry(1,1,1,3,3,3),medium:b.geometry};root.add(a,b);
 const c=createDetailController();c.register({root,legacy:a,detail:b,lods,distance:{low:30,medium:80,high:120},shadow:true});assert(a.visible&&!b.visible);assert.equal(c.protectedRoots.length,2);
 c.update(new THREE.Vector3(0,0,52),'high');assert(!a.visible&&b.visible);assert.equal(b.geometry,lods.hero);
 c.update(new THREE.Vector3(0,0,3),'low');assert(b.visible&&!a.visible);assert.equal(b.geometry,lods.medium);assert(!b.castShadow);
 c.update(new THREE.Vector3(0,0,37),'low');assert(b.visible);c.update(new THREE.Vector3(0,0,43),'low');assert(a.visible&&!b.visible);
 c.update(new THREE.Vector3(0,0,30),'medium');c.setEnabled(false);assert(a.visible&&!b.visible);c.setEnabled(true);assert(!a.visible&&b.visible);
});

test('toggleable legacy group batching retains parent transform and correct triangle count',()=>{
 const scene=new THREE.Scene(),group=new THREE.Group();scene.add(group);group.position.set(8,2,10);group.rotation.y=.4;const material=new THREE.MeshStandardMaterial();
 for(let i=0;i<3;i++){let m=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),material);m.position.x=i;group.add(m);}
 const before=new THREE.Box3().setFromObject(group);assert.equal(mergeLocalStatic(group),2);assert.equal(group.children.length,1);const after=new THREE.Box3().setFromObject(group);assert(before.min.distanceTo(after.min)<1e-5);assert(before.max.distanceTo(after.max)<1e-5);assert.equal(group.children[0].geometry.index.count,108);
});

test('independent animated clones share assets but not transform/mixer state; hidden objective stops ticking',async()=>{
 const {createHiker}=await import('../src/premium-scenery.js');const src=new THREE.Group(),body=new THREE.Mesh(new THREE.BoxGeometry(.6,1.8,.4),new THREE.MeshStandardMaterial());body.name='Body';body.position.y=.9;src.add(body);
 const idle=new THREE.AnimationClip('idle',1,[new THREE.NumberKeyframeTrack('Body.position[x]',[0,.5,1],[0,.08,0])]);const wave=new THREE.AnimationClip('wave',1,[new THREE.NumberKeyframeTrack('Body.position[x]',[0,.5,1],[0,.15,0])]);
 const a=createHiker({scene:src,animations:[idle,wave]},{variant:0}),b=createHiker({scene:src,animations:[idle,wave]},{variant:1});assert(a&&b);const aa=a.root.getObjectByName('Body'),bb=b.root.getObjectByName('Body');assert.equal(aa.geometry,bb.geometry);assert.notEqual(aa,bb);assert.notEqual(a.mixer,b.mixer);
 const root=new THREE.Group(),legacy=new THREE.Group();root.add(legacy,a.root);const c=createDetailController();c.register({root,legacy,detail:a.root,animate:a.update,distance:{low:20,medium:40,high:60}});const cam=new THREE.Vector3(0,0,2);const before=aa.position.x;c.update(cam,'medium',.1);assert.notEqual(aa.position.x,before);const hidden=aa.position.x;root.visible=false;c.update(cam,'medium',.1);assert.equal(aa.position.x,hidden);root.visible=true;c.update(cam,'medium',.1);assert.notEqual(aa.position.x,hidden);
});

test('repeated medical/cabinet props keep exact local placement in one instanced draw',async()=>{
 const {instanceLocalProps}=await import('../src/premium-scenery.js');const g=new THREE.Group(),geo=new THREE.BoxGeometry(2,1,1),mat=new THREE.MeshStandardMaterial();
 for(let i=0;i<4;i++){const m=new THREE.Mesh(geo,mat);m.position.set(i*3,i*.1,0);m.rotation.y=i*.2;g.add(m);}
 const before=new THREE.Box3().setFromObject(g);const mesh=instanceLocalProps(g);assert(mesh.isInstancedMesh&&mesh.count===4);assert.equal(g.children.length,1);assert.equal(mesh.geometry,geo);const after=new THREE.Box3().setFromObject(g);assert(before.min.distanceTo(after.min)<1e-5&&before.max.distanceTo(after.max)<1e-5);
});
