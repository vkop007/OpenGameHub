// Exact unique native route wall geometry, shared validated C9 CC0 PBR
// material objects. Two material groups, all oriented original triangles
// unchanged; no new geometry/material/texture owner or physics changes.
import {CITY_STYLES} from './city-art-assets.mjs';
import {ROUTE_BUILDINGS} from './route-building-identities.mjs';
const near=(a,b,e=2e-6)=>Math.abs(a-b)<=e;
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>near(v,b[i]));
const require=(ok,msg)=>{if(!ok)throw Error(msg)};
const hash=(...v)=>{let n=0x811c9dc5;for(const x of v)n=Math.imul(n^(Math.round(x*100)|0),0x01000193);return n>>>0};
const floorM=3.2;
const mapRoles=['map','roughnessMap','emissiveMap'];
function sourceMatch(material,original){return material&&original&&material!==original&&mapRoles.every(k=>material[k]?.source&&material[k].source===original[k]?.source);}
function kindFor(mesh,concrete,glass){if(!mesh?.isMesh||mesh.isInstancedMesh||Array.isArray(mesh.material))return null;const c=sourceMatch(mesh.material,concrete.material),g=sourceMatch(mesh.material,glass.material);require(!(c&&g),'ambiguous original wall texture source');return c?'concrete':g?'glass':null;}
function matchingExpected(mesh,kind,entry){if(entry.kind!==kind)return false;const g=mesh.geometry,p=g?.parameters;if(!p||!same(mesh.position.toArray(),entry.center)||!same([p.width,p.height,p.depth],entry.size))return false;
 return mesh.rotation.x===0&&mesh.rotation.y===0&&mesh.rotation.z===0&&mesh.scale.x===1&&mesh.scale.y===1&&mesh.scale.z===1&&mesh.castShadow===true&&mesh.receiveShadow===true&&mesh.children.length===0;
}
export function identifyRouteBodies(group,concrete,glass){
 const found=group.children.map(mesh=>({mesh,kind:kindFor(mesh,concrete,glass)})).filter(x=>x.kind);
 const courses=Object.entries(ROUTE_BUILDINGS).filter(([,entries])=>entries.length===found.length);
 require(courses.length===1,'exact original route building count mismatch');const [course,expected]=courses[0],used=new Set(),result=[];
 for(const entry of expected){const matches=found.filter(x=>!used.has(x.mesh)&&matchingExpected(x.mesh,x.kind,entry));require(matches.length===1,'exact authored route body identity mismatch');const {mesh,kind}=matches[0];used.add(mesh);const [w,h,d]=entry.size,a=Math.max(1,Math.round(Math.max(w,d)/10)),n=Math.max(2,Math.round(h/10));
  require(mapRoles.every(k=>mesh.material[k]?.repeat?.x===a&&mesh.material[k]?.repeat?.y===n),'original route facade repeat mismatch');result.push({mesh,kind,entry});}
 return {course,bodies:result};
}
function styleFor(kind,entry){return kind==='concrete'?'masonry':hash(entry.center[0],entry.center[2],entry.size[1])%3===0?'curtain':'modern';}
export function planRouteGeometry(mesh,entry,styleId){
 const src=mesh.geometry,p=src.getAttribute('position'),n=src.getAttribute('normal'),u=src.getAttribute('uv'),idx=src.getIndex();require(p?.count===24&&n?.count===24&&u?.count===24&&idx?.count===36&&src.groups.length===6&&src.groups.every(g=>g.count===6),'original route body is not native six-face box');
 const style=CITY_STYLES[styleId],uv=new Float32Array(u.array),wallTriangles=[],capTriangles=[],[w,h,d]=entry.size,floors=Math.max(1,Math.round(h/floorM)),seed=hash(...entry.center,...entry.size),topIndices=[],wallIndices=[];let faces=0;
 for(const [f,g] of src.groups.entries()){
  const ids=[...new Set(idx.array.slice(g.start,g.start+g.count))];require(ids.length===4,'unexpected original wall topology');const faceNormal=[n.getX(ids[0]),n.getY(ids[0]),n.getZ(ids[0])],horizontal=Math.abs(faceNormal[1])>.5;
  require(ids.every(i=>same([n.getX(i),n.getY(i),n.getZ(i)],faceNormal))&&ids.every(i=>[u.getX(i),u.getY(i)].every(v=>v===0||v===1)),'unexpected original wall UV/normal');
  if(horizontal){topIndices.push(...ids);capTriangles.push(...idx.array.slice(g.start,g.start+g.count));}else{wallTriangles.push(...idx.array.slice(g.start,g.start+g.count));faces++;wallIndices.push(...ids);const width=Math.abs(faceNormal[0])>.5?d:w,repeatsX=Math.max(1,Math.round(width/style.bayM))/style.columns,repeatsY=floors/style.rows,
   uOff=(hash(seed,f,11)%style.columns)/style.columns,vOff=(hash(seed,23)%style.rows)/style.rows;
   for(const i of ids){uv[i*2]=u.getX(i)*repeatsX+uOff;uv[i*2+1]=u.getY(i)*repeatsY+vOff;}
  }

 }
 require(faces===4&&new Set(wallIndices).size===16&&new Set(topIndices).size===8&&wallTriangles.length===24&&capTriangles.length===12,'unexpected native wall faces/groups');
 const index=new idx.array.constructor([...wallTriangles,...capTriangles]),groups=[{start:0,count:24,materialIndex:0},{start:24,count:12,materialIndex:1}];return {uv,index,groups,style:styleId,floors,floorMetres:h/floors,originalFloorMetres:h/(8*Math.max(2,Math.round(h/10))),wallIndices,topIndices};
}

