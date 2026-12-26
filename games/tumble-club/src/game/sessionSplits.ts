import {isCourse,type CourseId} from "./progression.ts";

export const MAX_SPLITS=32;
const MAX_TIME=86400;
const EPS=1e-6;
// Ties are the displayed centisecond precision, not replacement of a
// mathematically faster completed run. Store real fixed-step seconds.
export const SPLIT_TIE=.005;
export interface SplitRun { readonly total:number; readonly time:number; readonly splits:readonly (number|null)[] }
export type SplitOutcome="ahead"|"behind"|"tie"|"baseline"|"missing";
export interface SplitRow {
  index:number; time:number|null; reference:number|null; delta:number|null;
  sectorTime:number|null; sectorDelta:number|null; outcome:SplitOutcome;
}
export interface LiveSplit extends SplitRow {referenceTime:number|null}
export interface SplitSummary {
  levelId:CourseId; time:number; referenceTime:number|null; total:number;
  compared:number; ahead:number; tied:number; behind:number; rows:SplitRow[];
}
const validTotal=(n:number)=>Number.isInteger(n)&&n>0&&n<=MAX_SPLITS;
const observedTime=(n:number)=>Number.isFinite(n)&&n>=0&&n<MAX_TIME;
const validFinish=(n:number)=>observedTime(n)&&n>0;
const deltaOf=(current:number|null,reference:number|null)=>current===null||reference===null?null:current-reference;
const duration=(end:number|null,start:number|null)=>end===null||start===null?null:end-start;
const classify=(delta:number|null,hasRef:boolean):SplitOutcome=>delta===null?(hasRef?"missing":"baseline"):Math.abs(delta)<SPLIT_TIE?"tie":delta<0?"ahead":"behind";
const compatible=(ref:SplitRun|null,total:number)=>ref&&ref.total===total&&validRun(ref)?ref:null;

function rowAt(index:number,splits:readonly (number|null)[],ref:SplitRun|null):SplitRow {
  const time=splits[index]??null, reference=ref?.splits[index]??null, delta=deltaOf(time,reference);
  const sectorTime=duration(time,splits[index-1]??null);
  const refSector=duration(reference,ref?.splits[index-1]??null);
  return {index,time,reference,delta,sectorTime,sectorDelta:deltaOf(sectorTime,refSector),
    outcome:classify(delta,ref!==null)};
}

function validRun(run:SplitRun):boolean {
  if(!validTotal(run.total)||!validFinish(run.time)||!Array.isArray(run.splits)||
    run.splits.length!==run.total+1||run.splits[0]!==0)return false;
  let previous=0;
  for(let i=1;i<=run.total;i++){
    const t=run.splits[i];
    if(t===null)continue;
    if(typeof t!=="number"||!observedTime(t)||t<previous-EPS||t>run.time+EPS)return false;
    previous=t;
  }
  return true;
}
const immutable=(run:SplitRun):SplitRun=>Object.freeze({total:run.total,time:run.time,splits:Object.freeze([...run.splits])});

/** Observe only the latest ACTUAL saved checkpoint from each fixed step.
 * A checkpoint passed in X/Z but not saved is invisible here; skipped
 * indices stay null and are never interpolated from ghost poses or progress.
 * All session state is local and bounded, independent of physics/storage. */
export class SplitRecorder {
  private total=0;
  private splits:(number|null)[]=[0];
  private lastIndex=0;
  private lastTime=0;
  reset(total:number){
    this.total=validTotal(total)?total:0;
    this.splits=Array(this.total+1).fill(null);this.splits[0]=0;
    this.lastIndex=0;this.lastTime=0;
  }
  observe(actualCheckpoint:number,elapsed:number):boolean {
    if(!Number.isInteger(actualCheckpoint)||actualCheckpoint<=this.lastIndex||actualCheckpoint>this.total||
       !observedTime(elapsed)||elapsed<this.lastTime-EPS)return false;
    this.splits[actualCheckpoint]=elapsed;this.lastIndex=actualCheckpoint;this.lastTime=elapsed;return true;
  }
  finish(actualFinishTime:number):SplitRun|null {
    const r={total:this.total,time:actualFinishTime,splits:this.splits};
    return validRun(r)?immutable(r):null;
  }
  live(ref:SplitRun|null,currentTime:number):LiveSplit|null {
    if(!this.lastIndex||!observedTime(currentTime)||currentTime<this.lastTime-EPS||currentTime-this.lastTime>2.4)return null;
    const reference=compatible(ref,this.total);
    return {...rowAt(this.lastIndex,this.splits,reference),referenceTime:reference?.time??null};
  }
  snapshot(){return {total:this.total,lastIndex:this.lastIndex,splits:[...this.splits]};}
}

/** A single fastest COMPLETED run per course, no persistence or cross-session
 * reference, no independent "best sector" fabrication. Slightly faster
 * valid finish replaces even if display precision ties; equal/slower stays. */
export class SessionSplitLibrary {
  private records=new Map<CourseId,SplitRun>();
  get(id:string,total?:number):SplitRun|null {
    if(!isCourse(id))return null;
    const run=this.records.get(id)??null;
    return total===undefined?run:compatible(run,total);
  }
  times():Partial<Record<CourseId,number>>{
    return Object.fromEntries([...this.records].map(([id,run])=>[id,run.time]));
  }
  record(id:string,run:SplitRun|null,completed:boolean):boolean {
    if(!completed||!isCourse(id)||!run||!validRun(run))return false;
    const old=this.records.get(id);
    if(old&&old.total===run.total&&run.time>=old.time-EPS)return false;
    this.records.set(id,immutable(run));return true;
  }
}

export function summarizeSplits(id:string,run:SplitRun|null,ref:SplitRun|null):SplitSummary|null {
  if(!isCourse(id)||!run||!validRun(run))return null;
  const reference=compatible(ref,run.total);
  const rows:Array<SplitRow>=[];
  let ahead=0,behind=0,tied=0;
  for(let i=1;i<=run.total;i++){
    const row=rowAt(i,run.splits,reference);rows.push(row);
    if(row.outcome==="ahead")ahead++;
    else if(row.outcome==="behind")behind++;
    else if(row.outcome==="tie")tied++;
  }
  return {levelId:id,time:run.time,referenceTime:reference?.time??null,total:run.total,
    compared:ahead+behind+tied,ahead,tied,behind,rows};
}
export function formatSplitDelta(delta:number|null):string {
  if(delta===null||!Number.isFinite(delta))return "—";
  if(Math.abs(delta)<SPLIT_TIE)return "0.00s";
  return (delta<0?"−":"+")+Math.abs(delta).toFixed(2)+"s";
}
