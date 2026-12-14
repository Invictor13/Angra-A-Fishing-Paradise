import { MathUtils } from 'three';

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
    camera.rotation.order = 'YXZ';
  }

  reset(player) {
    this.mode = 'land';
    this.transfer = 0;
    this.steps = 0;
    this.breathTime = this.effort = 0;
    this.bob = 0;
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

    const horizontal = transfer ? 12 : mode === 'land' ? 25 : 15;
    const vertical = transfer ? 8 : mode === 'land' ? 17 : 10;
    camera.position.x = MathUtils.damp(camera.position.x, player.eye.x, horizontal, dt);
    camera.position.y = MathUtils.damp(camera.position.y, player.eye.y + this.bob, vertical, dt);
    camera.position.z = MathUtils.damp(camera.position.z, player.eye.z, horizontal, dt);

    const lookRate = transfer ? 13 : 30;
    const pitch = player.pitch + (player.aboard ? player.ridePitch * 0.28 : (sway?.pitch??0)*submerged);
    const roll = player.aboard ? player.rideRoll * 0.48 : (sway?.roll??0)*submerged;
    camera.rotation.y += MathUtils.damp(0, shortestTurn(player.yaw - camera.rotation.y), lookRate, dt);
    camera.rotation.x = MathUtils.damp(camera.rotation.x, pitch, lookRate, dt);
    camera.rotation.z = MathUtils.damp(camera.rotation.z, roll, 11, dt);

    const fov = MathUtils.damp(camera.fov, baseFov + (player.sprinting ? 4 : 0), 8, dt);
    if (Math.abs(camera.fov - fov) >= 0.006) this.setFov(fov);
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }
}
