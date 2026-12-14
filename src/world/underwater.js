import { diveSite, chunkSize } from './seabed-field.js';
import { Vector3, Vector4, PointLight } from 'three';
import { submergedLight, waterColumn } from './water-column.js';
import { reefLighting, reefLibrary, reefPigment, reefNormal, reefLight, reefKind } from './reef-light.js';
import { Plankton } from './plankton.js';
import { sandBank } from './seabed-field.js';

// Superimpose short wind ripples on the metre-scale collision mesh.
const bankPigment = `
  vec2 delta=abs(waterWorld.xz-vec2(${sandBank.x},${sandBank.z}))-vec2(${sandBank.halfWidth},${sandBank.halfLength});
  float sandWeight=waterImmersion*(1.-smoothstep(0.,6.,length(max(delta,0.))));
  vec2 qBed=waterWorld.xz;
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
  vec2 offset=qBed-rayPose.xy;
  vec2 localRay=vec2(dot(offset,vec2(rayPose.w,-rayPose.z)),dot(offset,rayPose.zw));
  float shadow=length(localRay*vec2(1.13,1.65));
  contact*=1.-.82*sandWeight*waterDay*(1.-smoothstep(.35,1.25,shadow));
`;

// Separate projections keep mineral grains visible on vertical faces.
const granitePigment = `
  vec3 gPos=waterWorld*vec3(1.,1.22,.92);
  vec2 veinUV=gPos.xy+gPos.z*vec2(.56,-.78);
  vec3 axes=abs(normalize(cross(dpX,dpY)));
  axes*=axes;
  float field=sedimentNoise(veinUV*1.35);
  float fleck=dot(axes,vec3(sedimentNoise(gPos.yz*7.),sedimentNoise(gPos.zx*7.),sedimentNoise(gPos.xy*7.)));
  vec3 crystals=vec3(texture2D(reefAtlas,gPos.yz*.43).b,texture2D(reefAtlas,gPos.zx*.43).b,texture2D(reefAtlas,gPos.xy*.43).b);
  float mica=dot(axes,crystals)-.5;
  mica+=.63*(dot(axes,vec3(sedimentNoise(gPos.yz*32.),sedimentNoise(gPos.zx*32.),sedimentNoise(gPos.xy*32.)))-.5)
    *(1.-smoothstep(.016,.067,length(fwidth(gPos))));
  float seam=abs(sin(dot(gPos,vec3(1.22,2.36,.83))+field*1.45+fleck*.26));
  float fracture=(1.-smoothstep(.015,.083,seam))*smoothstep(.33,.62,field);
  vec3 mineral=mix(vec3(.24,.27,.31),vec3(1.23,1.05,.86),smoothstep(.14,.91,fleck+.52*mica));
  mineral+=vec3(.66,.57,.45)*smoothstep(.26,.54,mica);
  vec3 biofilm=mix(vec3(.38,.12,.067),vec3(.34,.4,.09),smoothstep(.3,.68,fleck));
  float coating=smoothstep(.49,.77,field+.43*(fleck-.5)+.32*mica);
  diffuseColor.rgb=vColor.rgb*mix(mineral,biofilm,coating)*max(.09,1.+1.28*mica-.74*fracture);
  reefBump=.016*fleck+.002*mica-.019*fracture+.011*coating;
  contact*=.71+.27*field;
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
    float highWater=.095+.075*sin(waterTime*1.36+bedUV.y*.67)+.085*(mottling-.5);
    float wetSand=1.-smoothstep(highWater-.055,highWater+.064,waterWorld.y-seaLevel);
    vec3 sandTone=mix(vec3(.89,.715,.46),vec3(.46,.305,.164),wetSand);
    float shellFlecks=smoothstep(.83,.97,pores)*.23;
    diffuseColor.rgb=mix(diffuseColor.rgb,sandTone*(.61+.40*mottling+.28*grains+.036*sandWave+shellFlecks),beachBand);
  #endif
`;

