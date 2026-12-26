import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sampleGhost, type GhostClip, type GhostPose } from "./ghost";

/** A non-colliding one-draw ghost, noticeably transparent instead of another
 * solid rival. Depth tested normally so it never appears through walls. */
export class GhostVisual {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pose: GhostPose = {x:0,y:0,z:0,yaw:0};
  private fade = {value:0};
  private color = {value:new THREE.Color(0x61d8f4)};
  private elapsed = {value:0};
  constructor(){
    const body=new THREE.SphereGeometry(1,20,14);
    body.scale(.56,.72,.51);body.translate(0,.87,0);
    const band=new THREE.CylinderGeometry(.27,.3,.14,12,1,false);
    band.translate(0,1.55,0);
    const pieces:THREE.BufferGeometry[]=[body,band];
    for(let i=0;i<5;i++){
      const a=i/5*Math.PI*2;
      const spike=new THREE.ConeGeometry(.08,.25,7);
      spike.translate(Math.cos(a)*.23,1.75,Math.sin(a)*.23);
      pieces.push(spike);
    }
    const geometry=mergeGeometries(pieces,false)!;
    pieces.forEach(g=>g.dispose());
    const material=new THREE.ShaderMaterial({
      uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ghostFade:this.fade,ghostColor:this.color,ghostTime:this.elapsed},
      fog:true,transparent:true,depthWrite:false,depthTest:true,
      vertexShader:`
        varying vec3 ghostNormal,ghostView;
        varying float ghostHeight;
        #include <fog_pars_vertex>
        void main(){
          vec4 mvPosition=modelViewMatrix*vec4(position,1.0);
          ghostNormal=normalize(normalMatrix*normal);
          ghostView=-mvPosition.xyz;ghostHeight=position.y;
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader:`
        uniform float ghostFade,ghostTime;
        uniform vec3 ghostColor;
        varying vec3 ghostNormal,ghostView;
        varying float ghostHeight;
        #include <fog_pars_fragment>
        void main(){
          float rim=pow(1.-abs(dot(normalize(ghostNormal),normalize(ghostView))),1.35);
          float scan=.5+.5*sin(ghostHeight*19.-ghostTime*3.);
          float alpha=(.14+.54*rim+.045*scan)*ghostFade;
          gl_FragColor=vec4(mix(ghostColor,vec3(.76,.96,1.0),rim*.7),alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.mesh=new THREE.Mesh(geometry,material);
    this.mesh.name="Personal replay ghost (visual only)";
    this.mesh.renderOrder=4;
    this.mesh.visible=false;
    this.mesh.castShadow=this.mesh.receiveShadow=false;
  }
  update(clip:GhostClip|undefined,t:number,player:THREE.Vector3,style:string){
    if(!clip || !sampleGhost(clip,t,this.pose)){this.mesh.visible=false;return;}
    const p=this.pose;
    const dist=Math.hypot(p.x-player.x,p.y-player.y,p.z-player.z);
    // Keep the route readable and never cover the live bean.
    if(dist<.9||dist>65){this.mesh.visible=false;return;}
    const near=THREE.MathUtils.smoothstep(dist,.9,3.3);
    const far=1-THREE.MathUtils.smoothstep(dist,45,65);
    this.fade.value=near*far;
    this.elapsed.value=t;
    this.color.value.setHex(style==="frost"?0xc19dff:style==="forge"?0x69dbff:0x654ee9);
    this.mesh.position.set(p.x,p.y,p.z);
    this.mesh.rotation.y=p.yaw;this.mesh.visible=true;
  }
  hide(){this.mesh.visible=false;}
  dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();}
}
