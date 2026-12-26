// HUD guidance only. The mission keeps its true straight-line marker distance,
// stop radius, checkpoint order and actual movement; this helper never drives.
import { STOP_RADIUS } from './mission.js';
export const ROUTE_LOOKAHEAD = 22;
export const ROUTE_GUIDANCE_LABELS = Object.freeze({road:'Follow road',return:'Return to road',back:'Back to marker',marker:'Next marker',zone:'In zone'});
const wrap = x => Math.atan2(Math.sin(x),Math.cos(x));
const finite = (...values) => values.every(Number.isFinite);
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
export function routeGuidance({position,yaw,nearest,checkpoint,checkpointProgress,routeLength,routePoint,holdObjective=false,done=false,offRoad=false}={}) {
  if(done || !position || !nearest || !checkpoint || typeof routePoint !== 'function' || !finite(position.x,position.z,yaw,nearest.x,nearest.z,nearest.distance,nearest.progress,checkpoint.x,checkpoint.z,checkpointProgress,routeLength) || routeLength<=0 || nearest.distance<0 || checkpointProgress<0 || checkpointProgress>routeLength || nearest.progress<0 || nearest.progress>routeLength) return null;
  const distance = Math.hypot(checkpoint.x-position.x,checkpoint.z-position.z);
  const delta = checkpointProgress-nearest.progress;
  // When inside a real stop/transfer zone the existing mission panel owns
  // braking/hold guidance; do not send the vehicle out with a wandering arrow.
  if(holdObjective && distance<=STOP_RADIUS) return {mode:'zone',direction:null,distance};
  let mode,target;
  // Near the actual ordered marker, point to it (rather than past it). A
  // close-looking marker across another bend is not near along the route.
  if(offRoad && nearest.distance>8.7){mode='return';target=nearest;}
  else if(Math.abs(delta)<=ROUTE_LOOKAHEAD && distance<=28){mode='marker';target=checkpoint;}
  else {
    mode=delta<0?'back':'road';
    const at=clamp(nearest.progress + Math.sign(delta)*Math.min(Math.abs(delta),ROUTE_LOOKAHEAD),0,routeLength);
    target=routePoint(at);
  }
  if(!target || !finite(target.x,target.z))return null;
  const dx=target.x-position.x,dz=target.z-position.z;
  if(Math.hypot(dx,dz)<.05)return {mode,direction:null,distance};
  return {mode,direction:-wrap(Math.atan2(dx,dz)-yaw)||0,distance};
}
export function routeGuidanceText(guidance){
  const label=ROUTE_GUIDANCE_LABELS[guidance?.mode];
  if(!label)return null;
  const angle=guidance.direction;
  if(!Number.isFinite(angle))return {label,accessible:label};
  const abs=Math.abs(angle)*180/Math.PI;
  const turn=abs<15?'ahead':abs>=150?'behind':angle<0?'left':'right';
  return {label,accessible:label+', '+turn};
}
