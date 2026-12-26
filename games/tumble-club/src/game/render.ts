import { isNativeControl } from "./keyboardFocus.ts";
import { CourseResourceOwner } from "./courseResources";
import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import {
  canvasTexture,
  clamp,
  HudState,
  PALETTE,
  PlayerInput,
  sphereGeo,
  toyMat,
  WATER_Y,
} from "./core";
import { makePine, updateCourse } from "./course";
import { createBean, BeanVisual } from "./characters";
import { RaceSim, Racer } from "./sim";
import { LEVELS, LevelDef, Theme } from "./levels";
import { sfx } from "./audio";
import { batchCourse, batchStaticMeshes, type StaticBatches } from "./batching";
import { AdaptiveResolution, safeFrameDelta } from "./quality";
import { ImpactParticles } from "./impact";
import { Seascape } from "./seascape";
import { browserProgression, isCourse, type FinishSummary, type ProgressView } from "./progression";
import { GhostLibrary, GhostRecorder, type GhostClip, type GhostPose } from "./ghost";
import { GhostVisual } from "./ghostVisual";
import { HazardTelegraphs } from "./telegraphs";
import { StageArt } from "./stageArt";
import { RacePresentation, finishAge, settledFinish } from "./racePresentation";
import { RouteWayfinding, routeTelemetry } from "./routeWayfinding";
import { FestivalArt, type FestivalIsland } from "./festivalArt";
import { MechanicalArt } from "./mechanicalArt";
import { DeckFinish } from "./deckFinish";
import { createGlacierRidges } from "./glacierRidges.ts";
import { contactShadowProfile } from "./contactShadow";
import { practiceOptions, placePracticeRunner, PracticeSession, type PracticeOption } from "./practice";
import { ClubTour } from "./clubTour";
import { SessionSplitLibrary, SplitRecorder, summarizeSplits, type SplitRun, type SplitSummary } from "./sessionSplits";

const FIXED = 1 / 60;

export interface GameCallbacks {
  onHud: (hud: HudState) => void;
  onProgress?: (progress: ProgressView) => void;
}

/* ------------------------------------------------------------------ */
/*  Scenery helpers                                                    */
/* ------------------------------------------------------------------ */

function islandHeight(x: number, z: number, H: number, seed: number) {
  const r2 = x * x + z * z;
  const base = Math.max(0, 1 - r2);
  const n = Math.sin(x * 5.3 + seed) * Math.cos(z * 4.7 + seed * 1.7) * 0.09 + Math.sin(x * 11 + z * 9 + seed) * 0.03;
  return Math.pow(base, 1.35) * H + n * base * H - 0.6 * (1 - base);
}

function owned<T extends THREE.BufferGeometry>(geometry: T) {
  geometry.userData.own = true;
  return geometry;
}

// Sculpted single-mesh palm crown. Fronds have an arcing midrib and folded
// leaf edges rather than stretched ellipsoids. Vertex colors paint the veins.
function makePalm(height: number, rnd: () => number) {
  const g = new THREE.Group();
  const lean = (rnd() - 0.5) * 1.5;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(lean * 0.18, height * 0.4, 0),
    new THREE.Vector3(lean * 0.6, height * 0.75, 0),
    new THREE.Vector3(lean * 1.1, height, 0),
  ]);
  const trunkGeo = owned(new THREE.TubeGeometry(curve, 16, 0.21, 9));
  const tp = trunkGeo.attributes.position;
  const trunkColors: number[] = [];
  const barkC = new THREE.Color(), barkA = new THREE.Color(0x61482e), barkB = new THREE.Color(0xbd9563);
  const center = new THREE.Vector3();
  for(let i=0;i<tp.count;i++){
    const t=Math.floor(i/10)/16;
    curve.getPoint(t,center);
    const r=1.22-.58*t;
    tp.setXYZ(i,center.x+(tp.getX(i)-center.x)*r,center.y+(tp.getY(i)-center.y)*r,center.z+(tp.getZ(i)-center.z)*r);
    barkC.copy(barkA).lerp(barkB,.48 + .25*Math.cos(t*Math.PI*26) + .18*Math.sin(i*3.1));
    trunkColors.push(barkC.r,barkC.g,barkC.b);
  }
  trunkGeo.setAttribute("color",new THREE.Float32BufferAttribute(trunkColors,3));
  trunkGeo.computeVertexNormals();
  const trunk = new THREE.Mesh(trunkGeo, palmTrunkMat);
  trunk.castShadow = true;
  g.add(trunk);

  const top = curve.getPoint(1);
  const pos:number[]=[], color:number[]=[], ix:number[]=[];
  const leafDark=new THREE.Color(0x176e44), leafLight=new THREE.Color(0x7bc857), leafC=new THREE.Color();
  for(let i=0;i<11;i++){
    const angle=i/11*Math.PI*2+rnd()*.24, len=2.25+rnd()*.95, lift=.53+rnd()*.67;
    const cs=Math.cos(angle), sn=Math.sin(angle), base=pos.length/3;
    const segments=14;
    for(let j=0;j<=segments;j++){
      const t=j/segments, z=t*len;
      const yy=Math.sin(t*Math.PI)*lift-t*t*(.65+rnd()*.02);
      const width=Math.pow(Math.sin(Math.PI*t),.63)*(.42+.08*Math.sin(j*2.8));
      for(let edge=-1;edge<=1;edge++){
        const xx=edge*width;
        pos.push(cs*z-sn*xx, yy-Math.abs(edge)*width*.33, sn*z+cs*xx);
        leafC.copy(leafDark).lerp(leafLight,edge===0?.72:.26+.22*t+.12*Math.cos(j*1.8));
        color.push(leafC.r,leafC.g,leafC.b);
      }
      if(j<segments) for(let k=0;k<2;k++){
        const a=base+j*3+k,b=a+3;
        ix.push(a,b,a+1,a+1,b,b+1);
      }
    }
  }
  const geo=owned(new THREE.BufferGeometry());
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(color,3));
  geo.setIndex(ix);geo.computeVertexNormals();
  const crown=new THREE.Mesh(geo,palmLeafMat);
  crown.position.copy(top); crown.castShadow=true;g.add(crown);
  return g;
}

const palmTrunkMat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89});
const palmLeafMat = new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.76,side:THREE.DoubleSide, sheen:.65,sheenColor:new THREE.Color(0x73b947),sheenRoughness:.7});
const islandMat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9});
const iceMountainMat = new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.39,ior:1.31,clearcoat:.55,clearcoatRoughness:.35});
const volcanoMat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94});
const volcanoLavaMat = new THREE.MeshStandardMaterial({color:0xcf3603,emissive:0xff6013,emissiveIntensity:2.8,roughness:.7});
function makeIsland(radius: number, H: number, seed: number) {
  const g = new THREE.Group();
  const seg = 44;
  const geo = new THREE.PlaneGeometry(2, 2, seg, seg);
  geo.userData.own = true;
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xf0dcaa);
  const wet = new THREE.Color(0xc9b27c);
  const grass = new THREE.Color(0x58ac47);
  const dark = new THREE.Color(0x247446);
  const rock = new THREE.Color(0x8c8170);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = islandHeight(x, z, H, seed);
    pos.setY(i, h);
    const grassNoise = (Math.sin(x*11+z*7) * Math.cos(z*9-x*4) *.5+.5);
    c.copy(wet).lerp(sand,THREE.MathUtils.smoothstep(h,-.25,.18));
    c.lerp(grass.clone().lerp(dark,grassNoise*.53),THREE.MathUtils.smoothstep(h,.48,1.05));
    c.lerp(rock, THREE.MathUtils.smoothstep(h,H*.68,H*.97) * (.15 + grassNoise*.55));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, islandMat);
  mesh.scale.set(radius, 1, radius * 0.82);
  mesh.position.y = WATER_Y + 0.5;
  mesh.receiveShadow = true;
  g.add(mesh);
  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const palms = 5 + Math.floor(rnd() * 3);
  for (let i = 0; i < palms; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = 0.18 + rnd() * 0.38;
    const px = Math.cos(a) * rr;
    const pz = Math.sin(a) * rr;
    const palm = makePalm(3.6 + rnd() * 2.2, rnd);
    palm.position.set(px * radius, WATER_Y + 0.5 + islandHeight(px, pz, H, seed) - 0.1, pz * radius * 0.82);
    palm.rotation.y = rnd() * 6;
    g.add(palm);
  }
  return g;
}

