/** QA-only controller driven by numeric coordinates that the actual visible
 * Frostline HUD Canvas2D map draws. No simulation/world mutation and not a
 * driver-safety system. Returns desired genuine keyboard states. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function prepareHudRoute(points){const cumulative=[0];for(let i=1;i<points.length;i++)cumulative[i]=cumulative[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);if(points.length<2||!Number.isFinite(cumulative.at(-1))||cumulative.at(-1)<=0)throw Error('invalid observed HUD route');return {points,cumulative,length:cumulative.at(-1)};}
function pathAt(route,fraction){const t=clamp(fraction,0,1)*route.length;let low=0,high=route.points.length-1;while(low+1<high){const mid=(low+high)>>1;if(route.cumulative[mid]<t)low=mid;else high=mid;}const a=route.points[low],b=route.points[high],s=(t-route.cumulative[low])/(route.cumulative[high]-route.cumulative[low]||1);return [a[0]+(b[0]-a[0])*s,a[1]+(b[1]-a[1])*s];}
export function routeHeadingDecision(route,{marker,heading,routeProgress,speedKmh,routeLength=2145.043561141716}){
 if(!marker||![...marker,heading,routeProgress,speedKmh,routeLength].every(Number.isFinite)||routeLength<=0)throw Error('invalid observed marker');
 const v=Math.max(0,speedKmh/3.6),lookAhead=12+v*.52,target=pathAt(route,routeProgress+lookAhead/routeLength),here=pathAt(route,routeProgress),ahead=pathAt(route,routeProgress+(lookAhead+12)/routeLength);
 const desired=Math.atan2(marker[0]-target[0],marker[1]-target[1]),error=wrap(desired-heading),nearHeading=Math.atan2(here[0]-target[0],here[1]-target[1]),farHeading=Math.atan2(target[0]-ahead[0],target[1]-ahead[1]),curve=Math.abs(wrap(farHeading-nearHeading));
 const speedTarget=Math.abs(error)>.48||curve>.55?12.5:Math.abs(error)>.28||curve>.32?16.5:20.5;
 const steer=error>.065?'a':error<-.065?'d':null;
 return {steer,speedTarget,error,curve,desired,lookAhead};
}
export function decideRouteInput(route,view,prior={}){
 const h=routeHeadingDecision(route,view),v=Math.max(0,view.speedKmh/3.6),checkpoint=view.checkpoint,distance=view.distance,elapsed=view.elapsed;
 let cueAt=prior.checkpoint===checkpoint?prior.cueAt:undefined;
 if(checkpoint===1&&view.advice==='brake'&&distance>28&&cueAt===undefined)cueAt=elapsed;
 const stopMode=checkpoint===1&&((cueAt!==undefined&&elapsed>=cueAt+.49)||distance<=17);
 const steer=v<.7?null:h.steer;
 const braking=stopMode||v>h.speedTarget+3.2;
 // Maintain forward approach during the explicit nominal reaction delay.
 const reacting=checkpoint===1&&cueAt!==undefined&&!stopMode;
 const forward=!braking&&(reacting||v<h.speedTarget+.30);
 return {keys:[...(forward?['w']:[]),...(braking?['Space']:[]),...(steer?[steer]:[])],checkpoint,cueAt,stopMode,forward,braking,...h};
}
