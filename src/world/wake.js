import { Vector4 } from 'three';

const capacity = 12;
const boatTrailCapacity = 32;
const boatMaxAge = 8.8;
const boatNodeSpacing = 1.90;

export class Wake {
  constructor() {
    this.events = Array.from({ length: capacity }, () => new Vector4(0, 0, -100, 0));
    this.boatTrail = Array.from({ length: boatTrailCapacity }, () => new Vector4(0, 0, -100, 0));
    this.boatTrailMeta = Array.from({ length: boatTrailCapacity }, () => new Vector4(0, -1, 0, 0));
    this.boatBounds = new Vector4(1e9, 1e9, 0, 0);
    this.boatTravel = 0;
    this.trailInitialized = false;
    this.hasLastStern = false;
    this.lastSternX = 0;
    this.lastSternZ = 0;
    this.next = { boat: 0, swimmer: 0, lure: 0, entry: 0 };
    this.index = 0;
  }

  resetBoatTrail(sx, sz, fx, fz, time) {
    for (let i = 0; i < boatTrailCapacity; i++) {
      this.boatTrail[i].set(sx, sz, -100, 0);
      this.boatTrailMeta[i].set(fx, fz, this.boatTravel, 0);
    }
    this.boatTrail[0].set(sx, sz, time, 0);
    this.trailInitialized = true;
    this.boatBounds.set(1e9, 1e9, 0, 0);
  }

  trackBoat(position, yaw, speed, time) {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    // Propeller & transom sit ~1.80 m aft of Barco_Bonfim origin.
    const sx = position.x - fx * 1.80;
    const sz = position.z - fz * 1.80;
    const absSpeed = Math.abs(speed);
    const norm = absSpeed <= 0.25 ? 0 : Math.min(1, (absSpeed - 0.25) / 6.75);
    const strength = norm > 0 ? Math.pow(norm, 0.72) * (speed < 0 ? 0.55 : 1) : 0;

    if (!this.trailInitialized) {
      this.resetBoatTrail(sx, sz, fx, fz, time);
      this.lastSternX = sx;
      this.lastSternZ = sz;
      this.hasLastStern = true;
    } else if (this.hasLastStern) {
      const stepDist = Math.hypot(sx - this.lastSternX, sz - this.lastSternZ);
      if (stepDist > 12) {
        this.resetBoatTrail(sx, sz, fx, fz, time);
      } else {
        this.boatTravel += stepDist;
      }
      this.lastSternX = sx;
      this.lastSternZ = sz;
    }

    const last = this.boatTrail[1];
    const dx = sx - last.x;
    const dz = sz - last.y;
    const dist = Math.hypot(dx, dz);
    const dtLast = time - last.z;

    let tanX = fx;
    let tanZ = fz;
    if (speed > 0.35 && dist > 0.08) {
      const cx = dx / dist;
      const cz = dz / dist;
      const bx = cx * 0.65 + fx * 0.35;
      const bz = cz * 0.65 + fz * 0.35;
      const bl = Math.hypot(bx, bz) || 1;
      tanX = bx / bl;
      tanZ = bz / bl;
    }

    if (dist >= boatNodeSpacing || (strength > 0.05 && dtLast >= 0.35 && dist >= 0.22)) {
      for (let i = boatTrailCapacity - 1; i > 1; i--) {
        this.boatTrail[i].copy(this.boatTrail[i - 1]);
        this.boatTrailMeta[i].copy(this.boatTrailMeta[i - 1]);
      }
      this.boatTrail[1].set(sx, sz, time, strength);
      this.boatTrailMeta[1].set(tanX, tanZ, this.boatTravel, absSpeed);
    }

    this.boatTrail[0].set(sx, sz, time, strength);
    this.boatTrailMeta[0].set(tanX, tanZ, this.boatTravel, absSpeed);

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let maxStrength = 0;
    let maxAge = 0;
    for (let i = 0; i < boatTrailCapacity; i++) {
      const node = this.boatTrail[i];
      const age = time - node.z;
      if (node.w <= 0.005 || age < 0 || age > boatMaxAge) continue;
      if (node.x < minX) minX = node.x;
      if (node.x > maxX) maxX = node.x;
      if (node.y < minZ) minZ = node.y;
      if (node.y > maxZ) maxZ = node.y;
      if (node.w > maxStrength) maxStrength = node.w;
      if (age > maxAge) maxAge = age;
    }

    if (maxStrength <= 0.005) {
      this.boatBounds.set(1e9, 1e9, 0, 0);
    } else {
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const pad = 2.4 + maxAge * 2.45;
      const radius = Math.hypot(maxX - minX, maxZ - minZ) * 0.5 + pad;
      this.boatBounds.set(cx, cz, radius * radius, maxStrength);
    }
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
    return height + this.boatHeightAt(x, z, time);
  }

