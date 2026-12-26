import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { canvasTexture } from "./core";
import { geyserState, geyserTimeToErupt, type Course, type Surface } from "./course";
import type { LevelStyle } from "./levels";

/** Original procedural course dressing, applied only after RaceSim has built
 * its geometry and collision records. No new collision, no gameplay RNG or
 * changes to surface IDs, widths/heights, obstacle phase or controls. */
const TAU=Math.PI*2;
function seeded(seed:number) {return ()=>((seed=seed*16807%2147483647)/2147483647);}
function deckTexture(style:LevelStyle) {
  const texture=canvasTexture(256,256,ctx=>{
    const rand=seeded(8817);
    const frost=style==="frost",forge=style==="forge";
    ctx.fillStyle=frost?"#f7fbff":forge?"#d9dee7":"#fff9ee";
    ctx.fillRect(0,0,256,256);
    // Periodic small mineral/rubber grain across one 3m panel.
    for(let i=0;i<3200;i++){
      const x=rand()*256,y=rand()*256,a=.025+rand()*.045;
      ctx.fillStyle=rand()>.5?`rgba(255,255,255,${a})`:`rgba(39,53,64,${a})`;
      ctx.fillRect(x,y,forge?4:2,1+rand()*1.5);
    }
    if(frost){
      // Frosted strata, soft enough not to imply that ordinary platforms
      // break. Only the true sinking floes receive prominent crack art.
      for(let i=0;i<7;i++){
        const y=12+i*37;
        ctx.strokeStyle=i%2?"rgba(104,167,197,.075)":"rgba(255,255,255,.38)";
        ctx.lineWidth=5+i%3;
        ctx.beginPath();
        for(let x=-10;x<=270;x+=5){const q=y+Math.sin(x/256*TAU+i*.7)*3; x===-10?ctx.moveTo(x,q):ctx.lineTo(x,q);}
        ctx.stroke();
      }
    }else if(forge){
      // Embossed steel tread: staggered micro lozenges and seam/corner dots.
      for(let y=12;y<256;y+=28)for(let x=12+(Math.floor(y/28)%2)*14;x<256;x+=28){
        ctx.save();ctx.translate(x,y);ctx.rotate((Math.floor(x/28)%2?1:-1)*Math.PI/4);
        ctx.fillStyle="rgba(56,65,78,.14)";ctx.beginPath();ctx.roundRect(-5,-2,13,4,2);ctx.fill();
        ctx.fillStyle="rgba(255,255,255,.34)";ctx.beginPath();ctx.roundRect(-5,-3,12,2,1);ctx.fill();ctx.restore();
      }
    }else{
      // Cushioned boardwalk tile, subtly woven and warm, visibly modular.
      for(let y=10;y<256;y+=12)for(let x=10+(Math.floor(y/12)%2)*6;x<256;x+=12){
        ctx.fillStyle="rgba(76,65,47,.045)";ctx.fillRect(x,y,2,1.5);
      }
    }
    // Outer seam and a small beveled glint. Draw at both opposite edges
    // so a repeated texture is continuous across the boundary.
    ctx.strokeStyle=frost?"rgba(83,139,170,.17)":forge?"rgba(22,30,40,.46)":"rgba(123,98,68,.22)";
    ctx.lineWidth=4;ctx.strokeRect(0,0,256,256);
    ctx.strokeStyle="rgba(255,255,255,.34)";ctx.lineWidth=2;ctx.strokeRect(3,3,250,250);
    if(forge)for(const x of [12,244])for(const y of [12,244]){
      ctx.fillStyle="#8c94a1";ctx.beginPath();ctx.arc(x,y,3.3,0,TAU);ctx.fill();
      ctx.strokeStyle="#edf1f4";ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,3.1,Math.PI,TAU);ctx.stroke();
    }
  });
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
}
function sweepTexture(){
  const t=canvasTexture(256,128,ctx=>{
    ctx.fillStyle="#ff675a";ctx.fillRect(0,0,256,128);
    ctx.fillStyle="#fff1d6";
    for(let i=-1;i<3;i++){
      const x=i*128;
      ctx.beginPath();ctx.moveTo(x,128);ctx.lineTo(x+50,128);ctx.lineTo(x+100,0);ctx.lineTo(x+50,0);ctx.closePath();ctx.fill();
    }
    ctx.fillStyle="rgba(255,255,255,.10)";ctx.fillRect(0,8,256,3);
  });
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;
}
function iceTexture(){
  return canvasTexture(384,384,ctx=>{
    const r=seeded(1597);
    const grad=ctx.createRadialGradient(170,150,5,192,192,230);
    grad.addColorStop(0,"#f5fcff");grad.addColorStop(.71,"#d9f0f6");grad.addColorStop(1,"#7fb9d7");
    ctx.fillStyle=grad;ctx.fillRect(0,0,384,384);
    for(let i=0;i<24;i++){
      const x=r()*384,y=r()*384,w=35+r()*100;
      ctx.fillStyle=i%3?"rgba(255,255,255,.11)":"rgba(103,169,202,.08)";
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+w,y+12);ctx.lineTo(x+15,y+w*.65);ctx.closePath();ctx.fill();
    }
    // Cracks branch across only the breakable ice cap.
    for(let j=0;j<7;j++){
      const ang=j/7*TAU+r()*.2;
      const sx=192+Math.cos(ang)*188,sy=192+Math.sin(ang)*188;
      const points: [number,number][]= [[sx,sy]];
      for(let i=1;i<=5;i++){
        const k=i/5,rr=188*(1-k)+18;
        const a=ang+Math.sin(i*1.7+j)*.13;points.push([192+Math.cos(a)*rr,192+Math.sin(a)*rr]);
      }
      ctx.lineJoin="round";ctx.strokeStyle="rgba(63,131,172,.68)";ctx.lineWidth=3;
      ctx.beginPath();points.forEach(([x,y],i)=>i===0?ctx.moveTo(x,y):ctx.lineTo(x,y));ctx.stroke();
      ctx.strokeStyle="rgba(255,255,255,.85)";ctx.lineWidth=1.8;
      ctx.beginPath();points.forEach(([x,y],i)=>i===0?ctx.moveTo(x+2,y+2):ctx.lineTo(x+2,y+2));ctx.stroke();
      const p=points[2];ctx.strokeStyle="rgba(83,150,182,.40)";ctx.lineWidth=1.6;
      ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(p[0]+Math.cos(ang+.62)*42,p[1]+Math.sin(ang+.62)*42);ctx.stroke();
    }
    // Frost crust at the edge, softly embossed white rime.
    ctx.strokeStyle="rgba(235,250,255,.6)";ctx.lineWidth=13;ctx.beginPath();ctx.arc(192,192,183,0,TAU);ctx.stroke();
  });
}

