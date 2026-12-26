/**
 * Frostline mission state is independent of WebGL, input, and storage.
 * Every objective is completed by driving the rover in the world; no
 * automatic menu-only progress or persistence is required.
 */
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;

export const PROFILES = Object.freeze([
  Object.freeze({
    id: 'standard', name: 'Mountain Rescue', difficulty: 'Standard',
    limit: 300, stopSeconds: 3, speedLimit: 50, recoveryCost: 7, recoveryDamage: 4,
    grip: 1, iceGrip: .70, maxSpeed: 27.5, damageFactor: 1,
    description: 'Locate a stranded crew, collect relief supplies, and return both safely to the alpine rescue base.',
    conditions: 'Winter daylight · mixed grip'
  }),
  Object.freeze({
    id: 'whiteout', name: 'Whiteout Response', difficulty: 'Expert',
    limit: 230, stopSeconds: 5, speedLimit: 42, recoveryCost: 10, recoveryDamage: 7,
    grip: .83, iceGrip: .56, maxSpeed: 24, damageFactor: 1.28,
    description: 'Complete the same rescue in low visibility, with icy handling, a shorter deadline and more fragile cargo.',
    conditions: 'Whiteout · reduced grip'
  }),
  Object.freeze({
    id: 'nightfall', name: 'Nightfall Dispatch', difficulty: 'Advanced',
    limit: 270, stopSeconds: 4, speedLimit: 44, recoveryCost: 8, recoveryDamage: 5,
    grip: .92, iceGrip: .64, maxSpeed: 25.5, damageFactor: 1.14,
    description: 'A late dispatch takes you through the same complete rescue at fading light. Read the twin headlamps and illuminated service points, brake early on cold ice, and keep the crew and supplies safe.',
    conditions: 'Alpine twilight · illuminated route'
  })
]);

export const OBJECTIVES = Object.freeze([
  Object.freeze({
    title: 'Relay contact', description: 'Reach the marked radio relay to confirm the stranded crew’s position.',
    kind: 'drive', completed: 'Radio contact established · Crew located'
  }),
  Object.freeze({
    title: 'Recover stranded crew', description: 'Stop inside the marked pickup area and hold position while the crew boards.',
    kind: 'stop', completed: 'Crew safely aboard'
  }),
  Object.freeze({
    title: 'Collect relief supplies', description: 'Stop inside the supply cache marker and hold while the cargo is loaded.',
    kind: 'stop', completed: 'Relief supplies loaded'
  }),
  Object.freeze({
    title: 'Cross the avalanche pass', description: 'Drive carefully through the ice hazard and reach the next marked route point. Respect the speed limit.',
    kind: 'hazard', completed: 'Avalanche pass cleared'
  }),
  Object.freeze({
    title: 'Ridge relay', description: 'Reach the final radio relay and signal the rescue base.',
    kind: 'drive', completed: 'Rescue base notified · Final approach'
  }),
  Object.freeze({
    title: 'Deliver to rescue base', description: 'Stop in the arrival zone and hold while the crew and relief cargo are transferred.',
    kind: 'deliver', completed: 'Rescue complete · Crew and cargo delivered'
  })
]);

export const STOP_RADIUS = 14;
export const DRIVE_RADIUS = 14;
export const STOP_SPEED = 1.05; // m/s, under 4 km/h

export function getProfile(id) {
  return PROFILES.find(profile => profile.id === id) || PROFILES[0];
}

export function blankRecords() {
  return Object.fromEntries(PROFILES.map(p => [p.id,{ attempts: 0, completed: 0, bestTime: null, bestScore: 0, medal: null }]));
}

const medalRank = medal => ({ Gold:3, Silver:2, Bronze:1 })[medal] || 0;

export function recordResult(records, result) {
  const old = records[result.profileId] || { attempts: 0, completed: 0, bestTime: null, bestScore: 0, medal: null };
  const newTime = result.success && (old.bestTime == null || result.elapsed < old.bestTime);
  const newScore = result.success && result.score > old.bestScore;
  const next = {
    attempts: old.attempts + 1, completed: old.completed + Number(result.success),
    bestTime: newTime ? result.elapsed : old.bestTime,
    bestScore: newScore ? result.score : old.bestScore,
    medal: result.success && medalRank(result.medal) > medalRank(old.medal) ? result.medal : old.medal
  };
  records[result.profileId] = next;
  return { ...next, isNewBest: !!(newTime || newScore) };
}

