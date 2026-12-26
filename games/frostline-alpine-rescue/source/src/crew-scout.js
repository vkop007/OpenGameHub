import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/** One exact CC0 Tevy v1 LOD1 parked scouting sled at the existing crew site.
 * The conservative circular radius covers the real baked horizontal mesh;
 * the original vehicle/radius stays in the existing fallback on load failure. */
export const CREW_SCOUT=Object.freeze({file:'snowmobile-v1-lod1.glb',sha256:'3104a8224053a5e8ac3886338e0990f046a0e2048c161c7ca26d4d282ddcc685',bytes:1078528,triangles:10778,primitives:17,materials:6,colliderRadius:1.77,fallbackRadius:2.4});
const NAMES=new Set(['snowmobile_body1','lamp','glass','screen','red','alloy']);
function floatAttribute(attribute){
 const data=new Float32Array(attribute.count*attribute.itemSize);
 // Decode normalized integer quantization before transforming to avoid
 // clamping translated vertices/normals or losing original UV precision.
 for(let i=0;i<attribute.count;i++)for(let k=0;k<attribute.itemSize;k++)data[i*attribute.itemSize+k]=attribute.getComponent(i,k);
 return new THREE.BufferAttribute(data,attribute.itemSize);
}
function parkedMaterial(original){
 const m=original.clone();
 // Only these named source surfaces are changed: no active false lights,
 // screen or costly transmission pass on an immobile stranded vehicle.
 if(['lamp','screen','red'].includes(m.name)){m.emissive?.setHex(0);m.emissiveIntensity=0;m.emissiveMap=null;}
 if(m.name==='glass'){if(m.isMeshPhysicalMaterial)m.transmission=0;m.transmissionMap=null;m.roughness=.38;m.transparent=false;m.opacity=1;m.depthWrite=true;}
 return m;
}
/** Actual stock GLTFLoader output only, no synthetic substitute. Both source
 * shape and body map presence must be valid or the mission keeps its old van.
 * A successful returned root is used exactly once. Original source objects
 * are not altered or disposed by this pure preparation function. */
export function prepareCrewScout(asset){
 const scene=asset?.scene;if(!scene?.isObject3D||asset.animations?.length)return null;
 const copies=[],outputs=[],clones=[];
 try{
  scene.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(scene,true),center=box.getCenter(new THREE.Vector3());center.y=box.min.y;
  const size=box.getSize(new THREE.Vector3());if(![...center.toArray(),...size.toArray()].every(Number.isFinite)||size.x<1.2||size.x>1.25||size.y<1.14||size.y>1.18||size.z<3.25||size.z>3.31)return null;
  const groups=new Map(),worldMatrix=new THREE.Matrix4();let primitives=0,triangles=0,horizontalRadius=0,vertexCount=0;
  scene.traverse(mesh=>{
   if(!mesh.isMesh)return;
   const g=mesh.geometry,mat=mesh.material;
   if(!mesh.visible||mesh.isInstancedMesh||mesh.isSkinnedMesh||mesh.morphTargetInfluences||Array.isArray(mat)||!mat?.isMeshStandardMaterial||!NAMES.has(mat.name)||!g?.isBufferGeometry||!g.index||g.index.count%3!==0||!g.attributes.position||!g.attributes.normal||g.drawRange.start!==0||g.drawRange.count<g.index.count||g.groups.length>1||mesh.matrixWorld.determinant()<=0||Object.values(g.morphAttributes||{}).some(v=>v.length!==0))throw Error('unexpected scout primitive');
   if(mat.name==='snowmobile_body1'&&!(mat.map?.isTexture&&mat.normalMap?.isTexture&&mat.roughnessMap?.isTexture&&g.attributes.uv))throw Error('scout source PBR maps unavailable');
   const copy=new THREE.BufferGeometry();copies.push(copy);for(const [name,attribute] of Object.entries(g.attributes)){if(!['position','normal','uv'].includes(name)||typeof attribute.getComponent!=='function')throw Error('unexpected scout attribute');copy.setAttribute(name,floatAttribute(attribute));}copy.setIndex(g.index.clone());
   worldMatrix.copy(mesh.matrixWorld);worldMatrix.elements[12]-=center.x;worldMatrix.elements[13]-=center.y;worldMatrix.elements[14]-=center.z;copy.applyMatrix4(worldMatrix);
   const p=copy.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);if(![x,y,z].every(Number.isFinite))throw Error('non-finite scout vertex');horizontalRadius=Math.max(horizontalRadius,Math.hypot(x,z));}
   primitives++;triangles+=g.index.count/3;vertexCount+=p.count;
   const list=groups.get(mat)||[];list.push(copy);groups.set(mat,list);
  });
  if(primitives!==CREW_SCOUT.primitives||triangles!==CREW_SCOUT.triangles||groups.size!==CREW_SCOUT.materials||new Set([...groups.keys()].map(m=>m.name)).size!==CREW_SCOUT.materials||horizontalRadius<1.70||horizontalRadius>CREW_SCOUT.colliderRadius)return null;
  const root=new THREE.Group();root.name='Parked stranded crew scout snowmobile / Tevy CC0';let mergedTriangles=0;
  for(const [original,parts] of groups){
   const geometry=mergeGeometries(parts,false);if(!geometry)throw Error('scout geometry merge failed');outputs.push(geometry);geometry.computeBoundingBox();geometry.computeBoundingSphere();mergedTriangles+=geometry.index.count/3;
   const material=parkedMaterial(original);clones.push(material);const mesh=new THREE.Mesh(geometry,material);mesh.name='Parked scout / '+original.name;mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
  }
  root.updateMatrixWorld(true);const finalBounds=new THREE.Box3().setFromObject(root,true);if(mergedTriangles!==triangles||Math.abs(finalBounds.min.y)>1e-5||root.children.length!==CREW_SCOUT.materials)throw Error('scout merged bounds invalid');
  copies.forEach(g=>g.dispose());copies.length=0;outputs.length=0;clones.length=0;
  return {root,stats:{kind:'snowmobile',source:'Tevy CC0 v1 LOD1',sourcePrimitives:primitives,mergedMeshes:root.children.length,triangles,vertices:vertexCount,width:size.x,height:size.y,length:size.z,horizontalRadius,colliderRadius:CREW_SCOUT.colliderRadius,sourcePbrMaps:true,parkedEmissionDisabled:true,glassTransmissionDisabled:true}};
 }catch{return null;}finally{for(const g of copies)g.dispose();for(const g of outputs)g.dispose();for(const m of clones)m.dispose();}
}
/** Loader-owned one-use source graph. Keep the successful baked material
 * texture references, release originals' geometry/material allocations. On
 * failure, release the asset's exclusive local textures as well. */
export function disposeCrewScoutSource(scene,keepTextures){
 const geometries=new Set(),materials=new Set(),textures=new Set();scene?.traverse(o=>{if(!o.isMesh)return;if(o.geometry)geometries.add(o.geometry);for(const m of(Array.isArray(o.material)?o.material:[o.material]))if(m){materials.add(m);if(!keepTextures)for(const value of Object.values(m))if(value?.isTexture)textures.add(value);}});for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
}
