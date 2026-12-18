import { waterColumn, waterline } from './water-column.js';
import { atmosphereGLSL } from './sky.js';
import { waveGLSL } from './waves.js';
import { wakeGLSL, boatWakeGLSL } from './wake.js';
import { boatWaterlineGLSL } from './boat-waterline.js';

export const surf = `
  float surfSet(float t) {
    return 0.72 + 0.34 * sin(t * 0.24 + sin(t * 0.11) * 1.3);
  }
  float surfAlong(vec2 pos, float t) {
    return sin(pos.x * 0.18 - pos.y * 0.14 + t * 0.16) * 0.58 + sin(pos.x * 0.37 + pos.y * 0.29 - t * 0.09) * 0.28;
  }
  // Always damp open-ocean Gerstner swell cleanly to 0 before the dry beach so no swell leaks onto sand.
  float coastalBlend(float d, float state) {
    return 1.0 - smoothstep(0.45, 3.0 + 2.8 * state, d);
  }
  float swashCurve(float s) {
    float up = pow(max(0.0001, smoothstep(0.0, 0.32, s)), 0.70);
    float down = 1.0 - pow(max(0.0001, smoothstep(0.32, 0.90, s)), 1.35);
    return s < 0.32 ? up : down;
  }
  float breakerPhase(vec2 pos, float d, float t, float state, float tide) {
    float dEff = max(0.0, d + tide * 3.0);
    float along = surfAlong(pos, t);
    float kShore = mix(0.56, 0.24, state);
    float cShore = mix(0.18, 0.34, state);
    float dWarp = dEff + 0.32 * sqrt(dEff);
    return dWarp * kShore + t * cShore + along * 0.105;
  }
  // Sculpted 3D coastal shoaling wall -> pitching breaking lip -> rolling whitewater bore -> calibrated beach swash.
  // Returns vec3(liftY, shorewardPitchXZ, breakWallStrength).
  vec3 breakerState(vec2 pos, float d, float t, float state, float gust, float tide) {
    float rough = state * state;
    float dEff = max(0.0, d + tide * 3.0);
    float setPulse = surfSet(t);
    float along = surfAlong(pos, t);
    float cShore = mix(0.18, 0.34, state);
    float cycle = fract(breakerPhase(pos, d, t, state, tide));

    // Steep front face (0.08->0.27), curved back (0.27->0.72), plus pre-wave trough draw-down (0.70->1.0).
    float rise = smoothstep(0.08, 0.27, cycle);
    float fall = 1.0 - smoothstep(0.27, 0.72, cycle);
    float crestShape = pow(max(0.0001, rise * fall), 0.72);
    float trough = smoothstep(0.70, 0.90, cycle) * (1.0 - smoothstep(0.90, 1.0, cycle));

    // Tall breaking wave stays offshore (shoalStart >= 0.48 m) and collapses into a low bore before reaching dry sand.
    float shoalStart = mix(0.48, 1.55, state);
    float shoalPeak = mix(1.15, 3.60, state);
    float shoalEnd = mix(2.40, 7.60, state) + max(0.0, -tide) * 2.5;
    float shoalEnv = smoothstep(shoalStart, shoalPeak, dEff) * (1.0 - smoothstep(shoalEnd * 0.56, shoalEnd, dEff));
    float waveAmp = (0.06 + 0.26 * state + 0.34 * rough + 0.14 * gust * state) * setPulse;
    float breakerY = waveAmp * shoalEnv * (crestShape * 1.24 - 0.36 * trough);

    // Shoreward horizontal crest pitch gives the breaking lip a forward-leaning curling silhouette.
    float pitchCurve = smoothstep(0.14, 0.28, cycle) * (1.0 - smoothstep(0.28, 0.48, cycle));
    float pitchPush = (0.04 + 0.24 * state + 0.32 * rough + 0.10 * gust * state) * setPulse * shoalEnv * pitchCurve;

    // Low turbulent whitewater bore step marching from the break line into the shallow surf zone.
    float boreZone = smoothstep(0.18, 0.55, dEff) * (1.0 - smoothstep(shoalPeak * 0.72, shoalPeak * 1.25, dEff));
    float boreStep = smoothstep(0.18, 0.30, cycle) * (1.0 - smoothstep(0.30, 0.62, cycle));
    float boreY = (0.015 + 0.055 * state + 0.020 * rough) * setPulse * boreZone * boreStep;

    // Calibrated beach swash (max ~0.09 m even in storms -> washes naturally on sand, never floods the stairs).
    float s = fract(t * cShore + along * 0.105);
    float swashReach = swashCurve(s) * setPulse * (0.014 + 0.042 * state + 0.026 * rough + 0.012 * gust * state);
    float swashZone = 1.0 - smoothstep(0.0, 1.15 + 1.85 * state, d);
    return vec3(breakerY + boreY + swashReach * swashZone, pitchPush, crestShape * shoalEnv * smoothstep(0.06, 0.48, state));
  }
  vec3 breakerState(vec2 pos, float d, float t, float state, float gust) {
    return breakerState(pos, d, t, state, gust, 0.0);
  }
  float breakerLift(vec2 pos, float d, float t, float state, float gust, float tide) {
    return breakerState(pos, d, t, state, gust, tide).x;
  }
  float breakerLift(vec2 pos, float d, float t, float state, float gust) {
    return breakerState(pos, d, t, state, gust, 0.0).x;
  }
`;

