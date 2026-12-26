import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
const vendor=new URL('../vendor/',import.meta.url),runtime=new URL('three.module.min.js',vendor).href;
registerHooks({resolve(s,c,next){if(s==='three')return{url:runtime,shortCircuit:true};if(s.startsWith('three/addons/'))return{url:new URL('addons/'+s.slice(13),vendor).href,shortCircuit:true};return next(s,c)}});
const THREE=await import(runtime);
const {buildMazeGraph,buildMaze3D,resolvePlayerCollisions,DOOR_WIDTH,WALL_HEIGHT,WALL_THICKNESS,DOOR_HEIGHT,HEX_RADIUS}=await import('../src/maze.js');
const graph=buildMazeGraph(),map=new THREE.Texture(),normal=new THREE.Texture(),rough=new THREE.Texture();
for(const t of [map,normal,rough])t.repeat.set(2.2,1.7);
const wall=new THREE.MeshStandardMaterial({map,normalMap:normal,roughnessMap:rough,aoMap:rough}),other=new THREE.MeshStandardMaterial();
const world=buildMaze3D(graph,{wall,floor:other,ceiling:other,doorLeaf:other,doorFrame:other}),groups=world.group.children.filter(x=>x.isInstancedMesh);
const [solid,jamb,lintel]=groups.slice(4,7),sideW=(HEX_RADIUS-DOOR_WIDTH)/2,sideOffset=DOOR_WIDTH/2+sideW/2,lintelH=WALL_HEIGHT-DOOR_HEIGHT;
test('real maze masonry retains original one draw group each, shared PBR maps and all physical doorway geometry counts',()=>{
 assert.equal(groups.length,10);assert.equal(graph.stats.roomCount,41);assert.equal(graph.stats.allRoomsHave4Doors,true);
 assert.equal(solid.material,wall);assert.equal(jamb.material,wall);assert.equal(lintel.material,wall);assert.equal(jamb.material.map,map);assert.equal(jamb.material.normalMap,normal);assert.equal(jamb.material.aoMap,rough);assert.equal(jamb.material.roughnessMap,rough);
 assert.equal(jamb.count,world.doors.length);assert.equal(lintel.count,world.doors.length);assert.equal(jamb.geometry.attributes.position.count,48);assert.equal(jamb.geometry.index.count,72);assert.equal(solid.geometry.index.count,36);assert.equal(lintel.geometry.index.count,36);
 assert.deepEqual(map.repeat.toArray(),[2.2,1.7]);assert.deepEqual(normal.repeat.toArray(),[2.2,1.7]);assert.deepEqual(rough.repeat.toArray(),[2.2,1.7]);
 const manifest=JSON.parse(readFileSync(new URL('../assets/manifest.json',import.meta.url),'utf8'));assert.equal(manifest.textures.castle_brick_07.repeatMeters,2.5);assert.equal(manifest.textures.castle_brick_07.license,'CC0');
});
test('exact real paired jamb world mesh matches both original independently-instanced boxes, index winding/normals and conservative bounds',()=>{
 const oldGeo=new THREE.BoxGeometry(sideW+.08,WALL_HEIGHT,WALL_THICKNESS),oldP=oldGeo.attributes.position,newP=jamb.geometry.attributes.position,oldN=oldGeo.attributes.normal,newN=jamb.geometry.attributes.normal;
 const translation=new THREE.Vector3(),matrix=new THREE.Matrix4(),expected=new THREE.Matrix4(),q=new THREE.Quaternion(),a=new THREE.Vector3(),b=new THREE.Vector3(),scale=new THREE.Vector3(1,1,1);
 jamb.computeBoundingBox();jamb.computeBoundingSphere();
 let maxError=0,vertices=0;
 for(let i=0;i<world.doors.length;i++){
  const d=world.doors[i];jamb.getMatrixAt(i,matrix);q.setFromEuler(d.pivot.rotation);
  for(let part=0;part<2;part++){
   translation.copy(d.center).setY(WALL_HEIGHT/2).addScaledVector(d.tangent,part===0?-sideOffset:sideOffset);
   expected.compose(translation,q,scale);expected.fromArray(new Float32Array(expected.elements));
   for(let j=0;j<oldP.count;j++){
    const v=part*oldP.count+j;a.fromBufferAttribute(oldP,j).applyMatrix4(expected);b.fromBufferAttribute(newP,v).applyMatrix4(matrix);
    maxError=Math.max(maxError,a.distanceTo(b));assert.ok(jamb.boundingBox.containsPoint(b));assert.ok(b.distanceTo(jamb.boundingSphere.center)<=jamb.boundingSphere.radius+1e-7);
    a.fromBufferAttribute(oldN,j).transformDirection(expected);b.fromBufferAttribute(newN,v).transformDirection(matrix);assert.ok(a.distanceTo(b)<1e-8);vertices++;
   }
   for(let j=0;j<oldGeo.index.count;j++)assert.equal(jamb.geometry.index.getX(part*oldGeo.index.count+j),oldGeo.index.getX(j)+part*oldP.count);
  }
 }
 assert.ok(vertices>4000);assert.ok(maxError<2e-5,'world geometry error '+maxError);
});
test('actual all six face orientations are unchanged and effective physical 2.5m density / front-back shared mortar phase',()=>{
 const parts=[{geo:solid.geometry,stock:new THREE.BoxGeometry(HEX_RADIUS+.14,WALL_HEIGHT,WALL_THICKNESS),y:WALL_HEIGHT/2,count:1},
 {geo:jamb.geometry,stock:new THREE.BoxGeometry(sideW+.08,WALL_HEIGHT,WALL_THICKNESS),y:WALL_HEIGHT/2,count:2},
 {geo:lintel.geometry,stock:new THREE.BoxGeometry(DOOR_WIDTH+.16,lintelH,WALL_THICKNESS+.04),y:DOOR_HEIGHT+lintelH/2,count:1}];
 let samples=0;
 for(const part of parts){
  const p=part.geo.attributes.position,n=part.geo.attributes.normal,uv=part.geo.attributes.uv,old=part.stock.attributes.uv,oldN=part.stock.attributes.normal,oldP=part.stock.attributes.position;
  for(let k=0;k<part.count;k++){
   for(let i=0;i<24;i++){
    const j=k*24+i,nz=n.getZ(j);if(Math.abs(nz)>.5){assert.ok(Math.abs(uv.getX(j)*2.2-nz*p.getX(j)/2.5)<1e-6);assert.ok(Math.abs(uv.getY(j)*1.7-(p.getY(j)+part.y)/2.5)<1e-6)}
    for(let l=i+1;l<24;l++){
     if(oldN.getX(i)!==oldN.getX(l)||oldN.getY(i)!==oldN.getY(l)||oldN.getZ(i)!==oldN.getZ(l))continue;
     const k2=k*24+l,oldU=old.getX(l)-old.getX(i),oldV=old.getY(l)-old.getY(i),du=(uv.getX(k2)-uv.getX(j))*2.2,dv=(uv.getY(k2)-uv.getY(j))*1.7;
     const meters=new THREE.Vector3().fromBufferAttribute(oldP,i).distanceTo(new THREE.Vector3().fromBufferAttribute(oldP,l));
     if(oldU&&oldV===0){assert.ok(oldU*du>0&&Math.abs(dv)<1e-7);assert.ok(Math.abs(meters/Math.abs(du)-2.5)<1e-5);samples++}
     if(oldV&&oldU===0){assert.ok(oldV*dv>0&&Math.abs(du)<1e-7);assert.ok(Math.abs(meters/Math.abs(dv)-2.5)<1e-5);samples++}
    }
   }
  }
 }
 assert.equal(samples,96);
});
