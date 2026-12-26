/** Original pier art: actual native stock BoxGeometry, physically
 * correct source Wood Planks Grey tile (1.5m across five boards), all face
 * tangent handedness valid. No geometry shape/physics changes. */
export function createPierDeckGeometry(THREE,width,height,depth,tile=1.5){
 if(![width,height,depth,tile].every(x=>Number.isFinite(x)&&x>0))throw Error("invalid dimensions");
 const g=new THREE.BoxGeometry(width,height,depth),n=g.attributes.normal,p=g.attributes.position,uv=g.attributes.uv;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);let u,v;
  // Source image U across plank widths, V along plank grain.
  if(ny>.5){u=(z+depth/2)/tile;v=(x+width/2)/tile;}
  else if(ny<-.5){u=(z+depth/2)/tile;v=(width/2-x)/tile;}
  else if(nx>.5){u=(z+depth/2)/tile;v=(height/2-y)/tile;}
  else if(nx<-.5){u=(z+depth/2)/tile;v=(y+height/2)/tile;}
  else if(nz>.5){u=(height/2-y)/tile;v=(x+width/2)/tile;}
  else if(nz<-.5){u=(y+height/2)/tile;v=(x+width/2)/tile;}
  else throw Error("unexpected box normal");
  uv.setXY(i,u,v);
 }
 uv.needsUpdate=true;return g;
}

// This optional authored material uses its original packed ARM (roughness G,
// AO R), not the four independent world RG8 packing candidates. All three
// exact local maps must load or we retain the complete original pier slab.
export async function loadPierDeckMaterial(THREE, entry, loadTexture){
  const maps=entry?.maps;
  if(entry?.repeatMeters!==1.5||!maps?.map||!maps?.normalMap||!maps?.armMap)return null;
  const requests=[[maps.map,true],[maps.normalMap,false],[maps.armMap,false]];
  const attempts=await Promise.allSettled(requests.map(([url,color])=>Promise.resolve().then(()=>loadTexture(url,color,1,1))));
  const loaded=attempts.map(r=>r.status==='fulfilled'?r.value:null);
  const [map,normalMap,arm]=loaded;
  const valid=(t,colorSpace)=>t?.isTexture&&t.image?.width===1024&&t.image?.height===1024&&t.colorSpace===colorSpace&&t.wrapS===THREE.RepeatWrapping&&t.wrapT===THREE.RepeatWrapping&&t.repeat.x===1&&t.repeat.y===1;
  if(new Set(loaded).size!==3||!valid(map,THREE.SRGBColorSpace)||!valid(normalMap,THREE.NoColorSpace)||!valid(arm,THREE.NoColorSpace)){
    for(const t of new Set(loaded))t?.dispose?.();
    return null;
  }
  return new THREE.MeshStandardMaterial({name:'Wood Planks Grey — exit pier',color:0xffffff,map,normalMap,roughnessMap:arm,aoMap:arm,aoMapIntensity:1,roughness:1,metalness:0});
}
