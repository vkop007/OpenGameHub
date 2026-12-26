// Isolated actual browser fallback codec and stock r170 parser. No renderer,
// game scene, READY/gameplay claim or substitute asset; missing native API
// deliberately established by the harness before calling unchanged helper.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadExactGLB} from '/exact/src/glb-transport.js';
async function main(){
 if(typeof DecompressionStream!=='undefined')throw Error('forced missing native compression API was not established');
 const manifest=await(await fetch('/exact/assets/manifest.json')).json(),loader=new GLTFLoader();
 const ids=['horror_girl','crawling_creature','the_butcher','the_nurse'],rows=[],imageDecodes=[];
 const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
 const nativeBitmap=globalThis.createImageBitmap?.bind(globalThis);
 if(!nativeBitmap)throw Error('actual native ImageBitmap unavailable');
 globalThis.createImageBitmap=async(source,...options)=>{
  const evidence=source instanceof Blob?{sha256:await hash(await source.arrayBuffer()),bytes:source.size,mime:source.type}:null;
  const image=await nativeBitmap(source,...options);
  if(evidence)imageDecodes.push({...evidence,width:image.width,height:image.height});
  return image;
 };
 for(const id of ids){
  const spec=manifest.models[id],url=new URL('/exact/'+spec.path,location.href);
  const before=imageDecodes.length,decoded=await loadExactGLB(url.href,spec.transport);
  const rawSHA256=await hash(decoded.buffer);
  if(rawSHA256!==spec.transport.rawSHA256)throw Error('restored hash mismatch '+id);
  const start=performance.now(),gltf=await loader.parseAsync(decoded.buffer,new URL('.',url).href);
  let meshes=0,skinned=0,triangles=0,textures=new Set();
  gltf.scene.traverse(o=>{
   if(!o.isMesh)return;meshes++;if(o.isSkinnedMesh)skinned++;
   const g=o.geometry;triangles+=(g.index?g.index.count:g.attributes.position.count)/3;
   for(const m of [o.material].flat())for(const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'])if(m?.[k])textures.add(m[k]);
  });
  rows.push({id,...decoded.report,rawSHA256,parseMs:performance.now()-start,meshes,skinned,triangles,animationCount:gltf.animations.length,clipNames:gltf.animations.map(x=>x.name),imageDecodes:imageDecodes.slice(before),textures:[...textures].map(t=>({width:t.image?.width,height:t.image?.height,space:t.colorSpace}))});
  window.__FALLBACK_ROWS=rows;
  // Fallback is an isolated parser proof, no GPU upload or retained scene.
  gltf.scene.traverse(o=>{if(o.geometry)o.geometry.dispose();for(const m of [o.material].flat())m?.dispose?.()});
  for(const t of textures)t.dispose();
  for(const image of new Set([...textures].map(t=>t.image)))image?.close?.();
 }
 window.__FALLBACK_RESULT={revision:THREE.REVISION,compression:typeof DecompressionStream,secure:isSecureContext,origin:self.origin,glAttempts:window.__QA_GL_ATTEMPTS,rows};
}
main().catch(e=>{window.__FAILED=String(e.stack||e);console.error(e)});
