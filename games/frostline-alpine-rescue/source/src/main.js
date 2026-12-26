import * as THREE from 'three';
import { createRescueAudio } from './rescue-audio.js';
import {CABIN_FOV,CABIN_NEAR,EXTERIOR_NEAR} from './cockpit.js';
import { createWorld } from './world.js';
import { createVehicle } from './vehicle.js';
import { createCinematic } from './cinematic.js';
import './base.css';
import { createUI } from './ui.js';
import { routeGuidance } from './route-guidance.js';
import { RescueMission, PROFILES, getProfile, blankRecords, recordResult, DRIVE_RADIUS } from './mission.js';
import { advanceApproachCue, isStopApproachEligible } from './approach-advisory.js';

const STEP = 1 / 60;
const START_PROGRESS = 18; // Park completely on the plowed road, not its leading edge.
const MAX_SPEED = 29;
const NS = 'opengamehub:bridge:v1';
const $game = document.querySelector('#game');
const canvas = document.querySelector('#game-canvas');
const boot = document.querySelector('#boot');
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const damp = THREE.MathUtils.damp;
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const touch = { forward: false, reverse: false, left: false, right: false, brake: false };
const keys = new Set();
const touchActions = Object.keys(touch);
const held = (...codes) => codes.some(code => keys.has(code));
const clearInput = () => { keys.clear(); for (const key of touchActions) touch[key] = false; };
let port, world, vehicle, cinema, ui, renderer, scene, camera, audio, contactShadow;
let needsRender = true;
let selectedProfile = 'standard', mission;
const records = blankRecords();
let collisionCooldown = 0, grip = 1, hazardActive = false, acceleration = 0;
let phase = 'menu', elapsed = 0, checkpoints = 0, score = 0, notice = '', noticeLeft = 0;
let quality = 'auto', appliedQuality = 'medium', sound = true, cameraMode = 'CHASE';
let fpsMean = 0, performanceClock = 0, lastQualityTime = 0, accumulator = 0, lastFrame = 0;
let speed = 0, steer = 0, yaw = 0, pitch = 0, roll = 0, throttle = 0, brake = 0, sideVelocity = 0;
let snapCamera = true, distance = 0, offRoad = false;
let cameraYaw = 0, roadCache, cpProgress = [], routeLengths = [], routeLength = 1;
let approachCue = null; // advisory presentation only; never consulted by drive/mission
const position = new THREE.Vector3();
const velocity = new THREE.Vector2();
const desiredEye = new THREE.Vector3();
const lookAt = new THREE.Vector3();
const desiredLook = new THREE.Vector3();
const interactionLook = new THREE.Vector3();
const previousPosition = new THREE.Vector3();
const targetDirection = new THREE.Vector3();
const cameraEuler = new THREE.Euler(0, 0, 0, 'YXZ');

function bridge(type, payload) {
  const data = { namespace: NS, type, payload };
  if (port) port.postMessage(data);
  else if (window.parent !== window) window.parent.postMessage(data, '*');
}

window.addEventListener('message', event => {
  if (event.source !== window.parent || event.data?.namespace !== NS) return;
  if (event.data.type === 'BRIDGE_INIT' && event.ports?.[0]) {
    port?.close();
    port = event.ports[0];
    port.onmessage = e => receivePlatform(e.data);
    port.start();
    if ($game.dataset.ready === 'true') bridge('GAME_READY');
    reportStatus();
  } else receivePlatform(event.data);
});

function receivePlatform(message) {
  if (message?.namespace !== NS || !ui) return;
  if (message.type === 'PAUSE_REQUEST' && phase === 'playing') pause();
  if (message.type === 'RESUME_REQUEST' && phase === 'paused') resume();
}

function reportStatus() {
  bridge('GAME_STATUS', {
    score,
    level: world ? checkpoints + '/' + world.checkpoints.length : '0/6',
    state: phase === 'result' ? 'gameover' : phase
  });
}

function findNearest(x, z) {
  const points = world.route;
  let min = Infinity, index = 0, t = 0, closestX = points[0].x, closestZ = points[0].z;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const u = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const px = a.x + dx * u, pz = a.z + dz * u;
    const dd = (x - px) ** 2 + (z - pz) ** 2;
    if (dd < min) { min = dd; index = i; t = u; closestX = px; closestZ = pz; }
  }
  return {
    distance: Math.sqrt(min), x: closestX, z: closestZ, index, t,
    progress: routeLengths[index] + t * (routeLengths[index + 1] - routeLengths[index]),
    heading: Math.atan2(points[index + 1].x - points[index].x, points[index + 1].z - points[index].z)
  };
}

