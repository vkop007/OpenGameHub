/** Offline derived macro-normal slope residual, from the exact credited
 * public-domain USGS relief and the actual rendered terrain grid.
 * Run after reconstructing source/public/terrain-assets and npm ci.
 */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import * as THREE from 'three';
import {createMeasuredRelief,routeDistanceForRelief} from '../src/measured-terrain.js';
import {buildRoad} from '../src/world.js';
const source=path.resolve('public/terrain-assets'),m=JSON.parse(fs.readFileSync(path.join(source,'manifest.json'))),b=fs.readFileSync(path.join(source,m.dataFile)),field=createMeasuredRelief(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),m),road=buildRoad(field);
function axis(start,low,high,end,inner,outer){const a=[start];while(a.at(-1)<low)a.push(Math.min(low,a.at(-1)+outer));while(a.at(-1)<high)a.push(Math.min(high,a.at(-1)+inner));while(a.at(-1)<end)a.push(Math.min(end,a.at(-1)+outer));return a;}
const xs=axis(-1900,-320,320,1900,5,22),zs=axis(-1300,-160,1860,3680,6,22),cols=xs.length,rows=zs.length,count=cols*rows;
const pos=new Float32Array(count*3),idx=new Uint32Array((cols-1)*(rows-1)*6);let p=0,ip=0;
for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const x=xs[i],z=zs[j],k=j*cols+i;pos[p++]=x;pos[p++]=road.heightAt(x,z);pos[p++]=z;if(i<cols-1&&j<rows-1){idx.set([k,k+cols,k+1,k+1,k+cols,k+cols+1],ip);ip+=6;}}
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setIndex(new THREE.BufferAttribute(idx,1));g.computeVertexNormals();const normals=g.attributes.normal.array;
function cell(axis,x){let lo=0,hi=axis.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(axis[m]<=x)lo=m;else hi=m;}return lo;}
function smooth(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);}
const width=512,height=672,minX=-1900,maxX=1900,minZ=-1300,maxZ=3680,sx=(maxX-minX)/width,sz=(maxZ-minZ)/height,slopeScale=.56,delta=5.7;
const slopes=new Float32Array(width*height*2),magnitudes=[],data=new Uint8Array(slopes.length);let maxSlope=0,neutral=0,clipped=0,angleBefore=[],angleAfter=[];
const coarse=new THREE.Vector3(),fine=new THREE.Vector3(),corrected=new THREE.Vector3();
for(let z=0;z<height;z++)for(let x=0;x<width;x++){
 const xx=minX+(x+.5)*sx,zz=minZ+(z+.5)*sz,i=cell(xs,xx),j=cell(zs,zz),u=(xx-xs[i])/(xs[i+1]-xs[i]),v=(zz-zs[j])/(zs[j+1]-zs[j]),a=j*cols+i,b=a+1,c=a+cols,d=c+1,p=z*width+x;
 const indices=u+v<=1?[a,b,c]:[d,c,b],w=u+v<=1?[1-u-v,u,v]:[u+v-1,1-u,1-v];
 coarse.set(0,0,0);for(let k=0;k<3;k++){const o=indices[k]*3;coarse.x+=normals[o]*w[k];coarse.y+=normals[o+1]*w[k];coarse.z+=normals[o+2]*w[k];}coarse.normalize();
 const distance=routeDistanceForRelief(road.route,xx,zz),fade=smooth(188,345,distance);
 let dx=0,dz=0;
 if(fade>0){
  const fx=(road.heightAt(Math.min(maxX,xx+delta),zz)-road.heightAt(Math.max(minX,xx-delta),zz))/(Math.min(maxX,xx+delta)-Math.max(minX,xx-delta));
  const fz=(road.heightAt(xx,Math.min(maxZ,zz+delta))-road.heightAt(xx,Math.max(minZ,zz-delta)))/(Math.min(maxZ,zz+delta)-Math.max(minZ,zz-delta));
  // Exact coarse *interpolated vertex normal* (what the PBR shader sees),
  // rather than subtracting a discontinuous triangle plane derivative.
  const cy=Math.max(.08,coarse.y);dx=(fx+coarse.x/cy)*fade;dz=(fz+coarse.z/cy)*fade;
  fine.set(-fx,1,-fz).normalize();corrected.set(coarse.x-Math.max(.08,coarse.y)*Math.max(-slopeScale,Math.min(slopeScale,dx)),coarse.y,coarse.z-Math.max(.08,coarse.y)*Math.max(-slopeScale,Math.min(slopeScale,dz))).normalize();
  angleBefore.push(coarse.angleTo(fine)*180/Math.PI);angleAfter.push(corrected.angleTo(fine)*180/Math.PI);
 }else neutral++;
 slopes[p*2]=dx;slopes[p*2+1]=dz;magnitudes.push(Math.hypot(dx,dz));maxSlope=Math.max(maxSlope,Math.abs(dx),Math.abs(dz));
 for(let k=0;k<2;k++){const n=slopes[p*2+k];if(Math.abs(n)>slopeScale)clipped++;data[p*2+k]=Math.max(1,Math.min(255,Math.round(128+127*n/slopeScale)));}
}
function metrics(a){a.sort((x,y)=>x-y);const at=p=>a[Math.min(a.length-1,Math.round(p*(a.length-1)))];return {p50:at(.5),p90:at(.9),p95:at(.95),p99:at(.99),mean:a.reduce((s,x)=>s+x,0)/a.length};}
const filename='geology-normal-rg8.bin';fs.writeFileSync(path.join(source,filename),data);const meta={source:'Derived from the public-domain USGS 3DEP elevation field credited in manifest.json, exact authored terrain geometry and interpolated vertex normals',sourceTerrainSha256:m.fieldSha256,width,height,minX,minZ,maxX,maxZ,slopeScale,encoding:'RG8: 128 neutral, signed world slope differential=(channel*255-128)/127*slopeScale; row0=minZ, no flipY',dataFile:filename,bytes:data.length,estimatedMipBytes:Math.ceil(data.length*4/3),delta,neutralCells:neutral,maxSlope,clippedComponents:clipped/slopes.length,magnitude:metrics(magnitudes),coarseAngularErrorDegrees:metrics(angleBefore),correctedAngularErrorDegrees:metrics(angleAfter),sha256:crypto.createHash('sha256').update(data).digest('hex'),notes:'Derivative of high-resolution measured elevation relative to exact actual interpolated smooth coarse geometry normal. Neutral at course distance <=188m, smooth fade188→345. Optional per-pixel normal/cover detail, no actual geometry displacement or new gameplay terrain.'};fs.writeFileSync(path.join(source,'geology-normal.json'),JSON.stringify(meta,null,2)+'\n');console.log(meta);
