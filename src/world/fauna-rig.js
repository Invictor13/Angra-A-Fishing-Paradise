import { settleArms } from './arm-contact.js';
import { DataTexture, RGFormat, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three';
import turtle from '../../modelos/Peixes/tartaruga-verde/surface.bin';
import octopus from '../../modelos/Peixes/polvo/surface.bin';

const {sin,cos}=Math;

// The GLBs are bound in model space. Keep the root's Blender axis conversion.
// Only visible batches advance their palette, shared by all instances.
export function installRig(model,contact){
  const {skeleton,material}=model;
  const isTurtle=model.name==='tartaruga-verde';
  const tile=new DataTexture(isTurtle?turtle:octopus,512,512,RGFormat);
  tile.wrapS=tile.wrapT=RepeatWrapping;
  tile.magFilter=LinearFilter;
  tile.minFilter=LinearMipmapLinearFilter;
  tile.generateMipmaps=true;
  tile.needsUpdate=true;
  material.bumpMap=material.roughnessMap=tile;
  material.bumpScale=isTurtle?.00064:.00093;
  material.roughness=isTurtle?.49:.52;
  const attributes=model.geometry.attributes;
  model.geometry.setAttribute('pigmentCoord',attributes.uv1);
  model.geometry.setAttribute('eyeCoord',attributes.uv2);
  const compile=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{
    compile(shader,renderer);
    if(!isTurtle)shader.uniforms.armFloor={value:contact.grid};
    shader.uniforms.posePalette={value:skeleton.boneMatrices};
    shader.vertexShader=`
      ${isTurtle?'':'uniform sampler2D armFloor;'}
      attribute vec2 pigmentCoord, eyeCoord;
      varying vec4 facialUV;
      attribute vec4 skinIndex, skinWeight;
      uniform mat4 posePalette[${skeleton.bones.length}];
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      mat4 pose=posePalette[int(skinIndex.x)]*skinWeight.x+
                posePalette[int(skinIndex.y)]*skinWeight.y+
                posePalette[int(skinIndex.z)]*skinWeight.z;
      objectNormal=mat3(pose)*objectNormal;
      facialUV=vec4(pigmentCoord,(eyeCoord-.5)*vec2(1.,-1.)/.24);
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed=(pose*vec4(position,1.)).xyz;
      ${isTurtle?'':settleArms}
    `);
    shader.fragmentShader='varying vec4 facialUV;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float cornea=1.-smoothstep(.82,.99,length(facialUV.zw));
        roughnessFactor=mix(roughnessFactor,.135,cornea);
      `).replace('#include <normal_fragment_maps>',`
        vec3 smoothEye=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(normal,smoothEye,cornea));
      `).replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        if(cornea>0.){
          vec3 viewEye=normalize(vViewPosition);
          vec3 specEye=reflect(-viewEye,normal);
          vec2 pupil=facialUV.zw+.105*(viewEye-normal).xy;
          float irisRadius=length(pupil);
          float threads=sin(43.*atan(pupil.y,pupil.x)+11.*irisRadius);
          float pupilMask=1.-smoothstep(.63,.70,length(pupil*${isTurtle?'vec2(1.05,1.)':'vec2(.91,3.9)'}));
          vec3 iris=${isTurtle?'vec3(.112,.058,.021)':'vec3(.32,.127,.038)'}*(.8+.18*threads);
          vec3 lens=mix(iris,vec3(.003,.007,.009),pupilMask);
          float fresnel=.04+.28*pow(1.-max(0.,dot(normal,viewEye)),4.);
          lens+=vec3(.28,.65,.76)*fresnel*smoothstep(-.22,.72,specEye.y);
          lens+=vec3(.48,.65,.7)*exp(-120.*dot(pupil-vec2(-.26,.29),pupil-vec2(-.26,.29)));
          lens+=vec3(.92,1.,.97)*pow(max(0.,dot(specEye,normalize(vec3(-.35,.61,.71)))),86.);
          float coverEye=cornea*(1.-smoothstep(1.4,5.,length(vViewPosition)));
          reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,lens,coverEye);
          reflectedLight.indirectDiffuse*=1.-coverEye;
        }

      `);
  };
  const bones=Object.fromEntries(skeleton.bones.map(b=>[b.name,b]));
  const wings=['L','R'].map(side=>[bones['wing'+side+0],bones['wing'+side+1],bones['wing'+side+2],bones['hind'+side+0]]);
  const arms=Array.from({length:8},(_,j)=>Array.from({length:4},(_,k)=>bones['arm'+j+'_'+k]));
  return time=>{
    if(isTurtle){
      const cycle=time*1.512+.31*sin(time*.55);
      bones.neck.rotation.set(-.046*sin(cycle-.82),.026*cos(time*.73),.094*sin(time*.65));
      bones.skull.rotation.set(.025*cos(time*.91),0,.052*sin(time*1.2));
      for(let i=0;i<2;i++){
        const side=i*2-1;
        const phase=cycle+2.1+side*.08*sin(time*.89);
        const amplitude=.43+.13*cos(time*.48);
        const [shoulder,elbow,wrist,hind]=wings[i];
        shoulder.rotation.set(.13*cos(phase),-side*amplitude*sin(phase+.33*sin(phase)),side*.12*cos(phase));
        elbow.rotation.y=-side*.24*sin(phase-.67);
        wrist.rotation.y=-side*.23*sin(phase-1.33);
        hind.rotation.x=.15*sin(cycle-.8);
      }
    }else{
      const pulse=sin(time*1.97+.23*sin(time*.84));
      bones.mantle.scale.set(1+.046*pulse,1+.025*pulse,1-.034*pulse);
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4+.22;
        for(let k=0;k<4;k++){
          const phase=time*(1.45+.17*cos(j))+j*2.4-k*.85;
          const lift=.027*(.5+.5*cos(phase));
          arms[j][k].rotation.set(lift*sin(a),-lift*cos(a),(.047+.061*k)*sin(phase));
        }
      }
    }
    bones.root.updateMatrixWorld(true);
    skeleton.update();
  };
}
