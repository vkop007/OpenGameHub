import * as THREE from "three";
import { CharacterDef, CHARACTERS, canvasTexture, bumpTexture, clamp, damp, shortAngle, sphereGeo, toyMat, TAU } from "./core";

export interface BeanAnimState {
  state: string;
  speed: number;
  vy: number;
  grounded: boolean;
  tumbleTimer: number;
  diveTimer: number;
  kickTimer: number;
  animPhase: number;
  squash: number;
  cheerTime: number;
  finished: boolean;
  place: number;
  ready?: number;
  celebration?: number;
  reducedMotion?: boolean;
}

export interface BeanVisual {
  root: THREE.Group;
  shadow: THREE.Mesh;
  ring?: THREE.Mesh;
  update: (dt: number, s: BeanAnimState, time: number) => void;
  resetPose: () => void;
  dispose: () => void;
}

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);

function makeShadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(10,60,70,0.42)");
  g.addColorStop(0.65, "rgba(10,60,70,0.18)");
  g.addColorStop(1, "rgba(10,60,70,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let shadowTex: THREE.Texture | null = null;

function addEyes(parent: THREE.Group, ink: THREE.Material) {
  const white = toyMat(0xfffdf6, { rough: 0.12, clearcoat: 1, clearcoatRough: 0.03 });
  const eyes: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(sx * 0.19, 1.13, 0.4);
    const w = new THREE.Mesh(sphereGeo(1, 14, 12), white);
    w.scale.set(0.145, 0.175, 0.1);
    g.add(w);
    const pupil = new THREE.Mesh(sphereGeo(1, 10, 8), ink);
    pupil.scale.set(0.072, 0.088, 0.05);
    pupil.position.set(sx * 0.012, -0.005, 0.075);
    g.add(pupil);
    const glint = new THREE.Mesh(sphereGeo(1, 8, 6), toyMat(0xffffff, { rough: 0.1, emissive: 0xffffff, emissiveIntensity: 0.6 }));
    glint.scale.setScalar(0.026);
    glint.position.set(sx * 0.012 + 0.028, 0.045, 0.115);
    g.add(glint);
    parent.add(g);
    eyes.push(g);
  }
  return eyes;
}

function addHat(kind: CharacterDef["hat"], color: number, accent: number) {
  const g = new THREE.Group();
  const main = toyMat(color, kind==="crown"?{rough:.27,metal:.32,clearcoat:.62,clearcoatRough:.16}:{ rough: 0.38, clearcoat: 0.5, clearcoatRough: 0.2, sheen: 0.1 });
  const acc = toyMat(accent, { rough: 0.32, clearcoat: 0.7, clearcoatRough: 0.15 });
  const spinners: THREE.Object3D[] = [];
  if (kind === "crown") {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 0.16, 14, 1, true), main);
    band.position.y = 0.06;
    g.add(band);
    const rimMat=toyMat(0xffd77a,{rough:.24,metal:.42,clearcoat:.67,clearcoatRough:.14});
    for(const [radius,y] of [[.294,.012],[.275,.133]]){
      const rimGeo=new THREE.TorusGeometry(radius,.024,8,24);
      rimGeo.rotateX(Math.PI/2);rimGeo.userData.ownedHat=true;
      const rim=new THREE.Mesh(rimGeo,rimMat);rim.position.y=y;g.add(rim);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 8), main);
      spike.position.set(Math.cos(a) * 0.25, 0.24, Math.sin(a) * 0.25);
      g.add(spike);
      const jewel = new THREE.Mesh(sphereGeo(0.045, 8, 6), acc);
      jewel.position.set(Math.cos(a) * 0.25, 0.37, Math.sin(a) * 0.25);
      g.add(jewel);
    }
  } else if (kind === "propeller") {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, TAU, 0, Math.PI / 2), main);
    cap.position.y = 0.02;
    g.add(cap);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 16), acc);
    brim.position.y = 0.02;
    g.add(brim);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 8), acc);
    stem.position.y = 0.34;
    g.add(stem);
    const prop = new THREE.Group();
    prop.position.y = 0.42;
    for (const sx of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.11), acc);
      blade.position.x = sx * 0.17;
      blade.rotation.z = sx * 0.12;
      prop.add(blade);
    }
    const hub = new THREE.Mesh(sphereGeo(0.055, 8, 6), main);
    prop.add(hub);
    g.add(prop);
    spinners.push(prop);
  } else if (kind === "cone") {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.52, 16), main);
    cone.position.y = 0.26;
    g.add(cone);
    const pom = new THREE.Mesh(sphereGeo(0.09, 10, 8), acc);
    pom.position.y = 0.55;
    g.add(pom);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.06, 16), acc);
    band.position.y = 0.06;
    g.add(band);
  } else {
    for (const sx of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.28, 10), main);
      loop.position.set(sx * 0.16, 0.06, 0);
      loop.rotation.z = sx * -1.15;
      loop.scale.set(1, 1, 0.55);
      g.add(loop);
    }
    const knot = new THREE.Mesh(sphereGeo(0.085, 10, 8), acc);
    knot.position.y = 0.06;
    g.add(knot);
  }
  return { group: g, spinners };
}

