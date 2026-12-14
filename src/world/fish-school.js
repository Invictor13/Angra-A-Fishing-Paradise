import { Vector3 } from 'three';
import { pierSchool, centerAt } from './marine-life.js';

// The surface ripple, lure and submerged instances share one school.
export function loadFishSchool() {
  const center = new Vector3();
  let elapsed = 0;
  return {
    center,
    update(dt) {
      elapsed += dt;
      const p = centerAt(pierSchool, elapsed);
      center.set(p.x,pierSchool.y,p.z);
    },
    near(point) {
      return Math.hypot(point.x-center.x,point.z-center.z)<3.5;
    },
  };
}
