import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

/** One renderer-bound stock transcoder shared by the concurrent boot GLTF
 * consumers. A lease closes its own future parser requests, but in-flight
 * callbacks from a rejected GLTF can still finish before the last disposal. */
export function createKTX2LeasePool(createLoader) {
  const entries = new WeakMap();
  return function acquire(renderer) {
    if (!renderer || (typeof renderer !== 'object' && typeof renderer !== 'function')) throw TypeError('KTX2 requires an actual renderer.');
    let entry = entries.get(renderer);
    if (!entry) {
      entry = {loader:createLoader(renderer),users:0,pending:0,closed:false};
      entries.set(renderer,entry);
    }
    entry.users++;
    let released=false;
    function closeWhenIdle(){
      if(entry.closed||entry.users!==0||entry.pending!==0)return;
      entry.closed=true;entries.delete(renderer);
      // Stock r187 increments its active loader counter only in init(),
      // but dispose() decrements it unconditionally. An uninitialized loader
      // has no worker/source URL/transcoder; simply drop our reference.
      const loader=entry.loader;entry.loader=null;
      if(loader.transcoderPending)loader.dispose();
    }
    function operation(invoke,onLoad,onError){
      if(released||entry.closed){
        const error=new Error('Frostline KTX2 consumer has already finished.');
        if(typeof onError==='function')return onError(error);
        throw error;
      }
      entry.pending++;
      let settled=false;
      const finish=()=>{if(!settled){settled=true;entry.pending--;closeWhenIdle();}};
      const success=texture=>{try{return onLoad?.(texture);}finally{finish();}};
      const failure=error=>{try{if(typeof onError==='function')return onError(error);throw error;}finally{finish();}};
      try{return invoke(success,failure);}catch(error){finish();throw error;}
    }
    // GLTFLoader r187 uses isKTX2Loader, parse and load; the actual stock
    // loader still owns format detection, worker queue and all transcoding.
    const loader={isKTX2Loader:true,
      parse(buffer,onLoad,onError){return operation((ok,fail)=>entry.loader.parse(buffer,ok,fail),onLoad,onError);},
      load(url,onLoad,onProgress,onError){return operation((ok,fail)=>entry.loader.load(url,ok,onProgress,fail),onLoad,onError);}};
    return {loader,release(){if(released)return;released=true;entry.users--;closeWhenIdle();}};
  };
}

export const acquireFrostlineKTX2 = createKTX2LeasePool(renderer=>{
  const basisUrl=new URL((import.meta.env?.BASE_URL||'./')+'vehicle/basis/',document.baseURI).href;
  return new KTX2Loader().setTranscoderPath(basisUrl).detectSupport(renderer).setWorkerLimit(1);
});
