import * as THREE from "three";
import {bendFirNormals,installFirCanopyNormals} from "./fir-lighting.js";
import { gridHeightSampler, makeSurfaceProjector } from "./surface-projection.js";
import { createSnowTracks } from "./snow-tracks.js";
import {loadMeasuredRelief,routeDistanceForRelief,reliefBlend,PRESERVE_RADIUS,BLEND_END} from "./measured-terrain.js";
import {createRoadWeather,loadGeologyNormal} from "./surface-detail.js";
import {createRescueInteraction} from "./rescue-interaction.js";
import {CREW_SCOUT} from "./crew-scout.js";
import {createStationLighting,createRoofSnowGeometry} from "./nightfall.js";
import {buildRescueWayfinding,loadingOpeningsStats,loadingPlowOpening} from "./rescue-wayfinding.js";
import {loadPremiumAssets,getScannedLods,snowCoatedStone,staticProp,detailMesh,chooseHeroRocks,createDetailController,mergeLocalStatic,instanceLocalProps,createHiker} from "./premium-scenery.js";
import {loadWorldAssets,terrainMaterial,roadMaterial,pbr} from "./world-materials.js";
import {batchStaticScenery,treeTier,distanceToHorizontalBounds} from "./scenery-optimization.js";
import {createContactField,stampNatureContacts,stampStaticContacts} from "./contact-field.js";

/**
 * FROSTLINE: Alpine Rescue
 * A deterministic, procedural alpine valley. Geometry and textures are
 * generated locally; the same height function drives terrain and handling.
 */
const ROAD_HALF = 7.3;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function rng(seed = 6183) {
  let n = seed >>> 0;
  return () => {
    n = (1664525 * n + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
function hash(x, z) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), u), lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v);
}
function fbm(x, z) {
  return noise(x, z) * 0.56 + noise(x * 2.03 + 19.8, z * 2.03 - 42) * 0.28 +
    noise(x * 4.1 - 31, z * 4.1 + 17.9) * 0.11 + noise(x * 8.3 + 4, z * 8.3 - 11) * 0.05;
}
function roadHeight(x, z) {
  return 14 + z * 0.016 + Math.sin(z * 0.0043) * 3.8
    + Math.sin(z * 0.009 + x * 0.004) * 2.0 + Math.sin(x * 0.013) * 1.15;
}
// Broad low flanks, nearby rugged peaks, and a second set of taller summits
// behind them. The uneven elliptical footprints generate real skyline relief.
const PEAKS = [
  [-445, -180, 275, 350, 530, 1.1], [420, -100, 310, 355, 490, 1.2],
  [-555, 280, 480, 380, 490, 0.85], [518, 380, 410, 380, 510, 1.15],
  [-680, 750, 700, 462, 490, 0.95], [655, 820, 565, 550, 560, 1.0],
  [-490, 1220, 510, 360, 450, 0.85], [515, 1330, 460, 360, 490, 1.1],
  [-700, 1740, 670, 510, 550, 0.85], [610, 1840, 590, 500, 600, 1.0],
  [-1120, 1050, 880, 750, 750, 0.83], [1180, 730, 860, 730, 760, 0.85],
  [-1170, 2270, 1110, 780, 800, 0.84], [-520, 2470, 880, 660, 800, 0.9],
  [50, 2780, 1250, 730, 910, 0.86], [760, 2540, 1070, 660, 820, 0.8],
  [1250, 2080, 950, 770, 790, 1.0], [-1500, -90, 850, 760, 1100, 0.95],
  [1330, -310, 770, 720, 1010, 0.9]
];
function naturalHeight(x, z) {
  const base = roadHeight(x, z);
  const rolling = (fbm(x * 0.012, z * 0.012) - 0.5) * 23 + Math.sin(x * 0.023 + z * 0.007) * 4;
  let m = 0, second = 0;
  for (let j = 0; j < PEAKS.length; j++) {
    const [cx, cz, h, sx, sz, p] = PEAKS[j];
    const nx = (x - cx) / sx, nz = (z - cz) / sz;
    const d2 = nx * nx + nz * nz;
    if (d2 >= 1.5) continue;
    const shift = (noise(x * 0.009 + j * 19, z * 0.009 - j * 5) - 0.5) * 0.1;
    const dist = Math.max(0, Math.sqrt(d2) + shift);
    const v = h * Math.pow(Math.max(0, 1 - dist), p);
    if (v > m) { second = m; m = v; } else if (v > second) second = v;
  }
  // Ridged microrelief is stronger on high mountain faces.
  const n = fbm(x * 0.017, z * 0.017);
  const ridge = 1 - Math.abs(2 * n - 1);
  const carve = Math.abs(2*noise(x*.013 + z*.006,z*.011 - x*.004)-1);
  const erosion=(carve-.46)*Math.min(65,m*.16);
  const relief = (ridge - 0.56) * Math.min(94, m * 0.17) + erosion
    + (noise(x * 0.026, z * 0.026) - 0.5) * Math.min(20, m * 0.045);
  return base + rolling + m + second * 0.14 + relief;
}