export const oceanVertex = `
  ${surf}
  uniform float gust;
  uniform float time;
  uniform float rain;
  uniform float tide;
  uniform sampler2D coastDistance;
  uniform vec4 coastBounds;
  varying vec3 world;
  varying vec3 waterClip;
  varying float vBreak;
  varying float vWaveH;
  varying float vWaveCrest;
  varying float vBreakFoam;
  varying float vBeachDist;
  varying float vShorePhase;
  varying vec2 vWaveSlope;
  varying vec2 vShoreDir;
  ${waveGLSL}
  ${wakeGLSL}
  ${boatWakeGLSL}
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    vec2 p0 = p.xz;
    float dist = length(p0 - cameraPosition.xz);
    float waveDetail = 1.0 - smoothstep(46.0, 160.0, dist);
    float sVal = seaStrength(p0, time, seaState);
    float beach = 8.0;
    float breakIntensity = 0.0;
    float shorePhase = 0.0;
    vec2 shoreward = vec2(0.0);

    vec2 uvShore = vec2(p0.x - coastBounds.x, coastBounds.y - p0.y) / coastBounds.zw;
    bool inCoast = min(uvShore.x, uvShore.y) > 0.0 && max(uvShore.x, uvShore.y) < 1.0;
    if (inCoast) {
      beach = texture2D(coastDistance, uvShore).r * 8.0;
      if (beach < 6.8) {
        float dX = texture2D(coastDistance, uvShore + vec2(0.006, 0.0)).r * 8.0 - beach;
        float dV = texture2D(coastDistance, uvShore + vec2(0.0, 0.006)).r * 8.0 - beach;
        vec2 grad = vec2(dX, -dV);
        float gl = length(grad);
        if (gl > 0.0002) shoreward = -grad / gl;
      }
    }

    float calmFactor = coastalBlend(beach, seaState);
    float shoreCalm = 1.0 - calmFactor;
    vec2 slope = vec2(0.0);
    float waveCrest = 0.5;
    float breakFoam = 0.0;
    vec3 gw = waveDetail > 0.001
      ? gerstnerWaves(p0, time, sVal * waveDetail, dist, shoreCalm, slope, waveCrest, breakFoam)
      : vec3(0.0);
    p.xz += gw.xz;
    float swell = gw.y * shoreCalm;
    slope *= shoreCalm;

    if (dist < 64.0) {
      vec4 wk = wakesAt(p.xz, time);
      p.y += swell + wk.x * waveDetail;
      slope += wk.yz * waveDetail;
    } else {
      p.y += swell;
    }
    if (dist < 85.0 && boatWakeBounds.w > 0.005) {
      vec3 bwk = boatWakeVertex(p.xz, time);
      p.y += bwk.x * waveDetail;
      slope += bwk.yz * waveDetail;
    }
    vWaveH = swell;

    if (inCoast) {
      shorePhase = breakerPhase(p0, beach, time, seaState, tide);
      vec3 brk = breakerState(p0, beach, time, seaState, gust, tide);
      p.y += brk.x;
      p.xz += shoreward * brk.y;
      breakIntensity = brk.z;

      if (beach < 7.6) {
        float eps = 0.16;
        float h1 = breakerLift(p0 + shoreward * eps, max(0.0, beach - eps), time, seaState, gust, tide);
        float shoreSlope = clamp((h1 - brk.x) / eps, -1.35, 1.35);
        slope = slope + shoreward * shoreSlope;
      }
    }

    world = p.xyz;
    vBreak = breakIntensity;
    vWaveCrest = mix(0.5, waveCrest, shoreCalm * waveDetail);
    vBreakFoam = breakFoam * shoreCalm * waveDetail;
    vBeachDist = beach;
    vShorePhase = shorePhase;
    vWaveSlope = slope;
    vShoreDir = shoreward;
    gl_Position = projectionMatrix * viewMatrix * p;
    waterClip = gl_Position.xyw;
  }
`;

