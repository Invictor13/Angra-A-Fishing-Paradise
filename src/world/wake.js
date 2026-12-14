import { Vector4 } from 'three';

const capacity = 12;

export class Wake {
  constructor() {
    this.events = Array.from({ length: capacity }, () => new Vector4(0, 0, -100, 0));
    this.next = { boat: 0, swimmer: 0, lure: 0, entry: 0 };
    this.index = 0;
  }

  emit(source, position, time, strength, interval) {
    if (strength <= 0.025 || time < this.next[source]) return;
    this.events[this.index].set(position.x, position.z, time, strength);
    this.index = (this.index + 1) % capacity;
    this.next[source] = time + interval;
  }

  heightAt(x, z, time) {
    let height = 0;
    for (const event of this.events) {
      const age = time - event.z;
      if (age < 0 || age > 4) continue;
      const edge = Math.hypot(x - event.x, z - event.y) - age * 2.7;
      if (Math.abs(edge) > 1.9) continue;
      const fade = Math.min(1, age / 0.20);
      const envelope = Math.exp(-edge * edge * 3.8 - age * 0.8) * fade * fade * (3 - 2 * fade) * event.w;
      height += envelope * Math.sin(edge * 7.2) * 0.15;
    }
    return height;
  }
}

export const wakeGLSL = `
  uniform vec4 wakeEvents[${capacity}];

  vec4 wakesAt(vec2 p, float time) {
    vec4 wake = vec4(0.0);
    for (int i = 0; i < ${capacity}; i++) {
      vec4 event = wakeEvents[i];
      float age = time - event.z;
      if (age < 0.0 || age > 4.0) continue;
      vec2 offset = p - event.xy;
      float r = length(offset);
      float edge = r - age * 2.7;
      // Dense aerated core persists after the initial ring.
      if (event.w > .3 && age < 2.2) {
        float spray = sin(offset.x*23.+sin(offset.y*32.)+age*5.);
        wake.w += event.w * exp(-r*r*2.7-age*1.35) * (1.15+.38*spray);
      }
      if (abs(edge) > 1.9) continue;
      float envelope = exp(-edge * edge * 3.8 - age * 0.8) * smoothstep(0.0, 0.20, age) * event.w;
      float phase = edge * 7.2;
      wake.x += envelope * sin(phase) * 0.15;
      wake.yz += offset / max(r, 0.07) * envelope * (7.2 * cos(phase) - 7.6 * edge * sin(phase)) * 0.15;
      wake.w += envelope * max(0.0, sin(phase)) * 0.84;
    }
    return wake;
  }
`;