export class Underwater {
  constructor(scene, ocean) {
    this.ocean = ocean;
    this.reef = reefLighting();
    this.walker = new Vector3(0,1000,0);
    this.lamp={value:0};
    this.cave={value:new Vector4(0,0,0,0)};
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
    const granite=material.name==='Granito Bonfim';
    const reef = granite ? 'STONE' : reefKind(material.name);
    const animal=material.name.startsWith('Animal_') ? material.name.slice(7) : '';
    const animation = animal || (material.name === "BonfimGrass" ? "grass" : material.name.startsWith('Fauna_') ? 'fish' : material.name.startsWith('Alga_') ? 'algae' : '');
    const sediments = material.name === 'Sedimento costeiro' || material.name.startsWith('Rocha_');
    const kind = animal==='agua-viva' || material.name==='Luz_Abissal' ? 'LUMEN' : animal || animation==='fish' ? 'FISH' : animation==='algae' ? 'FOLIAGE' : material.name==='Esponja_Lanterna' ? 'SPONGE' : 'STATIC';
    material.onBeforeCompile = shader => {
      if (reef) Object.assign(shader.uniforms,this.reef);
      shader.uniforms.caveRoof=this.cave;
      shader.uniforms.rayPose=this.rayPose;
      shader.uniforms.diveLamp = this.lamp;
      shader.uniforms.waterImmersion = this.ocean.uniforms.immersed;
      shader.uniforms.seaLevel = { value: this.ocean.seaLevel };
      shader.uniforms.waterTime = this.ocean.uniforms.time;
      shader.uniforms.waterDay = this.ocean.uniforms.daylight;
      shader.uniforms.waterCover=this.ocean.uniforms.cover;
      shader.uniforms.waterRain = this.ocean.uniforms.rain;
      shader.uniforms.opticalDensity = this.ocean.uniforms.opticalDensity;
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
      } else if (animation) {
        const motion = animal ? animalMotion(animal) : animation === 'fish'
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
            vec2 away=root.xz-cameraPosition.xz;
            float nearBlade=1.-smoothstep(.18,1.58,length(vec3(away,root.y+flex*basis[1].y-cameraPosition.y)));
            flow+=.31*nearBlade*away/max(.12,length(away));
            vec3 bend=vec3(flow.x,-.5*dot(flow,flow),flow.y)*flex*length(basis[1]);
            transformed+=(bend*basis)/max(vec3(.0001),vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
            transformed.x+=.034*flex*sin(waterTime*2.13+swimPhase+flex*3.7);
          `;
        shader.vertexShader = 'uniform float waterTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          float swimPhase = 0.0;
          #ifdef USE_INSTANCING
            swimPhase = instanceMatrix[3].x * 0.45 + instanceMatrix[3].z * 0.20;
          #endif
          ${motion}
        `);
      }
      shader.vertexShader = 'varying vec3 waterWorld;\n' + shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
          vec4 waterLocal = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            waterLocal = instanceMatrix * waterLocal;
          #endif
          waterWorld = (modelMatrix * waterLocal).xyz;
        `,
      );
      const lighting = reef ? submergedLight.replace('/* REEF_LIGHT */',reefLight) : submergedLight;
      const roughness = {SAND:.88, STONE:.64, POLYP:.56, KELP:.38}[reef];
      shader.fragmentShader = `
        #define DIVE_${kind}
        varying vec3 waterWorld;
        uniform vec4 caveRoof, rayPose;
        uniform float seaLevel, waterTime, waterDay, waterRain, waterImmersion, diveLamp, waterCover;
        uniform vec3 waterSun;
        ${waterColumn}
        ${reef ? '#define REEF_'+reef+'\n'+reefLibrary : ''}
        ${sediments || granite ? groundTexture : ''}
      ` + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n'+(sediments ? groundPigment : '')+(reef ? reefPigment : '')+(reef==='SAND' ? bankPigment : '')+
          (granite ? granitePigment : '')+(animal==='arraia' ? 'diffuseColor.rgb*=vec3(2.85,1.12,.37);' : ''))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n'+
          (reef ? `roughnessFactor=mix(roughnessFactor,${roughness},inReef);` : '')+
          (reef==='SAND' && sediments ? 'roughnessFactor-=.46*wetSand*beachBand;' : ''))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n'+(reef ? reefNormal : ''))
        .replace('#include <opaque_fragment>', lighting+'\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', `
          if(waterImmersion<.001 || waterWorld.y>=seaLevel) {
            #include <fog_fragment>
          }
        `);
    };
    material.customProgramCacheKey = () => `water-${reef}-${kind}-${animation}-${sediments}-${granite}`;
  }

  update(camera) {
    const depth = this.ocean.seaLevel - camera.position.y;
    const {x,z}=camera.position;
    const site=depth>0 && diveSite(Math.floor(x/chunkSize),Math.floor(z/chunkSize));
    const roof=this.cave.value;
    roof.w=0;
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
    case 'tartaruga-verde': return phase+`
      float flap=smoothstep(.28,.85,abs(position.x));
      transformed.y+=flap*.21*sin(beat*.68);
      transformed.z+=flap*.09*cos(beat*.68);`;
    case 'arraia': return phase+`
      transformed.y+=.165*smoothstep(.08,.74,abs(position.x))*sin(beat+position.z*4.-abs(position.x)*2.);
      transformed.x+=.085*smoothstep(.32,1.4,-position.z)*sin(beat+position.z*4.);`;
    case 'polvo': return phase+`
      float arm=smoothstep(.1,.42,length(position.xz));
      transformed.xz+=arm*.038*vec2(sin(beat+position.z*14.),cos(beat+position.x*12.));
      transformed.y+=arm*.032*sin(beat+position.x*19.);`;
    case 'agua-viva': return phase+`
      float strand=smoothstep(.06,.57,-position.y);
      transformed.xz*=1.+.13*sin(beat)*(1.-strand);
      transformed.y+=.023*cos(beat)*smoothstep(-.07,.18,position.y);
      transformed.x+=strand*.082*sin(beat*.55+position.y*5.);`;
    default: return phase+`
      float tail=max(.0,-position.z);
      transformed.x+=tail*.21*sin(beat*2.8+position.z*7.);
      transformed.y+=.006*sin(beat);`;
  }
}
