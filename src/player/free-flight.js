import { MathUtils, Vector3 } from 'three';

export class FreeFlight {
  constructor(playerCamera, target, seaLevel) {
    this.playerCamera = playerCamera;
    this.camera = playerCamera.clone(false);
    this.camera.rotation.order = 'YXZ';
    this.target = target;
    this.minimumHeight = seaLevel + 1.3;
    this.velocity = new Vector3();
    this.desired = new Vector3();
  }

  reset() {
    this.camera.position.copy(this.target).add(new Vector3(16, 17, 15));
    this.camera.lookAt(this.target);
    this.velocity.set(0, 0, 0);
  }

  update(dt, look, movement) {
    const { camera } = this;
    if (camera.aspect !== this.playerCamera.aspect) {
      camera.aspect = this.playerCamera.aspect;
      camera.updateProjectionMatrix();
    }

    camera.rotation.y -= look.yaw;
    camera.rotation.x = MathUtils.clamp(camera.rotation.x - look.pitch, -1.53, 1.53);
    const sin = Math.sin(camera.rotation.y);
    const cos = Math.cos(camera.rotation.y);
    const { forward, strafe, vertical, sprint } = movement;
    this.desired.set(-sin * forward + cos * strafe, vertical, -cos * forward - sin * strafe)
      .clampLength(0, 1).multiplyScalar(sprint ? 75 : 14);
    this.velocity.lerp(this.desired, 1 - Math.exp(-9 * dt));
    camera.position.addScaledVector(this.velocity, dt);
    if (camera.position.y < this.minimumHeight) {
      camera.position.y = this.minimumHeight;
      this.velocity.y = 0;
    }
  }
}
