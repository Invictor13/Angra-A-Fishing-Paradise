import { waterColumn, waterline } from './water-column.js';
import {
  DataTexture, Data3DTexture, RedFormat, RGBAFormat,
  RepeatWrapping, LinearFilter, LinearMipmapLinearFilter,
  BackSide, Mesh, ShaderMaterial, SphereGeometry,
} from 'three';

function hash3(x, y, z, period, salt = 0) {
  const wx = ((x % period) + period) % period;
  const wy = ((y % period) + period) % period;
  const wz = ((z % period) + period) % period;
  let h = (Math.imul(wx, 374761393) + Math.imul(wy, 668265263) + Math.imul(wz, 2147483647) + Math.imul(salt, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function valueNoise3D(u, v, w, period, salt) {
  const x = u * period, y = v * period, z = w * period;
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const sz = fz * fz * (3 - 2 * fz);
  const n000 = hash3(ix, iy, iz, period, salt);
  const n100 = hash3(ix + 1, iy, iz, period, salt);
  const n010 = hash3(ix, iy + 1, iz, period, salt);
  const n110 = hash3(ix + 1, iy + 1, iz, period, salt);
  const n001 = hash3(ix, iy, iz + 1, period, salt);
  const n101 = hash3(ix + 1, iy, iz + 1, period, salt);
  const n011 = hash3(ix, iy + 1, iz + 1, period, salt);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, period, salt);
  const nx00 = n000 + (n100 - n000) * sx;
  const nx10 = n010 + (n110 - n010) * sx;
  const nx01 = n001 + (n101 - n001) * sx;
  const nx11 = n011 + (n111 - n011) * sx;
  const nxy0 = nx00 + (nx10 - nx00) * sy;
  const nxy1 = nx01 + (nx11 - nx01) * sy;
  return nxy0 + (nxy1 - nxy0) * sz;
}

function worley3D(u, v, w, period, salt) {
  const x = u * period, y = v * period, z = w * period;
  const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
  let minDist = 4;
  for (let dz = -1; dz <= 1; dz++) {
    const nz = cz + dz;
    for (let dy = -1; dy <= 1; dy++) {
      const ny = cy + dy;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const px = nx + hash3(nx, ny, nz, period, salt);
        const py = ny + hash3(nx, ny, nz, period, salt + 17);
        const pz = nz + hash3(nx, ny, nz, period, salt + 53);
        const ddx = px - x, ddy = py - y, ddz = pz - z;
        const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
        if (d2 < minDist) minDist = d2;
      }
    }
  }
  return Math.max(0, 1 - Math.sqrt(minDist));
}

function remap(v, lo, hi, nLo, nHi) {
  return nLo + ((v - lo) / (hi - lo)) * (nHi - nLo);
}

// Seamless 3D Perlin-Worley cloud volume for volumetric raymarching.
function cloudVolumeTexture() {
  const size = 48;
  const data = new Uint8Array(size * size * size * 4);
  let idx = 0;
  for (let z = 0; z < size; z++) {
    const w = z / size;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const p =
          0.55 * valueNoise3D(u, v, w, 4, 1) +
          0.30 * valueNoise3D(u, v, w, 8, 2) +
          0.15 * valueNoise3D(u, v, w, 16, 3);
        const w1 = worley3D(u, v, w, 4, 11);
        const w2 = worley3D(u, v, w, 8, 23);
        const w3 = worley3D(u, v, w, 16, 37);
        const worleyFbm = 0.625 * w1 + 0.25 * w2 + 0.125 * w3;
        const perlinWorley = Math.min(1, Math.max(0, remap(p, (1 - worleyFbm) * 0.62, 1, 0, 1)));
        const detailFbm = Math.min(1, Math.max(0, 0.65 * w2 + 0.35 * w3));
        const anvil = Math.min(1, Math.max(0, 0.6 * w1 + 0.4 * p));

        data[idx++] = Math.round(perlinWorley * 255);
        data[idx++] = Math.round(detailFbm * 255);
        data[idx++] = Math.round(anvil * 255);
        data[idx++] = Math.round(p * 255);
      }
    }
  }
  const texture = new Data3DTexture(data, size, size, size);
  texture.format = RGBAFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

