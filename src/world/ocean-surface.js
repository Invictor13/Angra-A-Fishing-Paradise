import { waterColumn, waterline } from './water-column.js';
import { atmosphereGLSL } from './sky.js';
import { waveGLSL } from './waves.js';
import { wakeGLSL } from './wake.js';
import { boatWaterlineGLSL } from './boat-waterline.js';

export const surf = `
  float surfSet(float t) {
    return 0.72 + 0.34 * sin(t * 0.24 + sin(t * 0.11) * 1.3);
  }
  float surfAlong(vec2 pos, float t) {
    return sin(pos.x * 0.18 - pos.y * 0.14 + t * 0.16) * 0.58 + sin(pos.x * 0.37 + pos.y * 0.29 - t * 0.09) * 0.28;
  }
  float coastalBlend(float d, float state) {
    return smoothstep(0.42, 0.92, state) * (1.0 - smoothstep(2.2, 7.2, d));
  }
  float swashCurve(float s) {
    float up = pow(smoothstep(0.0, 0.32, s), 0.72);
    float down = 1.0 - pow(smoothstep(0.32, 0.88, s), 1.35);
    return s < 0.32 ? up : down;
  }
  // Smooth coastal shoaling -> peeling crest -> swash wave (vec3: liftY, gentlePushXZ, breakStrength)
  vec3 breakerState(vec2 pos, float d, float t, float state, float gust) {
    float setPulse = surfSet(t);
    float along = surfAlong(pos, t);
    float dWarp = d + 0.34 * sqrt(max(0.0, d));
    float cycle = fract(dWarp * 0.36 + t * 0.24 + along * 0.095);
    float rise = smoothstep(0.08, 0.34, cycle);
    float fall = 1.0 - smoothstep(0.34, 0.78, cycle);
    float bore = rise * fall;
    float trough = smoothstep(0.68, 0.92, cycle) * (1.0 - smoothstep(0.92, 1.0, cycle));
    float shoalEnv = smoothstep(0.20, 1.40, d) * (1.0 - smoothstep(2.4, 5.2 + 3.0 * state, d));
    float waveAmp = (0.075 + 0.29 * state * state + 0.07 * gust * state) * setPulse;
    float breakerY = waveAmp * shoalEnv * (pow(bore, 0.80) * 1.18 - 0.30 * trough);

    float pitchCurve = smoothstep(0.16, 0.33, cycle) * (1.0 - smoothstep(0.33, 0.56, cycle));
    float pitchPush = (0.06 + 0.21 * state * state + 0.05 * gust * state) * setPulse * shoalEnv * pitchCurve;

    float s = fract(t * 0.24 + along * 0.095);
    float swashReach = swashCurve(s) * setPulse * (0.040 + 0.19 * state + 0.04 * gust * state);
    float swashZone = 1.0 - smoothstep(0.0, 2.6 + 1.2 * state, d);
    return vec3(breakerY + swashReach * swashZone, pitchPush, bore * shoalEnv * smoothstep(0.14, 0.60, state));
  }
  float breakerLift(vec2 pos, float d, float t, float state, float gust) {
    return breakerState(pos, d, t, state, gust).x;
  }
`;

