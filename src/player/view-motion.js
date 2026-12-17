import { MathUtils, Vector3 } from 'three';

const baseFov = 64;
const shortestTurn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// A long respiratory cycle and a shorter stroke, both independent of input aim.
export function diveSway(time,stroke,effort) {
  const breath=Math.sin(time*1.86+.19*Math.sin(time*.71));
  return {
    lift:.024*breath+.028*effort*Math.sin(stroke),
    pitch:.0036*breath+.003*effort*Math.sin(stroke-.52),
    roll:.003*Math.sin(time*1.16)+.014*effort*Math.cos(stroke*.5)
  };
}

export class ViewMotion {
  constructor(camera) {
    this.camera = camera;
    this.reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.seatOffset = new Vector3();
    this.prevBoatYaw = null;
    camera.rotation.order = 'YXZ';
  }

  reset(player) {
    this.mode = 'land';
    this.transfer = 0;
    this.steps = 0;
    this.breathTime = this.effort = 0;
    this.bob = 0;
    this.seatOffset.set(0, 0, 0);
    this.prevBoatYaw = null;
    this.camera.position.copy(player.eye);
    this.camera.rotation.set(player.pitch, player.yaw, 0);
    this.setFov(baseFov);
  }

  follow(dt, player) {
    if (dt <= 0) return;
    const { camera } = this;
    const mode = player.aboard ? 'boat' : player.swimming ? 'swim' : 'land';
    if (mode !== this.mode) {
      this.mode = mode;
      this.transfer = 0.38;
      if (mode === 'boat') {
        this.seatOffset.copy(camera.position).sub(player.eye);
        this.prevBoatYaw = player.rideYaw ?? player.yaw;
      } else {
        this.seatOffset.set(0, 0, 0);
        this.prevBoatYaw = null;
      }
    }
    const transfer = this.transfer > 0;
    this.transfer = Math.max(0, this.transfer - dt);

    const gait = mode === 'land' && player.grounded ? player.pace : 0;
    const swimming = mode === 'swim';
    const pace = swimming ? player.pace : gait;
    this.steps += pace * (swimming ? 3.0 : 3.3) * dt;
    const amplitude = player.sprinting ? 0.031 : 0.016;
    const moving=swimming && !this.reducedMotion?.matches;
    const submerged=MathUtils.smoothstep(player.seaLevel-player.eye.y,.13,.68);
    this.breathTime+=dt;
    this.effort=MathUtils.damp(this.effort,Math.min(1,pace/2.15),4,dt);
    const sway=moving ? diveSway(this.breathTime,this.steps,this.effort) : null;
    const lift=swimming ? (sway?.lift??0)*submerged : Math.sin(this.steps)*Math.min(1,pace/2)*amplitude;
    this.bob = MathUtils.damp(this.bob,lift,10,dt);

    const horizontal = transfer ? 16 : mode === 'land' ? 25 : 15;
    const vertical = transfer ? 10 : mode === 'land' ? 17 : 10;
    if (mode === 'boat') {
      // Decay boarding offset relative to the interpolated seat so there is neither lag at speed nor a snap when transfer ends.
      if (this.seatOffset.lengthSq() > 1e-8) {
        this.seatOffset.multiplyScalar(Math.exp(-15 * dt));
        if (this.seatOffset.lengthSq() < 1e-8) this.seatOffset.set(0, 0, 0);
      }
      camera.position.copy(player.eye).add(this.seatOffset);
    } else {
      camera.position.x = MathUtils.damp(camera.position.x, player.eye.x, horizontal, dt);
      camera.position.y = MathUtils.damp(camera.position.y, player.eye.y + this.bob, vertical, dt);
      camera.position.z = MathUtils.damp(camera.position.z, player.eye.z, horizontal, dt);
    }

    if (mode === 'boat' && this.prevBoatYaw !== null) {
      const boatYaw = player.rideYaw ?? player.yaw;
      camera.rotation.y += shortestTurn(boatYaw - this.prevBoatYaw);
      this.prevBoatYaw = boatYaw;
    }
    const lookRate = transfer ? 13 : mode === 'boat' ? 48 : 30;
    const targetYaw = player.yaw + (mode === 'boat' ? (player.rideYawOffset ?? 0) : 0);
    camera.rotation.y += MathUtils.damp(0, shortestTurn(targetYaw - camera.rotation.y), lookRate, dt);

    let pitchOffset = (sway?.pitch ?? 0) * submerged;
    let roll = (sway?.roll ?? 0) * submerged;
    if (player.aboard) {
      // Project boat pitch & roll onto the camera's look azimuth relative to the hull.
      const relYaw = shortestTurn(camera.rotation.y - (player.rideYaw ?? player.yaw));
      const cosY = Math.cos(relYaw);
      const sinY = Math.sin(relYaw);
      const boatPitch = (player.ridePitch ?? 0) * cosY - (player.rideRoll ?? 0) * sinY;
      const boatRoll = (player.rideRoll ?? 0) * cosY + (player.ridePitch ?? 0) * sinY;
      pitchOffset = boatPitch * 0.34;
      roll = boatRoll * 0.45;
    }
    const pitch = player.pitch + pitchOffset;
    camera.rotation.x = MathUtils.damp(camera.rotation.x, pitch, lookRate, dt);
    camera.rotation.z = MathUtils.damp(camera.rotation.z, roll, 12, dt);

    const fov = MathUtils.damp(camera.fov, baseFov + (player.sprinting ? 4 : 0), 8, dt);
    if (Math.abs(camera.fov - fov) >= 0.006) this.setFov(fov);
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }
}
