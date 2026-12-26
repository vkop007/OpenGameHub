import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import crypto from 'node:crypto';
import * as THREE from 'three';
import {APPROVED_ROUGHNESS_WEBP,fullMipBytes,packDecodedGreenRGBA,makeWorldRoughnessRG8,packBrowserWorldRoughnessRG8} from '../src/roughness-rg8.js';
function original(width=1024,height=1024){
 const t=new THREE.Texture({width,height});t.colorSpace=THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=8;t.repeat.set(2.2,3.7);t.offset.set(.13,.09);t.center.set(.4,.3);t.rotation=.021;t.updateMatrix();return t;
}
test('only eight exact local unprofiled opaque world roughness WebP files approved, no ARM/site/color/normal',()=>{
 assert.equal(Object.keys(APPROVED_ROUGHNESS_WEBP).length,8);
 for(const [id,hash] of Object.entries(APPROVED_ROUGHNESS_WEBP)){
  const file=new URL('../../world-assets/'+id+'-rough.webp',import.meta.url),b=fs.readFileSync(file);
  assert.equal(crypto.createHash('sha256').update(b).digest('hex'),hash,'Exact approved source changed '+id);
  assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
  let offset=12;while(offset+8<=b.length){const tag=b.toString('ascii',offset,offset+4),len=b.readUInt32LE(offset+4);assert(!['ICCP','EXIF','ALPH'].includes(tag),'Unexpected ICC/EXIF/alpha '+id);offset+=8+len+(len&1);}
 }
 assert(!Object.hasOwn(APPROVED_ROUGHNESS_WEBP,'siteBeam'));assert(!Object.hasOwn(APPROVED_ROUGHNESS_WEBP,'siteSlate'));
});
test('opaque actual decoded G bytes preserve exact row orientation manually, R unused',()=>{
 const rgba=new Uint8ClampedArray([9,11,82,255,7,22,75,255,3,33,94,255,1,44,33,255]);
 assert.deepEqual([...packDecodedGreenRGBA(rgba,2,2,true)],[0,33,0,44,0,11,0,22]);
 assert.deepEqual([...packDecodedGreenRGBA(rgba,2,2,false)],[0,11,0,22,0,33,0,44]);
 rgba[3]=254;assert.throws(()=>packDecodedGreenRGBA(rgba,2,2));assert.throws(()=>packDecodedGreenRGBA(new Uint8Array(3),2,2));
});
test('verified native Three RG8 storage uses exact original sampler/mips/UV transform and source orientation',()=>{
 const src=original(),w=1024,h=1024,rgba=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;rgba[i]=255;rgba[i+1]=(x*13+y*9)%256;rgba[i+2]=53;rgba[i+3]=255;}
 const res=makeWorldRoughnessRG8('snow_02',src,()=>rgba);
 assert(res.packed);const t=res.texture;assert(t.isDataTexture);assert.equal(t.format,THREE.RGFormat);assert.equal(t.type,THREE.UnsignedByteType);assert.equal(t.colorSpace,THREE.NoColorSpace);assert.equal(t.flipY,false);assert.equal(t.unpackAlignment,1);
 for(const k of ['mapping','channel','wrapS','wrapT','magFilter','minFilter','anisotropy','generateMipmaps','matrixAutoUpdate'])assert.equal(t[k],src[k],k);
 assert(t.offset.equals(src.offset)&&t.repeat.equals(src.repeat)&&t.center.equals(src.center)&&t.matrix.equals(src.matrix));assert.equal(t.rotation,src.rotation);assert.equal(src.flipY,true);
 const bytes=t.image.data;for(const [x,y] of [[0,0],[3,8],[191,40],[1023,1023],[0,1023]])assert.equal(bytes[((1023-y)*1024+x)*2+1],rgba[(y*1024+x)*4+1]);
 const c=t.clone();assert.equal(c.source,t.source);assert.equal(c.format,THREE.RGFormat);assert.equal(c.generateMipmaps,true);
 assert.equal(res.packedBytes,2097152);assert.equal(res.estimatedSavedMipBytes,2796202);assert.equal(fullMipBytes(w,h,4)-fullMipBytes(w,h,2),2796202);
 t.dispose();
});
test('unexpected profile/size/type/canvas failure returns exact original texture and never mutates it',()=>{
 const src=original();
 for(const id of ['siteBeam','siteSlate','snow_02_normal','generic'])assert.equal(makeWorldRoughnessRG8(id,src,()=>{throw Error('must not decode');}).texture,src);
 for(const bad of [original(512,1024),original()]){if(bad.image.width===1024)bad.colorSpace=THREE.SRGBColorSpace;const r=makeWorldRoughnessRG8('snow_02',bad,()=>{throw Error('must not decode');});assert(!r.packed&&r.texture===bad);}
 assert.equal(packBrowserWorldRoughnessRG8('snow_02',src,undefined).texture,src);
 const doc={createElement(){return {width:1,height:1,getContext(){return null}}}};assert.equal(packBrowserWorldRoughnessRG8('snow_02',src,doc).texture,src);assert.equal(src.flipY,true);assert.equal(src.format,THREE.RGBAFormat);
});