function coloredBox(bits:THREE.BufferGeometry[],w:number,h:number,d:number,x:number,y:number,z:number,color:number,rz=0){
  const g=new THREE.BoxGeometry(w,h,d);
  if(rz)g.rotateZ(rz);
  g.translate(x,y,z);
  const cols=new Float32Array(g.attributes.position.count*3);
  const c=new THREE.Color(color);
  for(let i=0;i<cols.length;i+=3){cols[i]=c.r;cols[i+1]=c.g;cols[i+2]=c.b;}
  g.setAttribute("color",new THREE.BufferAttribute(cols,3));bits.push(g);
}
function finishGeometry(bits:THREE.BufferGeometry[]){
  const g=mergeGeometries(bits,false)!;
  bits.forEach(b=>b.dispose());g.computeBoundingSphere();return g;
}
function pistonTrim(w:number,h:number,d:number){
  const bits:THREE.BufferGeometry[]=[];
  for(const z of [-d/2-.025,d/2+.025]){
    coloredBox(bits,w*.83,h*.66,.07,0,h*.50,z,0x4e5663);
    coloredBox(bits,w*.76,h*.45,.085,0,h*.50,z*1.024,0x242f3f);
    for(const y of [h*.30,h*.70]){
      coloredBox(bits,w*.66,.14,.1,0,y,z*1.048,0xae8b56);
    }
    for(const x of [-w*.34,w*.34])for(const y of [h*.19,h*.81]){
      coloredBox(bits,.17,.17,.07,x,y,z*1.045,0xd7c7a5,Math.PI/4);
    }
    // Recessed vents read as manufactured punch-pad instead of bare box.
    for(let i=-2;i<=2;i++)coloredBox(bits,.07,h*.18,.09,i*.34,h*.50,z*1.047,0x7a8392);
  }
  return finishGeometry(bits);
}
function ringGeometry(w:number,d:number,style:LevelStyle){
  const p:number[]=[],col:number[]=[],n:number[]=[],uv:number[]=[];
  const c=new THREE.Color();
  const accent=style==="cove"?0x27b8ac:style==="frost"?0x6cb7db:0x807f89;
  const inner=style==="cove"?0xffa16f:style==="frost"?0xc4eaf8:0xa9a3a1;
  const rect=(x0:number,z0:number,x1:number,z1:number,color:number)=>{
    c.setHex(color);
    for(const [x,z] of [[x0,z0],[x0,z1],[x1,z0],[x1,z0],[x0,z1],[x1,z1]]){
      p.push(x,0,z);n.push(0,1,0);uv.push(0,0);col.push(c.r,c.g,c.b);
    }
  };
  const a=w/2-.33,b=d/2-.33,th=.19;
  for(const s of [-1,1]){
    const xA=s>0?a-th:-a,xB=s>0?a:-a+th;
    rect(xA,-b+th,xB,b-th,accent);
    rect(xA+(s>0?-.07:th),-b+th,xB+(s>0?-th:.07),b-th,inner);
    const zA=s>0?b-th:-b,zB=s>0?b:-b+th;
    rect(-a,zA,a,zB,accent);
    rect(-a,zA+(s>0?-.07:th),a,zB+(s>0?-th:.07),inner);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));g.setAttribute("normal",new THREE.Float32BufferAttribute(n,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));g.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
  return g;
}
function gateTrim(style:LevelStyle){
  const bits:THREE.BufferGeometry[]=[];
  const collar=style==="cove"?0xffd987:style==="frost"?0xc6edf9:0x555a64;
  const accent=style==="cove"?0x197f8d:style==="frost"?0x499fd1:0xffa845;
  for(const s of [-1,1]){
    const x=s*6.2;
    coloredBox(bits,.99,.27,.99,x,.18,0,collar);
    coloredBox(bits,.91,.17,.91,x,.46,0,accent);
    coloredBox(bits,.88,.23,.88,x,6.32,0,collar);
    for(const z of [-.39,.39]){
      coloredBox(bits,.24,4.8,.075,x,3.45,z,collar);
      for(const y of [1.05,5.85])coloredBox(bits,.34,.21,.08,x,y,z*1.06,accent);
    }
  }
  // Small ornamental bands, inside the actual banner's silhouette.
  for(const s of [-1,1]){
    coloredBox(bits,3.9,.13,.88,s*4.62,7.82,0,collar);
    coloredBox(bits,.55,.55,.16,s*6.05,7.2,.48,accent,Math.PI/4);
    coloredBox(bits,.55,.55,.16,s*6.05,7.2,-.48,accent,Math.PI/4);
  }
  return finishGeometry(bits);
}
function remapDeck(g:THREE.BufferGeometry,scale:number,sweep=false){
  const geo=g.clone(),pos=geo.attributes.position,norm=geo.attributes.normal;
  const uv=geo.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(sweep)uv.setXY(i,x/scale,Math.abs(norm.getY(i))>.5?z/.9:y/.65);
    else uv.setXY(i,x/scale,z/scale);
  }
  uv.needsUpdate=true;geo.computeBoundingBox();geo.computeBoundingSphere();return geo;
}

