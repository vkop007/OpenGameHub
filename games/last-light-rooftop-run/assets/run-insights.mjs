/*
 * LAST LIGHT 1.2.0 — read-only session timing and route insights.
 * These labels are the actual checkpoint order in the existing game's
 * buildCheckpoints / buildLevel2Checkpoints / buildLevel3Checkpoints.
 * They are not a reconstructed course map, and do not change physics.
 */
export const COURSES = Object.freeze({
  1: Object.freeze({
    title: 'Golden Hour',
    gates: Object.freeze(['HVAC Terrace', 'Scaffolding', 'Glass Atrium', 'Skybridge', 'Spire Ascent']),
    brief: 'Start on the launchpad, cross the utility terraces and suspended routes, then climb to the beacon.',
    tip: 'Build momentum with sprint; use jump and vault at rooftop obstacles. Checkpoints provide recovery points.'
  }),
  2: Object.freeze({
    title: 'Dusk Gauntlet',
    gates: Object.freeze(['Wall-Run Island', 'Crane Boom', 'Zig-Zag Canyon', 'Skybridge Ramp', 'Apex Spire']),
    brief: 'A twilight route through wall-run alleys, narrow crane crossings and a high-speed skybridge.',
    tip: 'Chain wall-runs, slides and landing rolls. Keep your next gate in sight before committing to a narrow crossing.'
  }),
  3: Object.freeze({
    title: 'Neon Zenith',
    gates: Object.freeze(['Neon Canyon', 'Broken Skybridge', 'Twin Cranes', 'Glass Prism', 'Double-Slide Terrace', 'Zenith Tower']),
    brief: 'A midnight route through broken skybridges, neon canyons and the final 82-metre spire climb.',
    tip: 'Use the established movement controls for broken bridges, crane transitions and consecutive slides. The last gate is not the finish; reach the beacon.'
  })
});

export function parseCheckpoint(label = '') {
  const match = /^CP\s+(\d+)\s*\/\s*(\d+)$/i.exec(String(label).trim());
  if (!match) return null;
  const reached = Number(match[1]), total = Number(match[2]);
  return Number.isSafeInteger(total) && total > 0 && total <= 30 &&
    Number.isSafeInteger(reached) && reached >= 0 && reached <= total
    ? { reached, total } : null;
}

export function parseTimeLabel(label = '') {
  const match = /^(\d{1,6}):([0-5]\d)\.(\d{2})$/.exec(String(label).trim());
  if (!match) return null;
  const ms = Number(match[1]) * 60_000 + Number(match[2]) * 1000 + Number(match[3]) * 10;
  return Number.isSafeInteger(ms) ? ms : null;
}

export function formatTime(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const n = Math.floor(ms);
  return String(Math.floor(n / 60_000)).padStart(2, '0') + ':' +
    String(Math.floor(n % 60_000 / 1000)).padStart(2, '0') + '.' +
    String(Math.floor(n % 1000 / 10)).padStart(2, '0');
}

export function formatDelta(ms) {
  if (!Number.isFinite(ms)) return null;
  if (Math.abs(ms) < 10) return 'Matched last split';
  return (ms < 0 ? 'Ahead ' : 'Behind ') + (Math.abs(ms) / 1000).toFixed(2) + 's';
}

// The original split toast is "<gate name>  MM:SS.cc [(±s)]".
export function splitFromToast(toast, checkpointName) {
  if (!checkpointName) return null;
  const text = String(toast ?? '').trim();
  const normalized = checkpointName.toUpperCase();
  if (!text.toUpperCase().startsWith(normalized + ' ')) return null;
  const tail = text.slice(normalized.length).trim();
  const stamp = /^(\d{1,6}:[0-5]\d\.\d{2})(?:\s|$)/.exec(tail);
  return stamp ? parseTimeLabel(stamp[1]) : null;
}

export function courseId(value) {
  const n = Number(value);
  return Object.hasOwn(COURSES, n) ? n : null;
}

const emptyStats = () => ({ attempts: 0, completed: 0, bestMs: null, last: null, lastCompleted: null });
const cloneAttempt = run => run && ({ ...run, splits: run.splits.slice() });

