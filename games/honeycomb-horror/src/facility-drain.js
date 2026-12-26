/**
 * Original flush cast-iron facility drainage details, not new obstacles.
 * Reuses existing licensed metal PBR maps; simple instanced ribs/bolts and
 * a real modeled cavity rather than a painted symbol. One quiet visual
 * intake leak and faint non-emissive ripples, no extra music/audio track.
 */
import * as THREE from 'three';
import {ENTRANCE_KEY} from './maze.js?v=29';

export function drainagePlan(plan,room){
  if(!room||!plan||![ENTRANCE_KEY,'6,2'].includes(plan.roomKey))return null;
  const intake=plan.roomKey===ENTRANCE_KEY;
  // Same physical intake low point as the authored dampness mask.
  const center=intake?new THREE.Vector3(room.center.x-.20,.022,room.center.z+1.70)
    : plan.frame.center.clone().addScaledVector(plan.frame.normal,-1.65).addScaledVector(plan.frame.tangent,1.04);
  center.y=.022;
  return {center,yaw:plan.frame.rotY,intake,halfWidth:.40,halfDepth:.25};
}

function instancedBoxes(parent,geo,mat,transforms,castShadow=false){
  const mesh=new THREE.InstancedMesh(geo,mat,transforms.length),matrix=new THREE.Matrix4(),q=new THREE.Quaternion();
  for(let i=0;i<transforms.length;i++){const t=transforms[i];matrix.compose(new THREE.Vector3(...t.pos),q,new THREE.Vector3(...t.scale));mesh.setMatrixAt(i,matrix);}
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=castShadow;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
export function createFacilityDrain(parent,plan,room,metalMaterial){
 const spec=drainagePlan(plan,room);if(!spec)return null;
 const root=new THREE.Group();root.name='Facility drainage detail';parent.add(root);
 const group=new THREE.Group();group.name='Flush floor drain';group.position.copy(spec.center);group.rotation.y=spec.yaw;root.add(group);
 const iron=metalMaterial||new THREE.MeshStandardMaterial({color:0x4c5555,roughness:.56,metalness:.68});
 const cavityMat=new THREE.MeshStandardMaterial({color:0x080b0b,roughness:.94,metalness:.05});
 const boltMat=new THREE.MeshStandardMaterial({color:0x616762,roughness:.48,metalness:.78});
 const geo=new THREE.BoxGeometry(1,1,1);
 // Shallow dark recess is purely visual and remains covered with metal ribs.
 const recess=new THREE.Mesh(new THREE.PlaneGeometry(.72,.42),cavityMat);recess.rotation.x=-Math.PI*.5;recess.position.y=.007;recess.receiveShadow=true;group.add(recess);
 instancedBoxes(group,geo,iron,[
  {pos:[0,.025,-.2225],scale:[.80,.043,.055]},{pos:[0,.025,.2225],scale:[.80,.043,.055]},
  {pos:[-.3725,.025,0],scale:[.055,.043,.39]},{pos:[.3725,.025,0],scale:[.055,.043,.39]}
 ],true);
 const ribs=[];for(let i=0;i<9;i++)ribs.push({pos:[-.32+i*.08,.033,0],scale:[.027,.030,.39]});
 instancedBoxes(group,geo,iron,ribs,true);
 const boltGeo=new THREE.CylinderGeometry(.016,.016,.012,6);
 const bolts=new THREE.InstancedMesh(boltGeo,boltMat,6),matrix=new THREE.Matrix4();let k=0;
 for(const z of [-.2225,.2225])for(const x of [-.31,0,.31])bolts.setMatrixAt(k++,matrix.makeTranslation(x,.052,z));
 bolts.instanceMatrix.needsUpdate=true;bolts.computeBoundingSphere();bolts.receiveShadow=true;group.add(bolts);
 if(!spec.intake)return {root,group,center:spec.center,update(){}};

 // An actual short overhead drain pipe and collar terminate above this
 // intake low point; no floating magical particles or additional light.
 const start=plan.frame.center.clone().addScaledVector(plan.frame.normal,-.36).addScaledVector(plan.frame.tangent,.20);start.y=3.86;
 const end=spec.center.clone().add(new THREE.Vector3(.46,0,-.02));end.y=3.86;
 const delta=end.clone().sub(start),length=delta.length();
 const pipeMat=new THREE.MeshStandardMaterial({color:0x565a54,roughness:.57,metalness:.62});
 const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.052,.052,length,10),pipeMat);
 pipe.position.copy(start.clone().addScaledVector(delta,.5));
 pipe.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize());
 pipe.receiveShadow=true;root.add(pipe);
 const collar=new THREE.Mesh(new THREE.CylinderGeometry(.077,.077,.066,12),boltMat);
 collar.position.copy(end);collar.quaternion.copy(pipe.quaternion);collar.receiveShadow=true;root.add(collar);
 const dropSource=end.clone().add(new THREE.Vector3(.035,-.07,.04));

 // Very few physically lit droplets under the leaking seam. Absolute time
 // advances the sparse cycle only when their room renders; simulation/audio
 // not touched. No emissive sprite or fake flashlight glow.
 const waterMat=new THREE.MeshStandardMaterial({color:0x77898e,roughness:.17,metalness:0,transparent:true,opacity:.45,depthWrite:false});
 const drops=new THREE.InstancedMesh(new THREE.SphereGeometry(1,7,5),waterMat,3);drops.castShadow=false;drops.receiveShadow=false;
 drops.boundingSphere=new THREE.Sphere(new THREE.Vector3(dropSource.x,1.95,dropSource.z),2.06);root.add(drops);
 const ringMat=new THREE.MeshStandardMaterial({color:0x7c8a89,roughness:.24,metalness:0,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});
 const ring=new THREE.Mesh(new THREE.RingGeometry(.91,1,24),ringMat);ring.rotation.x=-Math.PI*.5;
 ring.position.set(dropSource.x,.037,dropSource.z);ring.visible=false;root.add(ring);
 const dummy=new THREE.Object3D(),flight=Math.sqrt((dropSource.y-.071)*2/9.81),period=2.17;
 function update(elapsed){
   if(!Number.isFinite(elapsed))elapsed=0;
   for(let i=0;i<3;i++){
     const t=((elapsed+i*.69)%period+period)%period;
     const active=t<=flight;
     const fall=active?.5*9.81*t*t:dropSource.y;
     const x=dropSource.x+.015*Math.sin(i*2.4),z=dropSource.z+.015*Math.cos(i*2.4);
     dummy.position.set(x,Math.max(-.1,dropSource.y-fall),z);
     dummy.scale.set(active?.010:.0001,active?.018+.028*(t/flight):.0001,active?.010:.0001);
     dummy.updateMatrix();drops.setMatrixAt(i,dummy.matrix);
   }
   drops.instanceMatrix.needsUpdate=true;
   const t=((elapsed%period)+period)%period,age=t-flight;
   ring.visible=age>=0&&age<.46;
   if(ring.visible){
     const u=age/.46;ring.scale.setScalar(.06+.20*u);
     ringMat.opacity=.23*(1-u)*(1-u);
   }
 }
 update(1.05);
 return {root,group,center:spec.center,drops,ring,update};
}
