import * as THREE from "three";

type Phase = "countdown" | "racing" | "finished";
type Mode = "title" | "playing";

export type StartSignal = "idle" | "three" | "two" | "one" | "go" | "off";
/** Exactly the real race clock, with no second countdown or delayed start. */
export function startSignal(mode: Mode, phase: Phase, countdown: number, time: number): StartSignal {
  if (mode === "title") return "idle";
  if (phase === "countdown") {
    const left = Math.max(1, Math.min(3, Math.ceil(Number.isFinite(countdown) ? countdown : 3)));
    return left === 3 ? "three" : left === 2 ? "two" : "one";
  }
  return phase === "racing" && Number.isFinite(time) && time >= 0 && time < 1.2 ? "go" : "off";
}
export const signalCount = (s: StartSignal) => s==="three"?1:s==="two"?2:s==="one"||s==="go"?3:0;
export function boundedConfettiCount(quality: number, reduced: boolean): number {
  return reduced ? 0 : quality >= 3 ? 40 : quality === 2 ? 56 : quality === 1 ? 96 : 144;
}
export function finishAge(finished: boolean, finishTime: number, time: number): number {
  return finished && Number.isFinite(finishTime) && Number.isFinite(time) && time>=finishTime ? time-finishTime : -1;
}
/** Physics may have already stopped a racer on the finish pad before its
 * internal cheer state. Presentation uses the truthful completed crossing,
 * grounded pose, low speed and elapsed time, not a guessed state label. */
export function settledFinish(finished: boolean, grounded: boolean, speed: number, age: number): boolean {
  return finished && grounded && Number.isFinite(speed) && speed>=0 && speed<1.6 && Number.isFinite(age) && age>.65;
}

/**
 * Original, local scene presentation; one instanced folded-foil mesh only
 * while celebrating. Analytical elapsed-race-time motion, no gameplay RNG,
 * particles/colliders or frame-dependent births. No new scene lights.
 */
export class RacePresentation {
  static readonly capacity = 144;
  readonly group = new THREE.Group();
  readonly lights: THREE.InstancedMesh;
  readonly housing: THREE.InstancedMesh;
  readonly confetti: THREE.InstancedMesh;
  private signal: StartSignal | null = null;
  private dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly constants = new Float32Array(RacePresentation.capacity * 7);
  private disposed = false;
  private static readonly palette = [0xffcd42,0xf15e66,0x42ded2,0x7785ee,0xffffff,0xff9e4c];

