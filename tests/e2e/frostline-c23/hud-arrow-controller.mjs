/** QA-only manual-input policy. Takes only emitted HUD/text/arrow readouts;
 * never imported by the game, never writes simulation state. */
export function decideArrowInput(v,previous={}){
 const required=[v.checkpoint,v.distance,v.speedKmh,v.elapsed,v.speedLimit];if(!required.every(Number.isFinite))throw Error('invalid rounded HUD telemetry');
 const hold=v.kind==='stop'||v.kind==='deliver',actualZone=hold&&v.mode==='zone',uiSpeed=v.speedKmh/3.6,absSpeed=Math.abs(uiSpeed),error=Number.isFinite(v.direction)?-v.direction:0;
 let cueTime=previous.checkpoint===v.checkpoint?previous.cueTime:null,creep=previous.checkpoint===v.checkpoint?!!previous.creep:false;
 if(hold&&v.advice==='brake'&&cueTime==null&&!creep)cueTime=v.elapsed;
 let speedTarget=Math.abs(error)>.85?7.5:Math.abs(error)>.48?12.5:Math.abs(error)>.28?16.5:20.5;
 if(v.kind==='hazard'||v.hazard)speedTarget=Math.min(speedTarget,v.speedLimit/3.6-.7);
 if(v.offRoad)speedTarget=Math.min(speedTarget,8);
 if(hold&&v.distance<=18)speedTarget=Math.min(speedTarget,4.2);
 const reacted=cueTime!==null&&cueTime!==undefined&&v.elapsed>=cueTime+.49;
 if(hold&&reacted&&absSpeed<=.9&&!actualZone){creep=true;cueTime=null;}
 if(creep&&hold)speedTarget=Math.min(speedTarget,4.2);
 const braking=actualZone||(!creep&&reacted)||uiSpeed>speedTarget+1.5,forward=!braking&&uiSpeed<speedTarget+.2,steering=!actualZone&&absSpeed>.65,left=steering&&error>.055,right=steering&&error<-.055;
 return {checkpoint:v.checkpoint,cueTime,creep,forward,braking,left,right,error,speedTarget,keys:[...(forward?['w']:[]),...(braking?['Space']:[]),...(left?['a']:[]),...(right?['d']:[])]};
}