// All original objects are unique fresh native BoxGeometry. Prepare all
// changes before commit. No separate geometry or painted material allocated.
export function decorateRouteWalls(args,materials){
 const owned=[];let committed=false;
 function restore(){for(const p of owned){const {mesh,g,beforeUV,beforeIndex,beforeGroups,beforeMat}=p;
  g.attributes.uv.array.set(beforeUV);g.attributes.uv.needsUpdate=true;g.index.array.set(beforeIndex);g.index.needsUpdate=true;g.clearGroups();for(const x of beforeGroups)g.addGroup(x.start,x.count,x.materialIndex);if(g.attributes.color===p.color)g.deleteAttribute('color');mesh.material=beforeMat;
 }}
 try{
  const {course,bodies}=identifyRouteBodies(args.group,args.concrete,args.glass),geoms=new Set();
  const records=[];for(const {mesh,kind,entry} of bodies){
   const g=mesh.geometry;require(!geoms.has(g)&&!g.attributes.color&&args.group.children.filter(x=>x.geometry===g).length===1,'not unique fresh native geometry');geoms.add(g);
   const style=styleFor(kind,entry),mat=materials.get(style);require(mat?.isMaterial&&mat.vertexColors&&mat.map?.isTexture&&mat.aoMap?.isTexture&&mat.normalMap?.isTexture,'live validated facade material absent');
   const plan=planRouteGeometry(mesh,entry,style),ColorAttr=g.attributes.position.constructor,color=new ColorAttr(new Float32Array(24*3).fill(1),3);
   owned.push({mesh,g,plan,color,mat,beforeUV:g.attributes.uv.array.slice(),beforeIndex:g.index.array.slice(),beforeGroups:g.groups.map(x=>({...x})),beforeMat:mesh.material});
   records.push({center:entry.center,size:entry.size,kind,style,floors:plan.floors,floorMetres:plan.floorMetres,originalFloorMetres:plan.originalFloorMetres});
  }
  committed=true;for(const p of owned){const {mesh,g,plan,color,mat}=p;g.attributes.uv.array.set(plan.uv);g.attributes.uv.needsUpdate=true;g.index.array.set(plan.index);g.index.needsUpdate=true;g.clearGroups();for(const x of plan.groups)g.addGroup(x.start,x.count,x.materialIndex);g.setAttribute('color',color);mesh.material=[mat,p.beforeMat];}
  // No retained owner; native original geometry ownership remains exactly
  // unchanged. Existing city-art owner owns its shared source materials.
  return {status:'applied',course,bodies:records.length,addedAttributeBytes:records.length*288,extraMainGroups:records.length,newGeometry:0,newMaterials:0,newTextures:0,records};
 }catch(e){if(committed)restore();return {status:'fallback',reason:String(e.message),bodies:0};}
}
