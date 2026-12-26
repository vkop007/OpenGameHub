import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkpointSpawnAnchor} from '../src/game/checkpointSpawn.ts';
test('unchanged default gate anchor, explicitly authored static support changes only spawn height',()=>{
 const cp={x:0,y:0,z:-36.4,yaw:Math.PI};
 assert.deepEqual(checkpointSpawnAnchor(cp),{x:0,y:.05,z:-37,yaw:Math.PI,groundY:0});
 const elevated={...cp,respawnGroundY:.8};const a=checkpointSpawnAnchor(elevated);
 assert.equal(a.x,cp.x);assert.equal(a.z,cp.z-.6);assert.equal(a.yaw,cp.yaw);assert.equal(a.groundY,.8);assert.ok(Math.abs(a.y-.85)<1e-9);
 assert.equal(elevated.y,0);
 assert.deepEqual(checkpointSpawnAnchor({...cp,respawnGroundY:NaN}),checkpointSpawnAnchor(cp));
});
