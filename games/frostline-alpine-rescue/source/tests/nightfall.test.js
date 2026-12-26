import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as THREE from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {PROFILES,RescueMission,blankRecords,recordResult} from '../src/mission.js';
import {buildRoad} from '../src/world.js';
import {createRoadWeather} from '../src/surface-detail.js';
import {NIGHTFALL_WEATHER,HEADLIGHT_NIGHT,beamMask,createBeamTexture,createNightHeadlights,createStationLighting,createRoofSnowGeometry} from '../src/nightfall.js';

test('third complete Nightfall rescue profile has distinct actual time/traction/hold/score, previous profiles unchanged',()=>{
 const [day,white,night]=PROFILES;
 assert.equal(day.id,'standard');assert.equal(day.limit,300);assert.equal(day.stopSeconds,3);assert.equal(day.grip,1);
 assert.equal(white.id,'whiteout');assert.equal(white.limit,230);assert.equal(white.stopSeconds,5);assert.equal(white.grip,.83);
 assert.equal(night.id,'nightfall');assert.equal(night.limit,270);assert.equal(night.stopSeconds,4);assert.equal(night.speedLimit,44);assert(night.grip<day.grip&&night.grip>white.grip);
 const p=[335,700,1040,1390,1760,2145],m=new RescueMission(night.id,p),tick=(i,speed,crossed=false,dt=1/60)=>m.step({dt,progress:p[i],distance:0,crossed,speed,offRoadDistance:0});
 tick(0,12,true);assert.equal(m.completed,1);for(let i=0;i<180;i++)tick(1,0);assert.equal(m.completed,1);assert.equal(m.crewOnboard,false);tick(1,3);assert.equal(m.hold,0);
 for(const stop of [1,2]){for(let i=0;i<241&&m.completed===stop;i++)tick(stop,0);assert.equal(m.completed,stop+1);}
 tick(3,10,true);tick(4,10,true);for(let i=0;i<241&&!m.done;i++)tick(5,0);
 const result=m.result();assert(result.success&&result.crewRescued&&result.cargoDelivered);const records=blankRecords();recordResult(records,result);assert.equal(records.nightfall.completed,1);assert.equal(records.standard.completed,0);assert.equal(records.whiteout.completed,0);
});
test('actual locally bundled dusk HDR parses finite at 1K, source horizon weather and ice response distinct',()=>{
 const file=fs.readFileSync(new URL('../../cinematic/nightfall-environment.hdr',import.meta.url)),b=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
 const sky=new HDRLoader().setDataType(THREE.FloatType).parse(b);assert.equal(sky.width,1024);assert.equal(sky.height,512);
 let peak=0;for(let i=0;i<sky.data.length;i+=4){const v=.2126*sky.data[i]+.7152*sky.data[i+1]+.0722*sky.data[i+2];assert(Number.isFinite(v));peak=Math.max(peak,v);}
 assert(peak>3&&peak<5);assert.equal(NIGHTFALL_WEATHER.haze.length,16);assert(NIGHTFALL_WEATHER.sunIntensity<1&&NIGHTFALL_WEATHER.density>.001);
 const weather=createRoadWeather(buildRoad());weather.setProfile('standard');const standard=weather.stats();weather.setProfile('nightfall');const dark=weather.stats();weather.setProfile('whiteout');const white=weather.stats();
 assert.equal(dark.profile,'nightfall');assert(dark.ice>standard.ice&&dark.ice<white.ice&&dark.powder>0);
});
test('actual vehicle-mounted twin native headlights only active in Nightfall; original day beam restored exactly and low cookie bypass',()=>{
 const root=new THREE.Group(),day=new THREE.SpotLight(0xc9e2ff,78,34,.37,.55,2);day.position.set(0,.95,2.3);day.target.position.set(0,0,18);root.add(day,day.target);
 const rig=createNightHeadlights(root,day);assert.equal(rig.stats().beamCount,1);assert.equal(day.intensity,78);assert.equal(rig.stats().active,false);
 rig.setProfile('nightfall');assert.equal(rig.stats().beamCount,2);assert.equal(day.intensity,HEADLIGHT_NIGHT.intensity);assert.equal(day.decay,2);assert(day.map&&day.map.image.width===64);assert(!day.castShadow);
 const spots=root.children.filter(o=>o.isSpotLight);assert.equal(spots.filter(o=>o.visible).length,2);assert(spots.every(o=>!o.castShadow));assert(Math.abs(spots[0].position.x+spots[1].position.x)<1e-9);
 rig.setQuality('low');assert(!rig.stats().cookie&&spots.every(o=>!o.map));rig.setQuality('high');assert(rig.stats().cookie);
 rig.setProfile('whiteout');assert.equal(day.intensity,78);assert.equal(day.distance,34);assert.equal(day.color.getHex(),0xc9e2ff);assert.deepEqual(day.position.toArray(),[0,.95,2.3]);assert.deepEqual(day.target.position.toArray(),[0,0,18]);assert.equal(spots.filter(o=>o.visible).length,1);assert(!day.map);
 rig.dispose();
});
test('original bounded beam cookie has soft upper cutoff, finite data and no network input',()=>{
 const texture=createBeamTexture();assert.equal(texture.image.data.length,64*64*4);assert(beamMask(0,-.2)>.8&&beamMask(0,.95)<.02&&beamMask(0,-.98)<.02);assert(beamMask(.7,-.15)>0&&beamMask(.7,-.15)<beamMask(0,-.15));texture.dispose();
});
test('only one pooled nearby actual station light fades with range and is disabled in both daytime profiles',()=>{
 const scene=new THREE.Scene(),anchor=(x,z)=>({position:new THREE.Vector3(x,3,z),target:new THREE.Vector3(x,0,z+4)}),rig=createStationLighting(scene,[anchor(0,10),anchor(0,200),anchor(0,400)]);
 rig.setProfile('standard');rig.update(new THREE.Vector3(0,0,0));assert.equal(rig.stats().activeLights,0);
 rig.setProfile('nightfall');rig.update(new THREE.Vector3(0,0,190));assert.equal(rig.stats().activeLights,1);assert.equal(rig.stats().nearest,1);assert(rig.stats().intensity>0);const light=scene.children.find(o=>o.isSpotLight);assert(!light.castShadow);
 rig.update(new THREE.Vector3(0,0,900));assert.equal(rig.stats().intensity,0);assert.equal(rig.stats().nearest,-1);rig.setProfile('whiteout');assert.equal(rig.stats().activeLights,0);rig.dispose();
});
test('authored irregular roof snow leaves genuine wind-scoured slate and bounded finite geometry',()=>{
 for(const options of [{side:1},{side:-1},{side:1,flat:true}]){
  const geo=createRoofSnowGeometry(6,9,options),b=geo.boundingBox,size=b.getSize(new THREE.Vector3());assert(size.x<6&&size.x>4.1);assert(size.z<9&&size.z>8);assert(size.y>.1&&size.y<.25);assert(geo.attributes.position.array.every(Number.isFinite));assert(geo.attributes.uv.array.every(Number.isFinite));geo.dispose();
 }
});
