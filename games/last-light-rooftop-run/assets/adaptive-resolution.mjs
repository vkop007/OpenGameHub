// MIT. OpenGameHub Cycle 1 research prototype.
/**
 * Slow-to-recover governor for AUTO graphics only.
 * Feed raw requestAnimationFrame intervals while active, not clamped physics
 * dt. Pause/reset after tab suspension, visibility changes or load/resize.
 * User-selected quality profiles and native CSS/HUD stay independent.
 */
export function makeResolutionGovernor({
  levels = [1, 0.85, 0.7, 0.55],
  targetFps = 60,
  windowFrames = 45,
  slowWindows = 2,
  fastWindows = 5,
  cooldownWindows = 2,
  initialIndex = 0
} = {}) {
  if (!levels.length || levels.some((v,i) => !Number.isFinite(v) || v <= 0 || v > 1 || (i && v >= levels[i-1]))) throw new RangeError('Levels must descend in (0,1]');
  if (!(targetFps > 0 && windowFrames >= 10 && Number.isInteger(windowFrames))) throw new RangeError('Invalid target/window');
  let index = Math.max(0, Math.min(levels.length - 1, initialIndex));
  let samples = [], slow = 0, fast = 0, cooldown = 0;
  const interval = 1000 / targetFps;
  const reset = () => { samples = []; slow = fast = 0; cooldown = 0; };
  function sample(rawDtMs, active = true) {
    // Background/resume or a long GC/compile spike must not downshift.
    if (!active || !Number.isFinite(rawDtMs) || rawDtMs <= 0 || rawDtMs > 250) {
      reset(); return null;
    }
    samples.push(rawDtMs);
    if (samples.length < windowFrames) return null;
    const sorted = samples.sort((a,b) => a-b);
    const p80 = sorted[Math.ceil(sorted.length * .8)-1];
    samples = [];
    if (cooldown > 0) { cooldown--; return null; }
    // Hysteresis: neutral band prevents thrashing near one budget threshold.
    if (p80 > interval * 1.30) { slow++; fast = 0; }
    else if (p80 <= interval * 1.08) { fast++; slow = 0; }
    else { slow = fast = 0; }
    const before = index;
    if (slow >= slowWindows && index < levels.length - 1) index++;
    if (fast >= fastWindows && index > 0) index--;
    if (index === before) return null;
    slow = fast = 0;
    cooldown = cooldownWindows;
    return { scale: levels[index], before: levels[before], p80Ms: p80, direction: index > before ? 'down' : 'up' };
  }
  return { sample, reset, get scale() { return levels[index]; }, get index() { return index; } };
}

/** Budget base DPR first, then apply governor scaling for canvas only. */
export function budgetedDpr(width, height, deviceDpr, cap, pixelBudget, scale = 1, floor = .5) {
  const pixels = Math.max(1, width) * Math.max(1, height);
  const maxDpr = Math.max(Number.EPSILON, Math.min(Math.max(deviceDpr, Number.EPSILON), cap, Math.sqrt(pixelBudget / pixels)));
  // A minimum is desirable, but never violate a hard cap/budget on huge displays.
  const desired = Math.min(maxDpr, Math.max(floor, maxDpr * scale));
  return Math.floor(desired * 1000) / 1000 || desired;
}
