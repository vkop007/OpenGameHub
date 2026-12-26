import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Use the exact same vendored module as the browser import map; no npm
// install, remote CDN, or workspace dependency is required for this test.
const runtimeURL = new URL('../vendor/three.module.min.js', import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') return { url: runtimeURL, shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const THREE = await import(runtimeURL);
const { buildMazeGraph, buildMaze3D, getDoorWorldFrame, findRoomAt, ENTRANCE_KEY, ENTRY_DOOR_DIR, HEX_RADIUS, setDoorImmediate, updateDoors } = await import('../src/maze.js');
const {createDoorVisibility,canRenderDoorFrom}=await import('../src/visibility.js');

test('real 41-room maze: portals reveal only reachable rooms, with no gameplay mutation',()=>{
  const graph=buildMazeGraph();
  assert.equal(graph.stats.roomCount,41);
  assert.equal(graph.stats.reachableRooms,41);
  assert.equal(graph.stats.allRoomsHave4Doors,true);
  const mat=new THREE.MeshStandardMaterial();
  const {doors,colliders}=buildMaze3D(graph,{wall:mat,floor:mat,ceiling:mat,doorLeaf:mat,doorFrame:mat});
  const query=createDoorVisibility(graph,doors,(x,z)=>findRoomAt(x,z,graph),HEX_RADIUS);
  const frame=getDoorWorldFrame(graph.rooms.get(ENTRANCE_KEY),ENTRY_DOOR_DIR);
  const outside=frame.center.clone().addScaledVector(frame.normal,7.6);
  const entry=doors.find(d=>d.doorRole==='entry');
  assert.ok(entry);
  const closed=query(outside);
  assert.equal(closed.visible.size,0);
  assert.equal(canRenderDoorFrom(entry,closed),true);
  const allClosedBefore=doors.map(d=>[d.open,d.progress]);
  updateDoors(doors,0,null,outside,false,closed);
  assert.deepEqual(doors.map(d=>[d.open,d.progress]),allClosedBefore);
  assert.ok(doors.filter(d=>d.pivot.visible).length<doors.length);
  // An exterior opening reveals exactly the entry room; an interior open
  // portal then reveals its other room even when animation is mid-swing.
  setDoorImmediate(entry,true);
  let opened=query(outside);
  assert.equal(opened.visible.size,1);
  assert.ok(opened.visible.has(ENTRANCE_KEY));
  const neighbor=doors.find(d=>!d.isExterior&&(d.roomA===ENTRANCE_KEY||d.roomB===ENTRANCE_KEY));
  neighbor.open=true;neighbor.progress=.03;
  opened=query(outside);
  assert.equal(opened.visible.size,2);
  for(const d of doors) setDoorImmediate(d,true);
  assert.equal(query(outside).visible.size,41);
  assert.equal(query(outside,true).disabled,true);
  // Render culling never removes collision geometry or alters the state
  // that monster AI/player collision use.
  assert.ok(colliders.length>100);
  const prev=doors.map(d=>[d.open,d.progress]);
  updateDoors(doors,0,null,outside,true,query(outside,true));
  assert.deepEqual(doors.map(d=>[d.open,d.progress]),prev);
  assert.ok(doors.every(d=>d.pivot.visible));
});
