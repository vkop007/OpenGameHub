import type { Course } from "./course";
import { RACER_RADIUS } from "./core.ts";
export type GateSpan={min:number;max:number};

/** Derive only the real authored, same-height static checkpoint decks.
 * CP gates allow jumping/airborne crossings (no grounded requirement), use
 * the existing collision margin, and do not change old Y/Z rules. Unknown
 * future authoring without a compatible deck retains original acceptance. */
export function checkpointGateBounds(course:Pick<Course,"checkpoints"|"surfaces">){
  const spans=new Map<number,GateSpan[]>();
  for(const cp of course.checkpoints){
    const valid=course.surfaces.filter(s=>s.kind==="box"&&s.active&&[s.x,s.z,s.w,s.d,s.y].every(Number.isFinite)&&s.w>0&&s.d>0&&
      Math.abs(cp.x-s.x)<=s.w/2+.001&&Math.abs(cp.z-s.z)<=s.d/2+.001&&Math.abs(s.y-cp.y)<.8);
    if(valid.length)spans.set(cp.index,valid.map(s=>({min:s.x-s.w/2,max:s.x+s.w/2})));
  }
  return spans;
}
export function inCheckpointGate(spans:ReadonlyMap<number,readonly GateSpan[]>,index:number,x:number){
  const gate=spans.get(index);
  if(!gate)return true;
  if(!Number.isFinite(x))return false;
  const pad=RACER_RADIUS*.45;
  return gate.some(s=>x>=s.min-pad&&x<=s.max+pad);
}
