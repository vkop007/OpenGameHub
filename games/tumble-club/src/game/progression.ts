import type { SplitSummary } from "./sessionSplits";
/** Course progression is kept in memory even if a sandboxed iframe is an
 * opaque origin and the browser refuses Web Storage. No account/network
 * requests. Device storage is optional; ghosts are always session-only. */
export const COURSE_IDS = ["cove", "frost", "forge", "sunset"] as const;
export type CourseId = typeof COURSE_IDS[number];
export type Medal = "none" | "bronze" | "silver" | "gold";
export interface CourseProgress {
  bestTime: number | null;
  bestPlace: number | null;
  medal: Medal;
  clean: boolean;
  finishes: number;
}
export type ProgressMap = Record<CourseId, CourseProgress>;
export interface FinishInput {
  levelId: string; finished: boolean; time: number; place: number; splashes: number; zaps: number;
}
export interface FinishSummary {
  levelId: CourseId; time: number; previousBest: number | null; bestTime: number;
  delta: number | null; newBest: boolean; medal: Medal; bestMedal: Medal;
  newMedal: boolean; clean: boolean; newClean: boolean;
}
export interface ProgressSnapshot { courses: ProgressMap; sessionOnly: boolean; }
export interface ProgressView extends ProgressSnapshot {
  result: FinishSummary | null;
  ghosts: Partial<Record<CourseId, number>>;
  ghostEnabled: boolean;
  splitResult?: SplitSummary|null;
  splitReferenceTimes?: Partial<Record<CourseId,number>>;
}
type StorageAccess = Pick<Storage, "getItem" | "setItem">;
const KEY = "tumble-club-progress-v2";
const LEGACY = "tumble-club-best-v1";
const medalRank: Record<Medal, number> = {none:0,bronze:1,silver:2,gold:3};
export const isCourse = (id: string): id is CourseId => (COURSE_IDS as readonly string[]).includes(id);
export const medalForPlace = (place: number): Medal => !Number.isInteger(place) || place<1 || place>8
  ? "none" : place===1 ? "gold" : place<=3 ? "silver" : "bronze";
const validTime = (n: unknown): n is number => typeof n==="number" && Number.isFinite(n) && n>0 && n<86400;
const validPlace = (n: unknown): n is number => typeof n==="number" && Number.isInteger(n) && n>=1 && n<=8;
const validCount = (n: unknown): n is number => typeof n==="number" && Number.isSafeInteger(n) && n>=0 && n<=1e7;
const empty = (): CourseProgress => ({bestTime:null,bestPlace:null,medal:"none",clean:false,finishes:0});
export const emptyProgress = (): ProgressMap => ({cove:empty(),frost:empty(),forge:empty(),sunset:empty()});
export const initialProgressView = (): ProgressView => ({courses:emptyProgress(),sessionOnly:true,result:null,ghosts:{},ghostEnabled:false});
const object = (v: unknown): Record<string, unknown> | null => v && typeof v==="object" && !Array.isArray(v) ? v as Record<string,unknown> : null;
function parse(raw: string | null) {
  if(!raw)return null;
  try{return object(JSON.parse(raw));}catch{return null;}
}

export class ProgressionStore {
  private courses = emptyProgress();
  private storage: StorageAccess | null;
  private lastRun: number | null = null;
  constructor(storage: StorageAccess | null = null) {
    this.storage=storage;
    if(!storage)return;
    // A valid legacy best time is retained if upgrading outside the opaque
    // hub; do not invent earned medals, places or clean runs.
    let saved: Record<string, unknown> | null, legacy: Record<string, unknown> | null;
    try{
      saved=parse(storage.getItem(KEY));legacy=parse(storage.getItem(LEGACY));
    }catch{this.storage=null;return;}
    for(const id of COURSE_IDS){
      const data=object(saved?.[id]);
      const c=this.courses[id];
      if(validTime(data?.bestTime))c.bestTime=data.bestTime;
      const old=legacy?.[id];
      if(validTime(old)&&(c.bestTime===null||old<c.bestTime))c.bestTime=old;
      if(data && validPlace(data.bestPlace) && validCount(data.finishes) && data.finishes>0){
        c.bestPlace=data.bestPlace;c.medal=medalForPlace(data.bestPlace);
        c.clean=data.clean===true;c.finishes=data.finishes;
      }
    }
  }
  get sessionOnly(){return this.storage===null;}
  snapshot(): ProgressSnapshot {
    return {sessionOnly:this.sessionOnly,courses:{cove:{...this.courses.cove},frost:{...this.courses.frost},forge:{...this.courses.forge},sunset:{...this.courses.sunset}}};
  }
  record(runId:number, input: FinishInput): FinishSummary | null {
    if(!Number.isSafeInteger(runId)||runId<=0||(this.lastRun!==null&&runId<=this.lastRun)||
      !isCourse(input.levelId)||!input.finished||!validTime(input.time)||!validPlace(input.place)||
      !validCount(input.splashes)||!validCount(input.zaps))return null;
    this.lastRun=runId;
    const c=this.courses[input.levelId], previousBest=c.bestTime;
    const newBest=previousBest===null||input.time<previousBest-1e-6;
    const medal=medalForPlace(input.place),newMedal=medalRank[medal]>medalRank[c.medal];
    const clean=input.splashes===0&&input.zaps===0,newClean=clean&&!c.clean;
    if(newBest)c.bestTime=input.time;
    if(newMedal)c.medal=medal;
    if(c.bestPlace===null||input.place<c.bestPlace)c.bestPlace=input.place;
    c.clean ||= clean;
    c.finishes=Math.min(c.finishes+1,1e7);
    if(this.storage){
      try{this.storage.setItem(KEY,JSON.stringify(this.courses));}
      catch{this.storage=null;} // already recorded in memory; never lose the best
    }
    return {levelId:input.levelId,time:input.time,previousBest,bestTime:c.bestTime!,
      delta:previousBest===null?null:input.time-previousBest,newBest,medal,bestMedal:c.medal,newMedal,clean,newClean};
  }
}

export function browserProgression() {
  let storage: StorageAccess | null = null;
  // Accessing the property itself can throw SecurityError, not merely getItem.
  try{storage=globalThis.localStorage;}catch{/* explicit in-memory fallback */}
  return new ProgressionStore(storage);
}