function cloudTexture() {
  // Original locally painted cumulus billboard, with a denser underside,
  // broad translucent lobe edges and brighter upper-lit cores rather than
  // a handful of uniformly gray soft blobs.
  return canvasTexture(512,256,ctx=>{
    ctx.clearRect(0,0,512,256);
    let seed=5;
    const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    const lobes:Array<{x:number;y:number;r:number}>=[];
    for(let i=0;i<15;i++){
      const x=62+rnd()*388, y=142-48*Math.sin(x/512*Math.PI)+(rnd()-.5)*39;
      lobes.push({x,y,r:35+rnd()*35});
    }
    lobes.sort((a,b)=>b.y-a.y);
    for(const {x,y,r} of lobes){
      const shade=ctx.createRadialGradient(x,y+r*.17,r*.08,x,y+r*.17,r*1.05);
      shade.addColorStop(0,"rgba(174,197,214,.67)");
      shade.addColorStop(.5,"rgba(210,225,234,.48)");
      shade.addColorStop(.82,"rgba(228,239,245,.14)");
      shade.addColorStop(1,"rgba(255,255,255,0)");
      ctx.fillStyle=shade;ctx.fillRect(x-r*1.2,y-r*.95,r*2.4,r*2.15);
      const highlight=ctx.createRadialGradient(x-r*.10,y-r*.29,r*.05,x,y-r*.07,r);
      highlight.addColorStop(0,"rgba(255,255,255,.94)");
      highlight.addColorStop(.52,"rgba(255,255,255,.72)");
      highlight.addColorStop(.82,"rgba(248,252,255,.32)");
      highlight.addColorStop(1,"rgba(236,246,251,0)");
      ctx.fillStyle=highlight;ctx.fillRect(x-r*1.15,y-r*1.15,2.3*r,2.3*r);
    }
  });
}

function glowTexture(inner: string, outer: string) {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, inner);
    g.addColorStop(0.18, inner);
    g.addColorStop(0.22, outer);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** Hand-shaped angular glacier/volcano silhouettes using a shared radial
 * profile so snow strata and lava channels follow the actual rock surface. */
function mountainProfile(radius:number, height:number, seed:number, ice:boolean) {
  const n=ice?12:24;
  const levels=ice?[0,.17,.48,.76,.95,1]:[0,.12,.39,.63,.82,.96,1];
  const radii=ice?[1,1.06,.77,.56,.33,.14]:[1,.94,.68,.49,.36,.27,.22];
  const verts:THREE.Vector3[][]=[];
  const rnd=(a:number)=> (Math.sin(a*91.73+seed*2.7)*17923.173)%1;
  for(let j=0;j<levels.length;j++){
    const row:THREE.Vector3[]=[];
    for(let i=0;i<n;i++){
      const a=i/n*Math.PI*2, radial=(1+.15*Math.sin(a*3+seed)+.08*Math.sin(a*7+seed*.32)+rnd(i+j*19)*.1);
      const r=radius*radii[j]*radial;
      const y=WATER_Y+height*levels[j]-.6+height*(j===0?0: j===levels.length-1?.035:.06)*Math.sin(i*2.1+seed+j*.86);
      row.push(new THREE.Vector3(Math.cos(a)*r,y,Math.sin(a)*r*(ice?.83:.94)));
    }
    verts.push(row);
  }
  const pos:number[]=[], col:number[]=[];
  const dark=new THREE.Color(ice?0x3778ac:0x27282a), middle=new THREE.Color(ice?0x79c7e2:0x54413a);
  const bright=new THREE.Color(ice?0xf5fdff:0x807060), cc=new THREE.Color();
  function tri(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,j:number,i:number){
    const variation=.26+.34*(Math.sin(i*94.6+j*7+seed)+1)*.5;
    cc.copy(dark).lerp(middle,variation+Math.min(.32,j*.06));
    if(ice && j>=levels.length-3)cc.lerp(bright,j===levels.length-2?.95:.55+variation*.35);
    if(!ice)cc.lerp(bright,.05+.17*Math.sin(j*2.4+1)**2);
    for(const v of [a,b,c]){pos.push(v.x,v.y,v.z);col.push(cc.r,cc.g,cc.b);}
  }
  for(let j=0;j<verts.length-1;j++)for(let i=0;i<n;i++){
    const next=(i+1)%n;
    tri(verts[j][i],verts[j+1][i],verts[j][next],j,i);
    tri(verts[j+1][i],verts[j+1][next],verts[j][next],j,i+.2);
  }
  if(ice){
    const row=verts.at(-1)!;
    const peak=new THREE.Vector3(0,WATER_Y+height*1.05-.6,0);
    for(let i=0;i<n;i++)tri(row[i],peak,row[(i+1)%n],levels.length-2,i);
  }
  const geo=owned(new THREE.BufferGeometry());
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,ice?iceMountainMat:volcanoMat);
  mesh.castShadow=true;mesh.receiveShadow=true;
  return {mesh,verts,n};
}
function makeIceberg(radius:number,seed:number) {
  const group=new THREE.Group();
  const height=radius*(.74+.14*Math.sin(seed*1.7));
  const main=mountainProfile(radius,height,seed,true);
  group.add(main.mesh);
  for(let i=0;i<2;i++){
    const a=i*2.6+seed;
    const fragment=mountainProfile(radius*(.30+i*.08),height*(.24+i*.15),seed+i+11,true).mesh;
    fragment.position.set(Math.cos(a)*radius*.88,0,Math.sin(a)*radius*.79);
    group.add(fragment);
  }
  if(radius>13){
    for(let i=0;i<3;i++){
      const a=i*2.1+seed;
      const pine=makePine(1.3+i*.28);
      pine.position.set(Math.cos(a)*radius*.16,WATER_Y+height*.93-.6,Math.sin(a)*radius*.14);
      pine.rotation.y=a;group.add(pine);
    }
  }
  return group;
}
function makeVolcano(radius:number,seed:number,smokeTex:THREE.Texture) {
  const group=new THREE.Group();
  const h=radius*(1.03+.27*Math.sin(seed*1.2));
  const {mesh,verts,n}=mountainProfile(radius,h,seed,false);
  group.add(mesh);
  const rim=verts.at(-1)!;
  const craterGeo=owned(new THREE.BufferGeometry()), craterPos:number[]=[];
  const center=new THREE.Vector3(0,WATER_Y+h-.83,0);
  for(let i=0;i<n;i++)for(const v of [rim[i],center,rim[(i+1)%n]])craterPos.push(v.x,v.y,v.z);
  craterGeo.setAttribute("position",new THREE.Float32BufferAttribute(craterPos,3));craterGeo.computeVertexNormals();
  const crater=new THREE.Mesh(craterGeo,volcanoLavaMat);group.add(crater);

  // Lava ribbon follows the actual segmented mountain rather than floating
  // rectangular bars, including widening at its lower toe.
  const streamPos:number[]=[];
  for(let s=0;s<4;s++){
    const index=(s*6+Math.round(seed)%n)%n, next=(index+1)%n;
    const rows:THREE.Vector3[][]=[];
    for(let j=0;j<verts.length;j++){
      const a=verts[j][index], b=verts[j][next], middle=.35+.15*Math.sin(seed+j*1.7+s);
      const width=.16+.14*(1-j/(verts.length-1));
      rows.push([-1,1].map(side=>a.clone().lerp(b,middle+width*side).add(new THREE.Vector3(Math.cos(index/n*Math.PI*2)*.06,.075,Math.sin(index/n*Math.PI*2)*.06))));
    }
    for(let j=0;j<rows.length-1;j++){
      for(const v of [rows[j][0],rows[j+1][0],rows[j][1],rows[j+1][0],rows[j+1][1],rows[j][1]])streamPos.push(v.x,v.y,v.z);
    }
  }
  const streamsGeo=owned(new THREE.BufferGeometry());
  streamsGeo.setAttribute("position",new THREE.Float32BufferAttribute(streamPos,3));streamsGeo.computeVertexNormals();
  const streams=new THREE.Mesh(streamsGeo,volcanoLavaMat);group.add(streams);
  for(let i=0;i<2;i++){
    const smoke=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,color:0x625049,transparent:true,opacity:.58-i*.15,depthWrite:false}));
    smoke.position.set(i*radius*.21,WATER_Y+h+radius*(.38+i*.49),0);
    smoke.scale.set(radius*(1.1+i*.48),radius*(.74+i*.41),1);
    group.add(smoke);
  }
  return group;
}

