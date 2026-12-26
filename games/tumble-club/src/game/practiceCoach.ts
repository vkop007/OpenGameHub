import type { Section } from "./course";
import type { SectionType } from "./levels";

export interface SectorFocus {
  type: SectionType;
  label:string;
  overlap:number;
}
export interface PracticeCoach {
  /** Approximate forward Z distance, not distance travelled. */
  meters:number;
  focus:SectorFocus[];
  title:string;
  tip:string;
}

// Tactics reflect the original authored obstacles and player controls.
// Do not reveal hidden safe tiles, predict random hazard phases or promise
// a safe lane. These are suggestions to try in the real unranked scene.
const COACH:Record<SectionType,string>={
  sweep:"Time a jump as the rotating bar approaches.",
  seesaw:"Keep balance, then jump near the board edge.",
  hammer:"Wait for the hammer to swing away, then move.",
  redlight:"Stop on red in the marked zone; move on green.",
  ballramp:"Steer away from rolling balls; keep watching ahead.",
  tiles:"Test tiles carefully; watch which ones stay solid.",
  walls:"Aim for the open gaps; jump over low obstacles.",
  climb:"Wait for moving platforms and jump when aligned.",
  bounce:"Steer in the air toward the next bounce pad.",
  treadmill:"Keep moving against the belt and dodge pillars.",
  ice:"Steer early on slippery ice; jump over gaps.",
  snow:"Watch for incoming snowballs; move sideways to dodge.",
  wind:"Stay near the middle; correct for sideways gusts.",
  floes:"Jump on solid floes before they sink.",
  lavahop:"Jump between solid platforms before they sink.",
  pistons:"Wait for a wider opening between the pistons.",
  geysers:"Avoid the warning rings before a vent erupts.",
  bumpers:"Steer around bumpers to avoid being knocked aside.",
  firebars:"Watch rotating fire bars and time your jump.",
};

export function sectorCoach(spawnZ:number,goalZ:number,sections:readonly Section[]=[]):PracticeCoach{
  const distance=spawnZ-goalZ;
  if(!Number.isFinite(distance)||distance<=0)return {meters:0,focus:[],title:"Approach",tip:"Follow the deck toward the next marker."};
  const focus=sections.flatMap(s=>{
    if(!Number.isFinite(s.zIn)||!Number.isFinite(s.zOut)||!COACH[s.type])return [];
    const overlap=Math.min(spawnZ,Math.max(s.zIn,s.zOut))-Math.max(goalZ,Math.min(s.zIn,s.zOut));
    return overlap>0?[{type:s.type,label:s.label,overlap}]:[];
  }).sort((a,b)=>b.overlap-a.overlap);
  const main=focus[0];
  // Small approach-only fragments do not advertise a distant obstacle.
  const title=main&&main.overlap>=1&&distance>=3?main.label:"Approach";
  const tip=main&&main.overlap>=1&&distance>=3?COACH[main.type]:"Follow the deck toward the next marker.";
  return {meters:Math.round(distance),focus,title,tip};
}

/** Feedback for this exact completed attempt only, never stored or ranked. */
export function practiceFeedback(falls:number,zaps:number):string {
  if(!Number.isInteger(falls)||!Number.isInteger(zaps)||falls<0||zaps<0)return "Sector completed.";
  if(falls===0&&zaps===0)return "Clean sector — no falls or zaps.";
  if(falls>0&&zaps>0)return "Retry goal: fewer falls and zaps.";
  return falls>0?"Retry goal: land safely, without falls.":"Retry goal: stop on red to avoid zaps.";
}
