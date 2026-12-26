import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
type Source={mesh:THREE.Mesh;parent:THREE.Object3D};
export interface HatBatchStats {sources:number;batches:number;drawsSaved:number;}
export interface HatBatch {
  readonly stats:HatBatchStats;
  /** Reversible inspection of the same authored meshes on their live
   * animated parents. Ordinary play leaves all original sources detached. */
  showOriginal(value:boolean):void;
  dispose():void;
}
function sameGeometry(a:THREE.BufferGeometry,b:THREE.BufferGeometry){
  if(a===b)return true;
  const aa=Object.keys(a.attributes),bb=Object.keys(b.attributes);
  if(aa.length!==bb.length||!a.index||!b.index||a.index.count!==b.index.count)return false;
  for(const key of aa){
    const x=a.attributes[key],y=b.attributes[key];
    if(!y||x.itemSize!==y.itemSize||x.normalized!==y.normalized||x.array.length!==y.array.length||x.array.some((v,i)=>v!==y.array[i]))return false;
  }
  return a.index.array.every((v,i)=>v===b.index!.array[i]);
}

/** Batch only compatible opaque direct child meshes under the same
 * existing animated parent. Unlike generic world batching, all known hat
 * geometry is indexed: keep indices instead of expanding triangle arrays.
 * Exact byte-identical geometry is eligible for local instancing. */
export function batchHatMeshes(parents:readonly THREE.Object3D[]):HatBatch{
  const sources:Source[]=[],created:THREE.Mesh[]=[],owned:THREE.BufferGeometry[]=[];
  for(const parent of parents){
    const buckets=new Map<string,THREE.Mesh[]>();
    for(const child of [...parent.children]){
      if(!(child instanceof THREE.Mesh)||child instanceof THREE.InstancedMesh||child instanceof THREE.SkinnedMesh||
        child.children.length||!child.visible||Array.isArray(child.material)||!child.material.visible||child.material.transparent||
        child.material.alphaHash||child.material.opacity!==1||!child.geometry.index||child.customDepthMaterial||child.customDistanceMaterial||
        child.geometry.drawRange.start!==0||child.geometry.drawRange.count!==Infinity||child.morphTargetInfluences||
        child.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender||child.onAfterRender!==THREE.Object3D.prototype.onAfterRender||
        Object.keys(child.geometry.morphAttributes).length)continue;
      const attributes=Object.entries(child.geometry.attributes) as [string,THREE.BufferAttribute|THREE.InterleavedBufferAttribute][];
      if(attributes.some(([,a])=>(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute))continue;
      child.updateMatrix();if(child.matrix.determinant()<=0)continue;
      const signature=attributes.sort(([a],[b])=>a.localeCompare(b)).map(([key,a])=>[key,a.itemSize,a.normalized,(a as THREE.BufferAttribute).array.constructor.name].join(":")).join(",");
      const k=[child.material.uuid,child.castShadow,child.receiveShadow,child.renderOrder,child.layers.mask,child.frustumCulled,signature].join(":");
      const list=buckets.get(k)??[];list.push(child);buckets.set(k,list);
    }
    for(const group of buckets.values()){
      if(group.length<2)continue;
      const sample=group[0];let mesh:THREE.Mesh;
      if(group.every(m=>sameGeometry(sample.geometry,m.geometry))){
        const inst=new THREE.InstancedMesh(sample.geometry,sample.material,group.length);
        group.forEach((m,k)=>inst.setMatrixAt(k,m.matrix));inst.instanceMatrix.needsUpdate=true;inst.computeBoundingBox();inst.computeBoundingSphere();mesh=inst;
      }else{
        const geometries=group.map(m=>{const g=m.geometry.clone();g.clearGroups();return g.applyMatrix4(m.matrix);});
        const merged=mergeGeometries(geometries,false);geometries.forEach(g=>g.dispose());
        if(!merged)continue;
        merged.computeBoundingBox();merged.computeBoundingSphere();owned.push(merged);mesh=new THREE.Mesh(merged,sample.material);
      }
      mesh.name="Local hat ornament batch ("+group.length+")";mesh.castShadow=sample.castShadow;mesh.receiveShadow=sample.receiveShadow;
      mesh.renderOrder=sample.renderOrder;mesh.layers.mask=sample.layers.mask;mesh.frustumCulled=sample.frustumCulled;
      for(const m of group){sources.push({mesh:m,parent});m.removeFromParent();}
      parent.add(mesh);created.push(mesh);
    }
  }
  // The detached source meshes are not traversed or submitted. Retain
  // their original parent and transform for exact A/B and owned disposal.
  const destinations=created.map(m=>m.parent!);
  let original=false,disposed=false;
  const showOriginal=(value:boolean)=>{
    if(disposed||value===original)return;original=value;
    if(value){created.forEach(m=>m.removeFromParent());for(const s of sources)s.parent.add(s.mesh);}
    else{for(const s of sources)s.mesh.removeFromParent();created.forEach((m,i)=>destinations[i].add(m));}
  };
  return {
    stats:{sources:sources.length,batches:created.length,drawsSaved:sources.length-created.length},
    showOriginal,
    dispose(){
      if(disposed)return;
      // Restore originals so the BeanVisual owner releases exact owned
      // original hat geometries, then dispose only our added GPU resources.
      showOriginal(true);disposed=true;for(const m of created){m.removeFromParent();if(m instanceof THREE.InstancedMesh)m.dispose();}
      for(const g of owned)g.dispose();
      sources.length=0;created.length=0;owned.length=0;
    },
  };
}
