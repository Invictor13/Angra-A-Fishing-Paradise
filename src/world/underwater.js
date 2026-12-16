import { DiveOptics, cameraWater } from './dive-optics.js';
import { kelpPigment } from './kelp.js';
import { cloudField } from './sky.js';
import { createSandAtlas } from './ocean-atlas.js';
import { tissueLibrary, headLibrary, octopusSkin, jellySkin, turtleSkin, raySkin } from './meadow-skin.js';
import { fishMotion, applyFishSkinShader, reefSkinKeys } from './reef-fish.js';
import { graniteAtlas, graniteLibrary, granitePigment } from './granite-material.js';
import { diveSite, chunkSize } from './seabed-field.js';
import { Vector3, Vector4, PointLight } from 'three';
import { submergedLight, waterColumn } from './water-column.js';
import { reefLighting, reefLibrary, reefPigment, reefNormal, reefLight, reefKind } from './reef-light.js';
import { bonfimKind, bonfimLibrary, bonfimPigment, bonfimRoughness, bonfimNormal, porchLight, bounceLight } from './bonfim-pbr.js';
import { Plankton } from './plankton.js';
import { sandBank } from './seabed-field.js';

// Superimpose short wind ripples on the metre-scale collision mesh.
const bankPigment = `
  vec2 delta=abs(waterWorld.xz-vec2(${sandBank.x},${sandBank.z}))-vec2(${sandBank.halfWidth},${sandBank.halfLength});
  float sandWeight=waterImmersion*(1.-smoothstep(0.,6.,length(max(delta,0.))));
  vec2 qBed=waterWorld.xz;
  float silt=1.-smoothstep(16.,36.,length((qBed-vec2(144.,16.))*vec2(1.,.62)));
  float shoreRadius=length((qBed+vec2(0.,5.))*vec2(1.,.79));
  float shallowSand=1.-smoothstep(14.,31.,shoreRadius+4.*(mottling-.5));
  sandWeight=max(sandWeight,waterImmersion*shallowSand*smoothstep(-6.,-2.,waterWorld.y-seaLevel));
  #ifdef OCEAN_BED
    sandWeight=max(sandWeight,oceanBed.x*waterImmersion);
    silt=max(silt,oceanBed.y);
    contact*=1.-.49*oceanBed.z;
  #endif
  if(silt>.001){
    vec2 uvSilt=qBed*.59;
    float photo=texture2D(siltPhoto,uvSilt).g;
    float patchSand=texture2D(siltPhoto,mat2(.18,.24,-.24,.18)*uvSilt).g;
    float trail=qBed.x+.44*sin(2.7*qBed.y)+.12*sin(5.6*qBed.y)+.24*mottling;
    float groove=1.-smoothstep(.006,.036,abs(fract(trail*.37)-.46));
    float dust=(.26+.24*mottling+.18*grains+.11*pores+1.2*photo+.39*patchSand-.105*groove);
    dust*=.69+.106*sin(qBed.y*4.1-qBed.x*2.+mottling*4.+2.*sin(qBed.x*.72))+.07*grains;
    reefBump=mix(reefBump,.008*photo-.0014*groove,silt);
    vec2 shadowUV=(qBed-vec2(144.,16.))/16.+.5;
    if(max(abs(shadowUV.x-.5),abs(shadowUV.y-.5))<.5)
      contact*=1.-.92*texture2D(slopeShade,shadowUV).r;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.267,.238)*dust,silt);
    contact*=1.-.52*silt*(1.-smoothstep(.12,1.14,length(qBed-vec2(141.55,16.))));
  }
  vec2 meadowDelta=abs(qBed-vec2(-36.,54.))-vec2(11.,16.);
  float grassShelf=waterImmersion*(1.-smoothstep(0.,7.,length(max(meadowDelta,0.))));
  sandWeight=max(sandWeight,grassShelf);
  if(grassShelf>.001){
    vec2 rootUV=(qBed-vec2(-52.,32.))/vec2(32.,46.08);
    float roots=texture2D(rootShade,rootUV).r;
    float shade=texture2D(rootShade,rootUV+vec2(.004,.002)).r;
    contact*=1.-grassShelf*(.61*roots+.22*shade*waterDay);
  }
  // Smooth sediment waves run across the current. Keep grain out of their phase.
  float drift=sedimentNoise(qBed*.42);
  float crest=dot(qBed,vec2(10.4,-5.8))+1.45*sin(qBed.y*1.27+qBed.x*.59)
    +4.7*drift+.56*sin(qBed.x*2.3+qBed.y*1.9);
  float ridgeFade=1.-smoothstep(.65,2.5,fwidth(crest));
  float dune=(sin(crest)-.26*cos(2.*crest+.48))*(.72+.54*drift);
  float lee=smoothstep(-.62,.81,cos(crest-.42));
  float nearGrain=1.-smoothstep(2.,7.,distance(cameraPosition,waterWorld));
  float shell=smoothstep(.8,.96,pores)*smoothstep(.6,.95,grains);
  vec3 quartz=vec3(.56,.356,.137)*(.75+.24*mottling+(.19*dune+.17*(lee-.5))*ridgeFade
    +nearGrain*(.58*(grains-.5)+.36*(pores-.5)+.75*shell));
  diffuseColor.rgb=mix(diffuseColor.rgb,quartz,sandWeight);
  reefBump=mix(reefBump,.047*dune*ridgeFade+.0014*(grains+shell)*nearGrain,sandWeight);
  reefBump+=.012*dryRipple*rippleFade;
  reefBump=mix(reefBump,.0009*photoGrain+.0006*grains,.25*beachClose*(1.-wetSand));
  vec2 toOct=qBed-octPose.xy;
  if(dot(toOct,toOct)<.49){
    vec2 qOct=vec2(dot(toOct,vec2(octPose.w,-octPose.z)),dot(toOct,octPose.zw));
    float arm=abs(sin(4.*(atan(-qOct.y+.037,qOct.x)-.22)));
    float radial=length(qOct);
    float shade=(1.-smoothstep(.078,.34,radial))+.36*(1.-smoothstep(.0,.72,arm))*(1.-smoothstep(.23,.47,radial));
    contact*=1.-.87*min(1.,shade);
  }
  vec2 offset=qBed-rayPose.xy;
  vec2 localRay=vec2(dot(offset,vec2(rayPose.w,-rayPose.z)),dot(offset,rayPose.zw));
  float shadow=length(localRay*vec2(1.13,1.65));
  contact*=1.-.82*sandWeight*waterDay*(1.-smoothstep(.35,1.25,shadow));
`;

