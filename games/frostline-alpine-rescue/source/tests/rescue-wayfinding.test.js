import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildRoad} from '../src/world.js';
import {STOP_RADIUS} from '../src/mission.js';
import {SIGN_DIMENSIONS,wayfindingLayout,loadingPlowOpening,loadingOpeningsStats,buildRescueWayfinding} from '../src/rescue-wayfinding.js';
const road=buildRoad();
test('actual six authored route signs are human-scale and outside road; true stop markers remain inside actual trigger',()=>{
 const layout=wayfindingLayout(road);assert.equal(layout.length,6);assert.equal(SIGN_DIMENSIONS.width,2.52);assert(SIGN_DIMENSIONS.top<3);
 for(const s of layout){
  assert.equal(s.checkpoint,road.checkpointIndices[s.index]);assert(s.checkpointPosition.distanceTo(road.checkpoints[s.index])<1e-8);
  assert(s.board.clearance>=SIGN_DIMENSIONS.sideClearance&&s.board.advance>=15&&s.board.advance<=40);
  assert(s.markers.every(m=>road.nearest(m.x,m.z).distance>8.6&&m.stopDistance<STOP_RADIUS));
 }
 assert.equal(layout[1].spec.mode,'left');assert.equal(layout[1].spec.side,1);assert.equal(layout[2].spec.mode,'right');assert.equal(layout[2].spec.side,-1);
 assert.equal(layout[1].markers.length,3);assert.equal(layout[2].markers.length,3);
});
test('visual plow openings only span original crew/supply loading shoulders; exact road unchanged',()=>{
 const c2=road.checkpointIndices[1],c3=road.checkpointIndices[2];
 assert.equal(loadingPlowOpening(road,c2,1),1);assert.equal(loadingPlowOpening(road,c2,-1),0);
 assert.equal(loadingPlowOpening(road,c3,-1),1);assert.equal(loadingPlowOpening(road,c3,1),0);
 for(let i=0;i<road.route.length;i++)for(const side of [-1,1]){
  const cp=side===1?c2:c3,delta=Math.abs(road.distances[i]-road.distances[cp]),factor=loadingPlowOpening(road,i,side);
  if(delta>=25)assert.equal(factor,0);
  if(delta<=13)assert.equal(factor,1);
 }
 assert.equal(road.route.length,392);assert.equal(road.checkpoints.length,6);
});
test('two true plow openings change only existing visual bank; no overlapping geometry, added samples or lights',()=>{
 const stats=loadingOpeningsStats(road);assert.equal(stats.count,2);
 assert.deepEqual(stats.openings.map(x=>[x.checkpoint,x.side,x.centerIndex,x.flatCoreMeters,x.transitionEndMeters]),[[1,1,road.checkpointIndices[1],13,25],[2,-1,road.checkpointIndices[2],13,25]]);
 assert.equal(stats.extraGeometry,0);assert.equal(stats.extraTextureAssets,0);assert.equal(stats.extraTextureSamples,0);assert.equal(stats.physicalLightsAdded,0);
});
test('actual source checkpoint marker materials update; one shared PBR atlas and no added physical light',()=>{
 const old=globalThis.document;
 const ctx=new Proxy({}, {get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 globalThis.document={createElement:()=>({width:1,height:1,getContext:()=>ctx})};
 try{
  const scene=new THREE.Scene(),f=buildRescueWayfinding(scene,road,road.heightAt),stats=f.stats(),faces=[];
  let lights=0;scene.traverse(o=>{if(o.isLight)lights++;if(o.name==='Original PBR rescue sign face')faces.push(o);});
  assert.equal(f.gates.length,6);assert.equal(stats.overheadGantryCount,0);assert.equal(stats.markerPoles,14);assert.equal(stats.atlasCount,1);assert.equal(lights,0);assert.equal(faces.length,6);assert.equal(new Set(faces.map(f=>f.material.map)).size,1);
  assert(faces.every(f=>f.material.isMeshStandardMaterial&&f.material.side===THREE.FrontSide));assert.deepEqual(stats.signAtlasSize,[960,648]);
  assert(f.gates[0].lamp.emissiveIntensity>2);f.setActiveCheckpoint(2);assert.equal(f.gates[0].lamp.emissiveIntensity,.35);assert.equal(f.gates[2].lamp.emissiveIntensity,2.1);assert.equal(f.gates[3].lamp.emissiveIntensity,.07);
  for(let i=0;i<6;i++)assert(f.gates[i].group.position.distanceTo(road.checkpoints[i])<1e-8);
  assert.equal(scene.children.filter(o=>o.name.startsWith('Plowed rescue loading lay-by')).length,0);
 }finally{globalThis.document=old;}
});
