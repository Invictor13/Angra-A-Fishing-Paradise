const waves = [
  [0.067, 0.46, 0.31, 0.88],
  [0.035, -0.61, 0.89, 1.17],
  [0.019, 1.31, -1.12, 1.57],
  [0.013, -1.54, -1.72, 1.76],
  [0.045, 0.22, -0.16, 0.55],
  [0.029, -0.28, 0.37, 0.72],
];

export function waveHeight(x, z, time, state = .4, gust = 0) {
  const rough=Math.max(0,(state-.42)/.58)**2*(1+.16*gust);
  let height = 0;
  for (const [amplitude,dx,dz,speed] of waves) {
    const s=Math.sin(dx*x+dz*z-time*speed);
    height+=amplitude*(speed>1.3 ? .34+1.58*state : 1)*s;
    if(speed<.8)height+=rough*(speed<.6 ? .245 : .123)*(s+.34*s*s-.17);
  }
  return height * (.32 + state * 1.48) * (0.92 + 0.13 * Math.sin(time * 0.17) + 0.11 * Math.sin(time * 0.094 + 2.0));
}

// The render and the swimming surface use the same wave coefficients.
export const waveGLSL = `
  uniform vec2 waveOffset;
  uniform float seaState;
  float seaStrength(float t, float storm) {
    return (.32 + storm * 1.48) * (0.92 + 0.13 * sin(t * 0.17) + 0.11 * sin(t * 0.094 + 2.0));
  }
  vec3 wavesAt(vec2 p, float time) {
    p += waveOffset;
    float rough=pow(max(0.,(seaState-.42)/.58),2.)*(1.+.16*gust);
    vec3 result = vec3(0.0);
    ${waves.map(([amplitude, dx, dz, speed], i) => `
      float phase${i} = dot(p, vec2(${dx}, ${dz})) - time * ${speed};
      float amp${i}=${amplitude} * ${speed>1.3?"(.34+1.58*seaState)":"1."};
      float s${i}=sin(phase${i});
      result.x += amp${i} * s${i};
      ${speed<.8?`float extra${i}=rough*${speed<.6 ? .245 : .123};
      result.x+=extra${i}*(s${i}+.34*s${i}*s${i}-.17);
      amp${i}+=extra${i}*(1.+.68*s${i});`:''}
      result.yz += amp${i} * cos(phase${i}) * vec2(${dx}, ${dz});
    `).join('')}
    return result;
  }
`;