const groundTexture = `
  float sedimentHash(vec2 p) {
    vec3 n=fract(vec3(p.xyx)*vec3(.1031,.1077,.0973));
    n+=dot(n,n.yzx+33.33);
    return fract((n.x+n.y)*n.z);
  }
  float sedimentNoise(vec2 p) {
    vec2 grid=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(sedimentHash(grid),sedimentHash(grid+vec2(1,0)),f.x),
               mix(sedimentHash(grid+vec2(0,1)),sedimentHash(grid+1.),f.x),f.y);
  }
`;
const groundPigment = `
  vec3 groundNormal=abs(normalize(cross(dFdx(waterWorld),dFdy(waterWorld))));
  vec2 bedUV=waterWorld.xz+waterWorld.y*vec2(.51,.83);
  if(groundNormal.y<.52)bedUV=vec2(waterWorld.x+waterWorld.z*.78,waterWorld.y);
  float mottling=sedimentNoise(bedUV*.9)*.54 + sedimentNoise(bedUV*3.8)*.30 + sedimentNoise(bedUV*16.)*.16;
  float sandWave=sin(dot(bedUV,vec2(9.6,6.4))+mottling*6.+sin(bedUV.y*1.6));
  float grains=sedimentNoise(bedUV*71.);
  float pores=sedimentNoise(bedUV*31.+vec2(1.,3.));
  vec3 coating=mix(vec3(.31,.46,.26),vec3(1.2,1.08,.91),smoothstep(.27,.59,mottling));
  diffuseColor.rgb*=coating*(.62+.43*grains+.28*pores+.085*sandWave);
  #ifdef REEF_SAND
    float beachBand=smoothstep(-.95,-.08,waterWorld.y-seaLevel);
    float swashAlong=sin(waterWorld.x*.18-waterWorld.z*.14+waterTime*.16)*.58+sin(waterWorld.x*.37+waterWorld.z*.29-waterTime*.09)*.28;
    float swashPhase=fract(waterTime*.24+swashAlong*.095);
    float swashLive=swashPhase<.32?pow(smoothstep(0.,.32,swashPhase),.72):1.-pow(smoothstep(.32,.88,swashPhase),1.35);
    float setLift=.72+.34*sin(waterTime*.24+sin(waterTime*.11)*1.3);
    float liveReach=swashLive*setLift*(.04+.19*waterSea);
    float crestReach=(.045+.15*waterSea)*setLift;
    float highWater=max(liveReach,crestReach*.82)+.022+.014*(mottling-.5);
    float elev=waterWorld.y-seaLevel;

    // Close to water: wave wash smooths sand completely flat & sleek (wetSand + smooth tidal zone)
    // Far from water: dry sand blooms into soft sculpted dunes, scoops & hollows (Photos 2 & 3)
    float wetSand=1.-smoothstep(highWater-.030,highWater+.032,elev);
    float dampHalo=1.-smoothstep(highWater,highWater+.08+.04*waterSea,elev);
    float tidalSmooth=smoothstep(highWater+.08,highWater+.36+.08*waterSea,elev)*beachBand;

    vec2 sandPhotoUV=waterWorld.xz*.88;
    vec4 sandRelief=texture2D(sandAtlas,waterWorld.xz*.34);
    vec4 sandDetail=texture2D(sandAtlas,mat2(.80,.60,-.60,.80)*waterWorld.xz*.85+vec2(.37,.61));
    float fineSandGrain=texture2D(sandAtlas,waterWorld.xz*2.15).a;
    vec3 sandRGB=texture2D(siltPhoto,sandPhotoUV).rgb;
    float sPhotoA=sandRGB.g;
    float sPhotoB=texture2D(siltPhoto,mat2(.24,.31,-.31,.24)*sandPhotoUV).g;
    float beachClose=beachBand*(1.-smoothstep(2.,18.,distance(cameraPosition,waterWorld)));
    float photoGrain=clamp(.96+.36*(fineSandGrain-.5)+.26*(sPhotoA-.35),.78,1.24);

    // Broad asymmetric wind ripples over the photographed grain.
    float ripplePhase=waterWorld.z*19.+waterWorld.x*3.2
      +1.65*sin(waterWorld.x*1.9+waterWorld.z*.72)+2.8*mottling;
    float rippleFade=tidalSmooth*(1.-smoothstep(.65,2.7,fwidth(ripplePhase)));
    float dryRipple=sin(ripplePhase)-.24*cos(2.*ripplePhase+.48);
    float sandHeight=sandRelief.b*.64+sandDetail.b*.36;
    float hollowShade=mix(1.,.54+.58*(sandHeight*(.35+.65*sandHeight)),tidalSmooth);
    hollowShade+=rippleFade*(.09*dryRipple+.055*smoothstep(.7,1.04,dryRipple));

    // Rich golden beach sand (Photo 2 & 4) -> smooth warm wet amber near waves (Photo 4)
    vec3 drySandCol=vec3(.84,.69,.46);
    vec3 dampSandCol=vec3(.73,.57,.37);
    vec3 wetSandCol=vec3(.46,.29,.145);
    vec3 baseBeach=mix(mix(drySandCol,dampSandCol,dampHalo*.60),wetSandCol,wetSand);
    float sparkle=smoothstep(.88,.99,fineSandGrain)*tidalSmooth*waterDay*beachClose*.18;
    vec3 finalBeach=baseBeach*photoGrain*hollowShade*(.95+.08*(fineSandGrain-.5))+vec3(.14,.11,.07)*sparkle;
    diffuseColor.rgb=mix(diffuseColor.rgb,finalBeach,beachBand);
  #endif
`;

