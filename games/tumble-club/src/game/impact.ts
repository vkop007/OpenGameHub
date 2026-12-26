import * as THREE from "three";
import type { Effect } from "./sim";

const CAPACITY = 180;
const STYLE: Record<Effect["kind"], { color: number; bright: number; count: number; lift: number; spread: number; life: number }> = {
  splash:     { color: 0x55d8ef, bright: 0xe7fffb, count: 24, lift: 3.8, spread: 3.5, life: 0.65 },
  hit:        { color: 0xffb82e, bright: 0xfff2b4, count: 12, lift: 1.7, spread: 3.3, life: 0.38 },
  zap:        { color: 0xff4b49, bright: 0xffe37a, count: 18, lift: 2.3, spread: 3.4, life: 0.47 },
  kick:       { color: 0xfaf7df, bright: 0xffd56a, count: 12, lift: 1.3, spread: 3.5, life: 0.31 },
  checkpoint: { color: 0x54d7ad, bright: 0xffe17b, count: 28, lift: 4.1, spread: 3.1, life: 0.76 },
  bounce:     { color: 0xffd166, bright: 0xfff6d7, count: 16, lift: 3.0, spread: 2.8, life: 0.45 },
  erupt:      { color: 0xff622e, bright: 0xffca51, count: 22, lift: 5.0, spread: 2.6, life: 0.63 },
};

/** Bounded impact particle pool. One extra draw call only while active; no
 * timers, allocations or input/simulation changes during regular frames. */
export class ImpactParticles {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private position = new Float32Array(CAPACITY * 3);
  private color = new Float32Array(CAPACITY * 3);
  private velocity = new Float32Array(CAPACITY * 3);
  private remaining = new Float32Array(CAPACITY);
  private life = new Float32Array(CAPACITY);
  private size = new Float32Array(CAPACITY);
  private opacity = new Float32Array(CAPACITY);
  private seen = new WeakSet<Effect>();
  private cursor = 0;
  private seed = 0x4c75636b;
  private tint = new THREE.Color();
  private highlight = new THREE.Color();

  constructor() {
    const geo = new THREE.BufferGeometry();
    for (const [key, values, itemSize] of [
      ["position", this.position, 3],
      ["particleColor", this.color, 3],
      ["particleSize", this.size, 1],
      ["particleOpacity", this.opacity, 1],
    ] as const) {
      geo.setAttribute(key, new THREE.BufferAttribute(values, itemSize).setUsage(THREE.DynamicDrawUsage));
    }
    const material = new THREE.ShaderMaterial({
      uniforms: { pixelScale: { value: 420 } },
      vertexShader: `
        uniform float pixelScale;
        attribute vec3 particleColor;
        attribute float particleSize;
        attribute float particleOpacity;
        varying vec3 vColor;
        varying float vOpacity;
        void main() {
          vec4 viewPos = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewPos;
          gl_PointSize = clamp(particleSize * pixelScale / max(-viewPos.z, 0.5), 1.0, 20.0);
          vColor = particleColor;
          vOpacity = particleOpacity;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vOpacity;
        void main() {
          float radial = length(gl_PointCoord * 2.0 - 1.0);
          float alpha = (1.0 - smoothstep(0.5, 1.0, radial)) * vOpacity;
          if(alpha < 0.01) discard;
          gl_FragColor = vec4(vColor, alpha);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.points = new THREE.Points(geo, material);
    this.points.name = "pooled race feedback";
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;
  }

  private random() {
    // Independent PRNG: particle appearance never consumes gameplay RNG.
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private emit(effect: Effect) {
    const style = STYLE[effect.kind];
    this.tint.setHex(style.color);
    this.highlight.setHex(style.bright);
    for (let j = 0; j < style.count; j++) {
      const i = this.cursor++ % CAPACITY, o = i * 3, a = this.random() * Math.PI * 2;
      const r = (0.35 + this.random() * .65) * style.spread;
      const l = style.life * (0.76 + this.random() * .42);
      this.life[i] = this.remaining[i] = l;
      this.size[i] = 0.095 + this.random() * .12;
      this.opacity[i] = .88;
      this.position[o] = effect.pos.x + Math.cos(a) * .16;
      this.position[o + 1] = effect.pos.y + .18 + this.random() * .19;
      this.position[o + 2] = effect.pos.z + Math.sin(a) * .16;
      this.velocity[o] = Math.cos(a) * r;
      this.velocity[o + 1] = style.lift * (.48 + this.random() * .8);
      this.velocity[o + 2] = Math.sin(a) * r;
      const c = this.random() < .33 ? this.highlight : this.tint;
      this.color[o] = c.r; this.color[o + 1] = c.g; this.color[o + 2] = c.b;
    }
  }

  update(dt: number, effects: readonly Effect[], pixelScale: number) {
    let emitted = false;
    for (const effect of effects) {
      if (this.seen.has(effect)) continue;
      this.seen.add(effect);
      // Don't play stale bursts if a long background suspension consumed an effect.
      if (effect.t < Math.min(.24, effect.life * .55)) { this.emit(effect); emitted = true; }
    }
    if (!this.points.visible && !emitted) return;
    const drag = Math.exp(-1.8 * dt);
    let active = 0;
    for (let i = 0; i < CAPACITY; i++) {
      if (this.remaining[i] <= 0) continue;
      const o = i * 3;
      this.remaining[i] = Math.max(0, this.remaining[i] - dt);
      if (!this.remaining[i]) { this.opacity[i] = 0; continue; }
      this.velocity[o] *= drag;
      this.velocity[o + 1] -= 7.6 * dt;
      this.velocity[o + 2] *= drag;
      this.position[o] += this.velocity[o] * dt;
      this.position[o + 1] += this.velocity[o + 1] * dt;
      this.position[o + 2] += this.velocity[o + 2] * dt;
      this.opacity[i] = Math.min(.9, this.remaining[i] / this.life[i] * 1.5);
      active++;
    }
    this.points.visible = active > 0;
    this.points.material.uniforms.pixelScale.value = pixelScale;
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.particleOpacity.needsUpdate = true;
    if (emitted) a.particleColor.needsUpdate = a.particleSize.needsUpdate = true;
  }

  reset() {
    this.remaining.fill(0);
    this.opacity.fill(0);
    this.points.visible = false;
    this.points.geometry.attributes.particleOpacity.needsUpdate = true;
    this.seen = new WeakSet();
  }

  dispose() {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