export class RescueMission {
  constructor(profileId, progress) {
    if (!Array.isArray(progress) || progress.length !== OBJECTIVES.length ||
        progress.some((v,i) => !Number.isFinite(v) || (i && v <= progress[i-1]))) {
      throw new Error('The rescue course must contain six ordered objective markers.');
    }
    this.profile = getProfile(profileId);
    this.checkpointProgress = [...progress];
    this.elapsed = 0;
    this.completed = 0;
    this.integrity = 100;
    this.hold = 0;
    this.crewOnboard = false;
    this.cargoOnboard = false;
    this.crewRescued = false;
    this.cargoDelivered = false;
    this.done = false;
    this.success = false;
    this.reason = '';
    this.score = 0;
    this.medal = 'Incomplete';
    this.damageNotice = 0;
    this.recoveries = 0;
    this.hazardExposure = 0;
    this.maxHazardSpeed = 0;
  }

  get stage() { return OBJECTIVES[Math.min(this.completed, OBJECTIVES.length - 1)]; }
  get remaining() { return Math.max(0, this.profile.limit - this.elapsed); }
  get hazardStart() { return this.checkpointProgress[2] + 35; }
  get hazardEnd() { return this.checkpointProgress[3] - 10; }
  isHazard(progress) { return Number.isFinite(progress) && progress >= this.hazardStart && progress <= this.hazardEnd; }

  evaluateResult(success, reason) {
    if (this.done) return;
    this.done = true;
    this.success = success;
    this.reason = reason;
    this.score = this.completed * 1000;
    if (success) {
      this.crewRescued = this.crewOnboard;
      this.cargoDelivered = this.cargoOnboard;
      this.score += Math.round(this.remaining * 15 + this.integrity * 20);
      this.medal = this.integrity >= 90 && this.elapsed <= this.profile.limit * .76 && this.recoveries === 0 ? 'Gold'
        : this.integrity >= 65 && this.elapsed <= this.profile.limit * .94 ? 'Silver' : 'Bronze';
    } else {
      this.medal = 'Incomplete';
    }
  }

  checkFailure() {
    if (this.integrity <= 0) {
      this.integrity = 0;
      this.evaluateResult(false,'The rescue rover is no longer safe to continue. Keep the vehicle and cargo protected on icy roads.');
    } else if (this.elapsed >= this.profile.limit) {
      this.elapsed = this.profile.limit;
      this.evaluateResult(false,'The weather window closed before the crew and relief supplies reached the base.');
    }
  }

  // Recovery never changes current objective or awarded progress.
  recover() {
    if (this.done) return { message: '' };
    this.recoveries++;
    this.elapsed = Math.min(this.profile.limit, this.elapsed + this.profile.recoveryCost);
    this.integrity = clamp(this.integrity - this.profile.recoveryDamage, 0, 100);
    this.hold = 0;
    this.checkFailure();
    return {message: 'Recovered to safe route · +' + this.profile.recoveryCost + 's · −' + this.profile.recoveryDamage + '% condition'};
  }