function routePoint(at) {
  const route = world.route;
  const d = clamp(at, 0, routeLength);
  let i = 0;
  while (i < route.length - 2 && routeLengths[i + 1] < d) i++;
  const t = clamp((d - routeLengths[i]) / (routeLengths[i + 1] - routeLengths[i] || 1), 0, 1);
  const a = route[i], b = route[i + 1];
  return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), heading: Math.atan2(b.x - a.x, b.z - a.z) };
}

function setPosition(point) {
  world.breakTrackTrace?.();
  position.set(point.x, world.heightAt(point.x, point.z), point.z);
  yaw = point.heading;
  velocity.set(0, 0); speed = 0; sideVelocity = 0; steer = 0; pitch = 0; roll = 0;
  cameraYaw = yaw;
  snapCamera = true;
  roadCache = findNearest(position.x, position.z);
  previousPosition.copy(position);
}

function notify(message, seconds = 3.5) { notice = message; noticeLeft = seconds; }

function syncMission() {
  if (!mission) return;
  elapsed = mission.elapsed;
  checkpoints = mission.completed;
  score = mission.score;
}

function resetMission(id = selectedProfile) {
  approachCue=null;
  selectedProfile = getProfile(id).id;
  mission = new RescueMission(selectedProfile, cpProgress);
  syncMission();
  collisionCooldown = 0;
  grip = mission.profile.grip;
  hazardActive = false;
  acceleration = 0;
  world.resetTracks?.();
  world.setMissionProfile?.(selectedProfile);
  vehicle?.setMissionProfile?.(selectedProfile);
  vehicle?.setGraphicsQuality?.(appliedQuality);
  cinema?.setMissionProfile?.(selectedProfile);
  if (world.setActiveCheckpoint) world.setActiveCheckpoint(0); else world.setCheckpoint?.(0);
}

function selectProfile(id) {
  if (phase !== 'menu' || !PROFILES.some(profile => profile.id === id)) return;
  resetMission(id);
  needsRender = true;
  if (ui) updateInterface();
}

function begin(id) {
  clearInput();
  resetMission(typeof id === 'string' ? id : selectedProfile);
  setPosition(routePoint(START_PROGRESS));
  accumulator = 0;
  offRoad = false;
  noticeLeft = 0;
  qualityTimerReset();
  phase = 'playing';
  $game.dataset.state = phase;
  ui.showPlaying();
  notify('MISSION ACTIVE · ESTABLISH RADIO CONTACT', 3.8);
  initializeSound();
  canvas.focus({ preventScroll: true });
  reportStatus();
  updateInterface();
}

function returnToMenu() {
  clearInput();
  phase = 'menu'; $game.dataset.state = phase;
  resetMission(selectedProfile);
  accumulator = 0; noticeLeft = 0; offRoad = false;
  cameraMode = 'CHASE';
  setPosition(routePoint(START_PROGRESS));
  ui.showMenu();
  updateInterface(); updateSound(); reportStatus();
}

function pause() {
  if (phase !== 'playing') return;
  phase = 'paused'; $game.dataset.state = phase;
  clearInput(); accumulator = 0;
  ui.showPaused();
  updateSound();
  reportStatus();
  updateInterface();
}

function resume() {
  if (phase !== 'paused') return;
  clearInput(); accumulator = 0;
  phase = 'playing'; $game.dataset.state = phase;
  ui.showPlaying();
  initializeSound();
  canvas.focus({ preventScroll: true });
  reportStatus();
}

function recover(automatic = false) {
  if (phase !== 'playing') return;
  approachCue=null;
  const nearest = findNearest(position.x, position.z);
  const before = checkpoints ? cpProgress[checkpoints - 1] : START_PROGRESS;
  const next = cpProgress[checkpoints] ?? routeLength;
  const progress = nearest.distance > 95
    ? Math.max(START_PROGRESS, before + 4)
    : clamp(nearest.progress, Math.max(START_PROGRESS, before), Math.max(before, next - 28));
  setPosition(routePoint(progress));
  offRoad = false;
  const event = mission.recover();
  syncMission();
  notify((automatic ? 'OFF COURSE · ' : '') + event.message, 3.5);audioCue('recover');
  if (mission.done) finish();
}

function finish() {
  if (!mission?.done || phase === 'result') return;
  phase = 'result'; $game.dataset.state = phase; needsRender = true;
  const result=mission.result();if(!result.success)audioCue('fail');
  const personal = recordResult(records, result);
  syncMission();
  clearInput(); accumulator = 0;
  ui.showResult({ ...result, bestTime: personal.bestTime, bestScore: personal.bestScore, isNewBest: personal.isNewBest, records });
  reportStatus(); updateSound(); updateInterface();
}

