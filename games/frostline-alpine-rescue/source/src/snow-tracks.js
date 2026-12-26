import * as THREE from 'three';
const clamp=THREE.MathUtils.clamp;
const smooth=(a,b,v)=>THREE.MathUtils.smoothstep(v,a,b);
// The actual lifted SUV's rear axle is ±.914m from center, -1.432m aft.
const AXLE=1.432,HALF_TREAD=.914,HALF_WIDTH=.125;

function treadTexture(){
  const width=64,height=128,data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=(x+.5)/width, v=(y+.5)/height;
    const edge=1-smooth(.42,.5,Math.abs(u-.5));
    // Original repeating winter lug pattern, diagonal grooves and fine center
    // sipes. Snow compaction is darker between the displaced edges.
    const local=(v*5+(u<.5?u:1-u)*1.6)%1;
    const lug=smooth(.06,.15,local)*(1-smooth(.73,.88,local));
    const shoulder=smooth(.32,.45,Math.abs(u-.5));
    const center=1-smooth(.025,.07,Math.abs(u-.5));
    const salt=.93+.07*Math.sin(x*12.9+y*78.2);
    const i=(y*width+x)*4;
    data[i]=data[i+1]=data[i+2]=255;
    data[i+3]=Math.round(255*edge*salt*(.22+.69*lug*(1-.24*shoulder)+.08*center));
  }
  const t=new THREE.DataTexture(data,width,height,THREE.RGBAFormat);
  t.name='Original winter tread mask';t.wrapS=THREE.ClampToEdgeWrapping;t.wrapT=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}

/** Bounded, tire-aligned cosmetic surface markings. Two quads per sample
 * pair in a fixed ring, one draw call, no collision geometry and no per-mark
 * objects. Tracks fade more quickly during the Whiteout mission. */