  step({dt, progress, distance, crossed, speed, offRoadDistance, collisionDamage = 0}) {
    if (this.done) return {};
    const seconds = clamp(finite(dt), 0, .25);
    this.elapsed += seconds;
    this.damageNotice = Math.max(0, this.damageNotice - seconds);
    const kmh = Math.abs(finite(speed) * 3.6);
    const hazard = this.isHazard(progress);
    let damage = clamp(finite(collisionDamage), 0, 35);
    if (hazard) {
      this.hazardExposure += seconds;
      this.maxHazardSpeed = Math.max(this.maxHazardSpeed,kmh);
      // Speed limits are meaningful. Vehicle condition deteriorates if icy
      // sections are crossed too quickly, especially with crew/cargo aboard.
      damage += Math.max(0, kmh - this.profile.speedLimit - 3) * .060 * this.profile.damageFactor * seconds;
    }
    const shoulder = clamp((finite(offRoadDistance) - 8.6) / 9.5, 0, 1);
    damage += shoulder * Math.max(0,kmh - 24) * .035 * this.profile.damageFactor * seconds;
    this.integrity = clamp(this.integrity - damage,0,100);
    let message = '';
    if (damage > 0.01 && this.damageNotice <= 0) {
      message = collisionDamage > 0 ? 'Impact · Vehicle condition reduced'
        : hazard && kmh > this.profile.speedLimit + 3 ? 'Overspeed on ice · Condition dropping' : 'Rough shoulder · Reduce speed';
      this.damageNotice = 3.2;
    }
    this.checkFailure();
    if (this.done) return { message, done: true };
    const objective = this.stage;
    const close = finite(distance, Infinity) <= STOP_RADIUS;
    let reached = false;
    if (objective.kind === 'stop' || objective.kind === 'deliver') {
      if (close && Math.abs(finite(speed)) <= STOP_SPEED) {
        this.hold = Math.min(this.profile.stopSeconds, this.hold + seconds);
      } else {
        this.hold = 0; // a moving rover cannot safely load people or supplies
      }
      reached = this.hold >= this.profile.stopSeconds - 1e-7;
    } else {
      reached = !!crossed || finite(distance,Infinity) <= DRIVE_RADIUS;
    }
    if (!reached) return { message };
    const completedObjective = this.completed;
    if (completedObjective === 1) this.crewOnboard = true;
    if (completedObjective === 2) this.cargoOnboard = true;
    this.completed++;
    this.hold = 0;
    this.score = this.completed * 1000;
    if (this.completed === OBJECTIVES.length) {
      const delivered = this.crewOnboard && this.cargoOnboard;
      this.evaluateResult(delivered, delivered
        ? 'Crew and relief cargo safely transferred to the alpine rescue base.'
        : 'Delivery incomplete. Crew and relief cargo are both required.');
    }
    return { message: objective.completed, objectiveCompleted: completedObjective, done: this.done };
  }

  getObjective({ progress=0, distance=Infinity, speed=0 }={}) {
    const stage = this.stage;
    const stop = stage.kind === 'stop' || stage.kind === 'deliver';
    const close = distance <= STOP_RADIUS;
    const hazard = this.isHazard(progress);
    const kmh = Math.abs(speed * 3.6);
    let status = 'Approach the marked route point';
    if (this.done) status = this.success ? 'All rescue objectives completed' : 'Mission ended';
    else if (stop) {
      if (!close) status = 'Approach the marked loading zone';
      else if (Math.abs(speed) > STOP_SPEED) status = 'Brake to a full stop';
      else status = 'Hold position · transfer underway';
    } else if (hazard) {
      status = kmh > this.profile.speedLimit + 3 ? 'Overspeed · slow down on ice' : 'Ice hazard · maintain safe speed';
    } else if (stage.kind === 'hazard') {
      status = 'Approach the icy avalanche sector';
    }
    return {
      index: this.completed,
      total: OBJECTIVES.length,
      title: stage.title,
      description: stage.description,
      kind: stage.kind,
      status,
      close,
      holdProgress: stop ? clamp(this.hold / this.profile.stopSeconds,0,1) : 0,
      holdSeconds: stop ? this.profile.stopSeconds : 0,
      speedLimit: this.profile.speedLimit,
      hazardActive: hazard
    };
  }

  result() {
    return {
      success:this.success, elapsed:this.elapsed, checkpoint:this.completed, checkpointCount:OBJECTIVES.length,
      profileId:this.profile.id, profileName:this.profile.name, score:this.score,
      integrity:Math.round(this.integrity), crewRescued:this.crewRescued, cargoDelivered:this.cargoDelivered,
      crewOnboard:this.crewOnboard, cargoOnboard:this.cargoOnboard, reason:this.reason, medal:this.medal,
      recoveries:this.recoveries, maxHazardSpeed:Math.round(this.maxHazardSpeed)
    };
  }
}
