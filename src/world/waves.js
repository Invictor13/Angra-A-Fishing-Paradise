const waves = [
  // [amplitude, dirX, dirZ, speed, steepness]
  [0.068, 0.44, 0.33, 0.86, 0.42],
  [0.038, -0.58, 0.84, 1.14, 0.34],
  [0.021, 1.24, -1.07, 1.52, 0.24],
  [0.014, -1.48, -1.65, 1.78, 0.18],
  [0.049, 0.21, -0.17, 0.54, 0.48],
  [0.031, -0.26, 0.36, 0.71, 0.38],
];

const waveNumbers=waves.map(([,dx,dz])=>Math.hypot(dx,dz));

function waveEnvelope(x, z, time, state, gust) {
  const set = 0.74 + 0.26 * Math.sin(0.029 * x + 0.021 * z - time * 0.21)
    * Math.cos(-0.017 * x + 0.026 * z - time * 0.13);
  return (0.32 + state * 1.48) * set * (0.94 + 0.10 * Math.sin(time * 0.17) + 0.06 * gust);
}

export function waveHeight(x, z, time, state = 0.4, gust = 0) {
  const rough = Math.max(0, (state - 0.42) / 0.58) ** 2 * (1 + 0.16 * gust);
  const scale = waveEnvelope(x, z, time, state, gust);
  // One-step Gerstner horizontal shift so CPU crest timing matches rendered GPU crests.
  let shiftX = 0;
  let shiftZ = 0;
  for(let i=0;i<waves.length;i++){
    const [amplitude,dx,dz,speed,steep]=waves[i];
    const k=waveNumbers[i];
    const phase = dx * x + dz * z - time * speed;
    const amp = amplitude * (speed > 1.3 ? 0.34 + 1.58 * state : 1) * scale;
    const q = (steep * (0.35 + 0.65 * state)) / (k * Math.max(0.08, amp * waves.length * 0.5));
    const c = Math.cos(phase);
    shiftX += q * amp * (dx / k) * c;
    shiftZ += q * amp * (dz / k) * c;
  }
  const px = x - shiftX;
  const pz = z - shiftZ;

  let height = 0;
  for (const [amplitude, dx, dz, speed] of waves) {
    const s = Math.sin(dx * px + dz * pz - time * speed);
    height += amplitude * (speed > 1.3 ? 0.34 + 1.58 * state : 1) * s;
    if (speed < 0.8) height += rough * (speed < 0.6 ? 0.245 : 0.123) * (s + 0.34 * s * s - 0.17);
  }
  return height * scale;
}

// The render and the swimming surface use the same Gerstner wave coefficients and sets.
export const waveGLSL = `
  uniform vec2 waveOffset;
  uniform float seaState;

  float seaStrength(vec2 p, float t, float storm) {
    vec2 q = p + waveOffset;
    float set = 0.74 + 0.26 * sin(0.029 * q.x + 0.021 * q.y - t * 0.21)
      * cos(-0.017 * q.x + 0.026 * q.y - t * 0.13);
    return (0.32 + storm * 1.48) * set * (0.94 + 0.10 * sin(t * 0.17) + 0.06 * gust);
  }

  // Keep 2-arg overload compatibility if referenced externally.
  float seaStrength(float t, float storm) {
    return (0.32 + storm * 1.48) * (0.94 + 0.10 * sin(t * 0.17) + 0.06 * gust);
  }

  vec2 gerstnerHorizontal(vec2 p, float time, float strength) {
    p += waveOffset;
    vec2 offset = vec2(0.0);
    ${waves.map(([amplitude, dx, dz, speed, steep], i) => {
      const k = Math.hypot(dx, dz).toFixed(4);
      const nx = (dx / Math.hypot(dx, dz)).toFixed(4);
      const nz = (dz / Math.hypot(dx, dz)).toFixed(4);
      return `
      {
        float phase = dot(p, vec2(${dx}, ${dz})) - time * ${speed};
        float amp = ${amplitude} * ${speed > 1.3 ? '(0.34 + 1.58 * seaState)' : '1.0'} * strength;
        float q = (${steep} * (0.35 + 0.65 * seaState)) / (${k} * max(0.08, amp * 3.0));
        offset += vec2(${nx}, ${nz}) * (q * amp * cos(phase));
      }`;
    }).join('')}
    return offset;
  }

  vec3 wavesAt(vec2 p, float time) {
    p += waveOffset;
    float rough = pow(max(0.0, (seaState - 0.42) / 0.58), 2.0) * (1.0 + 0.16 * gust);
    vec3 result = vec3(0.0);
    ${waves.map(([amplitude, dx, dz, speed, steep], i) => `
      float phase${i} = dot(p, vec2(${dx}, ${dz})) - time * ${speed};
      float amp${i} = ${amplitude} * ${speed > 1.3 ? '(0.34 + 1.58 * seaState)' : '1.0'};
      float s${i} = sin(phase${i});
      float c${i} = cos(phase${i});
      // Gerstner-sharpened profile (narrower crests, wider troughs).
      float sharp${i} = s${i} + ${steep * 0.24} * (0.4 + 0.6 * seaState) * (c${i} * c${i} - 0.5);
      result.x += amp${i} * sharp${i};
      ${speed < 0.8 ? `float extra${i} = rough * ${speed < 0.6 ? 0.245 : 0.123};
      result.x += extra${i} * (s${i} + 0.34 * s${i} * s${i} - 0.17);
      amp${i} += extra${i} * (1.0 + 0.68 * s${i});` : ''}
      result.yz += amp${i} * (c${i} - ${steep * 0.48} * (0.4 + 0.6 * seaState) * s${i} * c${i}) * vec2(${dx}, ${dz});
    `).join('')}
    return result;
  }
`;
