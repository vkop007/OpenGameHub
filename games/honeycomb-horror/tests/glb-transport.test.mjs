import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {loadExactGLB,validateGLB} from '../src/glb-transport.js';
const assets=new URL('../assets/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('manifest.json',assets)));
const girl=manifest.models.horror_girl,meta=girl.transport;
const packed=readFileSync(new URL(girl.path.replace(/^assets\//,''),assets)),raw=gunzipSync(packed);
const sha=data=>createHash('sha256').update(data).digest('hex');
function byteStream(bytes){
  let offset=0,step=2;
  return new ReadableStream({pull(c){if(offset===bytes.length){c.close();return;}
    const end=Math.min(bytes.length,offset+step);c.enqueue(new Uint8Array(bytes.subarray(offset,end)));offset=end;step=65536;
  }});
}
async function withResponse(bytes,headers,fn,status=200){
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,opts)=>{calls.push({url,opts});return new Response(byteStream(bytes),{status,headers});};
 try{return await fn(calls);}finally{globalThis.fetch=original;}
}
test('Girl-only local gzip recovers full original GLB bytes and stock project material/animation metadata; no duplicate raw asset',()=>{
 assert.equal(girl.path,'assets/models/horror_girl/horror_girl.glb.gz');assert.equal(meta.encoding,'gzip');assert.equal(girl.license,'Custom / Project Asset');
 assert.equal(packed.length,meta.packedBytes);assert.equal(raw.length,meta.rawBytes);
 assert.equal(sha(packed),meta.packedSHA256);assert.equal(sha(raw),meta.rawSHA256);
 assert.equal(meta.rawSHA256,'34d05c86f4de3321a94f0fcf9c6fe8d58ead16d6587df9d883d19d7d94dd5c8c');
 assert.equal(meta.rawBytes-meta.packedBytes,1200794);
 assert.equal(existsSync(new URL('models/horror_girl/horror_girl.glb',assets)),false);
 validateGLB(new Uint8Array(raw),meta.rawBytes);
 const n=raw.readUInt32LE(12),gltf=JSON.parse(raw.subarray(20,20+n).toString());
 assert.equal(gltf.animations.length,10);assert.deepEqual(gltf.animations.map(x=>x.name),girl.animations);
 assert.equal(gltf.meshes.length,20);assert.ok(gltf.buffers.every(b=>!b.uri));
 assert.ok(!gltf.extensionsRequired?.includes('EXT_meshopt_compression'));
 for(const id of ['crawling_creature','the_butcher','the_nurse','wooden_horror_door','horror_crocodile']){
   const v=manifest.models[id];assert.ok(v.path.endsWith('.glb'));assert.equal(v.transport,undefined);assert.ok(existsSync(new URL(v.path.replace(/^assets\//,''),assets)));
 }
 const r=JSON.parse(readFileSync(new URL('GLB_TRANSPORT.json',assets)));
 const vend=new URL('../',import.meta.url);assert.equal(sha(readFileSync(new URL(r.fallback.module,vend))),r.fallback.moduleSHA256);assert.equal(sha(readFileSync(new URL('vendor/FFLATE-LICENSE.txt',vend))),r.fallback.licenseSHA256);
});

test('bounded native gzip exact decode across split magic, same-byte SHA, immutable route uses normal cache',async()=>{
 const output=await withResponse(packed,{'Content-Type':'application/gzip','Content-Length':String(packed.length)},async calls=>{
  const d=await loadExactGLB('https://example.test/_games/honeycomb/1.0.8/model.glb.gz',meta);
  assert.equal(calls[0].opts.cache,'default');assert.equal(calls[0].opts.credentials,'omit');return d;
 });
 assert.equal(output.report.mode,'native-gzip');assert.equal(output.report.shaVerified,true);assert.equal(output.report.outputBytes,raw.length);
 assert.deepEqual(Buffer.from(output.buffer),raw);
});

test('server automatic HTTP gzip-decoded GLB magic is accepted only if entire original SHA and length exact',async()=>{
 const result=await withResponse(raw,{'Content-Encoding':'gzip','Content-Type':'model/gltf-binary','Content-Length':String(packed.length)},()=>loadExactGLB('https://example.test/model.glb.gz',meta));
 assert.equal(result.report.mode,'raw-magic');assert.deepEqual(Buffer.from(result.buffer),raw);assert.ok(result.report.shaVerified);
});

test('official local fflate fallback exact bytes, forced and partial native constructor without gzip support',async()=>{
 const load=opts=>withResponse(packed,{'Content-Type':'application/gzip'},()=>loadExactGLB('https://example.test/model.glb.gz',meta,opts));
 const forced=await load({forceFflate:true});assert.equal(forced.report.mode,'fflate-gzip');assert.equal(forced.report.packedBufferBytes,packed.length);assert.deepEqual(Buffer.from(forced.buffer),raw);
 const native=globalThis.DecompressionStream;globalThis.DecompressionStream=class {constructor(){throw Error('gzip not supported');}};
 try{const fallback=await load({});assert.equal(fallback.report.mode,'fflate-gzip');assert.deepEqual(Buffer.from(fallback.buffer),raw);}finally{globalThis.DecompressionStream=native;}
});

test('invalid compressed input length, corruption, wrong SHA, malformed raw GLB and invalid metadata fail closed',async()=>{
 const load=(bytes,metadata=meta,opts={})=>withResponse(bytes,{'Content-Type':'application/octet-stream'},()=>loadExactGLB('https://example.test/model.glb.gz',metadata,opts));
 await assert.rejects(load(packed.subarray(0,packed.length-1)),/length mismatch|unexpected|incorrect|truncated|invalid/i);
 const corrupted=Buffer.from(packed);corrupted[100]^=0xff;
 await assert.rejects(load(corrupted,meta,{forceFflate:true}),/Packed SHA-256 mismatch/);
 await assert.rejects(load(raw,{...meta,rawSHA256:'0'.repeat(64)}),/SHA-256 mismatch/);
 await assert.rejects(load(packed,{...meta,rawBytes:9*1024*1024}),/Invalid trusted/);
 const wrong=Buffer.from(raw);wrong.writeUInt32LE(1,4);assert.throws(()=>validateGLB(new Uint8Array(wrong),meta.rawBytes),/header mismatch/);
 await assert.rejects(load(Buffer.alloc(5)),/Unsupported GLB\/gzip magic/);
 await assert.rejects(withResponse(new Uint8Array(0),{},()=>loadExactGLB('https://example.test/model.glb.gz',meta),404),/HTTP 404/);
});
