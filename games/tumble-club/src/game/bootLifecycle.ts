/** Prepare one honest first-paint opportunity and one existing synchronous
 * Game construction. No fake progress, elapsed-time readiness, or retry. */
export type BootHost={
  hidden?:()=>boolean;
  requestAnimationFrame?:(callback:FrameRequestCallback)=>number;
  cancelAnimationFrame?:(handle:number)=>void;
  setTimeout:(callback:()=>void,delay:number)=>number;
  clearTimeout:(handle:number)=>void;
};
export function scheduleBootPaint(run:()=>void,host:BootHost,{maxDelayMs=50}={}){
  let done=false,first:number|null=null,second:number|null=null,timer:number|null=null;
  const cancel=()=>{
    if(done)return;done=true;
    if(first!==null)host.cancelAnimationFrame?.(first);
    if(second!==null)host.cancelAnimationFrame?.(second);
    if(timer!==null)host.clearTimeout(timer);
    first=second=timer=null;
  };
  const fire=()=>{if(done)return;cancel();run();};
  // A hidden tab cannot depend on animation frames. Visible tabs get an
  // ordinary frame opportunity, not a promise of actual compositor paint.
  try{
    if(host.hidden?.()||typeof host.requestAnimationFrame!=="function"){
      timer=host.setTimeout(fire,0);
    }else{
      timer=host.setTimeout(fire,Math.max(0,maxDelayMs));
      first=host.requestAnimationFrame(()=>{first=null;if(!done)second=host.requestAnimationFrame!(()=>{second=null;fire();});});
    }
  }catch(error){cancel();throw error;}
  return cancel;
}

type Phase="loading"|"constructing"|"ready"|"error"|"disposed";
export type BootView={phase:"loading"|"ready"|"error";contextLost?:boolean};
type Disposable={dispose:()=>void};
type BootArgs<G extends Disposable>={
  schedule:(run:()=>void)=>()=>void;
  construct:()=>G;
  isContextLost?:(g:G)=>boolean;
  publish?:(g:G)=>void;
  clear?:(g:G)=>void;
  onState?:(state:BootView)=>void;
  onError?:(error:unknown)=>void;
  bridge:{ready:()=>void;error:(contextLost?:boolean)=>void};
};
/** Own at most one completed Game instance. A cancelled/interrupted mount
 * can never publish a late candidate or emit false READY; disposal is once.
 * A constructor which throws before returning owns its inaccessible partial
 * resources; this lifecycle does not claim to recover them. */
export function createBootSession<G extends Disposable>({
  schedule,construct,isContextLost=()=>false,publish=()=>{},clear=()=>{},onState=()=>{},onError=()=>{},bridge,
}:BootArgs<G>){
  let phase:Phase="loading",started=false,cancelScheduled:(()=>void)|null=null,owned:G|null=null;
  const disposed=new WeakSet<G>();
  const disposeOnce=(g:G|null|undefined)=>{
    if(!g||disposed.has(g))return;
    disposed.add(g);
    try{g.dispose();}catch{/* interrupted graphics context */}
  };
  const cancel=()=>{const fn=cancelScheduled;cancelScheduled=null;fn?.();};
  const release=()=>{
    const g=owned;owned=null;
    if(g){try{clear(g);}catch(error){onError(error);}finally{disposeOnce(g);}}
  };
  const failure=(lost=false)=>{
    if(phase==="disposed"||phase==="error")return;
    phase="error";cancel();release();
    try{bridge.error(lost);}finally{onState({phase:"error",contextLost:lost});}
  };
  const run=()=>{
    if(phase!=="loading")return;
    cancelScheduled=null;phase="constructing";
    let candidate:G;
    try{candidate=construct();}
    catch(error){if((phase as Phase)!=="error"&&(phase as Phase)!=="disposed"){onError(error);failure(false);}return;}
    if(phase!=="constructing"){disposeOnce(candidate);return;}
    if(!candidate){failure(false);return;}
    try{if(isContextLost(candidate)){disposeOnce(candidate);failure(true);return;}}
    catch(error){disposeOnce(candidate);onError(error);failure(false);return;}
    if(phase!=="constructing"){disposeOnce(candidate);return;}
    owned=candidate;
    try{publish(candidate);}catch(error){onError(error);failure(false);return;}
    if(phase!=="constructing"){release();return;}
    phase="ready";try{bridge.ready();}catch(error){onError(error);failure(false);return;}
    if(phase==="ready")onState({phase:"ready"});
  };
  return {
    start(){
      if(started||phase!=="loading")return;started=true;
      try{const c=schedule(run);if(phase==="loading")cancelScheduled=c;else c?.();}
      catch(error){if((phase as Phase)!=="disposed"&&(phase as Phase)!=="error"){onError(error);failure(false);}}
    },
    contextLost(){failure(true);},
    dispose(){if(phase==="disposed")return;phase="disposed";cancel();release();},
    phase:()=>phase,
    getGame:()=>phase==="ready"?owned:null,
  };
}