export class Underwater {
  constructor(scene, ocean) {
    this.ocean = ocean;
    this.optics=new DiveOptics();
    this.reef = reefLighting();
    this.slopeShade={value:null};
    this.walker = new Vector3(0,1000,0);
    this.lamp={value:0};
    this.wreck={value:new Vector4()};
    this.cave={value:new Vector4(0,0,0,0)};
    this.canopy={value:new Vector4(0,0,0,0)};
    this.octPose={value:new Vector4(1000,1000,0,1)};
    this.rayPose={value:new Vector4(1000,1000,0,1)};
    this.plankton = new Plankton(scene, ocean, this.lamp);
    this.light = new PointLight('#dffaff', 0, 11, 1.6);
    scene.add(this.light);

    this.shaded = new Set();
    this.shadeScene(scene);

    this.submergedDetails = [];
    scene.traverse(object => {
      if (object.name.startsWith('Veg_Algas_e_capim_marinho')) this.submergedDetails.push(object);
    });
  }

  shadeScene(root) {
    root.traverse(object => {
      if (!object.isMesh) return;
      for (const item of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!item?.isMeshStandardMaterial || this.shaded.has(item)) continue;
        this.shaded.add(item);
        this.shade(item);
      }
    });
  }

  shade(material) {
    const localReef=material.userData.bonfimReef===true;
    const chapel=material.userData.chapel;
    const marine=material.userData.marine;
    const wreck=material.name==='Madeira_Sal';
    const school=material.userData.reefSpecies;
    const granite=material.name==='Granito Bonfim';
    const growth=material.name==='Cracas Bonfim' ? 'shell' : material.name==='Alga_Bonfim' ? 'blade' :
      material.name==='Coral_Cerebro' ? 'brain' : material.name==='Coral_Lobado' ? 'lobe' : material.name==='Coral_Esponja' ? 'tube' : '';
    const reef = granite ? 'STONE' : reefKind(material.name);
    const animal=material.name.startsWith('Animal_') ? material.name.slice(7) : '';
    const meadow=material.userData.meadow===true;
    const softBody=animal==='polvo'||animal==='agua-viva';
    if(animal==='agua-viva'){
      material.transparent=true;
      material.depthWrite=false;
      material.roughness=.23;
    }
    if(animal==='polvo')material.roughness=.39;
    if(animal==='tartaruga-verde')material.roughness=.39;
    const animation = animal || (material.name==='Alga_Gigante' ? 'kelp' : material.name==='Gorgonia_Bonfim' ? 'fan' : material.name === "BonfimGrass" ? "grass" : material.name === "BonfimTuft" ? "landgrass" : material.name === "BonfimFoliage" ? "landleaf" : material.name === "BonfimFrond" ? "landfrond" : material.name.startsWith('Fauna_') ? 'fish' : material.name.startsWith('Alga_') ? 'algae' : '');
    const offshore=material.name==='Sedimento oceânico';
    const sediments = offshore || material.name === 'Sedimento costeiro' || (material.name.startsWith('Rocha_') && !material.map);
    const bonfim = (!reef && !granite && !growth && !sediments && !wreck) ? bonfimKind(material.name) : '';
    const kind = animal==='agua-viva' || material.name==='Luz_Abissal' ? 'LUMEN' : animal || animation==='fish' ? 'FISH' : (animation==='algae' || animation==='landleaf' || animation==='landfrond') ? 'FOLIAGE' : material.name==='Esponja_Lanterna' ? 'SPONGE' : 'STATIC';
    material.onBeforeCompile = shader => {
      if(chapel==='plaster')shader.uniforms.porchAO={value:material.userData.contacts};
      if(marine){
        const swimmer=['dolphin','shark','whaleShark'].includes(marine);
        const soft=['anemone','puffer'].includes(marine);
        if(marine!=='shoal' && this.reefMaps){
          // A single filtered photographic sample drives pigment, roughness and
          // screen-space surface relief. UVs follow the undeformed skin.
          // Lower left, span and exposure for each flank / carapace crop.
          const [u,v,w,h,gain]={
            dolphin:[.39,.48,.18,.17,2.7],shark:[.525,.59,.145,.105,1.1],
            whaleShark:[.327,.505,.135,.103,9],star:[.35,.41,.28,.29,1.4],
            urchin:[.33,.38,.22,.22,5],siri:[.41,.36,.19,.205,9],
            crab:[.375,.595,.088,.07,2],goia:[.43,.62,.135,.087,10],
            puffer:[.345,.64,.135,.11,1.6],anemone:[.31,.615,.11,.175,1.4]
          }[marine];
          shader.uniforms.marinePhoto={value:this.reefMaps[marine]};
          shader.vertexShader='varying vec2 skinUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',
            '#include <uv_vertex>\nskinUV=uv;');
          shader.fragmentShader='uniform sampler2D marinePhoto; varying vec2 skinUV;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`
              #include <map_fragment>
              vec2 tile=1.-abs(mod(skinUV,2.)-1.);
              vec2 sampleUV=vec2(${u},${v})+tile*vec2(${w},${h});
              vec3 tissue=texture2D(marinePhoto,sampleUV).rgb;
              float relief=clamp(dot(tissue,vec3(.23,.65,.12))*${gain.toFixed(2)},0.,1.);
              vec3 pigment=clamp(tissue*${gain.toFixed(2)},vec3(.06),vec3(1.));
              diffuseColor.rgb*=mix(vec3(1.),.55+pigment,${swimmer?'.41':'.61'});
              diffuseColor.rgb*=1.+(relief-.45)*${swimmer?'.24':soft?'.35':'.63'};
            `)
            .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
              roughnessFactor+=.16*(.52-relief);`)
            .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
              vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
              vec3 rx=cross(ty,normal),ry=cross(normal,tx);
              float area=dot(tx,rx);
              vec3 slope=(rx*dFdx(relief)+ry*dFdy(relief))*sign(area)/max(abs(area),1e-9);
              normal=normalize(normal-slope*${swimmer?'.0012':soft?'.0006':'.0015'});
            `);
        }
        shader.vertexShader='attribute float marinePhase; varying vec3 marinePoint; uniform float waterTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          marinePoint=position;
          float rhythm=waterTime*${marine==='shoal'?'9.2':marine==='whaleShark'?'1.96':marine==='dolphin'?'4.8':'3.52'}+marinePhase;
          float glide=.5+.5*sin(.31*rhythm);
          float wave=sin(rhythm+position.z*5.+.42*glide);
          float flex=1.-smoothstep(-.58,.18,position.z);
          ${swimmer?`
            float beat=flex*wave*(.42+.58*glide);
            float paddle=smoothstep(.105,.205,abs(position.x))*smoothstep(-.02,.08,position.z);
            transformed.y+=paddle*(.019*sin(.46*rhythm+sign(position.x))-.012*wave);
            transformed.z+=.016*beat*beat;
            ${marine==='dolphin'?'transformed.y+=.113*beat;':'transformed.x+=.138*beat;'}
          `:marine==='shoal'?'transformed.x+=.127*flex*wave;':
            marine==='puffer'?`
              transformed.x+=.036*flex*sin(2.*rhythm+position.z*12.);
              transformed.z+=.013*smoothstep(.088,.116,abs(position.x))*sin(4.*rhythm+sign(position.x));`:
            marine==='anemone'?'transformed.xz+=smoothstep(.07,.23,position.y)*vec2(.031*sin(.34*rhythm+position.x*8.),.022*cos(.28*rhythm+position.z*12.));':
            ['crab','siri','goia'].includes(marine)?`
              float gait=rhythm*2.+position.z*63.+sign(position.x)*1.57;
              float leg=smoothstep(.102,.17,abs(position.x))*(1.-smoothstep(.073,.096,position.z));
              transformed.y+=leg*.014*max(0.,sin(gait));
              transformed.x+=leg*.012*cos(gait);
              float claw=smoothstep(.085,.193,position.z)*sin(.52*rhythm+sign(position.x));
              transformed.y+=claw*(.012+.006*sign(position.y-.077));`:''}
        `);
        shader.fragmentShader='varying vec3 marinePoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 mp=marinePoint;
          ${['goia','siri','crab','star'].includes(marine)?`
            float flecks=.5+.5*sin(mp.x*217.+mp.z*194.);
            float mottling=sin(87.*mp.x+sin(mp.z*67.)*2.)*cos(79.*mp.z+sin(mp.x*133.));
            diffuseColor.rgb*=.82+.27*mottling+.18*flecks;
            diffuseColor.rgb+=vec3(.27,.18,.073)*smoothstep(.76,.98,mottling)*flecks;
          `:''}
          ${marine==='whaleShark'||marine==='puffer'?`
            vec2 cells=vec2(mp.z,atan(mp.y,abs(mp.x)+.0001)*.124)*${marine==='puffer'?'28.':'31.'};
            cells.x+=.22*sin(cells.y*1.24);
            float dots=1.-smoothstep(.108,.21,length(fract(cells)-.5));
            diffuseColor.rgb=mix(diffuseColor.rgb,${marine==='puffer'?'vec3(.043,.024,.009)':'vec3(.86,.91,.86)'},dots*smoothstep(-.04,.01,mp.y));
          `:''}
        `);
      }
      const hasRockTex = (bonfim === 'rock' || bonfim === 'path' || bonfim === 'walkstone') && !!this.reefMaps?.albedo;
      if(offshore){
        shader.vertexShader='attribute vec3 habitat; varying vec3 oceanBed;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\noceanBed=habitat;');
        shader.fragmentShader='#define OCEAN_BED\nvarying vec3 oceanBed;\n'+shader.fragmentShader;
      }
      if(school!==undefined){
        applyFishSkinShader(shader,school,this.reefMaps[reefSkinKeys[school]]);
      }
      if (reef) Object.assign(shader.uniforms,this.reef);
      if(granite || growth)shader.uniforms.graniteMap=this.graniteMap??={value:graniteAtlas()};
      if(growth){
        if(growth==='brain'){
          shader.uniforms.coralSkin={value:this.reefMaps.coral};
          shader.vertexShader='varying vec3 coralPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncoralPoint=position;');
          shader.fragmentShader='varying vec3 coralPoint; uniform sampler2D coralSkin;\n'+shader.fragmentShader;
        }
        shader.vertexShader='varying vec2 growthUV;\n'+shader.vertexShader.replace(
          '#include <uv_vertex>', '#include <uv_vertex>\ngrowthUV=uv;');
        shader.fragmentShader='varying vec2 growthUV; uniform sampler2D graniteMap;\n'+shader.fragmentShader.replace(
          '#include <color_fragment>', `#include <color_fragment>
          vec4 speck=texture2D(graniteMap,growthUV*vec2(1.,.48));
          float t=growthUV.y;
          `+(growth==='tube' ? `
            float pores=smoothstep(.3,.61,speck.r+.17*speck.b);
            diffuseColor.rgb*=.46+.69*pores+.27*speck.g;
            reefBump+=.002*pores;
          ` : growth==='lobe' ? `
            vec2 tile=growthUV*vec2(25.,13.)+.35*speck.rb;
            tile.x+=.5*mod(floor(tile.y),2.);
            vec2 local=fract(tile)-.5;
            float angle=atan(local.y,local.x+.0001);
            float r=length(local);
            float crown=exp(-68.*(r-.29)*(r-.29))*(.73+.27*cos(12.*angle));
            float relief=.62*smoothstep(.04,.24,r)+.46*crown;
            float visible=1.-smoothstep(.28,1.2,length(fwidth(tile)));
            diffuseColor.rgb*=mix(.86,.25+.31*speck.r+.87*relief,visible);
            reefBump+=.003*relief*visible;
          ` : growth==='brain' ? `
            vec3 tile=coralPoint*.69+.075*sin(coralPoint.yzx*3.);
            vec3 weights=pow(abs(normalize(coralPoint)),vec3(6.));
            weights/=dot(weights,vec3(1.));
            vec3 photo=texture2D(coralSkin,tile.xz).rgb*weights.y
              +texture2D(coralSkin,tile.xy).rgb*weights.z
              +texture2D(coralSkin,tile.zy).rgb*weights.x;
            float ridge=smoothstep(.025,.48,photo.r);
            reefBump=.006*ridge+.0015*photo.g;
            diffuseColor.rgb*=mix(vec3(.25,.27,.16),vec3(1.14,1.03,.86),ridge)*(.51+photo.g);
          ` : growth==='shell' ? `
            float rib=cos(150.79645*growthUV.x+1.4*speck.b);
            float rings=cos(91.*t+5.*speck.b);
            float base=smoothstep(.04,.32,t+.09*speck.r);
            diffuseColor.rgb*=mix(vec3(.23,.17,.085),vec3(1.),base)
              *(.52+.68*speck.r+.28*speck.g+.17*rib+.085*rings);
          ` : `
            float edge=abs(growthUV.x);
            float spine=1.-smoothstep(.015,.085+fwidth(edge),edge);
            float vein=cos(108.*t-11.*edge+speck.b*3.);
            diffuseColor.rgb*=mix(vec3(.52,.58,.32),vec3(1.28,1.08,.72),speck.b)
              *(.69+.57*speck.r+.085*vein+.36*spine);
            diffuseColor.rgb+=vec3(.07,.038,.005)*smoothstep(.78,.99,edge)*t;
          `));
      }
      shader.uniforms.caveRoof=this.cave;
      shader.uniforms.kelpSite=this.canopy;
      shader.uniforms.glowSite=this.plankton.garden;
      shader.uniforms.glowWake=this.plankton.wake;
      if(animation==='kelp'){
        shader.uniforms.kelpPhoto={value:this.reefMaps?.kelp??null};
        shader.vertexShader='attribute vec3 blade; varying vec3 frond;\n'+shader.vertexShader;
        shader.fragmentShader='uniform sampler2D kelpPhoto; varying vec3 frond;\n'+shader.fragmentShader;
      }
      shader.uniforms.wreckSite=this.wreck;
      if(wreck){
        shader.vertexShader='varying vec3 timber;\n'+shader.vertexShader.replace(
          '#include <uv_vertex>','#include <uv_vertex>\ntimber=position;');
        shader.fragmentShader='varying vec3 timber;\n'+tissueLibrary+shader.fragmentShader.replace(
          '#include <color_fragment>',`
            #include <color_fragment>
            vec3 pWood=timber;
            float erosion=volumeNoise(pWood*3.6);
            float grit=volumeNoise(pWood*36.);
            float streak=volumeNoise(pWood*vec3(13.,61.,2.4)+2.*erosion);
            float grain=.42+.64*streak+.35*grit;
            float fleck=smoothstep(.62,.84,erosion*.64+grit*.48);
            vec3 worn=mix(diffuseColor.rgb*grain,vec3(.42,.12,.031),.44*fleck);
            float moss=smoothstep(.44,.8,volumeNoise(pWood*2.1+51.)+.22*grit);
            worn=mix(worn,vec3(.13,.19,.056)*grain,.79*moss);
            worn+=vec3(.16,.12,.07)*smoothstep(.72,.85,grit)*fleck;
            diffuseColor.rgb=worn*(.52+.48*smoothstep(.0,.68,timber.y));
          `);
      }
      shader.uniforms.rayPose=this.rayPose;
      shader.uniforms.octPose=this.octPose;
      if(reef==='SAND'){
        shader.uniforms.rootShade=this.rootShade;
        shader.uniforms.slopeShade=this.slopeShade;
        shader.uniforms.siltPhoto={value:this.reefMaps?.sand ?? null};
        shader.uniforms.shoreNormal={value:this.reefMaps?.sandNormal ?? null};
        shader.uniforms.sandAtlas=this.sandAtlas??={value:createSandAtlas()};
      }
      if(reef==='STONE')shader.uniforms.slopeRock={value:this.reefMaps?.albedo ?? null};
      if(hasRockTex)shader.uniforms.bonfimRockAlbedo={value:this.reefMaps.albedo};
      if(bonfim==='shore'||bonfim==='walkstone'){
        const maps=this.ocean.stoneMaps??(this.reefMaps?[this.reefMaps.albedo,this.reefMaps.normal,this.reefMaps.arm]:[]);
        if(maps[0])shader.uniforms.bonfimRockAlbedo={value:maps[0]};
        if(maps[1])shader.uniforms.shoreRelief={value:maps[1]};
        if(maps[2])shader.uniforms.shoreArm={value:maps[2]};
        if(bonfim==='shore')shader.uniforms.highWaterMap={value:this.ocean.shoreline.texture};
      }
      if(softBody||animal==='arraia'||animal==='tartaruga-verde'){
        if(animal!=='agua-viva')shader.uniforms.animalPhoto={value:animal==='polvo'?this.reefMaps.octopus:animal==='arraia'?this.reefMaps.ray:this.reefMaps.turtle};
        shader.vertexShader='varying vec3 animalPoint;\n'+shader.vertexShader.replace(
          '#include <uv_vertex>','#include <uv_vertex>\nanimalPoint=position;');
        shader.fragmentShader='varying vec3 animalPoint; uniform sampler2D animalPhoto;\n'+tissueLibrary+
          (animal==='tartaruga-verde'?headLibrary:'')+shader.fragmentShader;
      }
      shader.uniforms.diveLamp = this.lamp;
      shader.uniforms.waterImmersion = this.ocean.uniforms.immersed;
      shader.uniforms.seaLevel = { value: this.ocean.seaLevel };
      shader.uniforms.waterTime = this.ocean.uniforms.time;
      shader.uniforms.waterDay = this.ocean.uniforms.daylight;
      shader.uniforms.waterCover=this.ocean.uniforms.cover;
      shader.uniforms.waterRain = this.ocean.uniforms.rain;
      shader.uniforms.waterSea = this.ocean.uniforms.seaState;
      shader.uniforms.opticalDensity = this.ocean.uniforms.opticalDensity;
      Object.assign(shader.uniforms,this.optics.uniforms);
      shader.uniforms.waterSun = this.ocean.uniforms.sun;
      if (animation === 'grass') {
        shader.uniforms.walker = { value: this.walker };
        shader.vertexShader = 'uniform vec3 walker; uniform float waterTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec3 blade = (modelMatrix * vec4(position,1.)).xyz;
          float tip = smoothstep(1.372,1.45,position.y);
          float gust = sin(dot(blade.xz,vec2(1.35,.54))-waterTime*2.35);
          float breeze = gust*.027 + .012*sin(blade.z*4.1-waterTime*4.);
          vec3 delta = blade - walker;
          float bend = 1.-smoothstep(.12,.78,length(delta));
          vec2 push = delta.xz/max(.08,length(delta.xz))*bend*.075;
          vec3 move = vec3(breeze+push.x,-bend*.046,breeze*.38+push.y);
          transformed += tip * (move * mat3(modelMatrix)) / dot(modelMatrix[0].xyz,modelMatrix[0].xyz);
        `);
      } else if (animation === 'landgrass') {
        shader.uniforms.walker = { value: this.walker };
        shader.vertexShader = 'uniform vec3 walker; uniform float waterTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec4 gInst = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            gInst = instanceMatrix * gInst;
          #endif
          vec3 gWorld = (modelMatrix * gInst).xyz;
          float gTip = smoothstep(0.015, 0.10, position.y);
          float gGust = sin(dot(gWorld.xz, vec2(1.25, 0.62)) - waterTime * 2.4);
          float gBreeze = gGust * 0.024 + 0.011 * sin(gWorld.z * 4.3 - waterTime * 4.1);
          vec3 gDelta = gWorld - walker;
          float gBend = 1.0 - smoothstep(0.12, 0.78, length(gDelta));
          vec2 gPush = gDelta.xz / max(0.08, length(gDelta.xz)) * gBend * 0.075;
          float gFade = 1.0 - smoothstep(32.0, 48.0, distance(cameraPosition, gWorld));
          transformed *= gFade;
          transformed.x += gTip * (gBreeze + gPush.x);
          transformed.z += gTip * (gBreeze * 0.4 + gPush.y);
        `);
      } else if (material.name==='Luz_Abissal') {
        shader.vertexShader='uniform float waterTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float tip=max(0.,position.y);
          float sway=waterTime*1.16+dot(position.xz,vec2(3.,1.7));
          #ifdef USE_INSTANCING
            sway+=dot(instanceMatrix[3].xz,vec2(.45,.2));
          #endif
          transformed.x+=tip*tip*(.118*sin(sway)+.044*sin(sway*2.+tip*5.));
          transformed.z+=tip*tip*.087*cos(sway*.86);
          float flick=smoothstep(.08,.48,color.b+color.g);
          transformed.xz+=flick*tip*.032*vec2(sin(sway*1.74+position.y*8.),cos(sway*1.32));
        `);
      } else if (animation) {
        const motion = animation==='landfrond' ? `
          float tip=clamp(position.z/2.95,0.,1.);
          transformed.y+=tip*.065*sin(waterTime*1.65+swimPhase);
          transformed.x+=tip*.048*cos(waterTime*1.32+swimPhase*1.3);
        ` : animation==='landleaf' ? `
          transformed.x+=.022*sin(waterTime*2.15+swimPhase+position.y*2.1);
          transformed.z+=.018*cos(waterTime*1.85+swimPhase+position.x*2.1);
        ` : animation==='fan' ? `
          float height=max(0.,position.y);
          float flow=swimPhase-waterTime*1.04+position.x*.64;
          transformed.z+=height*height*(.073*sin(flow)+.024*sin(1.7*flow+height*3.));
          transformed.x+=.031*height*sin(flow*.74+height);
        ` : school!==undefined ? fishMotion : animal ? animalMotion(animal) : animation === 'fish'
          ? 'transformed.x += sin(waterTime * 8.0 + position.z * 16.0 + swimPhase) * max(0.0, .035-position.z) * .24;'
          : `
            float flex=max(0.,position.y);
            mat3 basis=mat3(modelMatrix);
            vec3 root=modelMatrix[3].xyz;
            #ifdef USE_INSTANCING
              basis*=mat3(instanceMatrix);
              root=(modelMatrix*instanceMatrix[3]).xyz;
            #endif
            // Adjacent fronds share the current even across chunk boundaries.
            float drift=dot(root.xz,vec2(.42,.24))-waterTime*.91;
            float pulse=sin(drift+flex*.86)+.43*sin(drift*1.73+flex*2.1);
            vec2 flow=vec2(.11+.105*pulse,.044+.078*cos(drift*.81+flex));
            flow+=vec2(.088,.044)*cos(waterTime*.37-dot(root.xz,vec2(.046,.028)));
            ${animation==='kelp' ? `
              frond=vec3(blade.xy,blade.z+swimPhase*3.);
              transformed+=normal*.019*abs(blade.x)*sin(blade.y*9.+frond.z+waterTime*1.35);
              float surge=dot(root.xz,vec2(.19,.12))-waterTime*.68;
              flow=flow*.14+vec2(.043,.024)+vec2(.078,.041)*sin(surge+flex*.31);
              flow+=vec2(-.022,.038)*cos(surge*.81+flex*.45);
            ` : ''}
            vec2 away=root.xz-cameraPosition.xz;
            float nearBlade=1.-smoothstep(.18,1.58,length(vec3(away,root.y+flex*basis[1].y-cameraPosition.y)));
            flow+=.31*nearBlade*away/max(.12,length(away))${animation==='kelp'?'/max(1.,flex*length(basis[1]))':''};
            vec3 bend=vec3(flow.x,-.5*dot(flow,flow),flow.y)*flex*length(basis[1]);
            transformed+=(bend*basis)/max(vec3(.0001),vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
            ${animation==='kelp'
              ? 'transformed.x+=.064*sin(waterTime*1.71+swimPhase+flex*1.35)*smoothstep(0.,2.,flex);'
              : 'transformed.x+=.034*flex*sin(waterTime*2.13+swimPhase+flex*3.7);'}
            ${meadow?`
              // Collapse the fine blades into their own roots before tile culling.
              float nearFade=1.-smoothstep(4.15,6.8,length(away));
              transformed*=mix(1.,nearFade,leafLayer);
            `:''}
          `;
        if(meadow)shader.vertexShader='attribute float leafLayer;\n'+shader.vertexShader;
        shader.vertexShader = 'uniform float waterTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          float swimPhase = 0.0;
          #ifdef USE_INSTANCING
            swimPhase = instanceMatrix[3].x * 0.45 + instanceMatrix[3].z * 0.20;
          #endif
          ${motion}
        `);
      }
      const landWet = kind === 'STATIC' && !reef && !sediments && !granite && !growth && !wreck;
      if(landWet){
        for(const key of ['turbulence','cloudDrift','cover','rain'])
          shader.uniforms[key]=this.ocean.uniforms[key];
      }
      const needWorldNormal = landWet || !!bonfim;
      if (needWorldNormal) {
        shader.vertexShader = 'varying vec3 waterWorldNormal;\n' + shader.vertexShader;
      }
      shader.vertexShader = 'varying vec3 waterWorld;\n' + shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
          vec4 waterLocal = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            waterLocal = instanceMatrix * waterLocal;
          #endif
          waterWorld = (modelMatrix * waterLocal).xyz;
          ${needWorldNormal ? `
            vec3 bfNLocal = objectNormal;
            #ifdef USE_INSTANCING
              bfNLocal = mat3(instanceMatrix) * bfNLocal;
            #endif
            waterWorldNormal = normalize((modelMatrix * vec4(bfNLocal, 0.0)).xyz);
          ` : ''}
        `,
      );
      // These materials never cross the waterline. Avoid compiling the
      // underwater scattering, wreck and cave paths for every dry surface.
      const dry=!!chapel || bonfim==='tile' || bonfim==='foliage' || bonfim==='tuft';
      const lighting = dry ? '' : reef ? submergedLight.replace('/* REEF_LIGHT */',reefLight) : submergedLight;
      const roughness = {SAND:.88, STONE:.64, POLYP:.56, KELP:.38}[reef];
      shader.fragmentShader = `
        #define DIVE_${kind}
        ${growth==='blade'?'#define LEAF_TRANSMISSION':''}
        ${hasRockTex?'#define BONFIM_ROCK_TEX':''}
        varying vec3 waterWorld;
        ${needWorldNormal ? 'varying vec3 waterWorldNormal;' : ''}
        ${reef==='STONE'?'uniform sampler2D slopeRock;':''}
        ${hasRockTex?'uniform sampler2D bonfimRockAlbedo;':''}
        ${bonfim==='shore'?'uniform sampler2D bonfimRockAlbedo, shoreRelief, shoreArm, highWaterMap;':bonfim==='walkstone'&&((this.ocean.stoneMaps?.[1]??this.reefMaps?.normal)&&(this.ocean.stoneMaps?.[2]??this.reefMaps?.arm))?'#define BONFIM_ROCK_RELIEF\nuniform sampler2D shoreRelief, shoreArm;':''}
        uniform vec4 wreckSite,caveRoof,kelpSite,rayPose,octPose,glowSite,glowWake;
        ${reef==='SAND'?'uniform sampler2D rootShade,slopeShade,siltPhoto,shoreNormal,sandAtlas;':''}
        uniform float seaLevel, waterTime, waterDay, waterRain, waterSea, waterImmersion, diveLamp, waterCover;
        uniform vec3 waterSun;
        ${landWet?'uniform sampler2D turbulence; uniform float cloudDrift,cover,rain;\n'+cloudField:''}
        ${chapel==='plaster'?'#define CHAPEL_CAL\nuniform sampler2D porchAO;':''}
        ${chapel==='wood'?'#define CHAPEL_WOOD':''}
        ${localReef?'#define BONFIM_REEF':''}
        ${dry?'':cameraWater+'\n#define CAMERA_WATER\n'+waterColumn}
        ${reef ? '#define REEF_'+reef+'\n'+reefLibrary : ''}
        ${sediments ? groundTexture : granite ? graniteLibrary : ''}
        ${bonfim ? bonfimLibrary : ''}
      ` + shader.fragmentShader
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>'+ (chapel?bounceLight:'')+
          (landWet ? `
            if(waterWorld.y>seaLevel-.1 && waterSun.y>.03){
              float shadowCloud = projectedCloud(waterWorld,waterSun)*smoothstep(.03,.23,waterSun.y);
              reflectedLight.directDiffuse *= 1.-.41*shadowCloud;
              reflectedLight.directSpecular *= 1.-.57*shadowCloud;
            }
          ` : '')+
          (bonfim==='foliage' ? `
            float sunBehind = max(0.,dot(normalize(waterWorld-cameraPosition),waterSun));
            float leafLight = smoothstep(.06,.8,dot(normalize(waterWorldNormal),waterSun)*.5+.5);
            reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(1.12,.94,.42)
              *waterDay*(.06+.52*pow(sunBehind,4.))*leafLight;
          ` : '')+ (animation==='kelp' ? `
          float transmission=pow(max(0.,dot(normalize(waterWorld-cameraPosition),waterSun)),3.);
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.35,.85,.32)
            *waterDay*(.16+.74*transmission);
        ` : ''))
        .replace('#include <color_fragment>', '#include <color_fragment>\n'+(sediments ? groundPigment : '')+(reef ? reefPigment : '')+(reef==='SAND' ? bankPigment : '')+
          (animation==='kelp'?kelpPigment:'')+
          (granite ? granitePigment : '')+bonfimPigment(bonfim)+(animal==='arraia' ? raySkin : animal==='tartaruga-verde' ? turtleSkin : animal==='polvo'?octopusSkin:animal==='agua-viva'?jellySkin:'')+
          (chapel?porchLight:'')+
          (landWet ? '\nfloat landWet = smoothstep(0.06, 0.45, waterRain) * smoothstep(seaLevel + 0.04, seaLevel + 0.35, waterWorld.y) * smoothstep(0.15, 0.72, waterWorldNormal.y);\n'+(chapel?'landWet*=1.-.92*shelter;':'')+'diffuseColor.rgb *= 1.0 - 0.24 * landWet;' : ''))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n'+
          (animation==='kelp'?'roughnessFactor=.41+.45*crust;':'')+
          (reef && !material.roughnessMap ? `roughnessFactor=mix(roughnessFactor,${roughness},inReef);` : '')+
          bonfimRoughness(bonfim)+
          (growth==='brain' ? 'roughnessFactor=.69-.32*ridge;' : '')+
          (school!==undefined ? 'roughnessFactor=fishUV.x<0.?.14:(fishUV.x>1.5?.55:.28+.12*abs(fishUV.y));' : '')+
          (reef==='SAND' && sediments ? 'roughnessFactor=mix(roughnessFactor,mix(.88,.10,smoothstep(.15,.92,wetSand*(.55+.45*sPhotoB)+dampHalo*.22)),beachBand);' : '')+
          (landWet ? '\nfloat puddle = smoothstep(0.55, 0.85, sin(waterWorld.x * 0.83 + sin(waterWorld.z * 0.67)) * 0.5 + 0.5);\nroughnessFactor = mix(roughnessFactor, mix(0.24, 0.08, puddle), landWet * smoothstep(0.45, 0.88, waterWorldNormal.y));' : ''))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n'+(reef ? reefNormal : '')+bonfimNormal(bonfim))
        .replace('#include <opaque_fragment>', lighting+'\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', `
          if(waterImmersion<.001 || waterWorld.y>=seaLevel) {
            #include <fog_fragment>
          }
        `);
    };
    material.customProgramCacheKey = () => `water-${localReef}-${chapel}-${marine}-${offshore}-${reef}-${kind}-${animation}-${sediments}-${granite}-${growth}-${school!==undefined}-${meadow}-${wreck}-${bonfim}-${!!this.reefMaps?.albedo}`;
  }

  update(camera) {
    const depth = this.ocean.seaLevel - camera.position.y;
    this.optics.update(camera.position,Math.max(0,depth),this.ocean.uniforms);
    const {x,z}=camera.position;
    const site=depth>0 && diveSite(Math.floor(x/chunkSize),Math.floor(z/chunkSize));
    const roof=this.cave.value;
    const canopy=this.canopy.value;
    canopy.w=0;
    if(site?.kind==='kelp-gigante'){
      const fade=Math.min(1,(16-Math.max(Math.abs(x-site.x),Math.abs(z-site.z)))/4);
      canopy.set(site.x,this.ocean.seaLevel+site.y,site.z,Math.cos(site.angle*2)*fade);
    }
    roof.w=0;
    this.wreck.value.w=0;
    if(site && site.kind==='naufragio'){
      const fade=Math.min(1,(16-Math.max(Math.abs(x-site.x),Math.abs(z-site.z)))/5);
      this.wreck.value.set(site.x,this.ocean.seaLevel+site.y,site.z,Math.cos(site.angle*2)*fade);
    }
    if(site && site.kind==='caverna'){
      const fade=Math.min(1,(16-Math.max(Math.abs(x-site.x),Math.abs(z-site.z)))/5);
      roof.set(site.x,this.ocean.seaLevel+site.y,site.z,Math.cos(site.angle*2)*fade);
    }
    this.plankton.update(camera);
    this.light.position.copy(camera.position);
    const immersion = this.ocean.uniforms.immersed.value;
    for (const detail of this.submergedDetails) detail.visible = immersion > .25;
    this.light.intensity = immersion * (.42 + this.lamp.value*.62);
  }
}

