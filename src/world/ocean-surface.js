import { waterColumn, waterline } from './water-column.js';
import { atmosphereGLSL } from './sky.js';
import { waveGLSL } from './waves.js';
import { wakeGLSL } from './wake.js';
import { boatWaterlineGLSL } from './boat-waterline.js';

export const surf=`
  float surfSet(float t){
    return .72+.34*sin(t*.24+sin(t*.11)*1.3);
  }
  float surfAlong(vec2 pos,float t){
    return sin(pos.x*.18-pos.y*.14+t*.16)*.55+sin(pos.x*.39+pos.y*.31)*.22;
  }
  float coastalBlend(float d,float state){
    return smoothstep(.42,.92,state)*(1.-smoothstep(2.2,7.2,d));
  }
  float swashCurve(float s){
    float up=pow(smoothstep(.0,.32,s),.72);
    float down=1.-pow(smoothstep(.32,.88,s),1.35);
    return s<.32?up:down;
  }
  float breakerLift(vec2 pos,float d,float t,float state,float gust){
    float setPulse=surfSet(t);
    float along=surfAlong(pos,t);
    float dWarp=d+.34*sqrt(max(0.,d));
    float cycle=fract(dWarp*.36+t*.24+along*.08);
    float rise=smoothstep(.06,.34,cycle);
    float fall=1.-smoothstep(.34,.78,cycle);
    float bore=rise*fall;
    float trough=smoothstep(.68,.92,cycle)*(1.-smoothstep(.92,1.,cycle));
    float shoalEnv=smoothstep(.15,1.4,d)*(1.-smoothstep(2.2,4.8+3.*state,d));
    float waveAmp=(.075+.24*state*state+.07*gust*state)*setPulse;
    float breaker=waveAmp*shoalEnv*(pow(bore,.85)*1.15-.28*trough);

    float s=fract(t*.24+along*.08);
    float swashReach=swashCurve(s)*setPulse*(.055+.24*state+.05*gust*state);
    float swashZone=1.-smoothstep(0.,2.8+1.2*state,d);
    return breaker+swashReach*swashZone;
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
  ${waveGLSL}
  ${wakeGLSL}
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    float waveDetail = 1.0 - smoothstep(42.0, 155.0, length(position.xz));
    float sVal = seaStrength(p.xz, time, seaState);
    float beach = 8.0;
    vec2 uvShore = vec2(p.x-coastBounds.x, coastBounds.y-p.z)/coastBounds.zw;
    if (min(uvShore.x,uvShore.y)>0. && max(uvShore.x,uvShore.y)<1.) {
      beach = texture2D(coastDistance,uvShore).r*8.;
    }
    float shoreCalm = 1.0 - coastalBlend(beach, seaState);
    p.xz += gerstnerHorizontal(p.xz, time, sVal) * waveDetail * shoreCalm;
    float swell = wavesAt(p.xz, time).x * sVal * waveDetail;
    p.y += swell + wakesAt(p.xz, time).x * waveDetail;
    if (min(uvShore.x,uvShore.y)>0. && max(uvShore.x,uvShore.y)<1.) {
      p.y += breakerLift(p.xz, beach, time, seaState, gust) - swell * coastalBlend(beach, seaState);
    }
    world = p.xyz;
    gl_Position = projectionMatrix * viewMatrix * p;
    waterClip=gl_Position.xyw;
  }
`;