/* ------------------------------------------------------------------ */
/*  Game                                                               */
/* ------------------------------------------------------------------ */

export class Game {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sim: RaceSim;
  beans: BeanVisual[] = [];
  mode: "title" | "playing" = "title";
  paused = false;
  levelIndex = 0;
  private canvas: HTMLCanvasElement;
  private cb: GameCallbacks;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private titleTime = 0;
  private hudTimer = 0;
  private keys = new Set<string>();
  private input: PlayerInput = { x: 0, z: 0, jump: false, jumpPressed: false, dive: false, kick: false };
  private camPos = new THREE.Vector3(0, 9, 26);
  private camLook = new THREE.Vector3(0, 1.5, 0);
  private focusY = 0;
  private lookLift = 0;
  private sun: THREE.DirectionalLight;
  private fill: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private sky: Sky;
  private stars: THREE.Points;
  private moon: THREE.Sprite;
  private sea = new Seascape();
  private scenery = new THREE.Group();
  private floaters: { m: THREE.Object3D; y: number; ph: number }[] = [];
  private cloudSprites: THREE.Sprite[] = [];
  private smokeTex: THREE.Texture;
  private particles: THREE.Points | null = null;
  private particlePos: Float32Array | null = null;
  private particleSpd: Float32Array | null = null;
  private atmosphereTex: THREE.Texture | null = null;
  private forgeGlow: THREE.PointLight;
  private beanLight: THREE.PointLight;
  private pmrem: THREE.PMREMGenerator;
  private envCache = new Map<string, THREE.WebGLRenderTarget>();
  private courseBatches: StaticBatches | null = null;
  private courseResources:CourseResourceOwner|null=null;
  private retiredCourseResources:CourseResourceOwner[]=[];
  private sceneryBatches: StaticBatches | null = null;
  private sceneryGeometries = new Set<THREE.BufferGeometry>();
  private sceneryMaterials = new Set<THREE.Material>();
  private effectMeshes: THREE.Mesh[] = [];
  private impactFX = new ImpactParticles();
  private disposed = false;
  private onKeyDown: (e: KeyboardEvent) => void;
  private onKeyUp: (e: KeyboardEvent) => void;
  private onResize: () => void;
  private onBlur: () => void;
  private onVisibility: () => void;
  private snapCamera = true;
  private pixelRatio = 1;
  private quality = new AdaptiveResolution();
  private progression = browserProgression();
  private currentResult: FinishSummary | null = null;
  private raceSerial = 0;
  private practice:PracticeSession|null=null;
  private tour:ClubTour|null=null;
  private ghostRuns = new GhostLibrary();
  private splitLibrary = new SessionSplitLibrary();
  private splitRecorder = new SplitRecorder();
  private splitReference: SplitRun|null = null;
  private finishedSplits: SplitRun|null = null;
  private splitResult: SplitSummary|null = null;
  private ghostRecorder = new GhostRecorder();
  private ghostVisual: GhostVisual | null = null;
  private ghostEnabled = false;
  private finishedClip: GhostClip | null = null;
  private recordedFinish = false;
  private lastPenalty = 0;
  private ghostPose: GhostPose = {x:0,y:0,z:0,yaw:0};
  private hazards = new HazardTelegraphs();
  private stageArt: StageArt;
  private racePresentation = new RacePresentation();
  private routeWayfinding = new RouteWayfinding();
  private festival = new FestivalArt();
  private mechanical = new MechanicalArt();
  private deckFinish = new DeckFinish();
  private reducedMotion = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

