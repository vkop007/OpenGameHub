// Session-only authored native recovery feedback, never infer
// a fall/catch from position, clock discontinuity, toast text, or sampling.
// No game state, physics, timer, checkpoint, existing journal/PB writes.
import {COURSES,courseId} from './run-insights.mjs';
export const RECOVERY_HOOK='__OGH_RUN_RECOVERY_OBSERVER';
export const RECOVERY_CUE_MS=3200; // actual game elapsed time, not wall-time
const isInt=n=>Number.isSafeInteger(n);
export function createRecoveryTracker(){
  let run=null,serial=0,eventSerial=0;
  function snapshot(){return run?{...run,last:run.last?{...run.last}:null}:null;}
  function notify(payload){
    const course=courseId(payload?.course),expected=course?COURSES[course].gates:null;
    if(!course||payload.total!==expected.length||!isInt(payload.elapsedMs)||payload.elapsedMs<0||!isInt(payload.reached)||payload.reached<0||payload.reached>expected.length)return false;
    if(payload.kind==='reset'){
      if(payload.state!=='ready'||payload.elapsedMs!==0||payload.reached!==0)return false;
      run={serial:++serial,course,total:expected.length,falls:0,pursuerRecoveries:0,recoveries:0,last:null};return true;
    }
    // Native caught-animation branch also completes while paused (it runs
    // before ordinary ready/running movement). Fall branch cannot run paused.
    const actualRecoveryState=payload.state==='running'||(payload.reason==='pursuer'&&payload.state==='paused');
    if(payload.kind!=='recovery'||!run||run.course!==course||run.total!==expected.length||!actualRecoveryState||payload.elapsedMs===0||!['fall','pursuer'].includes(payload.reason))return false;
    // Authoritative native start/reset resets counts; a timer/cp reversal
    // without such a signal is unsafe. Do not fabricate a new run.
    if(run.last&&(payload.elapsedMs<run.last.elapsedMs||payload.reached<run.last.reached))return false;
    run.last={eventId:++eventSerial,reason:payload.reason,reached:payload.reached,elapsedMs:payload.elapsedMs};
    run.recoveries++;if(payload.reason==='fall')run.falls++;else run.pursuerRecoveries++;return true;
  }
  return {notify,snapshot};
}
export function recoveryCue(run,{course,state,timerMs,hudVisible}={}){
  const id=courseId(course),last=run?.last;
  if(!last||run.course!==id||state!=='running'||!hudVisible||!isInt(timerMs)||timerMs<last.elapsedMs||timerMs-last.elapsedMs>RECOVERY_CUE_MS)return null;
  const anchor=last.reached===0?'Course start':COURSES[id].gates[last.reached-1];
  // Native caught animation pauses the game timer before the actual return;
  // do not claim continuously advancing wall or game time during that beat.
  return {eventId:last.eventId,title:last.reason==='fall'?'FALL RECOVERED':'PURSUER RECOVERY',detail:anchor+' · elapsed kept',anchor,elapsedMs:last.elapsedMs,reason:last.reason};
}
export function recoveryDebrief(run,{course,state,timerMs}={}){
  if(!run||run.course!==courseId(course)||state!=='finished'||!isInt(timerMs)||timerMs<=0||run.last&&timerMs<run.last.elapsedMs)return null;
  return {serial:run.serial,text:'Checkpoint/start recoveries: '+run.recoveries+' ('+run.falls+' '+(run.falls===1?'fall':'falls')+' · '+run.pursuerRecoveries+' pursuer)',recoveries:run.recoveries,falls:run.falls,pursuerRecoveries:run.pursuerRecoveries};
}
export function createRecoveryPresenter({tracker,card,title,detail,debrief}){
  let previousCue='',previousDebrief='';
  function update(sample){const run=tracker.snapshot(),cue=recoveryCue(run,sample),finish=recoveryDebrief(run,sample),cueKey=cue?String(cue.eventId):'',finishKey=finish?String(finish.serial)+':'+finish.recoveries:'';
    if(cueKey!==previousCue){previousCue=cueKey;card.classList.toggle('hidden',!cue);if(cue){title.textContent=cue.title;detail.textContent=cue.detail;}else{title.textContent='';detail.textContent='';}}
    if(finishKey!==previousDebrief){previousDebrief=finishKey;debrief.classList.toggle('hidden',!finish);debrief.textContent=finish?.text??'';}
  }
  return {update};
}
// Read-only current browser-observed recovery state for native diagnostics.
// No global data writes, simulated reset, score or game control exposure.
let liveTracker=null;
export const getRecoveryRunSnapshot=()=>liveTracker?.snapshot()??null;
export function createRecoveryController(env=globalThis){
  const tracker=createRecoveryTracker();let hook=null,closed=false;
  function onHide(e){if(!e.persisted)dispose();}
  function dispose(){closed=true;if(hook&&env[RECOVERY_HOOK]===hook)delete env[RECOVERY_HOOK];if(liveTracker===tracker)liveTracker=null;env.removeEventListener?.('pagehide',onHide);hook=null;}
  function install(){if(closed||hook||env[RECOVERY_HOOK]!==undefined)return false;hook=event=>tracker.notify(event);try{env[RECOVERY_HOOK]=hook;if(env[RECOVERY_HOOK]!==hook)throw Error('observer unavailable');env.addEventListener?.('pagehide',onHide);if(typeof window!=='undefined'&&env===window)liveTracker=tracker;return true;}catch{if(env[RECOVERY_HOOK]===hook)delete env[RECOVERY_HOOK];hook=null;return false;}}
  return {tracker,install,dispose};
}
