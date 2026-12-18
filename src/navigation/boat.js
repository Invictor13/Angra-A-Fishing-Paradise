import { MathUtils, Ray, Raycaster, Sphere, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from '../../modelos/Veiculos/barco-bonfim/barco-bonfim.glb';

const hull = [[0, 0], [0, 1.88], [0, -1.68], ...[-1, 1].flatMap(s => [
  [.58*s, -1.55], [.71*s, -.55], [.75*s, 0], [.66*s, .65], [.42*s, 1.35], [.21*s, 1.65],
])];
const maxAnchorSpeed = 1.15;
const boardingPrompt = { label: 'para entrar no barco' };
const overboardPrompt = { label: 'para sair do barco', overboard: true };
const horizontalDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function heading(from, to) {
  return Math.atan2(from.x - to.x, from.z - to.z);
}

export async function loadBoat(scene) {
  const { scene: model } = await new GLTFLoader().parseAsync(asset.buffer, '');
  const boat = model.getObjectByName('Barco_Bonfim');
  const seat = model.getObjectByName('Piloto_Olhos');
  if (!boat || !seat) throw new Error('O barco ou o banco do piloto está ausente.');
  boat.traverse(part => {
    if (part.isMesh) {
      part.castShadow = true;
      part.receiveShadow = true;
    }
  });
  scene.add(model);
  boat.rotation.order = 'YXZ';
  return { boat, seat };
}

export function bonfimPort({ spawn, fishing, datum }) {
  const direction = fishing.clone().sub(spawn).setY(0).normalize();
  const alongside = new Vector3(-direction.z, 0, direction.x);
  return {
    name: 'Bonfim',
    landing: fishing.clone().addScaledVector(direction, 0.52),
    moor: fishing.clone().addScaledVector(direction, 3.25).addScaledVector(alongside, 1.55).setY(datum.y),
  };
}

export class Boat {
  constructor(model, ports, collision, ocean) {
    this.model = model.boat;
    this.seat = model.seat;
    this.ports = ports;
    this.collision = collision;
    this.ocean = ocean;
    this.position = new Vector3();
    this.prevPosition = new Vector3();
    this.next = new Vector3();
    this.probe = new Vector3();
    this.rider = new Vector3();
    this.port = ports[0];
    this.sight = new Raycaster();
    this.hullRay = new Ray();
    this.dockTarget = new Sphere(new Vector3(), 1.32);
    this.mods = { speedScale: 1, stability: 1, turnScale: 1 };
    this.reset();
  }

  reset() {
    this.aboard = false;
    this.moor(this.ports[0]);
    this.pose();
  }

  moor(port) {
    this.port = port;
    this.position.copy(port.moor);
    this.prevPosition.copy(port.moor);
    this.yaw = heading(port.landing, port.moor);
    this.prevYaw = this.yaw;
    this.renderYaw = this.yaw;
    this.course = this.yaw;
    this.speed = 0;
    this.turnRate = 0;
    this.trim = 0;
    this.blocked = false;
    this.anchored = false;
    this.anchorNeedsBrake = false;
  }

  canBoard(player) {
    return !this.aboard && horizontalDistance(player.eye, this.position) < 5.4
      && player.eye.y > this.ocean.seaLevel - 1.05;
  }

  dockingPort() {
    if (this.anchored || Math.abs(this.speed) > 2.15) return null;
    return this.ports.find(port => horizontalDistance(this.position, port.moor) < 6.4) ?? null;
  }

  toggleAnchor() {
    if (!this.aboard) return false;
    if (!this.anchored && Math.abs(this.speed) > maxAnchorSpeed) {
      this.anchorNeedsBrake = true;
      return false;
    }
    this.anchored = !this.anchored;
    this.anchorNeedsBrake = false;
    this.speed = 0;
    this.turnRate = 0;
    this.course = this.yaw;
    this.trim = 0;
    this.blocked = false;
    return true;
  }

  coversWater(point) {
    const x = point.x - this.position.x;
    const z = point.z - this.position.z;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const lengthwise = x * fx + z * fz;
    const sideways = z * fx - x * fz;
    return lengthwise > -1.76 && lengthwise < 1.89 && Math.abs(sideways) < 0.79;
  }

  interaction(player, camera) {
    const port = this.aboard ? this.dockingPort() : null;
    if (this.aboard && !port) return overboardPrompt;
    if (!this.aboard && !this.canBoard(player)) return null;

    camera.getWorldPosition(this.sight.ray.origin);
    camera.getWorldDirection(this.sight.ray.direction);
    if (this.aboard) {
      this.dockTarget.center.copy(port.landing).y += 0.15;
      if (!this.sight.ray.intersectsSphere(this.dockTarget)) return overboardPrompt;
      return { label: 'para atracar e desembarcar', port };
    }

    this.model.updateWorldMatrix(true, true);
    this.sight.far = 5.5;
    const hit = this.sight.intersectObject(this.model, true)[0];
    if (!hit || this.collision.blocksView(this.sight.ray, hit.distance - 0.07)) return null;
    return boardingPrompt;
  }

  interact(player, interaction) {
    if (!interaction) return;
    if (interaction.overboard) return this.leave(player);
    if (interaction.port) {
      this.moor(interaction.port);
      this.aboard = false;
      const { port } = interaction;
      player.place(port.landing, heading(port.moor, port.landing), true);
      this.pose();
      return;
    }
    this.aboard = true;
    player.yaw = this.yaw;
    player.pitch = -0.065;
    this.syncRider(player);
  }

  leave(player, jump = false) {
    if (!this.aboard) return false;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const preferred = Math.sin(this.yaw - player.yaw) >= 0 ? 1 : -1;
    for (const [x, z, distance] of [[cos * preferred, -sin * preferred, 1.33], [-cos * preferred, sin * preferred, 1.33], [sin, cos, 2.4]]) {
      this.probe.copy(this.position).addScaledVector(this.next.set(x, 0, z), distance);
      const surface = this.ocean.surface(this.probe.x, this.probe.z);
      this.probe.y = surface;
      if (this.collision.ground(this.probe, 1.8, .30) !== null) continue;
      this.aboard = false;
      player.leaveBoat(this.probe, jump, x, z);
      return true;
    }
    return false;
  }

  keepPlayerOutside(player) {
    if (this.aboard) return;
    const body = player.swimming ? player.eye : player.feet;
    const p = this.model.worldToLocal(this.probe.copy(body));
    if (p.y < -.61 || p.y > .82 || p.z < -2.20 || p.z > 1.96) return;
    const width = MathUtils.lerp(.34, 1.02, MathUtils.smoothstep(p.z, -2.20, -.95));
    if (Math.abs(p.x) >= width) return;
    p.x = (p.x < 0 ? -1 : 1) * width;
    this.model.localToWorld(p);
    if (!player.swimming) player.eye.add(this.next.subVectors(p, body));
    body.copy(p);
  }

  fits(position, yaw) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (const [side, forward] of hull) {
      const x = position.x + fx * forward - fz * side;
      const z = position.z + fz * forward + fx * side;
      this.probe.set(x, this.ocean.seaLevel, z);
      if (this.collision.ground(this.probe, 1.4, 0.49, 0) !== null) return false;
      const dx = position.x - this.position.x;
      const dz = position.z - this.position.z;
      const length = Math.hypot(dx, dz);
      if (length > .0001) {
        this.hullRay.origin.set(x - dx, this.ocean.seaLevel + .15, z - dz);
        this.hullRay.direction.set(dx / length, 0, dz / length);
        if (this.collision.blocksView(this.hullRay, length + .055)) return false;
      }
    }
    return true;
  }

  snapshotStep() {
    this.prevPosition.copy(this.position);
    this.prevYaw = this.yaw;
  }

  pilot(dt, { forward, strafe, brake }, player) {
    this.snapshotStep();
    if (this.anchored) {
      const nextYaw = this.yaw + Math.sin(this.ocean.time * .38) * (.03 + this.ocean.uniforms.rain.value * .055) * dt;
      if (this.fits(this.position, nextYaw)) {
        if (player) player.yaw += nextYaw - this.yaw;
        this.course = this.yaw = nextYaw;
      }
      return;
    }
    const speedScale = this.mods?.speedScale ?? 1;
    const turnScale = this.mods?.turnScale ?? 1;
    const desired = brake ? 0 : forward * (forward > 0 ? 7.2 * speedScale : 2.55);
    this.speed = MathUtils.damp(this.speed, desired, brake ? 2.6 : forward === 0 ? 0.85 : 1.1, dt);
    const reverse = this.speed < -0.17 ? -1 : 1;
    const pace = Math.min(1, Math.abs(this.speed) / 3.8);
    const steering = -strafe * reverse * (0.27 + 0.43 * pace) * turnScale;
    this.turnRate = MathUtils.damp(this.turnRate, steering, 2.15, dt);
    this.trim = MathUtils.damp(this.trim, brake ? -0.092 * pace * reverse : 0, 4, dt);
    const nextYaw = this.yaw + this.turnRate * dt;
    if (Math.abs(this.turnRate) > 0.005 && this.fits(this.position, nextYaw)) {
      if (player) player.yaw += nextYaw - this.yaw;
      this.yaw = nextYaw;
    }

    // The hull turns toward the rudder before the boat's path follows it.
    const bend = Math.atan2(Math.sin(this.yaw - this.course), Math.cos(this.yaw - this.course));
    this.course += MathUtils.damp(0, bend, 2.7 + 5 * (1 - pace), dt);
    const travel = this.speed * dt;
    this.next.copy(this.position);
    this.next.x -= Math.sin(this.course) * travel;
    this.next.z -= Math.cos(this.course) * travel;
    this.blocked = Math.abs(travel) > 0.0001 && !this.fits(this.next, this.yaw);
    if (this.blocked) this.speed = 0;
    else this.position.copy(this.next);
    if (Math.abs(this.speed) <= maxAnchorSpeed) this.anchorNeedsBrake = false;
  }

  pose(dt = 0, alpha = 1) {
    const t = MathUtils.clamp(alpha, 0, 1);
    const x = t < 1 ? MathUtils.lerp(this.prevPosition.x, this.position.x, t) : this.position.x;
    const z = t < 1 ? MathUtils.lerp(this.prevPosition.z, this.position.z, t) : this.position.z;
    const dYaw = Math.atan2(Math.sin(this.yaw - this.prevYaw), Math.cos(this.yaw - this.prevYaw));
    const yaw = t < 1 ? this.prevYaw + dYaw * t : this.yaw;
    this.renderYaw = yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const level = this.ocean.surface(x, z);
    const bow = this.ocean.surface(x + fx * 1.4, z + fz * 1.4);
    const stern = this.ocean.surface(x - fx * 1.3, z - fz * 1.3);
    const right = this.ocean.surface(x - fz * 0.70, z + fx * 0.70);
    const left = this.ocean.surface(x + fz * 0.70, z - fx * 0.70);
    // Average the waterplane to reject short chop. Keep long swell and lateral heel.
    const rough=this.ocean.uniforms.seaState.value**2;
    const stability = this.mods?.stability ?? 1;
    const pace=Math.min(1,Math.abs(this.speed)/6);
    const height=.44*level+.14*(bow+stern+left+right)-.018+.045*rough*pace;
    const pitch=MathUtils.clamp((Math.atan2(bow-stern,2.7)+this.trim+.046*rough*pace)*stability,-.30,.32);
    const roll=MathUtils.clamp((Math.atan2(right-left,1.4)*(1+.14*rough))*stability+this.turnRate*.085*Math.min(1,Math.abs(this.speed)/3.2),-.35,.35);
    this.model.position.set(x, dt > 0 ? MathUtils.damp(this.model.position.y, height, 11+rough*(3+pace*6), dt) : height, z);
    this.model.rotation.set(
      dt > 0 ? MathUtils.damp(this.model.rotation.x, pitch, 8+4*pace, dt) : pitch,
      yaw,
      dt > 0 ? MathUtils.damp(this.model.rotation.z, roll, 7, dt) : roll,
    );
  }

  syncRider(player) {
    this.seat.getWorldPosition(this.rider);
    const yawOffset = Math.atan2(Math.sin(this.renderYaw - this.yaw), Math.cos(this.renderYaw - this.yaw));
    player.ride(this.rider, this.model.rotation.x, this.model.rotation.z, this.renderYaw, yawOffset);
  }

  feedback(pitch) {
    if (!this.aboard) return '';
    if (this.anchorNeedsBrake) return 'Freie com Espaço para ancorar';
    if (this.blocked) return 'Água rasa. Dê ré com S.';
    if (pitch > -0.20 || Math.abs(this.speed) > maxAnchorSpeed) return '';
    return this.anchored ? 'G · Recolher a âncora' : 'G · Baixar a âncora';
  }
}
