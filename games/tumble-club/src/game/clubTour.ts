import { type CourseId, type FinishInput } from "./progression.ts";
// Tour remains its original three-round event; optional individual courses
// do not change score, schedule or existing Tour history.
export const TOUR_COURSES = ["cove","frost","forge"] as const satisfies readonly CourseId[];
export interface TourRound {
  course:CourseId;
  place:number;
  points:number;
  time:number;
  falls:number;
  zaps:number;
}
export interface TourView {
  round:number;
  course:CourseId;
  rounds:TourRound[];
  points:number;
  maxPoints:number;
  elapsed:number;
  falls:number;
  zaps:number;
  awaitingNext:boolean;
  complete:boolean;
  nextCourse:CourseId|null;
}
const validCount=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=1e7;
/** A local player-only Tour, scored solely from three genuine ranked player
 * results. Other racers may not have finished at the ordinary result screen;
 * never fabricate rival tour placements, points, times or standings. */
export class ClubTour {
  private index=0;
  private results:TourRound[]=[];
  private pendingRun:number|null=null;
  private lastRun=0;
  get complete(){return this.results.length===TOUR_COURSES.length;}
  get awaitingNext(){return this.results.length===this.index+1&&!this.complete;}
  get course(){return TOUR_COURSES[this.index];}
  /** Arm a new genuine ordinary run, including an explicit retry of an
   * incomplete round. Stale completions from abandoned attempts cannot count. */
  arm(course:string,runId:number){
    if(this.complete||this.awaitingNext||this.results.length!==this.index||course!==this.course||!Number.isSafeInteger(runId)||runId<=this.lastRun)return false;
    this.pendingRun=runId;this.lastRun=runId;return true;
  }
  accept(runId:number,input:FinishInput){
    if(this.complete||this.awaitingNext||this.pendingRun!==runId||input.levelId!==this.course||
      !input.finished||!Number.isFinite(input.time)||input.time<=0||input.time>=86400||
      !Number.isInteger(input.place)||input.place<1||input.place>8||!validCount(input.splashes)||!validCount(input.zaps))return false;
    this.results.push({course:this.course,place:input.place,points:9-input.place,time:input.time,falls:input.splashes,zaps:input.zaps});
    this.pendingRun=null;return true;
  }
  advance(){
    if(!this.awaitingNext)return false;
    this.index++;return true;
  }
  view():TourView{
    const rounds=this.results.map(r=>({...r}));
    return {round:this.index+1,course:this.course,rounds,points:rounds.reduce((n,r)=>n+r.points,0),maxPoints:8*TOUR_COURSES.length,
      elapsed:rounds.reduce((n,r)=>n+r.time,0),falls:rounds.reduce((n,r)=>n+r.falls,0),zaps:rounds.reduce((n,r)=>n+r.zaps,0),
      awaitingNext:this.awaitingNext,complete:this.complete,nextCourse:this.awaitingNext?TOUR_COURSES[this.index+1]:null};
  }
}
