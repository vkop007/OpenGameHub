import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Original, procedural ALPINE RESCUE 07 utility truck. All dimensions are meters.
// The local origin is at the center of the vehicle's tire contact plane; +Z is forward.
const RADIUS = 0.465;
const WHEEL_X = 1.045;
const WHEEL_Z = 1.53;

const mat = (color, roughness, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

// Procedural winter road grime, computed in fixed vehicle-local coordinates so
// it moves with the truck and needs no image downloads. Keep high panels clean
// enough for the rescue livery, with restrained dirt near the rocker panels.
function weatheredPaint() {
  const material = mat(0xc95622, 0.38, 0.38);
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaintLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaintLocal = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPaintLocal;
float paintHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898,78.233,39.425))) * 43758.5453); }
float paintNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(paintHash(i),paintHash(i+vec3(1,0,0)),f.x),
                 mix(paintHash(i+vec3(0,1,0)),paintHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(paintHash(i+vec3(0,0,1)),paintHash(i+vec3(1,0,1)),f.x),
                 mix(paintHash(i+vec3(0,1,1)),paintHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float grime = (1.0-smoothstep(0.73,1.15,vPaintLocal.y)) *
  (0.20 + 0.55*paintNoise(vPaintLocal*vec3(5.0,6.0,4.0))) *
  (0.55 + 0.45*paintNoise(vPaintLocal*20.0));
diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.075,0.077,0.072),grime);
diffuseColor.rgb *= 0.965 + 0.065*paintNoise(vPaintLocal*8.0);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor,0.86,grime);`);
  };
  material.customProgramCacheKey = () => 'frostline-painted-steel-v1';
  return material;
}

function makeMaterials() {
  // Tough, powder-coated metal rather than glossy toy-plastic surfaces.
  return {
    paint: weatheredPaint(),
    paintDark: mat(0x72351d, 0.5, 0.25),
    enamel: mat(0xe7e5d9, 0.43, 0.22),
    chalk: mat(0xadaeaa, 0.78, 0.12),
    rubber: mat(0x161c20, 0.91),
    rubberRim: mat(0x252b2d, 0.76),
    tread: mat(0x1d2326, 0.97),
    underbody: mat(0x242c30, 0.63, 0.35),
    trim: mat(0x313b40, 0.44, 0.27),
    crease: mat(0x202a2d, 0.58, 0.18),
    grille: mat(0x131b20, 0.72, 0.32),
    steel: mat(0x848e94, 0.29, 0.75),
    brightSteel: mat(0xb1bac1, 0.35, 0.76),
    glass: mat(0x20333d, 0.19, 0.42),
    glint: mat(0x46616d, 0.32, 0.39),
    lightCase: mat(0x11191d, 0.35, 0.38),
    head: mat(0xd6edff, 0.18, 0.16, { emissive: 0xa8d7ff, emissiveIntensity: 2.15 }),
    tail: mat(0x9d291b, 0.28, 0.12, { emissive: 0xf03115, emissiveIntensity: 0.85 }),
    brake: mat(0xbb2413, 0.24, 0.12, { emissive: 0xf32a17, emissiveIntensity: 0.7 }),
    amber: mat(0xc46c16, 0.24, 0.2, { emissive: 0xffac35, emissiveIntensity: 1.4 }),
    reverse: mat(0xf0efde, 0.26, 0.1, { emissive: 0xafbdc8, emissiveIntensity: 0.38 }),
    tarp: mat(0x43534d, 0.96, 0.02),
    kit: mat(0xda7a24, 0.65, 0.13),
    strap: mat(0x222c2d, 0.94),
    hiVis: mat(0xffb334, 0.61, 0.04),
  };
}

// Merge rigid details by material to keep a dense mesh inexpensive to render. Geometry
// is baked in vehicle-local space; only steering, treads and lights need frame updates.
function createBatch(parent) {
  const batches = new Map();
  const trans = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const r = new THREE.Euler();
  const s = new THREE.Vector3(1, 1, 1);
  function add(geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    pos.set(x, y, z);
    r.set(rx, ry, rz);
    q.setFromEuler(r);
    trans.compose(pos, q, s);
    geo.applyMatrix4(trans);
    if (geo.index) {
      const indexed = geo;
      geo = geo.toNonIndexed();
      indexed.dispose();
    }
    geo.clearGroups();
    let group = batches.get(material);
    if (!group) batches.set(material, group = []);
    group.push(geo);
  }
  function box(w, h, d, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, bevel = 0) {
    add(bevel > 0 && Math.min(w,h,d) >= 0.065 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(bevel, w / 3, h / 3, d / 3)) :
      new THREE.BoxGeometry(w, h, d), material, x, y, z, rx, ry, rz);
  }
  function cylinder(radius, height, material, x, y, z, rx = 0, ry = 0, rz = 0, segments = 12) {
    add(new THREE.CylinderGeometry(radius, radius, height, segments), material, x, y, z, rx, ry, rz);
  }
  function tube(a, b, radius, material, segments = 8) {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const delta = B.clone().sub(A);
    const geometry = new THREE.CylinderGeometry(radius, radius, delta.length(), segments);
    const matrix = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()), s);
    geometry.applyMatrix4(matrix);
    add(geometry, material);
  }
  function finish() {
    for (const [material, parts] of batches) {
      const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
      if (!geometry) throw new Error('Vehicle material batch merge failed');
      if (parts.length > 1) for (const part of parts) part.dispose();
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = !material.userData.noShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    batches.clear();
  }
  return { add, box, cylinder, tube, finish };
}

// Vehicle cross-section polygon in (z, y), extruded along the X axis. A slight bevel
// gives the broad body panels the soft highlights visible on real stamped sheet metal.
function bodyProfile(points, width, bevel = 0.025) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => i === 0 ? shape.moveTo(-z, y) : shape.lineTo(-z, y));
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    steps: 1, depth: width - 2 * bevel, bevelEnabled: bevel > 0,
    bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2,
    curveSegments: 4
  });
  geometry.rotateY(Math.PI / 2);
  geometry.translate(-(width - 2 * bevel) / 2, 0, 0);
  return geometry;
}

function trianglePanel(vertices) {
  const positions = [];
  const uv = [];
  for (let i = 1; i < vertices.length - 1; i++) {
    positions.push(...vertices[0], ...vertices[i], ...vertices[i + 1]);
    uv.push(0, 0, 1, 0, 1, 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// Outward side window surfaces follow the taper of the cabin shell.
function sidePanel(points, side, outset = 0) {
  const verts = points.map(([z, y]) => [
    side * (0.881 - (y - 1.45) * 0.083 + outset), y, z
  ]);
  const geometry = trianglePanel(verts);
  const nor = geometry.attributes.normal.array;
  if (nor[0] * side < 0) return trianglePanel(verts.reverse());
  return geometry;
}

function archGeometry(z, x, y, thickness) {
  const shape = new THREE.Shape();
  const ir = 0.495, or = 0.586;
  for (let i = 0; i <= 24; i++) {
    const a = i / 24 * Math.PI;
    const u = -or * Math.cos(a), v = or * Math.sin(a);
    if (i === 0) shape.moveTo(u, v); else shape.lineTo(u, v);
  }
  for (let i = 24; i >= 0; i--) {
    const a = i / 24 * Math.PI;
    shape.lineTo(-ir * Math.cos(a), ir * Math.sin(a));
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, steps: 1, bevelEnabled: true, bevelSize: 0.018,
    bevelThickness: 0.012, bevelSegments: 1, curveSegments: 1
  });
  g.rotateY(Math.PI / 2);
  g.translate(x - thickness / 2, y, z);
  return g;
}

// Tires use a bespoke rounded sidewall cross-section, shoulder blocks and a steel
// center with recessed bolts. Four animated wheels share just two mirrored models.
function buildWheel(side, m) {
  const wheel = new THREE.Group();
  const b = createBatch(wheel);
  const profile = [
    [0.288, -0.168], [0.337, -0.186], [0.404, -0.183],
    [0.442, -0.147], [0.454, -0.105], [0.454, 0.105],
    [0.442, 0.147], [0.404, 0.183], [0.337, 0.186],
    [0.288, 0.168], [0.288, -0.168],
  ].map(([x,y]) => new THREE.Vector2(x,y));
  b.add(new THREE.LatheGeometry(profile, 40), m.rubber, 0, 0, 0, 0, 0, -Math.PI / 2);

  for (let j = 0; j < 28; j++) {
    const angle = j * Math.PI * 2 / 28;
    const y = Math.cos(angle) * 0.454;
    const z = Math.sin(angle) * 0.454;
    for (const s of [-1, 1]) {
      b.box(0.118, 0.028, 0.074, m.tread, s * 0.072, y, z, angle,
        s * (j % 2 ? -0.16 : 0.16), 0, 0.009);
      const a = angle + s * 0.041;
      b.box(0.061, 0.035, 0.072, m.tread, s * 0.153,
        Math.cos(a) * 0.432, Math.sin(a) * 0.432, a, s * 0.18, -s * 0.24, 0.007);
    }
  }
  b.cylinder(0.294, 0.2, m.underbody, 0, 0, 0, 0, 0, Math.PI / 2, 28);
  b.cylinder(0.269, 0.09, m.trim, side * 0.137, 0, 0, 0, 0, Math.PI / 2, 32);
  b.add(new THREE.TorusGeometry(0.274, 0.014, 6, 36), m.steel,
    side * 0.181, 0, 0, 0, Math.PI / 2);
  b.add(new THREE.TorusGeometry(0.358, 0.004, 4, 36), m.rubberRim,
    side * 0.185, 0, 0, 0, Math.PI / 2);
  b.add(new THREE.TorusGeometry(0.392, 0.005, 4, 36), m.rubberRim,
    side * 0.184, 0, 0, 0, Math.PI / 2);
  b.cylinder(0.104, 0.045, m.brightSteel, side * 0.193, 0, 0, 0, 0, Math.PI / 2, 12);
  b.cylinder(0.066, 0.052, m.trim, side * 0.214, 0, 0, 0, 0, Math.PI / 2, 12);
  for (let n = 0; n < 6; n++) {
    const a = Math.PI * 2 * n / 6;
    b.box(0.043, 0.158, 0.049, m.steel, side * 0.181, Math.cos(a) * 0.165,
      Math.sin(a) * 0.165, a, 0, 0, 0.008);
    b.cylinder(0.015, 0.019, m.brightSteel, side * 0.225, Math.cos(a) * 0.086,
      Math.sin(a) * 0.086, 0, 0, Math.PI / 2, 6);
  }
  b.finish();
  wheel.name = 'All-terrain wheel';
  return wheel;
}

// Decals are generated locally, not imported from real vehicle brands. A no-DOM
// fallback allows geometry/material validation in Node without browser canvas.
function makeDecal(draw, w = 512, h = 128) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
}

function installDecals(root) {
  const sideMaterial = makeDecal((ctx,w,h) => {
    ctx.fillStyle = '#e4e8e7'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#313940'; ctx.fillRect(0, 0, 9, h);
    // Minimal mountain-rescue logomark.
    ctx.fillStyle = '#b9491e';
    ctx.beginPath(); ctx.moveTo(24, 99); ctx.lineTo(63, 29); ctx.lineTo(103, 99);
    ctx.lineTo(78, 99); ctx.lineTo(63, 66); ctx.lineTo(48, 99); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#26333b'; ctx.font = 'bold 47px Arial, sans-serif';
    ctx.fillText('FROSTLINE', 115, 60);
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText('ALPINE RESCUE', 118, 101);
  });
  if (sideMaterial) for (const side of [-1,1]) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(1.23,0.3075), sideMaterial);
    d.position.set(side * 0.943, 1.11, -0.09);
    d.rotation.y = side * Math.PI / 2;
    root.add(d);
  }
  const plateMaterial = makeDecal((ctx,w,h) => {
    ctx.fillStyle = '#d5dedf'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#293039'; ctx.fillRect(0, 0, w, 18);
    ctx.font = 'bold 37px Arial, sans-serif';
    ctx.fillStyle = '#27363d'; ctx.textAlign = 'center'; ctx.fillText('SAR · 07', w/2, 62);
    ctx.fillStyle = '#ba5222'; ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText('FROSTLINE · ALPINE RESCUE', w/2, 83);
  }, 256, 96);
  if (plateMaterial) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.63,0.236), plateMaterial);
    d.position.set(-0.49, 1.22, -2.276);
    d.rotation.y = Math.PI;
    root.add(d);
  }
}

export function createVehicle() {
  const root = new THREE.Group();
  root.name = 'Frostline ALPINE RESCUE 07';
  root.userData.cabinHeight = 2.19;
  const m = makeMaterials();
  m.glass.userData.noShadow = true;
  m.glint.userData.noShadow = true;
  m.head.userData.noShadow = true;
  m.amber.userData.noShadow = true;
  const rigid = new THREE.Group();
  root.add(rigid);
  const b = createBatch(rigid);
  const {box, cylinder, tube, add} = b;

  // Chassis and shaped monocoque. Wheel cutouts keep tires visibly separate.
  const points = [
    [-2.23,0.77],[-2.23,1.38],[-1.92,1.47],
    [0.58,1.48],[1.22,1.42],[1.92,1.36],[2.24,1.26],[2.26,0.84],
    [2.07,0.73]
  ];
  for (const center of [WHEEL_Z, -WHEEL_Z]) {
    if (center < 0) points.push([center + 0.53,0.73]);
    for (let j = 0; j <= 12; j++) {
      const angle = j / 12 * Math.PI;
      points.push([center + 0.53 * Math.cos(angle),0.73 + 0.44 * Math.sin(angle)]);
    }
  }
  points.push([-2.08,0.73]);
  add(bodyProfile(points,1.83,0.024), m.paint);
  box(1.57,0.20,4.08,m.underbody,0,0.57,0,0,0,0,0.06);
  box(1.40,0.07,1.22,m.steel,0,0.415,1.41,-0.10,0,0,0.028);
  box(1.55,0.13,0.57,m.underbody,0,0.59,-1.85,0,0,0,0.05);
  box(1.64,0.11,0.51,m.paintDark,0,0.78,0.06,0,0,0,0.028);
  box(1.77,0.2,0.26,m.trim,0,0.74,2.25,0,0,0,0.055);
  box(1.96,0.19,0.25,m.trim,0,0.69,-2.24,0,0,0,0.055);
  box(1.45,0.12,0.16,m.steel,0,0.71,2.43,0,0,0,0.028);
  box(1.20,0.08,0.19,m.steel,0,0.65,-2.405,0,0,0,0.025);

  // Rugged wheel arches, under-door steps and detailed visible suspension.
  for (const side of [-1,1]) {
    for (const z of [-WHEEL_Z,WHEEL_Z]) {
      add(archGeometry(z,side*0.975,0.515,0.19),m.trim);
      tube([side*0.78,0.68,z],[side*0.92,0.49,z],0.063,m.steel);
      tube([side*0.75,0.74,z-0.17],[side*0.95,0.51,z+0.02],0.043,m.underbody);
      // Mudflaps hung just aft of each wheel.
      box(0.26,0.33,0.045,m.rubber,side*1.02,0.55,z-0.50,0.07,0,0,0.013);
      box(0.25,0.035,0.06,m.chalk,side*1.02,0.69,z-0.515,0.07,0,0,0.008);
    }
    box(0.14,0.12,1.79,m.trim,side*0.96,0.655,-0.04,0,0,0,0.035);
    box(0.22,0.045,1.56,m.steel,side*0.99,0.615,-0.06,0,0,0,0.02);
    for (let k=0;k<7;k++) box(0.225,0.012,0.04,m.underbody,side*0.99,0.645,-0.73+k*0.225);
    box(0.035,0.09,1.33,m.enamel,side*0.927,1.365,-0.05,0,0,0,0.007);
    for (const z of [0.53,-0.44,-1.22]) {
      box(0.022,0.60,0.017,m.paintDark,side*0.944,1.13,z,0,0,0,0.004);
      box(0.048,0.052,0.23,m.trim,side*0.957,1.39,z-0.18,0,0,0,0.018);
      box(0.009,0.016,0.137,m.brightSteel,side*0.985,1.395,z-0.18);
    }
    box(0.06,0.042,0.18,m.amber,side*0.944,1.12,1.96,0,0,0,0.01);
    // Mirrors and weather-proof housing.
    tube([side*0.84,1.69,0.52],[side*1.11,1.69,0.65],0.037,m.underbody);
    box(0.19,0.16,0.26,m.trim,side*1.17,1.72,0.66,0,0,0,0.04);
    box(0.146,0.123,0.018,m.glint,side*1.17,1.72,0.517,0,0,0,0.015);
  }

  // White cabin shell with slightly tapering windshield pillars. A dark perimeter
  // and thin seal sections provide depth between the metal and opaque tinted glass.
  const cabin = bodyProfile([[-1.92,1.45],[-1.70,2.09],[-1.53,2.17],
    [0.24,2.17],[0.42,2.10],[0.84,1.46]],1.76,0.035);
  const cabinPositions = cabin.attributes.position;
  for(let i=0;i<cabinPositions.count;i++) {
    const y = cabinPositions.getY(i);
    cabinPositions.setX(i,cabinPositions.getX(i)*(1 - Math.max(0,y-1.45)*0.093));
  }
  cabin.computeVertexNormals();
  add(cabin,m.enamel);
  box(1.69,0.105,2.08,m.enamel,0,2.16,-0.66,0,0,0,0.06);
  box(1.68,0.055,1.96,m.chalk,0,2.22,-0.65,0,0,0,0.02);

  for (const side of [-1,1]) {
    // Side panes individually set in realistic structural frames.
    const panes = [
      [[0.67,1.53],[0.30,2.07],[-0.19,2.07],[-0.19,1.53]],
      [[-0.31,1.53],[-0.31,2.07],[-1.01,2.07],[-1.01,1.53]],
      [[-1.14,1.53],[-1.14,2.07],[-1.55,2.07],[-1.77,1.53]],
    ];
    for (const corners of panes) {
      add(sidePanel(corners,side,0.008),m.crease);
      const midZ = corners.reduce((n,p)=>n+p[0],0)/corners.length;
      const midY = corners.reduce((n,p)=>n+p[1],0)/corners.length;
      add(sidePanel(corners.map(([z,y]) => [
        midZ+(z-midZ)*0.94,midY+(y-midY)*0.88
      ]),side,0.013),m.glass);
    }
    // Restrained soft reflected sky band on the upper glass.
    add(sidePanel([[0.32,2.033],[-0.16,2.033],[-0.16,1.988],[0.29,1.995]],side,0.017),m.glint);
    add(sidePanel([[-0.35,2.033],[-0.96,2.033],[-0.96,1.987],[-0.35,1.987]],side,0.017),m.glint);
    box(0.032,0.055,2.19,m.trim,side*0.898,1.50,-0.55,0,0,0,0.008);
  }
  // Front and rear windscreens are planar quads on their corresponding sloped walls.
  const glassMatFront = [
    [-0.78,1.53,0.865],[0.78,1.53,0.865],[0.76,2.07,0.518],[-0.76,2.07,0.518]
  ];
  add(trianglePanel(glassMatFront),m.crease);
  add(trianglePanel([
    [-0.727,1.58,0.838],[0.727,1.58,0.838],[0.713,2.025,0.549],[-0.713,2.025,0.549]
  ]),m.glass);
  add(trianglePanel([
    [-0.708,1.977,0.584],[0.708,1.977,0.584],[0.708,2.013,0.559],[-0.708,2.013,0.559]
  ]),m.glint);
  // Twin windscreen wipers and premium dark visor above.
  tube([-0.19,1.59,0.857],[-0.59,1.76,0.735],0.012,m.rubber);
  tube([0.60,1.59,0.857],[0.22,1.76,0.735],0.012,m.rubber);
  box(1.55,0.058,0.13,m.trim,0,2.12,0.43,0,0,0,0.023);
  add(trianglePanel([
    [0.74,1.53,-1.983],[-0.74,1.53,-1.983],[-0.74,2.06,-1.802],[0.74,2.06,-1.802]
  ]),m.crease);
  add(trianglePanel([
    [0.69,1.58,-1.975],[-0.69,1.58,-1.975],[-0.69,2.015,-1.824],[0.69,2.015,-1.824]
  ]),m.glass);
  add(trianglePanel([
    [0.684,1.968,-1.844],[-0.684,1.968,-1.844],[-0.684,2.007,-1.831],[0.684,2.007,-1.831]
  ]),m.glint);
  tube([-0.30,1.60,-1.988],[0.23,1.78,-1.926],0.011,m.rubber);
  box(1.73,0.10,0.16,m.trim,0,2.12,-1.64,0,0,0,0.025);

  // Stamped bonnet seams and vents.
  for (const x of [-0.53,0.53]) {
    box(0.015,0.012,1.02,m.paintDark,x,1.437,1.22,0.1,0,0,0.003);
    box(0.22,0.045,0.60,m.paintDark,x,1.443,1.18,0.10,0,0,0.012);
    for (let i=0;i<4;i++) box(0.155,0.016,0.038,m.grille,x,1.472,0.99+i*0.095,0.1);
  }
  box(0.97,0.36,0.115,m.grille,0,1.119,2.267,0,0,0,0.055);
  for(let i=0;i<5;i++) box(0.89,0.026,0.025,m.steel,0,0.999+i*0.055,2.334,0,0,0,0.006);
  for (const x of [-0.79,0.79]) {
    box(0.34,0.295,0.105,m.lightCase,x,1.15,2.252,0,0,0,0.025);
    box(0.275,0.135,0.023,m.head,x,1.194,2.313,0,0,0,0.012);
    box(0.275,0.037,0.026,m.amber,x,1.079,2.316,0,0,0,0.008);
    box(0.26,0.077,0.036,m.head,x,0.748,2.409,0,0,0,0.015);
    // Tow hook housing (no winch cable or external dependency).
    box(0.115,0.072,0.056,m.steel,x,0.62,2.385,0,0,0,0.013);
  }
  box(0.51,0.108,0.098,m.underbody,0,0.77,2.433,0,0,0,0.021);
  box(0.31,0.050,0.026,m.brightSteel,0,0.78,2.493,0,0,0,0.006);

  // Rear tailgate & vertical lights, visible prominently from chase camera.
  box(1.66,0.46,0.15,m.paint,0,1.16,-2.20,0,0,0,0.045);
  box(1.48,0.13,0.022,m.enamel,0,1.375,-2.286,0,0,0,0.011);
  box(1.47,0.018,0.03,m.paintDark,0,0.918,-2.28);
  box(0.24,0.052,0.04,m.trim,-0.50,1.40,-2.291,0,0,0,0.015);
  for(const x of [-0.835,0.835]) {
    box(0.20,0.43,0.11,m.lightCase,x,1.14,-2.231,0,0,0,0.028);
    box(0.145,0.17,0.026,m.brake,x,1.265,-2.294,0,0,0,0.013);
    box(0.145,0.057,0.027,m.tail,x,1.132,-2.294,0,0,0,0.008);
    box(0.145,0.074,0.027,m.reverse,x,1.040,-2.294,0,0,0,0.008);
    box(0.10,0.04,0.031,m.amber,x,0.955,-2.30,0,0,0,0.007);
    box(0.128,0.075,0.052,m.steel,x,0.69,-2.398,0,0,0,0.02);
  }
  box(0.66,0.048,0.034,m.brake,0,2.10,-1.732,0,0,0,0.008);
  box(0.19,0.11,0.14,m.steel,-0.56,0.51,-2.23,0,0,0,0.02);
  cylinder(0.095,0.14,m.trim,-0.56,0.53,-2.33,Math.PI/2,0,0,14);

  // Expedition rack, traction panels, boxes, fabric roll & gear straps.
  for (const side of [-1,1]) {
    const x = side*0.72;
    tube([x,2.245,-1.49],[x,2.43,-1.49],0.034,m.underbody);
    tube([x,2.245,0.27],[x,2.43,0.27],0.034,m.underbody);
    tube([x,2.43,-1.49],[x,2.43,0.27],0.043,m.trim);
    tube([x,2.32,-1.49],[x,2.32,0.27],0.032,m.trim);
    tube([x,2.32,-1.50],[x,2.45,-1.38],0.031,m.trim);
  }
  for(let i=0;i<6;i++)
    tube([-0.72,2.30,-1.48+i*0.345],[0.72,2.30,-1.48+i*0.345],0.037,m.underbody);
  tube([-0.73,2.43,-1.5],[0.73,2.43,-1.5],0.038,m.trim);
  tube([-0.73,2.43,0.28],[0.73,2.43,0.28],0.038,m.trim);
  box(0.63,0.22,0.59,m.tarp,-0.33,2.435,-0.96,0,0,0,0.068);
  box(0.63,0.055,0.59,m.chalk,-0.33,2.56,-0.96,0,0,0,0.024);
  box(0.55,0.22,0.42,m.kit,0.36,2.43,-0.98,0,0,0,0.05);
  box(0.57,0.025,0.44,m.hiVis,0.36,2.551,-0.98,0,0,0,0.015);
  for (const x of [-0.53,-0.12,0.20,0.51]) {
    box(0.043,0.016,x<0?0.59:0.45,m.strap,x,2.58,-0.96);
    box(0.043,0.19,0.02,m.strap,x,2.46,x<0?-1.265:-1.20);
    box(0.043,0.19,0.02,m.strap,x,2.46,x<0?-0.655:-0.76);
  }
  cylinder(0.14,0.75,m.tarp,0,2.46,-0.32,0,0,Math.PI/2,16);
  for(const x of [-0.26,0.26]) cylinder(0.147,0.042,m.strap,x,2.46,-0.32,0,0,Math.PI/2,16);
  // Ribbed orange recovery/traction boards lashed to the rear edge of rack.
  box(0.63,0.043,0.34,m.kit,0.015,2.41,-1.45,0,0,0,0.018);
  for(let i=0;i<7;i++) box(0.045,0.027,0.30,m.hiVis,-0.24+i*0.085,2.443,-1.45,0,0,0,0.006);
  box(0.92,0.084,0.18,m.lightCase,0,2.32,0.31,0,0,0,0.024);
  for(const x of [-0.32,-0.115,0.115,0.32])
    box(0.16,0.068,0.186,m.amber,x,2.357,0.31,0,0,0,0.018);
  // A thin communications antenna set back from the cabin.
  cylinder(0.045,0.06,m.underbody,-0.66,2.31,-1.44);
  tube([-0.66,2.33,-1.44],[-0.66,2.72,-1.51],0.009,m.steel,5);

  // Wheel hubs around standardized pivot points.
  const wheelTemplates = {
    left: buildWheel(-1,m), right: buildWheel(1,m)
  };
  const wheels = [];
  for (const side of [-1,1]) for (const z of [-WHEEL_Z,WHEEL_Z]) {
    const pivot = new THREE.Group();
    pivot.position.set(side*WHEEL_X,RADIUS,z);
    const roll = wheelTemplates[side < 0 ? 'left' : 'right'].clone(true);
    pivot.add(roll);
    root.add(pivot);
    wheels.push({ pivot, roll, front:z>0, phase:(side+1)*1.3+z*0.4 });
  }
  const spare = wheelTemplates.right.clone(true);
  spare.scale.setScalar(0.82);
  spare.position.set(0.31,1.25,-2.39);
  spare.rotation.y = Math.PI/2;
  root.add(spare);
  box(0.39,0.32,0.16,m.underbody,0.31,1.25,-2.31,0,0,0,0.04);
  b.finish();
  installDecals(rigid);

  // One non-shadow-casting headlight illuminates the track ahead without incurring
  // multiple costly dynamic shadow passes. The local target moves with the vehicle.
  const headlight = new THREE.SpotLight(0xc9e5ff, 45, 26, 0.45, 0.7, 2);
  headlight.position.set(0,1.16,2.34);
  headlight.target.position.set(0,0.10,14);
  root.add(headlight,headlight.target);
  root.userData.length = 5.13;
  root.userData.width = 2.57;
  root.userData.wheelRadius = RADIUS;

  let wheelAngle = 0;
  let steering = 0;
  let brakeEmission = 0.7;
  function update({speed=0, steer=0, dt=0, throttle=0, brake=0, time=0} = {}) {
    // Robust to skipped frames or paused UI clocks.
    const step = THREE.MathUtils.clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const velocity = Number.isFinite(speed) ? speed : 0;
    const targetSteer = THREE.MathUtils.clamp(Number.isFinite(steer) ? steer : 0, -1, 1) * 0.53;
    steering = THREE.MathUtils.damp(steering,targetSteer,10,step);
    wheelAngle = (wheelAngle + velocity * step / RADIUS) % (Math.PI * 2);
    const articulation = Math.min(Math.abs(velocity)*0.0015, 0.021);
    for (const {pivot, roll, front, phase} of wheels) {
      pivot.rotation.y = front ? steering : 0;
      pivot.position.y = RADIUS + Math.sin(time*8+phase)*articulation;
      roll.rotation.x = wheelAngle;
    }
    const accelerating = Math.abs(throttle) > 0.1 ? 0.0 : 0.25;
    brakeEmission = THREE.MathUtils.damp(brakeEmission, 0.7 + 2.6*THREE.MathUtils.clamp(Math.abs(brake),0,1)+accelerating, 12,step);
    m.brake.emissiveIntensity = brakeEmission;
    m.amber.emissiveIntensity = 1.25 + 0.20*Math.sin(time*1.8);
  }
  return { root, update };
}
