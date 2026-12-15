import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import atlas from '../../modelos/Ambientes/recife-referencia/recife-luz.bin';

// RG stores non-repeating visibility and elevation. BA contains material grain.
export function reefLighting() {
  const size=384;
  if (atlas.byteLength !== size*size*4) throw new Error('Mapa de luz do recife inválido.');
  const map=new DataTexture(atlas,size,size,RGBAFormat);
  map.wrapS=map.wrapT=RepeatWrapping;
  map.magFilter=LinearFilter;
  map.minFilter=LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return { reefAtlas: {value:map}, reefStrength:{value:1} };
}

export function reefKind(name) {
  if (name==='Sedimento costeiro'||name==='Sedimento oceânico') return 'SAND';
  if (/^Rocha[ _]/.test(name)) return 'STONE';
  if (/^(Placa |Colônia |Ramos |Coral_|Gorgonia_)/.test(name)) return 'POLYP';
  if (/^Alga[ _]/.test(name)) return 'KELP';
  return '';
}

export const reefLibrary = `
  uniform sampler2D reefAtlas;
  uniform float reefStrength;
  vec2 reefUV(vec2 p) { return (p-vec2(44.,-15.))*.05+.5; }
  float reefMask(vec2 uv) {
    vec2 edge=abs(uv-.5);
    return reefStrength*(1.-smoothstep(.405,.5,max(edge.x,edge.y)));
  }
  float reliefShadow(vec3 p,vec3 axis) {
    float shade=0.;
    for(int i=0;i<6;i++){
      float t=.08+.062*float(i*i);
      vec3 q=p+t*axis;
      vec2 uv=reefUV(q.xz);
      float top=textureLod(reefAtlas,clamp(uv,.003,.997),.45+t*.78).g*12.-16.;
      shade=max(shade,smoothstep(.015,.245,top-q.y)*(1.-.32*t));
    }
    return shade;
  }
`;

