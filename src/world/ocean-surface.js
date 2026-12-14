import { waterColumn } from './water-column.js';
import { atmosphereGLSL } from './sky.js';
import { waveGLSL } from './waves.js';
import { wakeGLSL } from './wake.js';
import { boatWaterlineGLSL } from './boat-waterline.js';

export const surf=`
  float surfPhase(vec2 pos,float d,float t){
    return d*3.65+t*2.35+sin(dot(pos,vec2(.56,.41))+t*.35)*1.6+.72*sin(pos.y*1.4-pos.x*.9);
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
  ${waveGLSL}
  ${wakeGLSL}
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    float waveDetail = 1.0 - smoothstep(42.0, 155.0, length(position.xz));
    p.y += (wavesAt(p.xz, time).x * seaStrength(time, seaState) + wakesAt(p.xz, time).x) * waveDetail;
    vec2 uvShore = vec2(p.x-coastBounds.x, coastBounds.y-p.z)/coastBounds.zw;
    if (min(uvShore.x,uvShore.y)>0. && max(uvShore.x,uvShore.y)<1.) {
      float beach = texture2D(coastDistance,uvShore).r*8.;
      float swell = sin(surfPhase(p.xz,beach,time));
      p.y += (.035+.16*seaState*seaState+.065*gust*seaState)*(swell+.84*max(0.,swell)*max(0.,swell))*(1.-smoothstep(.35,1.6+2.*seaState,beach));
    }
    world = p.xyz;
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;

export const oceanFragment = `
  ${surf}
  uniform sampler2D mirrorMap;
  uniform mat4 mirrorVP;
  uniform float mirrorStrength,mirrorLevel;
  uniform float diveDepth;
  ${waterColumn}
  uniform float immersed;
  uniform sampler2D coastDepth;
  uniform sampler2D coastDistance;
  uniform vec4 coastBounds;
  uniform vec2 coastRange;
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
    return max(0.0, world.y - ground);
  }

  vec2 windRipples(vec2 p, float distanceToWater) {
    vec2 slope = vec2(0.0);
    float twist = cloudNoise(p * 0.34 + vec2(time * 0.04, 1.1));
    vec2 phase = vec2(dot(p, vec2(3.4, 6.8)), dot(p, vec2(-8.6, 4.1)));
    phase += vec2(twist, twist * 1.46) * 2.8 + time * vec2(-1.9, 2.6);
    vec2 bandlimit = 1.0 - smoothstep(vec2(1.0), vec2(3.0), fwidth(phase));
    slope += vec2(0.45, 0.89) * sin(phase.x) * bandlimit.x;
    slope += vec2(-0.90, 0.43) * sin(phase.y) * bandlimit.y * 0.52;
    return slope * (.007 + seaState * .051) * (1.0 - smoothstep(14.0, 68.0, distanceToWater));
  }

  float shoreFoam(vec2 p, float depth) {
    float flecks = cloudNoise(p * 2.8 + vec2(time * 0.19, time * 0.06));
    float retreat = 0.095 + 0.065 * sin(time * 1.28 + p.x * 0.28 + p.y * 0.36);
    float front = abs(depth - retreat - (flecks - 0.38) * 0.16);
    float foam = (1.0 - smoothstep(0.026, 0.133, front)) * smoothstep(0.22, 0.69, flecks);
    return foam * 0.64 + (1.0 - smoothstep(0.01, 0.24, depth)) * flecks * 0.29;
  }

  float rainRings(vec2 p) {
    vec2 id = floor(p * 2.0);
    vec2 seed = vec2(hash21(id), hash21(id + 15.28));
    vec2 local = fract(p * 2.0) - vec2(0.19) - seed * 0.62;
    float age = fract(time * (1.4 + seed.y * 0.45) + seed.x * 39.0);
    float radius = age * 0.36;
    return (1.0 - smoothstep(0.013, 0.056, abs(length(local) - radius)))
      * (1.0 - age) * smoothstep(0.02, 0.22, age) * step(0.25, seed.y);
  }

  void main() {
    if (insideHull(world)) discard;
    vec2 p = world.xz;
    vec3 ray = world - cameraPosition;
    float range = length(ray);
    vec3 view = -normalize(ray);
    vec3 wave = wavesAt(p, time);
    vec4 wake = wakesAt(p, time);
    vec2 slope = (wave.yz * seaStrength(time, seaState) + wake.yz) * (1.0 - smoothstep(43.0, 153.0, range));
    slope += windRipples(p, range);
    vec2 schoolOffset = p - schoolCenter;
    float schoolDistance = length(schoolOffset);
    float schoolRipple = 0.0;
    if (schoolDistance < 4.2 && range < 33.0) {
      float rings = sin(schoolDistance * 12.5 - time * 6.5 + cloudNoise(p * 1.7) * 3.7);
      schoolRipple = max(0.0, rings) * exp(-schoolDistance * 0.83) * daylight * (1.0 - rain * 0.94);
      slope += schoolOffset / max(.08, schoolDistance) * schoolRipple * .050;
    }
    float capillary = (1.0-smoothstep(5.,32.,range))*(.005+.028*seaState);
    vec2 rippleUV = p*vec2(14.7,19.2)+time*vec2(-3.2,4.1);
    slope += capillary*sin(rippleUV+sin(rippleUV.yx*.63+wave.x*9.));
    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

    vec3 reflectionRay = reflect(-view, normal);
    vec3 reflection = skyGradient(reflectionRay);
    vec2 projection = cloudCoordinates(reflectionRay);
    float reflectedCloud = smoothstep(0.76 - cover * 0.49, 0.89 - cover * 0.38,
      cloudMass(projection));
    reflection = mix(reflection, mix(vec3(.81,.88,.92),vec3(.045,.076,.12),rain) * (.1+.9*daylight),
      reflectedCloud * .58 * smoothstep(0.0, 0.24, reflectionRay.y));

    if(flash>.007){
      float lateral=dot(reflectionRay.xz,vec2(-sin(bearing),cos(bearing)));
      reflection+=vec3(.56,.76,1.)*strikeGlow(reflectionRay)*exp(-abs(lateral)*44.)*5.;
    }
    float angle = clamp(abs(dot(normal, view)), 0.0, 1.0);
    float fresnel = 0.044 + 0.85 * pow(1.0 - angle, 4.6);
    vec2 shoreUV = vec2(p.x - coastBounds.x, coastBounds.y - p.y) / coastBounds.zw;
    float shoreDistance = 8.;
    float coast = 0.0;
    float depth = 20.0;
    if (range < 85.0 && min(shoreUV.x, shoreUV.y) > 0.0 && max(shoreUV.x, shoreUV.y) < 1.0) {
      // Submerged Blender mesh boundaries should stay invisible in open water.
      shoreDistance = texture2D(coastDistance, shoreUV).r * 8.0;
      coast = 1.0 - smoothstep(1.6, 4.6, shoreDistance);
      if (coast > 0.004) depth = depthAt(shoreUV);
    }
    float wind = cloudNoise(p * 0.29 - time * vec2(0.12, 0.058));
    float turquoise = (1.0 - smoothstep(0.18, 1.83, depth)) * coast;
    vec3 deep = mix(vec3(0.006, 0.095, 0.145), vec3(0.010, 0.205, 0.218), wind * 0.71 + 0.18);
    vec3 shallow = mix(vec3(0.024, 0.39, 0.31), vec3(0.16, 0.61, 0.47), wind);
    vec3 pigment = mix(deep, shallow, turquoise * 0.94);
    pigment *= (0.28 + 0.72 * daylight) * (1.0 - rain * 0.33);
    float shade=daylight*smoothstep(.03,.23,sun.y)*smoothstep(.71-cover*.49,.87-cover*.49,
      cloudMass(cloudCoordinates(sun)+p*.014));
    pigment*=1.-.32*shade;
    if(mirrorStrength>0. && range<96.){
      vec4 clip=mirrorVP*vec4(p.x,mirrorLevel,p.y,1.);
      vec2 coords=.5+.5*clip.xy/max(.001,clip.w)+normal.xz*vec2(.036,.098);
      vec2 edge=min(coords,1.-coords);
      float fade=smoothstep(.0,.05,min(edge.x,edge.y))*mirrorStrength*(1.-smoothstep(65.,96.,range));
      vec4 image=texture2D(mirrorMap,coords);
      reflection=reflection*(1.-image.a*fade)+image.rgb*fade;
      fresnel+=.15*fade*image.a*(1.-fresnel);
    }
    vec3 above = mix(pigment, reflection, fresnel);
    float glossy = max(0.0, dot(reflectionRay, sun));
    float daySpecular = (1.-shade*.78)* (1.0 - rain * 0.88) * smoothstep(-0.025, 0.28, sun.y);
    vec3 warm = mix(vec3(1.0, 0.94, 0.76), vec3(1.0, 0.50, 0.25), twilight * 0.65);
    above += warm * (0.18 * pow(glossy, 21.0) + .88 * pow(glossy, 185.0) + 2.4 * pow(glossy, 890.0)) * daySpecular;

    float backlight = pow(max(0.,dot(-view,sun)),3.) * smoothstep(.025,.14,wave.x);
    above += vec3(.028,.21,.17)*backlight*daySpecular*(1.-fresnel);
    float foam = depth < 0.55 ? shoreFoam(p, depth) * coast : 0.0;
    if (shoreDistance < 1.6+2.*seaState) {
      float grain = cloudNoise(p*4.6 + time*.29);
      float waveFront = surfPhase(p,shoreDistance,time)+grain*.58;
      float breaker = smoothstep(.34,.99,sin(waveFront));
      float wash = 1.-smoothstep(.08,.72+.35*sin(time*1.5+wind*6.),shoreDistance);
      float surge=smoothstep(.0,.95,sin(waveFront-.64));
      float lace=cloudNoise(p*9.2+wind*3.+time*.36);
      float power=seaState*seaState*(1.+.3*gust);
      float runup=1.-smoothstep(.12,1.6+2.*seaState,shoreDistance);
      float streak=texture2D(turbulence,p*.18+vec2(.023,-.017)*time).r;
      foam+=power*runup*(.35+breaker*.87+surge*.61)*smoothstep(.13,.62,streak+.22*lace);
      foam+=surge*(.42+.64*seaState+.38*gust)*(1.-smoothstep(.14,1.48,shoreDistance))*smoothstep(.12,.56,lace);
      foam += (wash*.86 + breaker*.74*(1.-smoothstep(.15,2.4,shoreDistance)))
        * smoothstep(.12,.63,grain) * coast;
    }
    if (motor>.02 && distance(p,boatCenter)<11.) {
      vec3 localSea = (worldToHull * vec4(world,1.)).xyz;
      float aft = localSea.z - 1.52;
      float churn = cloudNoise(localSea.xz*vec2(6.,3.) - vec2(0.,time*3.));
      float width = .32 + max(aft,0.)*.16;
      float trail = 1.-smoothstep(width*.32,width+.24,abs(localSea.x)+.24*churn);
      foam += motor*trail*smoothstep(-.14,.35,aft)*(1.-smoothstep(.8,9.,aft))*(.47+churn);
    }
    foam += wake.w * (.72 + wind * .62);
    foam += schoolRipple * .15;
    float roughSea=seaState*seaState;
    float whitecap=smoothstep(.085+.14*roughSea,.15+.26*roughSea,wave.x)
      *smoothstep(.56-.23*roughSea,.82,wind+.12*sin(dot(p,vec2(3.7,-2.6))-time*1.7));
    if(range<16. && distance(p,boatCenter)<2.6){
      vec3 hullPoint=(worldToHull*vec4(world,1.)).xyz;
      float rim=abs(hullPoint.x)-hullWidth(hullPoint);
      float bow=1.-smoothstep(.0,.95,abs(hullPoint.z+1.21));
      foam+=bow*(1.-smoothstep(.0,.47,abs(rim)))*(.36+wind)*(.65*motor+roughSea*smoothstep(.0,.24,hullPoint.y));
    }
    foam += whitecap * (0.04 + seaState * 0.65 + gust*.5) * (1.0 - smoothstep(15.0, 76.0, range));
    if (rain > 0.07 && range < 21.0) foam += rainRings(p) * rain * 0.22 * (1.0 - smoothstep(7.0, 21.0, range));
    vec3 foamColor = mix(vec3(0.18, 0.30, 0.36), vec3(0.80, 0.94, 0.88), daylight);
    above = mix(above, foamColor * (1.0 - rain * 0.22), clamp(foam, 0.0, 0.93));

    vec2 heading = ray.xz / max(0.001, length(ray.xz));
    vec3 horizon = skyGradient(vec3(heading.x, 0.0, heading.y));
    float haze = 1.0 - exp(-range * (0.0045 + rain * 0.0085 + mist*.043));
    above = mix(above, horizon, haze);

    vec3 below = vec3(0.);
    if (immersed > .001) {
      vec3 dir = -view;
      vec3 axis = shaftAxis(sun);
      vec3 deepTint = openWater(dir,diveDepth,axis,daylight,rain);
      float sunEnergy = daylight*smoothstep(.01,.28,sun.y)*(1.-rain*.54-cover*.39);
      // Snell's window and total internal reflection on the backs of waves.
      float windowEdge = smoothstep(.628,.705,dot(dir,normal));
      vec3 refracted = -refract(-sun,normal,.751);
      float alignment = max(0.,dot(refracted,dir));
      float sparkle = pow(alignment,390.)*4.6 + pow(alignment,32.)*.81;
      float bands = sunBands(dir,axis,cameraPosition,time);
      float ridges = lightNet(p*.84,time);
      float flicker = smoothstep(.02,.22,length(slope))*.45+.32*wind;
      vec3 glass = mix(vec3(.004,.055,.094)+vec3(.015,.15,.15)*flicker,vec3(.13,.69,.84),windowEdge)
        * (.20+.8*daylight)*(.69+.51*ridges+.72*normal.x+.32*flicker);
      glass += sunEnergy*vec3(1.34,1.18,.86)*sparkle;
      vec3 rays = vec3(.17,.53,.60)*sunEnergy*bands*(.24+pow(max(0.,dot(dir,axis)),2.));
      below = mix(deepTint,glass,exp(-range*.093)) + rays*exp(-range*.075);
    }
    gl_FragColor = vec4(mix(above, below, immersed), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