  constructor(canvas: HTMLCanvasElement, cb: GameCallbacks, levelIndex = 0) {
    this.canvas = canvas;
    this.cb = cb;
    this.levelIndex = levelIndex;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.pixelRatio = this.quality.pixelRatio(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = true;
    // r187 removed PCFSoftShadowMap; PCF is the supported soft filter.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xc4e4ee, 90, 330);
    this.camera = new THREE.PerspectiveCamera(56, 1, 0.1, 700);
    this.camera.position.copy(this.camPos);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    this.sky = new Sky();
    this.sky.scale.setScalar(400);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    // stars (night only)
    const starGeo = new THREE.BufferGeometry();
    const sp = new Float32Array(900 * 3);
    let seed = 99;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 900; i++) {
      const u = rnd() * Math.PI * 2;
      const v = Math.acos(0.04 + rnd() * 0.96);
      sp[i * 3] = Math.sin(v) * Math.cos(u) * 380;
      sp[i * 3 + 1] = Math.cos(v) * 380;
      sp[i * 3 + 2] = Math.sin(v) * Math.sin(u) * 380;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.8, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.stars.renderOrder = -9;
    this.scene.add(this.stars);

    this.moon = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture("rgba(255,252,240,1)", "rgba(190,210,255,0.35)"), fog: false, depthWrite: false, transparent: true }),
    );
    this.moon.scale.setScalar(60);
    this.moon.renderOrder = -8;
    this.scene.add(this.moon);

    this.hemi = new THREE.HemisphereLight(0xcfeaff, 0x3aa8a4, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 3.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 150;
    this.sun.shadow.camera.left = -34;
    this.sun.shadow.camera.right = 34;
    this.sun.shadow.camera.top = 34;
    this.sun.shadow.camera.bottom = -34;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.fill = new THREE.DirectionalLight(0xcfe9ff, 0.35);
    this.fill.position.set(-6, 10, 24);
    this.scene.add(this.fill);

    this.scene.add(this.sea.mesh);

    this.smokeTex = cloudTexture();
    this.forgeGlow = new THREE.PointLight(0xff6a2a, 0, 46, 1.8);
    this.scene.add(this.forgeGlow);
    // soft key light riding above the player so the beans stay readable in every world
    this.beanLight = new THREE.PointLight(0xfff2dc, 16, 11, 1.6);
    this.scene.add(this.beanLight);

    this.scene.add(this.scenery);
    this.scene.add(this.festival.group);
    this.buildClouds();

    this.sim = new RaceSim(LEVELS[levelIndex]);
    this.courseResources=new CourseResourceOwner(this.sim.course.group);
    this.stageArt = new StageArt();
    this.stageArt.dress(this.sim.course);
    this.mechanical.dress(this.sim.course);
    this.deckFinish.dress(this.sim.course);
    this.routeWayfinding.dress(this.sim.course);
    this.courseBatches = batchCourse(this.sim.course);
    this.scene.add(this.sim.course.group);
    this.applyTheme(this.sim.level.theme);
    this.buildScenery();

    for (const r of this.sim.racers) {
      const b = createBean(r.def, r.isPlayer);
      this.beans.push(b);
      this.scene.add(b.root);
      this.scene.add(b.shadow);
      if (b.ring) this.scene.add(b.ring);
    }

    const ringGeo = new THREE.RingGeometry(0.55, 0.78, 32);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.renderOrder = 5;
      this.scene.add(m);
      this.effectMeshes.push(m);
    }

    this.scene.add(this.impactFX.points);
    this.scene.add(this.hazards.group);
    this.scene.add(this.stageArt.sparks);
    this.scene.add(this.racePresentation.group);
    this.scene.add(this.routeWayfinding.group);
    // All original scene/bean creation and animation seeds are complete.
    // Only repeated decorative hat children now share local indexed draws.
    this.beans.forEach(b=>b.optimizeHat());
    this.onKeyDown = (e) => this.handleKey(e, true);
    this.onKeyUp = (e) => this.handleKey(e, false);
    this.onResize = () => { this.quality.resetTiming(); this.applyQuality(); if(this.paused) this.renderer.render(this.scene,this.camera); };
    this.onBlur = () => this.resetInput();
    this.onVisibility = () => {
      this.resetInput();
      this.last = performance.now();
      this.acc = 0;
      this.quality.resetTiming();
    };
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("resize", this.onResize);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.resize();
    this.last = performance.now();
    this.loop(this.last);
    this.pushHud();
    this.emitProgress();
  }

  /* ---------------------------------------------------------------- */
  /*  Themes, sky and environment                                      */
  /* ---------------------------------------------------------------- */

  private sunVector(elevDeg: number, azDeg: number) {
    const phi = THREE.MathUtils.degToRad(90 - elevDeg);
    const theta = THREE.MathUtils.degToRad(azDeg);
    return new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
  }

  private skyUniforms(sky: Sky, t: Theme, sunDir: THREE.Vector3) {
    const u = sky.material.uniforms;
    u["turbidity"].value = t.turbidity;
    u["rayleigh"].value = t.rayleigh;
    u["mieCoefficient"].value = t.mie;
    u["mieDirectionalG"].value = t.mieG;
    u["sunPosition"].value.copy(sunDir);
  }

  private applyTheme(t: Theme) {
    const skyDir = this.sunVector(t.sunElevation, t.sunAzimuth);
    this.skyUniforms(this.sky, t, skyDir);
    this.renderer.toneMappingExposure = t.exposure;

    // image based lighting generated from the same procedural sky
    let env = this.envCache.get(t.id);
    if (!env) {
      const envScene = new THREE.Scene();
      const es = new Sky();
      es.scale.setScalar(80);
      this.skyUniforms(es, t, skyDir);
      envScene.add(es);
      if (t.stars) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 12), new THREE.MeshBasicMaterial({ color: 0xdfe8ff }));
        lamp.position.copy(this.sunVector(t.lightElevation, t.sunAzimuth)).multiplyScalar(30);
        envScene.add(lamp);
      }
      env = this.pmrem.fromScene(envScene, 0.02, 0.1, 100);
      this.envCache.set(t.id, env);
      es.geometry.dispose();
      (es.material as THREE.Material).dispose();
    }
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = t.envIntensity;

    const lightDir = this.sunVector(t.lightElevation, t.sunAzimuth);
    this.sun.userData.dir = lightDir;
    this.sun.color.setHex(t.sunColor);
    this.sun.intensity = t.sunIntensity;
    this.hemi.color.setHex(t.hemiSky);
    this.hemi.groundColor.setHex(t.hemiGround);
    this.hemi.intensity = t.hemiIntensity;
    this.fill.color.setHex(t.fillColor);
    this.fill.intensity = t.fillIntensity;
    this.beanLight.intensity = t.id === "forge" ? 13 : 9;

    (this.scene.fog as THREE.Fog).color.setHex(t.fogColor);
    (this.scene.fog as THREE.Fog).near = t.fogNear;
    (this.scene.fog as THREE.Fog).far = t.fogFar;
    const style = this.sim.level.style;
    this.sea.apply(t, style, env.texture);
    this.stars.visible = t.stars;
    this.moon.visible = t.stars;
    if (t.stars) this.moon.userData.dir = this.sunVector(t.lightElevation + 6, t.sunAzimuth);
    (this.moon.material as THREE.SpriteMaterial).color.setHex(style === "forge" ? 0xff9a6a : 0xffffff);
    for (const s of this.cloudSprites) (s.material as THREE.SpriteMaterial).color.setHex(t.cloudTint);
    document.documentElement.style.setProperty("--vignette", String(t.vignette));
  }

  private buildClouds() {
    const tex = cloudTexture();
    const spots: [number, number, number, number][] = [
      [-70, 48, -40, 120],
      [60, 56, -110, 150],
      [-90, 44, -190, 130],
      [75, 60, -260, 160],
      [-40, 62, -330, 140],
      [95, 50, -60, 110],
      [-20, 70, -150, 170],
      [20, 66, 40, 140],
    ];
    for (const [x, y, z, s] of spots) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, depthWrite: false, fog: false, opacity: 0.73, toneMapped: false }));
      sp.position.set(x, y + 12, z);
      sp.scale.set(s * .75, s * .34, 1);
      sp.renderOrder = -7;
      this.scene.add(sp);
      this.cloudSprites.push(sp);
    }
  }

  private disposeScenery() {
    this.sceneryBatches?.dispose();
    this.sceneryBatches = null;
    for(const geometry of this.sceneryGeometries) geometry.dispose();
    for(const material of this.sceneryMaterials) material.dispose();
    this.sceneryGeometries.clear();
    this.sceneryMaterials.clear();
    this.scenery.clear();
  }

  private buildScenery() {
    this.disposeScenery();
    this.floaters = [];
    const course = this.sim.course;
    const style = this.sim.level.style;
    const len = Math.abs(course.finishZ) + 20;
    // water follows the course
    const mid = -len * 0.45;
    this.sea.mesh.position.set(0, WATER_Y, mid);

    let seed = 1337 + this.levelIndex * 77;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const count = Math.max(5, Math.round(len / 55));
    const festivalIslands:FestivalIsland[]=[];
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      // Distinct nearby landmarks are visible from the chase camera, without
      // putting non-colliding scenery into the course's playable corridor.
      const x = side * (i < 3 ? 38 + rnd() * 16 : 61 + rnd() * 48);
      const z = 8 - (i / count) * (len + 50) - rnd() * 20;
      const radius = style === "frost" ? 11 + rnd() * 6 : style === "forge" ? 12 + rnd() * 9 : 13 + rnd() * 10;
      festivalIslands.push({x,z,r:radius*(style==="cove"?1.06:1.25)});
      const obj = style === "frost"
          ? makeIceberg(radius, 1 + i * 3 + this.levelIndex)
          : style === "forge"
            ? makeVolcano(radius, 1 + i * 3 + this.levelIndex, this.smokeTex)
            : makeIsland(radius, 4 + rnd() * 3.4, 1 + i * 3 + this.levelIndex);
      if (style === "cove") {
        const coast = this.sea.coast(radius, i*3+1);
        coast.position.y = WATER_Y;
        obj.add(coast);
      }
      obj.position.x += x;
      obj.position.z += z;
      obj.rotation.y = rnd() * 6;
      this.scenery.add(obj);
    }
    // floating markers bobbing beside the course
    if (style === "cove") {
      const buoyGeo = sphereGeo(0.55, 16, 12);
      const buoyMats = [toyMat(PALETTE.coral, { rough: 0.35, clearcoat: 0.8 }), toyMat(PALETTE.cream, { rough: 0.35, clearcoat: 0.8 })];
      const n = Math.round(len / 9);
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const m = new THREE.Mesh(buoyGeo, buoyMats[i % 3 === 0 ? 0 : 1]);
        m.position.set(side * (17 + rnd() * 24), WATER_Y + 0.3, 10 - rnd() * (len + 20));
        m.scale.y = 0.85;
        m.castShadow = true;
        this.scenery.add(m);
        this.floaters.push({ m, y: m.position.y, ph: rnd() * 6 });
      }
    } else if (style === "frost") {
      const n = Math.round(len / 11);
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const r = 1 + rnd() * 2.2;
        const chunk = new THREE.Mesh(
          owned(new THREE.CylinderGeometry(r, r * 1.15, 0.7, 9)),
          toyMat(0xf2f9ff, { rough: 0.5, clearcoat: 0.4 }),
        );
        chunk.position.set(side * (16 + rnd() * 26), WATER_Y + 0.15, 10 - rnd() * (len + 20));
        chunk.rotation.y = rnd() * 6;
        chunk.castShadow = true;
        this.scenery.add(chunk);
        this.floaters.push({ m: chunk, y: chunk.position.y, ph: rnd() * 6 });
      }
    } else {
      const emberMat = new THREE.MeshStandardMaterial({ color: 0x2a0d05, emissive: 0xff5a1a, emissiveIntensity: 2.0, roughness: 0.6 });
      const rockMat = toyMat(0x2b2b33, { rough: 0.9 });
      const n = Math.round(len / 11);
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const g = new THREE.Group();
        const rock = new THREE.Mesh(owned(new THREE.DodecahedronGeometry(0.7 + rnd() * 0.7, 0)), rockMat);
        rock.scale.y = 0.6;
        g.add(rock);
        const ember = new THREE.Mesh(sphereGeo(0.42, 12, 8), emberMat);
        ember.position.y = 0.45;
        g.add(ember);
        g.position.set(side * (16 + rnd() * 26), WATER_Y + 0.25, 10 - rnd() * (len + 20));
        this.scenery.add(g);
        this.floaters.push({ m: g, y: g.position.y, ph: rnd() * 6 });
      }
      // basalt spires rising from the lava
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1;
        const h = 8 + rnd() * 14;
        const spire = new THREE.Mesh(owned(new THREE.ConeGeometry(1.6 + rnd() * 1.4, h, 7)), rockMat);
        spire.position.set(side * (30 + rnd() * 30), WATER_Y + h / 2 - 1, 10 - rnd() * (len + 20));
        spire.castShadow = true;
        this.scenery.add(spire);
      }
    }
    this.buildParticles(style);
    this.scenery.traverse(o=>{
      if(o instanceof THREE.Mesh && o.geometry.userData.own)this.sceneryGeometries.add(o.geometry);
      if(o instanceof THREE.Sprite)this.sceneryMaterials.add(o.material);
    });
    this.sceneryBatches = batchStaticMeshes(this.scenery, new Set(this.floaters.map(f => f.m)), 28);
    this.festival.dress(course,festivalIslands);
    if(style==="frost"){
      // Add distant-only art after every existing authored near prop,
      // particle and festival allocation; their original RNG and geometry
      // are unchanged. This remains an owned, shadowless static mesh.
      const ridges=createGlacierRidges(len);
      this.scenery.add(ridges);
      this.sceneryGeometries.add(ridges.geometry);
      this.sceneryMaterials.add(ridges.material);
    }
  }

  private buildParticles(style: "cove" | "frost" | "forge") {
    if (this.particles) {
      this.scene.remove(this.particles);
      this.particles.geometry.dispose();
      (this.particles.material as THREE.Material).dispose();
      this.particles = null;
      this.particlePos = null;
      this.particleSpd = null;
    }
    if (style === "cove") return;
    if (!this.atmosphereTex) this.atmosphereTex = canvasTexture(64,64,ctx=>{
      const g=ctx.createRadialGradient(32,32,0,32,32,31);
      g.addColorStop(0,"rgba(255,255,255,1)");
      g.addColorStop(.22,"rgba(255,255,255,.94)");
      g.addColorStop(.48,"rgba(255,255,255,.56)");
      g.addColorStop(1,"rgba(255,255,255,0)");
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    });
    const N = 550;
    const pos = new Float32Array(N * 3);
    const spd = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 45 - 5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      spd[i] = style === "frost" ? 2 + Math.random() * 3.5 : 1.5 + Math.random() * 3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat =
      style === "frost"
        ? new THREE.PointsMaterial({ map:this.atmosphereTex, color:0xeaf7ff, size:.43, transparent:true, opacity:.85, depthWrite:false, toneMapped:false })
        : new THREE.PointsMaterial({
            map: this.atmosphereTex,
            color: 0xff9d47,
            size: .43,
            transparent: true,
            opacity: 0.95,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
    this.particles = new THREE.Points(geo, mat);
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 6;
    this.scene.add(this.particles);
    this.particlePos = pos;
    this.particleSpd = spd;
  }

  /** Swap to another level (rebuilds the course and re-lights the world). */
  setLevel(index: number, preserveTour = false) {
    const i = clamp(index, 0, LEVELS.length - 1);
    const old = this.sim.course.group;
    if(this.courseResources)this.retiredCourseResources.push(this.courseResources);
    this.courseResources=null;
    this.courseBatches?.dispose();
    this.scene.remove(old);
    this.sim.clearBallMeshes();
    this.levelIndex = i;
    this.practice=null;
    if(!preserveTour)this.tour=null;
    this.sim = new RaceSim(LEVELS[i]);
    this.courseResources=new CourseResourceOwner(this.sim.course.group);
    this.stageArt.dress(this.sim.course);
    this.mechanical.dress(this.sim.course);
    this.deckFinish.dress(this.sim.course);
    this.routeWayfinding.dress(this.sim.course);
    this.courseBatches = batchCourse(this.sim.course);
    this.scene.add(this.sim.course.group);
    this.releaseRetiredCourseResources();
    this.beans.forEach(b=>b.resetPose());
    this.setSoloVisuals(false);
    this.applyTheme(LEVELS[i].theme);
    this.buildScenery();
    this.mode = "title";
    this.paused = false;
    this.currentResult = null;
    this.ghostRecorder.reset();
    this.splitRecorder.reset(this.sim.course.checkpoints.length);
    this.splitReference=this.splitLibrary.get(this.level.id,this.sim.course.checkpoints.length);
    this.finishedSplits=null;this.splitResult=null;
    this.finishedClip = null;
    this.recordedFinish = false;
    this.lastPenalty = 0;
    this.ghostVisual?.hide();
    this.hazards.reset();
    this.impactFX.reset();
    this.racePresentation.reset();
    this.routeWayfinding.reset();
    this.snapCamera = true;
    this.resetInput();
    this.quality.resetTiming();
    this.pushHud();
    this.emitProgress();
  }

  get level(): LevelDef {
    return this.sim.level;
  }

  /* ---------------------------------------------------------------- */

  private handleKey(e: KeyboardEvent, down: boolean) {
    const code = e.code;
    if(this.paused && down) return;
    const ui=isNativeControl(e.target);
    if(down&&ui)return;
    const tracked = [
      "KeyW", "KeyA", "KeyS", "KeyD",
      "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
      "Space", "ShiftLeft", "ShiftRight", "KeyK", "Enter",
    ];
    if (!tracked.includes(code)) return;
    if (!ui && ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) e.preventDefault();
    if (down) {
      if (e.repeat) return;
      this.keys.add(code);
      if (code === "Space") this.input.jumpPressed = true;
      if (code === "ShiftLeft" || code === "ShiftRight") this.input.dive = true;
      if (code === "KeyK") this.input.kick = true;
      sfx.unlock();
    } else {
      this.keys.delete(code);
    }
  }

  setVirtual(key: "up" | "down" | "left" | "right" | "jump" | "dive" | "kick", down: boolean) {
    if(this.paused && down) return;
    const map: Record<string, string> = {
      up: "KeyW",
      down: "KeyS",
      left: "KeyA",
      right: "KeyD",
      jump: "Space",
      dive: "ShiftLeft",
      kick: "KeyK",
    };
    const code = map[key];
    if (down) {
      this.keys.add(code);
      if (key === "jump") this.input.jumpPressed = true;
      if (key === "dive") this.input.dive = true;
      if (key === "kick") this.input.kick = true;
      sfx.unlock();
    } else {
      this.keys.delete(code);
    }
  }

  cancelVirtual(key: "up" | "down" | "left" | "right" | "jump" | "dive" | "kick") {
    this.setVirtual(key, false);
    if (key === "jump") this.input.jumpPressed = false;
    if (key === "dive") this.input.dive = false;
    if (key === "kick") this.input.kick = false;
  }

  /** Freeze the fixed-step clock as well as visual animation; never bank time or input. */
  setPaused(value: boolean) {
    this.paused = value && this.mode === "playing" && this.sim.phase !== "finished"&&!this.practice?.complete;
    this.resetInput();
    this.acc = 0;
    this.last = performance.now();
    this.quality.resetTiming();
    return this.paused;
  }

  private resetInput() {
    this.keys.clear();
    this.input.x = this.input.z = 0;
    this.input.jump = this.input.jumpPressed = this.input.dive = this.input.kick = false;
  }

  private readInput() {
    const k = this.keys;
    let x = 0;
    let z = 0;
    if (k.has("KeyA") || k.has("ArrowLeft")) x -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) x += 1;
    if (k.has("KeyW") || k.has("ArrowUp")) z -= 1;
    if (k.has("KeyS") || k.has("ArrowDown")) z += 1;
    this.input.x = clamp(x, -1, 1);
    this.input.z = clamp(z, -1, 1);
    this.input.jump = k.has("Space");
    return this.input;
  }

  /* ---------------------------------------------------------------- */

  play() {
    if(this.tour&&(this.tour.awaitingNext||this.tour.complete))return;
    // Practice may advance cumulative hazard phases (the existing
    // spinner angle deliberately evolves across an ordinary reset).
    // Returning to ranked mode uses the same fresh-course boundary as
    // Course Select; never inherit the solo practice world. Existing
    // ordinary ranked replays continue their original reset behavior.
    if(this.practice)this.setLevel(this.levelIndex);
    this.beginRun(null);
  }

  startTour():boolean {
    if(this.mode!=="title"||this.practice||this.tour)return false;
    this.setLevel(0);
    this.tour=new ClubTour();
    return this.beginRun(null);
  }

  advanceTour():boolean {
    if(!this.tour||this.practice||this.mode!=="playing"||this.sim.phase!=="finished"||!this.currentResult||!this.tour.awaitingNext)return false;
    const next=this.tour.view().nextCourse;
    const index=LEVELS.findIndex(l=>l.id===next);
    if(index<0||!this.tour.advance())return false;
    this.setLevel(index,true);
    return this.beginRun(null);
  }

  startPractice(startIndex:number):boolean {
    if(this.tour||this.mode!=="title"&&!this.practice)return false;
    const options=practiceOptions(this.sim.course),option=options.find(o=>o.startIndex===startIndex);
    if(!option)return false;
    this.beginRun(option,options);
    return this.practice!==null;
  }

  restartRun(){
    if(this.practice)this.startPractice(this.practice.option.startIndex);
    else this.play();
  }

  private setSoloVisuals(solo:boolean){
    this.beans.forEach((b,i)=>{
      b.root.visible=!solo||i===0;b.shadow.visible=!solo||i===0;
      if(b.ring)b.ring.visible=!solo||i===0;
    });
  }

  private beginRun(option:PracticeOption|null,options:readonly PracticeOption[]=[]):boolean {
    // The tour owns exactly one live normal run per expected course.
    // A retry arms a new serial; the old unfinished attempt cannot score.
    if(this.tour&&(option||!this.tour.arm(this.level.id,this.raceSerial+1)))return false;
    sfx.unlock();
    sfx.countdown(3);
    const wasPractice=!!this.practice;
    this.practice=null;
    this.sim.reset();
    if(wasPractice)this.sim.autoPlay=false;
    if(option){
      if(!placePracticeRunner(this.sim,option)){
        // A stale/unavailable option must never unexpectedly start a
        // ranked race. Keep the course menu and allow another selection.
        this.mode="title";this.paused=false;this.setSoloVisuals(false);
        this.resetInput();this.pushHud();return false;
      }
      this.practice=new PracticeSession(option,options);
    }
    this.beans.forEach(b=>b.resetPose());
    this.setSoloVisuals(!!this.practice);
    this.raceSerial++;
    this.currentResult = null;
    this.ghostRecorder.reset();
    this.splitRecorder.reset(this.sim.course.checkpoints.length);
    this.splitReference=this.practice?null:this.splitLibrary.get(this.level.id,this.sim.course.checkpoints.length);
    this.finishedSplits=null;this.splitResult=null;
    this.finishedClip = null;
    this.recordedFinish = false;
    this.lastPenalty = 0;
    this.ghostVisual?.hide();
    this.hazards.reset();
    this.paused = false;
    this.resetInput();
    this.impactFX.reset();
    this.racePresentation.reset();
    this.routeWayfinding.reset();
    this.mode = "playing";
    this.snapCamera = true;
    this.acc = 0;
    this.quality.resetTiming();
    this.pushHud();
    this.emitProgress();
    return true;
  }

  setMuted(m: boolean) {
    sfx.setMuted(m);
  }

  /** Optional UI preference; always session-only replay, no live rival. */
  setGhostEnabled(enabled: boolean) {
    this.ghostEnabled = enabled;
    if(!enabled)this.ghostVisual?.hide();
    this.updateGhost();
    if(this.paused)this.renderer.render(this.scene,this.camera);
    this.emitProgress();
  }

  private emitProgress() {
    this.cb.onProgress?.({...this.progression.snapshot(),result:this.currentResult,
      ghosts:this.ghostRuns.times(),ghostEnabled:this.ghostEnabled,
      splitResult:this.splitResult,splitReferenceTimes:this.splitLibrary.times()});
  }

  private completeRace() {
    if(this.practice||this.currentResult||this.mode!=="playing"||this.sim.phase!=="finished"||!isCourse(this.level.id))return;
    const mine=this.sim.results?.find(r=>r.isPlayer);
    if(!mine?.finished)return;
    const finishInput={
      levelId:this.level.id,finished:mine.finished,time:mine.time,place:mine.place,
      splashes:this.sim.player.splashes,zaps:this.sim.player.zaps,
    };
    this.currentResult=this.progression.record(this.raceSerial,finishInput);
    if(!this.currentResult)return;
    // The session ghost is the fastest fully recorded run within this
    // iframe session, even when a faster device-storage best preexists.
    this.ghostRuns.add(this.level.id,this.finishedClip);
    // Freeze the comparison to the reference selected at this run's start,
    // before updating the session library with the genuine completed result.
    this.splitResult=summarizeSplits(this.level.id,this.finishedSplits,this.splitReference);
    this.splitLibrary.record(this.level.id,this.finishedSplits,mine.finished);
    // Only a validated, genuine ordinary player result can earn this
    // local Tour round's points. Existing course records run unchanged.
    this.tour?.accept(this.raceSerial,finishInput);
    this.finishedSplits=null;
    this.finishedClip=null;
    this.ghostVisual?.hide();
    this.emitProgress();
  }

  /** This is the same fixed-step simulation plus a side-channel recording
   * of player poses. No changes to RaceSim, AI, collision, clocks or inputs. */
  private stepRace(input: PlayerInput) {
    if(this.paused||this.mode!=="playing"||this.practice?.complete)return;
    this.sim.step(FIXED,input);
    if(this.practice){
      const p=this.sim.player;
      if(this.sim.phase!=="countdown"&&this.practice.observe(p.checkpoint,p.finished,this.sim.time,p.finishTime))this.resetInput();
      return; // Explicitly never observe/capture/record ranked history.
    }
    if(this.sim.phase==="countdown"||this.recordedFinish)return;
    const p=this.sim.player;
    this.ghostPose.x=p.pos.x;this.ghostPose.y=p.pos.y;this.ghostPose.z=p.pos.z;this.ghostPose.yaw=p.yaw;
    const penalty=p.splashes+p.zaps, discontinuity=penalty!==this.lastPenalty;
    this.lastPenalty=penalty;
    const now=p.finished?p.finishTime:this.sim.time;
    this.ghostRecorder.capture(now,this.ghostPose,p.finished||discontinuity,discontinuity);
    this.splitRecorder.observe(p.checkpoint,now);
    if(p.finished){
      this.recordedFinish=true;
      this.finishedClip=this.ghostRecorder.finish(p.finishTime);
      this.finishedSplits=this.splitRecorder.finish(p.finishTime);
    }
  }

  private updateGhost() {
    if(this.practice||!this.ghostEnabled||this.mode!=="playing"||this.sim.phase!=="racing"||
      this.sim.playerFinished||!isCourse(this.level.id)){
      this.ghostVisual?.hide();return;
    }
    const clip=this.ghostRuns.get(this.level.id);
    if(!clip){this.ghostVisual?.hide();return;}
    if(!this.ghostVisual){this.ghostVisual=new GhostVisual();this.scene.add(this.ghostVisual.mesh);}
    this.ghostVisual.update(clip,this.sim.time,this.sim.player.pos,this.level.style);
  }

  private resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  private pushHud() {
    this.completeRace();
    if (this.mode === "title") {
      this.cb.onHud({
        phase: "title",
        countdown: 0,
        time: 0,
        place: 1,
        total: 8,
        splashes: 0,
        zaps: 0,
        banner: "",
        bannerTone: "none",
        progress: 0,
        section: "Start",
        finished: false,
        results: null,
        playerPlace: 1,
        playerTime: 0,
        checkpointFlash: 0,
        splashFlash: 0,
        zapFlash: 0,
        levelId: this.sim.level.id,
        levelName: this.sim.level.name,
        inRedLight: false,
        practiceOptions:practiceOptions(this.sim.course),
        tour:this.tour?.view(),
      });
    } else if(this.practice){
      const p=this.sim.player,view=this.practice.view(p.pos.z,this.sim.time,p.splashes,p.zaps);
      // The normal race result/route/split surfaces are deliberately not
      // exposed for a selected practice start or its unranked completion.
      this.cb.onHud({...this.sim.getHud(),practice:view,progress:view.progress,
        phase:this.sim.phase==="countdown"?"countdown":"racing",finished:false,results:null,
        route:undefined,split:null});
    } else {
      this.cb.onHud({...this.sim.getHud(),tour:this.tour?.view(),
        route:routeTelemetry(this.sim.course,this.sim.player.checkpoint,this.sim.player.pos.z),
        split:this.sim.phase==="racing"&&!this.sim.player.finished?this.splitRecorder.live(this.splitReference,this.sim.time):null});
    }
  }

  /* ---------------------------------------------------------------- */

  private applyQuality() {
    this.sea.setQuality(this.quality.index);
    const nextRatio = this.quality.pixelRatio(
      this.canvas.clientWidth || window.innerWidth,
      this.canvas.clientHeight || window.innerHeight,
      window.devicePixelRatio || 1
    );
    if (Math.abs(this.pixelRatio - nextRatio) > 0.015) {
      this.pixelRatio = nextRatio;
      this.renderer.setPixelRatio(nextRatio);
    }
    const size = this.quality.shadowSize;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.needsUpdate = true;
    }
    this.resize();
  }

  private adaptQuality(dtMs: number) {
    if (this.quality.sample(dtMs, !document.hidden && this.mode === "playing")) this.applyQuality();
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawDt = now - this.last;
    const dt = safeFrameDelta(rawDt);
    this.last = Number.isFinite(now)?now:performance.now();
    if (this.paused) return;
    this.titleTime += dt;
    this.adaptQuality(rawDt);
    const input = this.readInput();

    if (this.mode === "title") {
      this.sim.time += dt;
      updateCourse(this.sim.course, dt, this.sim.time);
      this.sim.racers.forEach((r, i) => {
        r.animPhase += dt * 1.6;
        r.state = "idle";
        r.yaw = Math.sin(i * 1.9) * 0.22;
      });
    } else {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= FIXED && steps < 5) {
        this.stepRace(input);
        input.jumpPressed = false;
        input.dive = false;
        input.kick = false;
        this.acc -= FIXED;
        steps++;
      }
      if (steps === 5) this.acc = 0;
    }

    this.hudTimer += dt;
    if (this.hudTimer > 0.1) {
      this.hudTimer = 0;
      this.pushHud();
    }

    this.updateVisuals(dt);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  };

  /* ---------------------------------------------------------------- */

  private updateVisuals(dt: number) {
    const t = this.sim.time + this.titleTime;
    this.updateGhost();
    this.hazards.update(this.sim.course,this.sim.time,this.sim.player.pos.z);
    this.stageArt.update(this.sim.course,this.sim.time,this.sim.player.pos.z);
    const motionReduced = this.reducedMotion?.matches ?? false;
    const player=this.sim.player, course=this.sim.course;
    this.routeWayfinding.update(this.mode==="playing"&&!player.finished&&!this.practice?.complete,player.checkpoint,player.pos.z);
    this.festival.update(player.pos.z,this.quality.index);
    this.mechanical.update(player.pos.z,this.quality.index);
    this.racePresentation.update(this.mode,this.sim.phase,this.sim.countdown,this.sim.time,player.pos.z,
      player.finished&&!this.practice,player.finishTime,course.finishZ,course.finishY,player.place,this.quality.index,motionReduced);
    for (let i = 0; i < this.sim.racers.length; i++) {
      const r = this.sim.racers[i];
      const b = this.beans[i];
      b.root.position.copy(r.pos);
      const age=finishAge(r.finished,r.finishTime,this.sim.time);
      const settled=!this.practice&&settledFinish(r.finished,r.grounded,Math.hypot(r.vel.x,r.vel.z),age);
      const practiceCelebration=!!this.practice?.complete&&i===0;
      // The real settled hero acknowledges the existing camera; no changed
      // camera route, sim yaw, collision pose or movement before the finish.
      if(i===0&&settled&&!motionReduced){
        const facing=Math.atan2(this.camera.position.x-r.pos.x,this.camera.position.z-r.pos.z);
        const diff=Math.atan2(Math.sin(facing-b.root.rotation.y),Math.cos(facing-b.root.rotation.y));
        b.root.rotation.y+=diff*(1-Math.exp(-4*dt));
      }else b.root.rotation.y = r.yaw;
      b.update(dt, {...this.sim.racerVisual(r),state:practiceCelebration&&r.grounded?"idle":settled?"cheer":r.state,
        ...(practiceCelebration&&r.grounded?{speed:0,vy:0}:{}),
        ready:this.mode==="playing"&&this.sim.phase==="countdown"?clamp((3-this.sim.countdown)/3,0,1):undefined,
        celebration:settled?age:undefined,reducedMotion:motionReduced},t);
      const groundY = r.groundY;
      const h = Math.max(0, r.pos.y - groundY);
      b.shadow.position.set(r.pos.x, groundY + 0.035, r.pos.z);
      const sc = clamp(1 - h * 0.09, 0.45, 1);
      const contact=contactShadowProfile(h,r.grounded);
      b.shadow.scale.set(contact.x,contact.y,1);
      (b.shadow.material as THREE.MeshBasicMaterial).opacity=contact.opacity;
      if (b.ring) {
        b.ring.position.set(r.pos.x, groundY + 0.05, r.pos.z);
        b.ring.scale.setScalar(sc);
      }
    }
    let idx = 0;
    for (const e of this.sim.effects) {
      if (idx >= this.effectMeshes.length) break;
      const m = this.effectMeshes[idx++];
      const p = e.t / e.life;
      m.visible = true;
      m.position.copy(e.pos);
      m.position.y += 0.06;
      m.scale.setScalar(0.6 + p * 3.2);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - p) * 0.85;
      const color =
        e.kind === "splash" ? 0x9ff5ef : e.kind === "zap" ? 0xff5a4a : e.kind === "hit" ? 0xffd166 : e.kind === "kick" ? 0xffffff : e.kind === "bounce" ? 0xffe08a : 0x7ef0d0;
      mat.color.setHex(color);
    }
    for (; idx < this.effectMeshes.length; idx++) this.effectMeshes[idx].visible = false;
    this.impactFX.update(dt, this.sim.effects, this.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * .5))));

    this.sea.update(t);

    // bobbing flotsam / ice chunks / embers
    for (const f of this.floaters) f.m.position.y = f.y + Math.sin(t * 1.1 + f.ph) * 0.13;
    this.updateParticles(dt, t);
    const style = this.sim.level.style;
    const fp = this.sim.player.pos;
    this.forgeGlow.position.set(fp.x, fp.y + 5, fp.z - 2);
    this.forgeGlow.intensity = style === "forge" ? 10 + Math.sin(t * 4) * 2.5 : 0;

    // key light follows the player so the shadow map stays crisp
    const p = this.sim.player.pos;
    const dir = this.sun.userData.dir as THREE.Vector3;
    this.sun.position.set(p.x + dir.x * 60, p.y + dir.y * 60, p.z + dir.z * 60);
    this.sun.target.position.set(p.x, p.y, p.z - 6);
    this.sun.target.updateMatrixWorld();
    this.beanLight.position.set(p.x, p.y + 3.4, p.z + 1.2);
    this.fill.position.set(p.x - 8, p.y + 10, p.z + 22);
    this.fill.target.position.set(p.x, p.y + 1, p.z);
    this.fill.target.updateMatrixWorld();

    // sky dome, stars and moon travel with the camera
    this.sky.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);
    if (this.moon.visible) {
      const md = this.moon.userData.dir as THREE.Vector3;
      this.moon.position.copy(this.camera.position).addScaledVector(md, 330);
    }
  }

  /** Frost: drifting snowfall. Forge: embers rising off the lava. Both follow the player. */
  private updateParticles(dt: number, t: number) {
    const pos = this.particlePos;
    const spd = this.particleSpd;
    const pts = this.particles;
    if (!pos || !spd || !pts) return;
    const style = this.sim.level.style;
    const fall = style === "frost";
    const p = this.sim.player.pos;
    for (let i = 0; i < spd.length; i++) {
      const ix = i * 3;
      if (fall) {
        pos[ix + 1] -= spd[i] * dt;
        pos[ix] += Math.sin(t * 0.9 + i) * 0.4 * dt;
        if (pos[ix + 1] < -6) pos[ix + 1] = 34;
      } else {
        pos[ix + 1] += spd[i] * 0.45 * dt;
        pos[ix] += Math.sin(t * 1.3 + i) * 0.6 * dt;
        if (pos[ix + 1] > 26) pos[ix + 1] = -4;
      }
      if (pos[ix] - p.x > 45) pos[ix] -= 90;
      else if (pos[ix] - p.x < -45) pos[ix] += 90;
      if (pos[ix + 2] - p.z > 45) pos[ix + 2] -= 90;
      else if (pos[ix + 2] - p.z < -45) pos[ix + 2] += 90;
    }
    pts.geometry.attributes.position.needsUpdate = true;
  }

  private updateCamera(dt: number) {
    if (this.mode === "title") {
      const a = this.titleTime * 0.16 + 0.6;
      const target = new THREE.Vector3(0, 1.5, 4.5);
      const desired = new THREE.Vector3(Math.sin(a) * 15, 6.6 + Math.sin(this.titleTime * 0.3) * 0.6, 4.5 + Math.cos(a) * 15);
      this.camPos.lerp(desired, 1 - Math.exp(-2.2 * dt));
      this.camLook.lerp(target, 1 - Math.exp(-3 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.focusY = 0;
      this.lookLift = 0;
      return;
    }
    const course = this.sim.course;
    const p = this.sim.player.pos;
    // vertical focus is smoothed so trampolines and lifts never whip the camera around
    this.focusY = this.snapCamera ? p.y : this.focusY + (p.y - this.focusY) * (1 - Math.exp(-(p.y > this.focusY ? 3.4 : 6) * dt));
    const ramp = course.ramp;
    const underChute = !!ramp && p.z < ramp.lowCamHi && p.z > ramp.lowCamLo;
    const climbing = !!course.climb && p.z < course.climb.oz - 176;
    // Follow low and closer through the opening arch. The old camera
    // followed far above it, placing its giant crossbeam between the player
    // and the course just as the race started.
    const enteringCourse = !underChute && !climbing
      ? THREE.MathUtils.smoothstep(p.z, -10, -2) * (1 - THREE.MathUtils.smoothstep(p.z, 3, 7))
      : 0;
    // Once actual results are present, ease the ordinary follow camera
    // slightly closer and left-frame the settled racer beside the landscape
    // results card. No cut, no move during the race, no added motion when
    // the OS requests reduction; ordinary overhead/obstacle safeguards below.
    const finishPlayer=this.sim.player;
    const elapsed=finishAge(finishPlayer.finished,finishPlayer.finishTime,this.sim.time);
    const landscapeResult=this.canvas.clientWidth>=620&&this.canvas.clientHeight>=330;
    const ceremony=this.sim.phase==="finished"&&landscapeResult&&!this.reducedMotion?.matches&&
      settledFinish(finishPlayer.finished,finishPlayer.grounded,Math.hypot(finishPlayer.vel.x,finishPlayer.vel.z),elapsed)
      ? THREE.MathUtils.smoothstep(elapsed,1.1,2.1):0;
    const raceDist = THREE.MathUtils.lerp(underChute ? 8.2 : climbing ? 12.4 : 11.2, 5.6, enteringCourse);
    const raceHeight = THREE.MathUtils.lerp(underChute ? 3.9 : climbing ? 7.4 : 6.3, 3.15, enteringCourse);
    const dist=THREE.MathUtils.lerp(raceDist,6.4,ceremony);
    const height=THREE.MathUtils.lerp(raceHeight,3.25,ceremony);
    const desired = new THREE.Vector3(p.x * 0.62, this.focusY + height, p.z + dist);
    // While passing under the start banner, cap the camera's elevation
    // beneath its *actual* low-hanging sign (not only the structural beam).
    // Smooth fade means a jump cannot lift the entire view into the header.
    const archCamera = THREE.MathUtils.smoothstep(p.z, -7, -1.5) *
      (1 - THREE.MathUtils.smoothstep(p.z, 2.8, 4.0));
    desired.y = THREE.MathUtils.lerp(desired.y,Math.min(desired.y,3.65),archCamera);
    for (const w of course.walls) {
      if (Math.abs(desired.x - w.x) < w.w / 2 + 0.8 && Math.abs(desired.z - w.z) < w.d / 2 + 0.8) {
        desired.y = Math.max(desired.y, w.y1 + 1.6);
      }
    }
    // never clip through overhead structures: duck underneath them
    for (const o of course.overheads) {
      if (desired.x > o.x0 && desired.x < o.x1 && desired.z > o.z0 - 0.8 && desired.z < o.z1 + 0.8 && desired.y > o.y0 - 0.9 && desired.y < o.y1) {
        desired.y = o.above ? o.y1 + 0.7 : Math.max(o.y0 - 0.9, p.y + 1.9);
      }
    }
    desired.y = Math.max(desired.y, WATER_Y + 4.5);
    const k = this.snapCamera ? 1 : 1 - Math.exp(-5.2 * dt);
    this.camPos.lerp(desired, k);
    // while the watcher is judging, tilt up (slowly) so its face and glowing eyes stay in frame
    const rl = course.rl;
    const watching = !!rl && p.z < rl.zoneHi + 6 && p.z > rl.zoneLo - 4;
    this.lookLift += ((watching ? 6.5 : 0) - this.lookLift) * (1 - Math.exp(-1.6 * dt));
    const lookTarget = new THREE.Vector3(p.x * 0.8 + ceremony*2.2,
      this.focusY + THREE.MathUtils.lerp(1.35,1.22,ceremony) - archCamera*.66 + this.lookLift,
      p.z - THREE.MathUtils.lerp(underChute ? 2.5 : 4.2,1.1,ceremony) - this.lookLift * 1.6);
    this.camLook.lerp(lookTarget, this.snapCamera ? 1 : 1 - Math.exp(-7 * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.snapCamera = false;
  }

  private releaseRetiredCourseResources(){
    for(const owner of this.retiredCourseResources)owner.retire(this.scene);
    this.retiredCourseResources=[];
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.courseBatches?.dispose();
    // Old artwork may still hold original resource references until its
    // established disposal/restoration path below. Detach the raw root now,
    // retire the captured owner only after those paths have completed.
    this.scene.remove(this.sim.course.group);
    this.sim.clearBallMeshes();
    if(this.courseResources)this.retiredCourseResources.push(this.courseResources);
    this.courseResources=null;
    this.disposeScenery();
    this.impactFX.dispose();
    this.hazards.dispose();
    this.deckFinish.dispose();
    this.stageArt.dispose();
    this.racePresentation.dispose();
    this.routeWayfinding.dispose();
    this.festival.dispose();
    this.mechanical.dispose();
    this.releaseRetiredCourseResources();
    this.ghostVisual?.dispose();
    this.sea.dispose();
    this.atmosphereTex?.dispose();
    this.beans.forEach((b) => b.dispose());
    if (this.particles) {
      this.particles.geometry.dispose();
      (this.particles.material as THREE.Material).dispose();
    }
    this.scene.environment = null;
    this.envCache.forEach(target => target.dispose());
    this.envCache.clear();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}

export type { Racer };
