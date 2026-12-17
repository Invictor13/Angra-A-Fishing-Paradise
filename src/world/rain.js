import { BufferGeometry, DoubleSide, Float32BufferAttribute, LineSegments, Mesh, ShaderMaterial } from 'three';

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
      uniforms: { ...shared, seaLevel: shared.seaLevel ?? { value: seaLevel } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float time, cloudDrift, rain, gust;
        uniform float seaLevel;
        attribute float end;
        attribute float weight;
        varying float visibility;
        void main() {
          vec3 scale = vec3(24.0, 15.5, 24.0);
          vec2 windDir = vec2(-0.934, 0.357);
          vec3 drift = vec3(windDir.x * cloudDrift * 0.045, -time * (0.72 + weight * 0.31), windDir.y * cloudDrift * 0.045);
          vec3 local = (fract(position + drift - cameraPosition / scale + 0.5) - 0.5) * scale;
          float slant = 0.04 + 0.14 * rain + 0.14 * gust;
          vec3 p = cameraPosition + local + end * vec3(windDir.x * slant, -0.38, windDir.y * slant) * (0.68 + weight * 0.74);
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

    // Volumetric drifting smoke/fog banks & low storm scud for Neblina and all rain levels (Garoa, Chuva, Temporal).
    const puffCount = 256;
    const mistPos = [];
    const mistCorner = [];
    const mistSeed = [];
    const mistIndex = [];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 1; i <= puffCount; i++) {
      const px = fract(i * 0.75487766 + Math.sin(i * 1.3) * 0.06);
      const py = fract(i * 0.56984029 + Math.cos(i * 0.9) * 0.08);
      const pz = fract(i * 0.43172185 + Math.sin(i * 2.1) * 0.07);
      const sA = fract(Math.sin(i * 91.7) * 412.3);
      const sB = fract(Math.cos(i * 47.3) * 289.1);
      const layer = i <= 112 ? 0 : i <= 208 ? 1 : 2;
      const base = (i - 1) * 4;
      for (const [cx, cy] of corners) {
        mistPos.push(px, py, pz);
        mistCorner.push(cx, cy);
        mistSeed.push(sA, sB, layer);
      }
      mistIndex.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const mistGeo = new BufferGeometry();
    mistGeo.setAttribute('position', new Float32BufferAttribute(mistPos, 3));
    mistGeo.setAttribute('corner', new Float32BufferAttribute(mistCorner, 2));
    mistGeo.setAttribute('seed', new Float32BufferAttribute(mistSeed, 3));
    mistGeo.setIndex(mistIndex);
    this.mist = new Mesh(mistGeo, new ShaderMaterial({
      uniforms: { ...shared, seaLevel: shared.seaLevel ?? { value: seaLevel } },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `
        uniform float time, cloudDrift, seaState, rain, mist, seaLevel;
        attribute vec2 corner;
        attribute vec3 seed;
        varying vec2 vCorner;
        varying vec3 vSeed;
        varying vec3 vViewDir;
        varying float vAlpha;
        varying float vWorldY;
        varying float vHeightAboveSea;
        void main() {
          vec2 boxXZ = vec2(92.0, 92.0);
          vec2 windDir = vec2(-0.934, 0.357);
          vec2 driftXZ = windDir * (cloudDrift * (1.95 / 92.0));
          vec2 localXZ = (fract(position.xz + driftXZ - cameraPosition.xz / boxXZ + 0.5) - 0.5) * boxXZ;

          float layer = seed.z;
          float isMid = step(0.5, layer) * (1.0 - step(1.5, layer));
          float isScud = step(1.5, layer);
          float hMin = layer < 0.5 ? 0.35 : (layer < 1.5 ? 2.8 : 9.5);
          float hSpan = layer < 0.5 ? 4.4 : (layer < 1.5 ? 7.6 : 11.5);
          float bob = sin(time * (0.24 + seed.x * 0.20) + seed.y * 6.2831) * (0.28 * (1.0 - rain * 0.6));
          float centerY = seaLevel + hMin + position.y * hSpan + bob;
          vec3 center = vec3(cameraPosition.x + localXZ.x, centerY, cameraPosition.z + localXZ.y);

          float width = layer < 0.5 ? (10.0 + seed.x * 5.5) : (layer < 1.5 ? (13.0 + seed.x * 6.5) : (18.0 + seed.x * 8.5));
          float height = layer < 0.5 ? (4.5 + seed.y * 2.5) : (layer < 1.5 ? (6.0 + seed.y * 3.2) : (7.5 + seed.y * 4.0));
          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 worldPos = center + camRight * (corner.x * width * 0.5) + camUp * (corner.y * height * 0.5);

          vec3 toCam = worldPos - cameraPosition;
          float dist = length(toCam);
          float edgeDist = length(localXZ);

          float fogFactor = smoothstep(0.10, 0.95, mist);
          float rainFactor = smoothstep(0.08, 0.95, rain);
          float sprayFactor = smoothstep(0.65, 1.0, seaState) * 0.45 * (1.0 - step(0.5, layer));
          float lowMidDensity = clamp(max(max(fogFactor * 1.0, rainFactor * 0.92 + fogFactor * 0.36), sprayFactor), 0.0, 1.0);
          float scudDensity = clamp(max(rainFactor * 0.95 + smoothstep(0.25, 0.95, mist) * 0.32, fogFactor * 0.68), 0.0, 1.0);
          float weatherDensity = mix(lowMidDensity, scudDensity, isScud);
          float layerWeight = mix(mix(1.0, 0.88, isMid), 1.05, isScud);

          float nearFade = smoothstep(2.8, 9.0, dist);
          float farFade = 1.0 - smoothstep(30.0, 44.5, edgeDist);
          vAlpha = weatherDensity * layerWeight * nearFade * farFade * (0.21 + 0.11 * seed.x);
          vCorner = corner;
          vSeed = seed;
          vViewDir = toCam / max(0.001, dist);
          vWorldY = worldPos.y;
          vHeightAboveSea = worldPos.y - seaLevel;
          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D turbulence;
        uniform vec3 sun;
        uniform float cloudDrift, daylight, twilight, rain, flash, immersed, seaLevel;
        varying vec2 vCorner;
        varying vec3 vSeed;
        varying vec3 vViewDir;
        varying float vAlpha;
        varying float vWorldY;
        varying float vHeightAboveSea;
        void main() {
          float r2 = dot(vCorner, vCorner);
          if (r2 > 1.0 || vAlpha <= 0.002) discard;
          float r = sqrt(r2);
          float radial = exp(-r2 * 1.65) * (1.0 - smoothstep(0.22, 1.0, r));

          float angle = vSeed.y * 6.283185 + cloudDrift * (0.014 + 0.010 * vSeed.x) * (vSeed.x > 0.5 ? 1.0 : -1.0);
          float ca = cos(angle), sa = sin(angle);
          vec2 ruv = mat2(ca, -sa, sa, ca) * (vCorner * 0.36) + vec2(vSeed.x, vSeed.y);
          vec2 scroll = vec2(-0.934, 0.357) * (cloudDrift * 0.012);
          float n1 = texture2D(turbulence, ruv + scroll).r;
          float n2 = texture2D(turbulence, ruv * 2.15 + scroll * 1.65).r;
          float wisp = smoothstep(0.16, 0.78, 0.58 * n1 + 0.42 * n2);

          float seaSoft = smoothstep(seaLevel - 0.35, seaLevel + 0.95, vWorldY);
          float alpha = vAlpha * radial * wisp * seaSoft * (1.0 - immersed);
          if (alpha <= 0.002) discard;

          vec3 dayFog = mix(vec3(0.39, 0.45, 0.49), vec3(0.18, 0.22, 0.28), smoothstep(0.12, 0.95, rain));
          vec3 nightFog = vec3(0.028, 0.042, 0.072);
          vec3 col = mix(nightFog, dayFog, daylight);
          col *= mix(1.0, 0.68, smoothstep(8.0, 18.0, vHeightAboveSea) * smoothstep(0.20, 1.0, rain));
          col = mix(col, vec3(0.44, 0.34, 0.32), twilight * 0.36 * (1.0 - rain * 0.78));

          float sd = max(0.0, dot(vViewDir, sun));
          float scatter = sd * sd * sd * (1.0 - rain * 0.75) * daylight;
          col += vec3(0.12, 0.11, 0.09) * scatter;
          col += vec3(0.28, 0.40, 0.58) * flash * (0.65 + 0.35 * smoothstep(0.0, 6.0, vHeightAboveSea));

          gl_FragColor = vec4(col, alpha);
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
    this.mist.visible = above && (
      this.uniforms.mist.value > 0.10
      || this.uniforms.rain.value > 0.05
      || this.uniforms.seaState.value > 0.65
    );
  }
}