/**
 * Session-only observer. Inputs are actual game state/timer and existing
 * checkpoint/split UI; no fabricated interpolation or elapsed wall time.
 * Never count a zero-time debug finish, menu selection, or idle ready state as
 * a timed attempt. Missing split samples stay null rather than guessing.
 */
export function createRunJournal() {
  const totals = new Map();
  let current = null;
  let serial = 0;
  function statsFor(id) {
    if (!totals.has(id)) totals.set(id, emptyStats());
    return totals.get(id);
  }
  function closeAttempt(completed, finalMs = current?.timeMs ?? 0) {
    if (!current) return;
    const stats = statsFor(current.course);
    const attempt = {
      ...current, previousCompletedMs: stats.lastCompleted?.timeMs ?? null, timeMs: Number.isFinite(finalMs) ? Math.max(0, Math.round(finalMs)) : current.timeMs,
      completed: !!completed, splits: current.splits.slice()
    };
    stats.attempts++;
    stats.last = attempt;
    if (attempt.completed) {
      stats.completed++;
      stats.lastCompleted = attempt;
      if (stats.bestMs === null || attempt.timeMs < stats.bestMs) stats.bestMs = attempt.timeMs;
    }
    current = null;
  }
  function update(sample = {}) {
    const course = courseId(sample.course);
    const state = sample.state;
    const t = Number(sample.timerMs);
    if (!course || !Number.isFinite(t) || t < 0) return;
    const elapsed = Math.round(t);
    const expected = COURSES[course].gates;
    const cp = sample.checkpoint && sample.checkpoint.total === expected.length
      ? Math.min(expected.length, Math.max(0, sample.checkpoint.reached)) : 0;
    const active = state === 'running' || state === 'paused' || state === 'ready';

    // Engine restart resets its real clock. The old attempt is preserved
    // even if the observer only sees the new run after input resumes.
    if (current && (current.course !== course || state === 'menu' ||
        (state === 'ready' && elapsed === 0) ||
        (active && elapsed < current.timeMs - 15))) closeAttempt(false);

    if (!current && elapsed > 0 && (state === 'running' || state === 'paused')) {
      current = {
        id: ++serial, course, timeMs: elapsed, reached: 0, completed: false,
        total: expected.length, splits: expected.map(() => null),
        comparison: null, comparisonGate: 0
      };
    }
    if (!current || current.course !== course) return;

    current.timeMs = Math.max(current.timeMs, elapsed);
    if (cp > current.reached) {
      current.reached = cp;
      // Only trust a timestamp the original game explicitly assigned to
      // this gate. If sampling missed several gates, the intermediate
      // slots remain null until the actual finish results provide them.
      const split = splitFromToast(sample.splitToast, expected[cp - 1]);
      if (split !== null && split <= elapsed + 20) {
        current.splits[cp - 1] = split;
        const prior = statsFor(course).last?.splits[cp - 1];
        current.comparison = prior == null ? null : split - prior;
        current.comparisonGate = cp;
      } else {
        current.comparison = null;
        current.comparisonGate = 0;
      }
    }
    if (state === 'finished' && elapsed > 0) {
      if (Array.isArray(sample.finishSplits)) {
        for (const row of sample.finishSplits) {
          const i = expected.indexOf(row?.name);
          const split = parseTimeLabel(row?.time);
          if (i >= 0 && split !== null && split <= elapsed + 20) {
            current.splits[i] = split;
            current.reached = Math.max(current.reached, i + 1);
          }
        }
      }
      // The real game's finish state is authoritative. Do not invent
      // cleared gates if it legitimately finishes with some unrecorded.
      closeAttempt(true, elapsed);
    }
  }
  function getStats(course) {
    const id = courseId(course);
    const stats = id ? statsFor(id) : emptyStats();
    return { ...stats, last: cloneAttempt(stats.last), lastCompleted: cloneAttempt(stats.lastCompleted) };
  }
  return {
    update,
    get current() { return cloneAttempt(current); },
    getStats
  };
}
