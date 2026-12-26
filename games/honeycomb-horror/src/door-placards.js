/**
 * Real fixed facility wayfinding, attached to exterior doorway lintels.
 * Water outlets remain hazardous; signs give local visual context only,
 * without map beacons, extra lights, collision or gameplay state changes.
 */
import * as THREE from 'three';

export const PLACARD_HEIGHT=3.16;
export const PLACARD_WIDTH=1.72;
export const PLACARD_FACE_HEIGHT=.58;
const PLACARD_CENTER_INSET=.282; // lintel inner face (.48+.04)/2=.26
const PLACARD_FRONT_INSET=.300;

export const PLACARD_ROLES=Object.freeze({
  water:Object.freeze({header:'DANGER  /  FLOOD GATE',title:'DEEP WATER',footer:'NO LAND  ·  NOT AN EXIT',accent:'#bd894a',panel:'#302c25',base:'#42392c',ink:'#ded0ad'}),
  entry:Object.freeze({header:'ENTRY  /  EAST ACCESS',title:'FOREST',footer:'CAUSEWAY  ·  SOLID LAND',accent:'#6f9487',panel:'#25302e',base:'#394742',ink:'#c5d0bd'}),
  exit:Object.freeze({header:'EXIT  /  OUTFLOW',title:'WEST PIER',footer:'SOLID LAND ACCESS',accent:'#719d79',panel:'#26332b',base:'#3d493c',ink:'#d0d6b9'})
});

export function planDoorPlacards(doors){
  const plans=[];
  for(const door of doors){
    if(!door.isExterior||!Object.hasOwn(PLACARD_ROLES,door.doorRole))continue;
    const normal=door.normal?.clone();
    if(!normal||Math.abs(normal.y)>1e-5||normal.lengthSq()<.99||normal.lengthSq()>1.01)continue;
    for(const side of door.doorRole==='entry'?[-1,1]:[-1]){
      const front=normal.clone().multiplyScalar(side);
      const center=door.center.clone().addScaledVector(front,PLACARD_CENTER_INSET);
      const face=door.center.clone().addScaledVector(front,PLACARD_FRONT_INSET);
      center.y=face.y=PLACARD_HEIGHT;
      plans.push({doorId:door.id,role:door.doorRole,side,center,face,front,yaw:Math.atan2(front.x,front.z)});
    }
  }
  return plans;
}

function makePlacardTexture(role){
  const spec=PLACARD_ROLES[role];
  const canvas=document.createElement('canvas');canvas.width=640;canvas.height=224;
  const c=canvas.getContext('2d');
  c.fillStyle='#151a18';c.fillRect(0,0,640,224);
  c.fillStyle=spec.panel;c.fillRect(7,7,626,210);
  const grad=c.createLinearGradient(0,8,0,216);grad.addColorStop(0,spec.base);grad.addColorStop(.6,spec.panel);grad.addColorStop(1,'#161c19');
  c.fillStyle=grad;c.fillRect(12,12,616,200);
  c.strokeStyle='#6a6d60';c.lineWidth=2;c.strokeRect(12,12,616,200);
  // Muted painted strip; not self-luminous, no UI hover or dynamic attention.
  c.fillStyle=spec.accent;c.fillRect(32,21,12,182);
  c.fillStyle=spec.accent;c.font='600 27px monospace';c.fillText(spec.header,65,49);
  c.font='bold 73px sans-serif';c.fillStyle=spec.ink;
  const textWidth=c.measureText(spec.title).width;
  if(textWidth>545){c.save();c.translate(65,0);c.scale(545/textWidth,1);c.fillText(spec.title,0,135);c.restore();}
  else c.fillText(spec.title,65,135);
  c.strokeStyle=spec.accent;c.lineWidth=2;c.beginPath();c.moveTo(65,151);c.lineTo(596,151);c.stroke();
  c.font='600 29px monospace';c.fillStyle='#b7bbac';c.fillText(spec.footer,65,191);
  if(role==='water'){
    // Original diagonal hazard paint on the plate edge, outside the text.
    c.save();c.beginPath();c.rect(601,25,12,174);c.clip();c.strokeStyle=spec.accent;c.lineWidth=5;
    for(let y=15;y<210;y+=17){c.beginPath();c.moveTo(598,y+12);c.lineTo(616,y-6);c.stroke();}
    c.restore();
  }
  // Light painted wear concentrated away from lettering; actual hardware
  // silhouettes and screw heads are visible even without emission.
  let seed=role==='water'?1203:role==='entry'?6207:8119;
  const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let i=0;i<135;i++){
    c.globalAlpha=.025+rand()*.085;c.fillStyle=rand()>.5?'#d0cdab':'#070b08';
    const edge=rand()<.6;
    const x=edge?(rand()<.5?16+rand()*17:613+rand()*10):52+rand()*550;
    const y=edge?19+rand()*186:(rand()<.5?15+rand()*9:198+rand()*10);
    c.fillRect(x,y,1+rand()*5,1+rand()*2);
  }
  c.globalAlpha=1;
  for(const x of [22,618])for(const y of [22,202]){
    c.fillStyle='#0e1210';c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.fill();
    c.fillStyle='#a0a396';c.beginPath();c.arc(x-1,y-1,4,0,Math.PI*2);c.fill();
    c.strokeStyle='#41483f';c.lineWidth=1.25;c.beginPath();c.moveTo(x-4,y);c.lineTo(x+2,y-2);c.stroke();
  }
  const tex=new THREE.CanvasTexture(canvas);tex.name='Facility placard '+role;tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;return tex;
}

export function createDoorPlacards(scene,doors,backMaterial){
  const plans=planDoorPlacards(doors);
  if(!plans.length)return null;
  const root=new THREE.Group();root.name='Industrial doorway lintel placards';
  const backGeo=new THREE.BoxGeometry(PLACARD_WIDTH+.05,PLACARD_FACE_HEIGHT+.045,.028);
  const faceGeo=new THREE.PlaneGeometry(PLACARD_WIDTH,PLACARD_FACE_HEIGHT);
  const backMat=backMaterial||new THREE.MeshStandardMaterial({color:0x353a32,roughness:.72,metalness:.45});
  const dummy=new THREE.Object3D();
  function makeBatch(geometry,material,items,pointKey,name){
    const mesh=new THREE.InstancedMesh(geometry,material,items.length);mesh.name=name;
    mesh.castShadow=false;mesh.receiveShadow=true;
    for(let i=0;i<items.length;i++){
      dummy.position.copy(items[i][pointKey]);dummy.rotation.set(0,items[i].yaw,0);dummy.scale.setScalar(1);dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingBox();mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate=false;root.add(mesh);return mesh;
  }
  makeBatch(backGeo,backMat,plans,'center','Fixed metal placard backing');
  for(const role of Object.keys(PLACARD_ROLES)){
    const items=plans.filter(p=>p.role===role);if(!items.length)continue;
    const material=new THREE.MeshStandardMaterial({map:makePlacardTexture(role),roughness:.86,metalness:.025});
    makeBatch(faceGeo,material,items,'face','Painted placards: '+role);
  }
  scene.add(root);return {root,plans};
}
