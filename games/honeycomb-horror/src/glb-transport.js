/** Exact local source GLB transport helper (native stream / raw HTTP auto decode /
 * validated local fflate recovery). Caller supplies trusted source manifest. */
const MAX_RAW=8*1024*1024,MAX_PACK=8*1024*1024;
const isSha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/i.test(x),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async b=>{if(!globalThis.crypto?.subtle)throw Error('Exact SHA-256 verification unavailable');return hex(await crypto.subtle.digest('SHA-256',b));};
export function validateGLB(b,expected){
 if(b.length!==expected||b.length<20)throw Error('GLB size mismatch');
 let d=new DataView(b.buffer,b.byteOffset,b.byteLength);if(d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||d.getUint32(8,true)!==expected)throw Error('GLB header mismatch');
 let o=12,seen=0;
 while(o<expected){if(o+8>expected)throw Error('GLB chunk header truncated');let n=d.getUint32(o,true),t=d.getUint32(o+4,true);if(o+8+n>expected||n%4)throw Error('GLB chunk length invalid');if(seen===0&&t!==0x4e4f534a)throw Error('Missing GLB JSON chunk');o+=8+n;seen++;}
 if(o!==expected||!seen)throw Error('GLB payload truncated');
}
function checkMeta(m){if(!Number.isInteger(m.rawBytes)||m.rawBytes<20||m.rawBytes>MAX_RAW||!Number.isInteger(m.packedBytes)||m.packedBytes<18||m.packedBytes>MAX_PACK||!isSha(m.rawSHA256)||!isSha(m.packedSHA256))throw Error('Invalid trusted GLB transport metadata');}
function checkChunk(v){if(!(v instanceof Uint8Array))throw Error('Expected byte stream');}
async function sniff(response,m){
 if(!response.ok)throw Error('GLB HTTP '+response.status);if(!response.body)throw Error('GLB response body unavailable');
 const len=Number(response.headers.get('content-length'));if(Number.isFinite(len)&&len>Math.max(m.rawBytes,m.packedBytes))throw Error('GLB response length exceeds manifest');
 const reader=response.body.getReader();let chunks=[],head=0;
 try{
  while(head<4){const z=await reader.read();if(z.done)throw Error('GLB prefix truncated');checkChunk(z.value);head+=z.value.length;if(head>Math.max(m.rawBytes,m.packedBytes))throw Error('GLB prefix exceeds bound');chunks.push(z.value);}
  let prefix=new Uint8Array(4),at=0;for(const z of chunks){let n=Math.min(4-at,z.length);if(n>0){prefix.set(z.subarray(0,n),at);at+=n;}if(at===4)break;}
  let kind=prefix[0]===0x1f&&prefix[1]===0x8b&&prefix[2]===8?'gzip':prefix[0]===0x67&&prefix[1]===0x6c&&prefix[2]===0x54&&prefix[3]===0x46?'raw':null;
  if(!kind)throw Error('Unsupported GLB/gzip magic');let limit=kind==='raw'?m.rawBytes:m.packedBytes,count=head;if(count>limit)throw Error('GLB source exceeds expected bytes');
  let index=0,stats={receivedBytes:head,largestInputChunk:Math.max(...chunks.map(z=>z.length)),kind,contentEncoding:response.headers.get('content-encoding'),contentType:response.headers.get('content-type')};
  const stream=new ReadableStream({async pull(controller){try{
   if(index<chunks.length){controller.enqueue(chunks[index++]);if(index===chunks.length)chunks=[];return;}
   const s=await reader.read();
   if(s.done){if(count!==limit)throw Error('GLB source length mismatch '+count+' != '+limit);controller.close();return;}
   checkChunk(s.value);count+=s.value.length;stats.receivedBytes=count;stats.largestInputChunk=Math.max(stats.largestInputChunk,s.value.length);
   if(count>limit)throw Error('GLB source exceeds expected bytes');controller.enqueue(s.value);
  }catch(e){try{await reader.cancel(e)}catch{}controller.error(e);}},cancel(e){return reader.cancel(e);}});
  return {stream,stats};
 }catch(e){try{await reader.cancel(e)}catch{}throw e;}
}
async function collectExact(stream,expected,kind){
 const dst=new Uint8Array(expected);let pos=0,largest=0,reader=stream.getReader();
 try{for(;;){let w=await reader.read();if(w.done)break;checkChunk(w.value);largest=Math.max(largest,w.value.length);if(pos+w.value.length>dst.length)throw Error(kind+' output exceeds expected bytes');dst.set(w.value,pos);pos+=w.value.length;}
 if(pos!==dst.length)throw Error(kind+' length mismatch '+pos+' != '+dst.length);return{bytes:dst,largestChunk:largest};
 }catch(e){try{await reader.cancel(e)}catch{}throw e;}
 finally{try{reader.releaseLock()}catch{}}
}
async function fflateDecode(stream,m){
 // Verify trusted exact compressed bytes BEFORE JS fallback inflation; this
 // prevents feeding unverified compressed bombs to a non-native decoder.
 const z=await collectExact(stream,m.packedBytes,'gzip input');if(await digest(z.bytes)!==m.packedSHA256)throw Error('Packed SHA-256 mismatch');
 const a=z.bytes,footer=new DataView(a.buffer,a.byteOffset+a.length-4,4).getUint32(0,true);if(footer!==m.rawBytes)throw Error('Gzip ISIZE mismatch');
 const {Gunzip}=await import('../vendor/fflate-gunzip.min.mjs?v=1');let out=new Uint8Array(m.rawBytes),pos=0,largest=0,finalSeen=false;
 let gunzip=new Gunzip((chunk,final)=>{checkChunk(chunk);largest=Math.max(largest,chunk.length);if(pos+chunk.length>out.length)throw Error('fflate output exceeds expected bytes');out.set(chunk,pos);pos+=chunk.length;if(final)finalSeen=true;});
 for(let i=0;i<a.length;i+=16384){let end=Math.min(i+16384,a.length);gunzip.push(a.subarray(i,end),end===a.length);if((i%131072)===0)await new Promise(resolve=>setTimeout(resolve,0));}
 if(pos!==out.length||!finalSeen)throw Error('fflate output length mismatch/incomplete');
 return{bytes:out,largestChunk:largest,packedBufferBytes:a.length};
}
export async function loadExactGLB(url,m,{forceFflate=false,timeoutMs=60000}={}){
 checkMeta(m);const start=performance.now(),abort=new AbortController(),timer=setTimeout(()=>abort.abort('GLB time limit'),timeoutMs);
 try{
  const response=await fetch(url,{cache:'default',credentials:'omit',signal:abort.signal}),headerMs=performance.now()-start;
  const {stream,stats}=await sniff(response,m);let mode,output,t=performance.now();
  if(stats.kind==='raw'){mode='raw-magic';output=await collectExact(stream,m.rawBytes,'raw GLB');}
  else{
   // Partial platform support may expose the constructor but not gzip.
   // Choose the verified fallback only BEFORE consuming input. A corrupt
   // native stream is a hard integrity error, not a reason to retry it.
   let decoder=null;
   if(!forceFflate&&typeof DecompressionStream==='function'){try{decoder=new DecompressionStream('gzip');}catch{}}
   if(decoder){mode='native-gzip';output=await collectExact(stream.pipeThrough(decoder),m.rawBytes,'native gzip');}
   else{mode='fflate-gzip';output=await fflateDecode(stream,m);}
  }
  const readDecodeMs=performance.now()-t;validateGLB(output.bytes,m.rawBytes);let h=performance.now();if(await digest(output.bytes)!==m.rawSHA256)throw Error('Decoded SHA-256 mismatch');let hashMs=performance.now()-h;
  return {buffer:output.bytes.buffer,report:{mode,...stats,outputBytes:output.bytes.length,largestOutputChunk:output.largestChunk,packedBufferBytes:output.packedBufferBytes||0,headerMs,readDecodeMs,hashMs,totalMs:performance.now()-start,shaVerified:true}};
 }finally{clearTimeout(timer);}
}
