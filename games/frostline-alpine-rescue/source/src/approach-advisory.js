/** Advisory only. No effect on controls, physics, timer, scoring or objective completion. */
import {STOP_RADIUS,STOP_SPEED} from './mission.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
// Local 1D projection of actual source longitudinal drive/traction, including
// a nominal 0.55 s reaction at current throttle. Not collision/curve prediction.
export function estimateApproachTravel({speed,velocitySpeed,grip,profile,grade,integrity=100,targetSpeed=STOP_SPEED,throttle=1}){
 const dt=1/60,power=.72+clamp(integrity,0,100)*.0028,vMax=profile.maxSpeed*power;let v=Math.max(0,speed),w=Math.max(0,velocitySpeed),d=0;
 const g=clamp(grip,.35,1),slope=clamp(grade,-.25,.25);
 for(let i=0;i<600;i++){
  const reacting=i<33;const active=reacting&&throttle>.2,old=v;let a=-slope*4.5;
  if(active)a+=6.6*power*(.78+.22*g)*(1-clamp(v/(vMax*1.13),0,.97));
  if(!reacting)a-=v>.06?9.4*g:0;
  a-=v*(active?.09:.36)*.34+v*Math.abs(v)*.0018;
  v=clamp(v+a*dt,-6.8,Math.max(vMax,Math.abs(old)-4*dt));if((!reacting||!active)&&Math.sign(old)!==Math.sign(v))v=0;if(!active&&Math.abs(v)<.08)v=0;
  w=v+(w-v)*Math.exp(-(reacting?5.6:2.4)*g*dt);d+=Math.max(0,w)*dt;if(!reacting&&Math.max(v,w)<=targetSpeed)return d;
 }
 return d;
}
export function approachAdvisory({phase='playing',objective,progress,checkpointProgress,distance,routeDistance,headingError,signedSpeed,velocitySpeed,grip,profile,grade=0,integrity=100,throttle=1,hold=0}){
 if(!isStopApproachEligible({phase,objective,progress,checkpointProgress,distance,routeDistance,headingError,signedSpeed,velocitySpeed,grip,profile,grade,integrity,throttle,hold}))return null;
 const remaining=checkpointProgress-progress,params={speed:signedSpeed,velocitySpeed,grip,profile,grade,integrity,throttle};
 if((objective.kind==='stop'||objective.kind==='deliver')&&distance>STOP_RADIUS&&remaining<=125&&distance<=125){
   const lead=estimateApproachTravel(params)+3.5;
   if(remaining<=lead&&distance<=lead+4)return{kind:'stop',priority:'brake',label:'Brake for marked stop',distance:Math.max(0,Math.round(distance)),lead:Math.round(lead),targetSpeed:0};
   if(remaining<=lead+16&&distance<=lead+20)return{kind:'stop',priority:'prepare',label:'Prepare to brake',distance:Math.max(0,Math.round(distance)),lead:Math.round(lead),targetSpeed:0};
 }

 return null;
}

/** Fast guard before any per-cue numerical projection or extra terrain queries. */
export function isStopApproachEligible({phase='playing',objective,progress,checkpointProgress,distance,routeDistance,headingError,signedSpeed,velocitySpeed,grip,profile,grade=0,integrity=100,throttle=1,hold=0}){
 const values=[progress,checkpointProgress,distance,routeDistance,headingError,signedSpeed,velocitySpeed,grip,grade,integrity,throttle];
 return phase==='playing'&&!!objective&&!!profile&&Number.isFinite(profile.maxSpeed)&&profile.maxSpeed>0&&values.every(Number.isFinite)&&['stop','deliver'].includes(objective.kind)&&distance>STOP_RADIUS&&distance<=125&&routeDistance>=0&&routeDistance<=8.7&&Math.abs(headingError)<=.70&&signedSpeed>=STOP_SPEED&&velocitySpeed>=0&&hold===0&&grip>0&&checkpointProgress>=progress&&checkpointProgress-progress<=125;
}

/** Same-objective presentation latch, not a control latch. A real held brake
 * can maintain a far-away Brake cue while the estimated distance shrinks.
 * The fresh estimate remains available after release; nothing crosses stages. */
export function advanceApproachCue(input,previous=null){
 if(!isStopApproachEligible(input)||!Number.isInteger(input.objectiveIndex)||input.objectiveIndex<0)return null;
 const {braking=false,distance,objectiveIndex}=input;
 if(braking&&distance<=28)return null; // immediately return existing near-zone panel
 if(braking&&previous?.objectiveIndex===objectiveIndex&&['brake','slowing'].includes(previous.priority))return {kind:'stop',priority:'slowing',label:'Continue slowing',distance:Math.round(distance),targetSpeed:0,objectiveIndex};
 const next=approachAdvisory(input);return next?{...next,objectiveIndex}:null;
}

/** Only changes the existing stop panel presentation; no false hold progress.
 * Existing active hazard/hold workflow wins, not a new competing overlay. */
export function describeApproachCue(cue,{holdObjective,close,hold,showHazard,showHold}){
 if(!holdObjective||close||hold>0||(showHazard&&!showHold)||!cue||cue.kind!=='stop'||!['prepare','brake','slowing'].includes(cue.priority)||!Number.isFinite(cue.distance))return null;
 return {priority:cue.priority,title:cue.label,amount:`${Math.max(0,Math.round(cue.distance))} M`,help:cue.priority==='prepare'?'Advisory · marked stop ahead':'Advisory · slow for marked zone'};
}
