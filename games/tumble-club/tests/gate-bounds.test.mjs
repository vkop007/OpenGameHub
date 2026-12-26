import {test} from "node:test";
import assert from "node:assert/strict";
import {checkpointGateBounds,inCheckpointGate} from "../src/game/gateBounds.ts";
import {RACER_RADIUS} from "../src/game/core.ts";
const cp={index:1,x:0,y:2,z:-12,label:"Gate",yaw:0};
const deck=(x,w,y=2,z=-12,kind="box",active=true)=>({id:"test",x,w,y,z,d:2,active,kind});
const pad=RACER_RADIUS*.45;
test("checkpoint bounds derive only same-height static actual center-containing box deck, not arbitrary floor or moving geometry",()=>{
 const bounds=checkpointGateBounds({checkpoints:[cp],surfaces:[deck(0,8),deck(0,40,4),deck(0,50,2,-10),deck(0,60,2,-12,"moving"),deck(0,70,2,-12,"box",false),deck(0,-1)]});
 assert.deepEqual(bounds.get(1),[{min:-4,max:4}]);
 assert.equal(bounds.has(0),false,"finish must be unchanged");
 assert.equal(inCheckpointGate(bounds,1,4+pad),true);
 assert.equal(inCheckpointGate(bounds,1,-4-pad),true);
 assert.equal(inCheckpointGate(bounds,1,4+pad+1e-6),false);
 assert.equal(inCheckpointGate(bounds,1,-4-pad-1e-6),false);
 assert.equal(inCheckpointGate(bounds,1,NaN),false);
});
test("authored overlapping gate decks act as a union, not the first chosen width or arbitrary average",()=>{
 const bounds=checkpointGateBounds({checkpoints:[cp],surfaces:[deck(-3,6.2),deck(5,10.2)]});
 assert.deepEqual(bounds.get(1),[{min:-6.1,max:.10000000000000009},{min:-.09999999999999964,max:10.1}]);
 assert.ok(inCheckpointGate(bounds,1,-6.1-pad)&&inCheckpointGate(bounds,1,10.1+pad)&&inCheckpointGate(bounds,1,0));
 assert.equal(inCheckpointGate(bounds,1,10.1+pad+1e-6),false);
});
test("future gate with no supporting authored box keeps fallback and avoids blocking progress; airborne not filtered",()=>{
 const bounds=checkpointGateBounds({checkpoints:[cp,{...cp,index:2,z:-100}],surfaces:[deck(0,8)]});
 assert.equal(bounds.has(2),false);assert.equal(inCheckpointGate(bounds,2,999),true);
 // Acceptance takes only x; grounding/vertical trajectory stays in the
 // original RaceSim predicate, so no airborne rejection.
 assert.equal(inCheckpointGate(bounds,1,3.8),true);
 assert.equal(inCheckpointGate(bounds,0,999),true);
});
