import { checkpointSpawnAnchor } from "./checkpointSpawn.ts";
import type { Course } from "./course";
import type { RaceSim } from "./sim";
import { sectorCoach, type PracticeCoach } from "./practiceCoach.ts";

export interface PracticeOption {
  startIndex:number;
  startLabel:string;
  goalIndex:number|null;
  goalLabel:string;
  spawn:{x:number;y:number;z:number;yaw:number;groundY:number};
  goalZ:number;
  coach:PracticeCoach;
}
export interface PracticeView {
  startIndex:number;
  startLabel:string;
  goalIndex:number|null;
  goalLabel:string;
  complete:boolean;
  elapsed:number;
  progress:number;
  remaining:number;
  nextStartIndex:number|null;
  coach:PracticeCoach;
  splashes:number;
  zaps:number;
}
type PracticeCourse=Pick<Course,"checkpoints"|"startPositions"|"startZ"|"finishZ">&Partial<Pick<Course,"sections">>;
const finite=(...values:number[])=>values.every(Number.isFinite);
export function practiceLabel(option:PracticeOption){
  const from=option.startIndex===0?"Start":"CP"+option.startIndex+" "+option.startLabel;
  const to=option.goalIndex===null?"Finish":"CP"+option.goalIndex+" "+option.goalLabel;
  return from+" → "+to;
}
/** Every sector is derived from the actual sorted physical checkpoints,
 * never a separately authored progress coordinate. Use the same
 * respawn position as a genuine ranked checkpoint, including its height
 * and yaw. Omit any degenerate sector whose actual spawn is already over
 * the next event's threshold. */
export function practiceOptions(course:PracticeCourse):PracticeOption[]{
  const first=course.startPositions[0];
  if(!first||!finite(first.x,first.y,first.z,first.yaw,course.finishZ))return [];
  const checkpoints=course.checkpoints.filter(c=>Number.isInteger(c.index)&&c.index>0&&finite(c.x,c.y,c.z,c.yaw)).slice().sort((a,b)=>a.index-b.index);
  const options:PracticeOption[]=[];
  for(let i=-1;i<checkpoints.length;i++){
    const start=i<0?null:checkpoints[i],goal=checkpoints[i+1]??null;
    const spawn=start?checkpointSpawnAnchor(start):{...first,groundY:first.y};
    const goalZ=goal?.z??course.finishZ;
    if(!finite(spawn.x,spawn.y,spawn.z,spawn.yaw,spawn.groundY,goalZ)||spawn.z<=goalZ+(goal!==null ? .41 : 0))continue;
    options.push({startIndex:start?.index??0,startLabel:start?.label??"Start",goalIndex:goal?.index??null,goalLabel:goal?.label??"Finish",spawn,goalZ,coach:sectorCoach(spawn.z,goalZ,course.sections)});
  }
  return options;
}
/** Isolated practice setup after the ordinary reset. Solo uses the same
 * existing RaceSim physics, obstacles and real checkpoint events, without
 * modifying any ranked-mode equations or route geometry. */
export function placePracticeRunner(sim:RaceSim,option:PracticeOption){
  const actual=practiceOptions(sim.course).find(o=>o.startIndex===option.startIndex);
  if(!actual||actual.goalIndex!==option.goalIndex)return false;
  const p=sim.player,s=actual.spawn;
  p.pos.set(s.x,s.y,s.z);p.vel.set(0,0,0);
  p.respawn.copy(p.pos);p.respawnYaw=s.yaw;p.yaw=s.yaw;
  p.grounded=true;p.ground=null;p.groundY=s.groundY;
  p.checkpoint=actual.startIndex;
  // Equivalent to the existing real checkpoint respawn's 1.5s hazard
  // grace, only for selected nonzero solo practice starts. The ordinary
  // Start sector and every ranked race receive no special protection.
  p.invuln=actual.startIndex>0?1.5:0;
  // The user explicitly chose solo unranked training. Normal sim.reset()
  // recreates all eight racers on the next ranked race/course switch.
  sim.racers=[p];sim.autoPlay=false;
  return true;
}
export class PracticeSession {
  readonly option:PracticeOption;
  readonly nextStartIndex:number|null;
  private result:number|null=null;
  constructor(option:PracticeOption,options:readonly PracticeOption[]){
    this.option=option;this.nextStartIndex=options.find(o=>o.startIndex>option.startIndex)?.startIndex??null;
  }
  get complete(){return this.result!==null;}
  /** Only the real existing RaceSim checkpoint award or finish event can
   * complete practice. A point beyond a checkpoint at the wrong elevation
   * or an ordinary positional progress value never counts. */
  observe(checkpoint:number,finished:boolean,time:number,finishTime:number){
    if(this.complete||!finite(time)||time<=0)return false;
    const goal=this.option.goalIndex;
    if(goal===null){if(!finished||!finite(finishTime)||finishTime<=0||finishTime>time)return false;this.result=finishTime;}
    else {if(!Number.isInteger(checkpoint)||checkpoint<goal)return false;this.result=time;}
    return true;
  }
  view(z:number,time:number,splashes:number,zaps:number):PracticeView{
    const option=this.option,pos=Number.isFinite(z)?z:option.spawn.z,span=Math.max(.001,option.spawn.z-option.goalZ);
    // Reserve 100% for the real successful event, not proximity or a
    // jump below a checkpoint. Signed remaining distance retains "back".
    const progress=this.complete?1:Math.max(0,Math.min(.98,(option.spawn.z-pos)/span));
    return {startIndex:option.startIndex,startLabel:option.startLabel,goalIndex:option.goalIndex,goalLabel:option.goalLabel,
      complete:this.complete,elapsed:this.result??(Number.isFinite(time)?Math.max(0,time):0),progress,
      remaining:Math.round(pos-option.goalZ),nextStartIndex:this.nextStartIndex,coach:option.coach,splashes,zaps};
  }
}