function crossed(a, b, cp) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = clamp(((cp.x - a.x) * dx + (cp.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(cp.x - (a.x + dx * t), cp.z - (a.z + dz * t)) <= DRIVE_RADIUS;
}

function collisionDamage(dt, impactSpeed) {
  collisionCooldown = Math.max(0, collisionCooldown - dt);
  if (!Array.isArray(world.colliders)) return 0;
  for (const obstacle of world.colliders) {
    if (obstacle.active === false || !Number.isFinite(obstacle.x) || !Number.isFinite(obstacle.z) || !Number.isFinite(obstacle.radius)) continue;
    const contact = Math.max(.1,obstacle.radius) + 1.08;
    const dx=position.x-obstacle.x, dz=position.z-obstacle.z;
    const d=Math.hypot(dx,dz);
    if (d >= contact) continue;
    const nx = d>.001 ? dx/d : -Math.sin(yaw), nz=d>.001 ? dz/d : -Math.cos(yaw);
    // Resolve the contact at the outside of the actual obstacle footprint.
    position.x=obstacle.x+nx*(contact+.1);position.z=obstacle.z+nz*(contact+.1);
    position.y=world.heightAt(position.x,position.z);
    const normalVelocity=velocity.x*nx+velocity.y*nz;
    if(normalVelocity<0){velocity.x-=normalVelocity*nx*1.12;velocity.y-=normalVelocity*nz*1.12;}
    speed*=.16;
    if(collisionCooldown>0 || impactSpeed<2) return 0;
    collisionCooldown=1.2;
    return clamp(impactSpeed*.85,2,24)*mission.profile.damageFactor;
  }
  return 0;
}

function drive(dt) {
  const forward = touch.forward || held('KeyW', 'ArrowUp');
  const reverse = touch.reverse || held('KeyS', 'ArrowDown');
  // +Z is model-forward in a right-handed world, so +X appears left from chase.
  const targetSteer = Number(touch.left || held('KeyA', 'ArrowLeft')) - Number(touch.right || held('KeyD', 'ArrowRight'));
  const footbrake = touch.brake || held('Space');
  const profile = mission.profile;
  roadCache = findNearest(position.x, position.z);
  const roadDist = world.roadDistance ? Math.min(roadCache.distance, world.roadDistance(position.x, position.z)) : roadCache.distance;
  offRoad = roadDist > 8.7;
  const snow = THREE.MathUtils.smoothstep(roadDist, 6.6, 14.5);
  const previousHazard=hazardActive;hazardActive=mission.isHazard(roadCache.progress);if(hazardActive&&!previousHazard)audioCue('hazard');
  const roadGrip = hazardActive ? profile.iceGrip : profile.grip;
  grip = lerp(roadGrip, Math.min(roadGrip*.72,.60), snow);
  const throttleInput = forward && !reverse && !footbrake ? 1 : 0;
  const reverseInput = reverse && !forward && !footbrake ? 1 : 0;
  const braking = footbrake || (reverseInput && speed > .8) || (throttleInput && speed < -.8);
  throttle = damp(throttle, throttleInput || reverseInput, 7, dt);
  brake = damp(brake, braking ? 1 : 0, 12, dt);
  steer = damp(steer, targetSteer, targetSteer ? 5.8 : 8.0, dt);

  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const h0 = world.heightAt(position.x, position.z);
  const grade = (world.heightAt(position.x + sin * 2, position.z + cos * 2) - h0) / 2;
  const powerCondition = .72 + mission.integrity*.0028;
  const vMax = lerp(profile.maxSpeed*powerCondition, 11.2, snow);
  // Longitudinal acceleration and resistance are in m/s². The rescue rover
  // has slower initial acceleration and longer braking distances on ice.
  let accel = -grade * 4.5;
  if (throttleInput && speed >= -.8) accel += 6.6 * powerCondition * (.78+.22*grip) * (1 - clamp(speed / (vMax * 1.13), 0, .97));
  if (reverseInput && speed <= .8) accel -= 3.5 * grip * (1 - clamp(-speed / 6.8, 0, .93));
  const brakingPower = 9.4 * grip;
  if (braking) accel += speed > .06 ? -brakingPower : speed < -.06 ? brakingPower : 0;
  const drag = (throttleInput || reverseInput ? .09 : .36) + snow * .62;
  accel -= speed * drag * .34 + speed * Math.abs(speed) * .0018;
  const oldSpeed = speed;
  speed = clamp(speed + accel * dt, -6.8, Math.max(vMax, Math.abs(oldSpeed) - 4 * dt));
  if ((braking || !throttleInput && !reverseInput) && Math.sign(oldSpeed) !== Math.sign(speed)) speed = 0;
  if (!throttleInput && !reverseInput && Math.abs(speed) < .08) speed = 0;
  acceleration = (speed-oldSpeed)/dt;

  // Speed-sensitive bicycle steering, with true lateral slip on packed ice.
  const desiredYawChange = Math.tan(steer * .58) * speed / (3.25 + Math.abs(speed) * .45) * grip;
  yaw = wrap(yaw + desiredYawChange * dt);
  const vX = Math.sin(yaw) * speed, vZ = Math.cos(yaw) * speed;
  const traction = (braking && footbrake ? 2.4 : 5.6) * grip;
  velocity.x = damp(velocity.x, vX, traction, dt);
  velocity.y = damp(velocity.y, vZ, traction, dt);
  sideVelocity = velocity.x * Math.cos(yaw) - velocity.y * Math.sin(yaw);
  previousPosition.copy(position);
  position.x += velocity.x * dt;
  position.z += velocity.y * dt;
  position.y = world.heightAt(position.x, position.z);
  if (!Number.isFinite(position.y) || roadDist > 75) { recover(true); return; }
  const hit=collisionDamage(dt,Math.abs(oldSpeed));if(hit>0)audioCue('impact');
  world.recordTracks?.(position,yaw,Math.max(Math.abs(speed),velocity.length()),sideVelocity,dt);
  roadCache = findNearest(position.x,position.z);
  const groundAhead = world.heightAt(position.x + Math.sin(yaw) * 2.25, position.z + Math.cos(yaw) * 2.25);
  const groundBehind = world.heightAt(position.x - Math.sin(yaw) * 2.25, position.z - Math.cos(yaw) * 2.25);
  const groundRight = world.heightAt(position.x + Math.cos(yaw), position.z - Math.sin(yaw));
  const groundLeft = world.heightAt(position.x - Math.cos(yaw), position.z + Math.sin(yaw));
  pitch = damp(pitch, -Math.atan2(groundAhead - groundBehind, 4.5) + clamp(-acceleration*.004,-.035,.045), 6, dt);
  roll = damp(roll, Math.atan2(groundRight - groundLeft, 2) + steer * clamp(Math.abs(speed) / MAX_SPEED, 0, 1) * .075, 5, dt);
  if (noticeLeft > 0) noticeLeft -= dt;

  const cp = world.checkpoints[checkpoints];
  if (!cp) return;
  const objectiveDistance = Math.hypot(cp.x-position.x,cp.z-position.z);
  const event = mission.step({
    dt, progress:roadCache.progress, distance:objectiveDistance,
    crossed:crossed(previousPosition, position, cp), speed:Math.max(Math.abs(speed),velocity.length()),
    offRoadDistance:roadCache.distance, collisionDamage:hit
  });
  syncMission();
  if (event.message) notify(event.message,3.6);
  if (event.objectiveCompleted !== undefined) {
    audioCue(['relay','crew','cargo','relay','relay','deliver'][event.objectiveCompleted]||'relay');
    if (world.setActiveCheckpoint) world.setActiveCheckpoint(checkpoints); else world.setCheckpoint?.(checkpoints);
    reportStatus();
  }
  if (mission.done) finish();
}

function createContactShadow() {
  // A tiny baked radial contact patch maintains grounded tires when the
  // low graphics preset disables the expensive real-time shadow map.
  const side = 64, pixels = new Uint8Array(side * side * 4);
  for (let i = 0; i < side * side; i++) {
    const x = (i % side + .5) / side * 2 - 1;
    const y = (Math.floor(i / side) + .5) / side * 2 - 1;
    const alpha = Math.max(0, 1 - (x*x + y*y));
    pixels.set([18, 33, 42, Math.round(alpha * alpha * 136)], i * 4);
  }
  const texture = new THREE.DataTexture(pixels, side, side, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearFilter; texture.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
  const shadow = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.65, 6.25), material);
  mesh.rotation.x = -Math.PI / 2;
  shadow.add(mesh); scene.add(shadow);
  return shadow;
}

function updateVehicle(dt, time) {
  vehicle.root.position.copy(position);
  const roadOffset = .12 * (1 - THREE.MathUtils.smoothstep(roadCache?.distance || 0, 6.6, 8.5));
  vehicle.root.position.y += roadOffset;
  contactShadow.visible = appliedQuality === 'low' && (roadCache?.distance || 0) < 7.1;
  contactShadow.position.set(position.x, position.y + roadOffset + .035, position.z);
  contactShadow.rotation.set(pitch, yaw, roll, 'YXZ');
  vehicle.root.rotation.copy(cameraEuler.set(clamp(pitch, -.42, .42), yaw, clamp(roll, -.25, .25), 'YXZ'));
  vehicle.update({ speed, steer, dt, throttle, brake, time, offRoad, hazardActive, slip:Math.abs(sideVelocity), acceleration, grip });
}

function updateCamera(dt, menu = false, time = 0) {
  const inside=!menu&&cameraMode==='COCKPIT'&&vehicle.cabinAvailable;
  vehicle.setCabinView?.(inside);
  if(inside){
    // Actual local cabin anchor follows the player's suspension/heading.
    // Never interpolate a world-space eye through the solid vehicle walls.
    vehicle.cabinPose(desiredEye,desiredLook,{steer,speed});
    camera.position.copy(desiredEye);lookAt.copy(desiredLook);camera.lookAt(lookAt);
    if(camera.near!==CABIN_NEAR||camera.fov!==CABIN_FOV){camera.near=CABIN_NEAR;camera.fov=CABIN_FOV;camera.updateProjectionMatrix();}
    cameraYaw=yaw;snapCamera=false;return;
  }
  const leavingCabin=camera.near!==EXTERIOR_NEAR;
  if(leavingCabin){camera.near=EXTERIOR_NEAR;camera.updateProjectionMatrix();}
  const isHood = cameraMode === 'HOOD' && !menu;
  const angle = menu ? yaw + Math.sin(time * .12) * .22 : yaw;
  cameraYaw += wrap(angle - cameraYaw) * (1 - Math.exp(-dt * (isHood ? 11 : 4)));
  const f = Math.sin(cameraYaw), g = Math.cos(cameraYaw);
  const distance = isHood ? -1.95 : menu ? 10.6 : 8.8 + clamp(Math.abs(speed) / 18, 0, 1.5);
  desiredEye.set(position.x - f * distance, position.y + (isHood ? 2.35 : menu ? 4.6 : 3.65), position.z - g * distance);
  if (menu) { desiredEye.x += Math.cos(cameraYaw) * 3.5; desiredEye.z -= Math.sin(cameraYaw) * 3.5; }
  else if (!isHood) {
    const sway = clamp(-sideVelocity * .16, -.8, .8);
    desiredEye.x += Math.cos(cameraYaw) * sway;
    desiredEye.z -= Math.sin(cameraYaw) * sway;
  }
  desiredEye.y = Math.max(desiredEye.y, world.heightAt(desiredEye.x, desiredEye.z) + 1.2);
  const lookAhead = isHood ? 20 : menu ? 7.2 : 7 + clamp(speed, 0, 29) * .28;
  const aheadHeight = world.heightAt(position.x + f * 9, position.z + g * 9);
  desiredLook.set(position.x + f * lookAhead, lerp(position.y, aheadHeight, .28) + (isHood ? 1.9 : 2.3), position.z + g * lookAhead);
  // Only while genuinely stationary in a mission transfer, gently frame the
  // approaching people/cargo. Keep the usual chase eye/vehicle framing and
  // the player's chosen hood camera; never seize steering or move the rover.
  if(!menu&&!isHood&&phase==='playing'&&mission?.hold>0){const focus=world.interactionFocus?.();if(focus){interactionLook.set(focus.x,focus.y,focus.z);desiredLook.lerp(interactionLook,focus.weight);}}
  if (snapCamera) { camera.position.copy(desiredEye); lookAt.copy(desiredLook); snapCamera = false; }
  else {
    camera.position.lerp(desiredEye, 1 - Math.exp(-dt * (isHood ? 11 : 5.0)));
    lookAt.lerp(desiredLook, 1 - Math.exp(-dt * (isHood ? 11 : 5.8)));
  }
  camera.position.y = Math.max(camera.position.y, world.heightAt(camera.position.x, camera.position.z) + 1);
  camera.lookAt(lookAt);
  const targetFov = isHood ? 74 : 60 + clamp(Math.abs(speed) / MAX_SPEED, 0, 1) * 7;
  const nextFov = leavingCabin ? targetFov : damp(camera.fov, targetFov, 3, dt);
  if (Math.abs(nextFov - camera.fov) > .05) { camera.fov = nextFov; camera.updateProjectionMatrix(); }
}

function updateApproachCue(objective,progress,distance) {
  if (!roadCache || phase!=='playing' || offRoad) {approachCue=null;return null;}
  const braking=!!(touch.brake||held('Space'));
  const forward=!!(touch.forward||held('KeyW','ArrowUp'));
  const reverse=!!(touch.reverse||held('KeyS','ArrowDown'));
  const input={phase,objective,objectiveIndex:checkpoints,progress,checkpointProgress:cpProgress[checkpoints],distance,
    routeDistance:roadCache.distance,headingError:wrap(yaw-roadCache.heading),signedSpeed:speed,velocitySpeed:velocity.length(),
    grip,profile:mission.profile,grade:0,integrity:mission.integrity,throttle:Number(forward&&!reverse&&!braking),hold:mission.hold,braking};
  // Project only a relevant forward stop approach. No extra road scan or
  // terrain query for normal driving, pause, wrong way or already loaded.
  if (!isStopApproachEligible(input)) {approachCue=null;return null;}
  input.grade=(world.heightAt(position.x+Math.sin(yaw)*2,position.z+Math.cos(yaw)*2)-position.y)/2;
  approachCue=advanceApproachCue(input,approachCue);
  return approachCue;
}

function updateInterface() {
  if (!ui || !mission) return;
  const target = world.checkpoints[Math.min(checkpoints, world.checkpoints.length - 1)];
  targetDirection.subVectors(target, position);
  distance = Math.hypot(targetDirection.x, targetDirection.z);
  const progress = roadCache?.progress || 0;
  const currentObjective = mission.getObjective({ progress, distance, speed:Math.max(Math.abs(speed),velocity.length()) });
  if(mission.hold>0&&phase==='playing'){const liveStatus=world.interactionStatus?.();if(liveStatus)currentObjective.status=liveStatus;}
  const guidance = routeGuidance({position,yaw,nearest:roadCache,checkpoint:target,checkpointProgress:cpProgress[Math.min(checkpoints,world.checkpoints.length-1)],routeLength,routePoint,holdObjective:currentObjective.kind==='stop'||currentObjective.kind==='deliver',done:mission.done,offRoad});
  const currentRecord = records[selectedProfile];
  ui.update({
    speed: Math.round(speed * 3.6), elapsed, remaining: mission.remaining,
    checkpoint: checkpoints, checkpointCount: world.checkpoints.length, distance: Math.round(distance),
    route: world.route, checkpoints: world.checkpoints, position, heading: yaw, offRoad, quality,
    appliedQuality, paused: phase === 'paused', message: noticeLeft > 0 ? notice : '',
    guidance, bestTime:currentRecord.bestTime, camera: cameraMode, sound, score,
    progress: clamp(progress / routeLength, 0, 1),
    profiles:PROFILES, profileId:selectedProfile, profile:mission.profile, records,
    objective:currentObjective, approachAdvice:updateApproachCue(currentObjective,progress,distance), integrity:Math.round(mission.integrity), crewOnboard:mission.crewOnboard,
    cargoOnboard:mission.cargoOnboard, hazardActive:currentObjective.hazardActive, speedLimit:mission.profile.speedLimit
  });
  $game.dataset.speed = String(Math.round(speed * 3.6));
  $game.dataset.checkpoint = String(checkpoints);
  $game.dataset.elapsed = elapsed.toFixed(2);
  $game.dataset.routeProgress = (progress / routeLength).toFixed(4);
  $game.dataset.quality = appliedQuality;
  $game.dataset.profile = selectedProfile;
  $game.dataset.objective = mission.stage.kind;
  $game.dataset.hold = currentObjective.holdProgress.toFixed(2);
  $game.dataset.integrity = String(Math.round(mission.integrity));
  $game.dataset.crewOnboard = String(mission.crewOnboard);
  $game.dataset.cargoOnboard = String(mission.cargoOnboard);
  $game.dataset.sound=String(sound);$game.dataset.audioState=audio?.stats().state||'unavailable';
  $game.dataset.skyProfile=cinema?.missionProfile||selectedProfile;
  $game.dataset.headlightCount=String(vehicle?.nightHeadlightStats?.()?.beamCount||1);
  $game.dataset.headlightCookie=String(vehicle?.nightHeadlightStats?.()?.cookie||false);
  vehicle.updateCabinDisplay?.({speed,throttle,checkpoint:checkpoints,integrity:mission.integrity,profile:selectedProfile});
  $game.dataset.camera=cameraMode;
  $game.dataset.cabinActive=String(vehicle?.cabinStats?.()?.active||false);
  $game.dataset.cabinDisplay=String(vehicle?.cabinStats?.()?.instruments?.active||false);
  $game.dataset.cameraNear=String(camera.near);
}

function qualityTimerReset() {
  fpsMean = 0;
  performanceClock = 0;
  lastQualityTime = 0;
}

function changeQuality(value) {
  quality = ['auto', 'high', 'medium', 'low'].includes(value) ? value : 'auto';
  const actual = quality === 'auto' ? 'medium' : quality;
  // Small viewports still get the full scene; pixel resolution and shadows are adjusted.
  appliedQuality = actual;
  cinema.setQuality(actual);
  world.setGraphicsQuality?.(actual,camera.position);
  vehicle?.setGraphicsQuality?.(actual);
  needsRender = true;
  qualityTimerReset();
  updateInterface();
}

function adapt(dt) {
  if (quality !== 'auto' || (phase !== 'playing' && phase !== 'menu') || dt <= 0) return;
  performanceClock += dt;
  fpsMean = fpsMean ? lerp(fpsMean, 1 / dt, .025) : 1 / dt;
  if (performanceClock > 3.8 && performanceClock - lastQualityTime > 4.5 && fpsMean < 28) {
    const next = appliedQuality === 'high' ? 'medium' : 'low';
    if (next !== appliedQuality) {
      appliedQuality = next;
      cinema.setQuality(next);
      world.setGraphicsQuality?.(next,camera.position);
      vehicle?.setGraphicsQuality?.(next);
      needsRender = true;
      lastQualityTime = performanceClock;
    }
  }
}

function toggleCamera() {
  cameraMode = cameraMode === 'CHASE' ? 'HOOD' : cameraMode === 'HOOD' && vehicle.cabinAvailable ? 'COCKPIT' : 'CHASE';
  snapCamera = true;
  notify(cameraMode + ' CAMERA', 1.2);
  updateInterface();
  canvas.focus({ preventScroll: true });
}

function toggleSound() {
  sound = !sound;
  if (sound) initializeSound();
  updateSound();
  updateInterface();
}

function initializeSound() {
  if(!sound)return;
  try{
    if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio=createRescueAudio(new AC());}
    audio.ctx.resume().catch(()=>{});
  }catch{sound=false;}
}
function audioCue(kind){if(sound)audio?.cue(kind);}
function updateSound() {
  if(!audio)return;
  audio.update({enabled:sound,playing:phase==='playing',speed,throttle,brake,offRoad,snow:offRoad?1:THREE.MathUtils.smoothstep(roadCache?.distance||0,5.5,10.8),slip:Math.abs(sideVelocity),hazard:hazardActive,profile:selectedProfile,hold:mission?.hold||0});
}