// Evaluate derivatives outside divergent branches. The transition to adjacent
// seabed tiles is continuous and the texture follows world coordinates.
export const reefPigment = `
  vec2 siteUV=reefUV(waterWorld.xz);
  // The atlas height and sky channels belong exclusively to Bonfim.
  // The repeatable grain and pores also work on the travelling colonies.
  float localAtlas=reefMask(siteUV);
  float inReef=reefStrength*waterImmersion*(1.-smoothstep(14.,24.,distance(cameraPosition,waterWorld)));
  vec3 dpX=dFdx(waterWorld),dpY=dFdy(waterWorld);
  vec2 grainUV=waterWorld.xz+waterWorld.y*vec2(.61,.47);
  #if defined(REEF_POLYP) || defined(REEF_KELP)
    grainUV*=2.3;
  #else
    grainUV*=.52;
  #endif
  vec2 gx=dFdx(grainUV),gy=dFdy(grainUV);
  float reefBump=0.;
  float contact=1.;
  if(inReef>.001) {
    vec2 detail=textureGrad(reefAtlas,grainUV,gx,gy).ba;
    float grain=detail.x-.5;
    float pore=smoothstep(.05,.45,detail.y);
    #ifdef REEF_SAND
      if(localAtlas>.001) contact=mix(1.,.15+.85*pow(textureLod(reefAtlas,siteUV,1.05).r,1.6),inReef*localAtlas);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.344,.205)*(.66+grain*.72+.12*pore),inReef*.42);
      reefBump=.013*grain;
    #elif defined(REEF_STONE)
      vec3 ochre=mix(vec3(.28,.36,.16),vec3(1.06,.83,.65),smoothstep(-.22,.18,grain));
      diffuseColor.rgb*=mix(vec3(1.),ochre*(.77+.23*pore),inReef);
      reefBump=.049*grain+.002*pore;
      float ledge=1.-smoothstep(16.,36.,length(waterWorld.xz-vec2(144.,16.)));
      float gorge=1.-smoothstep(16.,30.,length(waterWorld.xz-vec2(-144.,16.)));
      ledge=max(max(ledge,gorge),smoothstep(126.,180.,length(waterWorld.xz))*.84);
      // The chamber and both mouths share the offshore granite material.
      ledge=max(ledge,abs(caveRoof.w)*(1.-smoothstep(8.,12.,length(waterWorld.xz-caveRoof.xz))));
      if(ledge>.001){
        vec3 blend=pow(abs(normalize(cross(dpX,dpY))),vec3(4.));
        blend/=max(.0001,blend.x+blend.y+blend.z);
        vec3 pStone=waterWorld*1.14;
        vec3 rockPhoto=texture2D(slopeRock,pStone.yz).rgb*blend.x
          +texture2D(slopeRock,pStone.xz).rgb*blend.y
          +texture2D(slopeRock,pStone.xy).rgb*blend.z;
        if(gorge>.001){
          vec3 detail=texture2D(slopeRock,vec2(pStone.z+.23*pStone.x,pStone.y)*.34).rgb;
          rockPhoto=mix(rockPhoto,rockPhoto*(.52+detail*3.4),gorge);
        }
        float mineral=dot(rockPhoto,vec3(.33,.55,.12));
        float crust=smoothstep(.28,.48,mineral+.23*pore+.13*grain);
        vec3 rockTint=vec3(.024,.026,.028)+mineral*vec3(.46,.45,.41)+crust*vec3(.19,.14,.084);
        #ifdef USE_COLOR
          rockTint*=mix(vec3(1.),vec3(1.15,1.14,1.18)*vColor.rgb*1.54,gorge);
        #endif
        diffuseColor.rgb=mix(diffuseColor.rgb,rockTint,ledge*.93);
        reefBump=mix(reefBump,.017*mineral+.004*crust+.006*grain,ledge);
      }
    #elif defined(REEF_POLYP)
      vec3 pigment=diffuseColor.rgb;
      pigment=mix(vec3(dot(pigment,vec3(.21,.72,.07))),pigment,1.16);
      diffuseColor.rgb=mix(diffuseColor.rgb,max(pigment,vec3(.015))*(.54+.44*pore+grain*.43),inReef);
      reefBump=.0017*pore+.006*grain;
    #else
      diffuseColor.rgb*=mix(vec3(1.),vec3(.78,1.22,.94)*(.94+.38*grain),inReef);
      reefBump=.002*grain;
    #endif
  }
`;

export const reefNormal = `
  vec2 dh=vec2(dFdx(reefBump),dFdy(reefBump));
  vec3 rx=cross(mat3(viewMatrix)*dpY,normal);
  vec3 ry=cross(normal,mat3(viewMatrix)*dpX);
  float determinantReef=dot(mat3(viewMatrix)*dpX,rx);
  vec3 grad=sign(determinantReef)*(dh.x*rx+dh.y*ry)/max(1e-8,abs(determinantReef));
  normal=normalize(normal-inReef*grad/(1.+length(grad)));
`;

export const reefLight = `
  if(inReef>.001){
    vec3 p=vec3(waterWorld.x,waterWorld.y-seaLevel,waterWorld.z);
    float shade=0.;
    if(localAtlas>.001) shade=localAtlas*reliefShadow(p,axis);
    float direct=dayBeam*exp(-subDepth*.054);
    vec3 grazing=albedo*vec3(1.,.91,.72)*face*direct*.46;
    float secondary=1.;
    #ifdef REEF_SAND
      secondary=1.-sandWeight;
      lit+=localAtlas*albedo*vec3(.65,.92,.78)*dayBeam*(.54+caustic)*face;
    #endif
    float focus=0.;
    if(secondary*direct>.001)focus=secondary*lightNet(projection*1.31+vec2(4.,8.),waterTime*.77,footprint*1.31);
    grazing+=vec3(.28,.40,.32)*focus*direct*face;
    float directional=.67+.34*face;
    vec3 contrast=lit*directional*(1.-.51*shade*dayBeam)+grazing*(1.-shade);
    lit=mix(lit,contrast,inReef)*contact;
  }
`;
