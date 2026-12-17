const waves = [
  // [amplitude, dirX, dirZ, speed (sqrt(g*k)), steepCap]
  // Wind-aligned (-0.934, 0.357) with natural directional spread for 3D interlocking swells.
  [0.135, -0.140,  0.055, 1.22, 0.13],
  [0.095, -0.185,  0.125, 1.48, 0.11],
  [0.068, -0.275, -0.115, 1.71, 0.10],
  [0.052, -0.350,  0.245, 2.05, 0.09],
  [0.038, -0.495, -0.220, 2.31, 0.08],
  [0.028, -0.620,  0.340, 2.64, 0.06],
  [0.020, -0.780, -0.310, 2.87, 0.05],
  [0.014, -0.860,  0.540, 3.15, 0.04],
];

const waveNumbers = waves.map(([, dx, dz]) => Math.hypot(dx, dz));

function waveEnvelope(x, z, time, state, gust) {
  const set = 0.78 + 0.22 * Math.sin(0.019 * x - 0.014 * z - time * 0.24)
    * Math.cos(0.013 * x + 0.018 * z - time * 0.17);
  return (0.24 + state * 1.48) * set * (0.94 + 0.08 * Math.sin(time * 0.21) + 0.16 * gust);
}

export function waveHeight(x, z, time, state = 0.4, gust = 0) {
  const rough = Math.max(0, (state - 0.35) / 0.65) ** 1.5 * (1 + 0.22 * gust);
  const scale = waveEnvelope(x, z, time, state, gust);
  let shiftX = 0;
  let shiftZ = 0;
  for (let i = 0; i < waves.length; i++) {
    const [amplitude, dx, dz, speed, steepCap] = waves[i];
    const k = waveNumbers[i];
    const phase = dx * x + dz * z - time * speed;
    let amp = amplitude * (speed > 2.4 ? 0.36 + 1.38 * state : 1) * scale;
    if (speed < 1.8) amp += rough * (speed < 1.35 ? 0.095 : 0.055) * scale;
    const steep = steepCap * (0.32 + 0.68 * state);
    const shift = Math.min(amp * 2.25 * (0.45 + 0.55 * state), steep / k);
    const c = Math.cos(phase);
    shiftX += shift * (dx / k) * c;
    shiftZ += shift * (dz / k) * c;
  }
  const px = x - shiftX;
  const pz = z - shiftZ;

  let height = 0;
  for (let i = 0; i < waves.length; i++) {
    const [amplitude, dx, dz, speed] = waves[i];
    const s = Math.sin(dx * px + dz * pz - time * speed);
    let amp = amplitude * (speed > 2.4 ? 0.36 + 1.38 * state : 1);
    if (speed < 1.8) amp += rough * (speed < 1.35 ? 0.095 : 0.055);
    height += amp * s;
  }
  return height * scale;
}

// 8-component non-folding Gerstner ocean swells with exact Jacobian crest & breaking energy.
export const waveGLSL = `
  uniform vec2 waveOffset;
  uniform float seaState;

  float seaStrength(vec2 p, float t, float storm) {
    vec2 q = p + waveOffset;
    float set = 0.78 + 0.22 * sin(0.019 * q.x - 0.014 * q.y - t * 0.24)
      * cos(0.013 * q.x + 0.018 * q.y - t * 0.17);
    return (0.24 + storm * 1.48) * set * (0.94 + 0.08 * sin(t * 0.21) + 0.16 * gust);
  }

  float seaStrength(float t, float storm) {
    return (0.24 + storm * 1.48) * (0.94 + 0.08 * sin(t * 0.21) + 0.16 * gust);
  }

  vec3 gerstnerWaves(
    vec2 p0,
    float time,
    float strength,
    float dist,
    float shoreCalm,
    out vec2 slope,
    out float crest,
    out float foamEnergy
  ) {
    vec2 p = p0 + waveOffset;
    float rBase = max(0.0, (seaState - 0.35) / 0.65);
    float rough = rBase * sqrt(rBase) * (1.0 + 0.22 * gust);
    vec2 shiftXZ = vec2(0.0);
    float heightY = 0.0;
    float ampSum = 0.0;
    slope = vec2(0.0);
    float jac = 1.0;

    ${waves.map(([amplitude, dx, dz, speed, steepCap]) => {
      const k = Math.hypot(dx, dz);
      const kStr = k.toFixed(4);
      const nx = (dx / k).toFixed(4);
      const nz = (dz / k).toFixed(4);
      const highWeight = speed > 2.4 ? '(0.36 + 1.38 * seaState)' : '1.0';
      const lodMin = (26.0 / k).toFixed(1);
      const lodMax = (110.0 / k).toFixed(1);
      return `
      {
        float lod = 1.0 - smoothstep(${lodMin}, ${lodMax}, dist);
        if (lod > 0.002) {
          float phase = dot(p, vec2(${dx}, ${dz})) - time * ${speed};
          float amp = ${amplitude} * ${highWeight} * strength * lod;
          ${speed < 1.8 ? `amp += rough * ${speed < 1.35 ? 0.095 : 0.055} * strength * lod;` : ''}
          float steep = ${steepCap} * (0.32 + 0.68 * seaState) * lod;
          float shift = min(amp * 2.25 * (0.45 + 0.55 * seaState), steep / ${kStr}) * shoreCalm;
          float s = sin(phase);
          float c = cos(phase);
          shiftXZ += vec2(${nx}, ${nz}) * (shift * c);
          heightY += amp * s;
          ampSum += amp;
          jac -= ${kStr} * shift * s;
          slope += vec2(${dx}, ${dz}) * (amp * c);
        }
      }`;
    }).join('')}

    slope /= max(0.36, jac);
    crest = clamp((heightY / max(0.08, ampSum * 0.52)) * 0.5 + 0.5, 0.0, 1.0);
    float pinch = clamp(1.0 - jac, 0.0, 1.0);
    float slopeMag = length(slope);
    foamEnergy = smoothstep(0.46, 0.90, crest)
      * smoothstep(0.14, 0.58, pinch * 1.15 + slopeMag * 0.34)
      * smoothstep(0.26, 0.92, seaState + gust * 0.25);
    return vec3(shiftXZ.x, heightY, shiftXZ.y);
  }

  vec3 wavesAt(vec2 p, float time) {
    p += waveOffset;
    float rBase = max(0.0, (seaState - 0.35) / 0.65);
    float rough = rBase * sqrt(rBase) * (1.0 + 0.22 * gust);
    vec3 result = vec3(0.0);
    ${waves.map(([amplitude, dx, dz, speed]) => `
      {
        float phase = dot(p, vec2(${dx}, ${dz})) - time * ${speed};
        float amp = ${amplitude} * ${speed > 2.4 ? '(0.36 + 1.38 * seaState)' : '1.0'};
        ${speed < 1.8 ? `amp += rough * ${speed < 1.35 ? 0.095 : 0.055};` : ''}
        result.x += amp * sin(phase);
        result.yz += amp * cos(phase) * vec2(${dx}, ${dz});
      }
    `).join('')}
    return result;
  }
`;
