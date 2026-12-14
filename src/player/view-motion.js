import { MathUtils } from 'three';

const baseFov = 64;
const shortestTurn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export class ViewMotion {
  constructor(camera) {
    this.camera = camera;
    camera.rotation.order = 'YXZ';
  }

  reset(player) {
    this.mode = 'land';
    this.transfer = 0;
    this.steps = 0;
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
    const amplitude = swimming ? 0.06 : player.sprinting ? 0.031 : 0.016;
    this.bob = MathUtils.damp(this.bob, Math.sin(this.steps) * Math.min(1, pace / 2) * amplitude, 13, dt);

    const horizontal = transfer ? 12 : mode === 'land' ? 25 : 15;
    const vertical = transfer ? 8 : mode === 'land' ? 17 : 10;
    camera.position.x = MathUtils.damp(camera.position.x, player.eye.x, horizontal, dt);
    camera.position.y = MathUtils.damp(camera.position.y, player.eye.y + this.bob, vertical, dt);
    camera.position.z = MathUtils.damp(camera.position.z, player.eye.z, horizontal, dt);

    const lookRate = transfer ? 13 : 30;
    const pitch = player.pitch + (player.aboard ? player.ridePitch * 0.28 : 0);
    const roll = player.aboard ? player.rideRoll * 0.48 : swimming ? Math.cos(this.steps) * Math.min(1, pace / 2) * 0.026 : 0;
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
