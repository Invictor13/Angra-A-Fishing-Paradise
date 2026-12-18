import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carregarEspecie } from './natureza/carregador.js';
import turfMapUrl from '../../modelos/Natureza/gramas/tufo-grama/texturas/gramado-tapete.webp';

let cachedTurfTex = null;
export function getTurfCarpetTexture() {
  if (cachedTurfTex || typeof document === 'undefined') return cachedTurfTex;
  const loader = new THREE.TextureLoader();
  const tex = loader.load(turfMapUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  cachedTurfTex = tex;
  return tex;
}

const UP = new THREE.Vector3(0, 1, 0);
// Local horizontal coordinates in metres, relative to the portico centre.
export const porchLight=`
  vec2 porch=waterWorld.xz-vec2(-1.96,3.37);
  porch=mat2(.99749,.07082,-.07082,.99749)*porch;
  float edge=max(abs(porch.x)-1.89,abs(porch.y)-3.39);
  float shelter=(1.-smoothstep(-.6,.36,edge))*(1.-smoothstep(4.15,4.45,waterWorld.y));
  float lift=max(0.,waterWorld.y-1.82);
  float joint=1.-smoothstep(.0,.17,lift);
  float bfContact=1.;
  #ifdef CHAPEL_CAL
    vec2 floorUV=(waterWorld.xz+vec2(6.,.5))*.125;
    float floorAO=texture2D(porchAO,floorUV).r;
    bfContact=mix(1.,floorAO,joint*shelter*max(0.,waterWorldNormal.y));
    float wear=.48*plCoarse+.27*plFine+.25*floorAO;
    float spray=(1.-smoothstep(.0,.1+.36*wear,lift))*(1.-.91*max(0.,waterWorldNormal.y));
    float stain=smoothstep(.53,.85,wear*.73+plFine*.27)*spray;
    float chalk=dot(diffuseColor.rgb,vec3(.22,.68,.10));
    diffuseColor.rgb=vec3(1.,.964,.89)*clamp(.54+.81*chalk+.074*plFine,.54,.94);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.36,.28),stain);
    diffuseColor.rgb*=1.-.22*spray-.12*joint;
    vec2 slab=abs(fract(porch*1.72)-.5);
    float grout=smoothstep(.474,.5,max(slab.x,slab.y))*(1.-smoothstep(7.,18.,distance(cameraPosition,waterWorld)));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.68,.62,.54)*(1.-.24*grout),max(0.,waterWorldNormal.y)*joint);
  #endif
  #ifdef CHAPEL_WOOD
    diffuseColor.rgb=pow(max(vec3(0.),diffuseColor.rgb),vec3(.59))*1.48;
    float foot=1.-smoothstep(.0,.11,lift);
    diffuseColor.rgb*=1.-foot*.42;
  #endif
  diffuseColor.rgb*=bfContact*(1.-.055*shelter);
`;

export const bounceLight=`
  // Ground bounce is warmer beneath the tiles. Keep the solar shadow intact.
  float soffit=shelter*smoothstep(3.42,4.09,waterWorld.y);
  reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.84,.78,.72),shelter)*(1.-.36*soffit);
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.069,.049,.028)*waterDay*shelter*bfContact;
  reflectedLight.directDiffuse*=mix(vec3(1.),vec3(1.11,1.045,.975),waterDay*(1.-waterCover));
`;


/**
 * Classifies a Bonfim island material name into a photorealistic PBR surface kind.
 * @param {string} name
 * @returns {string} Surface category (`rock`, `turf`, `tuft`, `path`, `plaster`, `tile`, `concrete`, `oyster`, `foliage`, `bark`, or `''`).
 */
export function bonfimKind(name) {
  if(name==='Costão | Bonfim 7.2')return 'shore';
  if(name==='Patio_Bonfim')return 'threshold';
  if (!name) return '';
  if (name === 'BonfimOyster') return 'oyster';
  if (name === 'BonfimTuft') return 'tuft';
  if (name === 'BonfimFoliage' || name === 'BonfimFrond') return 'foliage';
  if (name === 'BonfimBark') return 'bark';
  if (name.startsWith('Costão |') || name.startsWith('Laje |') || name === 'Granito molhado' || name === 'Granito 5') return 'rock';
  if (name.startsWith('Gramado |') || name.startsWith('Transição |') || name === 'BonfimGrass') return 'turf';
  if (name === 'BonfimWalkStone') return 'walkstone';
  if (name.startsWith('Solo |') || name.startsWith('Caminho |')) return 'path';
  if (name.startsWith('Cal |') || name.startsWith('Muro |')) return 'plaster';
  if (name.startsWith('Telha |')) return 'tile';
  if (name === 'Cimento do cais' || name.startsWith('Escada |') || name.startsWith('Cinza |')) return 'concrete';
  return '';
}

export const bonfimLibrary = `
  float bfHash2(vec2 p) {
    vec3 n = fract(vec3(p.xyx) * vec3(0.1031, 0.1077, 0.0973));
    n += dot(n, n.yzx + 33.33);
    return fract((n.x + n.y) * n.z);
  }
  float bfNoise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(bfHash2(i), bfHash2(i + vec2(1.0, 0.0)), f.x),
               mix(bfHash2(i + vec2(0.0, 1.0)), bfHash2(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float bfFbm2(vec2 p) {
    return bfNoise2(p) * 0.56 + bfNoise2(p * 2.13 + 7.1) * 0.29 + bfNoise2(p * 4.67 - 3.4) * 0.15;
  }
  vec3 bfTriplanar(sampler2D tex, vec3 p, vec3 n, float scale) {
    vec3 w = pow(abs(normalize(n)), vec3(4.0));
    w /= max(0.0001, w.x + w.y + w.z);
    vec3 sp = p * scale;
    return texture2D(tex, sp.yz).rgb * w.x
         + texture2D(tex, sp.xz).rgb * w.y
         + texture2D(tex, sp.xy).rgb * w.z;
  }
`;

/**
 * Fragment color and height bump GLSL injected inside `#include <color_fragment>`.
 * @param {string} kind
 * @returns {string}
 */
export function bonfimPigment(kind) {
  if(kind==='shore')return `
    vec3 axisN=normalize(waterWorldNormal);
    vec3 stoneP=waterWorld;
    vec2 faultUV=vec2(dot(stoneP,vec3(.83,.31,.57)),dot(stoneP,vec3(-.31,.73,.87)));
    float macro=bfFbm2(faultUV*.61);
    vec3 plane=abs(axisN);
    plane*=plane;
    float grain=dot(plane,vec3(bfNoise2(stoneP.yz*68.),bfNoise2(stoneP.xz*68.),bfNoise2(stoneP.xy*68.)));
    float fracture=dot(plane,vec3(bfNoise2(stoneP.yz*6.),bfNoise2(stoneP.xz*6.),bfNoise2(stoneP.xy*6.)));
    vec2 faults=abs(fract(faultUV*vec2(.37,.24)+macro*.27+.023*fracture+.004*grain)-.5);
    float lineDist=min(faults.x,faults.y);
    float mask=smoothstep(.54,.79,macro+.24*fracture);
    float gap=mask*(1.-smoothstep(0.,.0035+min(.005,fwidth(lineDist)),lineDist));
    float rim=mask*(1.-smoothstep(.0,.041,lineDist));
    vec3 stUV=stoneP*.61;
    vec3 colorRock=bfTriplanar(bonfimRockAlbedo,stUV,axisN,1.);
    vec3 mineral=bfTriplanar(bonfimRockAlbedo,stoneP+vec3(2.9,4.,.2),axisN,2.17);
    vec2 arm=bfTriplanar(shoreArm,stUV,axisN,1.).rg;
    float crystal=dot(mineral,vec3(.29,.56,.15));
    vec3 granite=(colorRock*.73+mineral*.27)*mix(vec3(.48,.53,.61),vec3(1.37,1.32,1.28),macro);
    granite*=clamp(.39+crystal*3.1,.54,1.65);
    float h=waterWorld.y-seaLevel;
    float peak=texture2D(highWaterMap,(waterWorld.xz+vec2(16.,40.))/vec2(32.,64.)).r*2.-1.;
    float level=h+.095*(fracture-.5)+.04*(grain-.5);
    float damp=max(waterRain*.87,1.-smoothstep(peak+.025,peak+.27+.24*waterSea,level));
    float lichen=smoothstep(.61,.76,fracture*.43+macro*.23+grain*.33+crystal*.29)
      *smoothstep(.43,.94,level);
    vec3 rust=mix(vec3(.14,.117,.056),vec3(.48,.271,.064),grain);
    granite=mix(granite,rust,lichen*.67);
    float salt=1.-smoothstep(.26,.78,level+.18*macro);
    float algal=salt*smoothstep(.29,.68,fracture+.13*grain);
    granite=mix(granite,vec3(.048,.058,.019)*(.4+1.3*grain),algal*.69);
    granite*=mix(.63,1.,arm.r)*(.82+.36*grain)*(1.-.36*gap-.11*rim);
    granite*=1.-.34*damp-.13*salt;
    float shells=smoothstep(.89,1.04,grain*.64+fracture*.52)*salt*smoothstep(-.76,-.18,level);
    diffuseColor.rgb=mix(granite,vec3(.48,.4,.29)*(.55+crystal),shells);
    float bonfimBump=.007*crystal-.009*rim-.004*gap+.004*shells+.002*lichen;
  `;
  if (!kind) return '';
  if (kind === 'rock') {
    return `
      float bonfimBump = 0.0;
      vec3 bfN = normalize(waterWorldNormal);
      float bfMacro = bfFbm2(waterWorld.xz * 0.31 + waterWorld.y * 0.19);
      float bfMed = bfFbm2(waterWorld.xz * 1.45 + waterWorld.y * 0.85);
      float bfFine = bfNoise2(waterWorld.xz * 8.4 + waterWorld.y * 5.2);
      float bfCrackle = bfNoise2(waterWorld.xz * 26.0 + waterWorld.y * 19.0);
      vec3 graniteCol = mix(vec3(0.32, 0.29, 0.25), vec3(0.56, 0.51, 0.44), bfMacro * 0.65 + bfMed * 0.35);
      #ifdef BONFIM_ROCK_TEX
        vec3 texA = bfTriplanar(bonfimRockAlbedo, waterWorld, bfN, 0.28);
        vec3 texB = bfTriplanar(bonfimRockAlbedo, waterWorld + vec3(3.1, 1.7, 5.4), bfN, 1.05);
        float texLuma = dot(texA * 0.6 + texB * 0.4, vec3(0.30, 0.58, 0.12));
        graniteCol = mix(graniteCol, graniteCol * (0.62 + 0.92 * texLuma), 0.72);
        bonfimBump += (texLuma - 0.45) * 0.022;
      #endif
      float hSea = waterWorld.y - seaLevel;
      float tideJitter = (bfMed - 0.5) * 0.34 + (bfMacro - 0.5) * 0.24;
      float oysterZone = smoothstep(-0.55, -0.04, hSea + tideJitter * 0.4)
                       * (1.0 - smoothstep(0.68, 1.24 + tideJitter, hSea));
      float shelfPocket = smoothstep(0.28, 0.74, bfMed * 0.6 + bfFine * 0.4 + 0.18 * (1.0 - abs(bfN.y)));
      float oysterMask = clamp(oysterZone * shelfPocket, 0.0, 1.0);
      float shellRim = smoothstep(0.76, 0.94, bfCrackle * 0.7 + bfFine * 0.3) * oysterMask;
      vec3 oysterBrown = mix(vec3(0.21, 0.125, 0.072), vec3(0.41, 0.245, 0.138), bfFine);
      oysterBrown = mix(oysterBrown, vec3(0.70, 0.63, 0.52), shellRim * 0.62);
      float algaeBand = smoothstep(-0.48, -0.05, hSea) * (1.0 - smoothstep(0.06, 0.32 + 0.14 * bfMed, hSea));
      vec3 darkAlgae = vec3(0.11, 0.13, 0.07) * (0.7 + 0.6 * bfFine);
      float splashWet = 1.0 - smoothstep(0.24 + 0.25 * waterSea, 0.78 + 0.35 * waterSea, hSea + 0.12 * (bfMed - 0.5));
      float topBleach = smoothstep(1.25, 2.35, hSea) * smoothstep(0.42, 0.85, bfN.y);
      vec3 rockFinal = mix(graniteCol, oysterBrown, oysterMask * 0.90);
      rockFinal = mix(rockFinal, darkAlgae, algaeBand * 0.58);
      rockFinal = mix(rockFinal, rockFinal * vec3(1.18, 1.15, 1.09), topBleach * 0.45);
      rockFinal *= 1.0 - 0.28 * splashWet;
      diffuseColor.rgb = mix(diffuseColor.rgb * 0.35, rockFinal, 0.88);
      bonfimBump += oysterMask * (bfCrackle * 0.018 + bfFine * 0.010);
    `;
  }
  if (kind === 'concrete') {
    return `
      float bonfimBump = 0.0;
      float bfGrain = bfFbm2(waterWorld.xz * 2.4 + waterWorld.y * 3.1);
      float bfFine = bfNoise2(waterWorld.xz * 18.0 + waterWorld.y * 14.0);
      float bfPore = bfNoise2(waterWorld.xz * 42.0 + waterWorld.y * 31.0);
      vec3 conc = diffuseColor.rgb * (0.82 + 0.28 * bfGrain + 0.09 * bfPore);
      float hSea = waterWorld.y - seaLevel;
      float pilingMask = smoothstep(-0.45, -0.05, hSea) * (1.0 - smoothstep(0.45, 0.82 + 0.15 * bfGrain, hSea));
      float crustShell = smoothstep(0.42, 0.78, bfFine * 0.6 + bfPore * 0.4) * pilingMask;
      vec3 barnacleCol = mix(vec3(0.22, 0.135, 0.082), vec3(0.44, 0.275, 0.16), bfPore);
      barnacleCol = mix(barnacleCol, vec3(0.68, 0.62, 0.54), smoothstep(0.78, 0.95, bfPore) * 0.55);
      conc = mix(conc, barnacleCol, crustShell * 0.84);
      float wetBase = 1.0 - smoothstep(0.18 + 0.16 * waterSea, 0.58 + 0.22 * waterSea, hSea);
      diffuseColor.rgb = conc * (1.0 - 0.26 * wetBase);
      bonfimBump = 0.005 * bfPore + 0.014 * crustShell;
    `;
  }
  if(kind==='threshold')return `
    vec2 walk=mat2(.99749,.07082,-.07082,.99749)*(waterWorld.xz-vec2(-1.72,6.85));
    float grain=bfNoise2(walk*58.);
    float fleck=bfFbm2(walk*7.);
    vec2 paver=walk*vec2(1.74,2.5);
    paver.x+=floor(paver.y)*.5;
    paver+=.045*(fleck-.5);
    float stoneSeed=bfHash2(floor(paver));
    vec2 rect=abs(fract(paver)-.5);
    float seam=1.-smoothstep(.427,.497,max(rect.x,rect.y)+grain*.026);
    float edgeDist=max(abs(walk.x)-1.48,walk.y-.82)+.24*(fleck-.5)+.06*(grain-.5);
    if(edgeDist>.0)discard;
    float path=1.-smoothstep(-.19,.0,edgeDist);
    float contact=smoothstep(-.04,.22,walk.y);
    vec3 stone=vec3(.37,.308,.234)*(.52+stoneSeed*.53+fleck*.31+grain*.23);
    vec3 soil=mix(vec3(.22,.164,.094),vec3(.39,.345,.18),fleck);
    diffuseColor.rgb=mix(soil,stone,path*seam)*(.48+.52*contact);
    float bonfimBump=.012*path*seam+.005*fleck+.002*grain;
  `;
  if (kind === 'turf') {
    return `
      float bonfimBump = 0.0;
      float gfMacro = bfFbm2(waterWorld.xz * 0.26);
      float gfMed = bfFbm2(waterWorld.xz * 1.35 + 4.2);
      vec2 gfUV = waterWorld.xz + vec2(-.52,.31)*waterWorld.y;
      float gfClump = bfNoise2(gfUV*8.7 + gfMed*2.0);
      float gfBlade = bfNoise2(gfUV * 27.0);
      float gfDry = smoothstep(.36,.72,.34*gfMacro+.38*gfMed+.28*gfClump);
      vec3 turfSample = texture2D(bonfimTurfMap, waterWorld.xz * 1.45).rgb;
      vec3 macroTone = mix(vec3(0.68, 0.78, 0.64), vec3(1.16, 1.10, 0.78), 1.0 - gfDry * 0.78);
      vec3 lush = turfSample * macroTone;
      vec2 porchD = (waterWorld.xz - vec2(-0.6, 6.2)) / vec2(2.6, 3.2);
      float porchDist = length(porchD) + (gfMed - 0.5) * 0.34;
      float wornPatch = 1.0 - smoothstep(0.62, 1.18, porchDist);
      vec3 wornSoil = mix(vec3(0.42, 0.31, 0.19), vec3(0.56, 0.43, 0.27), gfBlade * 0.7 + gfMed * 0.3);
      float walkZ = clamp((waterWorld.z + 9.6) / 16.4, 0.0, 1.0);
      float walkX = 0.60 + 0.92 * walkZ + 1.65 * walkZ * walkZ;
      float gateFlare = exp(-pow((waterWorld.z + 4.9) / 1.15, 2.0));
      float walkSpan = 1.12 + 1.10 * gateFlare;
      float walkDist = abs(waterWorld.x - (walkX + 0.85 * gateFlare)) - walkSpan + (gfMed - 0.5) * 0.38;
      float walkSoilMask = (1.0 - smoothstep(-0.25, 0.35, walkDist)) * smoothstep(-10.2, -8.5, waterWorld.z) * (1.0 - smoothstep(6.2, 7.6, waterWorld.z));
      vec3 jointSoil = mix(vec3(0.28, 0.27, 0.16), vec3(0.38, 0.34, 0.21), gfBlade * 0.65 + gfMed * 0.35);
      diffuseColor.rgb = mix(lush, wornSoil, wornPatch * 0.88);
      diffuseColor.rgb = mix(diffuseColor.rgb, jointSoil, walkSoilMask * 0.22);
      float gfSlope = smoothstep(.14,.65,waterWorldNormal.y);
      float gfEdge = waterWorld.y+.46*(gfClump-.5)+.21*(gfBlade-.5)+.32*(gfMed-.5);
      float gfCover = smoothstep(.38,1.04,gfEdge);
      vec3 gfSand = mix(vec3(.24,.182,.105),vec3(.63,.54,.37),1.-smoothstep(.22,.73,gfEdge));
      vec3 gfBank = mix(gfSand,vec3(.122,.107,.079),smoothstep(.52,1.15,gfEdge));
      gfBank *= .56+.52*gfBlade;
      diffuseColor.rgb=mix(gfBank,diffuseColor.rgb,gfSlope*gfCover);
      bonfimBump = .008*(turfSample.g - 0.35) + .006*gfClump;
    `;
  }
  if (kind === 'tuft') {
    return `
      float bonfimBump = 0.0;
      float gfMacro = bfFbm2(waterWorld.xz * 0.26);
      float gfMed = bfFbm2(waterWorld.xz * 1.35 + 4.2);
      vec3 turfMatch = mix(vec3(0.175, 0.30, 0.078), vec3(0.35, 0.48, 0.13), gfMacro * 0.65 + gfMed * 0.35);
      diffuseColor.rgb = diffuseColor.rgb * turfMatch * 1.28;
    `;
  }
  if (kind === 'walkstone') {
    return `
      float bonfimBump = 0.0;
      vec3 axisN = normalize(waterWorldNormal);
      vec3 stUV = waterWorld * 1.18;
      float sMacro = bfFbm2(waterWorld.xz * 1.55);
      float sCrack = bfFbm2(waterWorld.xz * 4.8 + sMacro * 1.9);
      float sGrain = bfNoise2(waterWorld.xz * 34.0 + waterWorld.y * 14.0);
      float sMicro = bfNoise2(waterWorld.xz * 82.0);
      vec3 stoneTone = diffuseColor.rgb;
      #ifdef BONFIM_ROCK_TEX
        vec3 stTexA = bfTriplanar(bonfimRockAlbedo, waterWorld, axisN, 0.85);
        vec3 stTexB = bfTriplanar(bonfimRockAlbedo, waterWorld + vec3(2.3, 0.7, 4.1), axisN, 2.45);
        float stLuma = dot(stTexA * 0.58 + stTexB * 0.42, vec3(0.30, 0.58, 0.12));
        float crystal = smoothstep(0.55, 0.85, stLuma);
        stoneTone *= mix(0.68, 1.32, clamp(stLuma * 1.48, 0.0, 1.0));
        stoneTone += vec3(0.05, 0.052, 0.048) * crystal;
        bonfimBump += (stLuma - 0.46) * 0.042;
      #endif
      float fissure = 1.0 - smoothstep(0.0, 0.08, abs(sCrack - 0.5));
      float mica = smoothstep(0.74, 0.94, sGrain * 0.6 + sMicro * 0.4);
      stoneTone *= mix(1.0, 0.64, fissure * 0.65);
      stoneTone = mix(stoneTone, stoneTone * 0.58, mica * 0.45);
      stoneTone *= 0.88 + 0.22 * sMacro + 0.14 * (sGrain - 0.5);
      #ifdef BONFIM_ROCK_RELIEF
        vec2 stArm = bfTriplanar(shoreArm, stUV, axisN, 1.0).rg;
        stoneTone *= mix(0.68, 1.06, stArm.r);
      #endif
      diffuseColor.rgb = stoneTone;
      bonfimBump += 0.011 * (sGrain - 0.5) + 0.005 * (sMicro - 0.5) - 0.012 * fissure;
    `;
  }
  if (kind === 'path') {
    return `
      float bonfimBump = 0.0;
      float pNoise = bfFbm2(waterWorld.xz * 1.9);
      float pGrit = bfNoise2(waterWorld.xz * 24.0);
      #ifdef BONFIM_ROCK_TEX
        vec3 pTex = bfTriplanar(bonfimRockAlbedo, waterWorld, normalize(waterWorldNormal), 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.85, diffuseColor.rgb * (0.65 + 0.75 * pTex), 0.65);
      #endif
      diffuseColor.rgb *= 0.80 + 0.28 * pNoise + 0.12 * pGrit;
      bonfimBump = 0.008 * (pGrit - 0.5) + 0.006 * pNoise;
    `;
  }
  if (kind === 'plaster') {
    return `
      float bonfimBump = 0.0;
      vec2 wallPlane=abs(waterWorldNormal.y)>.72?waterWorld.xz:vec2(waterWorld.x+waterWorld.z,waterWorld.y);
      float plCoarse = bfNoise2(wallPlane*vec2(3.2,6.));
      float plFine = bfNoise2(wallPlane*vec2(26.,18.));
      float plinthDamp = (1.0 - smoothstep(1.35, 2.25, waterWorld.y - seaLevel)) * (0.45 + 0.55 * plCoarse);
      diffuseColor.rgb *= 0.90 + 0.12 * plCoarse + 0.06 * plFine;
      diffuseColor.rgb *= 1.0 - 0.11 * plinthDamp;
      bonfimBump = 0.0025 * plFine;
    `;
  }
  if (kind === 'tile') {
    return `
      float bonfimBump = 0.0;
      float moss = smoothstep(.63,.84,bfFbm2(waterWorld.xz*1.68));
      diffuseColor.rgb=(diffuseColor.rgb+vec3(.052,.023,.011))*mix(vec3(1.7,1.66,1.46),vec3(.7,1.1,.82),moss);
      bonfimBump = 0.003 * bfNoise2(waterWorld.xz * 16.0);
    `;
  }
  if (kind === 'oyster') {
    return `
      float bonfimBump = 0.0;
      float oNoise = bfNoise2(waterWorld.xz * 28.0 + waterWorld.y * 34.0);
      float oRib = 0.5 + 0.5 * sin(waterWorld.y * 95.0 + oNoise * 4.5);
      vec3 shellBase = mix(vec3(0.24, 0.145, 0.088), vec3(0.46, 0.31, 0.195), oNoise * 0.65 + oRib * 0.35);
      diffuseColor.rgb = mix(diffuseColor.rgb, shellBase, 0.75) * (0.85 + 0.28 * oRib);
      bonfimBump = 0.006 * oRib;
    `;
  }
  if (kind === 'bark') {
    return `
      float bVar = bfNoise2(waterWorld.xz * 3.1 + waterWorld.y * 2.4);
      float bonfimBump = .021*diffuseColor.g+.004*bVar;
      float lichen = smoothstep(.61,.82,bVar+.17*bfNoise2(waterWorld.xz*32.+waterWorld.y*23.));
      diffuseColor.rgb = mix(diffuseColor.rgb*(.87+.34*bVar),vec3(.24,.248,.162),.43*lichen);
    `;
  }
  if (kind === 'foliage') {
    return `
      float bonfimBump = 0.0;
      float fVar = bfNoise2(waterWorld.xz * 2.4 + waterWorld.y * 1.9);
      diffuseColor.rgb *= mix(vec3(.70,.72,.84),vec3(1.14,1.02,.91),fVar);
    `;
  }
  return '';
}

/**
 * Roughness modulation GLSL injected inside `#include <roughnessmap_fragment>`.
 * @param {string} kind
 * @returns {string}
 */
export function bonfimRoughness(kind) {
  if(kind==='shore')return `roughnessFactor=mix(clamp(arm.g,.57,.96),.23+.14*grain,damp)+.06*shells;`;
  if (!kind) return '';
  if (kind === 'rock') {
    return `
      roughnessFactor = mix(0.88, 0.20, splashWet * 0.85);
      roughnessFactor = mix(roughnessFactor, 0.92, oysterMask * 0.7);
    `;
  }
  if (kind === 'concrete') return `roughnessFactor = mix(0.84, 0.24, wetBase * 0.82);`;
  if (kind === 'walkstone') return `
    #ifdef BONFIM_ROCK_RELIEF
      roughnessFactor = clamp(stArm.g, 0.58, 0.95);
    #else
      roughnessFactor = 0.88;
    #endif
  `;
  if (kind === 'turf') return `roughnessFactor = mix(0.86, 0.94, wornPatch);`;
  if (kind === 'tuft') return `roughnessFactor = 0.84;`;
  if (kind === 'tile') return `roughnessFactor = clamp(roughnessFactor,.46,.91);`;
  if (kind === 'plaster') return `roughnessFactor = clamp(roughnessFactor,.62,.96);`;
  if (kind === 'oyster') return `roughnessFactor = 0.76;`;
  return '';
}

/**
 * Tangent-free screen-space derivative normal perturbation GLSL injected after `#include <normal_fragment_maps>`.
 * @param {string} kind
 * @returns {string}
 */
export function bonfimNormal(kind) {
  if (!kind || kind === 'foliage' || kind === 'tuft') return '';
  return `
    ${kind==='shore'||kind==='walkstone'?`
      ${kind==='walkstone'?'#ifdef BONFIM_ROCK_RELIEF':''}
      vec3 weights=pow(abs(axisN),vec3(4.));
      weights/=max(dot(weights,vec3(1.)),.0001);
      vec2 nx=texture2D(shoreRelief,stUV.yz).xy*2.-1.;
      vec2 ny=texture2D(shoreRelief,stUV.xz).xy*2.-1.;
      vec2 nz=texture2D(shoreRelief,stUV.xy).xy*2.-1.;
      vec3 deltaN=weights.x*vec3(0.,nx)+weights.y*vec3(ny.x,0.,ny.y)+weights.z*vec3(nz,0.);
      deltaN-=axisN*dot(axisN,deltaN);
      normal=normalize(normal+mat3(viewMatrix)*deltaN*${kind==='walkstone'?'.95':'.78'});
      ${kind==='walkstone'?'#endif':''}
    `:''}
    vec3 bDpX = dFdx(waterWorld), bDpY = dFdy(waterWorld);
    vec2 bDh = vec2(dFdx(bonfimBump), dFdy(bonfimBump));
    vec3 bRx = cross(mat3(viewMatrix) * bDpY, normal);
    vec3 bRy = cross(normal, mat3(viewMatrix) * bDpX);
    float bDet = dot(mat3(viewMatrix) * bDpX, bRx);
    vec3 bGrad = sign(bDet) * (bDh.x * bRx + bDh.y * bRy) / max(1e-8, abs(bDet));
    float bFade = 1.0 - smoothstep(26.0, 62.0, distance(cameraPosition, waterWorld));
    normal = normalize(normal - bFade * bGrad / (1.0 + length(bGrad)));
  `;
}

// ---------------------------------------------------------------------------
// Procedural botanical & bark CanvasTextures
// ---------------------------------------------------------------------------

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawAlmondLeaf(ctx, x, y, len, wid, angle, hueShift) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const grad = ctx.createLinearGradient(0, 0, 0, -len);
  const g1 = Math.round(105 + hueShift * 28);
  const g2 = Math.round(161 + hueShift * 28);
  grad.addColorStop(0, `rgb(${Math.round(74 + hueShift * 18)},${g1},${Math.round(36 + hueShift * 10)})`);
  grad.addColorStop(1, `rgb(${Math.round(118 + hueShift * 22)},${g2},${Math.round(54 + hueShift * 12)})`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  // Broad obovate shape of Terminalia catappa
  ctx.bezierCurveTo(-wid * 0.42, -len * 0.25, -wid * 0.98, -len * 0.56, -wid * 0.52, -len * 0.88);
  ctx.quadraticCurveTo(0, -len * 1.04, wid * 0.52, -len * 0.88);
  ctx.bezierCurveTo(wid * 0.98, -len * 0.56, wid * 0.42, -len * 0.25, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.clip();
  const fold = ctx.createLinearGradient(-wid*.68,0,wid*.68,0);
  fold.addColorStop(0,'rgba(33,42,18,.24)');
  fold.addColorStop(.48,'rgba(236,244,163,.14)');
  fold.addColorStop(.51,'rgba(14,41,20,.24)');
  fold.addColorStop(1,'rgba(221,201,122,.13)');
  ctx.fillStyle = fold;
  ctx.fillRect(-wid,-len,wid*2,len);
  const speck = makeRng(Math.round(len*113+angle*791));
  for(let i=0;i<65;i++){
    ctx.fillStyle = i%4 ? 'rgba(37,53,17,.13)' : 'rgba(224,186,85,.28)';
    ctx.beginPath();
    ctx.arc((speck()-.5)*wid*1.4,-speck()*len,.3+speck()*wid*.033,0,Math.PI*2);
    ctx.fill();
  }

  // Midrib and lateral feather veins
  ctx.strokeStyle = 'rgba(202, 224, 118, 0.65)';
  ctx.lineWidth = Math.max(1.2, len * 0.018);
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(0, -len * 0.92);
  ctx.stroke();

  ctx.lineWidth = Math.max(0.8, len * 0.008);
  ctx.strokeStyle = 'rgba(186, 212, 104, 0.36)';
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    const py = -len * (0.14 + 0.72 * t);
    const spread = wid * (0.28 + 0.34 * Math.sin(t * Math.PI));
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.quadraticCurveTo(-spread * 0.5, py - len * 0.05, -spread, py - len * 0.11);
    ctx.moveTo(0, py);
    ctx.quadraticCurveTo(spread * 0.5, py - len * 0.05, spread, py - len * 0.11);
    ctx.stroke();
  }
  ctx.restore();
}

function createAlmondLeafTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  const leaves = [
    [256, 330, 255, 86, -0.04, 0.45],
    [256, 330, 225, 76, -0.68, 0.15],
    [256, 330, 228, 78, 0.64, 0.3],
    [256, 332, 195, 68, -1.32, -0.1],
    [256, 332, 198, 70, 1.28, 0.0],
    [256, 336, 155, 56, -2.02, -0.2],
    [256, 336, 158, 56, 2.04, -0.15],
  ];
  const random = makeRng(73101);
  const shoots = [[157,247,-.82,.61],[307,170,.38,.58],[367,320,1.19,.54],[190,357,-1.32,.48],[257,289,.07,.65]];
  for(const [x,y] of shoots){
    ctx.beginPath();
    ctx.moveTo(256,328);
    ctx.quadraticCurveTo((256+x)*.5, y+42, x,y);
    ctx.strokeStyle='#635137';
    ctx.lineWidth=4;
    ctx.stroke();
  }
  for(const [x,y,angle,size] of shoots){
    for(const [,,len,w,a,hue] of leaves){
      const scale=size*(.78+.36*random());
      drawAlmondLeaf(ctx,x,y,len*scale,w*scale,angle+a+.36*(random()-.5),hue+random()*.55-.32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createRestingaTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + (i % 3) * 0.22;
    const dist = 14 + (i % 4) * 23;
    const cx = 128 + Math.cos(a) * dist;
    const cy = 128 + Math.sin(a) * dist * 0.85;
    const len = 36 + (i % 3) * 14;
    const wid = 18 + (i % 2) * 5;
    drawAlmondLeaf(ctx, cx, cy + len * 0.4, len, wid, a + Math.PI * 0.5, (i % 5) * 0.16 - 0.2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates an alpha-cutout Manacá-da-serra flower spray texture with simultaneous
 * white, blush-pink, and vibrant magenta 5-petal star blossoms over green foliage.
 */
function createManacaBlossomTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  // Underlying fresh green Manacá foliage leaves
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.2;
    const dist = 42 + (i % 3) * 54;
    drawAlmondLeaf(ctx, 256 + Math.cos(a) * dist, 256 + Math.sin(a) * dist + 22, 92, 42, a + 1.2, 0.15);
  }

  // Abundant 5-petal Manacá blossoms (white -> rose pink -> deep magenta)
  const palettes = [
    { outer: '#d63e9e', inner: '#f38bcc', core: '#fff4c8' },
    { outer: '#eb6bb8', inner: '#ffd1ea', core: '#fff6d4' },
    { outer: '#f7b2d9', inner: '#fff5fb', core: '#ffe89a' },
    { outer: '#ffffff', inner: '#fff0f7', core: '#ffd984' },
  ];
  const flowers = [
    [256, 248, 52, 0], [182, 198, 46, 1], [332, 194, 48, 2], [204, 326, 48, 3],
    [322, 318, 46, 0], [134, 268, 42, 2], [382, 256, 44, 1], [254, 136, 44, 3],
    [262, 378, 42, 1], [156, 146, 36, 0], [362, 142, 36, 2], [148, 356, 36, 1],
    [364, 366, 36, 3], [218, 252, 38, 2], [298, 260, 38, 0], [248, 196, 36, 1],
  ];
  for (let fi = 0; fi < flowers.length; fi++) {
    const [fx, fy, r, pi] = flowers[fi];
    const pal = palettes[pi];
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(fi * 0.7);
    for (let p = 0; p < 5; p++) {
      ctx.save();
      ctx.rotate((p / 5) * Math.PI * 2);
      const pg = ctx.createRadialGradient(0, -r * 0.38, r * 0.06, 0, -r * 0.45, r * 0.65);
      pg.addColorStop(0, pal.inner);
      pg.addColorStop(1, pal.outer);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.08);
      ctx.bezierCurveTo(-r * 0.36, -r * 0.25, -r * 0.46, -r * 0.78, 0, -r);
      ctx.bezierCurveTo(r * 0.46, -r * 0.78, r * 0.36, -r * 0.25, 0, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBarkTexture(ringed = false) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = ringed ? '#7d705e' : '#655949';
  ctx.fillRect(0, 0, 256, 256);
  const random = makeRng(ringed ? 731 : 732);
  if(ringed) ctx.transform(0,1,1,0,0,0);
  // Wrap both ends of each fissure, including the lighter raised edge.
  for(let i=0;i<620;i++){
    const x=random()*256, y=random()*256;
    const length=ringed && i<32 ? 256 : 5+random()*67;
    const width=.4+random()*(i<120 ? 4 : 1.4);
    const phase=random()*6.28;
    for(const dx of [-256,0,256]) for(const dy of [-256,0]){
      const path = new Path2D();
      for(let j=0;j<=12;j++){
        const v=y+dy+j*length/12;
        const u=x+dx+Math.sin(v*Math.PI/32+phase)*2+Math.sin(v*Math.PI/8)*.65;
        path.lineTo(u,v);
      }
      ctx.strokeStyle='rgba(31,23,16,.38)';
      ctx.lineWidth=width;
      ctx.stroke(path);
      ctx.save();
      ctx.translate(width*.68,0);
      ctx.strokeStyle='rgba(213,195,158,.33)';
      ctx.lineWidth=width*.55;
      ctx.stroke(path);
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy=4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Deterministic RNG & Fast Triangle/Raycast Samplers
// ---------------------------------------------------------------------------

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hitMaterialName(hit) {
  const mat = hit.object?.material;
  if (!mat) return '';
  if (Array.isArray(mat)) {
    const idx = hit.face?.materialIndex ?? 0;
    return mat[idx]?.name || '';
  }
  return mat.name || '';
}

function forEachMaterialTriangle(model, matPredicate, onTriangle) {
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const triN = new THREE.Vector3();

  model.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    if (obj.name.startsWith('Veg_') && obj.name !== 'Veg_Bonfim_Arvores_e_Fragmentos') return;
    const geo = obj.geometry;
    const pos = geo?.attributes?.position;
    if (!pos) return;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const groups = Array.isArray(obj.material) && geo.groups?.length
      ? geo.groups
      : [{ start: 0, count: geo.index ? geo.index.count : pos.count, materialIndex: 0 }];

    const mw = obj.matrixWorld;
    const idxAttr = geo.index;

    for (const grp of groups) {
      const mName = mats[grp.materialIndex]?.name || '';
      if (!matPredicate(mName)) continue;
      const end = grp.start + grp.count;
      for (let i = grp.start; i + 2 < end; i += 3) {
        const ia = idxAttr ? idxAttr.getX(i) : i;
        const ib = idxAttr ? idxAttr.getX(i + 1) : i + 1;
        const ic = idxAttr ? idxAttr.getX(i + 2) : i + 2;
        vA.fromBufferAttribute(pos, ia).applyMatrix4(mw);
        vB.fromBufferAttribute(pos, ib).applyMatrix4(mw);
        vC.fromBufferAttribute(pos, ic).applyMatrix4(mw);
        e1.subVectors(vB, vA);
        e2.subVectors(vC, vA);
        triN.crossVectors(e1, e2);
        const dblArea = triN.length();
        if (dblArea < 1e-6) continue;
        triN.divideScalar(dblArea);
        onTriangle(vA, vB, vC, triN, dblArea * 0.5);
      }
    }
  });
}

function makeRaycasterTargets(model) {
  const targets = [];
  model.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    if (obj.name.startsWith('Veg_') && obj.name !== 'Veg_Bonfim_Arvores_e_Fragmentos') return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    if (mats.some((m) => {
      const n = m?.name || '';
      return n.startsWith('Gramado |') || n.startsWith('Transição |') || n.startsWith('Costão |') || n.startsWith('Laje |') || n === 'Sedimento costeiro';
    })) {
      targets.push(obj);
    }
  });
  return targets;
}

function raycastSurface(raycaster, targets, x, z, predicate) {
  raycaster.set(new THREE.Vector3(x, 12, z), new THREE.Vector3(0, -1, 0));
  const hits = raycaster.intersectObjects(targets, false);
  for (const hit of hits) {
    if (!hit.face) continue;
    const matName = hitMaterialName(hit);
    if (!predicate(matName, hit)) continue;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
    return { point: hit.point, normal: n, matName };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Procedural Geometry Builders
// ---------------------------------------------------------------------------

export function createGrassTuftGeometry() {
  const blades = [];
  const specs = [
    { x: 0.0, z: 0.0, rot: 0.1, h: 0.105, lean: 0.036, w: 0.017 },
    { x: -0.024, z: 0.018, rot: 1.4, h: 0.09, lean: 0.044, w: 0.016 },
    { x: 0.026, z: -0.016, rot: 2.7, h: 0.095, lean: 0.042, w: 0.016 },
    { x: -0.016, z: -0.026, rot: 4.1, h: 0.078, lean: 0.038, w: 0.015 },
    { x: 0.020, z: 0.024, rot: 5.2, h: 0.084, lean: 0.040, w: 0.015 },
  ];
  for (const b of specs) {
    const g = new THREE.PlaneGeometry(b.w, b.h, 1, 3);
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const nx = Math.sin(b.rot) * 0.25;
    const nz = Math.cos(b.rot) * 0.25;
    const nLen = Math.hypot(nx, 1.0, nz);
    for (let i = 0; i < pos.count; i++) {
      // Float32 rounding can put the root just below zero before pow().
      const yNorm = THREE.MathUtils.clamp((pos.getY(i) + b.h * 0.5) / b.h,0,1);
      const taper = 1 - Math.pow(yNorm, 1.3) * 0.88;
      pos.setX(i, pos.getX(i) * taper);
      pos.setY(i, yNorm * b.h);
      pos.setZ(i, Math.pow(yNorm, 1.7) * b.lean);
      // Upward-biased blade normals prevent harsh black grazing backfaces
      norm.setXYZ(i, nx / nLen, 1.0 / nLen, nz / nLen);
      const shade = 0.82 + 0.24 * yNorm;
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade;
      colors[i * 3 + 2] = shade;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.rotateY(b.rot);
    g.translate(b.x, 0, b.z);
    blades.push(g);
  }
  const merged = mergeGeometries(blades);
  for (const g of blades) g.dispose();
  return merged;
}

function createOysterClusterGeometry() {
  const shells = [];
  const placements = [
    { rx: 0.25, ry: 0.0, rz: 0.35, s: 1.0, tx: 0, ty: 0.01, tz: 0 },
    { rx: -0.22, ry: 1.8, rz: 0.52, s: 0.85, tx: 0.045, ty: 0.008, tz: 0.025 },
    { rx: 0.35, ry: 3.7, rz: -0.42, s: 0.78, tx: -0.04, ty: 0.005, tz: -0.02 },
    { rx: -0.15, ry: 5.1, rz: 0.28, s: 0.65, tx: 0.02, ty: 0.02, tz: -0.042 },
  ];
  for (const sh of placements) {
    const g = new THREE.SphereGeometry(0.055 * sh.s, 7, 5);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);
      const flute = Math.sin(Math.atan2(vz, vx) * 6.0) * 0.006 * sh.s;
      vx *= 1.35;
      vy *= 0.42 + (vy > 0 ? flute * 8.0 : 0);
      vz *= 0.82 + flute * 3.0;
      pos.setXYZ(i, vx, Math.max(-0.01, vy), vz);
      const rim = Math.min(1, Math.hypot(vx, vz) / (0.065 * sh.s));
      const cVal = 0.58 + 0.42 * rim;
      colors[i * 3] = cVal;
      colors[i * 3 + 1] = cVal * 0.94;
      colors[i * 3 + 2] = cVal * 0.86;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.rotateX(sh.rx);
    g.rotateY(sh.ry);
    g.rotateZ(sh.rz);
    g.translate(sh.tx, sh.ty, sh.tz);
    g.computeVertexNormals();
    shells.push(g);
  }
  const merged = mergeGeometries(shells);
  for (const g of shells) g.dispose();
  return merged;
}

/**
 * Creates a crossed botanical foliage cluster geometry with softly spherical,
 * upward-biased normals so shaded undersides never collapse to pure black.
 */
export function createCrossCardGeometry(w, h) {
  const p1 = new THREE.PlaneGeometry(w, h, 2, 2);
  const p2 = new THREE.PlaneGeometry(w, h, 2, 2);
  const p3 = new THREE.PlaneGeometry(w, h * 0.9, 2, 2);
  p2.rotateY(Math.PI * 0.5);
  p3.rotateX(Math.PI * 0.35);
  p3.rotateY(Math.PI * 0.25);
  const merged = mergeGeometries([p1, p2, p3]);
  p1.dispose();
  p2.dispose();
  p3.dispose();
  const pos = merged.attributes.position;
  const norm = merged.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const u = merged.attributes.uv.getX(i)-.5;
    const sag = h*.38*u*u;
    pos.setY(i,v.y-sag);
    v.y += h * .65-sag;
    if (v.lengthSq() < 1e-6) v.set(0, 1, 0);
    else v.normalize();
    norm.setXYZ(i, v.x, v.y, v.z);
  }
  return merged;
}

/**
 * Builds a true 3D pinnate coconut palm frond (`Cocos nucifera`) with a tapered arched
 * rachis spine and 26 pairs of slender drooping 3D leaflets (no billboard planes).
 */
export function createCoconutFrond3DGeometry() {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  let vCursor = 0;

  const archAt = (t) => {
    const z = t * 2.95;
    const y = Math.sin(t * Math.PI * 0.56) * 0.48 - Math.pow(t, 2.05) * 1.28;
    return { y, z };
  };

  function pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, ca, cb, cc) {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    colors.push(...ca, ...cb, ...cc);
    indices.push(vCursor, vCursor + 1, vCursor + 2);
    vCursor += 3;
  }

  // Central tapered rachis spine (two-angled prism strip along 14 segments)
  const rachisSegs = 14;
  const stemC0 = [0.54, 0.52, 0.18];
  const stemC1 = [0.42, 0.58, 0.18];
  for (let i = 0; i < rachisSegs; i++) {
    const t0 = i / rachisSegs;
    const t1 = (i + 1) / rachisSegs;
    const p0 = archAt(t0);
    const p1 = archAt(t1);
    const hw0 = 0.024 * (1 - t0 * 0.78);
    const hw1 = 0.024 * (1 - t1 * 0.78);
    const ca = [stemC0[0] * (1 - t0) + stemC1[0] * t0, stemC0[1] * (1 - t0) + stemC1[1] * t0, stemC0[2]];
    const cb = [stemC0[0] * (1 - t1) + stemC1[0] * t1, stemC0[1] * (1 - t1) + stemC1[1] * t1, stemC0[2]];
    pushTri(-hw0, p0.y, p0.z, hw0, p0.y, p0.z, hw1, p1.y, p1.z, 0, 1, 0, ca, ca, cb);
    pushTri(-hw0, p0.y, p0.z, hw1, p1.y, p1.z, -hw1, p1.y, p1.z, 0, 1, 0, ca, cb, cb);
  }

  // 26 pairs of slender arched pinnate leaflets fanning along both sides
  const pairs = 26;
  const cBase = [0.24, 0.45, 0.11];
  const cMid = [0.36, 0.59, 0.15];
  const cTip = [0.49, 0.67, 0.19];

  for (let i = 0; i < pairs; i++) {
    const t = 0.11 + (i / (pairs - 1)) * 0.87;
    const root = archAt(t);
    const env = Math.sin(Math.pow((t - 0.08) / 0.92, 0.7) * Math.PI * 0.94);
    const leafLen = 0.24 + 0.68 * Math.max(0.1, env);
    const sweepFwd = 0.26 + 0.34 * t;
    const droop = 0.24 + 0.32 * env;
    const hw = 0.024 * (0.72 + 0.35 * env);

    for (const side of [-1, 1]) {
      const mX = side * leafLen * 0.52;
      const mY = root.y + 0.055 - droop * 0.22;
      const mZ = root.z + leafLen * sweepFwd * 0.48;
      const eX = side * leafLen;
      const eY = root.y - droop;
      const eZ = root.z + leafLen * sweepFwd;

      // Upward-tilted gentle normal for bright natural sunlight scatter
      const nx = side * 0.22;
      const ny = 0.94;
      const nz = 0.24;

      const rFwdZ = root.z + hw;
      const rBackZ = root.z - hw;
      const mFwdZ = mZ + hw * 0.62;
      const mBackZ = mZ - hw * 0.62;

      pushTri(0, root.y, rBackZ, 0, root.y, rFwdZ, mX, mY, mFwdZ, nx, ny, nz, cBase, cBase, cMid);
      pushTri(0, root.y, rBackZ, mX, mY, mFwdZ, mX, mY, mBackZ, nx, ny, nz, cBase, cMid, cMid);
      pushTri(mX, mY, mBackZ, mX, mY, mFwdZ, eX, eY, eZ, nx, ny, nz, cMid, cMid, cTip);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function createTaperedBranchGeometry(points, rStart, rEnd, radialSegs = 7, ringed = false) {
  const curve = new THREE.CatmullRomCurve3(points);
  const length = curve.getLength();
  if(rStart>.16) radialSegs=Math.max(radialSegs,14);
  const tubularSegs = Math.max(8, points.length * 4);
  const g = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
  const pos = g.attributes.position;
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const center = curve.getPointAt(t);
    const flare = t < 0.14 ? 1 + (1 - t / 0.14) * 0.35 : 1;
    const ring = ringed ? 1 + 0.035 * Math.sin(t * Math.PI * 12) : 1;
    const r = (rStart + (rEnd - rStart) * Math.pow(t, 0.85)) * flare * ring;
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      const turn=j/radialSegs;
      const radius=r*(1+.048*Math.sin(turn*Math.PI*6+t*4)+.023*Math.sin(turn*Math.PI*10-t*3));
      pos.setXYZ(idx, center.x + vx * radius, center.y + vy * radius, center.z + vz * radius);
      g.attributes.uv.setXY(idx,turn*Math.max(1,Math.round(rStart*7)),t*length*(ringed?1.7:1.15));
    }
  }
  g.computeVertexNormals();
  // TubeGeometry duplicates the seam for UVs. Smooth both copies together.
  const normals=g.attributes.normal;
  const seam=new THREE.Vector3(),other=new THREE.Vector3();
  for(let i=0;i<=tubularSegs;i++){
    const a=i*(radialSegs+1), b=a+radialSegs;
    seam.fromBufferAttribute(normals,a).add(other.fromBufferAttribute(normals,b)).normalize();
    normals.setXYZ(a,seam.x,seam.y,seam.z);
    normals.setXYZ(b,seam.x,seam.y,seam.z);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Island nature & intertidal population
// ---------------------------------------------------------------------------

function hideLegacyVegetation(model) {
  const legacyNames = new Set([
    'Veg_Amendoeira',
    'Veg_Palmeira',
    'Veg_Restinga',
    'Veg_Restinga001',
    'Veg_Gramado | touceiras baixas',
    'Pátio_|_caminho_lateral',
    'Passagem_|_ligação_ao_caminho_lateral',
    'Veg_Caminho_lateral_|_pedras_rasas_irregulares',
    'Veg_Passagem_|_pedras_do_acesso',
  ]);
  model.traverse((obj) => {
    if (
      legacyNames.has(obj.name) ||
      obj.name.startsWith('Pátio_|_caminho_lateral') ||
      obj.name.startsWith('Passagem_|_ligação') ||
      obj.name.includes('Caminho_lateral_|_pedras') ||
      obj.name.includes('pedras_do_acesso') ||
      obj.name.includes('touceiras_baixas') ||
      obj.name.includes('touceiras baixas')
    ) {
      obj.visible = false;
      return;
    }
    if (obj.isMesh && obj.parent?.name === 'Veg_Bonfim_Arvores_e_Fragmentos') {
      const matName = Array.isArray(obj.material) ? obj.material[0]?.name || '' : obj.material?.name || '';
      if (matName.startsWith('Tronco |') || matName.startsWith('Folhas |') || matName.startsWith('Copa |')) {
        obj.visible = false;
      }
    }
    if (obj.isMesh && obj.name === 'Escada_|_patamar_do_pátio') {
      const g = obj.geometry = obj.geometry.clone();
      const pos = g.attributes.position;
      const inv = obj.matrixWorld.clone().invert();
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
        const wallX = 3.74 - 0.055 * (v.z + 4.9);
        if (v.x < wallX) {
          v.x = wallX;
          v.applyMatrix4(inv);
          pos.setXYZ(i, v.x, v.y, v.z);
        }
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
  });
}

function clipConvexPolyHalfPlane(poly, mx, mz, nx, nz) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = (a[0] - mx) * nx + (a[1] - mz) * nz;
    const db = (b[0] - mx) * nx + (b[1] - mz) * nz;
    if (da <= 0) {
      out.push(a);
      if (db > 0) {
        const t = da / (da - db);
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    } else if (db <= 0) {
      const t = da / (da - db);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return out;
}

function walkwayEnvelope(x, z) {
  const t = THREE.MathUtils.clamp((z + 9.6) / 16.4, 0, 1);
  const spineX = 0.62 + 0.92 * t + 1.62 * t * t;
  const gateFlare = Math.exp(-(((z + 4.92) / 1.12) ** 2));
  const halfW = 1.04 + 0.20 * Math.sin(t * Math.PI) + 0.85 * gateFlare;
  const centerX = spineX + 0.72 * gateFlare;
  const wave = 0.22 * Math.sin(z * 1.7 + x * 1.3) + 0.14 * Math.cos(z * 3.1 - x * 2.4);
  const endFade = Math.min(THREE.MathUtils.smoothstep(z, -9.8, -8.0), 1 - THREE.MathUtils.smoothstep(z, 5.4, 7.3));
  const distSide = halfW - Math.abs(x - centerX) + wave * 0.45;
  const wallLimit = z < -6.0 ? 3.45 : z < -3.9 ? 3.68 - 0.055 * (z + 4.9) : 3.62 + 0.095 * Math.max(0, z + 1.9);
  const porchClear = z > -0.35 && z < 7.15 ? x - 0.22 : z >= -4.25 && z <= 0.1 ? x + 0.65 : 2.0;
  return Math.min(distSide, wallLimit - x, porchClear) - (1 - endFade) * 0.95;
}

function buildChapelStoneWalkway(group, targets, raycaster, seaLevel) {
  const stoneRng = makeRng(40891);
  const seeds = [];
  const stepX = 0.38;
  const stepZ = 0.36;
  let row = 0;
  for (let z = -9.6; z <= 7.2; z += stepZ, row++) {
    const xOff = (row % 2) * (stepX * 0.5);
    for (let x = -0.75 + xOff; x <= 3.75; x += stepX) {
      const sx = x + (stoneRng() - 0.5) * stepX * 0.62;
      const sz = z + (stoneRng() - 0.5) * stepZ * 0.62;
      const env = walkwayEnvelope(sx, sz);
      if (env < -0.26) continue;
      if (env < 0.0 && stoneRng() > 0.42) continue;
      const hit = raycastSurface(raycaster, targets, sx, sz, (n) => n.startsWith('Gramado |') || n.startsWith('Transição |'));
      if (!hit || hit.point.y < seaLevel + 1.65 || hit.normal.y < 0.86) continue;
      seeds.push({ x: sx, z: sz, y: hit.point.y, rBound: 0 });
    }
  }

  const palette = [
    new THREE.Color(0xa6a9a5),
    new THREE.Color(0xb2b3ad),
    new THREE.Color(0x959996),
    new THREE.Color(0xbdbcb5),
    new THREE.Color(0x9fa19c),
  ];
  const stoneRecords = [];
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i];
    const R = 0.48;
    let poly = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      poly.push([s.x + Math.cos(a) * R, s.z + Math.sin(a) * R]);
    }
    for (let j = 0; j < seeds.length; j++) {
      if (i === j) continue;
      const o = seeds[j];
      const dx = o.x - s.x;
      const dz = o.z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 1.05 || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      poly = clipConvexPolyHalfPlane(poly, (s.x + o.x) * 0.5, (s.z + o.z) * 0.5, dx / d, dz / d);
      if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;

    // Centroid + area check
    let cx = 0;
    let cz = 0;
    let dblArea = 0;
    for (let k = 0; k < poly.length; k++) {
      const [ax, az] = poly[k];
      const [bx, bz] = poly[(k + 1) % poly.length];
      const cr = ax * bz - bx * az;
      dblArea += cr;
      cx += (ax + bx) * cr;
      cz += (az + bz) * cr;
    }
    const area = Math.abs(dblArea) * 0.5;
    if (area < 0.022) continue;
    cx /= 3 * dblArea;
    cz /= 3 * dblArea;

    // Inset toward centroid to carve natural soil/grass joints & bevel corners
    const gap = 0.015 + 0.012 * stoneRng();
    const outerRing = [];
    let maxRad = 0;
    for (let k = 0; k < poly.length; k++) {
      const vx = poly[k][0] - cx;
      const vz = poly[k][1] - cz;
      const len = Math.hypot(vx, vz);
      if (len < gap + 0.04) { outerRing.length = 0; break; }
      const scale = Math.max(0.45, (len - gap) / len);
      const px = cx + vx * scale;
      const pz = cz + vz * scale;
      maxRad = Math.max(maxRad, Math.hypot(px - cx, pz - cz));
      outerRing.push([px, pz]);
    }
    if (outerRing.length < 3) continue;

    // Round corners by chamfering each edge cleanly
    const rounded = [];
    for (let k = 0; k < outerRing.length; k++) {
      const a = outerRing[k];
      const b = outerRing[(k + 1) % outerRing.length];
      rounded.push([a[0] * 0.80 + b[0] * 0.20, a[1] * 0.80 + b[1] * 0.20]);
      rounded.push([a[0] * 0.20 + b[0] * 0.80, a[1] * 0.20 + b[1] * 0.80]);
    }

    const nPts = rounded.length;
    const slabH = 0.020 + 0.014 * stoneRng();
    const tiltX = (stoneRng() - 0.5) * 0.014;
    const tiltZ = (stoneRng() - 0.5) * 0.014;
    const baseColor = palette[Math.floor(stoneRng() * palette.length)];
    const shadeMul = 0.92 + 0.18 * stoneRng();
    const cr = baseColor.r * shadeMul;
    const cg = baseColor.g * shadeMul;
    const cb = baseColor.b * shadeMul;

    const baseStart = positions.length / 3;
    const ySkirt = s.y - 0.025;
    for (let k = 0; k < nPts; k++) {
      const [px, pz] = rounded[k];
      positions.push(px, ySkirt, pz);
      normals.push((px - cx) * 3.0, 0.35, (pz - cz) * 3.0);
      colors.push(cr * 0.58, cg * 0.58, cb * 0.56);
    }
    const topStart = positions.length / 3;
    for (let k = 0; k < nPts; k++) {
      const [px, pz] = rounded[k];
      const vx = px - cx;
      const vz = pz - cz;
      const len = Math.max(0.001, Math.hypot(vx, vz));
      const bevel = Math.min(0.016, len * 0.22);
      const tx = cx + vx * ((len - bevel) / len);
      const tz = cz + vz * ((len - bevel) / len);
      const ty = s.y + slabH + 0.035 + (tx - cx) * tiltX + (tz - cz) * tiltZ;
      positions.push(tx, ty, tz);
      normals.push(0, 1, 0);
      colors.push(cr, cg, cb);
    }
    const centerIdx = positions.length / 3;
    positions.push(cx, s.y + slabH + 0.042, cz);
    normals.push(0, 1, 0);
    colors.push(Math.min(1, cr * 1.04), Math.min(1, cg * 1.04), Math.min(1, cb * 1.04));

    for (let k = 0; k < nPts; k++) {
      const next = (k + 1) % nPts;
      indices.push(baseStart + k, topStart + k, topStart + next);
      indices.push(baseStart + k, topStart + next, baseStart + next);
      indices.push(centerIdx, topStart + next, topStart + k);
    }
    stoneRecords.push({ x: cx, z: cz, r: maxRad });
  }

  if (positions.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      name: 'BonfimWalkStone',
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.03,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Bonfim_Caminho_Pedras';
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Spatial bucket lookup (1m grid) for fast grass exclusion
  const buckets = new Map();
  for (const sr of stoneRecords) {
    const gx = Math.floor(sr.x);
    const gz = Math.floor(sr.z);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const key = `${gx + ox},${gz + oz}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(sr);
      }
    }
  }
  return (x, z, pad = 0.02) => {
    const list = buckets.get(`${Math.floor(x)},${Math.floor(z)}`);
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const sr = list[i];
      const rr = sr.r + pad;
      const dx = x - sr.x;
      const dz = z - sr.z;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  };
}

function buildTurfShells(group, model) {
  const turfTex = getTurfCarpetTexture();
  if (!turfTex) return;
  const lawnMeshes = [];
  model.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const mName = mat?.name ?? '';
    if (mName.startsWith('Gramado |') || mName === 'BonfimGrass') {
      lawnMeshes.push(obj);
    }
  });
  if (!lawnMeshes.length) return;

  const layers = [
    { dy: 0.015, alphaTest: 0.44, lift: 0.96 },
    { dy: 0.032, alphaTest: 0.62, lift: 1.04 },
    { dy: 0.050, alphaTest: 0.78, lift: 1.12 },
  ];
  const worldMat = new THREE.Matrix4();
  const invParent = new THREE.Matrix4();
  if (model.parent) invParent.copy(model.parent.matrixWorld).invert();
  else invParent.copy(model.matrixWorld).invert();

  for (const layer of layers) {
    const geos = [];
    for (const src of lawnMeshes) {
      const g = src.geometry.index ? src.geometry.toNonIndexed() : src.geometry.clone();
      for (const k of Object.keys(g.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      }
      worldMat.multiplyMatrices(invParent, src.matrixWorld);
      g.applyMatrix4(worldMat);
      geos.push(g);
    }
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) for (const g of geos) g.dispose();
    if (!merged) continue;

    // Offset shell slightly upward along Y for plush 3D turf carpet depth
    const pos = merged.attributes.position;
    const norm = merged.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      if (!norm || norm.getY(i) > 0.35) pos.setY(i, pos.getY(i) + layer.dy);
      if (norm) norm.setXYZ(i, 0, 1, 0);
    }
    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      name: `Bonfim_Turf_Shell_${layer.dy}`,
      map: turfTex,
      alphaTest: layer.alphaTest,
      transparent: false,
      roughness: 0.88,
      metalness: 0.0,
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.uTurfLift = { value: layer.lift };
      shader.vertexShader = 'varying vec3 turfWorld;\nvarying vec3 turfNormal;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        turfWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        turfNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );
      shader.fragmentShader = 'varying vec3 turfWorld;\nvarying vec3 turfNormal;\nuniform float uTurfLift;\n' + bonfimLibrary +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `vec4 sampledDiffuseColor = texture2D(map, turfWorld.xz * 1.45);
          float gfMed = bfFbm2(turfWorld.xz * 1.35 + 4.2);
          float gfMacro = bfFbm2(turfWorld.xz * 0.26);
          vec2 porchD = (turfWorld.xz - vec2(-0.6, 6.2)) / vec2(2.6, 3.2);
          float wornPatch = 1.0 - smoothstep(0.58, 1.12, length(porchD) + (gfMed - 0.5) * 0.34);
          float walkZ = clamp((turfWorld.z + 9.6) / 16.4, 0.0, 1.0);
          float walkX = 0.60 + 0.92 * walkZ + 1.65 * walkZ * walkZ;
          float gateFlare = exp(-pow((turfWorld.z + 4.9) / 1.15, 2.0));
          float walkSpan = 1.24 + 1.10 * gateFlare;
          float walkDist = abs(turfWorld.x - (walkX + 0.85 * gateFlare)) - walkSpan + (gfMed - 0.5) * 0.30;
          float walkMask = (1.0 - smoothstep(-0.25, 0.35, walkDist)) * smoothstep(-10.4, -8.5, turfWorld.z) * (1.0 - smoothstep(6.2, 7.8, turfWorld.z));
          if (walkMask > 0.22 || wornPatch > 0.45 || turfNormal.y < 0.38) discard;
          float gfDry = smoothstep(0.36, 0.72, 0.34 * gfMacro + 0.66 * gfMed);
          sampledDiffuseColor.rgb *= mix(vec3(0.68, 0.78, 0.64), vec3(1.16, 1.10, 0.78), 1.0 - gfDry * 0.78) * uTurfLift;
          diffuseColor *= sampledDiffuseColor;`
        );
    };
    mat.customProgramCacheKey = () => `bonfim-turf-shell-${layer.dy}`;
    const shell = new THREE.Mesh(merged, mat);
    shell.name = `Bonfim_Turf_Shell_${layer.dy}`;
    shell.castShadow = false;
    shell.receiveShadow = true;
    group.add(shell);
  }
}

function buildPatioGrass(group, model, seaLevel, rng, isOnStone) {
  const matrices = [];
  const colors = [];
  const tmpObj = new THREE.Object3D();
  const pt = new THREE.Vector3();
  const cFresh = new THREE.Color(0xc4de9a);
  const cSun = new THREE.Color(0xdcf0ad);
  const cWarm = new THREE.Color(0xe4ebb4);
  const cOut = new THREE.Color();
  const maxTufts = 5500;

  forEachMaterialTriangle(
    model,
    (name) => name.startsWith('Gramado |') || name.startsWith('Transição |'),
    (a, b, c, normal, area) => {
      if (matrices.length >= maxTufts) return;
      if (normal.y < 0.76) return;
      if (Math.max(a.y, b.y, c.y) <= seaLevel + 1.48) return;

      const expected = area * 6.5;
      const count = Math.floor(expected) + (rng() < (expected % 1) ? 1 : 0);
      for (let i = 0; i < count && matrices.length < maxTufts; i++) {
        const s1 = Math.sqrt(rng());
        const r2 = rng();
        const u = 1 - s1;
        const v = s1 * (1 - r2);
        const w = s1 * r2;
        pt.set(
          u * a.x + v * b.x + w * c.x,
          u * a.y + v * b.y + w * c.y,
          u * a.z + v * b.z + w * c.z,
        );
        if (pt.y <= seaLevel + 1.54) continue;
        if (isOnStone && isOnStone(pt.x, pt.z, 0.14)) continue;

        const dx = (pt.x + 0.6) / 2.5;
        const dz = (pt.z - 6.2) / 3.1;
        const porchD = Math.hypot(dx, dz) + (rng() - 0.5) * 0.22;
        if (porchD < 1.04) continue;
        if (porchD < 1.42 && rng() > (porchD - 1.04) / 0.38) continue;

        const edgeScale = Math.min(1, Math.max(0.45, (porchD - 1.02) * 1.4)) * (isOnStone && isOnStone(pt.x, pt.z, 0.16) ? 0.68 : 1.0);
        const sx = (0.75 + rng() * 0.55) * edgeScale;
        const sy = (0.68 + rng() * 0.65) * edgeScale;
        tmpObj.position.copy(pt).addScaledVector(normal, -0.008);
        tmpObj.quaternion.setFromUnitVectors(UP, normal);
        tmpObj.rotateY(rng() * Math.PI * 2);
        tmpObj.scale.set(sx, sy, sx);
        tmpObj.updateMatrix();
        matrices.push(tmpObj.matrix.clone());

        const r = rng();
        cOut.copy(r < 0.55 ? cFresh : r < 0.88 ? cSun : cWarm);
        colors.push(cOut.clone());
      }
    },
  );

  // Keep the existing random sequence for trees and shrubs intact.
  const bankRng = makeRng(72103);
  // Reserve space for the narrow stair banks even if the much larger
  // rear slope comes first in the imported geometry.
  const bankLimit = Math.min(maxTufts, matrices.length + 640);
  let rearBudget = 330;
  forEachMaterialTriangle(model, name => name.startsWith('Transição |'),
    (a,b,c,normal,area) => {
      if (normal.y < .34 || matrices.length >= bankLimit) return;
      const nearSteps = a.x>3 && a.z>-7.9 && a.z< -2.5;
      const count = Math.floor(area * (nearSteps ? 84 : 15) + bankRng());
      for (let i=0; i<count && matrices.length<bankLimit; i++) {
        if (!nearSteps && rearBudget<=0) break;
        const u = Math.sqrt(bankRng()), v = u*bankRng();
        pt.copy(a).multiplyScalar(1-u).addScaledVector(b,u-v).addScaledVector(c,v);
        if (pt.y < seaLevel+.41 || pt.y > 1.73) continue;
        const cover = THREE.MathUtils.smoothstep(pt.y-seaLevel,.41,1.22);
        const patch = Math.sin(pt.x*6+pt.z*3)*Math.cos(pt.z*8-pt.y*4);
        if (bankRng() > cover*(.69+.47*patch)) continue;
        if (!nearSteps) rearBudget--;
        tmpObj.position.copy(pt).addScaledVector(normal,-.009);
        tmpObj.quaternion.setFromUnitVectors(UP,normal);
        tmpObj.rotateY(bankRng()*Math.PI*2);
        const size = (.58+.58*bankRng())*(.65+.35*cover);
        tmpObj.scale.set(size,size*(.65+.48*bankRng()),size);
        tmpObj.updateMatrix();
        matrices.push(tmpObj.matrix.clone());
        colors.push(cOut.copy(cWarm).lerp(cFresh,cover*bankRng()).clone());
      }
    });
  if (!matrices.length) return;
  const geo = createGrassTuftGeometry();
  const mat = new THREE.MeshStandardMaterial({
    name: 'BonfimTuft',
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
  inst.name = 'Bonfim_Patio_Grass';
  inst.receiveShadow = true;
  for (let i = 0; i < matrices.length; i++) {
    inst.setMatrixAt(i, matrices[i]);
    inst.setColorAt(i, colors[i]);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);
}

function buildIntertidalOysters(group, model, seaLevel, rng) {
  const matrices = [];
  const colors = [];
  const tmpObj = new THREE.Object3D();
  const pt = new THREE.Vector3();
  const cDark = new THREE.Color(0x523420);
  const cMid = new THREE.Color(0x70492e);
  const cRim = new THREE.Color(0x8c7760);
  const maxRockOysters = 700;

  forEachMaterialTriangle(
    model,
    (name) => name.startsWith('Costão |') || name.startsWith('Laje |') || name.startsWith('Granito'),
    (a, b, c, normal, area) => {
      if (matrices.length >= maxRockOysters) return;
      const minY = Math.min(a.y, b.y, c.y);
      const maxY = Math.max(a.y, b.y, c.y);
      if (maxY < seaLevel - 0.25 || minY > seaLevel + 0.85) return;
      if (normal.y < -0.15) return;

      const expected = area * 3.8;
      const count = Math.floor(expected) + (rng() < (expected % 1) ? 1 : 0);
      for (let i = 0; i < count && matrices.length < maxRockOysters; i++) {
        const s1 = Math.sqrt(rng());
        const r2 = rng();
        const u = 1 - s1;
        const v = s1 * (1 - r2);
        const w = s1 * r2;
        pt.set(
          u * a.x + v * b.x + w * c.x,
          u * a.y + v * b.y + w * c.y,
          u * a.z + v * b.z + w * c.z,
        );
        if (pt.y < seaLevel - 0.22 || pt.y > seaLevel + 0.82) continue;

        const s = 0.85 + rng() * 0.95;
        tmpObj.position.copy(pt).addScaledVector(normal, -0.008);
        tmpObj.quaternion.setFromUnitVectors(UP, normal);
        tmpObj.rotateY(rng() * Math.PI * 2);
        tmpObj.scale.set(s, s * (0.75 + rng() * 0.55), s);
        tmpObj.updateMatrix();
        matrices.push(tmpObj.matrix.clone());

        const r = rng();
        colors.push((r < 0.45 ? cDark : r < 0.85 ? cMid : cRim).clone());
      }
    },
  );

  const radialNormal = new THREE.Vector3();
  model.traverse((obj) => {
    if (!obj.isMesh || !/P[ií]er.*apoio/i.test(obj.name)) return;
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    const cx = (box.min.x + box.max.x) * 0.5;
    const cz = (box.min.z + box.max.z) * 0.5;
    const rx = Math.max(0.16, (box.max.x - box.min.x) * 0.5);
    const rz = Math.max(0.18, (box.max.z - box.min.z) * 0.5);
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const y = seaLevel - 0.14 + rng() * 0.72;
      const nx = Math.cos(a);
      const nz = Math.sin(a);
      radialNormal.set(nx, 0.15 * (rng() - 0.5), nz).normalize();
      tmpObj.position.set(cx + nx * (rx - 0.01), y, cz + nz * (rz - 0.01));
      tmpObj.quaternion.setFromUnitVectors(UP, radialNormal);
      tmpObj.rotateY(rng() * Math.PI * 2);
      const s = 0.75 + rng() * 0.65;
      tmpObj.scale.set(s, s, s);
      tmpObj.updateMatrix();
      matrices.push(tmpObj.matrix.clone());
      colors.push((rng() < 0.55 ? cDark : cMid).clone());
    }
  });

  if (!matrices.length) return;
  const geo = createOysterClusterGeometry();
  const mat = new THREE.MeshStandardMaterial({
    name: 'BonfimOyster',
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
  });
  const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
  inst.name = 'Bonfim_Coastal_Oysters';
  inst.castShadow = true;
  inst.receiveShadow = true;
  for (let i = 0; i < matrices.length; i++) {
    inst.setMatrixAt(i, matrices[i]);
    inst.setColorAt(i, colors[i]);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);
}

/**
 * Builds an Amendoeira-da-praia (`Terminalia catappa`) scaled by `scale` at `(x, z)`.
 */
export function buildChapelAlmond(group,targets,raycaster,barkMat,leafTex,rng){
  buildAmendoeiraAt(group,targets,raycaster,barkMat,leafTex,rng,{x:-3.36,z:-7.74,eaveZ:-4.62});
}

function buildAmendoeiraAt(group, targets, raycaster, barkMat, leafTex, rng, { x, z, scale = 1.0, namePrefix = 'Bonfim_Amendoeira', eaveZ }) {
  const ground = raycastSurface(
    raycaster,
    targets,
    x,
    z,
    (n) => n.startsWith('Gramado') || n.startsWith('Transição') || n.startsWith('Costão') || n.startsWith('Laje') || n === 'Sedimento costeiro',
  );
  const baseY = (ground?.point.y ?? 1.38) - 0.08 * scale;

  const cardSize = 1.10 * (0.52 + 0.48 * scale);
  const cardGeo = createCrossCardGeometry(cardSize, cardSize * 0.92);
  // Reserve the full rotated leaf cluster, including its maximum random scale.
  cardGeo.computeBoundingSphere();
  const maxReach = eaveZ === undefined ? Infinity :
    eaveZ-z-.25-cardGeo.boundingSphere.radius*1.32*1.14;
  function prune(point){
    if(point.z>0 && Number.isFinite(maxReach)){
      point.z=maxReach*Math.tanh(point.z/maxReach);
    }
    return point;
  }
  const branchGeos = [];
  branchGeos.push(createTaperedBranchGeometry([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08 * scale, 1.4 * scale, -0.05 * scale),
    new THREE.Vector3(-0.04 * scale, 3.0 * scale, 0.06 * scale),
    new THREE.Vector3(0.05 * scale, 4.6 * scale, -0.02 * scale),
    new THREE.Vector3(0.02 * scale, 6.2 * scale, 0.04 * scale),
  ], 0.34 * scale, 0.11 * scale, 9, false));

  const leafSpots = [];
  const tiers = [
    { y: 3.4 * scale, count: 6, reach: 3.55 * scale, spreadY: 0.85 * scale, r0: 0.14 * scale },
    { y: 5.0 * scale, count: 6, reach: 2.85 * scale, spreadY: 0.75 * scale, r0: 0.10 * scale },
    { y: 6.1 * scale, count: 4, reach: 1.75 * scale, spreadY: 0.55 * scale, r0: 0.065 * scale },
  ];

  for (const tier of tiers) {
    for (let i = 0; i < tier.count; i++) {
      const a = (i / tier.count) * Math.PI * 2 + tier.y * 0.45 + (rng() - 0.5) * 0.25;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const len = tier.reach * (0.85 + rng() * 0.28);
      const pts = [
        new THREE.Vector3(dx * 0.08 * scale, tier.y - 0.15 * scale, dz * 0.08 * scale),
        new THREE.Vector3(dx * len * 0.45, tier.y + tier.spreadY * 0.55, dz * len * 0.45),
        new THREE.Vector3(dx * len * 0.82, tier.y + tier.spreadY * 0.88, dz * len * 0.82),
        new THREE.Vector3(dx * len, tier.y + tier.spreadY * 0.95, dz * len),
      ];
      pts.forEach(prune);
      branchGeos.push(createTaperedBranchGeometry(pts, tier.r0, 0.028 * scale, 6, false));
      for(const side of [-1,1]){
        const start=pts[1].clone().lerp(pts[2],side > 0 ? .16 : .57);
        const tip=new THREE.Vector3(dx*len*.86-dz*side*.68*scale,
          tier.y+tier.spreadY*(1.06+.13*side),dz*len*.86+dx*side*.68*scale);
        prune(tip);
        const elbow=start.clone().lerp(tip,.53);
        elbow.y+=.12*scale;
        branchGeos.push(createTaperedBranchGeometry([start,elbow,tip],tier.r0*.39,.009*scale,5));
      }

      const clusterNum = Math.round((13 + (len / scale) * 3.2) * (scale < 0.7 ? 0.78 : 1));
      for (let k = 0; k < clusterNum; k++) {
        const along = 0.40 + 0.62 * rng();
        const perp = (rng() - 0.5) * 1.45 * scale;
        const px = dx * len * along - dz * perp;
        const pz = dz * len * along + dx * perp;
        const py = tier.y + tier.spreadY * (0.55 + 0.55 * along) + (rng() - 0.35) * 0.52 * scale;
        leafSpots.push(prune(new THREE.Vector3(px, py, pz)));
      }
    }
  }

  const mergedBark = mergeGeometries(branchGeos);
  for (const g of branchGeos) g.dispose();
  const barkMesh = new THREE.Mesh(mergedBark, barkMat);
  barkMesh.name = `${namePrefix}_Trunk`;
  barkMesh.position.set(x, baseY, z);
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  group.add(barkMesh);

  const leafMat = new THREE.MeshStandardMaterial({
    name: 'BonfimFoliage',
    map: leafTex,
    alphaTest: 0.38,
    roughness: 0.60,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const leaves = new THREE.InstancedMesh(cardGeo, leafMat, leafSpots.length);
  leaves.name = `${namePrefix}_Canopy`;
  leaves.castShadow = true;
  leaves.receiveShadow = true;

  const tmp = new THREE.Object3D();
  // Bright multipliers so painted sRGB foliage textures stay natural sunlit green
  const cLush = new THREE.Color(0xcce8a8);
  const cMid = new THREE.Color(0xe6fcc8);
  const cSun = new THREE.Color(0xf6ffe4);
  const cRed = new THREE.Color(0xff9670);
  for (let i = 0; i < leafSpots.length; i++) {
    const p = leafSpots[i];
    tmp.position.set(x + p.x, baseY + p.y, z + p.z);
    tmp.rotation.set((rng() - 0.5) * 1.18, rng() * Math.PI * 2, (rng() - 0.5) * 1.12);
    const s = 0.80 + rng() * 0.52;
    tmp.scale.set(s, s * (0.82 + rng() * 0.32), s);
    tmp.updateMatrix();
    leaves.setMatrixAt(i, tmp.matrix);
    const r = rng();
    const col = r < 0.09 ? cRed : r < 0.42 ? cLush : r < 0.78 ? cMid : cSun;
    leaves.setColorAt(i, col);
  }
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  group.add(leaves);
}

/**
 * Builds a full natural Atlantic coastal tree (`~4.8m`) at `(x, z)` (replaces the lone rock-ridge shrub).
 */
function buildCoastalTree(group, targets, raycaster, barkMat, leafTex, rng, { x, z, height = 4.8, spread = 2.4, namePrefix = 'Bonfim_Coastal_Tree' }) {
  const ground = raycastSurface(
    raycaster,
    targets,
    x,
    z,
    (n) => n.startsWith('Costão') || n.startsWith('Laje') || n.startsWith('Gramado') || n.startsWith('Transição'),
  );
  const baseY = (ground?.point.y ?? 1.8) - 0.12;

  const branchGeos = [];
  const leafSpots = [];
  branchGeos.push(createTaperedBranchGeometry([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, height * 0.25, -0.06),
    new THREE.Vector3(-0.06, height * 0.48, 0.08),
  ], 0.24, 0.13, 8, false));

  // 5 spreading boughs forming a full, natural rounded coastal crown
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const reach = spread * (0.78 + rng() * 0.34);
    const topH = height * (0.78 + rng() * 0.22);
    const forkY = height * 0.42;
    branchGeos.push(createTaperedBranchGeometry([
      new THREE.Vector3(0, forkY, 0),
      new THREE.Vector3(dx * reach * 0.48, forkY + (topH - forkY) * 0.55, dz * reach * 0.48),
      new THREE.Vector3(dx * reach, topH, dz * reach),
    ], 0.11, 0.03, 6, false));

    for (let k = 0; k < 24; k++) {
      const la = rng() * Math.PI * 2;
      const lr = Math.sqrt(rng()) * reach * 0.72;
      leafSpots.push(new THREE.Vector3(
        dx * reach * 0.68 + Math.cos(la) * lr,
        topH - 0.35 + (rng() - 0.35) * 1.15,
        dz * reach * 0.68 + Math.sin(la) * lr,
      ));
    }
  }
  // Upper crown fill
  for (let k = 0; k < 48; k++) {
    const la = rng() * Math.PI * 2;
    const lr = Math.sqrt(rng()) * spread * 0.72;
    leafSpots.push(new THREE.Vector3(Math.cos(la) * lr, height * 0.82 + (rng() - 0.3) * 0.95, Math.sin(la) * lr));
  }

  const mergedBark = mergeGeometries(branchGeos);
  for (const g of branchGeos) g.dispose();
  const barkMesh = new THREE.Mesh(mergedBark, barkMat);
  barkMesh.name = `${namePrefix}_Trunk`;
  barkMesh.position.set(x, baseY, z);
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  group.add(barkMesh);

  const cardGeo = createCrossCardGeometry(1.18, 1.12);
  const leafMat = new THREE.MeshStandardMaterial({
    name: 'BonfimFoliage',
    map: leafTex,
    alphaTest: 0.38,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  const leaves = new THREE.InstancedMesh(cardGeo, leafMat, leafSpots.length);
  leaves.name = `${namePrefix}_Canopy`;
  leaves.castShadow = true;
  leaves.receiveShadow = true;

  const tmp = new THREE.Object3D();
  const cA = new THREE.Color(0xd2edae);
  const cB = new THREE.Color(0xe8ffd0);
  const cC = new THREE.Color(0xf4ffe2);
  for (let i = 0; i < leafSpots.length; i++) {
    const p = leafSpots[i];
    tmp.position.set(x + p.x, baseY + p.y, z + p.z);
    tmp.rotation.set((rng() - 0.5) * 0.55, rng() * Math.PI * 2, (rng() - 0.5) * 0.55);
    const s = 0.85 + rng() * 0.48;
    tmp.scale.set(s, s, s);
    tmp.updateMatrix();
    leaves.setMatrixAt(i, tmp.matrix);
    const r = rng();
    leaves.setColorAt(i, r < 0.38 ? cA : r < 0.75 ? cB : cC);
  }
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  group.add(leaves);
}

/**
 * Builds the flowering Manacá-da-serra (`Pleroma mutabile`) with simultaneous
 * white, pastel pink, and bright magenta flowers in the patio wall corner.
 */
function buildManacaTree(group, targets, raycaster, barkMat, leafTex, blossomTex, rng, { x, z }) {
  const ground = raycastSurface(
    raycaster,
    targets,
    x,
    z,
    (n) => n.startsWith('Gramado') || n.startsWith('Transição'),
  );
  const baseY = (ground?.point.y ?? 1.72) - 0.06;

  const trunkGeos = [];
  const crownRadius = 1.28;
  const crownCenterY = 1.85;

  // Multi-stemmed woody Manacá branching cleanly into the rounded flowering crown
  const stems = [
    [new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.08, 0.75, 0.06), new THREE.Vector3(-0.32, 1.55, 0.25)],
    [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.09, 0.85, -0.05), new THREE.Vector3(0.28, 1.72, -0.22)],
    [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.90, 0.10), new THREE.Vector3(0.05, 1.85, 0.32)],
  ];
  for (const pts of stems) {
    trunkGeos.push(createTaperedBranchGeometry(pts, 0.085, 0.028, 6, false));
  }
  const mergedTrunks = mergeGeometries(trunkGeos);
  for (const g of trunkGeos) g.dispose();
  const trunkMesh = new THREE.Mesh(mergedTrunks, barkMat);
  trunkMesh.name = 'Bonfim_Manaca_Trunks';
  trunkMesh.position.set(x, baseY, z);
  trunkMesh.castShadow = true;
  group.add(trunkMesh);

  // Inner dense green leaf core
  const leafCount = 95;
  const leafGeo = createCrossCardGeometry(0.82, 0.78);
  const leafMat = new THREE.MeshStandardMaterial({
    name: 'BonfimFoliage',
    map: leafTex,
    alphaTest: 0.38,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leafInst.name = 'Bonfim_Manaca_Foliage';
  leafInst.castShadow = true;
  const tmp = new THREE.Object3D();
  const cLeafA = new THREE.Color(0xdcf2be);
  const cLeafB = new THREE.Color(0xf0ffe0);
  for (let i = 0; i < leafCount; i++) {
    const phi = Math.acos(1 - 2 * rng());
    const theta = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.4) * crownRadius * 0.88;
    tmp.position.set(
      x + rad * Math.sin(phi) * Math.cos(theta),
      baseY + crownCenterY + rad * Math.cos(phi) * 0.95 - 0.15,
      z + rad * Math.sin(phi) * Math.sin(theta),
    );
    tmp.rotation.set((rng() - 0.5) * 0.7, rng() * Math.PI * 2, (rng() - 0.5) * 0.7);
    const s = 0.75 + rng() * 0.45;
    tmp.scale.set(s, s, s);
    tmp.updateMatrix();
    leafInst.setMatrixAt(i, tmp.matrix);
    leafInst.setColorAt(i, rng() < 0.5 ? cLeafA : cLeafB);
  }
  leafInst.instanceMatrix.needsUpdate = true;
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  group.add(leafInst);

  // Overflowing outer crown of white, blush-pink, and magenta blossom clusters
  const flowerCount = 240;
  const flowerGeo = createCrossCardGeometry(0.68, 0.66);
  const flowerMat = new THREE.MeshStandardMaterial({
    name: 'BonfimFoliage',
    map: blossomTex,
    alphaTest: 0.35,
    roughness: 0.58,
    side: THREE.DoubleSide,
  });
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  flowerInst.name = 'Bonfim_Manaca_Blossoms';
  flowerInst.castShadow = true;
  const cWhite = new THREE.Color(0xffffff);
  const cRoseTint = new THREE.Color(0xffeaf4);
  for (let i = 0; i < flowerCount; i++) {
    const phi = Math.acos(1 - 2 * (0.12 + 0.85 * rng()));
    const theta = rng() * Math.PI * 2;
    const rad = crownRadius * (0.72 + 0.34 * rng());
    tmp.position.set(
      x + rad * Math.sin(phi) * Math.cos(theta),
      baseY + crownCenterY + rad * Math.cos(phi) * 1.05,
      z + rad * Math.sin(phi) * Math.sin(theta),
    );
    tmp.rotation.set((rng() - 0.5) * 0.9, rng() * Math.PI * 2, (rng() - 0.5) * 0.9);
    const s = 0.78 + rng() * 0.48;
    tmp.scale.set(s, s, s);
    tmp.updateMatrix();
    flowerInst.setMatrixAt(i, tmp.matrix);
    flowerInst.setColorAt(i, rng() < 0.5 ? cWhite : cRoseTint);
  }
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  group.add(flowerInst);
}

function buildCoqueiros(group, targets, raycaster, ringedBarkTex, rng) {
  const palmSpecs = [
    { x: -8.53, z: -10.29, h: 6.9, leanX: -0.95, leanZ: 0.55 },
    { x: -7.15, z: -12.45, h: 5.8, leanX: -0.45, leanZ: -0.82 },
    { x: -10.15, z: -9.15, h: 5.0, leanX: -1.15, leanZ: 0.25 },
  ];

  const trunkGeos = [];
  const frondMatrices = [];
  const frondColors = [];
  const nutGeos = [];
  const tmp = new THREE.Object3D();
  const cPalmA = new THREE.Color(0xdbf2b8);
  const cPalmB = new THREE.Color(0xefffd0);
  const cPalmTip = new THREE.Color(0xf8ffe6);

  for (const spec of palmSpecs) {
    const ground = raycastSurface(raycaster, targets, spec.x, spec.z, (n) => n.startsWith('Gramado') || n.startsWith('Transição') || n.startsWith('Costão'));
    const baseY = (ground?.point.y ?? 1.32) - 0.08;

    const pts = [
      new THREE.Vector3(spec.x, baseY, spec.z),
      new THREE.Vector3(spec.x + spec.leanX * 0.22, baseY + spec.h * 0.34, spec.z + spec.leanZ * 0.22),
      new THREE.Vector3(spec.x + spec.leanX * 0.62, baseY + spec.h * 0.72, spec.z + spec.leanZ * 0.62),
      new THREE.Vector3(spec.x + spec.leanX, baseY + spec.h, spec.z + spec.leanZ),
    ];
    trunkGeos.push(createTaperedBranchGeometry(pts, 0.21, 0.085, 8, true));

    const crown = pts[3];
    for (let c = 0; c < 5; c++) {
      const ca = (c / 5) * Math.PI * 2 + rng() * 0.4;
      const nut = new THREE.SphereGeometry(0.11, 7, 6);
      nut.scale(0.95, 1.15, 0.95);
      nut.translate(crown.x + Math.cos(ca) * 0.14, crown.y - 0.16, crown.z + Math.sin(ca) * 0.14);
      nutGeos.push(nut);
    }

    // 16 true 3D pinnate fronds in natural spear, spreading, and arched drooping tiers
    for (let f = 0; f < 16; f++) {
      const tier = f < 4 ? 2 : f < 10 ? 1 : 0;
      const ringCount = tier === 2 ? 4 : 6;
      const ringIdx = tier === 2 ? f : tier === 1 ? f - 4 : f - 10;
      const a = (ringIdx / ringCount) * Math.PI * 2 + tier * 0.42 + (rng() - 0.5) * 0.22;
      const pitch = tier === 2 ? -0.58 + rng() * 0.18 : tier === 1 ? -0.14 + (rng() - 0.5) * 0.16 : 0.24 + (rng() - 0.5) * 0.18;

      tmp.position.set(crown.x, crown.y + (tier === 2 ? 0.05 : -0.04), crown.z);
      tmp.rotation.set(0, a, 0);
      tmp.rotateX(pitch);
      const s = (0.86 + rng() * 0.26) * (spec.h / 6.3);
      tmp.scale.set(s, s, s);
      tmp.updateMatrix();
      frondMatrices.push(tmp.matrix.clone());
      frondColors.push((tier === 2 ? cPalmTip : f % 2 === 0 ? cPalmA : cPalmB).clone());
    }
  }

  const trunkMat = new THREE.MeshStandardMaterial({
    name: 'BonfimBark',
    map: ringedBarkTex,
    roughness: 0.88,
  });
  const mergedTrunks = mergeGeometries(trunkGeos);
  for (const g of trunkGeos) g.dispose();
  const trunkMesh = new THREE.Mesh(mergedTrunks, trunkMat);
  trunkMesh.name = 'Bonfim_Coqueiros_Trunks';
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  if (nutGeos.length) {
    const mergedNuts = mergeGeometries(nutGeos);
    for (const g of nutGeos) g.dispose();
    const nutMesh = new THREE.Mesh(mergedNuts, new THREE.MeshStandardMaterial({
      name: 'BonfimBark',
      color: 0x5c7d2b,
      roughness: 0.56,
    }));
    nutMesh.name = 'Bonfim_Coqueiros_Coconuts';
    group.add(nutMesh);
  }

  const frondGeo = createCoconutFrond3DGeometry();
  const frondMat = new THREE.MeshStandardMaterial({
    name: 'BonfimFrond',
    vertexColors: true,
    roughness: 0.56,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const fronds = new THREE.InstancedMesh(frondGeo, frondMat, frondMatrices.length);
  fronds.name = 'Bonfim_Coqueiros_Fronds';
  fronds.castShadow = true;
  fronds.receiveShadow = true;
  for (let i = 0; i < frondMatrices.length; i++) {
    fronds.setMatrixAt(i, frondMatrices[i]);
    fronds.setColorAt(i, frondColors[i]);
  }
  fronds.instanceMatrix.needsUpdate = true;
  if (fronds.instanceColor) fronds.instanceColor.needsUpdate = true;
  group.add(fronds);
}

function buildRestingaShrubs(group, targets, raycaster, barkMat, restingaTex, rng) {
  // Large lush coastal restinga shrubs kept cleanly outside the west patio walls
  const shrubSites = [
    { x: -9.62, z: -30.29, r: 2.35, h: 2.35 },
    { x: -7.85, z: -27.20, r: 1.95, h: 1.90 },
    { x: -5.45, z: -19.80, r: 1.85, h: 1.82 },
    { x: -10.80, z: -15.40, r: 1.90, h: 1.95 },
    { x: -12.15, z: -2.85, r: 1.35, h: 1.45 },
    { x: -10.65, z: 4.80, r: 1.25, h: 1.38 },
    { x: -9.35, z: 9.75, r: 1.25, h: 1.35 },
  ];
  const westWallOuterX = (z) => {
    if (z < -1.8 || z > 15.2) return Infinity;
    return z < 6.0 ? -9.68 + 0.27 * (z + 1.13) : -8.03 + 0.285 * (z - 5.94);
  };

  const twigGeos = [];
  const clusterMatrices = [];
  const clusterColors = [];
  const tmp = new THREE.Object3D();
  const cLush = new THREE.Color(0xcce8a8);
  const cMid = new THREE.Color(0xe6fcc8);
  const cFresh = new THREE.Color(0xf6ffe2);

  for (const s of shrubSites) {
    const ground = raycastSurface(
      raycaster,
      targets,
      s.x,
      s.z,
      (name) => name.startsWith('Gramado') || name.startsWith('Transição') || name.startsWith('Costão') || name.startsWith('Laje'),
    );
    if (!ground) continue;
    const bx = ground.point.x;
    const by = ground.point.y - 0.08;
    const bz = ground.point.z;

    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2 + rng() * 0.5;
      const spread = s.r * (0.45 + rng() * 0.32);
      const tx = Math.min(bx + Math.cos(a) * spread, westWallOuterX(bz + Math.sin(a) * spread) - 0.65);
      const tz = bz + Math.sin(a) * spread;
      twigGeos.push(createTaperedBranchGeometry([
        new THREE.Vector3(bx, by, bz),
        new THREE.Vector3((bx + tx) * 0.5, by + s.h * 0.42, (bz + tz) * 0.5),
        new THREE.Vector3(tx, by + s.h * 0.78, tz),
      ], 0.068, 0.018, 5, false));
    }

    const count = Math.round(28 + s.r * 16);
    for (let k = 0; k < count; k++) {
      const a = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * s.r;
      const px = bx + Math.cos(a) * dist;
      const pz = bz + Math.sin(a) * dist;
      const height = (0.26 + 0.72 * (1 - dist / (s.r * 1.15))) * s.h + (rng() - 0.3) * 0.32;
      const sc = (0.65 + rng() * 0.48) * Math.max(0.85, s.r * 0.62);
      const r = rng();
      const col = (r < 0.35 ? cLush : r < 0.75 ? cMid : cFresh).clone();
      if (px > westWallOuterX(pz) - 0.68) continue;
      tmp.position.set(px, by + height, pz);
      tmp.rotation.set((rng() - 0.5) * 0.7, rng() * Math.PI * 2, (rng() - 0.5) * 0.7);
      tmp.scale.set(sc, sc, sc);
      tmp.updateMatrix();
      clusterMatrices.push(tmp.matrix.clone());
      clusterColors.push(col);
    }
  }

  if (twigGeos.length) {
    const mergedTwigs = mergeGeometries(twigGeos);
    for (const g of twigGeos) g.dispose();
    const twigMesh = new THREE.Mesh(mergedTwigs, barkMat);
    twigMesh.name = 'Bonfim_Restinga_Twigs';
    twigMesh.castShadow = true;
    group.add(twigMesh);
  }

  if (clusterMatrices.length) {
    const cardGeo = createCrossCardGeometry(0.95, 0.88);
    const shrubMat = new THREE.MeshStandardMaterial({
      name: 'BonfimFoliage',
      map: restingaTex,
      alphaTest: 0.38,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const inst = new THREE.InstancedMesh(cardGeo, shrubMat, clusterMatrices.length);
    inst.name = 'Bonfim_Restinga_Shrubs';
    inst.castShadow = true;
    inst.receiveShadow = true;
    for (let i = 0; i < clusterMatrices.length; i++) {
      inst.setMatrixAt(i, clusterMatrices[i]);
      inst.setColorAt(i, clusterColors[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }
}

/**
 * Replaces low-poly Bonfim island trees/tufts with photorealistic coastal vegetation,
 * blooming Manacá-da-serra, 3D pinnate coconut palms, lawn blades, and intertidal oysters.
 * @param {THREE.Object3D} model
 * @param {{ seaLevel: number }} ocean
 * @param {{ shadeScene: (obj: THREE.Object3D) => void }} underwater
 */
export function populateBonfimNature(model, ocean, underwater) {
  if (!model || typeof document === 'undefined') return;
  if (model.userData.naturePopulated) return;
  model.userData.naturePopulated = true;

  model.updateMatrixWorld(true);
  hideLegacyVegetation(model);

  const targets = makeRaycasterTargets(model);
  const raycaster = new THREE.Raycaster();
  const rng = makeRng(20260403);
  const seaLevel = ocean?.seaLevel ?? 0;

  const natureGroup = new THREE.Group();
  natureGroup.name = 'BonfimNatureGroup';

  const barkMat = new THREE.MeshStandardMaterial({
    name: 'BonfimBark',
    map: createBarkTexture(false),
    roughness: 0.88,
  });
  const ringedBarkTex = createBarkTexture(true);
  const almondTex = createAlmondLeafTexture();
  const restingaTex = createRestingaTexture();
  const blossomTex = createManacaBlossomTexture();

  const isOnStone = buildChapelStoneWalkway(natureGroup, targets, raycaster, seaLevel);
  buildTurfShells(natureGroup, model);
  buildIntertidalOysters(natureGroup, model, seaLevel, rng);
  buildChapelAlmond(natureGroup, targets, raycaster, barkMat, almondTex, rng);
  buildAmendoeiraAt(natureGroup, targets, raycaster, barkMat, almondTex, rng, {
    x: 4.85, z: -11.40, scale: 0.52, namePrefix: 'Bonfim_Amendoeira_Praia',
  });
  buildCoastalTree(natureGroup, targets, raycaster, barkMat, restingaTex, rng, {
    x: -6.87, z: -23.59, height: 4.85, spread: 2.35, namePrefix: 'Bonfim_Arvore_Costao',
  });
  buildCoqueiros(natureGroup, targets, raycaster, ringedBarkTex, rng);
  buildRestingaShrubs(natureGroup, targets, raycaster, barkMat, restingaTex, rng);
  buildManacaTree(natureGroup, targets, raycaster, barkMat, restingaTex, blossomTex, rng, {
    x: 3.85, z: 13.35,
  });

  if (model.parent) {
    model.parent.add(natureGroup);
  } else {
    natureGroup.applyMatrix4(model.matrixWorld.clone().invert());
    model.add(natureGroup);
  }

  underwater?.shadeScene?.(natureGroup);
  // Fase 3: associa as geometrias instanciadas do Bonfim aos GLBs do catálogo (com fallback procedural).
  const bonfimBindings = [
    ['tufo-grama-bonfim', m => m.name === 'Bonfim_Patio_Grass'],
    ['coqueiro-fronde', m => m.name === 'Bonfim_Coqueiros_Fronds'],
    ['amendoeira', m => m.name.endsWith('_Leaves') && m.name.includes('Amendoeira')],
    ['manaca', m => m.name === 'Bonfim_Manaca_Blossoms'],
  ];
  for (const [id, match] of bonfimBindings) {
    carregarEspecie(id).then(data => {
      const part = data?.parts?.[0];
      if (!part?.geometria) return;
      for (const child of natureGroup.children) {
        if (!child.isInstancedMesh || !match(child) || child.geometry === part.geometria) continue;
        const old = child.geometry;
        child.geometry = part.geometria;
        if (part.material) {
          const oldMat = child.material;
          child.material = part.material;
          if (part.depthMaterial) child.customDepthMaterial = part.depthMaterial;
          if (id === 'tufo-grama-bonfim') child.castShadow = false;
          oldMat?.dispose();
        }
        old?.dispose();
      }
    });
  }
  const details=[];
  for(const mesh of natureGroup.children){
    const range=mesh.name==='Bonfim_Coastal_Oysters'?14:mesh.name==='Bonfim_Patio_Grass'?42:0;
    if(!range)continue;
    mesh.computeBoundingSphere();
    details.push({mesh,range,poses:mesh.instanceMatrix.array.slice(),colors:mesh.instanceColor.array.slice()});
  }
  const previous=new THREE.Vector3(Infinity,Infinity,Infinity);
  return eye=>{
    if(previous.distanceToSquared(eye)<.04)return;
    previous.copy(eye);
    for(const {mesh,range,poses,colors} of details){
      const dst=mesh.instanceMatrix.array,tints=mesh.instanceColor.array;
      let n=0;
      for(let i=0;i<poses.length;i+=16){
        const d2=(poses[i+12]-eye.x)**2+(poses[i+13]-eye.y)**2+(poses[i+14]-eye.z)**2;
        if(d2>=range*range)continue;
        const fade=Math.min(1,(range-Math.sqrt(d2))*.25);
        for(let j=0;j<16;j++)dst[n*16+j]=poses[i+j]*(j<12?fade:1);
        for(let j=0;j<3;j++)tints[n*3+j]=colors[i/16*3+j];
        n++;
      }
      mesh.count=n;
      mesh.visible=n>0;
      if(n)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
    }
  };
}