export function createSnowTracks(scene,{surfaceHeight,roadDistance,capacity=720,spacing=.62}={}){
  if(typeof surfaceHeight!=='function'||typeof roadDistance!=='function'||!Number.isInteger(capacity)||capacity<2||capacity>2000||!Number.isFinite(spacing)||spacing<=0)throw new Error('Invalid tire trail configuration.');
  const n=capacity*8,positions=new Float32Array(n*3),normals=new Float32Array(n*3),uv=new Float32Array(n*2),colors=new Float32Array(n*4),born=new Float32Array(n),indices=new Uint16Array(capacity*12);
  for(let i=0;i<capacity*2;i++){const j=i*4,o=i*6;indices.set([j,j+2,j+1,j+1,j+2,j+3],o);}
  for(let i=0;i<n;i++)normals[i*3+1]=1;
  const g=new THREE.BufferGeometry();
  function dynamic(name,array,size){const attr=new THREE.BufferAttribute(array,size).setUsage(THREE.DynamicDrawUsage);g.setAttribute(name,attr);return attr;}
  const pa=dynamic('position',positions,3),na=dynamic('normal',normals,3),ua=dynamic('uv',uv,2),ca=dynamic('color',colors,4),ba=dynamic('trackBorn',born,1);
  g.setIndex(new THREE.BufferAttribute(indices,1));g.setDrawRange(0,0);
  const mask=treadTexture(),clock={value:0},life={value:68};
  const m=new THREE.MeshStandardMaterial({map:mask,color:0x455865,vertexColors:true,transparent:true,opacity:.64,roughness:.58,metalness:0,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  m.name='Snow compression / wet tread mark';
  m.customProgramCacheKey=()=> 'frostline-tread-fade-v1';
  m.onBeforeCompile=shader=>{
    shader.uniforms.frostTrackClock=clock;shader.uniforms.frostTrackLife=life;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float trackBorn;\nvarying float vTrackBorn;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTrackBorn=trackBorn;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vTrackBorn;\nuniform float frostTrackClock;\nuniform float frostTrackLife;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a *= 1.0-smoothstep(frostTrackLife*.38,frostTrackLife,max(0.0,frostTrackClock-vTrackBorn));');
  };
  const mesh=new THREE.Mesh(g,m);mesh.name='Persistent dynamic rear tire traces';mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  let cursor=0,count=0,total=0,anchor=null,phase=[0,0],lastMark=-Infinity,enabled=true;
  const left=new THREE.Vector3(),forward=new THREE.Vector3(),up=new THREE.Vector3();
  function wheelEdges(p,sign){
    const s=Math.sin(p.yaw),c=Math.cos(p.yaw),x=p.x-s*AXLE+c*HALF_TREAD*sign,z=p.z-c*AXLE-s*HALF_TREAD*sign;
    return [x-c*HALF_WIDTH,z+s*HALF_WIDTH,x+c*HALF_WIDTH,z-s*HALF_WIDTH];
  }
  function write(previous,next,slip){
    const base=cursor*8,edges=[];
    // Reject incomplete projections before replacing any ring slot.
    for(let side=0;side<2;side++){
      const a=wheelEdges(previous,side?1:-1),b=wheelEdges(next,side?1:-1);
      const y=[surfaceHeight(a[0],a[1]),surfaceHeight(a[2],a[3]),surfaceHeight(b[0],b[1]),surfaceHeight(b[2],b[3])];
      if(!y.every(Number.isFinite))return false;edges.push({a,b,y});
    }
    for(let side=0;side<2;side++){
      const {a,b,y}=edges[side],offset=base+side*4;
      const ax=(a[0]+a[2])*.5,az=(a[1]+a[3])*.5,bx=(b[0]+b[2])*.5,bz=(b[1]+b[3])*.5;
      const length=Math.hypot(bx-ax,bz-az);const v0=phase[side],v1=v0+length/.76;phase[side]=v1%1;
      for(let k=0;k<4;k++){
        const pair=k<2?a:b,i=(k%2)*2,ix=offset+k,x=pair[i],z=pair[i+1];
        positions.set([x,y[k]+.027,z],ix*3);uv.set([k%2,k<2?v0:v1],ix*2);
        const edge=roadDistance(x,z);
        // Subtle wet marks on asphalt; visible compressed tracks in fresh
        // snow, with extra opacity during slip. Weather gradually erases them.
        const strength=clamp(.21+.53*smooth(4.4,9.2,edge)+.12*clamp(slip*.28,0,1),.14,.88);
        colors.set([1,1,1,strength],ix*4);born[ix]=clock.value;
      }
      const o=offset*3;
      left.set(positions[o+3]-positions[o],positions[o+4]-positions[o+1],positions[o+5]-positions[o+2]);
      forward.set(positions[o+6]-positions[o],positions[o+7]-positions[o+1],positions[o+8]-positions[o+2]);
      up.crossVectors(forward,left).normalize();if(up.y<0)up.negate();
      for(let k=0;k<4;k++)normals.set([up.x,up.y,up.z],(offset+k)*3);
    }
    for(const attr of [pa,na,ua,ca,ba]){attr.addUpdateRange(base*attr.itemSize,8*attr.itemSize);attr.needsUpdate=true;}
    cursor=(cursor+1)%capacity;count=Math.min(capacity,count+1);total++;lastMark=clock.value;
    g.setDrawRange(0,count*12);mesh.visible=enabled;
    return true;
  }
  function record(position,yaw,speed,slip,dt){
    clock.value+=clamp(Number.isFinite(dt)?dt:0,0,.25);
    mesh.visible=enabled&&count>0&&clock.value-lastMark<life.value;
    if(![position?.x,position?.z,yaw,speed,slip].every(Number.isFinite)){anchor=null;return;}
    const p={x:position.x,z:position.z,yaw};
    if(!anchor){anchor=p;return;}
    const distance=Math.hypot(p.x-anchor.x,p.z-anchor.z);
    if(distance>5){anchor=p;return;}
    if(Math.abs(speed)<.35||distance<spacing)return;
    let angle=p.yaw-anchor.yaw;angle=Math.atan2(Math.sin(angle),Math.cos(angle));
    const start=anchor,steps=Math.min(8,Math.floor(distance/spacing));
    for(let i=1;i<=steps;i++){
      const t=Math.min(1,i*spacing/distance),next={x:start.x+(p.x-start.x)*t,z:start.z+(p.z-start.z)*t,yaw:start.yaw+angle*t};
      if(!write(anchor,next,Math.abs(slip))){anchor=p;return;}
      anchor=next;
    }
  }
  function reset(){cursor=0;count=0;total=0;lastMark=-Infinity;anchor=null;phase=[0,0];clock.value=0;g.setDrawRange(0,0);mesh.visible=false;for(const a of [pa,na,ua,ca,ba])a.clearUpdateRanges();}
  return {mesh,record,reset,breakTrace:()=>{anchor=null;phase=[0,0];},setProfile:id=>{life.value=id==='whiteout'?30:id==='nightfall'?55:68;},setEnabled:value=>{enabled=!!value;mesh.visible=enabled&&count>0&&clock.value-lastMark<life.value;},stats:()=>({segments:count,total,capacity,bufferBytes:positions.byteLength+normals.byteLength+uv.byteLength+colors.byteLength+born.byteLength+indices.byteLength,drawCalls:mesh.visible?1:0,lifetime:life.value}),dispose:()=>{scene.remove(mesh);g.dispose();m.dispose();mask.dispose();}};
}
