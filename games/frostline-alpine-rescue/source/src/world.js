import * as THREE from "three";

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
  const relief = (ridge - 0.56) * Math.min(105, m * 0.18) + (noise(x * 0.052, z * 0.052) - 0.5) * Math.min(18, m * 0.05);
  return base + rolling + m + second * 0.14 + relief;
}

function buildRoad() {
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
  function heightAt(x, z) {
    const n = nearest(x, z);
    if (n.distance < ROAD_HALF + 3.6) return n.height;
    const blend = smooth(ROAD_HALF + 3.6, 110, n.distance);
    return lerp(n.height, naturalHeight(x, z), blend);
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
  return { route, distances, checkpointIndices, checkpoints, nearest, heightAt, frame };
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

function buildTerrain(scene, road) {
  // Dense meshes inside the broad playing valley, coarse vertices further
  // away. Non-uniform spacing avoids cracks and separate LOD patches.
  function axis(start, low, high, end, inner, outer) {
    const values = [start];
    while (values.at(-1) < low) values.push(Math.min(low, values.at(-1) + outer));
    while (values.at(-1) < high) values.push(Math.min(high, values.at(-1) + inner));
    while (values.at(-1) < end) values.push(Math.min(end, values.at(-1) + outer));
    return values;
  }
  const xs = axis(-1900, -320, 320, 1900, 5.5, 31);
  const zs = axis(-1300, -160, 1860, 3680, 6.5, 31);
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
  const snowTex = makeTexture(256, 256, (x, y) => {
    const wind = fbm(x / 15, y / 4.5), granule = hash(x * 7, y * 7);
    const broad = noise(x / 28, y / 25);
    const icy = smooth(.60,.87,broad) * 13;
    const v = 210 + wind * 23 + granule * 15 - icy;
    return [v-icy*.23, v+icy*.18, v+icy*.55];
  });
  const snowBump = makeTexture(128, 128, (x,y) => {
    const v = 118 + noise(x/7,y/2.8)*55 + hash(x,y)*38;
    return [v,v,v];
  },false);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: snowTex, bumpMap:snowBump, bumpScale:.32, roughness: 0.91 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "Alpine valley and mountain range"; mesh.receiveShadow = true;
  scene.add(mesh);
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

function buildTrack(scene, road) {
  const asphalt = makeTexture(256, 256, (x, y, w, h) => {
    const u = x / (w - 1), v = y / h;
    const coarse = fbm(x * 0.10, y * 0.13), fine = hash(x, y), edge = Math.abs(u - 0.5) * 2;
    const snowEdge = smooth(0.66, 0.99, edge);
    // Four packed tyre tracks, with lightly textured ice and shoulders.
    const track = Math.max(...[0.20, 0.37, 0.63, 0.80].map(c => Math.exp(-(((u - c) / 0.035) ** 2))));
    const ice = smooth(0.52, 0.82, coarse) * 27;
    const gravel = hash(x * 83, y * 91) * 8;
    const base = 90 + fine * 17 + coarse * 24 + ice + gravel - track * 25;
    const brightness = lerp(base, 199 + coarse * 16 + fine * 11, snowEdge * 0.94);
    // Worn, broken amber center stripe; quiet enough under snowfall.
    if (Math.abs(u - 0.5) < 0.008 && v < 0.38 && fine > 0.12)
      return [183 + fine * 20, 170 + fine * 12, 113 + fine * 8];
    return [brightness * 0.91, brightness * 0.98, brightness * 1.05];
  });
  const asphaltBump = makeTexture(128, 128, (x,y) => {
    const v = 88 + hash(x*19,y*19)*68 + noise(x/2.2,y/2.2)*24;
    return [v,v,v];
  },false);
  const roadMat = new THREE.MeshStandardMaterial({ map: asphalt, bumpMap: asphaltBump, bumpScale:.10, roughness: 0.86, metalness: 0.035, side: THREE.DoubleSide });
  const track = ribbon(road, [-ROAD_HALF, -5.2, -2, 0, 2, 5.2, ROAD_HALF], 0.12, null, roadMat, 13);
  track.name = "Winter highway";
  scene.add(track);
  const bankMat = new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true, bumpMap: asphaltBump, bumpScale: .19, side: THREE.DoubleSide });
  const bankColors = ["#bbcbd6", "#ecf3f8", "#d8e6ed", "#cadce7"].map(c => new THREE.Color(c));
  for (const side of [-1, 1]) {
    const offsets = [7.2, 8.05, 9.35, 11.5].map(x => x * side);
    if (side < 0) offsets.reverse();
    const shades = side < 0 ? [...bankColors].reverse() : bankColors;
    const bank = ribbon(road, offsets, (i, j) => {
      const q = side < 0 ? 3 - j : j;
      return [0.12, 0.22 + noise(i * 0.48, side * 31) * 0.64, 0.13 + noise(i * .70, side * 77) * .40, 0.035][q];
    }, shades, bankMat, 10);
    bank.name = "Drifted plow bank";
    scene.add(bank);
  }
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
function evergreenGeometry(snow = false, distant = false) {
  const pos = [], idx = [], colors = [];
  // A fir is assembled out of radial sprays. Each layer has separate
  // sagging branch tips instead of a conical skirt. A different subset of
  // branches catches snow at every tier; green needle clusters remain visible.
  const layers = distant ? 4 : 6;
  const branchCount = distant ? 5 : 7;
  const rim = distant ? [[.08,0],[.56,.22],[1,0],[.58,-.23]] :
    [[.06,0],[.35,.22],[.75,.17],[1,0],[.70,-.21],[.35,-.18]];
  function spray(layer, branch) {
    const key = layer * 31 + branch * 13;
    const t = layer / layers;
    const a = branch / branchCount * TAU + layer * 1.43 + (hash(key, 77) - .5) * .42;
    const y = .15 + t * .76 + (hash(key, 71) - .5) * .060;
    const len = (.25 * Math.pow(1 - t, .91) + .012) * (.73 + hash(key, 78) * .42);
    const spread = 1.0 + (hash(key, 79) - .5) * .4;
    const drop = len * (.15 + hash(key, 12) * .19);
    // Snow is a soft irregular pad on an individual branch, not a ring.
    if (snow && hash(key, 91) > .63) return;
    const snowLength = snow ? .72 + hash(key, 93) * .18 : 1;
    const snowWidth = snow ? .74 + hash(key, 94) * .16 : 1;
    const dx = Math.sin(a), dz = Math.cos(a), nx = Math.cos(a), nz = -Math.sin(a);
    const first = pos.length / 3;
    function vertex(rad, side, h, brightness) {
      const r = len * rad, v = len * side * spread;
      pos.push(dx*r+nx*v, h, dz*r+nz*v);
      colors.push(brightness,brightness,brightness);
    }
    for (let j = 0; j < rim.length; ++j) {
      const [rad, side] = rim[j], variation = .85 + hash(key, j+35) * .28;
      const r = rad * snowLength, lateral = side * snowWidth * variation;
      const level = y - drop * r + (hash(key + j, 104) - .5) * len * .07 + (snow ? len*.085 : 0);
      vertex(r, lateral, level, snow ? .83 + hash(key,j)*.16 : .65 + hash(key,j)*.25);
    }
    const top = pos.length / 3;
    vertex(.40, .025, y+len*(snow ? .23 : .19) - drop*.4, snow ? 1 : .92);
    const bottom = pos.length / 3;
    vertex(.42, 0, y-drop*.4-len*(snow ? -.03 : .13), snow ? .87 : .60);
    for (let j=0;j<rim.length;j++) {
      const k=first+j, next=first+(j+1)%rim.length;
      idx.push(k,next,top,next,k,bottom);
    }
  }
  for(let layer=0;layer<layers;layer++) for(let branch=0;branch<branchCount;branch++) spray(layer,branch);
  // Needle-like leader makes the top taper naturally.
  if(!snow) {
    const start = pos.length/3;
    for(let i=0;i<6;i++) {
      const a=TAU*i/6;
      pos.push(Math.sin(a)*.018,.86,Math.cos(a)*.018);
      colors.push(.71,.71,.71);
    }
    pos.push(.008,1.02,-.009);colors.push(.88,.88,.88);
    for(let i=0;i<6;i++) idx.push(start+i,start+(i+1)%6,start+6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
function buildNature(scene, road) {
  const random = rng(46871), pine = [], trunks = [], rock = [];
  const treePalette = ["#304b45", "#3b5650", "#344c49", "#405a58", "#475e5c"];
  const snowPalette = ["#b3c9d9", "#d4e0e8", "#bfcfda", "#e0ebf1"];
  // Scatter in groves, with a falloff up the exposed mountain faces.
  let placed = 0;
  for (let j = 0; j < 12000 && placed < 1250; j++) {
    const x = (random() - 0.5) * 1040, z = -130 + random() * 1990;
    const d = road.nearest(x, z).distance;
    if (d < 16 || d > 315 || (z < 95 && d < 45) || (z > 1600 && d < 45)) continue;
    const y = road.heightAt(x, z);
    const h = road.heightAt(x + 2, z + 2), slope = Math.abs(h - y) / 2.82;
    if (slope > 0.65 || y > 210) continue;
    const grove = fbm(x * 0.016 + 100, z * 0.016 + 100);
    if (random() > 0.38 + smooth(0.39, 0.65, grove) * 0.60) continue;
    const size = 6.5 + Math.pow(random(), 0.64) * 11.2;
    pine.push({ x, y, z, angle: random() * TAU, sx: size * (0.85 + random() * 0.3), sy: size, sz: size, distance: d, color: treePalette[Math.floor(random() * treePalette.length)] });
    trunks.push({ x, y: y + size * 0.28, z, sx: size * 0.023, sy: size * 0.56, sz: size * 0.023, angle: 0 });
    placed++;
  }
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#4a4342", roughness: 0.99 });
  // Spatial batches allow camera/shadow frustum culling while keeping draw
  // calls low. Detailed roadside evergreens give depth without burdening
  // the distant skyline geometry or dynamic shadow pass.
  function chunks(objects, geo, mat, shadow) {
    const bins = new Map();
    for (const o of objects) {
      const key = Math.floor(o.z / 230);
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push(o);
    }
    for (const group of bins.values()) instanced(scene, geo, mat, group, shadow);
  }
  chunks(trunks, new THREE.CylinderGeometry(0.58, 1, 1, 6), trunkMat, false);
  const snowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, side: THREE.DoubleSide });
  const pineMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const roadside = pine.filter(p => p.distance < 72);
  const shaded = roadside.filter(p => p.distance < 29);
  const middle = roadside.filter(p => p.distance >= 29);
  const far = pine.filter(p => p.distance >= 72);
  const snowTree = p => ({ ...p, color: snowPalette[Math.floor(random() * snowPalette.length)] });
  const fullPine = evergreenGeometry(), fullSnow = evergreenGeometry(true);
  chunks(shaded, fullPine, pineMat, true);
  chunks(middle, fullPine, pineMat, false);
  chunks(roadside.map(snowTree), fullSnow, snowMat, false);
  chunks(far, evergreenGeometry(false, true), pineMat, false);
  chunks(far.map(snowTree), evergreenGeometry(true, true), snowMat, false);
  // Smaller snow-coated granite landmarks near the road and lower slopes.
  for (let k = 0; k < 850; k++) {
    const x = (random() - 0.5) * 900, z = random() * 1900 - 100;
    const d = road.nearest(x, z).distance;
    if (d < 13 || d > 230) continue;
    const y = road.heightAt(x, z);
    if (y > 270) continue;
    const s = 0.4 + Math.pow(random(), 1.75) * 4.0;
    rock.push({ x, y: y + s * 0.22, z, angle: random() * TAU, rx: (random() - 0.5) * 0.4, rz: (random() - 0.5) * 0.3, sx: s * (0.85 + random()), sy: s * (0.65 + random() * 0.55), sz: s * (0.78 + random() * 0.63), color: ["#e3e8e8", "#bdcbd4", "#d2dce4"][Math.floor(random() * 3)] });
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
  instanced(scene, rockGeo, new THREE.MeshStandardMaterial({ roughness: 0.96, vertexColors: true }), rock, false);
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

function buildFurniture(scene, road) {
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
      if (protect && (side === 1 || i % 7 < 4)) {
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
    const title = i === road.checkpoints.length - 1 ? "RESCUE BASE" : `CHECKPOINT ${String(i + 1).padStart(2, "0")}`;
    const subtitle = i === road.checkpoints.length - 1 ? "ARRIVAL • HOLD POSITION" : "FROSTLINE RESCUE ROUTE";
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
  return { gates, setActiveCheckpoint };
}

// Hand-built alpine service cabins. Their warm windows and radio mast provide
// a recognizable destination in the landscape.
function buildStations(scene, road) {
  const foundation = material("#536068"), timber = material("#4d4945", 0.94), siding = material("#74736e", 0.88),
    roof = material("#33414b", 0.62, 0.12), snowRoof = material("#dbe7ee", 0.93), trim = material("#262f35", 0.75),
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
      m = putBox(g, snowRoof, s * (w / 4 + 0.48), y + 0.26, 0, sx - 0.05, 0.20, depth + 1.37);
      m.rotation.z = -s * angle;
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
    putBox(g, roof, w * 0.29, 6.7, depth * 0.15, 0.8, 2.6, 0.82);
    putBox(g, snowRoof, w * 0.29, 8.04, depth * 0.15, 1.05, 0.18, 1.03);
    putSign(g, large ? "FROSTLINE" : "PATROL HQ", large ? "ALPINE RESCUE STATION" : "MOUNTAIN OPERATIONS", -side * (w / 2 + 0.22), 4.48, 0, 6.5, 1.36, -side * Math.PI / 2);
    // Radio antenna at the back of the station.
    const mx = side * (w / 2 + 6.8), mz = 3.4, mastH = large ? 23 : 17;
    putBox(g, foundation, mx, 0.35, mz, 2.4, 0.7, 2.4);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, mastH, 8), roof);
    mast.position.set(mx, mastH / 2, mz); mast.castShadow = true; g.add(mast);
    for (let k = 4; k < mastH; k += 4.5) {
      putBox(g, steelMast(), mx, k, mz, 3.6 * (1 - k / mastH * 0.4), 0.15, 0.17);
      putBox(g, steelMast(), mx, k, mz, 0.17, 0.15, 3.6 * (1 - k / mastH * 0.4));
    }
    putBox(g, signGlow, mx, mastH + 0.32, mz, 0.5, 0.55, 0.5);
    scene.add(g);
  }
  let mastMat;
  function steelMast() { return mastMat ??= material("#8b9ca4", 0.43, 0.55); }
  station(4, 1, false);
  station(road.route.length - 4, -1, true);
  // A perimeter snowfield and alpine crossing shelter between stations.
  for (const idx of [Math.round(road.route.length * 0.45), Math.round(road.route.length * 0.72)]) {
    const p = road.route[idx], f = road.frame(idx);
    const side = idx % 2 === 0 ? 1 : -1, x = p.x + f.nx * side * 18.5, z = p.z + f.nz * side * 18.5;
    const g = new THREE.Group(); g.position.set(x, road.heightAt(x, z), z); g.rotation.y = f.angle;
    putBox(g, foundation, 0, 0.45, 0, 5.6, 0.9, 4.8);
    putBox(g, timber, 0, 2.25, 0, 5.2, 3.1, 4.4);
    putBox(g, roof, 0, 3.93, 0, 5.9, 0.28, 5);
    putBox(g, snowRoof, 0, 4.15, 0, 5.8, 0.16, 4.9);
    putBox(g, glass, -side * 2.66, 2.2, 0, 0.12, 1.35, 2.3);
    putSign(g, "SHELTER", "ROAD SERVICE", -side * 2.72, 3.42, 0, 2.5, 0.68, -side * Math.PI / 2);
    scene.add(g);
  }
}

function buildSky(scene) {
  const geo = new THREE.SphereGeometry(4100, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { sunDirection: { value: new THREE.Vector3(-0.54, 0.19, 0.82).normalize() } },
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 sunDirection;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p) {
        vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);
      }
      void main() {
        vec3 d=normalize(vDir); float y=max(d.y,0.);
        vec3 zenith=vec3(0.085,0.165,0.25), horizon=vec3(0.50,0.56,0.60);
        vec3 col=mix(horizon,zenith,pow(y,0.65));
        float sun=max(0.,dot(d,sunDirection));
        float glow=pow(sun,12.)*exp(-y*0.85);
        col=mix(col,vec3(0.96,0.57,0.32),glow*0.56);
        col += vec3(0.72,0.45,0.17)*pow(sun,180.);
        float sunDisk=smoothstep(0.99945,0.99973,sun);
        col=mix(col,vec3(1.0,0.89,0.66),sunDisk*0.99);
        vec2 p=vec2(atan(d.z,d.x)*2.3,d.y*19.);
        float cloud = n2(p)*0.57 + n2(p*2.1+5.)*0.27+n2(p*5.0+12.)*0.16;
        float streak=smoothstep(0.54,0.75,cloud)*smoothstep(0.05,0.12,y)*(1.-smoothstep(0.39,0.73,y));
        col = mix(col,mix(vec3(0.43,0.48,0.54),vec3(0.82,0.54,0.40),glow),streak*0.44);
        col=mix(col,vec3(0.42,0.49,0.55),(1.-smoothstep(-0.23,-0.06,d.y)));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, 770); mesh.renderOrder = -100; mesh.frustumCulled = false;
  mesh.name = "Golden dusk atmosphere"; scene.add(mesh);
}

function buildSnow(scene) {
  const random = rng(99881), count = 650, pos = new Float32Array(count * 3), speeds = new Float32Array(count);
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
  const mat = new THREE.PointsMaterial({ map: sprite, transparent: true, depthWrite: false, color: "#dbe8ef", opacity: 0.70, size: 0.38, sizeAttenuation: true, alphaTest: 0.035 });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 4; scene.add(points);
  let initialized = false;
  return (dt, vehiclePos) => {
    if (!vehiclePos) return;
    const vx = vehiclePos.x, vy = vehiclePos.y, vz = vehiclePos.z;
    if (!initialized) {
      for (let i = 0; i < count; i++) { pos[i * 3] += vx; pos[i * 3 + 1] += vy - 1; pos[i * 3 + 2] += vz + 20; }
      initialized = true;
    }
    for (let i = 0; i < count; i++) {
      const p = i * 3;
      pos[p] += dt * (3.6 + speeds[i] * 0.35); pos[p + 1] -= dt * speeds[i]; pos[p + 2] -= dt * 1.25;
      if (Math.abs(pos[p] - vx) > 54) pos[p] = vx + (random() - 0.5) * 105;
      if (Math.abs(pos[p + 2] - (vz + 15)) > 56) pos[p + 2] = vz + 15 + (random() - 0.5) * 105;
      if (pos[p + 1] < vy - 3 || pos[p + 1] > vy + 48) pos[p + 1] = vy + 42 * random() + 3;
    }
    geo.attributes.position.needsUpdate = true;
  };
}

export function createWorld(scene) {
  const road = buildRoad();
  buildSky(scene); buildTerrain(scene, road); buildTrack(scene, road);
  buildNature(scene, road);
  const furniture = buildFurniture(scene, road);
  buildStations(scene, road);
  const snowUpdate = buildSnow(scene);
  return {
    heightAt: road.heightAt,
    roadDistance: (x, z) => road.nearest(x, z).distance,
    route: road.route,
    checkpoints: road.checkpoints,
    checkpointGates: furniture.gates.map(g => g.group),
    setActiveCheckpoint: furniture.setActiveCheckpoint,
    setCheckpoint: index => furniture.setActiveCheckpoint(index + 1),
    update: snowUpdate
  };
}
