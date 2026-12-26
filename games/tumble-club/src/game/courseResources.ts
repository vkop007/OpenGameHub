import * as THREE from "three";
import { sharedCoreResources } from "./core";
import { sharedCourseBoxGeometries } from "./course";

export type CourseResource=THREE.BufferGeometry|THREE.Material|THREE.Texture;

function cachedResources(){
  const result=sharedCoreResources();
  for(const g of sharedCourseBoxGeometries())result.add(g);
  return result;
}

/** Existing raw courses contain ordinary MeshGeometry and direct material
 * texture slots. Do not adopt Sprite/Line/Points/Instance ownership, nested
 * shader uniforms, dynamic balls, renderer targets, or dressed/batched art. */
export function collectCourseMeshResources(root:THREE.Object3D,rawOnly=false){
  const result=new Set<CourseResource>();
  root.traverse(o=>{
    const mesh=o as THREE.Mesh;
    if(rawOnly){
      if(!mesh.isMesh||(o as THREE.InstancedMesh).isInstancedMesh||(o as THREE.SkinnedMesh).isSkinnedMesh)return;
    }else if(!mesh.isMesh&&!(o as THREE.Line).isLine&&!(o as THREE.Points).isPoints&&!(o as THREE.Sprite).isSprite)return;
    if(mesh.geometry?.isBufferGeometry)result.add(mesh.geometry);
    for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
      if(!m?.isMaterial)continue;
      result.add(m);
      for(const v of Object.values(m))if(v&&(v as THREE.Texture).isTexture)result.add(v as THREE.Texture);
    }
  });
  return result;
}

type ResourceCounts={geometries:number;materials:number;textures:number};
const counts=():ResourceCounts=>({geometries:0,materials:0,textures:0});
function count(r:CourseResource,out:ResourceCounts){
  if((r as THREE.BufferGeometry).isBufferGeometry)out.geometries++;
  else if((r as THREE.Material).isMaterial)out.materials++;
  else if((r as THREE.Texture).isTexture)out.textures++;
}

/** Capture only the newly authored raw course BEFORE any decorators or
 * batching can swap, detach, or themselves dispose original resources.
 * Shared caches are excluded by actual identity; a local once-only dispose
 * listener observes e.g. existing geyser-column replacement. No new THREE
 * objects or RNG calls, and no renderer/GPU allocation inference. */
export class CourseResourceOwner{
  private pending=new Map<CourseResource,()=>void>();
  private original=counts();
  private alreadyDisposed=counts();
  private released=counts();
  private protected=counts();
  private failed=counts();
  private retired=false;
  constructor(raw:THREE.Object3D){
    const shared=cachedResources();
    for(const r of collectCourseMeshResources(raw,true)){
      if(shared.has(r))continue;
      count(r,this.original);
      const observed=()=>{
        if(this.pending.delete(r))count(r,this.alreadyDisposed);
        r.removeEventListener("dispose",observed);
      };
      this.pending.set(r,observed);
      r.addEventListener("dispose",observed);
    }
  }
  /** Call only after the old course root and batches are detached and old
   * decorator references restored/released. The active scene and all current
   * known caches are protective identities, never retire a surviving object.
   * If a future author explicitly shares an untracked resource with a live
   * mesh, leave it alone rather than risk corrupting the active scene. */
  retire(active:THREE.Object3D){
    if(this.retired)return;
    this.retired=true;
    const protectedNow=cachedResources();
    for(const r of collectCourseMeshResources(active))protectedNow.add(r);
    for(const [r,observed] of this.pending){
      r.removeEventListener("dispose",observed);
      if(protectedNow.has(r)){count(r,this.protected);continue;}
      try{r.dispose();count(r,this.released);}
      catch{/* a graphics error must not leave later owned resources attached to observers */count(r,this.failed);}
    }
    this.pending.clear();
  }
  /** Read-only diagnostic: return a fresh set of existing cached identities. */
  sharedSnapshot(){return cachedResources();}
  get snapshot(){
    const pending=counts();for(const r of this.pending.keys())count(r,pending);
    return {original:{...this.original},alreadyDisposed:{...this.alreadyDisposed},released:{...this.released},protected:{...this.protected},failed:{...this.failed},pending,retired:this.retired};
  }
}
