import { BufferGeometry, Float32BufferAttribute, LineSegments, ShaderMaterial } from 'three';

export class Rain {
  constructor(scene, seaLevel, shared) {
    const positions = [];
    const ends = [];
    const weights = [];
    const fract = value => value - Math.floor(value);
    for (let i = 1; i <= 1290; i++) {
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
          vec3 scale = vec3(21.0, 14.5, 21.0);
          vec3 drift = time * vec3(0.09, -(0.69 + weight * 0.29), -0.018);
          drift.x+=gust*.029;
          vec3 local = (fract(position + drift - cameraPosition / scale + 0.5) - 0.5) * scale;
          vec3 p = cameraPosition + local + end * vec3(0.05+.13*gust, -0.35, -0.019) * (0.68 + weight * 0.74);
          float distanceToCamera = length(local);
          visibility = smoothstep(0.40, 2.0, distanceToCamera) * (1.0 - smoothstep(6.0, 10.0, distanceToCamera));
          visibility *= smoothstep(seaLevel + 0.01, seaLevel + 0.25, p.y);
          visibility *= mix(0.85, 0.24, end) * (0.56 + weight * 0.62);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float rain;
        uniform float daylight;
        uniform float immersed;
        varying float visibility;
        void main() {
          vec3 color = mix(vec3(0.28, 0.43, 0.59), vec3(0.76, 0.86, 0.92), daylight);
          gl_FragColor = vec4(color, visibility * rain * (1.0 - immersed) * 0.48);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.field = new LineSegments(geometry, material);
    this.field.frustumCulled = false;
    this.field.renderOrder = 5;
    this.field.visible = false;
    this.uniforms = shared;
    scene.add(this.field);
  }

  update() {
    this.field.visible = this.uniforms.rain.value > 0.035 && this.uniforms.immersed.value < 0.98;
  }
}
