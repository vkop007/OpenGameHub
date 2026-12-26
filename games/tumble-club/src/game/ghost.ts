import type { CourseId } from "./progression";
export const GHOST_INTERVAL = .1;
export const GHOST_MAX_SECONDS = 480;
const STRIDE = 6, MAX_FRAMES = GHOST_MAX_SECONDS/GHOST_INTERVAL+3;
export interface GhostPose { x:number; y:number; z:number; yaw:number; }
export interface GhostClip { time:number; frames:Float32Array; count:number; }

/** Variable timestamped 10 Hz samples from the actual fixed-step runner.
 * Flag discontinuities (respawn, fall, warp) rather than painting a line
 * through walls. Bounded memory and never part of simulation/collision. */
export class GhostRecorder {
  private frames=new Float32Array(MAX_FRAMES*STRIDE);
  private count=0;
  private capped=false;
  private next=0;
  reset(){this.count=0;this.capped=false;this.next=0;}
  capture(t:number,p:GhostPose,force=false,discontinuity=false) {
    if(!Number.isFinite(t)||t<0||t>GHOST_MAX_SECONDS||this.count>=MAX_FRAMES){this.capped=true;return;}
    if(![p.x,p.y,p.z,p.yaw].every(Number.isFinite))return;
    if(!force&&t+1e-7<this.next)return;
    const prev=(this.count-1)*STRIDE;
    if(this.count&&t < this.frames[prev] - .00001)return;
    if(this.count&&Math.abs(t-this.frames[prev])<.00001){
      // Final exact sample can replace the ordinary boundary sample.
      if(force){this.frames.set([t,p.x,p.y,p.z,p.yaw,discontinuity||this.frames[prev+5]?1:0],prev);}
      return;
    }
    const jump = this.count>0 && Math.hypot(p.x-this.frames[prev+1],p.y-this.frames[prev+2],p.z-this.frames[prev+3])>5;
    this.frames.set([t,p.x,p.y,p.z,p.yaw,discontinuity||jump?1:0],this.count*STRIDE);
    this.count++;
    this.next=t+GHOST_INTERVAL;
  }
  finish(t:number):GhostClip|null {
    if(this.capped||this.count<3||!Number.isFinite(t)||t<=0||this.frames[0]>.14||
      Math.abs(this.frames[(this.count-1)*STRIDE]-t)>.15)return null;
    return {time:t,frames:this.frames.slice(0,this.count*STRIDE),count:this.count};
  }
}

export class GhostLibrary {
  private clips=new Map<CourseId,GhostClip>();
  get(id:CourseId){return this.clips.get(id);}
  times():Partial<Record<CourseId,number>>{return Object.fromEntries([...this.clips].map(([id,clip])=>[id,clip.time]));}
  add(id:CourseId,clip:GhostClip|null) {
    const current=this.clips.get(id);
    if(!clip||current&&clip.time>=current.time-1e-6)return false;
    this.clips.set(id,clip);return true;
  }
}
/** Sample a clip at exact race time. Reuse caller's result to avoid RAF
 * allocation; yaw shortest-angle wrap and teleports never lerp through gaps. */
export function sampleGhost(clip:GhostClip,t:number,out:GhostPose):boolean {
  if(!Number.isFinite(t)||t<0||t>clip.time+.00001||clip.count<2)return false;
  const f=clip.frames;
  let lo=0,hi=clip.count-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(f[mid*STRIDE]<=t)lo=mid;else hi=mid;}
  const a=lo*STRIDE,b=hi*STRIDE;
  const k=t>=f[b]||hi===lo?1: f[b+5]===1?0:Math.max(0,Math.min(1,(t-f[a])/Math.max(.00001,f[b]-f[a])));
  out.x=f[a+1]+(f[b+1]-f[a+1])*k;
  out.y=f[a+2]+(f[b+2]-f[a+2])*k;
  out.z=f[a+3]+(f[b+3]-f[a+3])*k;
  const tau=Math.PI*2;
  const delta=(((f[b+4]-f[a+4]+Math.PI)%tau)+tau)%tau-Math.PI;
  out.yaw=f[a+4]+delta*k;
  return true;
}