/** Original race bibs, painted onto the existing UV shell instead of adding
 * floating geometry or draw calls; each rival is identifiable from behind. */
function raceLivery(def: CharacterDef) {
  const id = CHARACTERS.indexOf(def) + 1;
  const base = new THREE.Color(def.color);
  const accent = new THREE.Color(def.accent);
  const css = (c: THREE.Color) => '#' + c.getHexString();
  return canvasTexture(512,256,ctx=>{
    const coat = ctx.createLinearGradient(0,0,0,256);
    coat.addColorStop(0,css(base.clone().lerp(new THREE.Color(0xffffff),.12)));
    coat.addColorStop(.4,css(base));
    coat.addColorStop(.78,css(base));
    coat.addColorStop(1,css(base.clone().multiplyScalar(.56)));
    ctx.fillStyle=coat;ctx.fillRect(0,0,512,256);
    // Thin racing bands around the lower half of the bean.
    ctx.fillStyle=css(accent);
    ctx.fillRect(0,166,512,6);
    ctx.fillStyle=css(base.clone().multiplyScalar(.65));ctx.fillRect(0,175,512,3);
    // Outer border, cream bib and high-contrast numeral, curved by body UV.
    const bx=384, by=115;
    ctx.save();ctx.translate(bx,by);
    ctx.fillStyle="#123c4a";
    ctx.beginPath();ctx.roundRect(-39,-32,78,64,15);ctx.fill();
    ctx.fillStyle="#fff6e6";
    ctx.beginPath();ctx.roundRect(-34,-27,68,54,11);ctx.fill();
    ctx.lineWidth=3;ctx.strokeStyle=css(accent);ctx.stroke();
    ctx.fillStyle="#123c4a";ctx.font="bold 29px Fredoka, sans-serif";
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(String(id>0?id:1).padStart(2,"0"),0,3);
    ctx.fillStyle=css(accent);ctx.fillRect(-14,-19,28,4);
    ctx.restore();
  });
}

