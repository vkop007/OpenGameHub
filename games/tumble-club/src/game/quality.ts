/** RAF timestamps can precede performance.now() after manual/immediate
 * resume on a compositor-stalled frame. Never extrapolate a visual or
 * simulation integrator backward or pass nonfinite timing. */
export function safeFrameDelta(milliseconds:number) {
  return Number.isFinite(milliseconds) ? Math.max(0,Math.min(.1,milliseconds/1000)) : 0;
}

/**
 * Conservative automatic canvas-resolution governor (based on the OpenGameHub
 * Cycle 1 MIT prototype). It measures sustained RAF timing, not clamped fixed
 * physics dt. A percentile suppresses isolated spikes, hysteresis avoids
 * resolution thrashing, and restoration is deliberately slower than reduction.
 */
export class AdaptiveResolution {
  readonly scales = [1, 0.85, 0.72, 0.55] as const;
  index = 0;
  private samples: number[] = [];
  private slow = 0;
  private fast = 0;
  private cooldown = 0;
  private warmup = 60;

  resetTiming() {
    this.samples.length = 0;
    this.slow = this.fast = 0;
    this.cooldown = 0;
    this.warmup = 30;
  }

  sample(rawDt: number, active: boolean): boolean {
    if (!active || !Number.isFinite(rawDt) || rawDt <= 0 || rawDt > 1000) {
      this.resetTiming();
      return false;
    }
    if (this.warmup > 0) { this.warmup--; return false; }
    // At very slow yet actively rendering devices, count sustained bad
    // frames, but cap the influence of a single scheduler pause.
    this.samples.push(Math.min(250, rawDt));
    if (this.samples.length < 45) return false;
    this.samples.sort((a,b) => a-b);
    const p80 = this.samples[Math.ceil(this.samples.length * .8) - 1];
    this.samples.length = 0;
    if (this.cooldown > 0) { this.cooldown--; return false; }
    if (p80 > 25.0) { this.slow++; this.fast = 0; }
    else if (p80 <= 18.2) { this.fast++; this.slow = 0; }
    else { this.slow = this.fast = 0; }

    const previous = this.index;
    if (this.slow >= 2 && this.index < this.scales.length - 1) this.index++;
    else if (this.fast >= 5 && this.index > 0) this.index--;
    if (previous === this.index) return false;
    this.slow = this.fast = 0;
    this.cooldown = 2;
    return true;
  }

  get shadowSize() { return this.index >= 2 ? 1024 : 2048; }

  pixelRatio(width: number, height: number, deviceDpr: number) {
    // Keep pixel cost bounded even on large high-DPI screens. DOM HUD stays
    // native resolution. Never violate the hard bound by enforcing a floor.
    const max = Math.max(Number.EPSILON, Math.min(Math.max(deviceDpr || 1, Number.EPSILON),1.5,Math.sqrt(2_450_000 / Math.max(1, width*height))));
    return Math.min(max, Math.max(.7, max * this.scales[this.index]));
  }
}