export const oceanFragment = `
  ${waterline}
  varying vec3 waterClip;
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
    vec3 view = -normalize(ray);
    vec3 wave = wavesAt(p, time);
    vec4 wake = wakesAt(p, time);
    vec2 slope = (wave.yz * seaStrength(p, time, seaState) + wake.yz) * (1.0 - smoothstep(43.0, 153.0, range));
    vec2 surfUV=vec2(p.x-coastBounds.x,coastBounds.y-p.y)/coastBounds.zw;
    if(min(surfUV.x,surfUV.y)>0. && max(surfUV.x,surfUV.y)<1.){
      float dCoast=texture2D(coastDistance,surfUV).r*8.;
      float blend=max(coastalBlend(dCoast,seaState), (1.-smoothstep(1.6,4.2,dCoast))*.65);
      vec3 geometric=cross(dFdy(world),dFdx(world));
      vec2 coastalSlope=-geometric.xz/(abs(geometric.y)>.00001?geometric.y:1.);
      slope=mix(slope,clamp(coastalSlope,vec2(-1.5),vec2(1.5)),blend);
    }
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
    vec3 rainImpact = vec3(0.0);
    if (rain > 0.05 && range < 24.0) {
      float falloff = rain * (1.0 - smoothstep(8.0, 24.0, range));
      rainImpact = rainRipples(p) + rainRipples(p + vec2(3.71, -2.43));
      slope += rainImpact.xy * 0.11 * falloff;
    }
    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

    vec2 shoreUV = vec2(p.x - coastBounds.x, coastBounds.y - p.y) / coastBounds.zw;
    float shoreDistance = 8.;
    float coast = 0.0;
    float depth = 20.0;
    if (min(shoreUV.x, shoreUV.y) > 0.0 && max(shoreUV.x, shoreUV.y) < 1.0) {
      // Submerged Blender mesh boundaries should stay invisible in open water.
      shoreDistance = texture2D(coastDistance, shoreUV).r * 8.0;
      coast = 1.0 - smoothstep(1.6, 4.6, shoreDistance);
      if (shoreDistance < 6.) {
        depth = depthAt(shoreUV);
        if(depth < -.004) discard;
        depth=max(0.,depth);
      }
    }
    float wind = cloudNoise(p * 0.29 - time * vec2(0.12, 0.058));
    // Keep shoreline clipping shared. Only blend both views at the waterline.
    vec3 above=vec3(0.);
    if (immersed < 1.) {
      vec3 reflectionRay = reflect(-view, normal);
      vec3 reflection = skyGradient(reflectionRay);
      vec2 projection = cloudCoordinates(reflectionRay);
      float reflectedCloud = smoothstep(0.76 - cover * 0.49, 0.89 - cover * 0.38,
        cloudMass(projection));
      vec3 cloudReflectCol = mix(vec3(0.84, 0.90, 0.94), vec3(0.075, 0.115, 0.165), rain);
      cloudReflectCol = mix(cloudReflectCol, vec3(1.05, 0.56, 0.30), twilight * (1.0 - rain * 0.85));
      reflection = mix(reflection, cloudReflectCol * (0.12 + 0.88 * max(daylight, twilight * 0.55)),
        reflectedCloud * 0.62 * smoothstep(0.0, 0.24, reflectionRay.y));

      if(flash>.007){
        float lateral=dot(reflectionRay.xz,vec2(-sin(bearing),cos(bearing)));
        reflection+=vec3(.56,.76,1.)*strikeGlow(reflectionRay)*exp(-abs(lateral)*44.)*5.;
      }
      float angle = clamp(abs(dot(normal, view)), 0.0, 1.0);
      float fresnel = 0.044 + 0.85 * pow(1.0 - angle, 4.6);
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
      above = mix(pigment, reflection, fresnel);
      float glossy = max(0.0, dot(reflectionRay, sun));
      float daySpecular = (1.-shade*.78)* (1.0 - rain * 0.88) * smoothstep(-0.025, 0.28, sun.y);
      vec3 warm = mix(vec3(1.0, 0.94, 0.76), vec3(1.0, 0.50, 0.25), twilight * 0.65);
      above += warm * (0.18 * pow(glossy, 21.0) + .88 * pow(glossy, 185.0) + 2.4 * pow(glossy, 890.0)) * daySpecular;

      float backlight = pow(max(0.,dot(-view,sun)),3.) * smoothstep(.025,.14,wave.x);
      above += vec3(.028,.21,.17)*backlight*daySpecular*(1.-fresnel);
      float foam=0.;
      if (shoreDistance < 5.0 + 1.4 * seaState) {
        float setPulse = surfSet(time);
        float along = surfAlong(p, time);
        float dWarp = shoreDistance + 0.34 * sqrt(max(0.0, shoreDistance));
        float cycle = fract(dWarp * 0.36 + time * 0.24 + along * 0.08);
        // Thick frothy foam on the steep breaking crest.
        float crestBreak = smoothstep(0.22, 0.34, cycle) * (1.0 - smoothstep(0.35, 0.56, cycle));
        float breakZone = smoothstep(0.25, 1.15, shoreDistance) * (1.0 - smoothstep(1.8, 3.8 + 1.6 * seaState, shoreDistance));

        // Swash advancing lip + retreating lacy backwash on the beach.
        float s = fract(time * 0.24 + along * 0.08);
        float advancing = 1.0 - smoothstep(0.24, 0.40, s);
        float receding = smoothstep(0.28, 0.44, s) * (1.0 - smoothstep(0.68, 0.90, s));
        float lip = (1.0 - smoothstep(0.015, 0.14 + 0.08 * seaState, depth)) * smoothstep(0.0, 0.015, depth);
        float sheet = (1.0 - smoothstep(0.04, 0.24 + 0.12 * seaState, depth)) * smoothstep(0.002, 0.025, depth);

        float g1 = texture2D(turbulence, p * 0.46 + vec2(0.024, -0.016) * time).r;
        float g2 = texture2D(turbulence, p * 1.18 - vec2(0.031, 0.021) * time).r;
        float grain = 0.62 * g1 + 0.38 * g2;
        float denseLace = smoothstep(0.26, 0.66, grain + 0.10 * sin(cycle * 6.283));
        float thinLace = smoothstep(0.36, 0.78, grain - 0.14 * receding);

        float shoreStrength = (0.34 + 0.66 * smoothstep(0.05, 0.75, seaState)) * setPulse;
        foam = shoreStrength * (
          breakZone * crestBreak * denseLace * (0.72 + 0.35 * seaState)
          + lip * advancing * denseLace * 0.92
          + sheet * receding * thinLace * 0.55
        );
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
      if (rain > 0.07 && range < 24.0) foam += rainImpact.z * rain * 0.26 * (1.0 - smoothstep(8.0, 24.0, range));
      vec3 foamColor = mix(vec3(0.18, 0.30, 0.36), vec3(0.80, 0.94, 0.88), daylight);
      above = mix(above, foamColor * (1.0 - rain * 0.22), clamp(foam, 0.0, 0.93));

      vec2 heading = ray.xz / max(0.001, length(ray.xz));
      vec3 horizon = skyGradient(vec3(heading.x, 0.0, heading.y));
      float haze = 1.0 - exp(-range * (0.0045 + rain * 0.0085 + mist*.043));
      above = mix(above, horizon, haze);
    }

    vec3 below = vec3(0.);
    if (immersed > .001) {
      vec3 dir = -view;
      vec3 axis = shaftAxis(sun);
      vec3 deepTint = openWater(dir,diveDepth,axis,daylight,rain);
      float sunEnergy = daylight*smoothstep(.01,.32,sun.y)*(1.-rain*.48-cover*.43);
      // Snell's window and total internal reflection on the backs of waves.
      // Two oblique wind fronts. Mipmaps suppress subpixel glitter at grazing angles.
      vec2 driftUV=mat2(.86,.51,-.51,.86)*p;
      vec2 swellUV=driftUV*vec2(.26,.115)+time*vec2(-.081,.013)+wave.x*.23;
      vec2 chop=vec2(texture2D(turbulence,swellUV).r,
                     texture2D(turbulence,swellUV.yx*1.37+vec2(.3,time*.062)).r)-.5;
      vec2 detailUV=driftUV*vec2(.91,.57)+time*vec2(-.145,.076)+chop*.19;
      vec2 detail=vec2(texture2D(turbulence,detailUV).r,
                       texture2D(turbulence,detailUV.yx+.37).r)-.5;
      vec2 facet=(.54*chop+.29*detail)*(.65+.63*seaState);
      vec3 underside=normalize(normal+vec3(facet.x,0.,facet.y));
      float windowEdge = smoothstep(.659,.694,dot(dir,underside));
      vec3 skyRay=refract(dir,-underside,1.333);
      vec3 refracted = -refract(-sun,underside,.751);
      float alignment = max(0.,dot(refracted,dir));
      float sparkle = pow(alignment,390.)*4.6 + pow(alignment,32.)*.81;
      float bands = sunBands(dir,axis,cameraPosition,time);
      float flicker = smoothstep(.02,.22,length(slope))*.45+.32*wind;
      vec3 reflected=reflect(dir,underside);
      float bottomView=smoothstep(.02,.71,-reflected.y);
      vec3 mirrorWater=mix(deepTint*.36,vec3(.018,.40,.263)*(.12+.88*daylight),bottomView);
      mirrorWater+=vec3(.12,.18,.071)*sunEnergy*bottomView*exp(-diveDepth*.25);
      vec3 glass=mix(mirrorWater,skyGradient(skyRay)*vec3(.74,1.13,1.),windowEdge);
      glass += sunEnergy*vec3(1.34,1.18,.86)*(sparkle+1.6*pow(alignment,9.));
      // Broken reflections of the bright shallows on the undersides of waves.
      float glints=smoothstep(.092,.235,dot(underside.xz,vec2(.83,-.55))+.09*detail.x);
      glass+=sunEnergy*vec3(1.12,1.18,.91)*glints*(.76+flicker+windowEdge);
      vec3 rays = vec3(.17,.53,.60)*sunEnergy*bands*(.24+pow(max(0.,dot(dir,axis)),2.));
      below = mix(deepTint,glass,exp(-range*.093*opticalDensity)) + rays*exp(-range*.075*opticalDensity);
      below+=shallowRays(dir,axis,diveDepth,range,time,sunEnergy);
    }
    float alpha=1.;
    if(shoreDistance < 6.0 && immersed < 0.5){
      alpha *= smoothstep(-0.002, 0.042, depth);
    }
    if(practiceLure.y > -9999. && immersed < .1 && range<32.){
      float along=dot(practiceLure-world,-view);
      float depthToLure=max(0.,world.y-practiceLure.y);
      float radius=length(practiceLure-(world-view*along));
      float reveal=(1.-smoothstep(.095,.33,radius))*(1.-smoothstep(.13,1.12,depthToLure));
      alpha-=.61*reveal*smoothstep(-.075,.02,along);
    }
    gl_FragColor = vec4(mix(above, below, wetPixel(waterClip,immersed,time)), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