export const oceanFragment = `
  ${waterline}
  varying vec3 waterClip;
  varying float vBreak;
  varying float vWaveH;
  varying float vWaveCrest;
  varying float vBreakFoam;
  varying float vBeachDist;
  varying float vShorePhase;
  varying vec2 vWaveSlope;
  varying vec2 vShoreDir;
  ${surf}
  uniform sampler2D oceanAtlas;
  uniform sampler2D bathymetry;
  uniform sampler2D islandBathymetry;
  uniform sampler2D mirrorMap;
  uniform mat4 mirrorVP;
  uniform float mirrorStrength, mirrorLevel;
  uniform float diveDepth;
  ${waterColumn}
  uniform float immersed;
  uniform sampler2D coastDepth;
  uniform sampler2D coastDistance;
  uniform vec4 coastBounds;
  uniform vec2 coastRange;
  uniform vec3 practiceLure;
  uniform vec2 schoolCenter;
  uniform vec4 wadePose;
  uniform float motor, tide, tideFlow;
  varying vec3 world;
  ${atmosphereGLSL}
  ${waveGLSL}
  ${wakeGLSL}
  ${boatWakeGLSL}
  ${boatWaterlineGLSL}

  float depthAt(vec2 uv) {
    vec2 size = vec2(textureSize(coastDepth, 0));
    vec2 coordinates = uv * size - 0.5;
    vec2 cell = (floor(coordinates) + 0.5) / size;
    vec2 f = fract(coordinates);
    vec2 texel = 1.0 / size;
    float a = mix(texture2D(coastDepth, cell).r, texture2D(coastDepth, cell + vec2(texel.x, 0.0)).r, f.x);
    float b = mix(texture2D(coastDepth, cell + vec2(0.0, texel.y)).r, texture2D(coastDepth, cell + texel).r, f.x);
    float ground = coastRange.x - mix(a, b, f.y) * coastRange.y;
    return world.y - ground;
  }

  vec3 rainRipples(vec2 p) {
    vec2 g = p * 2.1;
    vec2 id = floor(g);
    vec2 seed = vec2(hash21(id), hash21(id + 15.28));
    vec2 local = fract(g) - vec2(0.19) - seed * 0.62;
    float age = fract(time * (1.45 + seed.y * 0.5) + seed.x * 39.0);
    float radius = age * 0.37;
    float d = length(local);
    float ring = (1.0 - smoothstep(0.012, 0.058, abs(d - radius)))
      * (1.0 - age) * smoothstep(0.02, 0.20, age) * step(0.22, seed.y);
    float wave = sin((d - radius) * 52.0) * exp(-abs(d - radius) * 28.0) * (1.0 - age) * smoothstep(0.02, 0.16, age) * step(0.22, seed.y);
    vec2 dir = local / max(0.004, d);
    return vec3(dir * wave, ring);
  }

  // 7-octave dispersive domain-warped exp(sin - 1) analytical ocean wavelets.
  // Eliminates repeating carpet textures in calm seas, evolves organically with physical dispersion,
  // and attenuates sub-pixel octaves smoothly via Nyquist footprint AA so walking causes zero shimmer.
  vec3 oceanWavelets(vec2 pos, float t, float state, float pixelScale) {
    vec2 p = pos + waveOffset;
    vec2 grad = vec2(0.0);
    float heightSum = 0.0;
    float weightSum = 0.0;

    // Start aligned with prevailing wind (-0.934, 0.357), then spread organically across octaves.
    float freq = 0.92;
    float speed = 3.004 * (0.42 + 0.14 * state);
    float amp = mix(0.095, 0.178, state) + 0.028 * gust;
    float angle = 2.775;

    for (int i = 0; i < 7; i++) {
      float wavelength = 6.2831853 / freq;
      float aa = smoothstep(pixelScale * 1.55, pixelScale * 5.8, wavelength);
      if (aa < 0.004) break;

      vec2 dir = vec2(cos(angle), sin(angle));
      // Deep-water dispersion: shorter wavelets travel slower in phase but oscillate faster in frequency.
      float phase = dot(p, dir) * freq - t * speed + float(i) * 1.73;

      float s = sin(phase);
      float c = cos(phase);
      // Trochoidal sharpened crest exp(sin(x) - 1.0) in [0.135, 1.0], exact derivative w * cos(x)
      float w = exp(s - 1.0);
      float dw = w * c;

      // Calm water keeps smooth silky primary swells; rough water amplifies choppy high octaves.
      float octBoost = i >= 3 ? mix(0.56, 1.24, state) : 1.0;
      float effAmp = amp * octBoost * aa;

      grad += dir * (dw * effAmp * freq);
      heightSum += (w - 0.38) * effAmp;
      weightSum += effAmp;

      // Wave-riding domain warp: smaller ripples bend naturally across larger wave crests.
      p += dir * (-dw * (0.28 + 0.16 * state) / freq);

      freq *= 1.44;
      speed *= 1.2;
      amp *= mix(0.67, 0.74, state);
      // Irrational angular step biased around wind direction prevents grid alignment or tiling.
      angle += (i == 0 ? 0.56 : (i == 1 ? -1.04 : (i == 2 ? 0.82 : (i == 3 ? -1.18 : 0.91))));
    }

    float microCrest = weightSum > 0.0001
      ? clamp(heightSum / (weightSum * 0.52) * 0.5 + 0.5, 0.0, 1.0)
      : 0.5;
    return vec3(grad, microCrest);
  }

  void main() {
    if (insideHull(world)) discard;
    vec2 p = world.xz;
    vec3 ray = world - cameraPosition;
    float range = length(ray);
    vec3 view = -ray / max(0.0001, range);
    float absViewY = max(0.06, abs(view.y));
    float pixelScale = max(0.0005, (range / absViewY) * 0.00145);

    // 3D Gerstner + coastal breaker slope from vertex shader
    vec2 slope = vWaveSlope;
    float waveH = vWaveH;
    vec3 rainImpact = vec3(0.0);
    float wadeFoam = 0.0;

    if (wadePose.w > 0.01 && range < 24.0) {
      vec2 wOff = p - wadePose.xy;
      float wDist = length(wOff);
      if (wDist < 1.45) {
        float wRipple = sin(wDist * 22.0 - time * 9.5 + wadePose.z) * exp(-wDist * 3.0) * wadePose.w;
        slope += wOff / max(0.06, wDist) * wRipple * 0.09;
        wadeFoam = max(0.0, wRipple) * exp(-wDist * 4.2) * 0.42;
      }
    }

    if (rain > 0.08 && range < 20.0) {
      float falloff = rain * (1.0 - smoothstep(7.0, 20.0, range));
      rainImpact = rainRipples(p);
      slope += rainImpact.xy * 0.11 * falloff;
    }

    // Analytical dispersive ocean wavelets (zero carpet tiling, zero walking shimmer)
    vec3 wavelets = oceanWavelets(p, time, seaState, pixelScale);
    float grazingDamp = mix(0.62, 1.0, smoothstep(0.04, 0.30, absViewY));
    slope += wavelets.xy * grazingDamp;
    float microCrest = wavelets.z;

    vec2 windDir = vec2(-0.934, 0.357);
    vec2 windOrtho = vec2(-windDir.y, windDir.x);

    // Organic foam & current atlas samples (R=dense foam, G=lacy Voronoi web, B=micro bubbles, A=organic flow)
    vec2 foamDriftA = windDir * (time * 0.024 + cloudDrift * 0.0022);
    vec2 foamDriftB = windDir * (time * 0.038) - windOrtho * (time * 0.015);
    vec4 atlasA = texture2D(oceanAtlas, p * 0.085 + foamDriftA - wavelets.xy * 0.035);
    vec4 atlasB = texture2D(oceanAtlas, mat2(0.79, -0.61, 0.61, 0.79) * p * 0.21 + foamDriftB);
    float currentField = texture2D(oceanAtlas, p * 0.013 + vec2(0.17, 0.31)).a;

    // Curvilinear boat propeller wash & Kelvin V-wake
    float boatWakeFoam = 0.0;
    float boatWakeThick = 0.0;
    float boatWakeBubble = 0.0;
    if (range < 92.0 && boatWakeBounds.w > 0.005) {
      float wDist, wSignedLat, wAge, wStrength, wArc, wSpeed;
      vec2 wFwd, wSide;
      if (findBoatWake(p, time, wDist, wSignedLat, wAge, wStrength, wArc, wSpeed, wFwd, wSide)) {
        float wS = max(0.0, boatTravel - wArc);
        float wAhead = dot(p - boatTrail[0].xy, boatTrailMeta[0].xy);
        float sternMask = 1.0 - smoothstep(-0.08, 0.28, wAhead) * (1.0 - smoothstep(0.15, 0.75, wS));
        if (sternMask > 0.001) {
          float wFade = (1.0 - smoothstep(4.8, 8.8, wAge)) * exp(-wAge * 0.15) * sternMask;
          float wAmp = wStrength * wFade;
          float arcWrap = mod(wArc, 32.0);
          float sideSign = wSignedLat >= 0.0 ? 1.0 : -1.0;

          float coreW = 0.22 + 0.13 * sqrt(wS) + 0.27 * wAge;
          float coreNorm = wDist / max(coreW, 0.15);
          float coreEnv = exp(-coreNorm * coreNorm * 1.40);
          float swirlScale = 1.0 + wAge * 0.15;
          float flowScroll = time * (1.35 + 1.95 * wStrength) * exp(-wAge * 0.28);

          vec2 uvJet1 = vec2(wSignedLat / swirlScale * 0.85, (arcWrap + flowScroll) * 0.24);
          vec2 uvJet2 = vec2(wSignedLat / swirlScale * 1.95 + 0.37, (arcWrap - time * 0.42) * 0.54);
          vec4 jA = texture2D(oceanAtlas, uvJet1);
          vec4 jB = texture2D(oceanAtlas, uvJet2);

          // Analytical + organic swirling propeller boil normals (no dependency on normal-map channels)
          float swirlAng1 = wSignedLat * 6.8 / swirlScale + arcWrap * 1.9 + jA.a * 5.2 - time * 2.6;
          float swirlAng2 = wSignedLat * 11.4 / swirlScale - arcWrap * 3.1 + jB.a * 4.8 + time * 1.8;
          vec2 turb = vec2(
            sin(swirlAng1) * 0.56 + cos(swirlAng2) * 0.34,
            cos(swirlAng1) * 0.52 - sin(swirlAng2) * 0.32
          );
          vec4 jFoam = texture2D(oceanAtlas, uvJet1 * 1.15 + turb * 0.16 - vec2(0.0, time * 0.08));

          float boilGain = (0.50 + 0.72 * exp(-wAge * 0.45)) * coreEnv * wAmp;
          float vortexRipple = sin(wSignedLat * 7.8 / swirlScale + turb.x * 2.8) * 0.10 * boilGain;
          slope += (wSide * (turb.x * 1.15 * boilGain + vortexRipple) + wFwd * (turb.y * 1.15 * boilGain));

          float freshBoil = exp(-wAge * 0.80);
          // Fresh wake is thick aerated boil (R); aging wake opens into lingering reticulated foam web (G)
          float boilDense = jA.r * 0.50 + jFoam.r * 0.32 + jB.b * 0.28;
          float agingLace = jFoam.g * 0.58 + jA.g * 0.32 + jB.b * 0.20;
          float wakePattern = mix(agingLace, boilDense, freshBoil);
          float propLace = smoothstep(0.24 - freshBoil * 0.14, 0.72 - freshBoil * 0.12, wakePattern);
          float streak = 0.78 + 0.22 * sin(wSignedLat * 9.0 / swirlScale + turb.x * 3.6);
          float propFoam = coreEnv * wAmp * (freshBoil * 0.55 + propLace * streak * (0.80 + 0.42 * freshBoil));
          boatWakeBubble = coreEnv * wAmp * (0.38 + 0.62 * exp(-wAge * 0.45)) * 0.72;

          // Kelvin divergent V-wake crests & angled echelon feather wavelets
          float spreadRate = 0.95 + 1.35 * smoothstep(0.0, 1.0, wSpeed / 7.2);
          float armCenter = 0.58 + spreadRate * wAge;
          float dArm = wDist - armCenter;
          float armW = 0.82 + wAge * 0.38;
          float uArm = (dArm - 0.30) / armW;
          float armEnv = exp(-uArm * uArm * 1.35) * smoothstep(-1.15, -0.05, dArm) * smoothstep(0.04, 0.24, wAge + wS * 0.08);
          float ridgeSlope = armEnv * (-0.56 * sin(dArm * 3.8) - 0.30 * sin(dArm * 6.4)) * 0.26 * wAmp;

          float featherPhase = dArm * 5.4 + arcWrap * 1.35;
          float featherEnv = exp(-uArm * uArm * 1.75) * smoothstep(-0.90, 0.0, dArm) * smoothstep(0.05, 0.28, wAge);
          float featherSlope = -sin(featherPhase) * featherEnv * wAmp * 0.24;
          slope += wSide * (sideSign * (ridgeSlope + featherSlope * 0.82)) + wFwd * (featherSlope * 0.42);

          float inV = (1.0 - smoothstep(armCenter * 0.52, armCenter + 0.35, wDist)) * smoothstep(0.25, 0.85, wS);
          slope += wFwd * (sin(arcWrap * 1.95 - time * 3.4) * 0.085 * inV * wAmp * exp(-wAge * 0.28));

          float crestBand = exp(-dArm * dArm * 2.9) * smoothstep(0.05, 0.30, wAge) * (1.0 - smoothstep(3.8, 7.6, wAge));
          float featherMask = 0.52 + 0.48 * cos(featherPhase);
          float armLace = smoothstep(0.24, 0.68, jFoam.g * 0.55 + jA.r * 0.30 + jB.b * 0.25);
          float armFoam = crestBand * featherMask * armLace * wStrength * exp(-wAge * 0.14) * 0.88;

          boatWakeFoam = propFoam + armFoam;
          boatWakeThick = clamp(boatWakeFoam * 0.90, 0.0, 1.0);
        }
      }
    }

    vec3 hullPoint = vec3(0.0);
    bool nearHull = range < 16.0 && distance(p, boatCenter) < 2.8;
    if (nearHull) {
      hullPoint = (worldToHull * vec4(world, 1.0)).xyz;
      if (motor > 0.04) {
        float rim = abs(hullPoint.x) - hullWidth(hullPoint);
        float bowZone = smoothstep(-1.95, -1.25, hullPoint.z) * (1.0 - smoothstep(0.85, 1.85, hullPoint.z));
        float bowU = (rim - 0.18) / 0.34;
        float bowWave = exp(-bowU * bowU) * smoothstep(-0.02, 0.12, rim) * bowZone;
        vec2 fwd0 = normalize(boatTrailMeta[0].xy + vec2(1e-5, 0.0));
        vec2 side0 = vec2(-fwd0.y, fwd0.x) * (hullPoint.x >= 0.0 ? 1.0 : -1.0);
        slope += (side0 * 0.36 - fwd0 * 0.16) * bowWave * motor * (0.75 + 0.45 * atlasB.a);
      }
    }

    vec2 shoreUV = vec2(p.x - coastBounds.x, coastBounds.y - p.y) / coastBounds.zw;
    float shoreDistance = 8.0;
    float coast = 0.0;
    float depth = 20.0;
    vec2 shoreDir = normalize(vShoreDir + vec2(1e-5, 0.0));
    if (min(shoreUV.x, shoreUV.y) > 0.0 && max(shoreUV.x, shoreUV.y) < 1.0) {
      shoreDistance = texture2D(coastDistance, shoreUV).r * 8.0;
      coast = 1.0 - smoothstep(1.6, 4.8, shoreDistance);
      if (shoreDistance < 5.8 || (coastBounds.x > 900.0 && range < 55.0)) {
        depth = depthAt(shoreUV);
        if (depth < -0.004) discard;
        depth = max(0.0, depth);
        if (coastBounds.x > 900.0) {
          float offshoreFade = smoothstep(5.8, 8.0, shoreDistance) * smoothstep(32.0, 55.0, range);
          depth = mix(depth, 20.0, offshoreFade);
        }
      }
    }

    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

    vec3 above = vec3(0.0);
    float foam = 0.0;
    if (immersed < 1.0) {
      vec3 reflectionRay = reflect(-view, normal);
      // Prevent steep foreground wave faces from sampling below the horizon
      vec3 skyReflDir = normalize(vec3(reflectionRay.x, max(0.015, reflectionRay.y), reflectionRay.z));
      vec3 reflection = skyGradient(skyReflDir);

      // Enhance warm twilight / sunset sheen on undulating waves (Ref 02 & Ref 03)
      if (twilight > 0.02 && rain < 0.85) {
        float sunDirAlign = max(0.0, dot(normalize(vec2(skyReflDir.x, skyReflDir.z) + vec2(1e-5)), normalize(vec2(sun.x, sun.z) + vec2(1e-5))));
        float horizonGlow = exp(-skyReflDir.y * 5.2) * (0.28 + 0.72 * pow(max(0.0001, sunDirAlign), 2.5));
        reflection += vec3(0.68, 0.34, 0.16) * horizonGlow * twilight * (1.0 - rain * 0.82) * 0.55;
      }

      if (cover > 0.08 && range < 420.0) {
        float reflectedCloud = projectedCloud(world, skyReflDir);
        vec3 cloudReflectCol = mix(vec3(0.88, 0.93, 0.97), vec3(0.14, 0.20, 0.27), smoothstep(0.12, 0.95, rain));
        cloudReflectCol = mix(cloudReflectCol, vec3(1.06, 0.56, 0.30), twilight * (1.0 - rain * 0.85));
        float cloudContrast = 0.72 + 0.28 * microCrest;
        reflection = mix(
          reflection,
          cloudReflectCol * cloudContrast * (0.14 + 0.86 * max(daylight, twilight * 0.58)),
          reflectedCloud * 0.76 * smoothstep(0.01, 0.24, skyReflDir.y)
        );
      }

      if (flash > 0.007) {
        float lateral = dot(reflectionRay.xz, vec2(-sin(bearing), cos(bearing)));
        reflection += vec3(0.56, 0.76, 1.0) * strikeGlow(reflectionRay) * exp(-abs(lateral) * 44.0) * 5.0;
      }

      float angle = clamp(abs(dot(normal, view)), 0.0, 0.9999);
      // Physically accurate water Fresnel (IOR 1.333 -> F0 = 0.02)
      float fresnel = 0.02 + 0.94 * pow(max(0.0001, 1.0 - angle), 5.0);

      // Bathymetry + Beer-Lambert depth color model matching all reference moods:
      // Ref 04 (turquoise shallow reef) -> Ref 05 (Angra emerald-teal coast) -> Ref 01/03 (deep Atlantic sapphire)
      float tideClarity = 1.0 + clamp(tide * 0.65, -0.15, 0.18);
      vec2 bathUV = (p + 260.0) / 520.0;
      float seaDepth = min(bathUV.x, bathUV.y) > 0.0 && max(bathUV.x, bathUV.y) < 1.0
        ? texture2D(bathymetry, bathUV).r * 36.0 + tide
        : 24.0;
      vec2 islandUV = vec2(p.x - 1120.0, p.y + 480.0) / vec2(768.0, 1088.0);
      bool inIslandShelf = min(islandUV.x, islandUV.y) > 0.0 && max(islandUV.x, islandUV.y) < 1.0;
      float islandShoreDist = 130.0;
      float islandSand = 0.0;
      float islandShallow = 0.0;
      float islandEmerald = 0.0;
      if (inIslandShelf) {
        vec3 ic = texture2D(islandBathymetry, islandUV).rgb;
        float iDepth = ic.r * 24.0;
        islandShoreDist = ic.g * 130.0;
        islandSand = ic.b;
        float edgeFade = smoothstep(0.0, 0.05, min(min(islandUV.x, 1.0 - islandUV.x), min(islandUV.y, 1.0 - islandUV.y)));
        float iWaterDepth = mix(24.0, max(0.20, min(iDepth + 0.15, 0.22 + islandShoreDist * 0.14)), edgeFade);
        seaDepth = min(seaDepth, iWaterDepth);
        islandShallow = edgeFade * (1.0 - smoothstep(0.04, 0.42, ic.g));
        islandEmerald = edgeFade * (1.0 - smoothstep(0.28, 0.90, ic.g));
      }
      float waterDepth = min(depth, max(0.15, seaDepth));

      // Beer-Lambert wavelength attenuation (red dies quickly, green lasts mid-depth, blue deepest)
      vec3 transmit = exp(-waterDepth * vec3(0.36, 0.095, 0.062) / tideClarity);
      float shallowTurquoise = 1.0 - smoothstep(0.25, 5.8 * tideClarity, waterDepth);
      float midCoastal = max(
        (1.0 - smoothstep(1.6, 7.6, shoreDistance)) * coast,
        1.0 - smoothstep(4.2, 16.5, waterDepth)
      );

      vec3 deepAtlantic = mix(vec3(0.004, 0.044, 0.125), vec3(0.010, 0.102, 0.195), currentField * 0.65 + 0.18);
      vec3 coastalEmerald = mix(vec3(0.010, 0.23, 0.27), vec3(0.024, 0.37, 0.35), currentField * 0.60 + 0.22);
      vec3 reefTurquoise = mix(vec3(0.036, 0.56, 0.55), vec3(0.115, 0.75, 0.66), clamp(transmit.g * 0.72 + 0.20, 0.0, 1.0));

      vec3 waterBodyCol = mix(deepAtlantic, coastalEmerald, clamp(midCoastal * 0.85 + currentField * 0.18 * (1.0 - rain * 0.6), 0.0, 1.0));
      // Stormy / rough seas deepen into Atlantic steel-blue (Ref 01); twilight into rich navy-indigo (Ref 02)
      float roughDarken = clamp(rain * 0.62 + smoothstep(0.55, 1.0, seaState) * 0.42, 0.0, 0.82);
      waterBodyCol = mix(waterBodyCol, vec3(0.007, 0.052, 0.108), roughDarken);
      waterBodyCol = mix(waterBodyCol, vec3(0.003, 0.014, 0.042), twilight * 0.52 * (1.0 - shallowTurquoise * 0.7));

      vec3 pigment = mix(waterBodyCol, reefTurquoise, shallowTurquoise * 0.92 * (1.0 - rain * 0.36));

      if (boatWakeBubble > 0.001) {
        pigment = mix(pigment, vec3(0.14, 0.48, 0.46), boatWakeBubble * 0.64);
      }

      // Strong trough depth shadowing vs sunlit upper wave slopes (gives 3D Sea of Thieves sculptural depth)
      float combinedCrest = clamp(vWaveCrest * 0.64 + microCrest * 0.36, 0.0, 1.0);
      float troughAO = mix(0.58, 1.12, smoothstep(0.16, 0.86, combinedCrest));
      float sunDiffuse = 0.78 + 0.22 * clamp(normal.y, 0.0, 1.0) + 0.22 * max(0.0, dot(normal, sun)) * daylight;
      pigment *= troughAO * sunDiffuse * (0.24 + 0.76 * daylight) * (1.0 - rain * 0.28);

      float shade = (daylight > 0.02 && cover > 0.08 && sun.y > 0.02 && range < 280.0)
        ? daylight * smoothstep(0.03, 0.23, sun.y) * projectedCloud(world, sun)
        : 0.0;
      pigment *= 1.0 - 0.30 * shade;

      // Coastal breaking wave wall emerald-turquoise translucency (Ref 06 / Sea of Thieves)
      if (vBreak > 0.015) {
        float faceTowardBeach = clamp(dot(normal.xz, -shoreDir) * 0.5 + 0.5, 0.0, 1.0);
        float wallGlow = vBreak * smoothstep(0.18, 0.82, faceTowardBeach);
        vec3 curlGlow = vec3(0.020, 0.54, 0.48) * (0.38 + 0.92 * daylight) * (1.0 - rain * 0.44);
        pigment = mix(pigment, curlGlow, wallGlow * 0.76);
        pigment += vec3(0.038, 0.58, 0.50) * wallGlow * (0.18 + 0.82 * daylight) * (1.0 - rain * 0.55) * 0.65;
      }

      // Real-time 60fps SeaMirror reflections (islands, chapel, pier, trees, boat)
      if (mirrorStrength > 0.0 && range < 130.0) {
        vec4 clip = mirrorVP * vec4(p.x, mirrorLevel, p.y, 1.0);
        vec2 coords = 0.5 + 0.5 * clip.xy / max(0.001, clip.w) + normal.xz * vec2(0.055, 0.135);
        vec2 edge = min(coords, 1.0 - coords);
        float fade = smoothstep(0.0, 0.05, min(edge.x, edge.y)) * mirrorStrength * (1.0 - smoothstep(90.0, 130.0, range));
        vec4 image = texture2D(mirrorMap, coords);
        reflection = reflection * (1.0 - image.a * fade) + image.rgb * fade;
        fresnel += 0.15 * fade * image.a * (1.0 - fresnel);
      }

      above = mix(pigment, reflection, fresnel);
      if (islandEmerald > 0.001 && range > 75.0) {
        float farVis = smoothstep(75.0, 220.0, range);
        vec3 emeraldCol = mix(deepAtlantic * 1.15, vec3(0.014, 0.42, 0.44), islandEmerald);
        vec3 aquaShallow = vec3(0.055, 0.78, 0.68) * (0.92 + 0.24 * islandSand);
        vec3 haloCol = mix(emeraldCol, aquaShallow, clamp(islandShallow * 1.18, 0.0, 1.0));
        vec3 litHalo = haloCol * (0.28 + 0.92 * daylight) * (1.0 - rain * 0.55);
        above = mix(above, litHalo, farVis * islandEmerald * (0.56 + 0.36 * islandShallow));
      }

      // Signature Sea-of-Thieves / Ref 06 Wave-Crest Subsurface Scattering (SSS)
      float daySpecular = (1.0 - shade * 0.76) * (1.0 - rain * 0.86) * smoothstep(-0.03, 0.26, sun.y);
      float sssCrest = smoothstep(0.50, 0.94, combinedCrest)
        * smoothstep(0.005, 0.24, max(0.0, waveH) + vBreak * 0.22 + microCrest * (0.04 + 0.08 * seaState));
      float backlit = pow(max(0.0001, dot(view, normalize(-sun + normal * 0.42))), 3.0);
      float sssAlign = 0.26 + 0.74 * backlit;
      vec3 sssCol = mix(
        vec3(0.016, 0.46, 0.44),
        vec3(0.042, 0.72, 0.62),
        clamp(shallowTurquoise * 0.65 + (1.0 - seaState) * 0.35, 0.0, 1.0)
      );
      above += sssCol * sssCrest * sssAlign * (0.28 + 0.88 * daySpecular) * (0.30 + 0.70 * daylight) * (1.0 - rain * 0.45) * (1.0 - fresnel * 0.74);

      // Anti-aliased microfacet Blinn-Phong sun & moon glitter (zero pixel buzzing when walking!)
      vec3 halfVec = normalize(sun + view);
      float ndh = max(0.0, dot(normal, halfVec));
      float aaBroaden = clamp(pixelScale * 2.2, 0.0, 0.85);
      float expTight = mix(460.0, 48.0, clamp(seaState * 0.45 + aaBroaden, 0.0, 1.0));
      float expBroad = mix(42.0, 14.0, clamp(seaState * 0.5 + aaBroaden * 0.6, 0.0, 1.0));
      vec3 sunCol = mix(vec3(1.0, 0.95, 0.80), vec3(1.0, 0.52, 0.24), twilight * 0.72);
      float energyNorm = mix(1.0, 0.38, aaBroaden);
      above += sunCol * (
        0.16 * pow(max(0.0001, ndh), expBroad)
        + 0.95 * pow(max(0.0001, ndh), expTight) * energyNorm
      ) * daySpecular;

      // Subtle cool moonlight shimmer at night
      float nightVis = (1.0 - daylight) * (1.0 - rain * 0.82);
      if (nightVis > 0.05) {
        vec3 moonDir = normalize(vec3(-sun.x, max(0.22, abs(sun.y) + 0.25), -sun.z));
        vec3 moonHalf = normalize(moonDir + view);
        float mNdh = max(0.0, dot(normal, moonHalf));
        above += vec3(0.55, 0.72, 0.92) * (0.12 * pow(max(0.0001, mNdh), 26.0) + 0.35 * pow(max(0.0001, mNdh), mix(180.0, 40.0, aaBroaden))) * nightVis;
      }

      // =========================================================================
      // 100% WAVE-SYNCHRONIZED FOAM SYSTEM (ZERO RANDOM FLOATING FOAM)
      // =========================================================================
      float foamThickness = 0.0;

      // 1. Coastal surf, crashing lip, rolling whitewater bore & swash foam:
      // 100% locked to undisplaced vBeachDist & continuous vShorePhase from oceanVertex!
      float maxBreakDist = mix(2.40, 7.60, seaState) + max(0.0, -tide) * 2.5;
      if (vBeachDist < maxBreakDist + 0.9 && range < 105.0) {
        float setPulse = surfSet(time);
        float along = surfAlong(p, time);
        float dEff = max(0.0, vBeachDist + tide * 3.0);
        float cShore = mix(0.18, 0.34, seaState);
        // Exact continuous phase interpolated from vertex shader -> 100% locked to 3D breaking wave crest!
        float cycle = fract(vShorePhase);

        float peelMod = 0.5 + 0.5 * sin(p.x * 0.25 - p.y * 0.21 + time * 0.22);
        float breakCenter = 0.28 + 0.045 * (peelMod - 0.5);

        float shoalStart = mix(0.48, 1.55, seaState);
        float shoalPeak = mix(1.15, 3.60, seaState);
        float breakZone = smoothstep(shoalStart * 0.72, shoalPeak * 0.92, dEff)
          * (1.0 - smoothstep(maxBreakDist * 0.50, maxBreakDist * 0.96, dEff));

        // A. Thick, boiling crashing lip right along the peeling wave crest
        float lipWindow = smoothstep(breakCenter - 0.07, breakCenter + 0.015, cycle)
          * (1.0 - smoothstep(breakCenter + 0.035, breakCenter + 0.28, cycle));
        float lipEnv = max(breakZone * lipWindow, vBreak * smoothstep(0.16, 0.30, cycle) * (1.0 - smoothstep(0.40, 0.66, cycle)));

        // B. Rolling whitewater bore marching from the break line all the way across the surf zone to the beach!
        float surfZone = smoothstep(0.12, 0.52, dEff) * (1.0 - smoothstep(shoalPeak * 0.85, shoalPeak * 1.48, dEff));
        float rollerFront = smoothstep(0.16, 0.28, cycle) * (1.0 - smoothstep(0.32, 0.54, cycle));
        float rollerWake = smoothstep(0.28, 0.44, cycle) * (1.0 - smoothstep(0.56, 0.86, cycle));

        // C. Calibrated beach swash advance & receding lace on the wet sand edge
        float s = fract(time * cShore + along * 0.105);
        float advancing = 1.0 - smoothstep(0.22, 0.42, s);
        float receding = smoothstep(0.26, 0.46, s) * (1.0 - smoothstep(0.72, 0.95, s));

        float meniscus = (1.0 - smoothstep(0.002, 0.026, depth)) * smoothstep(0.0, 0.004, depth);
        float swashRim = (1.0 - smoothstep(0.008, 0.075 + 0.055 * seaState, depth)) * smoothstep(0.0, 0.008, depth);
        float swashSheet = (1.0 - smoothstep(0.020, 0.20 + 0.14 * seaState, depth)) * smoothstep(0.003, 0.015, depth);

        // Advect foam textures shoreward with the crashing wave and seaward on backwash
        vec2 shoreFlow = shoreDir * (cycle * 0.32 - time * cShore * 0.45);
        vec2 swashAdvect = shoreDir * (receding * 0.26 - advancing * 0.22);
        vec4 sTex1 = texture2D(oceanAtlas, p * 0.28 + shoreFlow * 0.45 + vec2(0.006, -0.005) * time);
        vec4 sTex2 = texture2D(oceanAtlas, mat2(0.74, 0.67, -0.67, 0.74) * p * 0.68 - swashAdvect * 0.14);
        vec4 sTex3 = texture2D(oceanAtlas, p * 0.42 + swashAdvect * 0.16 + vec2(-0.005, 0.007) * time);

        // Thick frothy aerated whitewater for crashing lip & rolling bore front
        float boilNoise = sTex1.r * 0.54 + sTex2.r * 0.26 + sTex2.b * 0.28;
        float thickCrestFoam = smoothstep(0.18, 0.56, boilNoise + lipEnv * 0.42);
        float rollerFoamTex = smoothstep(0.24, 0.62, boilNoise + rollerFront * 0.30);
        // Reticulated Voronoi web trailing behind the whitewater roller & on receding swash
        float trailingLace = smoothstep(0.18, 0.58, sTex1.g * 0.58 + sTex2.g * 0.42 + sTex2.b * 0.14);
        float swashLace = smoothstep(0.20, 0.62, sTex3.g * 0.60 + sTex2.g * 0.40 - receding * 0.05);
        float meniscusLace = smoothstep(0.24, 0.62, sTex2.b * 0.52 + sTex3.g * 0.48);

        float surfEnergy = (0.52 + 0.58 * smoothstep(0.05, 0.72, seaState) + 0.16 * gust * seaState) * setPulse;
        // Crashing lip is bold and bright right on the breaking crest
        float lipAmt = lipEnv * thickCrestFoam * (1.05 + 0.55 * smoothstep(0.15, 0.85, seaState));
        // Rolling whitewater bore bridges the gap from breaking wave to beach with churning foam + webbed wake
        float boreAmt = surfZone * (rollerFront * rollerFoamTex * 0.96 + rollerWake * trailingLace * 0.68)
          * smoothstep(0.08, 0.62, seaState + 0.12);
        // Clean advancing frothy rim + delicate receding Voronoi web on the beach edge
        float swashAmt = swashRim * (0.45 + 0.55 * advancing) * thickCrestFoam * 0.92
          + swashSheet * receding * swashLace * 0.88
          + meniscus * meniscusLace * 0.86;

        // Aerate shallow surf water slightly milky-turquoise beneath the rolling whitewater bore
        float boreAeration = clamp((lipEnv * 0.45 + surfZone * (rollerFront * 0.55 + rollerWake * 0.35)) * surfEnergy, 0.0, 0.65);
        above = mix(above, vec3(0.14, 0.54, 0.52) * (0.34 + 0.66 * daylight) * (1.0 - rain * 0.25), boreAeration * 0.42);

        foamThickness = clamp((lipAmt * 1.15 + surfZone * rollerFront * 0.85) * surfEnergy, 0.0, 1.0);
        foam = surfEnergy * (lipAmt + boreAmt + swashAmt * 0.86) + meniscus * (0.16 + 0.42 * meniscusLace);
      }

      // 2. Open-ocean whitecaps & trailing webbed foam lace (Ref 01 & Ref 06):
      // Strictly driven by vBreakFoam (Gerstner Jacobian peak compression) — NEVER spawns randomly in smooth troughs!
      float roughSea = smoothstep(0.26, 1.0, seaState + gust * 0.22);
      if (vBreakFoam > 0.008 && range < 145.0) {
        float distFade = 1.0 - smoothstep(38.0, 145.0, range);
        // Crest modulation locks whitecaps onto crisp local peaks
        float capEnergy = vBreakFoam * (0.64 + 0.58 * smoothstep(0.36, 0.84, microCrest));

        // Thick aerated whitecap core right at the pinching crest lip
        float densePattern = atlasA.r * 0.56 + atlasB.r * 0.28 + atlasB.b * 0.26;
        float whitecapCore = smoothstep(0.32, 0.72, densePattern + capEnergy * 0.34)
          * smoothstep(0.10, 0.46, capEnergy);

        // Reticulated Voronoi webbed foam trailing along the breaking crest & upper back slope (Ref 01)
        vec4 webTex = texture2D(oceanAtlas, p * 0.14 + foamDriftA * 1.15 - windDir * 0.18 - slope * 0.04);
        float webPattern = webTex.g * 0.62 + atlasB.g * 0.38;
        float trailingWeb = smoothstep(0.20, 0.62, webPattern)
          * smoothstep(0.03, 0.34, capEnergy) * (1.0 - whitecapCore * 0.65) * 0.74;

        float oceanFoam = (whitecapCore * 1.12 + trailingWeb) * (0.45 + 0.75 * roughSea + gust * 0.35) * distFade;
        foam += oceanFoam;
        foamThickness = max(foamThickness, clamp(whitecapCore * 0.94 * distFade, 0.0, 1.0));
      }

      // 3. Curved motorboat wake, swimmer/dolphin wakes, hull bow wash, wading & rain splashes
      if (boatWakeFoam > 0.001) {
        foam += boatWakeFoam;
        foamThickness = max(foamThickness, boatWakeThick);
      }
      if (range < 52.0) foam += wakesAt(p, time).w * (0.68 + atlasB.g * 0.55);
      if (wadeFoam > 0.001) {
        foam += wadeFoam * (0.50 + 0.75 * atlasB.g);
      }
      if (nearHull && distance(p, boatCenter) < 2.6) {
        float rim = abs(hullPoint.x) - hullWidth(hullPoint);
        float bow = 1.0 - smoothstep(0.0, 0.95, abs(hullPoint.z + 1.21));
        float chine = smoothstep(-1.45, -0.35, hullPoint.z) * (1.0 - smoothstep(1.35, 1.75, hullPoint.z))
          * (1.0 - smoothstep(0.0, 0.36, abs(rim)));
        foam += bow * (1.0 - smoothstep(0.0, 0.47, abs(rim))) * (0.36 + atlasA.r * 0.8) * (0.65 * motor + roughSea * smoothstep(0.0, 0.24, hullPoint.y));
        foam += chine * motor * (0.32 + 0.68 * atlasB.g) * 0.65;
      }
      if (rain > 0.07 && range < 20.0) foam += rainImpact.z * rain * 0.24 * (1.0 - smoothstep(8.0, 20.0, range));
      // Subtle static/low-cost coastal surf ring around Ilha Velha when seen from afar
      if (inIslandShelf && range > 65.0 && islandShoreDist < 14.0) {
        float ringBand = (1.0 - smoothstep(1.6, 8.2 + 2.4 * seaState, islandShoreDist));
        float ringBreak = 0.50 + 0.50 * smoothstep(0.20, 0.64, atlasA.g * 0.60 + atlasB.b * 0.40);
        foam += ringBand * ringBreak * (0.44 + 0.36 * seaState) * smoothstep(65.0, 150.0, range);
      }

      // Shaded volumetric foam lighting (crisp white in sun, clear moonlit silver-white at night)
      float foamLight = clamp(dot(normal, sun) * 0.42 + 0.66, 0.48, 1.08);
      vec3 shadowFoam = mix(vec3(0.22, 0.32, 0.40), vec3(0.62, 0.75, 0.78), daylight);
      vec3 litFoam = mix(vec3(0.46, 0.57, 0.66), vec3(0.96, 0.99, 1.0), daylight);
      litFoam = mix(litFoam, vec3(0.98, 0.78, 0.64), twilight * 0.36 * (1.0 - rain * 0.8));
      vec3 foamColor = mix(shadowFoam, litFoam, mix(1.0, foamLight, foamThickness * 0.80));
      above = mix(above, foamColor * (1.0 - rain * 0.16), clamp(foam, 0.0, 0.97));

      vec2 heading = ray.xz / max(0.001, length(ray.xz));
      vec3 horizon = skyGradient(vec3(heading.x, 0.0, heading.y));
      float clearSeaHaze = 1.0 - exp(-pow(range * 0.00056, 1.85));
      float weatherSeaHaze = 1.0 - exp(-range * (rain * 0.0026 + mist * 0.0034));
      float horizonEdge = smoothstep(1550.0, 2280.0, range);
      float haze = clamp(max(max(clearSeaHaze, weatherSeaHaze), horizonEdge), 0.0, 1.0);
      above = mix(above, horizon, haze);
    }

    vec3 below = vec3(0.0);
    if (immersed > 0.001) {
      vec3 dir = -view;
      vec3 axis = shaftAxis(sun);
      vec3 deepTint = openWater(dir, diveDepth, axis, daylight, rain);
      float sunEnergy = daylight * smoothstep(0.01, 0.32, sun.y) * (1.0 - rain * 0.48 - cover * 0.43);

      // Underwater Snell's window uses the live dispersive wavelets for crisp overhead liquid distortion
      vec2 facet = wavelets.xy * (0.85 + 0.55 * seaState);
      vec3 underside = normalize(normal + vec3(facet.x, 0.0, facet.y));

      float windowEdge = smoothstep(0.659, 0.694, dot(dir, underside));
      vec3 skyRay = refract(dir, -underside, 1.333);
      vec3 refracted = -refract(-sun, underside, 0.751);
      float alignment = max(0.0, dot(refracted, dir));
      float sparkle = pow(max(0.0001, alignment), 390.0) * 4.6 + pow(max(0.0001, alignment), 32.0) * 0.81;
      float bands = sunBands(dir, axis, cameraPosition, time);
      float flicker = smoothstep(0.02, 0.22, length(slope)) * 0.45 + 0.32 * microCrest;
      vec3 reflected = reflect(dir, underside);
      float bottomView = smoothstep(0.02, 0.71, -reflected.y);
      vec3 mirrorWater = mix(deepTint * 0.36, vec3(0.018, 0.40, 0.263) * (0.12 + 0.88 * daylight), bottomView);
      mirrorWater += vec3(0.12, 0.18, 0.071) * sunEnergy * bottomView * exp(-diveDepth * 0.25);
      vec3 glass = mix(mirrorWater, skyGradient(skyRay) * vec3(0.74, 1.13, 1.0), windowEdge);
      glass += sunEnergy * vec3(1.34, 1.18, 0.86) * (sparkle + 1.6 * pow(max(0.0001, alignment), 9.0));
      float glints = smoothstep(0.092, 0.235, dot(underside.xz, vec2(0.83, -0.55)) + 0.09 * (microCrest - 0.5));
      glass += sunEnergy * vec3(1.12, 1.18, 0.91) * glints * (0.76 + flicker + windowEdge);
      vec3 rays = vec3(0.17, 0.53, 0.60) * sunEnergy * bands * (0.24 + pow(max(0.0001, dot(dir, axis)), 2.0));
      below = mix(deepTint, glass, exp(-range * 0.093 * opticalDensity)) + rays * exp(-range * 0.075 * opticalDensity);
      below += shallowRays(dir, axis, diveDepth, range, time, sunEnergy, bands);
    }

    float alpha = 1.0;
    if (shoreDistance < 3.2 && immersed < 0.5) {
      float edgeFeather = smoothstep(0.0, 0.014, depth);
      float waterBody = 1.0 - exp(-depth * (5.8 + 1.6 * seaState + 1.5 * rain));
      float opaqueMask = max(smoothstep(0.18, 0.42, depth), smoothstep(1.6, 2.9, shoreDistance));
      float clearAlpha = mix(waterBody, 1.0, opaqueMask);
      alpha *= max(clearAlpha, clamp(foam * 1.25, 0.0, 0.99)) * edgeFeather;
    }
    if (practiceLure.y > -9999.0 && immersed < 0.1 && range < 32.0) {
      float along = dot(practiceLure - world, -view);
      float depthToLure = max(0.0, world.y - practiceLure.y);
      float radius = length(practiceLure - (world - view * along));
      float reveal = (1.0 - smoothstep(0.095, 0.33, radius)) * (1.0 - smoothstep(0.13, 1.12, depthToLure));
      alpha -= 0.61 * reveal * smoothstep(-0.075, 0.02, along);
    }
    gl_FragColor = vec4(mix(above, below, wetPixel(waterClip, immersed, time)), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
