import type { Surface } from "./course";

/** Conservative longitudinal buckets for the two read-only ground queries.
 * Static authored surfaces do not change z/depth during a race. Every
 * declared moving surface (including the oscillating Climb slider) remains
 * a candidate in every bucket, in the original authored order. All actual
 * x/z/height/active tests and equal-height tie rules still use RaceSim's
 * unmodified narrow phase. */
export class SurfaceBroadphase {
  private readonly buckets = new Map<number,Surface[]>();
  private readonly moving:Surface[] = [];
  private readonly full:readonly Surface[];
  private readonly count:number;
  private readonly valid:boolean;
  static readonly width=12;
  static readonly maxPad=.25;
  constructor(surfaces:readonly Surface[],movers:readonly Surface[]){
    this.full=surfaces;this.count=surfaces.length;
    const dynamic=new Set(movers);
    const ranges:({surface:Surface;lo:number;hi:number}|{surface:Surface;lo:null;hi:null})[]=[];
    let min=Infinity,max=-Infinity;
    const margin=SurfaceBroadphase.maxPad+1e-6;
    for(const surface of surfaces){
      const staticBounds=surface.kind!=="moving"&&!dynamic.has(surface)&&Number.isFinite(surface.z)&&Number.isFinite(surface.d)&&surface.d>=0;
      if(!staticBounds){
        this.moving.push(surface);ranges.push({surface,lo:null,hi:null});continue;
      }
      const lo=Math.floor((surface.z-surface.d/2-margin)/SurfaceBroadphase.width);
      const hi=Math.floor((surface.z+surface.d/2+margin)/SurfaceBroadphase.width);
      ranges.push({surface,lo,hi});min=Math.min(min,lo);max=Math.max(max,hi);
    }
    // An invalid/unusually huge future course errs toward the ordinary
    // full scan instead of creating arbitrary memory use or losing support.
    this.valid=min===Infinity||(Number.isSafeInteger(min)&&Number.isSafeInteger(max)&&max-min<=4096);
    if(!this.valid||min===Infinity)return;
    for(let b=min;b<=max;b++)this.buckets.set(b,[]);
    // Outer traversal in original order preserves exact tie/early-out
    // behavior even when a moving and static candidate share a bucket.
    for(const range of ranges){
      const lo=range.lo??min,hi=range.hi??max;
      for(let b=lo;b<=hi;b++)this.buckets.get(b)!.push(range.surface);
    }
  }
  candidates(z:number,pad:number):readonly Surface[]{
    if(!this.valid||this.full.length!==this.count||!Number.isFinite(z)||!Number.isFinite(pad)||pad<0||pad>SurfaceBroadphase.maxPad)return this.full;
    return this.buckets.get(Math.floor(z/SurfaceBroadphase.width))??this.moving;
  }
  get stats(){return {surfaceCount:this.count,movingCount:this.moving.length,bucketCount:this.buckets.size,
    candidateReferences:[...this.buckets.values()].reduce((n,list)=>n+list.length,0),maxCandidates:Math.max(this.moving.length,...[...this.buckets.values()].map(x=>x.length))};}
}
