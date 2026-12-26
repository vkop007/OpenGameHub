import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {readFileSync} from "node:fs";
import {bendFirNormals,installFirCanopyNormals,FIR_NORMAL_ATTRIBUTE,FIR_DIRECT_GAIN} from "../src/fir-lighting.js";

test("canopy attribute is finite, unit length and distinct without touching stock shadow normals or geometry", () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute([.1,.5,.1,.1,.5,-.1,.3,.4,.1,.3,.4,-.1],3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1],2));
  geometry.setIndex([0,1,2,1,3,2]);geometry.computeVertexNormals();
  const before = Object.fromEntries(Object.entries(geometry.attributes).map(([k,v])=>[k,[v,Buffer.from(v.array.buffer.slice(0))]]));
  const index = geometry.index;
  assert.equal(bendFirNormals(geometry),geometry);
  for(const [k,[a,bytes]] of Object.entries(before)){
    assert.equal(geometry.getAttribute(k),a);
    assert.deepEqual(Buffer.from(a.array.buffer),bytes);
  }
  assert.equal(geometry.index,index);
  const canopy=geometry.getAttribute(FIR_NORMAL_ATTRIBUTE),stock=geometry.getAttribute("normal");
  assert.notEqual(canopy,stock);
  assert.equal(canopy.count,stock.count);
  assert.equal(canopy.array.byteLength,stock.array.byteLength);
  for(let i=0;i<canopy.count;i++){
    const n=new THREE.Vector3().fromBufferAttribute(canopy,i);
    assert.ok(Number.isFinite(n.length())&&Math.abs(n.length()-1)<1e-6);
    assert.ok(n.y>0);
  }
  assert.notDeepEqual(canopy.array,stock.array);
});

test("stock standard shader retains shadow normal and cutout pipeline while changing only canopy lighting",()=>{
  assert.equal(THREE.REVISION,"187");
  const map=new THREE.Texture();
  const material=new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,roughness:.93,metalness:0,alphaTest:.28,alphaToCoverage:true});
  material.shadowSide=THREE.DoubleSide;
  const properties = [material.map,material.side,material.shadowSide,material.alphaTest,material.alphaToCoverage,material.roughness,material.metalness];
  assert.equal(installFirCanopyNormals(material),material);
  assert.deepEqual([material.map,material.side,material.shadowSide,material.alphaTest,material.alphaToCoverage,material.roughness,material.metalness],properties);
  const stock=THREE.ShaderLib.standard;
  const shader={vertexShader:stock.vertexShader,fragmentShader:stock.fragmentShader};
  material.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.includes("attribute vec3 "+FIR_NORMAL_ATTRIBUTE));
  assert.ok(shader.vertexShader.includes("frostFirNormal = normalMatrix * frostFirNormal"));
  assert.ok(shader.vertexShader.includes("vNormal = normalize( frostFirNormal )"));
  assert.ok(shader.vertexShader.includes("#include <defaultnormal_vertex>"));
  assert.ok(shader.vertexShader.includes("#include <shadowmap_vertex>"));
  assert.ok(THREE.ShaderChunk.shadowmap_vertex.includes("transformedNormal"));
  assert.equal(shader.vertexShader.includes("vNormal = normalize( transformedNormal );"),false);
  assert.equal(shader.fragmentShader.includes("normal *= faceDirection;"),false);
  assert.ok(shader.fragmentShader.includes("vec3 irradiance = dotNL * directLight.color * 0.60;"));
  for(const chunk of ["map_fragment","alphatest_fragment","lights_fragment_begin","shadowmap_pars_fragment"]){
    assert.ok(shader.fragmentShader.includes("#include <"+chunk+">"));
  }
  assert.ok(shader.fragmentShader.includes(THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;","/* Fir canopy lighting uses the same outward normal on both card faces. */")));
  assert.ok(shader.fragmentShader.includes(THREE.ShaderChunk.lights_physical_pars_fragment.replace("vec3 irradiance = dotNL * directLight.color;","vec3 irradiance = dotNL * directLight.color * 0.60;")));
  assert.equal(shader.fragmentShader.match(/texture\s*\(/g)?.length??0,stock.fragmentShader.match(/texture\s*\(/g)?.length??0);
  assert.equal(FIR_DIRECT_GAIN,.60);
  assert.notEqual(material.customProgramCacheKey(),new THREE.MeshStandardMaterial().customProgramCacheKey());
  const world=readFileSync(new URL("../src/world.js",import.meta.url),"utf8");
  assert.equal((world.match(/installFirCanopyNormals\(treeMat\)/g)||[]).length,1);
  assert.equal((world.match(/return bendFirNormals\(geo\)/g)||[]).length,1);
});

test("reject incompatible material paths and unexpected Three shader shape",()=>{
  assert.throws(()=>installFirCanopyNormals(new THREE.MeshStandardMaterial()));
  const m=new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
  installFirCanopyNormals(m);
  assert.throws(()=>m.onBeforeCompile({vertexShader:"",fragmentShader:""}),/no longer matches/);
  assert.throws(()=>bendFirNormals(new THREE.BufferGeometry()));
});