function animalMotion(name) {
  const phase='float beat=waterTime*2.7+swimPhase*.08;\n';
  switch(name){
    case 'tartaruga-verde':
    case 'polvo': return ''; // Weighted pose palette in fauna-rig.js
    case 'arraia': return phase+`
      float wing=abs(position.x);
      float wave=beat*.82+position.z*4.6-wing*3.8;
      float flexWing=smoothstep(.11,.8,wing);
      transformed.y+=flexWing*(.172*sin(wave)+.026*sin(wave*2.));
      transformed.x*=1.-.079*flexWing*sin(wave)*sin(wave);
      transformed.y+=.009*sin(beat*.82+position.z*3.);
      transformed.x+=.085*smoothstep(.32,1.4,-position.z)*sin(beat+position.z*4.);`;
    case 'agua-viva': return phase+`
      float strand=smoothstep(.06,.57,-position.y);
      transformed.xz*=1.+.115*sin(beat+position.y*4.)*(1.-strand);
      transformed.z+=strand*.05*sin(beat*.42+position.y*7.+position.x*12.);
      transformed.y-=.026*sin(beat)*smoothstep(-.07,.18,position.y);
      transformed.x+=strand*.082*sin(beat*.55+position.y*5.);`;
    default: return phase+`
      float tail=max(.0,-position.z);
      transformed.x+=tail*.21*sin(beat*2.8+position.z*7.);
      transformed.y+=.006*sin(beat);`;
  }
}
