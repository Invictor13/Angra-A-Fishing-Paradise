import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from 'three';
import { surf } from './ocean-surface.js';
import { waveGLSL } from './waves.js';

function smooth(a, b, v) {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

function fract(x) {
  return x - Math.floor(x);
}

// Match the GPU coastal shoaling -> breaking -> swash -> backwash height on CPU.
export function coastalLift(u, x, z, time, swell = 0) {
  const b = u.coastBounds?.value;
  if (!b || x < b.x || x > b.x + b.z || z > b.y || z < b.y - b.w) return 0;
  const { width: w, height: h, data } = u.coastDistance.value.image;
  const col = Math.max(0, Math.min(w - 1.001, (x - b.x) * w / b.z - 0.5));
  const row = Math.max(0, Math.min(h - 1.001, (b.y - z) * h / b.w - 0.5));
  const i = Math.floor(row) * w + Math.floor(col);
  const a = col % 1;
  const f = row % 1;
  const d = ((data[i] * (1 - a) + data[i + 1] * a) * (1 - f) + (data[i + w] * (1 - a) + data[i + w + 1] * a) * f) * 8 / 255;
  const state = u.seaState.value;
  const tide = u.tide?.value ?? 0;
  const rough = state * state;
  const dEff = Math.max(0, d + tide * 3.0);

  const setPulse = 0.72 + 0.34 * Math.sin(time * 0.24 + Math.sin(time * 0.11) * 1.3);
  const along = Math.sin(x * 0.18 - z * 0.14 + time * 0.16) * 0.58 + Math.sin(x * 0.37 + z * 0.29 - time * 0.09) * 0.28;
  const kShore = 0.56 + (0.24 - 0.56) * state;
  const cShore = 0.18 + (0.34 - 0.18) * state;
  const dWarp = dEff + 0.32 * Math.sqrt(Math.max(0, dEff));
  const cycle = fract(dWarp * kShore + time * cShore + along * 0.105);

  // Asymmetric wave profile matching GPU breakerState().
  const rise = smooth(0.08, 0.27, cycle);
  const fall = 1 - smooth(0.27, 0.72, cycle);
  const crestShape = Math.pow(Math.max(0.0001, rise * fall), 0.72);
  const trough = smooth(0.70, 0.90, cycle) * (1 - smooth(0.90, 1.0, cycle));
  const shoalStart = 0.48 + (1.55 - 0.48) * state;
  const shoalPeak = 1.15 + (3.60 - 1.15) * state;
  const shoalEnd = 2.40 + (7.60 - 2.40) * state + Math.max(0, -tide) * 2.5;
  const shoalEnv = smooth(shoalStart, shoalPeak, dEff) * (1 - smooth(shoalEnd * 0.56, shoalEnd, dEff));
  const waveAmp = (0.06 + 0.26 * state + 0.34 * rough + 0.14 * u.gust.value * state) * setPulse;
  const breaker = waveAmp * shoalEnv * (crestShape * 1.24 - 0.36 * trough);

  // Low turbulent whitewater bore step matching GPU.
  const boreZone = smooth(0.18, 0.55, dEff) * (1 - smooth(shoalPeak * 0.72, shoalPeak * 1.25, dEff));
  const boreStep = smooth(0.18, 0.30, cycle) * (1 - smooth(0.30, 0.62, cycle));
  const bore = (0.015 + 0.055 * state + 0.020 * rough) * setPulse * boreZone * boreStep;

  // Calibrated beach swash surge & backwash (never floods upper beach or stairs).
  const s = fract(time * cShore + along * 0.105);
  const run = s < 0.32 ? Math.pow(Math.max(0.0001, smooth(0, 0.32, s)), 0.70) : 1 - Math.pow(Math.max(0.0001, smooth(0.32, 0.90, s)), 1.35);
  const swashReach = run * setPulse * (0.014 + 0.042 * state + 0.026 * rough + 0.012 * u.gust.value * state);
  const swashZone = 1 - smooth(0.0, 1.15 + 1.85 * state, d);
  const blend = 1 - smooth(0.45, 3.0 + 2.8 * state, d);

  return breaker + bore + swashReach * swashZone - swell * blend;
}

// Fine mist & rock-impact spray emitted along coastal rock faces and breaking wave crests.
export function createSpray(scene, u, level) {
  if (!u.coastBounds) return null;
  const b = u.coastBounds.value;
  const { width: w, height: h, data } = u.coastDistance.value.image;
  const rockSites = [];
  const surfSites = [];
  const seeds = [];
  const positions = [];
  for (let y = 1; y < h - 1; y += 2) {
    for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x;
      const dist = data[i] * 8 / 255;
      if (dist < 0.08 || dist > 5.4) continue;
      const dx = data[i + 1] - data[i - 1], dz = data[i - w] - data[i + w];
      const len = Math.hypot(dx, dz);
      if (len <= 0) continue;
      const site = [b.x + (x + 0.5) * b.z / w, b.y - (y + 0.5) * b.w / h, dx / len, dz / len, dist];
      if (dist < 1.05) rockSites.push(site);
      else surfSites.push(site);
    }
  }
  if (!rockSites.length && !surfSites.length) return null;
  const rockPool = rockSites.length ? rockSites : surfSites;
  const surfPool = surfSites.length ? surfSites : rockSites;
  for (let i = 0; i < 650; i++) {
    const [x, z, nx, nz, d] = rockPool[Math.floor(Math.random() * rockPool.length)];
    positions.push(x, level, z);
    seeds.push(nx, nz, d, Math.random());
  }
  for (let i = 0; i < 950; i++) {
    const [x, z, nx, nz, d] = surfPool[Math.floor(Math.random() * surfPool.length)];
    positions.push(x, level, z);
    seeds.push(nx, nz, d, Math.random());
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('seed', new Float32BufferAttribute(seeds, 4));
  const points = new Points(g, new ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time, gust, immersed, tide;
      uniform sampler2D coastDepth;
      uniform vec4 coastBounds;
      uniform vec2 coastRange;
      attribute vec4 seed;
      varying float opacity;
      ${surf}
      ${waveGLSL}
      float coastHeightAt(vec2 p) {
        vec2 uv = vec2(p.x - coastBounds.x, coastBounds.y - p.y) / coastBounds.zw;
        if (min(uv.x, uv.y) <= 0.0 || max(uv.x, uv.y) >= 1.0) return -5.0;
        return coastRange.x - texture2D(coastDepth, uv).r * coastRange.y;
      }
      void main() {
        vec3 p = position;
        float distCam = distance(cameraPosition, p);
        float isRockBand = step(seed.z, 1.05);
        float strength = isRockBand > 0.5 ? smoothstep(0.05, 0.85, seaState) : smoothstep(0.16, 0.96, seaState);
        if (strength < 0.02 || distCam > 54.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; opacity = 0.0; return;
        }
        float rockFactor = 0.0;
        if (isRockBand > 0.5) {
          float hIn = coastHeightAt(p.xz - seed.xy * 0.55);
          float hOut = coastHeightAt(p.xz + seed.xy * 0.45);
          rockFactor = smoothstep(0.20, 0.58, hIn - hOut);
          if (rockFactor < 0.02) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; opacity = 0.0; return;
          }
        }
        float dEff = max(0.0, seed.z + tide * 3.0);
        float surfZoneGate = 1.0;
        if (isRockBand < 0.5) {
          float sStart = mix(0.48, 1.55, seaState);
          float sPeak = mix(1.15, 3.60, seaState);
          float sEnd = mix(2.40, 7.20, seaState) + max(0.0, -tide) * 2.5;
          surfZoneGate = smoothstep(sStart * 0.7, sPeak, dEff) * (1.0 - smoothstep(sEnd * 0.56, sEnd, dEff));
          if (surfZoneGate < 0.04) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; opacity = 0.0; return;
          }
        }
        float phaseBias = isRockBand > 0.5 ? 0.14 : 0.27;
        float cycle = fract(breakerPhase(p.xz, seed.z, time, seaState, tide) - phaseBias);
        float life = (isRockBand > 0.5 ? 0.18 : 0.17) + strength * (0.20 + 0.18 * fract(seed.w * 197.3));
        float t = cycle / life;
        if (t >= 1.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; opacity = 0.0; return;
        }
        float setPulse = surfSet(time);
        float sVal = seaStrength(p.xz, time, seaState);
        float water = wavesAt(p.xz, time).x * sVal * (1.0 - coastalBlend(seed.z, seaState));
        float brkLift = breakerLift(p.xz, seed.z, time, seaState, gust, tide);
        float r = fract(seed.w * 239.7);
        float arcHeight = isRockBand > 0.5
          ? (0.28 + strength * (0.72 + r * 0.65 + gust * 0.28)) * rockFactor
          : (0.14 + strength * (0.48 + r * 0.52 + gust * 0.28)) * surfZoneGate;
        p.y += tide + water + max(0.0, brkLift) * 0.72 + 0.05 + strength * 0.10 + t * (1.0 - t) * 4.0 * arcHeight;
        vec2 kick = isRockBand > 0.5
          ? seed.xy * (0.22 + 0.48 * strength) + vec2(seed.y, -seed.x) * (seed.w - 0.5) * 0.95
          : seed.xy * (-0.58 - 1.05 * strength) + vec2(seed.y, -seed.x) * (seed.w - 0.5) * 1.25 + vec2(-0.65, 0.25) * gust;
        p.xz += t * kick;
        float dist = distance(cameraPosition, p);
        float peakOp = isRockBand > 0.5 ? 0.62 * rockFactor : 0.54 * surfZoneGate;
        opacity = (0.30 + 0.70 * strength) * setPulse * (1.0 - immersed) * (1.0 - smoothstep(18.0, 52.0, dist))
          * (1.0 - t * t) * smoothstep(0.0, 0.09, t) * peakOp;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((26.0 + seed.w * 32.0) / max(dist, 1.2), 1.8, 13.5);
      }
    `,
    fragmentShader: `
      uniform float daylight, flash;
      varying float opacity;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float fade = exp(-r2 * 2.9) * (1.0 - r2);
        vec3 col = mix(vec3(0.46, 0.58, 0.65), vec3(0.94, 0.98, 1.0), daylight) + vec3(0.4, 0.5, 0.65) * flash;
        gl_FragColor = vec4(col, opacity * fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  points.frustumCulled = false;
  points.renderOrder = 3;
  scene.add(points);
  return points;
}

// Dynamic pooled water droplets for player footsteps, dive splashes, and motor spray.
export function createSplashPool(scene, uniforms, seaLevel) {
  const max = 200;
  const pos = new Float32Array(max * 3);
  const vel = new Float32Array(max * 3);
  const age = new Float32Array(max);
  const life = new Float32Array(max);
  const size = new Float32Array(max);
  const geo = new BufferGeometry();
  const posAttr = new Float32BufferAttribute(pos, 3);
  const ageAttr = new Float32BufferAttribute(age, 1);
  const sizeAttr = new Float32BufferAttribute(size, 1);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aLife', ageAttr);
  geo.setAttribute('aSize', sizeAttr);

  const mat = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float immersed;
      attribute float aLife, aSize;
      varying float vAlpha;
      void main() {
        if (aLife <= 0.0 || immersed > 0.85) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 1.0;
          vAlpha = 0.0;
          return;
        }
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(1.0, -mv.z);
        gl_PointSize = clamp(aSize * 26.0 / d, 2.0, 18.0);
        vAlpha = smoothstep(0.0, 0.25, aLife) * (1.0 - smoothstep(0.85, 1.0, aLife)) * 0.78 * (1.0 - immersed);
      }
    `,
    fragmentShader: `
      uniform float daylight;
      varying float vAlpha;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float drop = exp(-r2 * 2.8) * (1.0 - r2);
        vec3 col = mix(vec3(0.45, 0.56, 0.62), vec3(0.94, 0.98, 1.0), daylight);
        gl_FragColor = vec4(col, vAlpha * drop);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 4;
  points.visible = false;
  scene.add(points);

  let cursor = 0;
  let active = 0;
  return {
    points,
    emit(origin, count, speed, spread = 0.35, upBias = 1.0, dropletScale = 1.0) {
      for (let k = 0; k < count; k++) {
        const i = cursor;
        cursor = (cursor + 1) % max;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * spread;
        const out = (0.32 + Math.random() * 0.85) * speed;
        pos[i * 3] = origin.x + Math.cos(a) * r;
        pos[i * 3 + 1] = Math.max(seaLevel + 0.02, origin.y + 0.04);
        pos[i * 3 + 2] = origin.z + Math.sin(a) * r;
        vel[i * 3] = Math.cos(a) * out * 0.62;
        vel[i * 3 + 1] = (0.65 + Math.random() * 0.75) * speed * upBias;
        vel[i * 3 + 2] = Math.sin(a) * out * 0.62;
        life[i] = 0.42 + Math.random() * 0.46;
        age[i] = 1.0;
        size[i] = (0.45 + Math.random() * 0.65) * dropletScale;
      }
      active = max;
      points.visible = true;
      posAttr.needsUpdate = ageAttr.needsUpdate = sizeAttr.needsUpdate = true;
    },
    update(dt) {
      if (active <= 0 || dt <= 0) return;
      let alive = 0;
      for (let i = 0; i < max; i++) {
        if (age[i] <= 0) continue;
        age[i] -= dt / life[i];
        vel[i * 3 + 1] -= 9.8 * dt;
        vel[i * 3] *= 1 - Math.min(0.5, dt * 1.4);
        vel[i * 3 + 2] *= 1 - Math.min(0.5, dt * 1.4);
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (pos[i * 3 + 1] < seaLevel - 0.08 || age[i] <= 0) {
          age[i] = 0;
        } else {
          alive++;
        }
      }
      active = alive;
      points.visible = alive > 0;
      posAttr.needsUpdate = ageAttr.needsUpdate = true;
    },
  };
}
