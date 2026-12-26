import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../vendor/three.module.min.js';
import {makePackedTexture,packBrowserTexture,knownWorldPbrPair,chooseWorldPbrMaps} from '../src/packed-pbr.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
function fixture(w=16,h=8){
 const a=new Uint8ClampedArray(w*h*4),r=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++){a[i*4]=i*13%256;a[i*4+1]=i*3%256;a[i*4+2]=179;a[i*4+3]=255;r[i*4]=i*7%256;r[i*4+1]=i*17%256;r[i*4+2]=151;r[i*4+3]=255;}
 function tex(p){const t=new T.Texture({width:w,height:h,pixels:p});t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(2.2,1.7);t.offset.set(.07,-.12);t.rotation=.17;t.center.set(.5,.5);t.anisotropy=8;t.needsUpdate=true;return t;}
 return {w,h,a,r,ao:tex(a),rough:tex(r)};
}
const assets=new URL('../assets/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('manifest.json',assets)));
function canvasMock(){
 let c=null,current=null,calls=0;
 const doc={createElement(){return c={width:0,height:0,getContext(){return {clearRect(){},drawImage(im){current=im;calls++},getImageData(){return {data:current.pixels}}}}};}};
 return {doc,get calls(){return calls;},get canvas(){return c;}};
}
test('actual local r170 packed RG image has exact independently decoded AO.R and standalone rough.G, manual flip and identical native filtering/UV state',()=>{
 const {w,h,a,r,ao,rough}=fixture();const beforeA=sha(a),beforeR=sha(r);
 const result=makePackedTexture(T,ao,rough,im=>im.pixels),t=result.aoMap;
 assert.ok(result.packed&&t===result.roughnessMap&&t.isDataTexture);
 assert.equal(T.REVISION,'170');assert.equal(t.format,T.RGFormat);assert.equal(t.type,T.UnsignedByteType);assert.equal(t.colorSpace,T.NoColorSpace);assert.equal(t.flipY,false);assert.equal(t.unpackAlignment,1);
 for(const k of ['mapping','channel','wrapS','wrapT','magFilter','minFilter','anisotropy','generateMipmaps','matrixAutoUpdate'])assert.equal(t[k],ao[k]);
 assert.ok(t.repeat.equals(ao.repeat)&&t.offset.equals(ao.offset)&&t.center.equals(ao.center));assert.equal(t.rotation,ao.rotation);
 assert.equal(t.image.data.length,w*h*2);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,s=((h-1-y)*w+x)*4;assert.equal(t.image.data[i*2],a[s]);assert.equal(t.image.data[i*2+1],r[s+1]);}
 assert.equal(sha(a),beforeA);assert.equal(sha(r),beforeR);
 const mat=new T.MeshStandardMaterial({aoMap:t,roughnessMap:t,aoMapIntensity:.75,roughness:.9});
 assert.equal(mat.aoMap,mat.roughnessMap);assert.equal(mat.metalnessMap,null);
});
test('orientation false leaves row order, mismatched transform/color/sampler/alpha/manual mips/tainted decode safely return originals',()=>{
 const {w,h,a,r,ao,rough}=fixture();
 ao.flipY=rough.flipY=false;let v=makePackedTexture(T,ao,rough,im=>im.pixels);assert.ok(v.packed);
 for(let i=0;i<w*h;i++){assert.equal(v.aoMap.image.data[i*2],a[i*4]);assert.equal(v.aoMap.image.data[i*2+1],r[i*4+1]);}
 ao.flipY=rough.flipY=true;
 const bad=(reason,mutate,restore)=>{mutate();const z=makePackedTexture(T,ao,rough,()=>{throw Error('decode should not run');});assert.equal(z.packed,false);assert.equal(z.reason,reason);assert.equal(z.aoMap,ao);assert.equal(z.roughnessMap,rough);restore();};
 bad('uv-transform-mismatch',()=>rough.repeat.x=3,()=>rough.repeat.x=2.2);
 bad('unsupported-data-format-or-manual-mips',()=>rough.colorSpace=T.SRGBColorSpace,()=>rough.colorSpace=T.NoColorSpace);
 bad('sampler-mismatch',()=>rough.anisotropy=2,()=>rough.anisotropy=8);
 bad('size-mismatch',()=>rough.image.width=7,()=>rough.image.width=w);
 bad('unsupported-data-format-or-manual-mips',()=>rough.mipmaps=[{}],()=>rough.mipmaps=[]);
 r[3]=120;v=makePackedTexture(T,ao,rough,im=>im.pixels);assert.equal(v.packed,false);assert.match(v.reason,/not opaque/);r[3]=255;
 v=makePackedTexture(T,ao,rough,()=>{throw Error('SecurityError: tainted canvas')});assert.equal(v.packed,false);assert.equal(v.aoMap,ao);assert.equal(v.roughnessMap,rough);
});
test('known-world exact whitelist and fallback on disable/capability/source/size/missing image',()=>{
 const {ao,rough}=fixture();
 assert.deepEqual(Object.entries(manifest.textures).map(([id,tex])=>knownWorldPbrPair(tex.maps)),Object.keys(manifest.textures));
 const maps=manifest.textures.castle_brick_07.maps;
 const same=(opts,reason)=>{const v=chooseWorldPbrMaps(T,maps,ao,rough,opts);assert.equal(v.packed,false);assert.equal(v.reason,reason);assert.equal(v.aoMap,ao);assert.equal(v.roughnessMap,rough);};
 same({enabled:false},'disabled');same({canRG8:false},'RG8 capability not available');same({},'approved source dimension mismatch');
 assert.equal(knownWorldPbrPair({...maps,roughnessMap:'unknown.jpg'}),null);
 assert.equal(chooseWorldPbrMaps(T,{armMap:'other.jpg',roughnessMap:'r.jpg'},ao,rough).reason,'not an approved world PBR pair');
 const missing=chooseWorldPbrMaps(T,maps,ao,null);assert.equal(missing.packed,false);assert.equal(missing.roughnessMap,ao);
});
test('approved actual-size pack before upload disposes replaced unique originals, same source texture fallback on Canvas denial, exact logical mip accounting',()=>{
 const {ao,rough}=fixture(1024,1024),maps=manifest.textures.castle_brick_07.maps;
 let ad=0,rd=0;ao.addEventListener('dispose',()=>ad++);rough.addEventListener('dispose',()=>rd++);
 const c=canvasMock(),v=chooseWorldPbrMaps(T,maps,ao,rough,{doc:c.doc});
 assert.ok(v.packed);assert.equal(v.id,'castle_brick_07');assert.equal(v.aoMap,v.roughnessMap);assert.equal(v.bytes,2097152);assert.equal(c.calls,2);assert.equal(c.canvas.width,1);assert.equal(c.canvas.height,1);
 assert.equal(v.logicalOriginalMipBytes,11184808);assert.equal(v.logicalPackedMipBytes,2796202);assert.equal(ad,1);assert.equal(rd,1);
 const f=fixture(1024,1024);let disposals=0;f.ao.addEventListener('dispose',()=>disposals++);f.rough.addEventListener('dispose',()=>disposals++);
 const rejected=chooseWorldPbrMaps(T,maps,f.ao,f.rough,{doc:{createElement(){return {width:0,height:0,getContext(){return null;}}}}});
 assert.equal(rejected.packed,false);assert.match(rejected.reason,/Canvas decode unavailable/);assert.equal(rejected.aoMap,f.ao);assert.equal(rejected.roughnessMap,f.rough);assert.equal(disposals,0);
 const retained=chooseWorldPbrMaps(T,maps,f.ao,f.rough,{doc:canvasMock().doc,keepOriginal:true});assert.ok(retained.packed);assert.equal(disposals,0);
});
test('four known approved decoded source pairs preserve exact existing JPEG hashes and original wire assets',()=>{
 const report=JSON.parse(readFileSync(new URL('JPEG_OPTIMIZATION.json',assets)));
 const lookup=new Map(report.files.map(f=>['assets/'+f.path,f]));
 for(const t of Object.values(manifest.textures))for(const k of ['armMap','roughnessMap']){
  const path=t.maps[k],f=lookup.get(path);assert.ok(f);const b=readFileSync(new URL(path.slice(7),assets));assert.equal(b.length,f.chosenBytes);assert.equal(sha(b),f.chosenSHA256);
 }
});