export const oceanVertex = `
  ${surf}
  uniform float gust;
  uniform float time;
  uniform float rain;
  uniform sampler2D coastDistance;
  uniform vec4 coastBounds;
  varying vec3 world;
  varying vec3 waterClip;
  varying float vBreak;
  varying float vWaveH;
  varying vec2 vWaveSlope;
  varying vec2 vShoreDir;
  ${waveGLSL}
  ${wakeGLSL}
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    float dist = length(position.xz);
    float waveDetail = 1.0 - smoothstep(42.0, 145.0, dist);
    float sVal = seaStrength(p.xz, time, seaState);
    float beach = 8.0;
    float breakIntensity = 0.0;
    vec2 shoreward = vec2(0.0);

    vec2 uvShore = vec2(p.x - coastBounds.x, coastBounds.y - p.z) / coastBounds.zw;
    bool inCoast = min(uvShore.x, uvShore.y) > 0.0 && max(uvShore.x, uvShore.y) < 1.0;
    if (inCoast) {
      beach = texture2D(coastDistance, uvShore).r * 8.0;
      if (beach < 6.4) {
        float dX = texture2D(coastDistance, uvShore + vec2(0.006, 0.0)).r * 8.0 - beach;
        float dV = texture2D(coastDistance, uvShore + vec2(0.0, 0.006)).r * 8.0 - beach;
        vec2 grad = vec2(dX, -dV);
        float gl = length(grad);
        if (gl > 0.0002) shoreward = -grad / gl;
      }
    }

    float calmFactor = coastalBlend(beach, seaState);
    float shoreCalm = 1.0 - calmFactor;
    p.xz += gerstnerHorizontal(p.xz, time, sVal) * waveDetail * shoreCalm;

    vec3 wave = waveDetail > 0.001 ? wavesAt(p.xz, time) : vec3(0.0);
    float swell = wave.x * sVal * waveDetail;
    vec2 slope = wave.yz * sVal * waveDetail;
    float wakeFoamFade = 0.0;
    if (dist < 64.0) {
      vec4 wk = wakesAt(p.xz, time);
      p.y += swell + wk.x * waveDetail;
      slope += wk.yz * waveDetail;
    } else {
      p.y += swell;
    }
    vWaveH = swell;

    if (inCoast) {
      vec3 brk = breakerState(p.xz, beach, time, seaState, gust);
      p.y += brk.x - swell * calmFactor;
      p.xz += shoreward * brk.y;
      breakIntensity = brk.z;

      if (beach < 5.8) {
        float eps = 0.16;
        float h1 = breakerLift(p.xz + shoreward * eps, max(0.0, beach - eps), time, seaState, gust);
        float shoreSlope = clamp((h1 - brk.x) / eps, -1.35, 1.35);
        slope = slope * (1.0 - calmFactor * 0.75) + shoreward * shoreSlope;
      }
    }

    world = p.xyz;
    vBreak = breakIntensity;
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
  varying vec2 vWaveSlope;
  varying vec2 vShoreDir;
  ${surf}
  uniform sampler2D oceanAtlas;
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
  uniform float motor;
  varying vec3 world;
  ${atmosphereGLSL}
  ${waveGLSL}
  ${wakeGLSL}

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

  void main() {
    if (insideHull(world)) discard;
    vec2 p = world.xz;
    vec3 ray = world - cameraPosition;
    float range = length(ray);
    vec3 view = -ray / max(0.0001, range);

    // Smooth interpolated vertex wave/breaker slope + lightweight atlas capillary chop
    vec2 slope = vWaveSlope;
    float waveH = vWaveH;
    float schoolRipple = 0.0;
    vec3 rainImpact = vec3(0.0);

    if (range < 32.0) {
      vec2 schoolOffset = p - schoolCenter;
      float schoolDistance = length(schoolOffset);
      if (schoolDistance < 4.2) {
        float rings = sin(schoolDistance * 12.5 - time * 6.5 + texture2D(oceanAtlas, p * 0.08).a * 3.2);
        schoolRipple = max(0.0, rings) * exp(-schoolDistance * 0.83) * daylight * (1.0 - rain * 0.94);
        slope += schoolOffset / max(0.08, schoolDistance) * schoolRipple * 0.050;
      }
      if (rain > 0.08 && range < 20.0) {
        float falloff = rain * (1.0 - smoothstep(7.0, 20.0, range));
        rainImpact = rainRipples(p);
        slope += rainImpact.xy * 0.11 * falloff;
      }
    }

    vec4 texA = texture2D(oceanAtlas, p * 0.067 + time * vec2(-0.014, 0.011));
    vec4 texB = texture2D(oceanAtlas, mat2(0.79, -0.61, 0.61, 0.79) * p * 0.173 - time * vec2(0.023, 0.017));
    float wind = clamp(0.58 * texA.a + 0.42 * texB.a, 0.0, 1.0);
    vec2 chopSlope = ((texA.rg - 0.5) * 0.68 + (texB.rg - 0.5) * 0.52) * (0.042 + seaState * 0.155);
    float microFade = 1.0 - smoothstep(26.0, 190.0, range);
    slope += chopSlope * (0.40 + 0.60 * microFade);

    vec2 shoreUV = vec2(p.x - coastBounds.x, coastBounds.y - p.y) / coastBounds.zw;
    float shoreDistance = 8.0;
    float coast = 0.0;
    float depth = 20.0;
    vec2 shoreDir = normalize(vShoreDir + vec2(1e-5, 0.0));
    if (min(shoreUV.x, shoreUV.y) > 0.0 && max(shoreUV.x, shoreUV.y) < 1.0) {
      shoreDistance = texture2D(coastDistance, shoreUV).r * 8.0;
      coast = 1.0 - smoothstep(1.6, 4.6, shoreDistance);
      if (shoreDistance < 5.8) {
        depth = depthAt(shoreUV);
        if (depth < -0.004) discard;
        depth = max(0.0, depth);
      }
    }

    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

    vec3 above = vec3(0.0);
    float foam = 0.0;
    if (immersed < 1.0) {
      vec3 reflectionRay = reflect(-view, normal);
      vec3 reflection = skyGradient(reflectionRay);
      if (cover > 0.08 && range < 380.0) {
        float reflectedCloud = projectedCloud(world, reflectionRay);
        vec3 cloudReflectCol = mix(vec3(0.84, 0.90, 0.94), vec3(0.075, 0.115, 0.165), rain);
        cloudReflectCol = mix(cloudReflectCol, vec3(1.05, 0.56, 0.30), twilight * (1.0 - rain * 0.85));
        reflection = mix(reflection, cloudReflectCol * (0.12 + 0.88 * max(daylight, twilight * 0.55)),
          reflectedCloud * 0.62 * smoothstep(0.0, 0.24, reflectionRay.y));
      }

      if (flash > 0.007) {
        float lateral = dot(reflectionRay.xz, vec2(-sin(bearing), cos(bearing)));
        reflection += vec3(0.56, 0.76, 1.0) * strikeGlow(reflectionRay) * exp(-abs(lateral) * 44.0) * 5.0;
      }

      float angle = clamp(abs(dot(normal, view)), 0.0, 1.0);
      float fresnel = 0.044 + 0.85 * pow(1.0 - angle, 4.6);
      float turquoise = (1.0 - smoothstep(0.14, 1.55, depth)) * coast;
      vec3 deep = mix(vec3(0.005, 0.075, 0.125), vec3(0.009, 0.165, 0.185), wind * 0.71 + 0.18);
      vec3 shallow = mix(vec3(0.018, 0.28, 0.23), vec3(0.09, 0.44, 0.34), wind);
      vec3 pigment = mix(deep, shallow, turquoise * 0.92);
      pigment *= (0.28 + 0.72 * daylight) * (1.0 - rain * 0.33);

      float shade = (daylight > 0.02 && cover > 0.08 && sun.y > 0.02 && range < 280.0)
        ? daylight * smoothstep(0.03, 0.23, sun.y) * projectedCloud(world, sun)
        : 0.0;
      pigment *= 1.0 - 0.32 * shade;

      if (vBreak > 0.02) {
        float faceTowardBeach = clamp(dot(normal.xz, -shoreDir) * 0.5 + 0.5, 0.0, 1.0);
        float wallGlow = vBreak * smoothstep(0.30, 0.85, faceTowardBeach);
        pigment = mix(pigment, vec3(0.018, 0.24, 0.17) * (0.35 + 0.85 * daylight), wallGlow * 0.72);
        pigment += vec3(0.032, 0.32, 0.21) * wallGlow * daylight * (1.0 - rain * 0.65);
      }

      if (mirrorStrength > 0.0 && range < 96.0) {
        vec4 clip = mirrorVP * vec4(p.x, mirrorLevel, p.y, 1.0);
        vec2 coords = 0.5 + 0.5 * clip.xy / max(0.001, clip.w) + normal.xz * vec2(0.036, 0.098);
        vec2 edge = min(coords, 1.0 - coords);
        float fade = smoothstep(0.0, 0.05, min(edge.x, edge.y)) * mirrorStrength * (1.0 - smoothstep(65.0, 96.0, range));
        vec4 image = texture2D(mirrorMap, coords);
        reflection = reflection * (1.0 - image.a * fade) + image.rgb * fade;
        fresnel += 0.15 * fade * image.a * (1.0 - fresnel);
      }

      above = mix(pigment, reflection, fresnel);
      float glossy = max(0.0, dot(reflectionRay, sun));
      float daySpecular = (1.0 - shade * 0.78) * (1.0 - rain * 0.88) * smoothstep(-0.025, 0.28, sun.y);
      vec3 warm = mix(vec3(1.0, 0.94, 0.76), vec3(1.0, 0.50, 0.25), twilight * 0.65);
      above += warm * (0.18 * pow(glossy, 21.0) + 0.88 * pow(glossy, 185.0) + 2.4 * pow(glossy, 890.0)) * daySpecular;

      float backlight = pow(max(0.0, dot(-view, sun)), 3.0) * smoothstep(0.025, 0.14, waveH + vBreak * 0.10);
      above += vec3(0.028, 0.21, 0.17) * backlight * daySpecular * (1.0 - fresnel);

      float foamThickness = 0.0;
      if (shoreDistance < 4.8 + 1.4 * seaState && range < 95.0) {
        float setPulse = surfSet(time);
        float along = surfAlong(p, time);
        float dWarp = shoreDistance + 0.34 * sqrt(max(0.0, shoreDistance));
        float cycle = fract(dWarp * 0.36 + time * 0.24 + along * 0.095);

        float peelMod = 0.5 + 0.5 * sin(p.x * 0.23 - p.y * 0.19 + time * 0.18);
        float breakCenter = 0.31 + 0.045 * (peelMod - 0.5);
        float crestBreak = smoothstep(breakCenter - 0.075, breakCenter + 0.01, cycle)
          * (1.0 - smoothstep(breakCenter + 0.015, breakCenter + 0.19, cycle));
        float breakZone = smoothstep(0.35, 1.25, shoreDistance) * (1.0 - smoothstep(2.0, 3.9 + 1.5 * seaState, shoreDistance));

        float s = fract(time * 0.24 + along * 0.095);
        float advancing = 1.0 - smoothstep(0.24, 0.40, s);
        float receding = smoothstep(0.28, 0.44, s) * (1.0 - smoothstep(0.72, 0.92, s));

        float meniscus = (1.0 - smoothstep(0.002, 0.022, depth)) * smoothstep(0.0, 0.004, depth);
        float lip = (1.0 - smoothstep(0.012, 0.085 + 0.05 * seaState, depth)) * smoothstep(0.0, 0.010, depth);
        float sheet = (1.0 - smoothstep(0.025, 0.24 + 0.12 * seaState, depth)) * smoothstep(0.002, 0.016, depth);

        vec2 shoreAdvect = shoreDir * (receding * 0.25 - advancing * 0.22);
        vec2 fUV1 = p * 0.34 + shoreAdvect * 0.14 + vec2(0.007, -0.005) * time;
        vec2 fUV2 = mat2(0.74, 0.67, -0.67, 0.74) * p * 0.82 - shoreAdvect * 0.10;
        float frothA = texture2D(oceanAtlas, fUV1).b;
        float frothB = texture2D(oceanAtlas, fUV2).b;
        float cloudWisp = mix(texA.a, texB.a, 0.45);

        float foamNoise = 0.52 * frothA + 0.30 * frothB + 0.18 * cloudWisp;
        float denseBreakerFoam = smoothstep(0.40, 0.68, foamNoise + 0.18 * crestBreak)
          * smoothstep(0.24, 0.54, cloudWisp + 0.25 * frothB);
        float wispySwashLace = smoothstep(0.47, 0.62, 0.56 * frothA + 0.44 * frothB - 0.05 * receding)
          * smoothstep(0.34, 0.64, cloudWisp + 0.24 * frothB);
        float meniscusLace = smoothstep(0.30, 0.66, 0.58 * frothB + 0.42 * cloudWisp);

        float shoreStrength = (0.42 + 0.58 * smoothstep(0.05, 0.68, seaState)) * setPulse;
        float breakerAmt = breakZone * crestBreak * denseBreakerFoam * (0.76 + 0.52 * smoothstep(0.20, 0.85, seaState));
        float swashAmt = lip * advancing * denseBreakerFoam * 0.88 + sheet * receding * wispySwashLace * 0.92 + meniscus * meniscusLace * 0.85;
        foamThickness = clamp(breakerAmt * shoreStrength, 0.0, 1.0);
        foam = shoreStrength * (breakerAmt + swashAmt) + meniscus * (0.16 + 0.48 * meniscusLace);
      }

      if (motor > 0.02 && distance(p, boatCenter) < 11.0) {
        vec3 localSea = (worldToHull * vec4(world, 1.0)).xyz;
        float aft = localSea.z - 1.52;
        float churn = texture2D(oceanAtlas, localSea.xz * vec2(0.55, 0.32) - vec2(0.0, time * 0.35)).b;
        float width = 0.32 + max(aft, 0.0) * 0.16;
        float trail = 1.0 - smoothstep(width * 0.32, width + 0.24, abs(localSea.x) + 0.24 * churn);
        foam += motor * trail * smoothstep(-0.14, 0.35, aft) * (1.0 - smoothstep(0.8, 9.0, aft)) * (0.47 + churn);
      }
      if (range < 52.0) foam += wakesAt(p, time).w * (0.72 + wind * 0.62);
      foam += schoolRipple * 0.15;

      float roughSea = smoothstep(0.48, 1.0, seaState);
      if (roughSea > 0.02 && range < 76.0) {
        float capCrest = smoothstep(0.09 + 0.10 * roughSea, 0.17 + 0.18 * roughSea, waveH);
        float streak = smoothstep(0.48, 0.78, 0.55 * texA.b + 0.45 * texB.a);
        foam += capCrest * streak * (0.55 * roughSea + gust * 0.45) * (1.0 - smoothstep(18.0, 76.0, range));
      }
      if (range < 16.0 && distance(p, boatCenter) < 2.6) {
        vec3 hullPoint = (worldToHull * vec4(world, 1.0)).xyz;
        float rim = abs(hullPoint.x) - hullWidth(hullPoint);
        float bow = 1.0 - smoothstep(0.0, 0.95, abs(hullPoint.z + 1.21));
        foam += bow * (1.0 - smoothstep(0.0, 0.47, abs(rim))) * (0.36 + wind) * (0.65 * motor + roughSea * smoothstep(0.0, 0.24, hullPoint.y));
      }
      if (rain > 0.07 && range < 20.0) foam += rainImpact.z * rain * 0.26 * (1.0 - smoothstep(8.0, 20.0, range));

      float foamLight = clamp(dot(normal, sun) * 0.42 + 0.65, 0.48, 1.04);
      vec3 shadowFoam = mix(vec3(0.16, 0.26, 0.30), vec3(0.62, 0.74, 0.73), daylight);
      vec3 litFoam = mix(vec3(0.24, 0.34, 0.39), vec3(0.94, 0.98, 0.96), daylight);
      vec3 foamColor = mix(shadowFoam, litFoam, mix(1.0, foamLight, foamThickness * 0.80));
      above = mix(above, foamColor * (1.0 - rain * 0.22), clamp(foam, 0.0, 0.95));

      vec2 heading = ray.xz / max(0.001, length(ray.xz));
      vec3 horizon = skyGradient(vec3(heading.x, 0.0, heading.y));
      float haze = 1.0 - exp(-range * (0.0045 + rain * 0.0085 + mist * 0.043));
      above = mix(above, horizon, haze);
    }

    vec3 below = vec3(0.0);
    if (immersed > 0.001) {
      vec3 dir = -view;
      vec3 axis = shaftAxis(sun);
      vec3 deepTint = openWater(dir, diveDepth, axis, daylight, rain);
      float sunEnergy = daylight * smoothstep(0.01, 0.32, sun.y) * (1.0 - rain * 0.48 - cover * 0.43);

      vec2 driftUV = mat2(0.86, 0.51, -0.51, 0.86) * p;
      vec2 u1 = driftUV * vec2(0.09, 0.045) + time * vec2(-0.045, 0.012);
      vec2 u2 = driftUV * vec2(0.27, 0.18) + time * vec2(-0.082, 0.044);
      vec4 underA = texture2D(oceanAtlas, u1);
      vec4 underB = texture2D(oceanAtlas, u2);
      vec2 facet = ((underA.rg - 0.5) * 0.62 + (underB.rg - 0.5) * 0.34) * (0.65 + 0.63 * seaState);
      vec3 underside = normalize(normal + vec3(facet.x, 0.0, facet.y));

      float windowEdge = smoothstep(0.659, 0.694, dot(dir, underside));
      vec3 skyRay = refract(dir, -underside, 1.333);
      vec3 refracted = -refract(-sun, underside, 0.751);
      float alignment = max(0.0, dot(refracted, dir));
      float sparkle = pow(alignment, 390.0) * 4.6 + pow(alignment, 32.0) * 0.81;
      float bands = sunBands(dir, axis, cameraPosition, time);
      float flicker = smoothstep(0.02, 0.22, length(slope)) * 0.45 + 0.32 * wind;
      vec3 reflected = reflect(dir, underside);
      float bottomView = smoothstep(0.02, 0.71, -reflected.y);
      vec3 mirrorWater = mix(deepTint * 0.36, vec3(0.018, 0.40, 0.263) * (0.12 + 0.88 * daylight), bottomView);
      mirrorWater += vec3(0.12, 0.18, 0.071) * sunEnergy * bottomView * exp(-diveDepth * 0.25);
      vec3 glass = mix(mirrorWater, skyGradient(skyRay) * vec3(0.74, 1.13, 1.0), windowEdge);
      glass += sunEnergy * vec3(1.34, 1.18, 0.86) * (sparkle + 1.6 * pow(alignment, 9.0));
      float glints = smoothstep(0.092, 0.235, dot(underside.xz, vec2(0.83, -0.55)) + 0.09 * (underB.r - 0.5));
      glass += sunEnergy * vec3(1.12, 1.18, 0.91) * glints * (0.76 + flicker + windowEdge);
      vec3 rays = vec3(0.17, 0.53, 0.60) * sunEnergy * bands * (0.24 + pow(max(0.0, dot(dir, axis)), 2.0));
      below = mix(deepTint, glass, exp(-range * 0.093 * opticalDensity)) + rays * exp(-range * 0.075 * opticalDensity);
      below += shallowRays(dir, axis, diveDepth, range, time, sunEnergy, bands);
    }

    float alpha = 1.0;
    if (shoreDistance < 3.2 && immersed < 0.5) {
      float edgeFeather = smoothstep(0.0, 0.014, depth);
      float waterBody = 1.0 - exp(-depth * (5.8 + 1.6 * seaState + 1.5 * rain));
      float opaqueMask = max(smoothstep(0.18, 0.42, depth), smoothstep(1.6, 2.9, shoreDistance));
      float clearAlpha = mix(waterBody * edgeFeather, 1.0, opaqueMask);
      alpha *= max(clearAlpha, clamp(foam * 1.25, 0.0, 0.99));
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
