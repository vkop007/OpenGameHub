/** Original guarded prototype for exact inherited Honeycomb door, r170.
 * Production: import BufferGeometryUtils from already vendored addon.
 * No changes to source glTF, textures, clip, door proxy, colliders or simulation.
 */
const TARGETS=['Root','Door_Hinge','Barricade_Rattle','Ring_Back','Ring_Front'];
const PROPS=['position','quaternion','scale'];
const MATERIAL_COUNTS={'MAT_Wrought_Iron':74,'MAT_Horror_Oak':11,'MAT_Barricade_Wood':3,'MAT_Peephole_Dark':1};
const TRACKS=new Set(TARGETS.flatMap(name=>PROPS.map(prop=>`${name}.${prop}`)));
const EXPECTED_GROUPS=Object.freeze({'Door_Hinge|MAT_Wrought_Iron':68,'Door_Hinge|MAT_Horror_Oak':11,'Door_Hinge|MAT_Barricade_Wood':2,'Door_Hinge|MAT_Peephole_Dark':1,'Barricade_Rattle|MAT_Wrought_Iron':4,'Barricade_Rattle|MAT_Barricade_Wood':1,'Ring_Back|MAT_Wrought_Iron':1,'Ring_Front|MAT_Wrought_Iron':1});
const fail=message=>{throw new Error(message);};
const meshes=root=>{const out=[];root.traverse(o=>{if(o.isMesh)out.push(o);});return out;};
/** Return unmodified original on any unsupported condition. No in-place partial edits. */
export function mergeKnownRigidDoor(gltf,THREE,mergeGeometries){
 const original=gltf;const owned=[];let stage='guard';
 try{
  if(!gltf?.scene||!Array.isArray(gltf.animations)||gltf.animations.length!==1)fail('Unexpected source scene/clip count');
  const clip=gltf.animations[0];
  if(clip.name!=='WoodenHorrorDoor_Opening'||Math.abs(clip.duration-2.4)>1e-5||clip.tracks.length!==15||!clip.tracks.every(t=>TRACKS.has(t.name))||new Set(clip.tracks.map(t=>t.name)).size!==15)fail('Unexpected clip tracks/duration');
  const sourceMeshes=meshes(gltf.scene);if(sourceMeshes.length!==89)fail('Unexpected mesh count');
  // All source material references retained; no material/texture clones or atlas.
  const sourceCounts={};for(const m of sourceMeshes)sourceCounts[m.material?.name]=(sourceCounts[m.material?.name]||0)+1;
  if(Object.keys(MATERIAL_COUNTS).some(k=>sourceCounts[k]!==MATERIAL_COUNTS[k])||Object.keys(sourceCounts).length!==4){fail('Material counts changed');}
  const root=gltf.scene.clone(true);root.updateMatrixWorld(true);const animated=new Map();
  for(const target of TARGETS){const found=[];root.traverse(o=>{if(o.name===target)found.push(o);});if(found.length!==1||found[0].isMesh)fail('Missing or ambiguous rigid animation anchor '+target);animated.set(found[0],target);}
  const groups=new Map();const seenMeshNames=new Set();
  for(const m of meshes(root)){
   const g=m.geometry,mat=m.material;
   if(!m.name||seenMeshNames.has(m.name)||m.isSkinnedMesh||m.isInstancedMesh||m.children.length||m.morphTargetInfluences?.length||Object.keys(g?.morphAttributes||{}).length||!m.visible)fail('Not a unique rigid static leaf '+m.name);seenMeshNames.add(m.name);
   if(!g?.index||g.index.count%3||g.groups.length||g.drawRange.start!==0||g.drawRange.count!==Infinity||Object.keys(g.attributes).sort().join(',')!=='normal,position,uv')fail('Unexpected attribute layout/draw range '+m.name);
   for(const [key,itemSize] of [['position',3],['normal',3],['uv',2]]){const a=g.attributes[key];if(a.itemSize!==itemSize||a.normalized||a.isInterleavedBufferAttribute||!(a.array instanceof Float32Array)||a.count!==g.attributes.position.count)fail('Unexpected vertex representation '+m.name);}
   if(!mat?.isMeshStandardMaterial||Array.isArray(mat)||mat.transparent||mat.opacity!==1||mat.alphaTest!==0||mat.isShaderMaterial||mat.vertexColors||mat.displacementMap)fail('Unsupported material '+mat?.name);
   if(m.customDepthMaterial||m.customDistanceMaterial||m.renderOrder!==0||m.layers.mask!==1)fail('Unsupported draw state '+m.name);
   let anchor=m.parent;while(anchor&&!animated.has(anchor))anchor=anchor.parent;if(!anchor)fail('Unbound mesh '+m.name);
   const key=animated.get(anchor)+'|'+mat.name;let group=groups.get(key);if(!group){group={key,anchor,material:mat,items:[]};groups.set(key,group);}if(mat!==group.material)fail('Not shared identical material '+key);
   // No reflection or degenerate transforms; leave original untouched on mismatch,
   // instead of trying to guess mirrored winding/tangent conventions.
   const relative=new THREE.Matrix4().copy(anchor.matrixWorld).invert().multiply(m.matrixWorld);
   if(!relative.elements.every(Number.isFinite)||!(relative.determinant()>1e-12))fail('Mirrored/degenerate/non-finite transform '+m.name);
   group.items.push({node:m,relative});
  }
  if(groups.size!==8||Object.entries(EXPECTED_GROUPS).some(([k,v])=>groups.get(k)?.items.length!==v))fail('Unexpected rigid group structure');
  // Validate everything before mutating even the clone.
  stage='merge';const replacements=[],mapping=[];let sourceTriangles=0,mergedTriangles=0,sourceVertices=0,mergedVertices=0;
  for(const group of groups.values()){
   let vOffset=0,iOffset=0;const geos=[];
   // Even a one-part group is retained unmodified rather than resampling its pose.
   if(group.items.length===1){const m=group.items[0].node;sourceTriangles+=m.geometry.index.count/3;mergedTriangles+=m.geometry.index.count/3;sourceVertices+=m.geometry.attributes.position.count;mergedVertices+=m.geometry.attributes.position.count;mapping.push({key:group.key,mesh:m.name,parts:[{source:m.name,voff:0,ioff:0,vertices:m.geometry.attributes.position.count,indices:m.geometry.index.count}]});continue;}
   const parts=[];
   for(const {node,relative} of group.items){const g=node.geometry.clone();owned.push(g);g.applyMatrix4(relative);geos.push(g);parts.push({source:node.name,voff:vOffset,ioff:iOffset,vertices:g.attributes.position.count,indices:g.index.count});vOffset+=g.attributes.position.count;iOffset+=g.index.count;}
   const combined=mergeGeometries(geos,false);if(!combined)fail('mergeGeometries rejected '+group.key);owned.push(combined);
   if(combined.attributes.position.count!==vOffset||combined.index.count!==iOffset||combined.groups.length)fail('Merged topology mismatch '+group.key);
   combined.computeBoundingBox();combined.computeBoundingSphere();if(!Number.isFinite(combined.boundingSphere.radius))fail('Invalid merged bounds '+group.key);
   const named='RigidDoor_'+group.key.replace(/[^A-Za-z0-9_]/g,'_');const m=new THREE.Mesh(combined,group.material);m.name=named;m.castShadow=group.items[0].node.castShadow;m.receiveShadow=group.items[0].node.receiveShadow;m.frustumCulled=true;
   if(group.items.some(({node})=>node.castShadow!==m.castShadow||node.receiveShadow!==m.receiveShadow||!node.frustumCulled))fail('Incompatible shadow/culling flags '+group.key);
   replacements.push({group,m});mapping.push({key:group.key,mesh:named,parts});sourceTriangles+=iOffset/3;mergedTriangles+=combined.index.count/3;sourceVertices+=vOffset;mergedVertices+=combined.attributes.position.count;
   for(const g of geos)g.dispose();
  }
  if(sourceTriangles!==17428||sourceTriangles!==mergedTriangles||sourceVertices!==mergedVertices)fail('Unexpected total topology');
  for(const {group,m} of replacements){for(const {node} of group.items)node.removeFromParent();group.anchor.add(m);}
  root.updateMatrixWorld(true);if(meshes(root).length!==8||!clip.tracks.every(t=>THREE.PropertyBinding.findNode(root,THREE.PropertyBinding.parseTrackName(t.name).nodeName)))fail('Animation binding or final mesh count changed');
  return {gltf:{...gltf,scene:root},merged:true,report:{sourceMeshes:89,mergedMeshes:8,sourceTriangles,mergedTriangles,sourceVertices,mergedVertices,mapping,groups:[...groups].map(([key,val])=>({key,count:val.items.length}))}};
 }catch(e){for(const g of owned)g.dispose();return {gltf:original,merged:false,reason:stage+': '+e.message};}
}