  boatHeightAt(x, z, time) {
    const b = this.boatBounds;
    if (b.w <= 0.005) return 0;
    const dxB = x - b.x;
    const dzB = z - b.y;
    if (dxB * dxB + dzB * dzB > b.z) return 0;

    let bestD2 = 1e9;
    let bestT = 0;
    let bestI = -1;
    for (let i = 0; i < boatTrailCapacity - 1; i++) {
      const nA = this.boatTrail[i];
      const nB = this.boatTrail[i + 1];
      const ageA = time - nA.z;
      const ageB = time - nB.z;
      if (Math.min(ageA, ageB) > boatMaxAge) break;
      if (nA.w <= 0.004 && nB.w <= 0.004) continue;
      const bax = nB.x - nA.x;
      const baz = nB.y - nA.y;
      const ba2 = bax * bax + baz * baz;
      const pax = x - nA.x;
      const paz = z - nA.y;
      const t = ba2 > 1e-5 ? Math.max(0, Math.min(1, (pax * bax + paz * baz) / ba2)) : 0;
      const diffX = pax - bax * t;
      const diffZ = paz - baz * t;
      const d2 = diffX * diffX + diffZ * diffZ;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestT = t;
        bestI = i;
      }
    }
    if (bestI < 0) return 0;
    const nA = this.boatTrail[bestI];
    const nB = this.boatTrail[bestI + 1];
    const mA = this.boatTrailMeta[bestI];
    const mB = this.boatTrailMeta[bestI + 1];
    const age = time - (nA.z + (nB.z - nA.z) * bestT);
    const strength = nA.w + (nB.w - nA.w) * bestT;
    if (age < 0 || age > boatMaxAge || strength <= 0.004) return 0;

    const arc = mA.z + (mB.z - mA.z) * bestT;
    const speed = mA.w + (mB.w - mA.w) * bestT;
    const s = Math.max(0, this.boatTravel - arc);
    const ahead = (x - this.boatTrail[0].x) * this.boatTrailMeta[0].x + (z - this.boatTrail[0].y) * this.boatTrailMeta[0].y;
    const sBlend = Math.max(0, Math.min(1, (s - 0.15) / 0.60));
    const aheadFade = Math.max(0, Math.min(1, (ahead + 0.08) / 0.36));
    const sternMask = 1 - aheadFade * aheadFade * (3 - 2 * aheadFade) * (1 - sBlend * sBlend * (3 - 2 * sBlend));
    if (sternMask <= 0.001) return 0;

    const ageFade = Math.max(0, Math.min(1, (age - 4.8) / 4.0));
    const fade = (1 - ageFade * ageFade * (3 - 2 * ageFade)) * Math.exp(-age * 0.16) * sternMask;
    const amp = strength * fade;
    const dist = Math.sqrt(bestD2);

    const coreW = 0.26 + 0.14 * Math.sqrt(s) + 0.25 * age;
    const coreNorm = dist / Math.max(coreW, 0.15);
    const troughH = -0.048 * Math.exp(-coreNorm * coreNorm * 1.6) * Math.exp(-age * 0.55) * amp;

    const spT = Math.max(0, Math.min(1, speed / 7.2));
    const spreadRate = 0.95 + 1.35 * spT * spT * (3 - 2 * spT);
    const armCenter = 0.58 + spreadRate * age;
    const dArm = dist - armCenter;
    const armW = 0.85 + age * 0.40;
    const uArm = (dArm - 0.30) / armW;
    const inGate = Math.max(0, Math.min(1, (dArm + 1.15) / 1.10));
    const startGate = Math.max(0, Math.min(1, (age + s * 0.08 - 0.05) / 0.20));
    const armEnv = Math.exp(-uArm * uArm * 1.35) * inGate * inGate * (3 - 2 * inGate) * startGate * startGate * (3 - 2 * startGate);
    const vWave = armEnv * (0.62 * Math.cos(dArm * 2.5) + 0.38 * Math.cos(dArm * 1.45)) * 0.11 * amp;
    return troughH + vWave;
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
      if (event.w > .3 && age < 1.6) {
        float spray = sin(offset.x*23.+sin(offset.y*32.)+age*5.);
        wake.w += event.w * exp(-r*r*3.4-age*1.8) * (0.45+.28*spray);
      }
      if (abs(edge) > 1.9) continue;
      float envelope = exp(-edge * edge * 3.8 - age * 0.8) * smoothstep(0.0, 0.20, age) * event.w;
      float phase = edge * 7.2;
      wake.x += envelope * sin(phase) * 0.15;
      wake.yz += offset / max(r, 0.07) * envelope * (7.2 * cos(phase) - 7.6 * edge * sin(phase)) * 0.15;
      wake.w += envelope * max(0.0, sin(phase)) * 0.18;
    }
    return wake;
  }
