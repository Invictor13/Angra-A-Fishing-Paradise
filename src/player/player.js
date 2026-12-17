import { MathUtils, Vector3 } from 'three';
import { ViewMotion } from './view-motion.js';
import { bedHeight } from '../world/seabed-field.js';

const eyeHeight = 1.65;
const standingHeight = 1.76;
const walkRadius = 0.26;
const swimRadius = 0.30;
const maxStep = 0.28;
const walkSpeed = 2.55;
const runSpeed = 4.45;
const swimSpeed = 2.12;
const launchSpeed = 4.55;

export class Player {
  constructor(camera, collision, spawn, seaLevel, spawnYaw = -Math.PI / 2) {
    this.camera = camera;
    this.collision = collision;
    this.spawn = spawn;
    this.spawnYaw = spawnYaw;
    this.seaLevel = seaLevel;
    this.feet = new Vector3();
    this.eye = new Vector3();
    this.velocity = new Vector3();
    this.desired = new Vector3();
    this.delta = new Vector3();
    this.candidate = new Vector3();
    this.stepped = new Vector3();
    this.probe = new Vector3();
    this.view = new ViewMotion(camera);
    this.reset();
  }

  reset() {
    this.place(this.spawn, this.spawnYaw);
  }

  place(position, yaw, smooth = false) {
    this.feet.copy(position);
    this.eye.copy(position).y += eyeHeight;
    this.yaw = yaw;
    this.pitch = -0.09;
    this.verticalVelocity = 0;
    this.swimming = false;
    this.aboard = false;
    this.ridePitch = 0;
    this.rideRoll = 0;
    this.rideYaw = yaw;
    this.rideYawOffset = 0;
    this.grounded = true;
    this.velocity.set(0, 0, 0);
    this.pace = 0;
    this.sprinting = false;
    this.jumpBuffer = 0;
    if (!smooth) this.view.reset(this);
  }

  ride(position, pitch, roll, yaw = this.yaw, yawOffset = 0) {
    this.eye.copy(position);
    this.feet.copy(position);
    this.swimming = false;
    this.aboard = true;
    this.ridePitch = pitch;
    this.rideRoll = roll;
    this.rideYaw = yaw;
    this.rideYawOffset = yawOffset;
    this.pace = 0;
    this.sprinting = false;
    this.jumpBuffer = 0;
  }

  requestJump() {
    if (!this.swimming && !this.aboard) this.jumpBuffer = 0.12;
  }

  leaveBoat(surface, jump, x, z) {
    const position = this.probe.copy(surface);
    position.y -= jump ? .18 : 1.44;
    const pitch = this.pitch;
    this.place(position, this.yaw, true);
    this.pitch = pitch;
    this.grounded = false;
    this.swimming = !jump;
    this.verticalVelocity = jump ? 2.35 : 0;
    this.velocity.set(x * 1.8, 0, z * 1.8);
    if (!jump) this.eye.y = surface.y + .12;
    this.view.reset(this);
  }

  look({ yaw, pitch }) {
    this.yaw -= yaw;
    this.pitch = MathUtils.clamp(this.pitch - pitch, -1.48, 1.48);
  }

