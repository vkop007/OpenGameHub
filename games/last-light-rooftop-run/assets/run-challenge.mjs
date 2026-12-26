import { COURSES,courseId,formatTime } from './run-insights.mjs';

export const GOAL_MODES=Object.freeze(['open','clean','timed_clean']);
const defaults=()=>({mode:'open',targetMs:90_000});
export function validGoalSeconds(seconds){return Number.isInteger(seconds)&&seconds>=30&&seconds<=300;}
export function normalizeGoal(mode,seconds){
 if(!GOAL_MODES.includes(mode)||!validGoalSeconds(seconds))return null;
 return {mode,targetMs:seconds*1000};
}

/**
 * Session-only personal challenge, based entirely on the original engine
 * game-clock, real checkpoint count and authoritative observed finish result.
 * Not gameplay fitness/leaderboard scoring, no physics or timer mutation.
 */
export function createChallengeTracker(){
 const configs=new Map(),results=new Map();
 let active=null;
 function config(id){if(!configs.has(id))configs.set(id,defaults());return configs.get(id)}
 function stats(id){if(!results.has(id))results.set(id,{completed:0,cleared:0,last:null});return results.get(id)}
 function set(course,mode,seconds,state){
  const id=courseId(course),goal=normalizeGoal(mode,seconds);
  if(!id||!goal||state!=='menu')return false;
  configs.set(id,goal);return true;
 }
 function update({course,state,timerMs,current,session}={}){
  const id=courseId(course);
  if(!id||!Number.isFinite(timerMs)||timerMs<0)return;
  // The existing journal has already observed this actual game's state
  // and attempt. Snapshot the selected challenge on first timed sampling.
  if(current&&current.course===id&&current.timeMs>0&&
    (state==='running'||state==='paused')&&(!active||active.course!==id||active.attemptId!==current.id)){
   active={course:id,attemptId:current.id,goal:{...config(id)}};
  }
  if(state==='finished'&&active?.course===id){
   const last=session?.last;
   if(last?.completed===true&&last.id===active.attemptId&&last.timeMs>0){
    const goal=active.goal;
    if(goal.mode!=='open'){
     const expected=COURSES[id].gates.length;
     const all=last.total===expected&&last.reached===expected;
     const within=goal.mode!=='timed_clean'||last.timeMs<=goal.targetMs;
     const success=all&&within;
     const record={attemptId:last.id,mode:goal.mode,targetMs:goal.mode==='timed_clean'?goal.targetMs:null,
       timeMs:last.timeMs,reached:last.reached,total:expected,success,
       reason:!all?'gates':!within?'time':'cleared'};
     const s=stats(id);s.completed++;if(success)s.cleared++;s.last=record;
    }
   }
   // The same real finish cannot create duplicate challenge results.
   active=null;
  }else if(state==='menu'||state==='ready'&&timerMs===0||active&&active.course!==id){
   // Restart / abandoned attempts are not completed challenges or wins.
   active=null;
  }
 }
 return {
  set,update,
  getConfig(course){const id=courseId(course);return id?{...config(id)}:defaults()},
  getActive(course){const id=courseId(course);return active?.course===id?{...active,goal:{...active.goal}}:null},
  getStats(course){const id=courseId(course),s=id?stats(id):{completed:0,cleared:0,last:null};return {...s,last:s.last?{...s.last}:null}}
 };
}

export function goalOutcomeText(result){
 if(!result)return '';
 if(result.success){
  const summary='Challenge cleared · '+result.total+'/'+result.total+' gates · '+formatTime(result.timeMs);
  if(result.mode!=='timed_clean'||!Number.isFinite(result.targetMs))return summary;
  const margin=result.targetMs-result.timeMs;
  return summary+(margin===0?' · Matched target':' · '+formatTime(Math.max(0,margin))+' under target');
 }
 if(result.reason==='gates')return 'Challenge not cleared · '+result.reached+'/'+result.total+' gates reached';
 return 'Time target missed · '+formatTime(result.timeMs)+' / target '+formatTime(result.targetMs)+' · '+formatTime(Math.max(0,result.timeMs-result.targetMs))+' over';
}