// Seamless 2D turbulence shared by weather coverage, ocean foam, reflections and shadows.
function cloudTexture() {
  const size = 256, data = new Uint8Array(size * size);
  const field = new Float32Array(data.length);
  for (let n = 8, amp = 0.55; n <= 256; n *= 2, amp *= 0.52) {
    const lattice = Float32Array.from({ length: n * n }, () => Math.random() - 0.5);
    for (let y = 0; y < size; y++) {
      const v = y * n / size, j = Math.floor(v), v0 = j * n, v1 = ((j + 1) % n) * n;
      const fy = (v - j) ** 2 * (3 - 2 * (v - j));
      for (let x = 0; x < size; x++) {
        const u = x * n / size, i = Math.floor(u), k = (i + 1) % n;
        const fx = (u - i) ** 2 * (3 - 2 * (u - i));
        const a = lattice[v0 + i] * (1 - fx) + lattice[v0 + k] * fx;
        const b = lattice[v1 + i] * (1 - fx) + lattice[v1 + k] * fx;
        field[y * size + x] += amp * (a + (b - a) * fy);
      }
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = Math.min(255, Math.max(0, 128 + field[i] * 345));
  const texture = new DataTexture(data, size, size, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// One weather field in world metres for the sky, water and exposed terrain.
export const cloudField = `
  float cloudCoverageAt(vec2 xz, float rainDeck) {
    vec2 uv=(xz+cloudDrift*vec2(17.,-6.5))*.000115+vec2(.37,.19);
    // Explicit LOD avoids blurry mip selection from adjacent jittered rays.
    float lod=1.25+2.65*smoothstep(1700.,6500.,length(xz-cameraPosition.xz));
    float cells=textureLod(turbulence,uv,lod).r;
    float belt=textureLod(turbulence,uv*.34+vec2(.31,.57),max(.5,lod-1.5)).r;
    float weatherMap=.76*cells+.24*belt;
    float threshold=mix(.79,.12,smoothstep(0.,1.,cover));
    float cov=smoothstep(threshold-.11,threshold+.21,weatherMap);
    return mix(cov,.45+.55*smoothstep(.14,.82,weatherMap),rainDeck*.92);
  }
  float projectedCloud(vec3 origin,vec3 ray){
    float deck=smoothstep(.08,.26,rain);
    float storm=smoothstep(.55,1.,cover)*(.35+.65*rain);
    float altitude=mix(1340.,990.,max(storm,deck*.85))-origin.y;
    float b=60000.*max(.0,ray.y);
    float distanceToLayer=sqrt(b*b+altitude*(120000.+altitude))-b;
    return cloudCoverageAt(origin.xz+ray.xz*distanceToLayer,deck);
  }
`;

export const atmosphereGLSL = `
  uniform float time;
  uniform sampler2D turbulence;
  uniform vec3 sun;
  uniform float daylight;
  uniform float twilight;
  uniform float flash, bearing, gust;
  uniform float rain, cover, mist, cloudDrift;

  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float cloudNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0)), f.x), f.y);
  }

  ${cloudField}

  float strikeGlow(vec3 ray) {
    return flash * pow(max(0.0, dot(ray, normalize(vec3(cos(bearing), 0.18, sin(bearing))))), 10.0);
  }

  vec3 skyGradient(vec3 ray) {
    float height = max(0.0, ray.y);
    float sunDot = dot(ray, sun);
    float towardsSun = max(0.0, sunDot);
    float antiSun = max(0.0, -sunDot);

    vec3 dayHorizon = vec3(0.46, 0.72, 0.89);
    vec3 dayZenith = vec3(0.033, 0.17, 0.53);
    vec3 nightHorizon = vec3(0.032, 0.058, 0.125);
    vec3 nightZenith = vec3(0.007, 0.014, 0.044);

    vec3 horizon = mix(nightHorizon, dayHorizon, daylight);
    vec3 zenith = mix(nightZenith, dayZenith, daylight);

    // Physical twilight: golden-amber Mie belt towards the sun, cool rose-violet opposite.
    vec3 goldenBelt = vec3(1.02, 0.44, 0.18);
    vec3 venusBelt = vec3(0.36, 0.26, 0.42);
    float warmFactor = pow(towardsSun, 2.4) * (1.0 - rain * 0.88);
    float coolFactor = pow(antiSun, 1.5) * (1.0 - rain * 0.75);
    horizon = mix(horizon, mix(vec3(0.55, 0.42, 0.48), goldenBelt, 0.35 + 0.65 * warmFactor), twilight * (1.0 - rain * 0.82) * 0.78);
    horizon += venusBelt * twilight * coolFactor * 0.22 * exp(-height * 4.5);
    zenith = mix(zenith, vec3(0.075, 0.13, 0.31), twilight * 0.48 * (1.0 - rain * 0.7));

    // Overcast & storm sky darkening (rich slate/indigo instead of flat muddy grey).
    vec3 stormHorizon = mix(vec3(0.025, 0.042, 0.072), vec3(0.24, 0.32, 0.39), daylight);
    vec3 stormZenith = mix(vec3(0.010, 0.020, 0.042), vec3(0.085, 0.130, 0.185), daylight);
    float overcast = max(smoothstep(0.35, 1.0, cover) * (0.38 + 0.62 * rain), smoothstep(0.08, 0.28, rain) * 0.88);
    horizon = mix(horizon, stormHorizon, overcast * 0.92);
    zenith = mix(zenith, stormZenith, overcast * 0.94);

    vec3 sky = mix(horizon, zenith, pow(height, 0.43));
    float belt = exp(-abs(height-.067)*19.)*twilight*(1.-rain);
    sky += belt*mix(vec3(.11,.024,.08),vec3(.55,.17,.032),warmFactor);

    // Solar Mie aureole.
    float mie = pow(towardsSun, 10.0) * 0.38 + pow(towardsSun, 48.0) * 0.65;
    vec3 mieTint = mix(vec3(0.85, 0.78, 0.64), vec3(1.05, 0.48, 0.20), twilight);
    sky += mieTint * mie * max(daylight, twilight * 0.82) * (1.0 - rain * 0.85) * (1.0 - overcast * 0.6);

    // Coastal mist blending cleanly across the horizon without washing out the sky.
    vec3 mistColor = mix(vec3(0.022, 0.036, 0.062), vec3(0.27, 0.33, 0.38), daylight);
    mistColor = mix(mistColor, vec3(0.46, 0.38, 0.35), twilight * 0.40 * (1.0 - rain));
    float mistBand = mist * (0.14 + 0.56 * exp(-height * 4.8)) * (1.0 - 0.45 * rain);
    sky = mix(sky, mistColor, clamp(mistBand, 0.0, 0.85));

    // Atmospheric lightning scatter.
    sky += vec3(0.54, 0.74, 1.0) * (flash * 0.16 + strikeGlow(ray) * 1.45);
    return sky;
  }
`;

const cloudGLSL = `
  uniform highp sampler3D cloudVolume;

  float ign(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }

  float hg(float cosTheta, float g) {
    float g2 = g * g;
    return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(0.001, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
  }

  vec2 intersectShell(float camR, float mu, float radius) {
    float b = camR * mu;
    float c = camR * camR - radius * radius;
    float disc = b * b - c;
    if (disc < 0.0) return vec2(-1.0);
    float s = sqrt(disc);
    return vec2(-b - s, -b + s);
  }

  uniform int skySteps;

  float sampleCloudShape(vec3 pos, float hNorm, float storm, float rainDeck, out float heightMask, out float cov) {
    pos.xz += cameraPosition.xz;
    cov = cloudCoverageAt(pos.xz, rainDeck);
    if (cov <= 0.005) { heightMask = 0.0; return 0.0; }

    float baseCurve = smoothstep(0.0, mix(0.16, 0.12, max(storm, rainDeck)), hNorm);
    float topSoft = mix(.56,.97,max(max(storm,rainDeck),cov*cov));
    float topCurve = 1.0 - smoothstep(mix(0.34, 0.54, max(storm, rainDeck)), topSoft, hNorm);
    heightMask = baseCurve * topCurve;
    if (heightMask <= 0.002) return 0.0;

    vec3 windShift = vec3(cloudDrift * 17.0 + hNorm * 75.0, 0.0, -cloudDrift * 6.5 - hNorm * 28.0);
    vec3 uvw = (pos + windShift) * 0.00036;
    vec4 vol = texture(cloudVolume, uvw);
    float anvil = mix(vol.r, vol.b, storm * smoothstep(0.55, 0.95, hNorm));
    float anvilSub = mix(0.48, 0.42, rainDeck);
    return clamp(cov * heightMask * 1.42 - (1.0 - anvil) * anvilSub, 0.0, 1.0);
  }

  float sampleCloudShadow(vec3 pos, float hNorm, float storm, float rainDeck) {
    float hm, cov;
    float baseDensity = sampleCloudShape(pos, hNorm, storm, rainDeck, hm, cov);
    return baseDensity * mix(0.0024, 0.0044, max(storm, rainDeck * 0.85));
  }

  vec3 paintSky(vec3 ray) {
    vec3 bg = skyGradient(ray);
    float height = max(0.0, ray.y);

    // Sun disk, moon and stars (naturally occluded later by cloud transmittance).
    vec3 celestialBg = bg;
    float sunDot = dot(ray, sun);
    float sunDisk = smoothstep(0.99945, 0.99978, sunDot) * (1.0 - rain * 0.95);
    celestialBg += vec3(3.4, 2.55, 1.65) * sunDisk;

    vec3 moon = -sun;
    float moonDot = max(0.0, dot(ray, moon));
    celestialBg += vec3(0.18, 0.32, 0.56) * pow(moonDot, 85.0) * (1.0 - daylight) * (1.0 - rain * 0.9);
    celestialBg += vec3(0.86, 0.92, 1.08) * smoothstep(0.99955, 0.99978, moonDot) * (1.0 - daylight) * (1.0 - rain * 0.85);

    vec2 starCell = vec2(atan(ray.z, ray.x) * 127.0, ray.y * 161.0);
    float starRand = hash21(floor(starCell));
    float starMask = step(0.968, starRand);
    float starShape = 1.0 - smoothstep(0.015, 0.125, length(fract(starCell) - 0.5));
    vec3 starTint = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.88, 0.72), fract(starRand * 31.7));
    celestialBg += starTint * starMask * starShape * (1.0 - smoothstep(0.04, 0.32, daylight)) * (1.0 - rain) * smoothstep(0.015, 0.38, height);

    vec3 color = celestialBg;
    float rainDeck = smoothstep(0.08, 0.26, rain);
    float storm = smoothstep(0.55, 1.0, cover) * (0.35 + 0.65 * rain);
    float transmittance = 1.0;

    // Soften direct sun disc when full overcast rain deck is active.
    if (rainDeck > 0.01) {
      color = mix(color, bg, rainDeck * 0.95 * smoothstep(0.999, 0.9997, sunDot));
    }

    if (height > 0.005) {
      // Continuous textured upper overcast deck during Garoa/Chuva/Temporal so blue sky never shows through,
      // while foreground 3D volumetric storm lobes sculpt deep dark bellies and lighter silver troughs on top.
      if (rainDeck > 0.01) {
        vec2 deckUv = ray.xz / (height + 0.19) * 0.34 + vec2(cloudDrift * 0.0045, -cloudDrift * 0.00172);
        float d1 = texture2D(turbulence, deckUv).r;
        float d2 = texture2D(turbulence, deckUv * 2.4 + vec2(0.27, -0.18)).r;
        float deckTex = 0.65 * d1 + 0.35 * d2;
        vec3 deckLight = mix(vec3(0.045, 0.068, 0.115), vec3(0.42, 0.50, 0.57), daylight);
        deckLight = mix(deckLight, deckLight * 0.34, smoothstep(0.20, 1.0, rain));
        vec3 deckCol = deckLight * (0.72 + 0.56 * deckTex);
        deckCol += vec3(0.50, 0.68, 0.95) * (flash * 0.14 + strikeGlow(ray) * 0.9);
        float deckFade = smoothstep(0.005, 0.06, height);
        color = mix(color, deckCol, rainDeck * deckFade);
      }

      // Subtle isotropic high-altitude cirrus wisps on clear/breezy skies (zero directional streaks).
      if (cover < 0.68 && rainDeck < 0.1) {
        vec2 cUv = ray.xz / (height + 0.24) * 0.42 + vec2(cloudDrift * 0.0025, -cloudDrift * 0.0012);
        float c1 = texture2D(turbulence, cUv).r;
        float threads = texture2D(turbulence,cUv*vec2(.67,3.8)+.21*c1).r;
        float cirrus = smoothstep(.54,.84,.58*c1+.42*threads) * (1.0 - cover * 1.35);
        vec3 cirrusTint = mix(vec3(0.22, 0.32, 0.52), vec3(1.05, 1.08, 1.12), daylight);
        cirrusTint = mix(cirrusTint, vec3(1.25, 0.62, 0.36), twilight * (1.0 - rain));
        color = mix(color, cirrusTint, clamp(cirrus, 0.0, 0.30) * smoothstep(0.01, 0.18, height));
      }

      // Volumetric curved atmospheric shell raymarching.
      const float R_EARTH = 60000.0;
      float hBase = mix(950.0, 420.0, max(storm, max(rainDeck * 0.88, mist * 0.45)));
      float hTop = mix(2250.0, 3250.0, max(storm, rainDeck * 0.7));
      float thickness = hTop - hBase;
      vec2 hitBase = intersectShell(R_EARTH, ray.y, R_EARTH + hBase);
      vec2 hitTop = intersectShell(R_EARTH, ray.y, R_EARTH + hTop);
      float tStart = max(0.0, hitBase.y);
      float tEnd = min(hitTop.y, tStart + 12000.0);

      if (tEnd > tStart) {
        int steps = skySteps;
        float marchLen = tEnd - tStart;
        float dt = marchLen / float(steps);
        float jitter = mix(.5,ign(gl_FragCoord.xy),mix(.87,.44,smoothstep(.12,.54,height)));
        float t = tStart + dt * jitter;

        float cosTheta = dot(ray, sun);
        float phase = mix(hg(cosTheta, 0.72), hg(cosTheta, -0.24), 0.32);
        vec3 sunDir = normalize(vec3(sun.x, max(0.07, sun.y), sun.z));
        vec3 strikeDir = normalize(vec3(cos(bearing), 0.22, sin(bearing)));
        float strikeAlign = pow(max(0.0, dot(ray, strikeDir)), 3.0);

        // Lighting palette.
        vec3 directLight = mix(vec3(0.14, 0.21, 0.36), vec3(1.55, 1.52, 1.46), daylight);
        directLight = mix(directLight, vec3(1.65, 0.68, 0.29), twilight * (1.0 - rain * 0.85));
        directLight *= (1.0 - 0.52 * rain);

        vec3 skyAmbient = mix(vec3(0.024, 0.038, 0.075), vec3(0.56, 0.73, 0.90), daylight);
        skyAmbient = mix(skyAmbient, vec3(0.45, 0.32, 0.44), twilight * 0.55 * (1.0 - rain));
        skyAmbient *= (1.0 - 0.38 * storm);

        vec3 seaBounce = mix(vec3(0.012, 0.020, 0.042), vec3(0.18, 0.32, 0.38), daylight);
        seaBounce = mix(seaBounce, vec3(0.32, 0.18, 0.16), twilight * 0.5 * (1.0 - rain));
        seaBounce *= (1.0 - 0.62 * rainDeck);

        vec3 accum = vec3(0.0);
        for (int i = 0; i < steps; i++) {
          vec3 pos = vec3(0.0, R_EARTH, 0.0) + ray * t;
          float alt = length(pos) - R_EARTH;
          float hNorm = clamp((alt - hBase) / thickness, 0.0, 1.0);
          float hm, cov;
          float baseDensity = sampleCloudShape(pos, hNorm, storm, rainDeck, hm, cov);

          if (baseDensity > 0.004) {
            vec3 windShift = vec3(cloudDrift * 17.0 + hNorm * 75.0, 0.0, -cloudDrift * 6.5 - hNorm * 28.0);
            float detail = texture(cloudVolume, (pos + vec3(cameraPosition.x,0.,cameraPosition.z) + windShift * 1.12) * 0.00125).g;
            float erode = mix(0.32, 0.25, max(rainDeck, storm)) * (1.0 - 0.55 * hNorm);
            float d = max(0.0, baseDensity - (1.0 - detail) * erode) * mix(0.0024, 0.0044, max(storm, rainDeck * 0.85));

            if (d > 0.0002) {
              // Fast 2-tap directional sun shadow marching.
              float lightDepth = 0.0;
              lightDepth += sampleCloudShadow(pos + sunDir * 110.0, clamp((length(pos + sunDir * 110.0) - R_EARTH - hBase) / thickness, 0.0, 1.0), storm, rainDeck) * 140.0;
              lightDepth += sampleCloudShadow(pos + sunDir * 360.0, clamp((length(pos + sunDir * 360.0) - R_EARTH - hBase) / thickness, 0.0, 1.0), storm, rainDeck) * 320.0;
              float beer = exp(-lightDepth * mix(1.57, 1.35, max(storm, rainDeck * 0.75)));
              float powder = 1.0 - exp(-d * 480.0);
              float directEnergy = mix(beer, beer * powder * 1.9, 0.52);
              float silver = pow(max(.0,cosTheta),12.)*beer*(1.-powder);
              directEnergy += .48*silver + .12*sqrt(beer)*(1.-rainDeck);

              vec3 ambient = mix(seaBounce, skyAmbient, 0.18 + 0.82 * sqrt(hNorm));
              vec3 sampleLight = ambient * (0.62 + 0.38 * beer) + directLight * directEnergy * (0.42 + 1.55 * phase);
              if (rainDeck > 0.01) {
                // Darken thick storm bellies relative to lighter upper overcast troughs for crisp 3D relief.
                sampleLight *= mix(1.0, 0.38 + 0.72 * beer, rainDeck);
              }

              if (flash > 0.005) {
                float internalScatter = (0.35 + 0.95 * (1.0 - beer)) * (0.25 + 1.35 * strikeAlign);
                sampleLight += vec3(0.58, 0.78, 1.05) * flash * internalScatter * 2.2;
              }

              float stepTrans = exp(-d * dt);
              vec3 integ = sampleLight * (1.0 - stepTrans);
              accum += transmittance * integ;
              transmittance *= stepTrans;
              if (transmittance < 0.025) break;
            }
          }
          t += dt;
        }

        // Smooth aerial perspective fading distant clouds cleanly into the horizon sky.
        float cloudAlpha = 1.0 - transmittance;
        float horizonFade = smoothstep(0.005, mix(0.19, 0.075, max(storm, rainDeck)), height);
        float mistFade = 1.0 - mist * 0.24 * (1.0 - rainDeck) * (1.0 - smoothstep(0.02, 0.35, height));
        float blend = clamp(cloudAlpha * horizonFade * mistFade, 0.0, 1.0);

        vec3 cloudFinal = accum / max(0.001, cloudAlpha);
        float aerial = (1.-smoothstep(.04,.42,height))*(1.-rainDeck)*.42;
        cloudFinal = mix(cloudFinal, bg, max(aerial,(1.0 - horizonFade) * 0.55));
        color = mix(color, cloudFinal, blend);

        // Soft distant rain virga veil beneath heavy rain cores (no hard blocks).
        if (rain > 0.25) {
          float rainStrength = smoothstep(0.25, 1.0, rain);
          float virgaBand = (1.0 - smoothstep(0.015, 0.24, height)) * smoothstep(0.0, 0.025, height);
          float virgaWave = 0.65 + 0.35 * texture2D(turbulence, vec2(atan(ray.z, ray.x) * 1.4 + cloudDrift * 0.004, height * 0.4)).r;
          vec3 virgaCol = mix(vec3(0.032, 0.048, 0.078), vec3(0.20, 0.26, 0.33), daylight);
          color = mix(color, virgaCol, rainStrength * virgaBand * virgaWave * 0.55);
        }
      }
    }

    // Branching lightning bolt in storm direction.
    if (flash > 0.007 && height > 0.0 && height < 0.55) {
      float glow = strikeGlow(ray);
      float x = dot(ray.xz, vec2(-sin(bearing), cos(bearing)));
      float k = height * 32.0 + bearing * 57.0;
      float crack = 0.0;
      for (int j = 0; j < 3; j++) {
        float tj = k * pow(3.0, float(j));
        vec2 id = vec2(floor(tj), bearing);
        crack += (mix(hash21(id), hash21(id + vec2(1.0, 0.0)), fract(tj)) - 0.5) * (0.065 / pow(2.45, float(j)));
      }
      float path = x + crack + height * 0.115;
      float fork = abs(path + (0.29 - height) * 0.56 + crack * 0.51);
      float twig = abs(path - (0.19 - height) * 0.81 + crack * 0.77);
      float branches = exp(-fork * 460.0) * smoothstep(0.07, 0.27, height) * step(height, 0.29)
                     + exp(-twig * 540.0) * smoothstep(0.02, 0.18, height) * step(height, 0.19);
      float bolt = exp(-abs(path) * 420.0) + 0.11 * exp(-abs(path) * 47.0) + 0.48 * branches;
      color += vec3(0.68, 0.82, 1.0) * glow * bolt * 16.0 * (1.0 - smoothstep(0.29, 0.49, height));
    }
    return color;
  }
`;

export function createSky(far, uniforms) {
  uniforms.skySteps ??= {value:12};
  uniforms.turbulence = { value: cloudTexture() };
  uniforms.cloudVolume = { value: cloudVolumeTexture() };
  const dome = new Mesh(new SphereGeometry(far * 0.88, 36, 20), new ShaderMaterial({
    uniforms,
    side: BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 direction;
      varying vec3 waterClip;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        waterClip = gl_Position.xyw;
      }
    `,
    fragmentShader: `
      varying vec3 direction;
      varying vec3 waterClip;
      ${waterline}
      uniform float diveDepth;
      ${waterColumn}
      uniform float immersed;
      ${atmosphereGLSL}
      ${cloudGLSL}
      void main() {
        vec3 dir = normalize(direction);
        vec3 waterFog = openWater(dir, diveDepth, shaftAxis(sun), daylight, rain);
        if (immersed > 0.001) waterFog += shallowRays(dir, shaftAxis(sun), diveDepth, 14.0, time,
          daylight * smoothstep(0.01, 0.32, sun.y) * (1.0 - rain * 0.48 - cover * 0.43), -1.0);
        vec3 sky = immersed > 0.997 ? waterFog : paintSky(dir);
        gl_FragColor = vec4(mix(sky, waterFog, wetPixel(waterClip, immersed, time)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 1;
  return dome;
}