export function buildRoad(measuredRelief=null) {
  const points = [
    [0, 0], [0, 75], [8, 140], [68, 235], [126, 335], [94, 425],
    [-18, 515], [-125, 610], [-149, 738], [-54, 835], [79, 931],
    [159, 1037], [122, 1160], [-25, 1280], [-153, 1390], [-113, 1495],
    [-26, 1603], [0, 1670]
  ].map(([x, z]) => new THREE.Vector3(x, roadHeight(x, z), z));
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
  const length = curve.getLength();
  const samples = Math.ceil(length / 5.5);
  const route = curve.getSpacedPoints(samples);
  const distances = [0];
  for (let i = 0; i < route.length; i++) {
    route[i].y = roadHeight(route[i].x, route[i].z);
    if (i) distances.push(distances[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
  }
  const cells = new Map();
  const cellSize = 110, halo = 150;
  function cell(x, z) { return `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`; }
  for (let i = 0; i < route.length - 1; ++i) {
    const a = route[i], b = route[i + 1];
    for (let cx = Math.floor((Math.min(a.x, b.x) - halo) / cellSize); cx <= Math.floor((Math.max(a.x, b.x) + halo) / cellSize); cx++)
      for (let cz = Math.floor((Math.min(a.z, b.z) - halo) / cellSize); cz <= Math.floor((Math.max(a.z, b.z) + halo) / cellSize); cz++) {
        const key = `${cx},${cz}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(i);
      }
  }
  function nearest(x, z) {
    let best = Infinity, height = roadHeight(x, z), progress = 0;
    const list = cells.get(cell(x, z));
    if (!list) return { distance: 400, height, progress };
    for (const i of list) {
      const a = route[i], b = route[i + 1], dx = b.x - a.x, dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      const d2 = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
      if (d2 < best) {
        best = d2;
        height = lerp(a.y, b.y, t);
        progress = lerp(distances[i], distances[i + 1], t);
      }
    }
    return { distance: Math.sqrt(best), height, progress };
  }
  // The course and its flat/drivable shoulders are authored gameplay data.
  // Configure measured geology against this exact unchanged route, then
  // protect a >135m radius around every centerline segment (recovery occurs
  // well inside it). Only the scenic distant hillsides/silhouette transition.
  measuredRelief?.configureRoute(route);
  const minRouteX=Math.min(...route.map(p=>p.x)),maxRouteX=Math.max(...route.map(p=>p.x));
  function originalHeight(n,x,z){const blend=smooth(ROAD_HALF+3.6,110,n.distance);return lerp(n.height,naturalHeight(x,z),blend);}
  function heightAt(x, z) {
    const n = nearest(x, z);
    if (n.distance < ROAD_HALF + 3.6) return n.height;
    if(!measuredRelief||n.distance<=PRESERVE_RADIUS)return originalHeight(n,x,z);
    // Skip expensive route-segment work where the horizontal bounds prove
    // the point is already outside the blend. For the transition region use
    // true truncated closest distance, never nearest()'s 400m sentinel.
    const distance=x<minRouteX-BLEND_END||x>maxRouteX+BLEND_END?BLEND_END:routeDistanceForRelief(route,x,z);
    const weight=reliefBlend(distance);
    if(weight<=0)return originalHeight(n,x,z);
    const measured=measuredRelief.reliefHeight(x,z,roadHeight(x,z));
    if(weight>=1)return measured;
    return lerp(originalHeight(n,x,z),measured,weight);
  }
  // Guarantee the start is truly forward-facing for the rover.
  route[0].x = 0; route[0].z = 0; route[0].y = heightAt(0, 0);
  const checkpointIndices = [0.16, 0.33, 0.50, 0.66, 0.83, 1].map(f => Math.round((route.length - 1) * f));
  const checkpoints = checkpointIndices.map(i => route[i].clone());
  function frame(i) {
    const before = route[Math.max(0, i - 1)], after = route[Math.min(route.length - 1, i + 1)];
    const tx = after.x - before.x, tz = after.z - before.z, d = Math.hypot(tx, tz) || 1;
    return { tx: tx / d, tz: tz / d, nx: tz / d, nz: -tx / d, angle: Math.atan2(tx, tz) };
  }
  function originalHeightAt(x,z){const n=nearest(x,z);return n.distance<ROAD_HALF+3.6?n.height:originalHeight(n,x,z);}
  return { route, distances, checkpointIndices, checkpoints, nearest, heightAt, originalHeightAt, measured:!!measuredRelief, frame };
}

function makeTexture(w, h, fn, color = true) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * 4, a = fn(x, y, w, h);
    data[p] = clamp(a[0], 0, 255); data[p + 1] = clamp(a[1], 0, 255);
    data[p + 2] = clamp(a[2], 0, 255); data[p + 3] = a[3] ?? 255;
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true; t.anisotropy = 4;
  return t;
}

function buildTerrain(scene, road, maps, contactField, geology=null) {
  // Dense meshes inside the broad playing valley, coarse vertices further
  // away. Non-uniform spacing avoids cracks and separate LOD patches.
  function axis(start, low, high, end, inner, outer) {
    const values = [start];
    while (values.at(-1) < low) values.push(Math.min(low, values.at(-1) + outer));
    while (values.at(-1) < high) values.push(Math.min(high, values.at(-1) + inner));
    while (values.at(-1) < end) values.push(Math.min(end, values.at(-1) + outer));
    return values;
  }
  const xs = axis(-1900,-320,320,1900,5.0,22);
  const zs = axis(-1300,-160,1860,3680,6.0,22);
  const cols = xs.length, rows = zs.length;
  const count = cols * rows;
  const pos = new Float32Array(count * 3), colors = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const indices = new Uint32Array((rows - 1) * (cols - 1) * 6);
  const yvals = new Float32Array(count);
  let ip = 0, p = 0;
  for (const z of zs) for (const x of xs) {
    const y = road.heightAt(x, z);
    pos[p * 3] = x; pos[p * 3 + 1] = y; pos[p * 3 + 2] = z;
    uv[p * 2] = x / 13; uv[p * 2 + 1] = z / 13;
    yvals[p++] = y;
  }
  const snow = new THREE.Color("#dce7ef"), ice = new THREE.Color("#b2c8d6"),
    rock = new THREE.Color("#52616b"), cliff = new THREE.Color("#33414c"), dark = new THREE.Color("#8398a7");
  const temp = new THREE.Color();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, x = xs[i], z = zs[j], y = yvals[k];
    const il = Math.max(0, i - 1), ir = Math.min(cols - 1, i + 1), jb = Math.max(0, j - 1), jf = Math.min(rows - 1, j + 1);
    const sx = (yvals[j * cols + ir] - yvals[j * cols + il]) / (xs[ir] - xs[il] || 1);
    const sz = (yvals[jf * cols + i] - yvals[jb * cols + i]) / (zs[jf] - zs[jb] || 1);
    const slope = Math.hypot(sx, sz);
    const n = fbm(x * 0.047, z * 0.047);
    const steep = smooth(0.58, 1.43, slope + (n - 0.5) * 0.54);
    const strata = noise(x*.13 + y*.018,z*.046 - y*.015);
    const rocky = Math.max(steep, smooth(0.59, 0.80, n*.72+strata*.28) * smooth(90, 350, y) * 0.65);
    temp.copy(snow).lerp(ice, smooth(0.37, 0.68, n) * 0.42);
    temp.lerp(rock, rocky * 0.86);
    temp.lerp(cliff, smooth(1.1, 2.5, slope) * 0.50);
    const lee = smooth(0.0, 0.75, -sx + sz * 0.14) * 0.08;
    temp.lerp(dark, lee);
    temp.multiplyScalar(0.91 + n * 0.13);
    colors[k * 3] = temp.r; colors[k * 3 + 1] = temp.g; colors[k * 3 + 2] = temp.b;
    if (i < cols - 1 && j < rows - 1) {
      const a = k, b = k + 1, c = k + cols, d = c + 1;
      indices[ip++] = a; indices[ip++] = c; indices[ip++] = b;
      indices[ip++] = b; indices[ip++] = c; indices[ip++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1)); geo.computeVertexNormals();
  const mat = terrainMaterial(maps,contactField,geology);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "Alpine valley and mountain range"; mesh.receiveShadow = true;
  scene.add(mesh);
  return gridHeightSampler(xs,zs,yvals);
}

function ribbon(road, offsets, yLift, colors, mat, uvScale = 1) {
  const n = road.route.length, m = offsets.length;
  const pos = [], uv = [], col = [], indices = [];
  for (let i = 0; i < n; i++) {
    const p = road.route[i], f = road.frame(i);
    for (let j = 0; j < m; j++) {
      const off = offsets[j], x = p.x + f.nx * off, z = p.z + f.nz * off;
      pos.push(x, road.heightAt(x, z) + (typeof yLift === "function" ? yLift(i, j, x, z) : yLift), z);
      uv.push((off - offsets[0]) / (offsets.at(-1) - offsets[0]), road.distances[i] / uvScale);
      if (colors) {
        const c = colors[j];
        col.push(c.r, c.g, c.b);
      }
      if (i < n - 1 && j < m - 1) {
        const a = i * m + j, b = a + 1, c = a + m, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (colors) geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true;
  return mesh;
}

function buildTrack(scene, road,maps,weather=null,wayfindingArt=true,wayfindingComparison=false) {
  const roadMat = roadMaterial(maps,weather);
  const track = ribbon(road, [-ROAD_HALF, -5.2, -2, 0, 2, 5.2, ROAD_HALF], 0.12, null, roadMat, 13);
  track.name = "Winter highway";
  scene.add(track);
  const surfaces=[track],comparisonBanks=[];
  const bankMat = pbr(maps,"snow_02","#ffffff",1,2,{side:THREE.DoubleSide,normalScale:new THREE.Vector2(.48,.48)});
  const bankColors = ["#bbcbd6", "#ecf3f8", "#d8e6ed", "#cadce7"].map(c => new THREE.Color(c));
  for (const side of [-1, 1]) {
    const offsets = [7.2, 8.05, 9.35, 11.5].map(x => x * side);
    if (side < 0) offsets.reverse();
    const shades = side < 0 ? [...bankColors].reverse() : bankColors;
    const makeBank=clear=>ribbon(road, offsets, (i, j) => {
      const q = side < 0 ? 3 - j : j;
      const base=[0.12, 0.22 + noise(i * 0.48, side * 31) * 0.64, 0.13 + noise(i * .70, side * 77) * .40, 0.035][q];
      const opening=clear?loadingPlowOpening(road,i,side):0;
      return lerp(base,[.12,.13,.075,.035][q],opening);
    }, shades, bankMat, 10);
    const bank=makeBank(wayfindingArt);bank.name = "Drifted plow bank";
    scene.add(bank); surfaces.push(bank);
    if(wayfindingComparison&&wayfindingArt){const legacy=makeBank(false);legacy.name="Baseline plow bank / comparison only";legacy.visible=false;scene.add(legacy);comparisonBanks.push({bank,legacy});}
  }
  surfaces.comparisonBanks=comparisonBanks;return surfaces;
}

function instanced(scene, geometry, material, objects, shadow = true) {
  if (!objects.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, objects.length);
  const obj = new THREE.Object3D();
  const col = new THREE.Color();
  objects.forEach((o, i) => {
    obj.position.set(o.x, o.y, o.z);
    obj.rotation.set(o.rx || 0, o.angle || 0, o.rz || 0);
    obj.scale.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1); obj.updateMatrix();
    mesh.setMatrixAt(i, obj.matrix);
    if (o.color) mesh.setColorAt(i, col.set(o.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

// Tree branch geometry consists of tapered, scalloped radial tiers rather than
// identical traffic-cone solids. Snow rests on the top surface of each tier.
function evergreenGeometry(distant = false, variant=0, ultra=false) {
  // Real scanned fir-twig textures are alpha cutout foliage: layers of
  // individual radial branch fans with irregular tips, sag and snow masks.
  // Far trees reduce card density while retaining the actual needle outline.
  const pos=[], uv=[],idx=[];
  const layers=ultra?4:distant?6:10, branches=ultra?5:distant?6:9;
  const seed=variant*213;
  function card(a, y, len, tilt, snow, type, root=0.012, width=1.04) {
    const dx=Math.sin(a),dz=Math.cos(a),nx=Math.cos(a),nz=-Math.sin(a);
    const sideX=nx*Math.cos(tilt), sideY=Math.sin(tilt), sideZ=nz*Math.cos(tilt);
    const half=len*width*.5, tip=root+len, start=pos.length/3;
    const yTip=y-len*(.15+hash(seed+Math.round(a*120),Math.round(y*1000))*.20);
    pos.push(dx*root-sideX*half,y-sideY*half,dz*root-sideZ*half);
    pos.push(dx*root+sideX*half,y+sideY*half,dz*root+sideZ*half);
    pos.push(dx*tip-sideX*half,yTip-sideY*half,dz*tip-sideZ*half);
    pos.push(dx*tip+sideX*half,yTip+sideY*half,dz*tip+sideZ*half);
    const u0=(snow?.5:0)+.008,u1=(snow?1:.5)-.008;
    const v0=(type?0:.5)+.008,v1=(type?.5:1)-.008;
    uv.push(u0,v0,u1,v0,u0,v1,u1,v1);
    idx.push(start,start+1,start+2,start+1,start+3,start+2);
  }
  for(let layer=0;layer<layers;layer++) {
    const t=layer/layers, y=.12+.82*t;
    for(let b=0;b<branches;b++){
      const k=layer*61+b*13+seed, a=b/branches*TAU+layer*1.47+(hash(k,74)-.5)*.72;
      const yy=y+(hash(k,12)-.5)*.055;
      const length=(.245*Math.pow(1-t,.79)+.012)*(.87+hash(k,65)*.40);
      const snow=hash(k,98)>.37;
      card(a,yy,length,(hash(k,18)-.5)*.58,snow,b%2===0);
      if(!ultra && (!distant || b%2===0)) card(a+.08,yy+.007,length*.91,(b%2===0?1:-1)*(.77+hash(k,22)*.45),snow && hash(k,45)>.24,b%2!==0,.03,1.0);
      if(!distant && b%3===0)card(a-.22,yy-.022,length*.78,-.65,snow,b%2===0,.028,.78);
    }
  }
  // Slender upright leader and tapering upper needle cluster.
  for(let a=0;a<TAU;a+=Math.PI/2){
    const start=pos.length/3,bx=Math.sin(a)*.039,bz=Math.cos(a)*.039;
    pos.push(-bx,.82,-bz,bx,.82,bz,-bx*.48,1.048,-bz*.48,bx*.48,1.048,bz*.48);
    uv.push(.008,.508,.492,.508,.008,.992,.492,.992);
    idx.push(start,start+1,start+2,start+1,start+3,start+2);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
  return bendFirNormals(geo);
}
function buildNature(scene, road,maps,contactField,scannedBoulder=null) {
  const random = rng(46871), pine = [], trunks = [], rock = [];
  const treePalette = ["#d5dfd5", "#e7ece3", "#c2d0c5", "#ebeee5", "#ccd8cd"];

  // Scatter in groves, with a falloff up the exposed mountain faces.
  let placed = 0;
  for (let j = 0; j < 18000 && placed < 1800; j++) {
    const x = (random() - 0.5) * 1040, z = -130 + random() * 1990;
    const d = road.nearest(x, z).distance;
    if (d < 16 || d > 340 || (z < 95 && d < 42) || (z > 1600 && d < 46)) continue;
    // Keep the authored deterministic scatter and RNG progression exactly
    // as in the original landscape. Measured distant geology can remove
    // implausible trees above its treeline but never reseed close scenery.
    const baselineY=road.originalHeightAt(x,z), baselineH=road.originalHeightAt(x+2,z+2),slope=Math.abs(baselineH-baselineY)/2.82;
    if(slope>.65||baselineY>210)continue;
    const grove=fbm(x*.016+100,z*.016+100);
    if(random()>.12+smooth(.31,.64,grove)*.86)continue;
    const size=7+Math.pow(random(),.9)*14.7;
    const y=road.measured&&d>PRESERVE_RADIUS?road.heightAt(x,z):baselineY;
    const tree={x,y,z,angle:random()*TAU,sx:size*(.85+random()*.3),sy:size,sz:size,distance:d,color:treePalette[Math.floor(random()*treePalette.length)]};
    const trunk={x,y:y+size*.44,z,sx:size*.014,sy:size*.88,sz:size*.014,angle:random()*TAU};
    placed++;
    if(road.measured&&d>PRESERVE_RADIUS&&(y>245||Math.abs(road.heightAt(x+2,z+2)-y)/2.82>.77))continue;
    pine.push(tree);trunks.push(trunk);
  }
  // A handful of curated tall trees near the departure create a natural
  // close forest edge and provide scale against the patrol buildings.
  for(let i=9;i<65;i+=5){
    const p=road.route[i],f=road.frame(i);
    for(const side of [-1,1]){
      const d=side*(18+random()*17),x=p.x+f.nx*d,z=p.z+f.nz*d,y=road.heightAt(x,z);
      const size=9+random()*9;
      pine.push({x,y,z,angle:random()*TAU,sx:size*(.86+random()*.27),sy:size,sz:size,distance:Math.abs(d),color:treePalette[Math.floor(random()*treePalette.length)]});
      trunks.push({x,y:y+size*.44,z,sx:size*.015,sy:size*.88,sz:size*.015,angle:random()*TAU});
    }
  }
  const trunkMat=pbr(maps,"pine_bark","#c0b4a2",1,4,{normalScale:new THREE.Vector2(.62,.62)});
  // True two-dimensional spatial cells improve camera frustum culling.
  // Foliage LOD is measured from the actual camera to the cell bounds, rather
  // than spending near-road detail along the entire 2.15 km course.
  function bins(objects, cellX=420, cellZ=210) {
    const result=new Map();
    for(const o of objects){
      const key=Math.floor(o.x/cellX)+"/"+Math.floor(o.z/cellZ);
      if(!result.has(key))result.set(key,[]);
      result.get(key).push(o);
    }
    return result.values();
  }
  function chunks(objects,geo,mat,shadow,cellX=420,cellZ=210){
    const result=[];
    for(const group of bins(objects,cellX,cellZ)) {
      const mesh=instanced(scene,geo,mat,group,shadow);
      if(mesh)result.push(mesh);
    }
    return result;
  }
  const treeMat=new THREE.MeshStandardMaterial({map:maps.fir,color:"#ffffff",roughness:.93,metalness:0,side:THREE.DoubleSide,alphaTest:.28,alphaToCoverage:true});
  treeMat.shadowSide=THREE.DoubleSide;
  installFirCanopyNormals(treeMat);
  const trunkChunks=chunks(trunks,new THREE.CylinderGeometry(.43,1,1,8),trunkMat,false);
  const detail=pine.filter(p=>p.distance<82);
  const shaded=detail.filter(p=>p.distance<42), middle=detail.filter(p=>p.distance>=42);
  const far=pine.filter(p=>p.distance>=82);
  const geometry={
    near:evergreenGeometry(false,0),
    medium:evergreenGeometry(true,1),
    ultra:evergreenGeometry(true,1,true)
  };
  const foliage=[];
  function treeCells(objects,nearRoad,shadowEligible){
    // Each cell is one instanced mesh. Change the geometry reference, not the
    // instance matrices/textures: no second per-tree copy or runtime download.
    for(const group of bins(objects)){
      const tier=nearRoad?"near":"medium";
      const mesh=instanced(scene,geometry[tier],treeMat,group,shadowEligible);
      const bound={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity,minY:Infinity,maxY:-Infinity};
      for(const o of group){
        const radius=Math.max(o.sx??o.s??1,o.sz??o.s??1)*.40;
        bound.minX=Math.min(bound.minX,o.x-radius);bound.maxX=Math.max(bound.maxX,o.x+radius);
        bound.minZ=Math.min(bound.minZ,o.z-radius);bound.maxZ=Math.max(bound.maxZ,o.z+radius);
        bound.minY=Math.min(bound.minY,o.y-.2);bound.maxY=Math.max(bound.maxY,o.y+(o.sy??o.s??1)*1.12);
      }
      // A conservative cell bound covers all three geometry variants.
      const center=new THREE.Vector3((bound.minX+bound.maxX)*.5,(bound.minY+bound.maxY)*.5,(bound.minZ+bound.maxZ)*.5);
      mesh.boundingSphere=new THREE.Sphere(center,Math.hypot(bound.maxX-center.x,bound.maxY-center.y,bound.maxZ-center.z));
      foliage.push({mesh,bounds:bound,tier,nearRoad,shadowEligible,count:group.length});
    }
  }
  treeCells(shaded,true,true);treeCells(middle,true,false);treeCells(far,false,false);
  let lastX=Infinity,lastZ=Infinity,changes=0,quality="medium",premiumEnabled=true;
  function updateLod(cameraPosition,force=false){
    if(!cameraPosition||!Number.isFinite(cameraPosition.x)||!Number.isFinite(cameraPosition.z))return;
    if(!force&&Math.hypot(cameraPosition.x-lastX,cameraPosition.z-lastZ)<3.5)return;
    lastX=cameraPosition.x;lastZ=cameraPosition.z;
    for(const tile of foliage){
      const d=distanceToHorizontalBounds(tile.bounds,cameraPosition);
      const next=treeTier(tile.tier,d,tile.nearRoad,quality);
      if(next!==tile.tier){tile.mesh.geometry=geometry[next];tile.tier=next;changes++;}
      // The local shadow camera covers at most 54m around the rover; don't
      // submit distant forest cells to its depth pass.
      tile.mesh.castShadow=tile.shadowEligible&&d<125;
    }
    let membershipChanged=false;
    for(const tile of premiumRockTiles){
      const d=distanceToHorizontalBounds(tile.bounds,cameraPosition);
      let next='legacy';
      const mid=quality==='high'?175:quality==='medium'?125:62,hero=quality==='high'?70:quality==='medium'?45:0;
      if(premiumEnabled&&d<mid+(tile.tier!=='legacy'?12:0))next=hero>0&&d<hero+(tile.tier==='hero'?7:0)?'hero':'medium';
      if(tile.tier!==next){
        if((tile.tier==='legacy')!==(next==='legacy'))membershipChanged=true;
        tile.mesh.visible=next!=='legacy';
        if(next!=='legacy')tile.mesh.geometry=scannedBoulder[next];tile.tier=next;
      }
      tile.mesh.castShadow=next==='hero'&&quality!=='low'&&d<65;
    }
    if(membershipChanged)refreshLegacyRocks();
  }
  // Smaller snow-coated granite landmarks near the road and lower slopes.
  for (let k = 0; k < 850; k++) {
    const x = (random() - 0.5) * 900, z = random() * 1900 - 100;
    const d = road.nearest(x, z).distance;
    if (d < 13 || d > 230) continue;
    const baselineY=road.originalHeightAt(x,z);if(baselineY>270)continue;
    const s=.4+Math.pow(random(),1.75)*4.0,y=road.measured&&d>PRESERVE_RADIUS?road.heightAt(x,z):baselineY;
    const stone={x,y:y+s*.22,z,angle:random()*TAU,rx:(random()-.5)*.4,rz:(random()-.5)*.3,sx:s*(.85+random()),sy:s*(.65+random()*.55),sz:s*(.78+random()*.63),color:["#e3e8e8","#bdcbd4","#d2dce4"][Math.floor(random()*3)]};
    if(road.measured&&d>PRESERVE_RADIUS&&(y>355||Math.abs(road.heightAt(x+2,z+2)-y)/2.82>1.45))continue;
    rock.push(stone);
  }
  // Small weathered boulder clusters and wind-scoured outcrops break up
  // flat white shoulders. Keep everything beyond the drivable road envelope.
  for (let i = 5; i < road.route.length - 5; i += 8) {
    const p = road.route[i], f = road.frame(i);
    for (const side of [-1,1]) {
      if (random() < .26) continue;
      const offset = side * (13.5 + random() * 13);
      const x = p.x + f.nx * offset, z = p.z + f.nz * offset;
      for (let j=0; j<3; j++) {
        const px=x+(random()-.5)*4.4, pz=z+(random()-.5)*4.4;
        if (road.nearest(px,pz).distance < 12.4) continue;
        const y = road.heightAt(px,pz), size=.25+Math.pow(random(),1.5)*1.5;
        rock.push({x:px,y:y+size*.2,z:pz,angle:random()*TAU,rx:(random()-.5)*.5,rz:(random()-.5)*.35,sx:size*(1.0+random()*.7),sy:size*(.46+random()*.46),sz:size*(.74+random()*.65),color:"#c5d1d9"});
      }
    }
  }
  // Three deliberate launch outcrop silhouettes, placed outside the safe
  // road envelope. Their selected scan LODs are visible from the first drive;
  // never populate the drivable lane or add moving hazards.
  if(scannedBoulder)for(const item of [{i:7,side:-1,d:17.8,sx:2.1,sy:1.1,sz:1.55},{i:12,side:1,d:18.4,sx:1.8,sy:.93,sz:1.28},{i:17,side:-1,d:20.2,sx:1.65,sy:.78,sz:1.35}]){
    const p=road.route[item.i],f=road.frame(item.i),x=p.x+f.nx*item.side*item.d,z=p.z+f.nz*item.side*item.d;
    rock.push({x,z,y:road.heightAt(x,z)+item.sy*.18,sx:item.sx,sy:item.sy,sz:item.sz,angle:item.i*.71,rx:.08,rz:-.06,color:'#dee4e8',forcePremium:true});
  }
  stampNatureContacts(contactField,pine,rock);
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  const attrib = rockGeo.attributes.position, c = [];
  const stoneCol = new THREE.Color("#56646e"), snowyCol = new THREE.Color("#e0eaf0"), temp = new THREE.Color();
  for (let i = 0; i < attrib.count; i++) {
    const x = attrib.getX(i), y = attrib.getY(i), z = attrib.getZ(i);
    const scale = 0.8 + noise(x * 3.7 + 7, z * 3.7 - 4) * 0.38;
    attrib.setXYZ(i, x * scale, y * scale, z * scale);
    temp.copy(stoneCol).lerp(snowyCol, smooth(0.06, 0.50, y + (noise(x * 2.8, z * 2.8) - 0.5) * 0.38));
    c.push(temp.r, temp.g, temp.b);
  }
  rockGeo.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); rockGeo.computeVertexNormals();
  const stoneMat=pbr(maps,"rock_face_04","#ffffff",1,1,{vertexColors:true,normalScale:new THREE.Vector2(.8,.8)});
  stoneMat.onBeforeCompile=sh=>{
    sh.uniforms.rockSnow={value:maps.snow_02.map};
    sh.fragmentShader=sh.fragmentShader.replace("#include <common>","#include <common>\nuniform sampler2D rockSnow;")
      .replace("#include <map_fragment>",`float cap=smoothstep(.25,.72,vColor.r); diffuseColor.rgb*=mix(texture2D(map,vMapUv).rgb,texture2D(rockSnow,vMapUv).rgb,cap);`)
      .replace("#include <color_fragment>","");
  };
  stoneMat.customProgramCacheKey=()=>"frostline-rock-v2";
  const selected=scannedBoulder?chooseHeroRocks(rock,road):new Set(),premiumRockTiles=[],tileForRock=new Map();
  for(const r of rock)if(r.forcePremium)selected.add(r);
  // Keep the original 2D legacy tiles and all their instance transforms.
  // When a local scan activates, compact only that source tile's inactive
  // legacy instances; globally split legacy fallback would waste draw calls.
  const legacyRockTiles=[];
  for(const group of bins(rock,420,210)){
    const mesh=instanced(scene,rockGeo,stoneMat,group,false);
    legacyRockTiles.push({mesh,group,matrix:mesh.instanceMatrix.array.slice(),color:mesh.instanceColor?.array.slice()});
  }
  const rockChunks=legacyRockTiles.map(t=>t.mesh);
  for(const group of bins([...selected],110,125)){
    const mesh=instanced(scene,scannedBoulder.medium,scannedBoulder.material,group,false),bound={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity};
    for(const r of group){const radius=Math.max(r.sx,r.sz,r.sy)*1.45;bound.minX=Math.min(bound.minX,r.x-radius);bound.maxX=Math.max(bound.maxX,r.x+radius);bound.minZ=Math.min(bound.minZ,r.z-radius);bound.maxZ=Math.max(bound.maxZ,r.z+radius);}
    mesh.visible=false;const tile={mesh,bounds:bound,tier:'legacy',count:group.length};premiumRockTiles.push(tile);for(const r of group)tileForRock.set(r,tile);
  }
  function refreshLegacyRocks(){
    for(const t of legacyRockTiles){
      let count=0;
      for(let i=0;i<t.group.length;i++){
        const detail=tileForRock.get(t.group[i]);if(detail&&detail.tier!=='legacy')continue;
        t.mesh.instanceMatrix.array.set(t.matrix.subarray(i*16,i*16+16),count*16);
        if(t.color)t.mesh.instanceColor.array.set(t.color.subarray(i*3,i*3+3),count*3);
        count++;
      }
      t.mesh.count=count;t.mesh.visible=count>0;t.mesh.instanceMatrix.needsUpdate=true;if(t.mesh.instanceColor)t.mesh.instanceColor.needsUpdate=true;
    }
  }
  function stats(){
    const levels={near:0,medium:0,ultra:0},instances={near:0,medium:0,ultra:0};
    for(const tile of foliage){levels[tile.tier]++;instances[tile.tier]+=tile.count;}
    return {cells:foliage.length,levels,instances,changes,trunkCells:trunkChunks.length,rockCells:rockChunks.length+premiumRockTiles.filter(t=>t.tier!=="legacy").length,treeCount:pine.length,rockCount:rock.length,premiumRocks:{selected:selected.size,tiles:premiumRockTiles.length,legacyInstances:legacyRockTiles.reduce((sum,t)=>sum+t.mesh.count,0),active:premiumRockTiles.filter(t=>t.tier!=="legacy").reduce((s,t)=>s+t.count,0),hero:premiumRockTiles.filter(t=>t.tier==="hero").reduce((s,t)=>s+t.count,0)}};
  }
  function setQuality(tier,cameraPosition){
    quality=["low","medium","high"].includes(tier)?tier:"medium";
    if(cameraPosition)updateLod(cameraPosition,true);
    else if(Number.isFinite(lastX))updateLod({x:lastX,z:lastZ},true);
  }
  return {updateLod,stats,setQuality,setPremiumEnabled:value=>{premiumEnabled=!!value;if(Number.isFinite(lastX))updateLod({x:lastX,z:lastZ},true);},treeClearance:(x,z)=>pine.reduce((d,p)=>Math.min(d,Math.hypot(x-p.x,z-p.z)-p.sy*.21),Infinity)};
}

function material(color, roughness = 0.8, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function putBox(group, mat, x, y, z, sx, sy, sz, angle = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  mesh.position.set(x, y, z); mesh.rotation.y = angle;
  mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  return mesh;
}
function emissive(color, power = 0.85) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power, roughness: 0.5 });
}
function labelTexture(title, subtitle = "", accent = "#ffbd61", bg = "#26323a") {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 160;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = "#80949d"; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 504, 152);
  ctx.fillStyle = accent; ctx.fillRect(5, 5, 15, 150);
  ctx.font = "bold 45px sans-serif"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#f5f6f1"; ctx.textAlign = "center";
  ctx.fillText(title, 264, subtitle ? 62 : 82, 456);
  if (subtitle) { ctx.font = "bold 19px sans-serif"; ctx.fillStyle = accent; ctx.fillText(subtitle, 266, 117, 430); }
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function putSign(group, title, subtitle, x, y, z, width, height, angle, accent, bg) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: labelTexture(title, subtitle, accent, bg), side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = angle; group.add(m); return m;
}

function buildFurniture(scene, road,surfaceHeight,wayfindingArt=true) {
  const steel = material("#657783", 0.43, 0.71), postMat = material("#394b56", 0.55, 0.48);
  const reflector = emissive("#ffb75b", 0.8);
  const white = material("#dce7ed", 0.8), amber = material("#b96c28", 0.8);
  const posts = [], rails = [], markers = [], markerCaps = [], roadBars = [];
  // The guardrail is limited to sharper sections. Other parts use snow poles
  // and reflectors, so the vista never becomes visually boxed in.
  for (let i = 2; i < road.route.length - 2; i += 2) {
    const p = road.route[i], f = road.frame(i);
    const curve = Math.abs(f.tx - road.frame(i + 1).tx) + Math.abs(f.tz - road.frame(i + 1).tz);
    const protect = curve > 0.021 || (i % 100 > 40 && i % 100 < 68);
    for (const side of [-1, 1]) {
      const x = p.x + f.nx * side * 10.1, z = p.z + f.nz * side * 10.1, y = road.heightAt(x, z) + 0.1;
      const transferIndex=side===1?road.checkpointIndices[1]:road.checkpointIndices[2];
      const transferProgress=road.distances[transferIndex],segmentStart=road.distances[i],segmentEnd=road.distances[Math.min(i+2,road.route.length-1)];
      const loadingOpening=segmentStart<transferProgress+21&&segmentEnd>transferProgress-21;
      if (protect && !loadingOpening && (side === 1 || i % 7 < 4)) {
        posts.push({ x, y: y + 0.78, z, angle: f.angle });
        const next = road.route[Math.min(i + 2, road.route.length - 1)], nf = road.frame(Math.min(i + 2, road.route.length - 1));
        const x2 = next.x + nf.nx * 10.1 * side, z2 = next.z + nf.nz * 10.1 * side, y2 = road.heightAt(x2, z2);
        const len = Math.hypot(x2 - x, z2 - z);
        rails.push({ x: (x + x2) / 2, y: (y + y2) / 2 + 0.98, z: (z + z2) / 2, angle: Math.atan2(x2 - x, z2 - z), sz: len + 0.15, rx: -Math.atan2(y2 - y, len) });
      }
      if (i % 6 === 0) {
        markers.push({ x, y: y + 0.88, z, angle: f.angle });
        markerCaps.push({ x, y: y + 1.53, z, angle: f.angle });
        roadBars.push({ x, y: y + 1.05, z, angle: f.angle });
      }
    }
  }
  instanced(scene, new THREE.BoxGeometry(0.15, 1.5, 0.15), postMat, posts, true);
  instanced(scene, new THREE.BoxGeometry(0.22, 0.26, 1), steel, rails, true);
  instanced(scene, new THREE.CylinderGeometry(0.065, 0.095, 1.75, 6), white, markers, false);
  instanced(scene, new THREE.CylinderGeometry(0.072, 0.072, 0.26, 6), reflector, markerCaps, false);
  instanced(scene, new THREE.CylinderGeometry(0.07, 0.07, 0.35, 6), amber, roadBars, false);

  // Chevron signs on the tightest bends.
  for (let i = 34; i < road.route.length - 14; i += 34) {
    const p = road.route[i], f = road.frame(i), x = p.x + f.nx * 11.2, z = p.z + f.nz * 11.2;
    const g = new THREE.Group(); g.position.set(x, road.heightAt(x, z), z); g.rotation.y = f.angle;
    putBox(g, postMat, 0, 1.05, 0, 0.11, 2.1, 0.11);
    const a = road.frame(Math.min(i + 9, road.route.length - 1)).angle;
    const turn = Math.sin(a - f.angle) > 0 ? "▶" : "◀";
    putBox(g, amber, 0, 2.0, 0, 1.8, 0.87, 0.13);
    putSign(g, `${turn}  ${turn}`, "", 0, 2, -0.075, 1.72, 0.79, Math.PI, "#fdbd58", "#503922");
    scene.add(g);
  }

  if(wayfindingArt)return buildRescueWayfinding(scene,road,surfaceHeight);
  return buildLegacyCheckpointGates(scene,road,steel);
}
// Original checkpoint art, instantiated only by explicit baseline comparison.
// Default normal gameplay does not allocate/submit this alternative.
export function buildLegacyCheckpointGates(scene,road,steel=material("#657783",.43,.71)){
  const gates = [];
  const gateFrame = material("#687b87", 0.44, 0.65);
  const black = material("#202c33", 0.58, 0.34);
  const bright = material("#b67332", 0.62, 0.12);
  road.checkpointIndices.forEach((idx, i) => {
    const p = road.route[idx], f = road.frame(idx);
    const g = new THREE.Group(); g.position.copy(p); g.rotation.y = f.angle;
    const h = 6.6, half = 8.5;
    for (const side of [-1, 1]) {
      putBox(g, gateFrame, side * half, h / 2, 0, 0.5, h, 0.52);
      putBox(g, black, side * half, 0.27, 0, 1.30, 0.54, 1.30);
      putBox(g, bright, side * half, 0.86, 0, 0.58, 0.8, 0.57);
      putBox(g, steel, side * half, h + 0.35, 0, 0.66, 0.7, 0.68);
    }
    putBox(g, gateFrame, 0, h - 0.20, 0, 17.4, 0.47, 0.46);
    putBox(g, black, 0, h - 0.73, 0, 8.2, 1.42, 0.25);
    const titles=["RELAY CONTACT","STRANDED CREW","SUPPLY CACHE","AVALANCHE PASS","RIDGE RELAY","RESCUE BASE"];
    const subtitles=["01 / RADIO CHECK","02 / STOP AND HOLD","03 / STOP AND LOAD","04 / REDUCED SPEED","05 / RADIO CHECK","06 / STOP AND DELIVER"];
    const title=titles[i],subtitle=subtitles[i];
    putSign(g, title, subtitle, 0, h - 0.73, -0.14, 8, 1.36, Math.PI);
    const lamp = emissive(i === 0 ? "#ffb248" : "#a3b5c2", i === 0 ? 1.8 : 0.25);
    for (const side of [-1, 1]) {
      putBox(g, lamp, side * half, h + 0.47, -0.05, 0.47, 0.28, 0.54);
      putBox(g, lamp, side * 6.9, h - 0.46, -0.08, 1.2, 0.12, 0.15);
    }
    scene.add(g); gates.push({ group: g, lamp });
  });
  function setActiveCheckpoint(index) {
    gates.forEach(({ lamp }, i) => {
      const color = i < index ? "#70ccab" : i === index ? "#ffb248" : "#92a4ae";
      lamp.color.set(color);
      lamp.emissive.set(color);
      lamp.emissiveIntensity = i === index ? 2.4 : i < index ? 0.9 : 0.16;
    });
  }
  return { gates, setActiveCheckpoint,stats:()=>({style:"legacy overhead arches",boards:gates.length,overheadGantryCount:gates.length,maxSignM:7.35,atlasCount:gates.length,physicalLightsAdded:0}) };
}

// Hand-built alpine service cabins. Their warm windows and radio mast provide
// a recognizable destination in the landscape.
function buildStations(scene, road,maps,siteArt=true) {
  const hasBeam=siteArt&&!!maps.siteBeam,hasSlate=siteArt&&!!maps.siteSlate,anchors=[],stats={beam:hasBeam,slate:hasSlate,roofPatches:0,stationCount:0};
  const foundation=pbr(maps,"facade_concrete","#a1a6a3",2,1), timber=pbr(maps,"wood_planks","#61574b",3,2), siding=hasBeam?pbr(maps,"siteBeam","#cac3b1",4,3,{normalScale:new THREE.Vector2(.78,.78)}):pbr(maps,"wood_planks","#c4b8a0",3,2),
    shelterSiding=hasBeam?pbr(maps,"siteBeam","#b8b5a7",2.1,2,{normalScale:new THREE.Vector2(.83,.83)}):timber,
    metalRoof=pbr(maps,"corrugated_metal","#6e767a",4,2,{metalness:.22,roughness:.85}), roof=hasSlate?pbr(maps,"siteSlate","#c6ccd2",4.2,4.5,{metalness:0,roughness:1,normalScale:new THREE.Vector2(.71,.71)}):metalRoof,
    snowRoof=pbr(maps,"snow_02","#ffffff",2,2),trim=material("#262f35",.75),
    glass = emissive("#ffc57b", 0.8), signGlow = emissive("#f3b259", 0.8), red = material("#9c513d", 0.63, 0.12);
  function station(idx, side, large) {
    const p = road.route[idx], f = road.frame(idx);
    const x = p.x + f.nx * side * (large ? 30 : 26), z = p.z + f.nz * side * (large ? 30 : 26);
    const g = new THREE.Group();
    g.position.set(x, road.heightAt(x, z) - 0.3, z); g.rotation.y = f.angle;
    const w = large ? 15 : 12, depth = large ? 12 : 9;
    putBox(g, foundation, 0, 0.55, 0, w + 1, 1.1, depth + 1);
    putBox(g, siding, 0, 2.75, 0, w, 4.45, depth);
    // Vertical ribs and dark wood banding.
    for (let j = -w / 2 + 0.65; j < w / 2; j += 1.35) {
      putBox(g, timber, j, 2.7, -depth / 2 - 0.03, 0.10, 4.1, 0.13);
      putBox(g, timber, j, 2.7, depth / 2 + 0.03, 0.10, 4.1, 0.13);
    }
    for (let j = -depth / 2 + 0.65; j < depth / 2; j += 1.35) {
      putBox(g, timber, -w / 2 - 0.03, 2.7, j, 0.13, 4.1, 0.1);
      putBox(g, timber, w / 2 + 0.03, 2.7, j, 0.13, 4.1, 0.1);
    }
    // Thick snowy pitched roof. The dark slate edge peeks out underneath.
    const angle = Math.PI / 7, sx = (w / 2 + 1.03) / Math.cos(angle), y = 5.1 + Math.sin(angle) * sx / 2 - 0.12;
    for (const s of [-1, 1]) {
      let m = putBox(g, roof, s * (w / 4 + 0.48), y, 0, sx, 0.35, depth + 1.5);
      m.rotation.z = -s * angle;
      if(hasSlate){
        m=new THREE.Mesh(createRoofSnowGeometry(sx,depth+1.37,{side:s}),snowRoof);m.name="Wind-scoured roof snow cap";m.position.set(s*(w/4+.48),y+.20,0);m.rotation.z=-s*angle;m.castShadow=true;m.receiveShadow=true;g.add(m);stats.roofPatches++;
      }else{
        m = putBox(g, snowRoof, s * (w / 4 + 0.48), y + 0.26, 0, sx - 0.05, 0.20, depth + 1.37);
        m.rotation.z = -s * angle;
      }
    }
    const gableGeo = new THREE.Shape();
    gableGeo.moveTo(-w / 2, 4.96); gableGeo.lineTo(w / 2, 4.96); gableGeo.lineTo(0, 4.96 + Math.tan(angle) * w / 2); gableGeo.closePath();
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(gableGeo), timber);
      m.position.z = depth / 2 * s; if (s < 0) { m.material = timber.clone(); m.material.side = THREE.DoubleSide; }
      g.add(m);
    }
    for (const s of [-1, 1]) {
      for (const x of [-w * 0.32, 0, w * 0.32]) {
        putBox(g, trim, x, 3.15, s * (depth / 2 + 0.10), 2.08, 1.62, 0.2);
        putBox(g, glass, x, 3.15, s * (depth / 2 + 0.22), 1.75, 1.31, 0.10);
        putBox(g, trim, x, 3.15, s * (depth / 2 + 0.30), 0.075, 1.3, 0.06);
        putBox(g, trim, x, 3.15, s * (depth / 2 + 0.30), 1.75, 0.075, 0.06);
      }
    }
    for (const sideFacing of [-1, 1]) {
      putBox(g, trim, sideFacing * (w / 2 + 0.1), 2.5, -0.8, 0.16, 2.9, 3.6);
      putBox(g, glass, sideFacing * (w / 2 + 0.22), 2.9, -0.8, 0.07, 1.3, 2.3);
      putBox(g, red, sideFacing * (w / 2 + 0.20), 0.94, -0.8, 0.10, 1.4, 3.25);
    }
    putBox(g, metalRoof, w * 0.29, 6.7, depth * 0.15, 0.8, 2.6, 0.82);
    putBox(g, snowRoof, w * 0.29, 8.04, depth * 0.15, 1.05, 0.18, 1.03);
    putSign(g, large ? "FROSTLINE" : "PATROL HQ", large ? "ALPINE RESCUE STATION" : "MOUNTAIN OPERATIONS", -side * (w / 2 + 0.22), 4.48, 0, 6.5, 1.36, -side * Math.PI / 2);
    // Radio antenna at the back of the station.
    const mx = side * (w / 2 + 6.8), mz = 3.4, mastH = large ? 23 : 17;
    putBox(g, foundation, mx, 0.35, mz, 2.4, 0.7, 2.4);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, mastH, 8), metalRoof);
    mast.position.set(mx, mastH / 2, mz); mast.castShadow = true; g.add(mast);
    for (let k = 4; k < mastH; k += 4.5) {
      putBox(g, steelMast(), mx, k, mz, 3.6 * (1 - k / mastH * 0.4), 0.15, 0.17);
      putBox(g, steelMast(), mx, k, mz, 0.17, 0.15, 3.6 * (1 - k / mastH * 0.4));
    }
    putBox(g, signGlow, mx, mastH + 0.32, mz, 0.5, 0.55, 0.5);
    if(siteArt){putBox(g,trim,-side*(w/2+.19),3.99,-.8,.36,.38,.64);putBox(g,glass,-side*(w/2+.39),3.92,-.8,.15,.19,.43);}
    scene.add(g);g.updateWorldMatrix(true,true);anchors.push({position:g.localToWorld(new THREE.Vector3(-side*(w/2+.42),3.92,-.8)),target:g.localToWorld(new THREE.Vector3(-side*(w/2+4.1),.16,-.75))});stats.stationCount++;
  }
  let mastMat;
  function steelMast() { return mastMat ??= material("#8b9ca4", 0.43, 0.55); }
  station(4, 1, false);
  station(road.route.length - 4, -1, true);
  // A perimeter snowfield and alpine crossing shelter between stations.
  for (const idx of [road.checkpointIndices[1],road.checkpointIndices[2]]) {
    const p = road.route[idx], f = road.frame(idx);
    const side = idx % 2 === 0 ? 1 : -1, x = p.x + f.nx * side * 18.5, z = p.z + f.nz * side * 18.5;
    const g = new THREE.Group(); g.position.set(x, road.heightAt(x, z), z); g.rotation.y = f.angle;
    putBox(g, foundation, 0, 0.45, 0, 5.6, 0.9, 4.8);
    putBox(g, shelterSiding, 0, 2.25, 0, 5.2, 3.1, 4.4);
    putBox(g, roof, 0, 3.93, 0, 5.9, 0.28, 5);
    if(hasSlate){const snow=new THREE.Mesh(createRoofSnowGeometry(5.8,4.9,{side,flat:true}),snowRoof);snow.name="Wind-scoured shelter roof snow";snow.position.y=4.08;snow.castShadow=true;snow.receiveShadow=true;g.add(snow);stats.roofPatches++;}
    else putBox(g, snowRoof, 0, 4.15, 0, 5.8, 0.16, 4.9);
    if(siteArt)putBox(g,trim,-side*2.62,2.2,0,.18,1.56,2.51);
    putBox(g, glass, -side * (siteArt?2.74:2.66), 2.2, 0, 0.12, 1.35, 2.3);
    if(siteArt){putBox(g,trim,-side*2.82,2.2,0,.08,1.36,.072);putBox(g,trim,-side*2.82,2.2,0,.08,.065,2.3);putBox(g,trim,-side*2.75,3.12,1.43,.25,.28,.45);putBox(g,glass,-side*2.90,3.08,1.43,.12,.15,.29);}
    putSign(g, "SHELTER", "ROAD SERVICE", -side * 2.72, 3.42, 0, 2.5, 0.68, -side * Math.PI / 2);
    scene.add(g);g.updateWorldMatrix(true,true);anchors.push({position:g.localToWorld(new THREE.Vector3(-side*2.93,3.08,1.43)),target:g.localToWorld(new THREE.Vector3(-side*6.1,.08,1.1))});stats.stationCount++;
  }
  return {anchors,stats};
}

function buildMissionProps(scene, road, maps, premium, details, supportFactory=null, surfaceHeight=road.heightAt) {
  const colliders = [],actorEntries=new Map();
  const dark=material("#22272b",.66,.3), steel=material("#77838a",.44,.65),
    orange=material("#d2672c",.47,.08), gray=material("#c4c2b6",.55,.09),
    glass=material("#26343e",.23,.32), rubber=material("#242529",.94),
    yellow=material("#e3ab43",.53), blue=material("#325567",.82),
    redLamp=emissive("#ff593b",.8), amberLamp=emissive("#ffb34b",1.65),
    headLamp=emissive("#f5f0d5",.9),
    crates=pbr(maps,"wood_planks","#d0b18a",1,1),
    rockMat=pbr(maps,"rock_face_04","#b5b4b0",1,1),
    freshSnow=pbr(maps,"snow_02","#f2f3f1",1,1),
    concrete=pbr(maps,"facade_concrete","#9fa8a7",2,1);
  function groupAt(idx, side, distance, along=0, additionalAngle=0){
    const p=road.route[idx],f=road.frame(idx);
    const g=new THREE.Group();
    const x=p.x+f.nx*side*distance+f.tx*along,z=p.z+f.nz*side*distance+f.tz*along;
    g.position.set(x,road.heightAt(x,z),z);g.rotation.y=f.angle+additionalAngle;
    scene.add(g);return g;
  }
  function collider(g,radius=1.5, label="roadside hazard"){
    if(road.nearest(g.position.x,g.position.z).distance>radius+8.3){const c={x:g.position.x,z:g.position.z,radius,label};colliders.push(c);return c;}
  }
  function cyl(g,mat,x,y,z,r1,r2,height,seg=12){
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,height,seg),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;
  }
  function alternative(g,legacy,detail,distance={low:40,medium:110,high:180}){
    if(!detail)return;g.add(detail);details.register({root:g,legacy,detail,distance});
  }
  function utility(g,x=0,y=0,z=0,scale=1,angle=0){return detailMesh(premium.utility,{name:'Scanned relay utility cabinet',x,y,z,scale,angle});}
  function medical(g,x,y,z,scale=1,angle=0){const mesh=detailMesh(premium.medical,{name:'Scanned first-aid equipment case',x,y,z,scale,angle});if(mesh)g.add(mesh);return mesh;}
  function legacyVan(g,paint,stranded=false){
    // Background service van with separate tyres, wheel hubs, bumpers, glazing,
    // equipment rack and contrasting livery. Much smaller than the active rover.
    putBox(g,dark,0,.78,0,2.06,.37,4.9);
    putBox(g,paint,0,1.35,-.30,2.05,1.05,4.65);
    putBox(g,gray,0,2.04,-.70,1.98,1.22,3.60);
    // Cabin glazing strips: front windscreen, sides and rear dark glazing.
    putBox(g,glass,0,2.08,1.17,1.75,.79,.07);
    for(const side of [-1,1]){
      putBox(g,glass,side*1.008,2.08,.58,.04,.72,1.02);
      putBox(g,glass,side*1.008,2.08,-1.0,.04,.72,1.42);
      putBox(g,paint,side*1.06,1.40,-.30,.08,.35,4.4);
      putBox(g,dark,side*1.18,1.79,1.34,.32,.21,.18);
      for(const z of [-1.52,1.42]){
        const tire=cyl(g,rubber,side*1.03,.6,z,.53,.53,.32,16);tire.rotation.z=Math.PI/2;
        const hub=cyl(g,steel,side*1.215,.6,z,.29,.29,.035,12);hub.rotation.z=Math.PI/2;
      }
      putBox(g,headLamp,side*.65,1.16,2.05,.42,.29,.12);
      putBox(g,redLamp,side*.72,1.28,-2.70,.27,.48,.11);
      putBox(g,dark,side*.52,2.72,-.2,.12,.13,2.8);
    }
    putBox(g,dark,0,.86,2.19,2.16,.24,.38);
    putBox(g,dark,0,.87,-2.77,2.18,.25,.35);
    putBox(g,steel,0,1.18,2.12,1.22,.32,.05);
    putBox(g,gray,0,1.58,1.63,1.92,.40,.96);
    putBox(g,glass,0,2.10,-2.51,1.65,.72,.07);
    putBox(g,amberLamp,0,2.79,.38,1.29,.14,.22);
    if(stranded){
      putBox(g,gray,0,1.90,1.77,1.85,.08,.96).rotation.x=-.55;
      putBox(g,orange,0,1.46,-.49,2.08,.20,3.5);
    }
  }
  function van(g,paint,stranded=false){
    const fallback=new THREE.Group();fallback.name='Distant service vehicle';g.add(fallback);legacyVan(fallback,paint,stranded);mergeLocalStatic(fallback);
    const detailed=supportFactory?.({paint:stranded?0xb06937:0x9ca8ae,stranded});
    if(detailed){detailed.scale.set(.96,.98,.96);const rendered=surfaceHeight(g.position.x,g.position.z);if(Number.isFinite(rendered))detailed.position.y=rendered-g.position.y;alternative(g,fallback,detailed,{low:28,medium:85,high:135});}
  }
  const skin=material("#b89481",.95),hoodLining=material("#39444a",.93),goggle=material("#384c56",.34,.12),reflective=material("#cbc9a4",.55,.10),gear=material("#536167",.82),trim=material("#292e31",.92);
  function legacyPerson(human,jacket){
    const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.25,.42,4,9),jacket);torso.position.y=1.23;torso.castShadow=true;human.add(torso);
    for(const side of [-1,1]){
      const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.095,.65,3,7),dark);leg.position.set(.112*side,.52,0);leg.castShadow=true;human.add(leg);
      putBox(human,rubber,.112*side,.12,.055,.24,.20,.38);
      const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.085,.43,3,7),jacket);arm.position.set(.32*side,1.20,.02);arm.rotation.z=side*.19;human.add(arm);
    }
    const head=new THREE.Mesh(new THREE.SphereGeometry(.136,10,8),skin);head.position.y=1.75;human.add(head);
    const cap=new THREE.Mesh(new THREE.SphereGeometry(.146,10,7,0,TAU,0,Math.PI*.63),yellow);cap.position.y=1.80;human.add(cap);
    putBox(human,gray,0,1.18,-.26,.32,.12,.04);
  }
  function bundledCrew(jacket,pose=0){
    const h=new THREE.Group();h.name='Weather-protected alpine worker';
    function ellipsoid(mat,x,y,z,sx,sy,sz){const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;h.add(mesh);return mesh;}
    function limb(mat,a,b,r0,r1){
      const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),d=bv.clone().sub(av),length=d.length();const mesh=new THREE.Mesh(new THREE.CapsuleGeometry((r0+r1)*.5,Math.max(.02,length-(r0+r1)),4,10),mat);
      mesh.position.copy(av).addScaledVector(d,.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());mesh.castShadow=true;mesh.receiveShadow=true;h.add(mesh);return mesh;
    }
    // Fitted winter parka, articulated clothing silhouette and layered hood.
    const profile=[new THREE.Vector2(.15,.89),new THREE.Vector2(.21,.96),new THREE.Vector2(.22,1.12),new THREE.Vector2(.24,1.34),new THREE.Vector2(.25,1.48),new THREE.Vector2(.19,1.55),new THREE.Vector2(.10,1.58)];
    const coat=new THREE.Mesh(new THREE.LatheGeometry(profile,16),jacket);coat.scale.z=.73;coat.castShadow=true;coat.receiveShadow=true;h.add(coat);
    ellipsoid(hoodLining,0,1.59,0,.15,.10,.135);ellipsoid(jacket,0,1.76,-.035,.168,.19,.156);ellipsoid(skin,0,1.75,.075,.122,.142,.105);
    // Balaclava/goggles give believable cold-weather eye protection rather
    // than an exposed sphere face; no named or scanned person likeness.
    ellipsoid(trim,0,1.683,.118,.128,.062,.068);ellipsoid(goggle,0,1.785,.145,.130,.047,.048);
    for(const side of [-1,1]){
      const hip=[side*.12,.99,0],knee=[side*.145,.58,side*pose*.03],ankle=[side*.17,.22,.09-side*pose*.04];
      limb(dark,hip,knee,.115,.10);limb(dark,knee,ankle,.10,.085);ellipsoid(trim,knee[0],knee[1],knee[2]+.05,.105,.11,.066);
      ellipsoid(rubber,ankle[0],.13,ankle[2]+.065,.119,.118,.205);
      const shoulder=[side*.245,1.45,0],elbow=[side*.34,1.24,.015],hand=[side*.30,pose&&side>0?1.28:.99,pose&&side>0?.23:.10];
      limb(jacket,shoulder,elbow,.105,.09);limb(jacket,elbow,hand,.088,.073);ellipsoid(trim,hand[0],hand[1],hand[2]+.02,.078,.10,.075);
      // Actual reflective vest bands and cuff/boot details.
      const cuff=ellipsoid(reflective,hand[0],hand[1]+.06,hand[2],.076,.025,.078);cuff.castShadow=false;
      const strap=putBox(h,trim,side*.115,1.31,.142,.045,.37,.035);strap.rotation.z=side*.06;
      putBox(h,reflective,side*.13,1.05,.16,.13,.035,.025);
    }
    putBox(h,trim,0,1.25,.177,.016,.57,.018);putBox(h,reflective,0,1.36,.183,.17,.035,.02);
    const bag=ellipsoid(gear,0,1.28,-.205,.20,.25,.14);bag.castShadow=true;
    putBox(h,trim,0,1.29,-.32,.23,.30,.035);putBox(h,reflective,0,1.25,-.348,.20,.055,.020);
    mergeLocalStatic(h);return h;
  }
  function person(g,x,z,jacket,role='worker'){
    const human=new THREE.Group();human.position.set(x,0,z);human.rotation.y=(x>0?-.18:.26);g.add(human);
    const legacy=new THREE.Group();legacyPerson(legacy,jacket);human.add(legacy);mergeLocalStatic(legacy);
    const asset=role==='hiker'?premium.hiker:role==='marshal'?premium.marshal:null;
    const rig=asset?createHiker(asset,{variant:z>.2?1:0,role}):null;
    const detail=rig?rig.root:bundledCrew(jacket,z>.2?1:0);human.add(detail);
    const worldPos=human.getWorldPosition(new THREE.Vector3()),surface=surfaceHeight(worldPos.x,worldPos.z);if(Number.isFinite(surface))detail.position.y+=surface-worldPos.y;
    details.register({root:human,legacy,detail,animate:rig?.update,distance:rig?{low:43,medium:93,high:132}:{low:28,medium:78,high:115}});
    actorEntries.set(human,{root:human,detail,legacy,rig});return human;
  }
  function supply(g,x,z,count){
    for(let i=0;i<count;i++){
      const a=(i%3)-1,b=Math.floor(i/3)%2;
      const stack=Math.floor(i/6);
      const px=x+a*1.08,pz=z+b*1.06,py=.54+stack*1.04;
      putBox(g,crates,px,py,pz,1.01,1.02,1.0);
      for(const side of [-1,1]){
        putBox(g,dark,px+side*.4,py,pz,.074,1.04,1.05);
        putBox(g,dark,px,py,pz+side*.42,1.05,.072,1.04);
      }
    }
  }
  function workLight(g,x,z){
    cyl(g,steel,x,1.5,z,.035,.045,3);
    putBox(g,headLamp,x,3,z,.64,.32,.27);
    for(const a of [0,TAU/3,TAU*2/3]) {
      const m=putBox(g,dark,x+Math.cos(a)*.35,.15,z+Math.sin(a)*.35,.82,.07,.09);
      m.rotation.y=-a;m.rotation.z=-.1;
    }
  }
  function mast(g,height){
    cyl(g,concrete,0,.3,0,1,1.25,.6);
    cyl(g,steel,0,height/2,0,.12,.26,height,8);
    for(let y=3;y<height;y+=3.3){
      putBox(g,steel,0,y,0,2.55,.10,.13);
      putBox(g,steel,0,y,0,.13,.10,2.55);
      putBox(g,dark,.92,y+.6,0,.2,1.05,.43);
    }
    putBox(g,redLamp,0,height+.1,0,.31,.25,.28);
    putSign(g,"RELAY","ALPINE RADIO",0,2.5,-.25,2.3,.68,Math.PI);
  }
  // Checkpoint 1: a roadside radio check.
  const c1=groupAt(road.checkpointIndices[0],-1,18);mast(c1,17);collider(c1,1.25,"relay mast");
  const c1box=groupAt(road.checkpointIndices[0],-1,14,-4);
  const c1legacy=new THREE.Group();c1box.add(c1legacy);putBox(c1legacy,dark,0,.68,0,1.2,1.36,.85);
  if(premium.utility){const hi=new THREE.Group();hi.name='Relay utility cabinets';hi.add(utility(hi,-.31,0,0,1.18),utility(hi,.32,0,0,1.18));instanceLocalProps(hi);alternative(c1box,c1legacy,hi,{low:36,medium:125,high:190});}
  putBox(c1box,amberLamp,0,1.47,0,.35,.17,.28);
  // Checkpoint 2: roadside stranded crew and vehicle at a pull-out.
  const idx2=road.checkpointIndices[1];
  const c2=groupAt(idx2,1,15.5,-1,.15),scout=premium.snowmobile,scoutGround=surfaceHeight(c2.position.x,c2.position.z);
  const scoutPlaced=!!(scout?.root&&Number.isFinite(scoutGround));
  if(scoutPlaced){scout.root.position.y=scoutGround-c2.position.y;c2.add(scout.root);}else van(c2,orange,true);
  // Exact same site center and original collision solver. Only the visible
  // validated scout uses its measured smaller horizontal circular envelope.
  const scoutRadius=scoutPlaced?CREW_SCOUT.colliderRadius:CREW_SCOUT.fallbackRadius;
  const scoutCollider=collider(c2,scoutRadius,"stranded service vehicle");
  const scoutStats={...(scoutPlaced?scout.stats:{kind:'fallback',colliderRadius:CREW_SCOUT.fallbackRadius}),placed:scoutPlaced,center:[c2.position.x,c2.position.z],ground:scoutPlaced?scoutGround:null,yaw:c2.rotation.y,colliderRadius:scoutCollider?.radius??null};
  const strandedPeople=[person(c2,-2.1,-.8,blue,"hiker"),person(c2,-2.8,.9,orange,"hiker")];
  if(premium.medical){const detail=new THREE.Group();medical(detail,-2.0,.02,1.8,1.12,-.23);c2.add(detail);details.register({root:c2,detail,distance:{low:32,medium:100,high:140}});}
  workLight(c2,3.2,-.7);
  putSign(c2,"STRANDED","CREW PICKUP",0,3.65,-2.8,3.2,.8,Math.PI);
  // Checkpoint 3: protected roadside supply point.
  const idx3=road.checkpointIndices[2];
  const c3=groupAt(idx3,-1,15.5,-1);
  const cacheCargo=new THREE.Group();c3.add(cacheCargo);supply(cacheCargo,0,0,9);
  if(premium.medical){const cases=new THREE.Group();medical(cases,-1.08,2.09,0,1.54,.18);medical(cases,0,2.09,0,1.45,-.10);medical(cases,1.08,2.09,0,1.50,.37);medical(cases,0,1.05,1.06,1.42,.12);instanceLocalProps(cases);cacheCargo.add(cases);details.register({root:c3,detail:cases,distance:{low:37,medium:115,high:155}});}
  const cargoHandler=person(c3,2.45,-2,orange,"marshal");workLight(c3,-2.25,.5);
  putSign(c3,"SUPPLIES","MEDICAL + RELAY",0,3.45,-1.3,3.6,.95,Math.PI);
  const cacheCollider=collider(c3,2.15,"supply crates");
  // Avalanche corridor: signs and visual snow/rock debris beyond clear road.
  const idx4=road.checkpointIndices[3];
  const random=rng(725816);
  for(let i=idx3+8;i<idx4-3;i+=7){
    const side=i%2?1:-1, distance=12.2+random()*6.2;
    const g=groupAt(i,side,distance);
    for(let j=0;j<3;j++){
      const size=.7+random()*1.8;
      const b=new THREE.Mesh(new THREE.DodecahedronGeometry(size,1),j===1?freshSnow:rockMat);
      b.position.set((random()-.5)*2.4,size*.37,(random()-.5)*2.7);
      b.scale.set(1.1,.57+random()*.35,.8+random()*.45);
      b.rotation.set(random()*.35,random()*TAU,random()*.25);
      b.castShadow=true;b.receiveShadow=true;g.add(b);
      if(premium.barrier&&j===0&&(i===idx3+8||i===idx3+29)){
        const lod=premium.barrier,detail=new THREE.Mesh(lod.medium,lod.material);detail.name='Scanned snow road safety barrier';detail.position.set(b.position.x,.02-lod.bbox.min.y,b.position.z);detail.rotation.y=Math.PI/2;detail.scale.setScalar(1.04);detail.receiveShadow=true;g.add(detail);details.register({root:g,legacy:b,detail,lods:lod,distance:{low:45,medium:125,high:185},shadow:true});
      }
    }
    collider(g,1.65,"avalanche debris");
  }
  for(const i of [idx3+7,idx4-10]){
    const g=groupAt(i,1,11.9);
    putBox(g,steel,0,1.7,0,.12,3.4,.12);
    putBox(g,yellow,0,2.5,0,2.5,1.30,.11);
    putSign(g,"AVALANCHE","ICE • REDUCE SPEED",0,2.5,-.071,2.38,1.18,Math.PI,"#ffd86f","#573e24");
  }
  // Checkpoint 5: high ridge radio tower and service shelter.
  const c5=groupAt(road.checkpointIndices[4],1,18);mast(c5,26);collider(c5,1.25,"ridge relay");
  const c5g=groupAt(road.checkpointIndices[4],1,15.5,-5);
  putBox(c5g,concrete,0,.22,0,2.4,.44,2.7);const c5legacy=new THREE.Group();c5g.add(c5legacy);putBox(c5legacy,dark,0,1.21,0,1.8,1.64,2.1);putBox(c5legacy,steel,0,2.12,0,2,.19,2.25);
  if(premium.utility){const detail=new THREE.Group();detail.add(utility(detail,-.53,.44,.15,1.43,.05),utility(detail,.55,.44,.15,1.43,-.05),utility(detail,0,.44,-.65,1.27,Math.PI));instanceLocalProps(detail);alternative(c5g,c5legacy,detail,{low:40,medium:120,high:175});}
  // Final rescue base has utility vehicles, personnel, destination signage.
  const end=road.checkpointIndices[5];
  const c6=groupAt(end,-1,15.9,-4,.14);van(c6,orange);collider(c6,2.35,"rescue support vehicle");
  person(c6,2.5,-1.6,orange,"marshal");person(c6,2.5,.95,blue);
  const c6s=groupAt(end,1,17.0,-3);supply(c6s,0,0,6);workLight(c6s,2.6,-.8);
  if(premium.medical){const detail=new THREE.Group();medical(detail,-1.08,1.05,0,1.45,.12);medical(detail,0,1.05,0,1.4,-.08);medical(detail,1.08,1.05,0,1.48,.32);instanceLocalProps(detail);c6s.add(detail);details.register({root:c6s,detail,distance:{low:40,medium:110,high:155}});}
  putSign(c6s,"BASE ARRIVAL","DELIVER MEDICAL RELAY",0,3.25,-1.5,4.2,1.05,Math.PI);
  collider(c6s,2.1,"rescue supply stack");
  const carriedCase=detailMesh(premium.medical,{name:'Carried first-aid case',scale:1.02,shadow:true});
  const rescue=createRescueInteraction({scene,road,surfaceHeight,crew:strandedPeople.map(h=>actorEntries.get(h)),cargoHandler:actorEntries.get(cargoHandler),caseMesh:carriedCase});
  function setStage(completed){
    rescue.setStage(completed);
    cacheCargo.visible=completed<3;
    if(cacheCollider){
      const index=colliders.indexOf(cacheCollider);
      if(completed>=3&&index>=0)colliders.splice(index,1);
      if(completed<3&&index<0)colliders.push(cacheCollider);
    }
  }
  return {colliders,setStage,rescue,scoutStats,dynamicRoots:[...rescue.dynamicRoots,cacheCargo]};
}

function buildSnow(scene) {
  const random = rng(99881), count = 1500, pos = new Float32Array(count * 3), speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (random() - 0.5) * 105;
    pos[i * 3 + 1] = random() * 42;
    pos[i * 3 + 2] = (random() - 0.5) * 105;
    speeds[i] = 2.3 + random() * 3.2;
  }
  const sprite = makeTexture(32, 32, (x, y, w, h) => {
    const dx = x / (w - 1) * 2 - 1, dy = y / (h - 1) * 2 - 1;
    return [242, 249, 254, (Math.max(0, 1 - Math.hypot(dx, dy)) ** 1.7 * 255)];
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: sprite, transparent: true, depthWrite: false, color: "#dbe8ef", opacity: 0.54, size: 0.27, sizeAttenuation: true, alphaTest: 0.035 });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 4; scene.add(points);
  let initialized = false,activeCount=480,wind=3.8;
  geo.setDrawRange(0,activeCount);
  function setProfile(profileId){
    const whiteout=profileId==="whiteout",nightfall=profileId==="nightfall";
    activeCount=whiteout?1500:nightfall?260:480;wind=whiteout?12:nightfall?2.5:3.8;
    geo.setDrawRange(0,activeCount);
    mat.opacity=whiteout?.74:nightfall?.46:.54; mat.size=whiteout?.40:nightfall?.24:.27;
  }
  const update=(dt, vehiclePos) => {
    if (!vehiclePos) return;
    const vx = vehiclePos.x, vy = vehiclePos.y, vz = vehiclePos.z;
    if (!initialized) {
      for (let i = 0; i < count; i++) { pos[i * 3] += vx; pos[i * 3 + 1] += vy - 1; pos[i * 3 + 2] += vz + 20; }
      initialized = true;
    }
    for (let i = 0; i < count; i++) {
      const p = i * 3;
      pos[p] += dt * (wind + speeds[i] * 0.35); pos[p + 1] -= dt * speeds[i]; pos[p + 2] -= dt * 1.25;
      if (Math.abs(pos[p] - vx) > 54) pos[p] = vx + (random() - 0.5) * 105;
      if (Math.abs(pos[p + 2] - (vz + 15)) > 56) pos[p + 2] = vz + 15 + (random() - 0.5) * 105;
      if (pos[p + 1] < vy - 3 || pos[p + 1] > vy + 48) pos[p + 1] = vy + 42 * random() + 3;
    }
    geo.attributes.position.needsUpdate = true;
  };
  return {update,setProfile};
}

/** Authored, measured rock-face outcrops on actual valley slopes. Select a
 * tree-clear spot near each landmark instead of covering the entire map
 * with giant duplicate mesh assets. The front of the captured face points
 * toward the road, backside is buried into existing terrain. */
function buildHeroCliffs(scene,road,surfaceHeight,nature,lod,details){
  if(!lod)return [];
  const centers=[],groups=[];
  const placements=[
    {idx:road.checkpointIndices[1]+7,side:-1,scale:4.4},
    {idx:road.checkpointIndices[1]+12,side:1,scale:3.4},
    {idx:road.checkpointIndices[2]+17,side:-1,scale:4.8},
    {idx:road.checkpointIndices[3]-12,side:1,scale:4.0},
    {idx:road.checkpointIndices[4]+5,side:-1,scale:3.5}
  ];
  for(const spec of placements){
    let best=null;
    for(const shift of [-6,-3,0,3,6,9,12])for(const distance of [46,55,64,75,88,105]){
      const i=clamp(spec.idx+shift,2,road.route.length-3),p=road.route[i],f=road.frame(i),x=p.x+f.nx*spec.side*distance,z=p.z+f.nz*spec.side*distance;
      const nearest=road.nearest(x,z);if(nearest.distance<43||nearest.distance>110)continue;
      const h=surfaceHeight(x,z),inside=surfaceHeight(x-f.nx*spec.side*6,z-f.nz*spec.side*6),outside=surfaceHeight(x+f.nx*spec.side*7,z+f.nz*spec.side*7);
      if(![h,inside,outside].every(Number.isFinite))continue;
      const clearance=nature.treeClearance(x,z),slope=(outside-inside)/13;
      if(clearance<spec.scale*1.30||centers.some(c=>Math.hypot(c.x-x,c.z-z)<35))continue;
      // A genuine rising hillside, sufficiently near the viewpoint to show
      // rock strata and not intruding on the drivable/safe roadway.
      const score=Math.min(clearance,18)*.55+Math.min(slope,.85)*10-Math.abs(shift)*.22-(distance-46)*.028;
      if(!best||score>best.score)best={score,x,z,h,inside,outside,f,clearance,distance:nearest.distance,scale:spec.scale};
    }
    if(!best)continue;
    const {x,z,h,inside,f,scale}=best,g=new THREE.Group();g.name='Photogrammetric alpine rock outcrop';g.position.set(x,Math.min(h,inside+scale*.6)-scale*.75,z);g.rotation.y=Math.atan2(-f.nx*spec.side,-f.nz*spec.side)+spec.side*.14;
    const mesh=new THREE.Mesh(lod.medium,lod.material);mesh.name='Rock Face 01 / snow-dusted strata';mesh.scale.set(scale,scale*.94,scale);mesh.receiveShadow=true;g.add(mesh);scene.add(g);
    details.register({root:g,detail:mesh,lods:lod,distance:{low:175,medium:330,high:480},shadow:false,facing:true});centers.push(best);groups.push(g);
  }
  return groups;
}

export async function createWorld(scene,{renderer=null,supportFactory=null,measuredTerrain=true,siteArt=true,roughnessPacking=true,wayfindingArt=true,wayfindingComparison=false}={}) {
  const [maps,rawPremium,measuredRelief,loadedGeology]=await Promise.all([loadWorldAssets({siteArt,roughnessPacking}),loadPremiumAssets(renderer),measuredTerrain?loadMeasuredRelief():Promise.resolve(null),measuredTerrain?loadGeologyNormal():Promise.resolve(null)]);
  // A geological derivative map belongs only to its exact measured height
  // source. Never apply it to the original procedural fallback terrain.
  const geology=measuredRelief?loadedGeology:null;if(!measuredRelief)loadedGeology?.dispose();
  const details=createDetailController();
  const premium={boulder:getScannedLods(rawPremium.boulder,{normalize:true}),cliff:getScannedLods(rawPremium.cliff),barrier:getScannedLods(rawPremium.barrier),medical:staticProp(rawPremium.medical),utility:staticProp(rawPremium.utility),hiker:rawPremium.hiker||null,marshal:rawPremium.marshal||null,snowmobile:rawPremium.snowmobile||null};
  if(premium.boulder)snowCoatedStone(premium.boulder.material,maps.snow_02.map,{amount:.93,cool:.67});
  if(premium.cliff)snowCoatedStone(premium.cliff.material,maps.snow_02.map,{amount:.88,cool:.68});
  if(premium.barrier)snowCoatedStone(premium.barrier.material,maps.snow_02.map,{amount:.48,cool:.24});
  const preexisting = new Set(scene.children);
  const road = buildRoad(measuredRelief);
  const roadWeather=createRoadWeather(road);
  const lowMemory=typeof matchMedia==="function"&&(matchMedia("(pointer: coarse)").matches||Math.min(screen.width,screen.height)<460);
  const contactField=createContactField(lowMemory?{width:512,height:1024}:{width:1024,height:2048});
  const terrainHeight=buildTerrain(scene, road,maps,contactField,geology);
  const ribbonSurfaces=buildTrack(scene, road,maps,roadWeather,wayfindingArt,wayfindingComparison);
  const surfaceHeight=makeSurfaceProjector(terrainHeight,ribbonSurfaces);
  const laybys=wayfindingArt?loadingOpeningsStats(road):{count:0,openings:[],extraGeometry:0,extraTextureAssets:0,extraTextureSamples:0,physicalLightsAdded:0};
  const nature = buildNature(scene, road,maps,contactField,premium.boulder);
  const cliffs=buildHeroCliffs(scene,road,surfaceHeight,nature,premium.cliff,details);
  const furniture = buildFurniture(scene, road,surfaceHeight,wayfindingArt);
  const legacyFurniture=wayfindingComparison&&wayfindingArt?buildLegacyCheckpointGates(scene,road):null;
  if(legacyFurniture)for(const g of legacyFurniture.gates)g.group.visible=false;
  const stations=buildStations(scene, road,maps,siteArt);
  const factory=typeof supportFactory==='function'?await supportFactory():null;
  const mission = buildMissionProps(scene,road,maps,premium,details,factory,surfaceHeight);
  // Batch only groups authored by this world pass, never the concurrently
  // loaded rover, cinematic lights, terrain ribbons or instanced nature.
  const staticRoots = scene.children.filter(root=>!preexisting.has(root)&&root.isGroup);
  const contactMeshes=stampStaticContacts(contactField,scene,staticRoots,road.heightAt,mission.dynamicRoots);
  contactField.finish();
  const staticBatchStats = batchStaticScenery(scene,staticRoots,{
    excluded:[...furniture.gates.map(g=>g.group),...(legacyFurniture?.gates.map(g=>g.group)||[]),...mission.dynamicRoots,...details.protectedRoots],tileSize:96
  });
  const comparisonBoardMeshes=[];if(legacyFurniture)scene.traverse(o=>{if(o.isMesh&&o.material?.name?.startsWith("Frostline wayfinding /"))comparisonBoardMeshes.push(o);});
  let wayfindingEnhanced=wayfindingArt;
  function setWayfindingComparison(value){
    if(!legacyFurniture)return false;wayfindingEnhanced=!!value;
    for(const mesh of comparisonBoardMeshes)mesh.visible=wayfindingEnhanced;
    for(const gate of furniture.gates)gate.group.visible=wayfindingEnhanced;
    for(const gate of legacyFurniture.gates)gate.group.visible=!wayfindingEnhanced;
    for(const {bank,legacy} of ribbonSurfaces.comparisonBanks){bank.visible=wayfindingEnhanced;legacy.visible=!wayfindingEnhanced;}
    return true;
  }
  const stationLight=createStationLighting(scene,stations.anchors);
  const snowUpdate = buildSnow(scene);
  const tracks=createSnowTracks(scene,{surfaceHeight,roadDistance:(x,z)=>road.nearest(x,z).distance,capacity:lowMemory?480:720});
  let graphicsQuality='medium';
  return {
    heightAt: road.heightAt,
    roughnessPackingStats:()=>maps.roughnessPacking,
    crewScoutStats:()=>({...mission.scoutStats}),
    roadDistance: (x, z) => road.nearest(x, z).distance,
    route: road.route,
    checkpoints: road.checkpoints,
    checkpointGates: furniture.gates.map(g => g.group),
    setActiveCheckpoint: index=>{furniture.setActiveCheckpoint(index);legacyFurniture?.setActiveCheckpoint(index);mission.setStage(index);},
    setCheckpoint: index=>{furniture.setActiveCheckpoint(index+1);legacyFurniture?.setActiveCheckpoint(index+1);mission.setStage(index+1);},
    setWayfindingComparison,
    setMissionProfile: id=>{snowUpdate.setProfile(id);tracks.setProfile(id);roadWeather.setProfile(id);stationLight.setProfile(id);},
    recordTracks: tracks.record,
    resetTracks: tracks.reset,
    breakTrackTrace: tracks.breakTrace,
    setTracksEnabled: tracks.setEnabled,
    setGraphicsQuality:(tier,cameraPosition)=>{graphicsQuality=tier;nature.setQuality(tier,cameraPosition);details.update(cameraPosition,tier);geology?.setQuality(tier);stationLight.setQuality(tier);},
    setRoadWeatherEnabled:value=>roadWeather.setEnabled(value),
    setGeologyEnabled:value=>geology?.setEnabled(value),
    setSurfaceEffectsEnabled:value=>{roadWeather.setEnabled(value);geology?.setEnabled(value);},
    setPremiumEnabled:value=>{nature.setPremiumEnabled(value);details.setEnabled(value);},
    colliders: mission.colliders,
    interactionFocus:mission.rescue.focus,
    interactionStatus:mission.rescue.status,
    rescueStats:mission.rescue.stats,
    update:(dt,vehiclePos,cameraPos=vehiclePos,interaction=null)=>{
      mission.rescue.update(dt,vehiclePos,interaction);nature.updateLod(cameraPos);details.update(cameraPos,graphicsQuality,dt);mission.rescue.afterAnimations();
      snowUpdate.update(dt,vehiclePos);stationLight.update(vehiclePos);
    },
    setContactOcclusionStrength:value=>{contactField.strength.value=clamp(Number.isFinite(value)?value:1,0,1);},
    performanceStats:()=>({staticBatch:staticBatchStats,foliage:nature.stats(),contact:{...contactField.stats(),groundedMeshes:contactMeshes},tracks:tracks.stats(),premium:{available:Object.fromEntries(Object.entries(premium).map(([key,v])=>[key,!!v])),cliffs:cliffs.length,...details.stats()},relief:measuredRelief?{source:"USGS 3DEP / adapted fictional terrain",...measuredRelief.stats()}:{source:"Original procedural terrain fallback"},surfaceDetail:{road:roadWeather.stats(),geology:geology?.stats()??null},siteArt:stations.stats,roughnessPacking:maps.roughnessPacking,wayfinding:{...furniture.stats(),comparisonAvailable:!!legacyFurniture,enhanced:wayfindingEnhanced},laybys,nightStationLights:stationLight.stats(),crewScout:mission.scoutStats,rescue:mission.rescue.stats()})
  };
}