export function goalHudText(goal,checkpoint,timerMs){
 if(!goal||!checkpoint||!Number.isFinite(timerMs))return '';
 const all=checkpoint.reached===checkpoint.total;
 const gates=checkpoint.reached+'/'+checkpoint.total+' gates';
 if(goal.mode==='clean')return all?'All gates · reach beacon':'All gates · '+gates;
 if(goal.mode!=='timed_clean')return '';
 const remaining=goal.targetMs-timerMs;
 return remaining>=0?formatTime(remaining)+' left · '+(all?'reach beacon':gates):
  '+'+formatTime(-remaining)+' over · finish course';
}

/** Observe only the existing low-rate session sample; no extra RAF. */
export function createChallengePresenter({mode,seconds,secondsRow,hint,summary,hud,heading,readout,finish,gameHud,getState,getCourse}){
 const tracker=createChallengeTracker();let shownCourse=null,lastHud='',lastFinish='',lastSummary='';
 const setText=(el,text)=>{if(el.textContent!==text)el.textContent=text};
 const syncInputs=id=>{
  const goal=tracker.getConfig(id);
  mode.value=goal.mode;seconds.value=String(goal.targetMs/1000);
  secondsRow.classList.toggle('hidden',goal.mode!=='timed_clean');
  setText(hint,goal.mode==='open'?'No extra goal. Run your own route.':
    goal.mode==='clean'?'Reach every actual checkpoint and finish at the beacon.':
    'Reach every checkpoint and beat your chosen game-clock time. Finish even if the target is missed.');
 };
 function change(){
  const id=courseId(getCourse());let n=Number(seconds.value);
  if(getState()!=='menu'){if(id)syncInputs(id);return;}
  if(id&&mode.value!=='timed_clean'&&!validGoalSeconds(n))n=tracker.getConfig(id).targetMs/1000;
  if(!id||!tracker.set(id,mode.value,n,getState())){
   if(id){const goal=tracker.getConfig(id);setText(hint,'Choose a target from 30 to 300 seconds. Last valid target: '+Math.round(goal.targetMs/1000)+'s.');}
   return;
  }
  syncInputs(id);
 }
 mode.addEventListener('change',change);
 seconds.addEventListener('change',change);
 seconds.addEventListener('blur',()=>{
  if(!validGoalSeconds(Number(seconds.value))){const id=courseId(getCourse());if(id)syncInputs(id)}
 });
 function update({course,state,checkpoint,timerMs,current,session}){
  const id=courseId(course);if(!id)return;
  tracker.update({course:id,state,timerMs,current,session});
  if(id!==shownCourse){shownCourse=id;lastHud=lastFinish=lastSummary='';syncInputs(id)}
  const ch=tracker.getStats(id);const summaryKey=JSON.stringify(ch);
  if(summaryKey!==lastSummary){
   lastSummary=summaryKey;
   setText(summary,ch.completed?'Session challenges: '+ch.cleared+' cleared / '+ch.completed+' finished. '+goalOutcomeText(ch.last):'No completed challenges yet in this session.');
  }
  const goal=tracker.getActive(id)?.goal??tracker.getConfig(id);
  const cp=checkpoint?.total===COURSES[id].gates.length?checkpoint:null;
  const visible=goal.mode!=='open'&&cp&&['ready','running'].includes(state)&&!gameHud.classList.contains('hidden');
  hud.classList.toggle('hidden',!visible);
  if(visible){
   const remaining=goal.targetMs-timerMs;
   const text=goalHudText(goal,cp,timerMs);
   const key=goal.mode+'|'+text;
   if(key!==lastHud){
    lastHud=key;setText(heading,goal.mode==='clean'?'CLEAN CHALLENGE':'TIMED CHALLENGE');setText(readout,text);
    hud.classList.toggle('goal-missed',goal.mode==='timed_clean'&&remaining<0);
   }
  }else lastHud='';
  const actualResult=state==='finished'&&ch.last&&session?.last?.id===ch.last.attemptId?ch.last:null;
  finish.classList.toggle('hidden',!actualResult);
  if(actualResult){
   const text=goalOutcomeText(actualResult);
   if(text!==lastFinish){lastFinish=text;setText(finish,text);finish.classList.toggle('challenge-cleared',actualResult.success)}
  }else lastFinish='';
 }
 return {update};
}
