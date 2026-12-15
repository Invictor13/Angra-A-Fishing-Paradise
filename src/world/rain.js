import { BufferGeometry, Float32BufferAttribute, LineSegments, Points, ShaderMaterial } from 'three';

export class Rain {
  constructor(scene, seaLevel, shared) {
    const positions = [];
    const ends = [];
    const weights = [];
    const fract = value => value - Math.floor(value);
    for (let i = 1; i <= 1650; i++) {
      const x = fract(i * 0.67241773 + Math.sin(i) * 0.054);
      const y = fract(i * 0.50633831 + Math.cos(i) * 0.072);
      const z = fract(i * 0.42415427 + Math.sin(i * 2) * 0.081);
      const scale = fract(Math.sin(i * 117.3) * 529.7);
      positions.push(x, y, z, x, y, z);
      ends.push(0, 1);
      weights.push(scale, scale);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('end', new Float32BufferAttribute(ends, 1));
    geometry.setAttribute('weight', new Float32BufferAttribute(weights, 1));
    const material = new ShaderMaterial({
      uniforms: { ...shared, seaLevel: { value: seaLevel } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float time, gust;
        uniform float seaLevel;
        attribute float end;
        attribute float weight;
        varying float visibility;
        void main() {
          vec3 scale = vec3(24.0, 15.5, 24.0);
          vec3 drift = time * vec3(0.11, -(0.72 + weight * 0.31), -0.025);
          drift.x += gust * 0.045;
          vec3 local = (fract(position + drift - cameraPosition / scale + 0.5) - 0.5) * scale;
          vec3 p = cameraPosition + local + end * vec3(0.06 + 0.16 * gust, -0.38, -0.022) * (0.68 + weight * 0.74);
          float distanceToCamera = length(local);
          visibility = smoothstep(0.40, 2.1, distanceToCamera) * (1.0 - smoothstep(7.0, 12.0, distanceToCamera));
          visibility *= smoothstep(seaLevel + 0.01, seaLevel + 0.28, p.y);
          visibility *= mix(0.86, 0.22, end) * (0.54 + weight * 0.64);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float rain;
        uniform float daylight;
        uniform float flash;
        uniform float immersed;
        varying float visibility;
        void main() {
          vec3 color = mix(vec3(0.32, 0.46, 0.62), vec3(0.78, 0.88, 0.94), daylight) + vec3(0.35, 0.45, 0.6) * flash;
          gl_FragColor = vec4(color, visibility * rain * (1.0 - immersed) * 0.46);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.field = new LineSegments(geometry, material);
    this.field.frustumCulled = false;
    this.field.renderOrder = 5;
    this.field.visible = false;

    // Wind-driven sea mist & storm spray skimming across rough swells.
    const mistPos = [];
    const mistSeed = [];
    for (let i = 1; i <= 160; i++) {
      mistPos.push(
        fract(i * 0.75487766 + Math.sin(i * 1.3) * 0.06),
        fract(i * 0.56984029 + Math.cos(i * 0.9) * 0.08),
        fract(i * 0.43172185 + Math.sin(i * 2.1) * 0.07),
      );
      mistSeed.push(fract(Math.sin(i * 91.7) * 412.3));
    }
    const mistGeo = new BufferGeometry();
    mistGeo.setAttribute('position', new Float32BufferAttribute(mistPos, 3));
    mistGeo.setAttribute('seed', new Float32BufferAttribute(mistSeed, 1));
    this.mist = new Points(mistGeo, new ShaderMaterial({
      uniforms: { ...shared, seaLevel: { value: seaLevel } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float time, gust, seaState, rain, seaLevel;
        attribute float seed;
        varying float alpha;
        void main() {
          vec3 box = vec3(34.0, 2.8, 34.0);
          float speed = 0.07 + seaState * 0.09 + gust * 0.08;
          vec3 drift = time * vec3(speed, 0.03 + seed * 0.02, -speed * 0.35);
          vec2 localXZ = (fract(position.xz + drift.xz - cameraPosition.xz / box.xz + 0.5) - 0.5) * box.xz;
          float h = fract(position.y + drift.y) * box.y;
          vec3 p = vec3(cameraPosition.x + localXZ.x, seaLevel + 0.15 + h, cameraPosition.z + localXZ.y);
          float dist = length(localXZ);
          float stormBoost = max(smoothstep(0.55, 1.0, seaState) * 0.65, rain * 0.85);
          alpha = stormBoost * smoothstep(2.5, 6.5, dist) * (1.0 - smoothstep(11.0, 17.0, dist))
            * smoothstep(0.0, 0.45, h) * (1.0 - smoothstep(1.2, 2.8, h)) * (0.08 + 0.08 * seed);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp((110.0 + seed * 85.0) / max(dist, 2.0), 4.0, 42.0);
        }
      `,
      fragmentShader: `
        uniform float daylight, flash, immersed;
        varying float alpha;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float soft = exp(-dot(q, q) * 2.4);
          vec3 col = mix(vec3(0.16, 0.24, 0.34), vec3(0.68, 0.78, 0.85), daylight) + vec3(0.32, 0.44, 0.62) * flash;
          gl_FragColor = vec4(col, alpha * soft * (1.0 - immersed));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }));
    this.mist.frustumCulled = false;
    this.mist.renderOrder = 4;
    this.mist.visible = false;

    this.uniforms = shared;
    scene.add(this.field, this.mist);
  }

  update() {
    const above = this.uniforms.immersed.value < 0.98;
    this.field.visible = this.uniforms.rain.value > 0.035 && above;
    this.mist.visible = above && (this.uniforms.rain.value > 0.12 || this.uniforms.seaState.value > 0.55);
  }
}