function draw(now) {
  requestAnimationFrame(draw);
  const dt = lastFrame ? clamp((now - lastFrame) / 1000, 0, .25) : STEP;
  lastFrame = now;
  adapt(dt);
  if (phase === 'playing') {
    accumulator += dt;
    let count = 0;
    while (accumulator >= STEP && count < 15 && phase === 'playing') {
      drive(STEP); accumulator -= STEP; count++;
    }
    if (count >= 15) accumulator = 0;
  } else {
    throttle = damp(throttle, 0, 5, dt);
    brake = damp(brake, 0, 5, dt);
  }
  const menu = phase === 'menu';
  if (phase === 'playing' || menu) {
    updateVehicle(dt, now / 1000);
    updateCamera(dt, menu, now / 1000);
    world.update(dt, position, camera.position, phase==='playing'?{playing:true,stage:checkpoints,yaw,speed:Math.max(Math.abs(speed),velocity.length()),hold:mission?.hold||0,profile:selectedProfile}:null);
  }
  if (phase === 'playing' || menu || needsRender) {
    if (!menu && phase !== 'playing') updateVehicle(0, now / 1000);
    cinema.update(camera, position, dt);
    renderer.render(scene, camera);
    needsRender = false;
  }
  if (now - updateInterface.last > 70) {
    updateInterface.last = now;
    updateInterface();
    updateSound();
  }
}
updateInterface.last = 0;

const drivingKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space']);
function keyboard(event, pressed) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (drivingKeys.has(event.code) && phase === 'playing') {
    event.preventDefault();
    if (pressed) keys.add(event.code); else keys.delete(event.code);
    return;
  }
  if (!pressed) { keys.delete(event.code); return; }
  if (event.repeat) return;
  const targetIsInteractive = ['BUTTON','INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName);
  if (event.code === 'Escape' || event.code === 'KeyP') {
    if (phase === 'playing') { event.preventDefault(); pause(); }
    else if (phase === 'paused') { event.preventDefault(); resume(); }
  } else if (phase === 'playing') {
    if (event.code === 'KeyR') { event.preventDefault(); recover(); }
    if (event.code === 'KeyC') { event.preventDefault(); toggleCamera(); }
    if (event.code === 'KeyM') { event.preventDefault(); toggleSound(); }
  } else if (event.code === 'Enter' && !targetIsInteractive) {
    event.preventDefault();
    if (phase === 'paused') resume();
    else if (phase === 'menu' || phase === 'result') begin();
  }
}

function resize() {
  const w = Math.max(1, $game.clientWidth || innerWidth), h = Math.max(1, $game.clientHeight || innerHeight);
  // Cinematic chooses exact physical backing cap and applies size+DPR
  // atomically; no over-budget allocation at stale DPR during fullscreen.
  if(cinema?.resize)cinema.resize(w,h);else renderer.setSize(w,h,false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  needsRender = true;
}

async function init() {
  try {
    boot.textContent = 'PREPARING THE MOUNTAIN PASS…';
    bridge('LOADING_PROGRESS', { progress: 12 });
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    renderer.setClearColor(0x9fb6c9);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(64, 1, .42, 6000);
    vehicle = createVehicle({renderer});scene.add(vehicle.root);
    const vehiclePromise=Promise.resolve(vehicle.ready);
    const worldPromise=Promise.resolve(createWorld(scene,{renderer,supportFactory:async()=>{await vehiclePromise;return vehicle.createSupportVehicle;}}));
    const cinematicPromise=Promise.resolve(createCinematic({ THREE, scene, renderer, quality:'medium' }));
    boot.textContent='LOADING ALPINE LANDSCAPE AND RESCUE ROVER…';
    bridge('LOADING_PROGRESS',{ progress:30 });
    [world,cinema]=await Promise.all([worldPromise,cinematicPromise,vehiclePromise]);
    const roughnessPacking=world.roughnessPackingStats?.();
    $game.dataset.roughnessPacked=String(roughnessPacking?.packed||0);
    $game.dataset.roughnessLogicalMipBytesSaved=String(roughnessPacking?.estimatedMipBytesSaved||0);
    $game.dataset.roughnessPackMs=String(Math.round(roughnessPacking?.decodePackMs||0));
    const crewScout=world.crewScoutStats?.();
    $game.dataset.crewScout=crewScout?.kind||"fallback";
    $game.dataset.crewScoutColliderRadius=String(crewScout?.colliderRadius??"unavailable");
    cinema.applySurfaceSampling?.();
    if (!world?.route?.length || world?.checkpoints?.length!==6) throw new Error('The mountain route is unavailable.');
    bridge('LOADING_PROGRESS', { progress:75 });
    routeLengths = [0];
    for (let i = 1; i < world.route.length; i++) {
      const a = world.route[i - 1], b = world.route[i];
      routeLengths.push(routeLengths[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    routeLength = routeLengths.at(-1);
    cpProgress = world.checkpoints.map(cp => findNearest(cp.x, cp.z).progress);
    contactShadow = createContactShadow();
    resetMission(selectedProfile);
    ui = createUI({
      profiles:PROFILES, onProfile:selectProfile,
      onStart: begin, onRestart: begin, onPause: pause, onResume: resume, onMenu: returnToMenu,
      onQuality: changeQuality, onRecover: recover, onCamera: toggleCamera, onSound: toggleSound,
      onInput: input => { for (const key of touchActions) touch[key] = !!input[key]; }
    });
    setPosition(routePoint(START_PROGRESS));
    if (world.setActiveCheckpoint) world.setActiveCheckpoint(0); else world.setCheckpoint?.(0);
    ui.showMenu();
    $game.dataset.state = phase;
    // Auto starts at a balanced setting. Desktop GPUs can choose high manually;
    // slow and mobile scenes can step down without altering the physics.
    changeQuality('auto');
    resize();
    updateVehicle(STEP, 0); updateCamera(STEP, true, 0);
    cinema.update(camera, position, STEP);
    world.update(STEP, position, camera.position);
    renderer.render(scene, camera);
    boot.remove();
    $game.dataset.ready = 'true';
    bridge('GAME_READY');
    reportStatus();

    window.addEventListener('resize', resize);
    window.addEventListener('keydown', event => keyboard(event, true), { passive: false });
    window.addEventListener('keyup', event => keyboard(event, false), { passive: false });
    window.addEventListener('blur', clearInput);
    document.addEventListener('visibilitychange', () => { if (document.hidden && phase === 'playing') pause(); });
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault(); pause();
      const label = 'The graphics context was interrupted. Try restarting the game.';
      bridge('GAME_ERROR', { message: label });
      notify(label, 8);
    });
    updateInterface();
    requestAnimationFrame(draw);
  } catch (error) {
    console.error(error);
    $game.dataset.state = 'error';
    boot.textContent = 'FROSTLINE COULD NOT START. RELOAD THE GAME OR TRY A WEBGL 2 COMPATIBLE BROWSER.';
    bridge('GAME_ERROR', { message: 'Frostline could not initialize its graphics or local assets. Restart the game, enable hardware acceleration, or try a WebGL 2 compatible browser.' });
  }
}

requestAnimationFrame(init);
