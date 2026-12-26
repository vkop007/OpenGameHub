/**
 * Deterministic logical hearing for Honeycomb's room graph.
 * Not raw audio analysis: walk/sprint/door/splash events carry a finite range,
 * decay, and a location snapshot. Propagation follows real door portals rather
 * than jumping through walls. Visual last-known position and chase authority
 * remain separate; hearing can only make a monster suspicious.
 */
export const NOISE_PROFILES=Object.freeze({
  walk:Object.freeze({range:7.2,strength:.48,ttl:1.0}),
  crouch:Object.freeze({range:4.2,strength:.29,ttl:.9}),
  sprint:Object.freeze({range:16.0,strength:.93,ttl:1.45}),
  door:Object.freeze({range:13.5,strength:.85,ttl:1.6}),
  doorQuiet:Object.freeze({range:7.8,strength:.52,ttl:1.6}),
  aid:Object.freeze({range:4.8,strength:.34,ttl:.9}),
  splash:Object.freeze({range:10.8,strength:.68,ttl:1.2}),
});
const clamp01=v=>Math.max(0,Math.min(1,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=p=>({x:p.x,z:p.z});
const portalLoss=d=>{
  // Closed wood blocks most sound; a slightly open/moving portal behaves
  // continuously, not like a magical binary sensor switch.
  const opening=clamp01(d.progress||0);
  const closedPenalty=7.2,openPenalty=.65;
  return closedPenalty+(openPenalty-closedPenalty)*opening;
};

export class NoiseField {
  constructor(mazeGraph,doors,maxHops=2){
    this.rooms=mazeGraph.rooms;
    this.adjacency=new Map(Array.from(this.rooms.keys(),k=>[k,[]]));
    for(const d of doors){
      if(d.isExterior||!this.rooms.has(d.roomA)||!this.rooms.has(d.roomB))continue;
      this.adjacency.get(d.roomA).push({to:d.roomB,door:d});
      this.adjacency.get(d.roomB).push({to:d.roomA,door:d});
    }
    this.maxHops=maxHops;
    this.time=0;this.sequence=0;this.events=[];
  }
  reset(){this.time=0;this.events=[];this.sequence=0;}
  tick(dt){
    this.time+=Math.max(0,dt);
    this.events=this.events.filter(e=>this.time-e.start<e.ttl);
  }
  emit(kind,position,roomKey){
    const cfg=NOISE_PROFILES[kind];
    // The causeway and open lake remain outside the monsters' maze territory.
    if(!cfg||!this.rooms.has(roomKey)||!Number.isFinite(position?.x)||!Number.isFinite(position?.z))return null;
    const event={id:++this.sequence,kind,start:this.time,origin:point(position),roomKey,...cfg};
    this.events.push(event);
    if(this.events.length>20)this.events.shift();
    return event.id;
  }
  /**
   * Find a physically plausible path through at most two adjacent room
   * portals. We preserve cost and final door location, not a psychic line to
   * the player's current location. Same-room hearing uses the event snapshot.
   */
  routeSound(event,listener,roomKey){
    if(roomKey===event.roomKey)return {cost:dist(event.origin,listener),cue:point(event.origin),hops:0};
    const candidates=[{room:event.roomKey,cost:0,point:event.origin,hops:0,visited:new Set([event.roomKey])}];
    let best=null;
    for(let i=0;i<candidates.length;i++){
      const s=candidates[i];
      if(s.hops>=this.maxHops)continue;
      for(const edge of this.adjacency.get(s.room)||[]){
        if(s.visited.has(edge.to))continue;
        const center=point(edge.door.center);
        const cost=s.cost+dist(s.point,center)+portalLoss(edge.door);
        if(cost>event.range*1.35)continue;
        if(edge.to===roomKey){
          const total=cost+dist(center,listener);
          if(!best||total<best.cost)best={cost:total,cue:center,hops:s.hops+1};
        }else{
          const visited=new Set(s.visited);visited.add(edge.to);
          candidates.push({room:edge.to,cost,point:center,hops:s.hops+1,visited});
        }
      }
    }
    return best;
  }
  heardBy(roomKey,listener,sensitivity=1){
    if(!this.rooms.has(roomKey)||!Number.isFinite(listener?.x)||!Number.isFinite(listener?.z))return null;
    const sens=Math.max(.65,Math.min(1.35,sensitivity||1));
    let strongest=null;
    for(const event of this.events){
      const age=this.time-event.start;
      if(age<0||age>=event.ttl)continue;
      const heard=this.routeSound(event,listener,roomKey);
      if(!heard)continue;
      const range=event.range*sens;
      if(heard.cost>=range)continue;
      const strength=event.strength*clamp01(1-heard.cost/range)*clamp01(1-age/event.ttl);
      // The listener physically hears a doorway direction for another room,
      // never receives the actual source location through solid walls.
      if(strength<.15)continue;
      if(!strongest||strength>strongest.strength){
        strongest={
          id:event.id,kind:event.kind,strength,position:heard.cue,
          roomKey,sourceRoom:event.roomKey,hops:heard.hops,age
        };
      }
    }
    return strongest;
  }
}
