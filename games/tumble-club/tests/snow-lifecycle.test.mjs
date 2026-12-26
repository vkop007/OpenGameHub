import {test} from 'node:test';
import assert from 'node:assert/strict';
import {snowballSubmerged} from '../src/game/snowLifecycle.ts';
test('dead snowball remains attached at original waterline and until conservative enclosure is fully submerged',()=>{
 const radius=1.1,water=-6;assert.equal(snowballSubmerged(-5.027111111111072,radius,water),false);
 assert.equal(snowballSubmerged(water-radius*1.5+1e-6,radius,water),false);
 assert.equal(snowballSubmerged(water-radius*1.5-1e-6,radius,water),true);
 // Existing exit velocity plus semi-implicit gravity sinks continuously.
 let y=-5.027111111111072,vy=1,n=0;
 while(!snowballSubmerged(y,radius,water)&&n<120){vy-=27.0/60;y+=vy/60;n++;}
 assert.ok(n>20&&n<50);
});