export function createBean(def: CharacterDef, isPlayer: boolean): BeanVisual {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const squash = new THREE.Group();
  root.add(tilt);
  tilt.add(squash);

  const bodyMat = toyMat(def.color, { rough: 0.42, clearcoat: 0.35, clearcoatRough: 0.25, sheen: 0.15 });
  const accentMat = toyMat(def.accent, { rough: 0.4, clearcoat: 0.5, clearcoatRough: 0.2, sheen: 0.4 });
  const inkMat = toyMat(0x173b46, { rough: 0.2, clearcoat: 1, clearcoatRough: 0.05 });

  const livery = raceLivery(def);
  livery.anisotropy = 4;
  const shellMat = bodyMat.clone();
  shellMat.color.setHex(0xffffff);
  shellMat.map = livery;
  shellMat.roughness = .38;
  shellMat.clearcoat = .48;
  shellMat.clearcoatRoughness = .21;
  shellMat.bumpMap = bumpTexture("grain") ?? null;
  shellMat.bumpScale = .045;
  const body = new THREE.Mesh(sphereGeo(1, 32, 24), shellMat);
  body.scale.set(0.58, 0.73, 0.53);
  body.position.y = 0.87;
  body.castShadow = true;
  squash.add(body);

  const belly = new THREE.Mesh(sphereGeo(1, 18, 14), toyMat(0xffffff, { rough: 0.5 }));
  belly.scale.set(0.36, 0.4, 0.2);
  belly.position.set(0, 0.74, 0.36);
  (belly.material as THREE.MeshStandardMaterial).transparent = true;
  (belly.material as THREE.MeshStandardMaterial).opacity = 0.22;
  squash.add(belly);

  const eyes = addEyes(squash, inkMat);

  // Brows give each bean a little personality.
  const brows: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.04), inkMat);
    brow.position.set(sx * 0.19, 1.32, 0.42);
    brow.rotation.z = sx * -0.12;
    squash.add(brow);
    brows.push(brow);
  }

  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.024, 6, 14, Math.PI), inkMat);
  mouth.position.set(0, 0.99, 0.505);
  mouth.rotation.z = Math.PI;
  squash.add(mouth);

  for (const sx of [-1, 1]) {
    const blush = new THREE.Mesh(sphereGeo(1, 10, 8), toyMat(0xff8fa3, { rough: 0.6 }));
    blush.scale.set(0.085, 0.05, 0.03);
    blush.position.set(sx * 0.33, 1.0, 0.4);
    (blush.material as THREE.MeshStandardMaterial).transparent = true;
    (blush.material as THREE.MeshStandardMaterial).opacity = 0.55;
    squash.add(blush);
  }

  const arms: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.5, 1.02, 0);
    const arm = new THREE.Mesh(capsule(0.095, 0.2), bodyMat);
    arm.position.y = -0.16;
    arm.castShadow = true;
    pivot.add(arm);
    const hand = new THREE.Mesh(sphereGeo(0.11, 10, 8), accentMat);
    hand.position.y = -0.32;
    pivot.add(hand);
    pivot.rotation.z = sx * 0.22;
    squash.add(pivot);
    arms.push(pivot);
  }

  const legs: THREE.Group[] = [];
  const feet: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.2, 0.36, 0);
    const leg = new THREE.Mesh(capsule(0.115, 0.12), bodyMat);
    leg.position.y = -0.1;
    leg.castShadow = true;
    pivot.add(leg);
    const foot = new THREE.Mesh(sphereGeo(1, 10, 8), accentMat);
    foot.scale.set(0.14, 0.09, 0.19);
    foot.position.set(0, -0.22, 0.05);
    pivot.add(foot);
    feet.push(foot);
    squash.add(pivot);
    legs.push(pivot);
  }

  const hat = addHat(def.hat, def.hatColor, def.accent);
  hat.group.position.y = 1.52;
  squash.add(hat.group);

  // Ground shadow (kept in world space by the renderer).
  if (!shadowTex) shadowTex = makeShadowTexture();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 1.7),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 2;

  let ring: THREE.Mesh | undefined;
  if (isPlayer) {
    ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.8, 28),
      new THREE.MeshBasicMaterial({ color: 0xfff6e6, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 3;
  }

  let blinkTimer = 1 + Math.random() * 3;
  let blink = 0;
  const cheerSeed = Math.random() * 10;
  let previousState = "idle";

  /** A replay/restart/course swap begins with a true neutral articulation.
   * A rejected or interrupted frame must never poison a subsequent pose. */
  const resetPose = () => {
    tilt.rotation.set(0,0,0);tilt.position.set(0,0,0);
    squash.scale.set(1,1,1);squash.position.set(0,0,0);
    for(let i=0;i<2;i++){
      arms[i].rotation.set(0,0,i===0?-.22:.22);
      legs[i].rotation.set(0,0,0);feet[i].rotation.set(0,0,0);
      eyes[i].scale.y=1;brows[i].rotation.z=i===0?.12:-.12;brows[i].position.y=1.32;
    }
    hat.group.rotation.set(0,0,0);mouth.scale.set(1,1,1);
    for(const sp of hat.spinners)sp.rotation.y=0;
    blink=0;blinkTimer=2.3;previousState="idle";
  };

  const update = (dt: number, s: BeanAnimState, time: number) => {
    dt=Number.isFinite(dt)?Math.max(0,Math.min(.1,dt)):0;
    if(![tilt.rotation.x,tilt.rotation.z,tilt.position.y,squash.scale.y,squash.position.y].every(Number.isFinite)||
      Math.abs(squash.scale.y)>3||Math.abs(tilt.position.y)>4)resetPose();
    const speed = Math.abs(s.speed);
    const run = clamp(speed / 8, 0, 1.2);
    const phase = s.animPhase;

    // Positive squash means a landing/hit, negative means lift-off. The
    // previous sign convention stretched the bean upward on impacts. Preserve
    // body volume through the deformation, and blend idle breathing into the
    // target rather than accumulating a frame-rate-dependent offset.
    const breathe = s.grounded && run < 0.08 && s.state === "idle"
      ? Math.sin(time * 2.2 + cheerSeed) * 0.018
      : 0;
    const anticipation=s.ready===undefined?0:.09*clamp(s.ready,0,1);
    const targetScaleY = clamp(1 - s.squash * 0.64 + breathe - anticipation, 0.72, 1.28);
    squash.scale.y = damp(squash.scale.y, targetScaleY, 24, dt);
    squash.scale.x = squash.scale.z = 1 / Math.sqrt(Math.max(0.72, squash.scale.y));

    let bodyX = 0, bodyZ = 0, bodyLift = 0, bounceLift = 0;
    let armLx = 0, armRx = 0;
    // Negative Z angle splays the left hand outward; the opposite sign on
    // the right keeps raised arms from crossing through the character.
    let armLz = -0.22, armRz = 0.22;
    let legLx = 0, legRx = 0;
    const kick = clamp(s.kickTimer / 0.28, 0, 1);

    if (s.state === "tumble") {
      const p = clamp(1 - s.tumbleTimer / 1.05, 0, 1);
      bodyX = p * TAU * 1.15;
      bodyZ = Math.sin(p * Math.PI) * 0.5;
      bodyLift = Math.sin(p * Math.PI) * 0.68;
      armLz = -1.5;
      armRz = 1.5;
      armLx = -1.2;
      armRx = -1.2;
      legLx = 0.8;
      legRx = -0.8;
    } else if (s.state === "dive") {
      bodyX = 1.15;
      bodyLift = 0.42;
      armLx = -2.5;
      armRx = -2.5;
      armLz = -0.5;
      armRz = 0.5;
      legLx = -0.5;
      legRx = -0.5;
    } else if (s.state === "zapped") {
      bodyZ = Math.sin(time * 40) * 0.25;
      armLz = -2.4;
      armRz = 2.4;
    } else if (s.state === "cheer") {
      // A short crown-worthy double hop, then a friendly podium/finish salute.
      // Every motion is articulated locally: actual root coordinates stay physical.
      const age = Math.max(0,s.celebration??0);
      const energy = s.reducedMotion?0:clamp((3.2-age)/1.5,0,1);
      const hop = Math.pow(Math.max(0,Math.sin(age*8.6)),1.3)*energy;
      bounceLift = hop*(s.place<=3?.48:.26);
      const wave=s.reducedMotion?0:Math.sin(age*5.6+cheerSeed)*(.16+.14*energy);
      armLz = (s.place<=3?-2.58:-.52) - wave*.7;
      armRz = 2.48 + wave;
      armRx = -.14 + wave*.4;
      legLx = -hop*.25;
      legRx = hop*.17;
      bodyZ = -wave*.22;
      bodyX = -hop*.12;
    } else if (s.ready !== undefined && s.grounded) {
      // A braced start pose, progressively crouched over the real countdown.
      const brace=clamp(s.ready,0,1);
      bodyX=.12+.18*brace;armLx=.34+.38*brace;armRx=.28+.36*brace;
      armLz=-.35;armRz=.35;legLx=-.12-.12*brace;legRx=.12+.12*brace;
    } else if (!s.grounded && s.state !== "wait") {
      armLz = -2.2;
      armRz = 2.2;
      // Tuck knees while rising, prepare feet to receive the landing while falling.
      const rise = clamp(s.vy / 8, -1, 1);
      legLx = -0.45 - Math.max(0, rise) * 0.30;
      legRx = 0.3 - Math.max(0, rise) * 0.48;
      bodyX = clamp(-s.vy * 0.02, -0.18, 0.22);
    } else if (run > 0.08) {
      const sw = Math.sin(phase) * 0.95 * run;
      legLx = sw;
      legRx = -sw;
      armLx = -sw * 0.85;
      armRx = sw * 0.85;
      armLz = -0.32;
      armRz = 0.32;
      bounceLift = Math.abs(Math.sin(phase)) * 0.07 * run;
      bodyX = 0.12 * run;
      bodyZ = Math.sin(phase) * 0.07 * run;
    } else {
      armLz = -0.28 - Math.sin(time * 2 + cheerSeed) * 0.05;
      armRz = 0.28 + Math.sin(time * 2 + cheerSeed) * 0.05;
    }

    // The actual K action has a visible anticipatory lift / follow-through,
    // rather than teleporting forward with no readable body response.
    if (kick > 0 && s.state !== "tumble" && s.state !== "dive" && s.state !== "zapped") {
      const arc = Math.sin((1 - kick) * Math.PI);
      legRx = -1.55 * arc;
      legLx = 0.40 * arc;
      armLx = -0.85 * arc;
      armRx = 0.8 * arc;
      armLz = -0.6 - arc * 0.42;
      armRz = 0.6 + arc * 0.42;
      bodyX -= arc * 0.24;
      bodyZ += arc * 0.13;
    }

    // A tumble rotates continuously; normalize only when leaving it so the
    // recovering character never unwinds backwards by a full revolution.
    if (previousState === "tumble" && s.state !== "tumble") tilt.rotation.x = shortAngle(tilt.rotation.x);
    tilt.rotation.x = damp(tilt.rotation.x, bodyX, s.state === "tumble" ? 28 : 16, dt);
    tilt.rotation.z = damp(tilt.rotation.z, bodyZ, 18, dt);
    tilt.position.y = damp(tilt.position.y, bodyLift, 18, dt);
    squash.position.y = damp(squash.position.y, bounceLift, 22, dt);
    previousState = s.state;

    const k = 1 - Math.exp(-19 * dt);
    arms[0].rotation.x += (armLx - arms[0].rotation.x) * k;
    arms[1].rotation.x += (armRx - arms[1].rotation.x) * k;
    arms[0].rotation.z += (armLz - arms[0].rotation.z) * k;
    arms[1].rotation.z += (armRz - arms[1].rotation.z) * k;
    legs[0].rotation.x += (legLx - legs[0].rotation.x) * k;
    legs[1].rotation.x += (legRx - legs[1].rotation.x) * k;
    // Rubber shoe roll: plant the forward heel and flex the trailing toe.
    // Pose remains entirely visual; contact/step height belongs to RaceSim.
    for(let i=0;i<feet.length;i++){
      const leg=i===0?legLx:legRx;
      const roll=s.grounded&&run>.08?clamp(-leg*.34,-.25,.25):!s.grounded?-.12:0;
      feet[i].rotation.x=damp(feet[i].rotation.x,roll,18,dt);
    }

    // blink
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      blink = 0.13;
      blinkTimer = 1.6 + Math.random() * 3.4;
    }
    if (blink > 0) blink -= dt;
    const wince = s.state === "zapped" || s.state === "tumble";
    const eyeScale = blink > 0 ? 0.12 : wince ? 0.42 : 1;
    for (const e of eyes) e.scale.y = damp(e.scale.y, eyeScale, 30, dt);

    // Hat follow-through gives the toy silhouette a soft, springy quality.
    const hatLean = run > .08 ? Math.sin(phase) * .055 * Math.min(run,1) : Math.sin(time*2+cheerSeed)*.018;
    hat.group.rotation.z = damp(hat.group.rotation.z,hatLean-bodyZ*.24,9,dt);
    hat.group.rotation.x = damp(hat.group.rotation.x,-bodyX*.09,10,dt);
    // propeller spin
    for (const sp of hat.spinners) sp.rotation.y += dt * (6 + run * 14);

    for (let i = 0; i < brows.length; i++) {
      const sign = i === 0 ? -1 : 1;
      brows[i].rotation.z = damp(brows[i].rotation.z, wince ? sign * 0.42 : sign * -0.12, 16, dt);
      brows[i].position.y = damp(brows[i].position.y, s.state === "cheer" ? 1.36 : 1.32, 14, dt);
    }
    mouth.scale.x = damp(mouth.scale.x, s.state === "cheer" ? 1.30 : wince ? 0.55 : 1, 20, dt);
    mouth.scale.y = damp(mouth.scale.y, wince ? 0.42 : s.state === "cheer" ? 1.16 : 1, 20, dt);
  };

  return {
    root,
    shadow,
    ring,
    update,
    resetPose,
    dispose: () => {
      // geometries/materials are shared caches; only unique ones are disposed
      shellMat.dispose();
      livery.dispose();
      hat.group.traverse(o=>{if(o instanceof THREE.Mesh&&o.geometry.userData.ownedHat)o.geometry.dispose();});
      shadow.geometry.dispose();
      (shadow.material as THREE.Material).dispose();
      if (ring) {
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
      }
    },
  };
}
