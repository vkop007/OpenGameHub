import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Seascape, lavaField } from '../src/game/seascape.ts';
import { LEVELS } from '../src/game/levels.ts';

test('lava texture deterministic, sparse molten channels and finite mineral data',()=>{
  const size=96;
  const data=lavaField(size,9);
  assert.deepEqual(data,lavaField(size,9));
  assert.equal(data.length,size*size*4);
  let molten=0,crust=0,edgeError=0,internalError=0;
  for(let i=0;i<data.length;i+=4){
    if(data[i]>140)molten++;
    if(data[i]<40)crust++;
    assert.equal(data[i+3],255);
  }
  assert.ok(molten>size*size*.025&&molten<size*size*.45,{molten});
  assert.ok(crust>size*size*.40,{crust});
  // Texture tiles periodic domain. Seam edge difference is comparable to
  // ordinary adjacent texels (not an abrupt non-periodic sampling boundary).
  for(let y=0;y<size;y++){
    edgeError+=Math.abs(data[y*size*4]-data[(y*size+size-1)*4]);
    for(let x=1;x<size;x++)internalError+=Math.abs(data[(y*size+x)*4]-data[(y*size+x-1)*4]);
  }
  assert.ok(edgeError/size<1.8*internalError/(size*(size-1)));
});

test('sea material preserves a single opaque receiving surface and distinct world programs',()=>{
  const sea=new Seascape();
  const env=new THREE.Texture(), material=sea.mesh.material;
  sea.apply(LEVELS[0].theme,'cove',env);
  assert.equal(sea.mesh.material,material);
  assert.equal(material.ior,1.333);assert.equal(material.transparent,false);
  assert.equal(material.envMap,env);assert.equal(sea.mesh.receiveShadow,true);
  const program={uniforms:{},vertexShader:'#define STANDARD\n#include <worldpos_vertex>', fragmentShader:'#define STANDARD\n#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'};
  material.onBeforeCompile(program,{});
  assert.ok(program.vertexShader.includes('tcSeaWorld ='));
  assert.ok(program.vertexShader.startsWith('varying vec3 tcSeaWorld;\n#define STANDARD'));
  assert.ok(program.fragmentShader.startsWith('varying vec3 tcSeaWorld;\n#define STANDARD'));
  assert.ok(program.fragmentShader.includes('fwidth(phase)'));
  assert.equal(program.uniforms.tcSeaDetail.value,1);
  sea.setQuality(2);assert.equal(program.uniforms.tcSeaDetail.value,0);
  sea.setQuality(0);assert.equal(program.uniforms.tcSeaDetail.value,1);
  sea.apply(LEVELS[1].theme,'frost',env);
  assert.equal(sea.mesh.material,material);
  sea.apply(LEVELS[2].theme,'forge',env);
  assert.notEqual(sea.mesh.material,material);
  assert.notEqual(sea.mesh.material.customProgramCacheKey(),material.customProgramCacheKey());
  assert.equal(sea.mesh.material.transparent,false);
  sea.apply(LEVELS[0].theme,'cove',env);
  assert.equal(sea.mesh.material,material);
  const coast=sea.coast(16,5);
  assert.ok(coast.material.transparent && !coast.material.depthWrite);
  assert.equal(coast.geometry.attributes.position.count,162);
  coast.geometry.dispose();sea.dispose();env.dispose();
});