`;

export const boatWakeGLSL = `
  uniform vec4 boatTrail[${boatTrailCapacity}];
  uniform vec4 boatTrailMeta[${boatTrailCapacity}];
  uniform vec4 boatWakeBounds;
  uniform float boatTravel;

  bool findBoatWake(
    vec2 p,
    float time,
    out float dist,
    out float signedLat,
    out float age,
    out float strength,
    out float arc,
    out float speed,
    out vec2 fwdDir,
    out vec2 sideDir
  ) {
    vec2 dB = p - boatWakeBounds.xy;
    if (boatWakeBounds.w <= 0.005 || dot(dB, dB) > boatWakeBounds.z) return false;

    float bestD2 = 1e9;
    vec2 bestDiff = vec2(0.0);
    vec4 bestTrail = vec4(0.0);
    vec4 bestMeta = vec4(0.0);
    for (int i = 0; i < ${boatTrailCapacity - 1}; i++) {
      vec4 a = boatTrail[i];
      vec4 b = boatTrail[i + 1];
      float ageA = time - a.z;
      float ageB = time - b.z;
      if (min(ageA, ageB) > ${boatMaxAge.toFixed(1)}) break;
      if (a.w <= 0.004 && b.w <= 0.004) continue;
      vec2 ba = b.xy - a.xy;
      float ba2 = dot(ba, ba);
      vec2 pa = p - a.xy;
      float t = ba2 > 1e-5 ? clamp(dot(pa, ba) / ba2, 0.0, 1.0) : 0.0;
      vec2 diff = pa - ba * t;
      float d2 = dot(diff, diff);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestDiff = diff;
        bestTrail = mix(a, b, t);
        bestMeta = mix(boatTrailMeta[i], boatTrailMeta[i + 1], t);
      }
    }

    age = time - bestTrail.z;
    strength = bestTrail.w;
    if (bestD2 > 1e8 || age < 0.0 || age > ${boatMaxAge.toFixed(1)} || strength <= 0.004) return false;
    fwdDir = normalize(bestMeta.xy + vec2(1e-5, 0.0));
    sideDir = vec2(-fwdDir.y, fwdDir.x);
    dist = sqrt(bestD2);
    float sideSign = dot(bestDiff, sideDir) >= 0.0 ? 1.0 : -1.0;
    signedLat = dist * sideSign;
    arc = bestMeta.z;
    speed = bestMeta.w;
    return true;
  }

  vec3 boatWakeVertex(vec2 p, float time) {
    float dist, signedLat, age, strength, arc, speed;
    vec2 fwdDir, sideDir;
    if (!findBoatWake(p, time, dist, signedLat, age, strength, arc, speed, fwdDir, sideDir)) {
      return vec3(0.0);
    }

    float s = max(0.0, boatTravel - arc);
    float ahead = dot(p - boatTrail[0].xy, boatTrailMeta[0].xy);
    float sternMask = 1.0 - smoothstep(-0.08, 0.28, ahead) * (1.0 - smoothstep(0.15, 0.75, s));
    if (sternMask <= 0.001) return vec3(0.0);

    float fade = (1.0 - smoothstep(4.8, ${boatMaxAge.toFixed(1)}, age)) * exp(-age * 0.16) * sternMask;
    float amp = strength * fade;

    float coreW = 0.26 + 0.14 * sqrt(s) + 0.25 * age;
    float coreNorm = dist / max(coreW, 0.15);
    float coreDecay = exp(-coreNorm * coreNorm * 1.6) * exp(-age * 0.55) * amp;
    float troughH = -0.048 * coreDecay;
    float dTrough = 0.048 * 3.2 * (signedLat / max(coreW * coreW, 0.04)) * coreDecay;

    float spreadRate = 0.95 + 1.35 * smoothstep(0.0, 1.0, speed / 7.2);
    float armCenter = 0.58 + spreadRate * age;
    float dArm = dist - armCenter;
    float armW = 0.85 + age * 0.40;
    float uArm = (dArm - 0.30) / armW;
    float armEnv = exp(-uArm * uArm * 1.35) * smoothstep(-1.15, -0.05, dArm) * smoothstep(0.05, 0.25, age + s * 0.08);
    float vWave = armEnv * (0.62 * cos(dArm * 2.5) + 0.38 * cos(dArm * 1.45)) * 0.11 * amp;
    float dvWave = armEnv * (-0.62 * 2.5 * sin(dArm * 2.5) - 0.38 * 1.45 * sin(dArm * 1.45)) * 0.11 * amp;
    float sideSign = signedLat >= 0.0 ? 1.0 : -1.0;

    vec2 slope = sideDir * (dTrough + dvWave * sideSign);
    return vec3(troughH + vWave, slope.x, slope.y);
  }
`;
