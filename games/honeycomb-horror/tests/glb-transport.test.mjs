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
test('Original Girl local gzip and stock project metadata unchanged; raw door/croc remain untouched',()=>{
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
 for(const id of ['wooden_horror_door','horror_crocodile']){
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

const newCharacters={
  crawling_creature:{raw:'caf08b05a4bfa13deaaa5d021c894466c802ae4da3b967958446f02b7a47d001',packed:'040c947ff967263fe54bdee53a53054a9ddc9c0291746516704fa6ea542aa247',meshes:2,animations:10,saved:884216},
  the_butcher:{raw:'7cb1009dbf0cbe441bccb6b3e32e8f4bd7d0b89bb01dbb962f8ddcee208d2c73',packed:'8fb4fdb9bcef01d152913c52f423e2cf3da5b9b9557cb1adbd0efa7bd363ae3d',meshes:14,animations:8,saved:981757},
  the_nurse:{raw:'77cf2c2f1cdef0d5e55624aed643eaea0f9bdf3ab636d850456f26ef96d3b350',packed:'b4f67062897dc283db518d66c65459d2078c7dbf55b4c79f1ccbdd4fef594c15',meshes:15,animations:8,saved:486108}
};
for(const [id,expected] of Object.entries(newCharacters)){
 test(id+' exact source GLB native/fflate/raw transport, embedded closure, corruption fails closed',async()=>{
  const entry=manifest.models[id],m=entry.transport,z=readFileSync(new URL(entry.path.replace(/^assets\//,''),assets)),b=gunzipSync(z);
  assert.equal(entry.path,'assets/models/'+id+'/'+id+'.glb.gz');assert.equal(entry.license,'Custom / Project Asset');assert.equal(m.encoding,'gzip');
  assert.equal(m.rawSHA256,expected.raw);assert.equal(m.packedSHA256,expected.packed);assert.equal(sha(b),expected.raw);assert.equal(sha(z),expected.packed);
  assert.equal(b.length,m.rawBytes);assert.equal(z.length,m.packedBytes);assert.equal(b.length-z.length,expected.saved);assert.equal(existsSync(new URL('models/'+id+'/'+id+'.glb',assets)),false);
  validateGLB(new Uint8Array(b),m.rawBytes);const json=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  assert.equal(json.meshes.length,expected.meshes);assert.equal(json.animations.length,expected.animations);assert.ok(json.buffers.every(x=>!x.uri));assert.ok((json.images||[]).every(x=>!x.uri&&Number.isInteger(x.bufferView)));
  const p=JSON.parse(readFileSync(new URL('GLB_TRANSPORT.json',assets))).additionalAssets[id];assert.equal(p.rawSHA256,expected.raw);assert.equal(p.packedSHA256,expected.packed);assert.equal(p.savedBytes,expected.saved);
  const load=(bytes,options={},headers={'Content-Type':'application/gzip'},metadata=m)=>withResponse(bytes,headers,()=>loadExactGLB('https://example.test/'+id+'.glb.gz',metadata,options));
  for(const [mode,bytes,opts] of [['native-gzip',z,{}],['fflate-gzip',z,{forceFflate:true}],['raw-magic',b,{}]]){
   const d=await load(bytes,opts,{'Content-Type':mode==='raw-magic'?'model/gltf-binary':'application/gzip'});assert.equal(d.report.mode,mode);assert.equal(d.report.shaVerified,true);assert.deepEqual(Buffer.from(d.buffer),b);
  }
  const corrupt=Buffer.from(z);corrupt[100]^=255;await assert.rejects(load(corrupt,{forceFflate:true}),/Packed SHA-256 mismatch/);
  await assert.rejects(load(b,{},undefined,{...m,rawSHA256:'0'.repeat(64)}),/Decoded SHA-256 mismatch/);
 });
}

test('actual main transport caller retains Girl-only API, four independent reports, no silent transport fallback',async()=>{
 const main=readFileSync(new URL('../src/main.js',assets),'utf8');
 const part=(a,b)=>{const x=main.indexOf(a),y=main.indexOf(b,x);assert.ok(x>=0&&y>x);return main.slice(x,y)};
 const binding=part('const exactCharacterTransports=new Map();','\nconst renderer =');
 const loader=part('async function loadTransportedGltf(id,spec){','\nasync function loadModelAsset');
 const window={},document={baseURI:'https://example.test/_games/honeycomb/1.0.18/index.html'},calls=[];
 const loadExactGLB=async (url,m)=>{calls.push({url,m});if(url.includes('corrupt'))throw new Error('invalid payload');return {buffer:{id:url.split('/').at(-1)},report:{shaVerified:true}}};
 const gltfLoader={parseAsync:async (buffer,path)=>{calls.push({buffer,path});return {scene:{traverse(cb){cb({isMesh:true,isSkinnedMesh:true,geometry:{index:{count:12},attributes:{}}})}},animations:[{name:buffer.id}]} }};
 const loadBase=new Function('window','document','benchmarkMode','loadExactGLB','gltfLoader',binding+loader+'\nreturn loadTransportedGltf;')(window,document,true,loadExactGLB,gltfLoader);
 const ids=['horror_girl','crawling_creature','the_butcher','the_nurse'];
 await Promise.all(ids.map(id=>loadBase(id,manifest.models[id])));
 assert.equal(calls.length,8);assert.deepEqual(Object.keys(window.__BENCH_CHARACTER_TRANSPORTS()).sort(),[...ids].sort());
 for(const id of ids){const report=window.__BENCH_CHARACTER_TRANSPORTS()[id];assert.equal(report.rawSHA256,manifest.models[id].transport.rawSHA256);assert.ok(report.shaVerified)}
 assert.equal(window.__BENCH_CHARACTER_TRANSPORT().rawSHA256,meta.rawSHA256);
 const copy=window.__BENCH_CHARACTER_TRANSPORT();copy.rawSHA256='modified';assert.equal(window.__BENCH_CHARACTER_TRANSPORT().rawSHA256,meta.rawSHA256);
 await assert.rejects(loadBase('invalid',{...manifest.models.the_butcher,path:'corrupt.glb.gz'}),e=>e.code==='PACKED_GLB_TRANSPORT');
 assert.equal(Object.keys(window.__BENCH_CHARACTER_TRANSPORTS()).length,4);
 for(const id of ids)assert.ok(main.includes("loadTransportedGltf('"+id+"',manifest.models."+id+")"));
 for(const id of ['wooden_horror_door','horror_crocodile'])assert.ok(main.includes('loadRawGltf('+ (id==='horror_crocodile'?'\x60\x24{':'')+'manifest.models.'+id+'.path'));
 assert.match(main,/err\?\.code==='PACKED_GLB_TRANSPORT'/);
});