  constructor() {
    const caseGeo = new THREE.BoxGeometry(.92,2.18,.27);
    const caseMat = new THREE.MeshStandardMaterial({color:0x213a45,roughness:.38,metalness:.16});
    this.housing = new THREE.InstancedMesh(caseGeo,caseMat,2);
    const bulbGeo = new THREE.SphereGeometry(.26,12,8);
    const bulbMat = new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false});
    this.lights = new THREE.InstancedMesh(bulbGeo,bulbMat,6);
    this.lights.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(18),3).setUsage(THREE.DynamicDrawUsage);
    for(let side=0;side<2;side++){
      const x=(side===0?-1:1)*6.18;
      this.dummy.position.set(x,3.2,3.56);
      this.dummy.scale.setScalar(1);this.dummy.rotation.set(0,0,0);this.dummy.updateMatrix();
      this.housing.setMatrixAt(side,this.dummy.matrix);
      for(let lamp=0;lamp<3;lamp++){
        this.dummy.position.set(x,3.88-lamp*.68,3.72);
        this.dummy.scale.set(1,1,.44);this.dummy.updateMatrix();
        this.lights.setMatrixAt(side*3+lamp,this.dummy.matrix);
        this.lights.setColorAt(side*3+lamp,this.color.setHex(0x33515e));
      }
    }
    this.housing.computeBoundingSphere();this.lights.computeBoundingSphere();
    this.housing.instanceMatrix.needsUpdate=true;this.lights.instanceMatrix.needsUpdate=true;
    this.lights.instanceColor.needsUpdate=true;
    this.housing.name="Start signal housings";this.lights.name="Start signal lenses";

    // Creased paper/foil strips, center fold catches the stage lighting.
    const strip=new THREE.PlaneGeometry(.22,.36,1,2);
    const p=strip.attributes.position;
    for(let i=0;i<p.count;i++)p.setZ(i,Math.abs(p.getY(i))<.01?.045:-.025);
    strip.computeVertexNormals();
    this.confetti=new THREE.InstancedMesh(strip,new THREE.MeshStandardMaterial({
      color:0xffffff,roughness:.41,metalness:.22,side:THREE.DoubleSide,
    }),RacePresentation.capacity);
    this.confetti.name="Finish folded foil confetti (pooled)";
    this.confetti.frustumCulled=false;this.confetti.castShadow=false;this.confetti.receiveShadow=false;
    this.confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    let seed=18437;
    const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    for(let i=0;i<RacePresentation.capacity;i++){
      for(let j=0;j<7;j++)this.constants[i*7+j]=rnd();
      this.confetti.setColorAt(i,this.color.setHex(RacePresentation.palette[i%RacePresentation.palette.length]));
    }
    this.confetti.instanceColor!.needsUpdate=true;
    this.confetti.visible=false;this.confetti.count=0;
    this.group.add(this.housing,this.lights,this.confetti);
    this.setSignal("idle");
  }

  private setSignal(signal:StartSignal) {
    if(signal===this.signal)return;
    this.signal=signal;
    const count=signalCount(signal);
    for(let side=0;side<2;side++)for(let i=0;i<3;i++){
      const active=i<count;
      const color=active?(signal==="go"?0x70f9c3:signal==="three"?0xff665e:0xffce55):0x334b54;
      this.lights.setColorAt(side*3+i,this.color.setHex(color));
    }
    this.lights.instanceColor!.needsUpdate=true;
  }

  reset() {
    this.confetti.visible=false;this.confetti.count=0;
    this.housing.visible=true;this.lights.visible=true;
    this.setSignal("idle");
  }

  update(mode:Mode, phase:Phase, countdown:number, time:number, playerZ:number, finished:boolean, finishTime:number,
    finishZ:number, finishY:number, place:number, quality:number, reducedMotion:boolean) {
    if(this.disposed)return;
    const startVisible=mode==="title" || playerZ>-14;
    this.housing.visible=this.lights.visible=startVisible;
    if(startVisible)this.setSignal(startSignal(mode,phase,countdown,time));

    const age=mode==="playing"?finishAge(finished,finishTime,time):-1;
    const max=boundedConfettiCount(quality,reducedMotion);
    if(age<0||age>=4.0||max===0||!Number.isFinite(finishZ)||!Number.isFinite(finishY)||
      Math.abs(playerZ-finishZ)>24){
      this.confetti.count=0;this.confetti.visible=false;return;
    }
    // Two small imaginary party launchers, along the actual finishing deck.
    // A second burst is podium-exclusive, not fabricated game progression.
    let n=0;
    for(let i=0;i<max;i++){
      const j=i*7, side=i%2===0?-1:1;
      const a=this.constants[j], b=this.constants[j+1], c=this.constants[j+2], d=this.constants[j+3],
        e=this.constants[j+4], f=this.constants[j+5], g=this.constants[j+6];
      const delay=(i%3===0&&place<=3?.50:.04)+a*.48;
      const t=age-delay;
      if(t<0||t>3.5)continue;
      const x=side*(4.9+b*.65)-side*(1.4+c*2.7)*t+Math.sin(t*3.1+f*6.28)*t*.37;
      const y=finishY+.9+(5.5+d*4.4)*t-3.15*t*t;
      const z=finishZ-2.45+(e-.5)*1.4+(f-.46)*3.3*t;
      if(y<finishY+.12)continue;
      const scale=(.74+g*.7)*Math.min(1,t*10,(y-finishY+.05)*3);
      this.dummy.position.set(x,y,z);
      this.dummy.rotation.set(a*6.28+t*(3.3+c*4),b*6.28+t*(4+f*4),g*6.28+t*(2.5+d*4));
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.confetti.setMatrixAt(n,this.dummy.matrix);
      this.confetti.setColorAt(n,this.color.setHex(RacePresentation.palette[i%RacePresentation.palette.length]));
      n++;
    }
    this.confetti.count=n;this.confetti.visible=n>0;
    if(n){this.confetti.instanceMatrix.needsUpdate=true;this.confetti.instanceColor!.needsUpdate=true;}
  }

  get snapshot() {return {signal:this.signal,housings:this.housing.visible,lights:this.lights.visible,confetti:this.confetti.count};}

  dispose() {
    this.disposed=true;this.group.removeFromParent();this.group.clear();
    for(const m of [this.housing,this.lights,this.confetti]){
      m.dispose();m.geometry.dispose();(m.material as THREE.Material).dispose();
    }
  }
}
