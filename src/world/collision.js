import { Box3, Ray, Vector3 } from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import {CollisionTree} from './collision-tree.js';

const collisionLayer = 1;
const down = new Vector3(0, -1, 0);

export class IslandCollision {
  constructor(model) {
    // Foliage moves with the breeze. Buildings, treads, rocks and the seabed are static.
    model.traverse(object => {
      if (!object.isMesh) return;
      for (let node = object; node; node = node.parent) {
        if (node.name==='Porta_Bonfim' || node.name==='Porta_Lavabo' || node.name==='Porta_Verde' || node.name.startsWith('Veg_') || node.name.startsWith('Ilha_Costao_Continuo_Fundo')) return;
        if (node === model) break;
      }
      object.layers.enable(collisionLayer);
    });
    this.tree = new CollisionTree();
    this.tree.layers.set(collisionLayer);
    this.tree.fromGraphNode(model);
    this.bounds = new Box3().setFromObject(model);
    this.capsule = new Capsule();
    this.ray = new Ray(new Vector3(), down);
    this.normal = new Vector3();
  }

  ground(position, up, downDistance, minUp = 0.52) {
    this.ray.origin.set(position.x, position.y + up, position.z);
    const hit = this.tree.rayIntersect(this.ray);
    if (!hit || hit.distance > up + downDistance) return null;
    if (hit.triangle.getNormal(this.normal).y < minUp) return null;
    return hit.position.y;
  }

  resolve(position, radius, height) {
    this.capsule.start.set(position.x, position.y + radius, position.z);
    this.capsule.end.set(position.x, position.y + height - radius, position.z);
    this.capsule.radius = radius;
    let grounded = false;

    for (let i = 0; i < 3; i++) {
      const contact = this.tree.capsuleIntersect(this.capsule);
      if (!contact || contact.depth < 0.00001) break;
      grounded ||= contact.normal.y > 0.52;
      // Lift vertically on walkable island slopes so gravity cannot drive lateral drift.
      if(this.terrain && contact.normal.y>.75){
        const lift=(contact.depth+.001)/contact.normal.y;
        this.capsule.start.y+=lift;
        this.capsule.end.y+=lift;
      }else this.capsule.translate(contact.normal.multiplyScalar(contact.depth + 0.001));
    }

    position.copy(this.capsule.start);
    position.y -= radius;
    return grounded;
  }

}

export class WorldCollision {
  constructor(islands) {
    this.islands = islands;
  }

  ground(position, up, downDistance, minUp) {
    let highest = null;
    for (const island of this.islands) {
      if (!this.inRange(island, position, 0)) continue;
      const hit = island.ground(position, up, downDistance, minUp);
      if (hit !== null && (highest === null || hit > highest)) highest = hit;
    }
    return highest;
  }

  resolve(position, radius, height) {
    let grounded = false;
    for (const island of this.islands) {
      if (this.inRange(island, position, radius) && island.resolve(position, radius, height)) grounded = true;
    }
    return grounded;
  }

  inRange(island, { x, z }, margin) {
    if (island.enabled === false) return false;
    const { min, max } = island.bounds;
    return x >= min.x - margin && x <= max.x + margin && z >= min.z - margin && z <= max.z + margin;
  }

  blocksView(ray, distance) {
    return this.islands.some(island => {
      if (island.enabled === false || !ray.intersectsBox(island.bounds)) return false;
      const hit = island.tree.rayIntersect(ray);
      return hit && hit.distance < distance;
    });
  }
}
