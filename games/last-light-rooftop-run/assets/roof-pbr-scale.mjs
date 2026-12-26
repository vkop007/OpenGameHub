// Physical texel-scale correction for the engine's existing native roof/solid
// BoxGeometry. No new material, texture, geometry, attributes or draw groups.
// The original credited Poly Haven square PBR maps (all 1024² in this game)
// cover these real-world widths. Corrugated width 1.12m from 16K/146.3px/cm;
// its asset page rounds to 1.1m. Retain each original face UV orientation.
export const TILE_METRES=Object.freeze({
 asphalt_roof:3,concrete_roof:2,corrugated_metal:1.12,
 weathered_metal:.5,wood_planks:1,facade_concrete:1.5
});
const near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-6;
const metric=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1e-6,Math.abs(b)*2e-6);
const fallback=()=>({status:'fallback'});
const texGood=(t,rx,ry)=>t?.isTexture===true&&t.wrapS===1000&&t.wrapT===1000&&t.channel===0&&t.matrixAutoUpdate===true&&near(t.repeat?.x,rx)&&near(t.repeat?.y,ry)&&near(t.offset?.x,0)&&near(t.offset?.y,0)&&near(t.center?.x,0)&&near(t.center?.y,0)&&near(t.rotation,0)&&t.image?.width===1024&&t.image?.height===1024;
function point(a,i){return [a.getX(i),a.getY(i),a.getZ(i)]}
function dist(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);}
export function applyBoxPbrScale(mesh,material,key){
 const tile=Object.hasOwn(TILE_METRES,key)?TILE_METRES[key]:null,g=mesh?.geometry;
 if(!tile||mesh?.material!==material||!material?.isMeshStandardMaterial||material.transparent||material.vertexColors||material.side!==0||!g?.isBufferGeometry||g.type!=='BoxGeometry'||!mesh.isMesh||mesh.children.length||!near(mesh.scale.x,1)||!near(mesh.scale.y,1)||!near(mesh.scale.z,1))return fallback();
 const rx=material.map?.repeat?.x,ry=material.map?.repeat?.y;
 if(!Number.isFinite(rx)||!Number.isFinite(ry)||rx<=0||ry<=0||![material.map,material.normalMap,material.roughnessMap].every(t=>texGood(t,rx,ry)))return fallback();
 const p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv'),ix=g.getIndex(),dims=[g.parameters?.width,g.parameters?.height,g.parameters?.depth];
 if(!dims.every(x=>Number.isFinite(x)&&x>0&&x<=100)||p?.count!==24||n?.count!==24||uv?.count!==24||ix?.count!==36||p.itemSize!==3||n.itemSize!==3||uv.itemSize!==2||ix.itemSize!==1||!(uv.array instanceof Float32Array)||g.groups.length!==6||g.parameters.widthSegments!==1||g.parameters.heightSegments!==1||g.parameters.depthSegments!==1)return fallback();
 const plan=new Float32Array(uv.array.length),used=new Set(),norms=new Set(),faces=[];
 for(let f=0;f<6;f++){
  const gr=g.groups[f];if(gr.start!==6*f||gr.count!==6||gr.materialIndex!==f)return fallback();
  const ids=[...new Set(Array.from(ix.array.subarray(gr.start,gr.start+6)))];if(ids.length!==4)return fallback();
  const corners=new Map(),N=point(n,ids[0]);
  const axis=N.findIndex(x=>near(Math.abs(x),1));
  if(axis<0||N.some((x,a)=>a!==axis&&!near(x,0))||norms.has(N.join(',')))return fallback();norms.add(N.join(','));
  for(const id of ids){
   const P=point(p,id),u=uv.getX(id),v=uv.getY(id);
   if(id<0||id>=24||used.has(id)||!point(n,id).every((x,a)=>near(x,N[a]))||!P.every((x,a)=>metric(Math.abs(x),dims[a]/2))||!metric(P[axis],N[axis]*dims[axis]/2)||![0,1].includes(u)||![0,1].includes(v)||corners.has(u+','+v))return fallback();
   used.add(id);corners.set(u+','+v,P);
  }
  const a=corners.get('0,0'),b=corners.get('1,0'),c=corners.get('0,1'),d=corners.get('1,1');
  if(!a||!b||!c||!d)return fallback();
  const spanU=dist(a,b),spanV=dist(a,c),uDir=b.map((x,k)=>x-a[k]),vDir=c.map((x,k)=>x-a[k]);
  if(spanU<=0||spanV<=0||!near(dist(c,d),spanU)||!near(dist(b,d),spanV)||!near(uDir.reduce((s,x,k)=>s+x*vDir[k],0),0)||!metric(spanU*spanV,dims.filter((_,k)=>k!==axis).reduce((x,y)=>x*y,1)))return fallback();
  const su=spanU/(tile*rx),sv=spanV/(tile*ry);
  if(!Number.isFinite(su)||!Number.isFinite(sv)||su<=0||sv<=0)return fallback();
  for(const id of ids){plan[id*2]=uv.getX(id)*su;plan[id*2+1]=uv.getY(id)*sv;}
  faces.push({axis,spanU,spanV,oldMetresU:spanU/rx,oldMetresV:spanV/ry,newMetresU:tile,newMetresV:tile});
 }
 if(used.size!==24||norms.size!==6||!plan.every(Number.isFinite))return fallback();
 // No side effects occur before the full face/material guard passes. Modify
 // the existing native UV buffer in place; no allocation retained by mesh.
 uv.array.set(plan);uv.needsUpdate=true;
 return {status:'applied',key,tile,faces,triangles:12,addedGeometryBytes:0,extraGroups:0,newGeometries:0,newMaterials:0,newTextures:0};
}