  move(dt, { forward, strafe, vertical, sprint }, surface) {
    const wading = !this.swimming && this.feet.y < this.seaLevel - 0.13;
    if (this.jumpBuffer > 0 && this.grounded && !this.swimming && !wading) {
      this.verticalVelocity = launchSpeed;
      this.grounded = false;
      this.jumpBuffer = 0;
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    const x = -Math.sin(this.yaw) * forward + Math.cos(this.yaw) * strafe;
    const z = -Math.cos(this.yaw) * forward - Math.sin(this.yaw) * strafe;
    const running = sprint && !this.swimming && !wading && (forward !== 0 || strafe !== 0);
    const speed = this.swimming ? swimSpeed * (this.finSpeed??1) * (sprint ? 1.42 : 1) : wading ? 1.8 : running ? runSpeed : walkSpeed;
    const acceleration = this.swimming ? 4.3 : this.grounded ? 19 : 5;
    this.desired.set(x, 0, z).clampLength(0, 1).multiplyScalar(speed);
    this.velocity.lerp(this.desired, 1 - Math.exp(-acceleration * dt));
    this.delta.copy(this.velocity).multiplyScalar(dt);

    if (this.swimming) this.swim(dt, vertical, surface, sprint);
    else this.walk(dt, surface);
    this.sprinting = Boolean(running && !this.swimming && this.pace > walkSpeed + 0.25);
  }

  walk(dt, surface) {
    const { feet, candidate, collision, delta } = this;
    candidate.copy(feet).add(delta);
    const support = this.grounded ? collision.ground(candidate, maxStep, 0.31) : null;
    if (support === null) {
      this.verticalVelocity = Math.max(-12, this.verticalVelocity - dt * 15);
      candidate.y += this.verticalVelocity * dt;
    } else {
      candidate.y = support + 0.005;
      this.verticalVelocity = 0;
    }
    const expectedY = candidate.y;
    const grounded = collision.resolve(candidate, walkRadius, standingHeight);
    if (this.verticalVelocity > 0 && candidate.y < expectedY - 0.001) this.verticalVelocity = 0;
    const moved = (candidate.x - feet.x) * delta.x + (candidate.z - feet.z) * delta.z;

    if (this.grounded && moved < delta.lengthSq() * 0.55) {
      // The rounded capsule touches the riser before its centre reaches the new tread.
      this.probe.copy(delta).setLength(walkRadius * 1.02).add(feet).add(delta);
      const step = collision.ground(this.probe, maxStep, 0.06);
      if (step !== null && (support === null || step - support > 0.018)) {
        this.stepped.copy(feet).add(delta).y = Math.max(step + 0.022, feet.y);
        const raisedY = this.stepped.y;
        collision.resolve(this.stepped, walkRadius, standingHeight);
        const stepMotion = (this.stepped.x - feet.x) * delta.x + (this.stepped.z - feet.z) * delta.z;
        if (stepMotion > moved && Math.abs(this.stepped.y - raisedY) < 0.025) candidate.copy(this.stepped);
      }
    }

    this.pace = Math.hypot(candidate.x - feet.x, candidate.z - feet.z) / dt;
    feet.copy(candidate);
    this.grounded = (grounded && this.verticalVelocity <= 0) || support !== null;
    if (this.grounded) this.verticalVelocity = 0;
    this.eye.copy(feet).y += eyeHeight;

    if (feet.y < this.seaLevel - 0.86) {
      this.swimming = true;
      this.eye.y = Math.min(this.eye.y, surface + 0.13);
      this.verticalVelocity = 0;
      this.jumpBuffer = 0;
    }
  }

  swim(dt, vertical, surface, sprint) {
    const { eye, candidate, collision, delta } = this;
    const nearSurface = eye.y > surface - 0.21;
    const buoyancy = nearSurface ? MathUtils.clamp((surface + 0.12 - eye.y) * 5, -1, 1) : 0;
    const target = vertical === 0 ? buoyancy : vertical * (sprint ? 4.6 : 2.05);
    this.verticalVelocity = MathUtils.damp(this.verticalVelocity, target, 8, dt);

    candidate.copy(eye).add(delta);
    candidate.y = Math.min(surface + 0.16, candidate.y + this.verticalVelocity * dt);
    if (candidate.y < this.seaLevel - .26) {
      candidate.y = Math.max(bedHeight(candidate.x, candidate.z) + this.seaLevel + swimRadius, candidate.y);
    }
    candidate.y -= swimRadius;
    collision.resolve(candidate, swimRadius, swimRadius * 2);
    candidate.y += swimRadius;
    if (candidate.y < this.seaLevel - .26) collision.reefRelief?.resolve(candidate, swimRadius);
    this.pace = Math.hypot(candidate.x - eye.x, candidate.z - eye.z) / dt;
    eye.copy(candidate);

    if (eye.y < surface - 0.20) return;
    const ground = collision.ground(eye, 0.19, 0.92);
    if (ground === null || ground < this.seaLevel - 0.68) return;

    this.probe.copy(eye).y = ground + 0.008;
    this.stepped.copy(this.probe);
    collision.resolve(this.stepped, walkRadius, standingHeight);
    if (this.probe.distanceTo(this.stepped) < 0.06) {
      this.swimming = false;
      this.grounded = true;
      this.feet.copy(this.stepped);
      this.eye.y = this.feet.y + eyeHeight;
      this.verticalVelocity = 0;
    }
  }

  syncCamera(dt) {
    this.view.follow(dt, this);
  }

  get mode() {
    if (this.eye.y < this.seaLevel - 0.12) return 'dive';
    if (this.swimming) return 'swim';
    if (this.feet.y < this.seaLevel - 0.08) return 'wade';
    return 'walk';
  }
}

