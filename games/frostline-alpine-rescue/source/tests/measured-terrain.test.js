import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import { createMeasuredRelief,routeDistanceForRelief,reliefBlend,PRESERVE_RADIUS,BLEND_END } from '../src/measured-terrain.js';
import { buildRoad } from '../src/world.js';
const assetDir=fileURLToPath(new URL('../public/terrain-assets/',import.meta.url));
const simple={width:2,height:2,minMeters:100,maxMeters:300,pixelMeters:1,verticalScale:1,referenceBlend:.7,mapping:{thetaDegrees:0,scaleMetersPerWorldMeter:1,centerPixelX:0,centerPixelY:0,worldCenterZ:0,centerMedianElevation:150}};
function tiny(){let a=new ArrayBuffer(8),v=new DataView(a);[0,65535,32768,16384].forEach((n,i)=>v.setUint16(i*2,n,true));return a;}

test('little-endian R16 validation and bilinear measured heights',()=>{
 const f=createMeasuredRelief(tiny(),simple);assert.equal(f.elevation(0,0),100);assert.equal(f.elevation(1,0),300);assert.ok(Math.abs(f.elevation(.5,.5)-187.50057)<.002);assert.equal(f.elevation(-100,-100),100);assert.throws(()=>createMeasuredRelief(new ArrayBuffer(6),simple));
});
test('true truncated closest segment distance remains continuous outside original near-cell halo',()=>{
 const r=[{x:0,z:0},{x:10,z:20},{x:10,z:40}];assert.equal(routeDistanceForRelief(r,10,30),0);assert.equal(routeDistanceForRelief(r,30,30),20);assert.equal(routeDistanceForRelief(r,1000,0),BLEND_END);assert.equal(routeDistanceForRelief(r,10,50),10);assert.equal(reliefBlend(PRESERVE_RADIUS),0);assert.equal(reliefBlend(BLEND_END),1);assert(reliefBlend(225)>0&&reliefBlend(225)<1);assert(Math.abs(reliefBlend(225.01)-reliefBlend(224.99))<.001);
});
test('verified local USGS pack maps full valley extent and gives finite genuine relief',()=>{
 const m=JSON.parse(fs.readFileSync(path.join(assetDir,'manifest.json'),'utf8')),b=fs.readFileSync(path.join(assetDir,m.dataFile)),f=createMeasuredRelief(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),m);assert.equal(f.stats().bytes,1152000);for(const x of [-1900,0,1900])for(const z of [-1300,0,1670,3680]){const [u,v]=f.pixels(x,z);assert(u>=0&&u<m.width&&v>=0&&v<m.height);assert(Number.isFinite(f.elevation(x,z)));}
 assert(f.elevation(-1500,3100)-f.elevation(0,700)>150);
});
test('mapped relief preserves the full fictional road, checkpoint positions, recovery and collision valley exactly',()=>{
 const m=JSON.parse(fs.readFileSync(path.join(assetDir,'manifest.json'),'utf8')),b=fs.readFileSync(path.join(assetDir,m.dataFile)),f=createMeasuredRelief(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),m),a=buildRoad(),r=buildRoad(f);assert.equal(a.route.length,r.route.length);assert.deepEqual(a.checkpointIndices,r.checkpointIndices);
 let tested=0,farDiff=0;
 for(let i=0;i<a.route.length;i+=3){const p=a.route[i],fr=a.frame(i);assert.equal(p.distanceTo(r.route[i]),0);for(const off of [-135,-125,-75,-15,-7,0,7,15,75,125,135]){const x=p.x+fr.nx*off,z=p.z+fr.nz*off;if(routeDistanceForRelief(a.route,x,z)<=PRESERVE_RADIUS+1e-8){assert.ok(Math.abs(a.heightAt(x,z)-r.heightAt(x,z))<1e-6);tested++;}}
 }
 for(let x=-1600;x<=1600;x+=200)for(let z=-1000;z<=3500;z+=250){const h=r.heightAt(x,z);assert(Number.isFinite(h));if(routeDistanceForRelief(a.route,x,z)>=BLEND_END)farDiff=Math.max(farDiff,Math.abs(a.heightAt(x,z)-h));}
 assert(tested>1200&&farDiff>200,'measured mountain relief must be substantial, not a tiny shader change');
});