function turbulenceTexture(){
  const size=128,cells=16,rand=seeded(92871);
  const field=Float32Array.from({length:cells*cells},()=>rand());
  const mod=(v:number)=>(v%cells+cells)%cells;
  const smooth=(x:number)=>x*x*(3-2*x);
  const noise=(u:number,v:number)=>{
    const x=u*cells,y=v*cells,ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
    const sample=(a:number,b:number)=>field[mod(b)*cells+mod(a)];
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(sample(ix,iy),sample(ix+1,iy),fx),
      THREE.MathUtils.lerp(sample(ix,iy+1),sample(ix+1,iy+1),fx),fy);
  };
  const data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size;
    const h=.7*noise(u,v)+.3*noise(u*2+.37,v*2+.7);
    const i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=Math.round(h*255);data[i+3]=255;
  }
  const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;return t;
}

export class StageArt {
  private decks=new Map<string,THREE.MeshPhysicalMaterial>();
  private textures=new Map<string,THREE.Texture>();
  private geometryCache=new Map<string,THREE.BufferGeometry>();
  private metal=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.34});
  private trim=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:.08});
  private sweepMat:THREE.MeshPhysicalMaterial|null=null;
  private iceMat:THREE.MeshPhysicalMaterial|null=null;
  private plumeTex:THREE.DataTexture|null=null;
  private plumes:THREE.ShaderMaterial[]=[];
  private plumeGeometry:THREE.BufferGeometry|null=null;
  private sparkPos=new Float32Array(180*3);
  private sparkColor=new Float32Array(180*3);
  private sparkGeo=new THREE.BufferGeometry();
  private sparkTexture:THREE.Texture;
  readonly sparks:THREE.Points;
  readonly arts={decks:0,trim:0,gate:0,sweeps:0,pistons:0,floes:0,plumes:0};
  constructor(){
    this.sparkTexture=canvasTexture(64,64,ctx=>{
      const g=ctx.createRadialGradient(32,32,0,32,32,32);
      g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.22,"rgba(255,255,255,.9)");g.addColorStop(.58,"rgba(255,255,255,.25)");g.addColorStop(1,"rgba(255,255,255,0)");
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    });
    this.sparkGeo.setAttribute("position",new THREE.BufferAttribute(this.sparkPos,3).setUsage(THREE.DynamicDrawUsage));
    this.sparkGeo.setAttribute("color",new THREE.BufferAttribute(this.sparkColor,3).setUsage(THREE.DynamicDrawUsage));
    this.sparkGeo.setDrawRange(0,0);
    this.sparks=new THREE.Points(this.sparkGeo,new THREE.PointsMaterial({map:this.sparkTexture,vertexColors:true,size:.28,transparent:true,opacity:.92,depthWrite:false,blending:THREE.AdditiveBlending}));
    this.sparks.name="Molten eruption sparks (visual only)";this.sparks.frustumCulled=false;this.sparks.renderOrder=5;this.sparks.visible=false;
  }
  private getGeo(key:string,fn:()=>THREE.BufferGeometry){
    let g=this.geometryCache.get(key);if(!g){g=fn();this.geometryCache.set(key,g);}return g;
  }
  private deckMaterial(style:LevelStyle,color:number){
    const key=style+":"+color;
    let m=this.decks.get(key);
    if(!m){
      let tex=this.textures.get(style);if(!tex){tex=deckTexture(style);this.textures.set(style,tex);}
      m=new THREE.MeshPhysicalMaterial({
        color,map:tex,roughness:style==="forge"?.54:style==="frost"?.5:.57,metalness:style==="forge"?.32:0,
        clearcoat:style==="forge"?.18:style==="frost"?.36:.23,clearcoatRoughness:.36,
      });this.decks.set(key,m);
    }
    return m;
  }
  private dressDeck(s:Surface,style:LevelStyle){
    if(s.kind!=="box"||s.sink||!s.mesh||s.tag==="belt")return false;
    const root=s.mesh,slab=root.children[1];
    if(!(slab instanceof THREE.Mesh)||slab.geometry.type!=="ExtrudeGeometry"||Array.isArray(slab.material)||
       Math.abs(slab.position.y-(s.y-.15))>.03||!(slab.material instanceof THREE.MeshPhysicalMaterial))return false;
    const geo=slab.geometry,key="deck:"+geo.uuid+":"+style;
    slab.geometry=this.getGeo(key,()=>remapDeck(geo,style==="forge"?2.8:style==="frost"?3.7:3.2));
    slab.material=this.deckMaterial(style,slab.material.color.getHex());
    this.arts.decks++;
    if(s.w>=5&&s.d>=4.5){
      const mesh=new THREE.Mesh(this.getGeo("rim:"+style+":"+s.w+":"+s.d,()=>ringGeometry(s.w,s.d,style)),this.trim);
      mesh.position.y=s.y+.023;mesh.receiveShadow=true;mesh.castShadow=false;mesh.name="Inlaid route edge";root.add(mesh);this.arts.trim++;
    }
    return true;
  }
  private plumeMaterial(phase:number){
    if(!this.plumeTex)this.plumeTex=turbulenceTexture();
    const m=new THREE.ShaderMaterial({
      uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),moltenNoise:{value:this.plumeTex},
        moltenTime:{value:0},moltenPhase:{value:phase},moltenPower:{value:1}},
      fog:true,transparent:true,depthWrite:false,depthTest:true,side:THREE.FrontSide,
      vertexShader:`
        uniform float moltenTime,moltenPhase;
        varying vec2 plumeUV;
        #include <fog_pars_vertex>
        void main(){
          plumeUV=uv;vec3 p=position;
          // Inward-only undulation: never exceed original danger envelope.
          float rip=.045+.055*(.5+.5*sin(uv.x*37.7+uv.y*19.-moltenTime*8.+moltenPhase));
          p.xz*=1.-rip*smoothstep(0.,.25,uv.y);
          vec4 mvPosition=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader:`
        uniform sampler2D moltenNoise;
        uniform float moltenTime,moltenPhase,moltenPower;
        varying vec2 plumeUV;
        #include <fog_pars_fragment>
        void main(){
          vec2 uv=plumeUV;
          float n1=texture2D(moltenNoise,vec2(uv.x*2.+moltenPhase*.05,uv.y*.90-moltenTime*.63)).r;
          float n2=texture2D(moltenNoise,vec2(uv.x*4.1-uv.y*.2,uv.y*1.7-moltenTime*1.04+moltenPhase*.2)).r;
          float n=n1*.68+n2*.32;
          float base=1.-smoothstep(.04,.3,uv.y);
          float top=1.-smoothstep(.65,1.,uv.y);
          float band=smoothstep(.23,.64,n);
          float heat=clamp(n*.9+base*.26-uv.y*.22,0.,1.);
          vec3 fiery=mix(vec3(.76,.037,.006),vec3(3.1,.62,.04),smoothstep(.12,.62,heat));
          fiery=mix(fiery,vec3(4.1,2.1,.34),smoothstep(.58,.90,heat));
          float alpha=(.29+.62*band+base*.12)*top*moltenPower;
          gl_FragColor=vec4(fiery,clamp(alpha,0.,.93));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.plumes.push(m);return m;
  }

  dress(course:Course){
    this.clearLevel();
    for(const k of Object.keys(this.arts) as (keyof typeof this.arts)[])this.arts[k]=0;
    const style=course.level.style;
    const dressed=new Set<THREE.Object3D>();
    for(const s of course.surfaces)if(s.mesh&&!dressed.has(s.mesh)&&this.dressDeck(s,style))dressed.add(s.mesh);
    const start=course.group.children.find(g=>g instanceof THREE.Group&&Math.abs(g.position.z-3)<.04&&g.children.some(m=>Math.abs(m.position.y-7.2)<.01));
    if(start){
      const trim=new THREE.Mesh(this.getGeo("gate:"+style,()=>gateTrim(style)),this.metal);
      trim.name="Competition arch hardware";trim.receiveShadow=true;start.add(trim);this.arts.gate++;
    }
    if(style==="cove"){
      if(!this.sweepMat){const tex=sweepTexture();this.textures.set("sweep",tex);this.sweepMat=new THREE.MeshPhysicalMaterial({map:tex,roughness:.39,clearcoat:.54,clearcoatRoughness:.22,sheen:.15});}
      for(const b of course.bars){
        if(b.fire)continue;
        const arm=b.mesh.userData.arm as THREE.Group|undefined;
        if(!arm)continue;
        for(const m of arm.children.slice(0,2))if(m instanceof THREE.Mesh){
          const old=m.geometry,key="sweep:"+old.uuid;m.geometry=this.getGeo(key,()=>remapDeck(old,3.15,true));m.material=this.sweepMat;
          // Upper sweep paint is authored with a fresh per-course box;
          // retaining its UUID-keyed clone across retired courses leaks it.
          // Keep lower cached sweep geometry and every other cache untouched.
          if(old instanceof THREE.BoxGeometry&&old.parameters.width===15&&old.parameters.height===.2&&old.parameters.depth===.78)this.levelSweepKeys.add(key);
        }
        const hub=new THREE.Mesh(this.getGeo("spinner-hub",()=>{const g=new THREE.TorusGeometry(.58,.075,8,20);g.rotateX(Math.PI/2);return g;}),new THREE.MeshStandardMaterial({color:0xb09a55,metalness:.55,roughness:.38}));
        hub.position.y=1.51;hub.receiveShadow=true;b.mesh.add(hub);this.levelExtraMaterials.push(hub.material as THREE.Material);
        this.arts.sweeps++;
      }
    }
    for(const w of course.walls)if(w.kind==="piston"&&w.mesh){
      const h=w.y1-w.y0;
      const trim=new THREE.Mesh(this.getGeo(`piston:${w.w}:${h}:${w.d}`,()=>pistonTrim(w.w,h,w.d)),this.metal);
      trim.receiveShadow=true;trim.castShadow=false;trim.name="Forged piston face hardware";w.mesh.add(trim);this.arts.pistons++;
    }
    if(style==="frost"){
      if(!this.iceMat){const tex=iceTexture();this.textures.set("floe",tex);this.iceMat=new THREE.MeshPhysicalMaterial({color:0xffffff,map:tex,roughness:.42,ior:1.31,clearcoat:.58,clearcoatRoughness:.22});}
      course.sinks.forEach((s,i)=>{
        const cap=s.mesh?.children[1];if(cap instanceof THREE.Mesh){cap.material=this.iceMat!;cap.rotation.y=i*.91;this.arts.floes++;}
      });
    }
    if(course.geysers.length){
      if(!this.plumeGeometry){this.plumeGeometry=new THREE.CylinderGeometry(1.1,1.45,7,24,9,true);this.plumeGeometry.translate(0,3.5,0);}
      for(const g of course.geysers){
        // Unique original column geometry/material; never uploaded, safe to release.
        g.column.geometry.dispose();
        if(!Array.isArray(g.column.material))g.column.material.dispose();
        g.column.geometry=this.plumeGeometry;
        g.column.material=this.plumeMaterial(g.phase);
        g.column.castShadow=false;g.column.receiveShadow=false;g.column.renderOrder=3;
        this.arts.plumes++;
      }
    }
  }
  private levelExtraMaterials:THREE.Material[]=[];
  private levelSweepKeys=new Set<string>();
  update(course:Course,t:number,playerZ:number){
    let count=0;
    for(const g of course.geysers){
      const st=geyserState(g,t),active=st!=="idle";
      g.column.visible=active;
      const mat=g.column.material as THREE.ShaderMaterial;
      if(mat.isShaderMaterial){
        mat.uniforms.moltenTime.value=t;
        const k=1-geyserTimeToErupt(g,t)/Math.max(.001,g.tele);
        mat.uniforms.moltenPower.value=st==="erupt"?1:st==="tele"?.42+.42*THREE.MathUtils.clamp(k,0,1):0;
      }
      if(!active||Math.abs(g.z-playerZ)>65)continue;
      const how=st==="erupt"?24:8,high=7*g.column.scale.y;
      for(let i=0;i<how&&count<180;i++){
        const phase=((t*(st==="erupt"?1.40:1.1)+i/how+g.phase*.13)%1+1)%1;
        const a=i*2.399963+g.phase*2+t*.48;
        const radius=.21+phase*.99;
        const y=Math.max(.14,Math.sin(phase*Math.PI)*high*.98+.16);
        const j=count++*3;
        this.sparkPos[j]=g.mesh.position.x+Math.cos(a)*radius;this.sparkPos[j+1]=g.y+y;this.sparkPos[j+2]=g.z+Math.sin(a)*radius;
        this.sparkColor[j]=1.0;this.sparkColor[j+1]=.22+.65*(1-phase);this.sparkColor[j+2]=.025+.22*(1-phase);
      }
    }
    this.sparkGeo.setDrawRange(0,count);this.sparks.visible=count>0;
    if(count){this.sparkGeo.attributes.position.needsUpdate=true;this.sparkGeo.attributes.color.needsUpdate=true;}
  }
  clearLevel(){
    for(const key of this.levelSweepKeys){this.geometryCache.get(key)?.dispose();this.geometryCache.delete(key);}this.levelSweepKeys.clear();
    this.plumes.forEach(m=>m.dispose());this.plumes=[];
    this.levelExtraMaterials.forEach(m=>m.dispose());this.levelExtraMaterials=[];
    this.sparks.visible=false;this.sparkGeo.setDrawRange(0,0);
  }
  dispose(){
    this.clearLevel();
    this.decks.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());this.geometryCache.forEach(g=>g.dispose());
    this.metal.dispose();this.trim.dispose();this.sweepMat?.dispose();this.iceMat?.dispose();
    this.plumeTex?.dispose();this.plumeGeometry?.dispose();this.sparkGeo.dispose();this.sparkTexture.dispose();(this.sparks.material as THREE.Material).dispose();
  }
}
