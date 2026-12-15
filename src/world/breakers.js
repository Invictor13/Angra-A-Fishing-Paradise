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

  const setPulse = 0.72 + 0.34 * Math.sin(time * 0.24 + Math.sin(time * 0.11) * 1.3);
  const along = Math.sin(x * 0.18 - z * 0.14 + time * 0.16) * 0.55 + Math.sin(x * 0.39 + z * 0.31) * 0.22;
  const dWarp = d + 0.34 * Math.sqrt(Math.max(0, d));
  const cycle = fract(dWarp * 0.36 + time * 0.24 + along * 0.08);

  // Asymmetric wave profile: steep shoreward front around cycle ~0.34, gentle back & trough.
  const rise = smooth(0.06, 0.34, cycle);
  const fall = 1 - smooth(0.34, 0.78, cycle);
  const bore = rise * fall;
  const trough = smooth(0.68, 0.92, cycle) * (1 - smooth(0.92, 1.0, cycle));
  const shoalEnv = smooth(0.15, 1.4, d) * (1 - smooth(2.2, 4.8 + 3.0 * state, d));
  const waveAmp = (0.075 + 0.24 * state * state + 0.07 * u.gust.value * state) * setPulse;
  const breaker = waveAmp * shoalEnv * (Math.pow(bore, 0.85) * 1.15 - 0.28 * trough);

  // Swash surge & backwash right along the beach edge.
  const s = fract(time * 0.24 + along * 0.08);
  const run = s < 0.32 ? Math.pow(smooth(0, 0.32, s), 0.72) : 1 - Math.pow(smooth(0.32, 0.88, s), 1.35);
  const swashReach = run * setPulse * (0.055 + 0.24 * state + 0.05 * u.gust.value * state);
  const swashZone = 1 - smooth(0.0, 2.8 + 1.2 * state, d);
  const blend = smooth(0.42, 0.92, state) * (1 - smooth(2.2, 7.2, d));

  return breaker + swashReach * swashZone - swell * blend;
}

// Fine mist spray emitted along breaking wave crests only during the breaking phase.
export function createSpray(scene, u, level) {
  if (!u.coastBounds) return null;
  const b = u.coastBounds.value;
  const { width: w, height: h, data } = u.coastDistance.value.image;
  const sites = [], seeds = [], positions = [];
  for (let y = 1; y < h - 1; y += 2) {
    for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x;
      const dist = data[i] * 8 / 255;
      if (dist < 1.1 || dist > 3.2) continue;
      const dx = data[i + 1] - data[i - 1], dz = data[i - w] - data[i + w];
      const len = Math.hypot(dx, dz);
      if (len > 0) sites.push([b.x + (x + 0.5) * b.z / w, b.y - (y + 0.5) * b.w / h, dx / len, dz / len, dist]);
    }
  }
  if (!sites.length) return null;
  for (let i = 0; i < 1600; i++) {
    const [x, z, nx, nz, d] = sites[Math.floor(Math.random() * sites.length)];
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
      uniform float time, gust, immersed;
      attribute vec4 seed;
      varying float opacity;
      ${surf}
      ${waveGLSL}
      void main() {
        vec3 p = position;
        float strength = smoothstep(0.24, 1.0, seaState);
        if (strength < 0.02 || distance(cameraPosition, p) > 46.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; opacity = 0.0; return;
        }
        float along = surfAlong(p.xz, time);
        float dWarp = seed.z + 0.34 * sqrt(max(0.0, seed.z));
        // Burst right when the crest breaks (~cycle 0.34).
        float cycle = fract(dWarp * 0.36 + time * 0.24 + along * 0.08 - 0.34);
        float life = 0.12 + strength * (0.14 + 0.14 * fract(seed.w * 197.3));
        float t = cycle / life;
        if (t >= 1.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; opacity = 0.0; return;
        }
        float setPulse = surfSet(time);
        float sVal = seaStrength(p.xz, time, seaState);
        float water = wavesAt(p.xz, time).x * sVal * (1.0 - coastalBlend(seed.z, seaState));
        float r = fract(seed.w * 239.7);
        p.y += water + 0.06 + strength * 0.12 + t * (1.0 - t) * 4.0 * (0.08 + strength * (0.28 + r * 0.42 + gust * 0.22));
        p.xz += t * (seed.xy * (-0.45 - 0.85 * strength) + vec2(seed.y, -seed.x) * (seed.w - 0.5) * 1.1 + vec2(0.65, -0.2) * gust);
        float dist = distance(cameraPosition, p);
        opacity = strength * setPulse * (1.0 - immersed) * (1.0 - smoothstep(18.0, 46.0, dist))
          * (1.0 - t * t) * smoothstep(0.0, 0.14, t) * 0.34;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((20.0 + seed.w * 32.0) / max(dist, 1.2), 1.0, 11.0);
      }
    `,
    fragmentShader: `
      uniform float daylight, flash;
      varying float opacity;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float fade = exp(-dot(q, q) * 3.6);
        vec3 col = mix(vec3(0.38, 0.48, 0.56), vec3(0.88, 0.96, 1.0), daylight) + vec3(0.4, 0.5, 0.65) * flash;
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
