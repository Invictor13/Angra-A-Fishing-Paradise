import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from 'three';
import { randomAt } from './seabed-field.js';

// A moving cell in world space. Crossing its edges wraps only invisible particles.
export class Plankton {
  constructor(scene, ocean, lamp) {
    const seeds = new Float32Array(850*3);
    for(let i=0;i<seeds.length;i++) seeds[i]=randomAt(i,18,46)*16;
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(seeds,3));
    const material=new ShaderMaterial({
      uniforms:{...ocean.uniforms,diveLamp:lamp}, depthWrite:false, transparent:true, blending:AdditiveBlending,
      vertexShader:`
        uniform float time, diveDepth, daylight, diveLamp, opticalDensity;
        uniform vec3 sun;
        uniform float cover,rain;
        varying float sparkle;
        varying float brightness;
        void main(){
          float seed=position.x+position.z;
          vec3 current=vec3(.12*time,.026*time+.20*sin(time*.61+seed),.22*cos(time*.73+seed));
          vec3 p=mod(position+current-cameraPosition+8.,16.)-8.;
          p.xz+=vec2(.43,.215)*sin(time*.37-dot(cameraPosition.xz+p.xz,vec2(.046,.028)));
          float d=length(p);
          float trail=1.-smoothstep(.1,1.8,d);
          p.xz+=trail*.24*vec2(sin(time*2.+seed),cos(time+seed));
          float beam=diveLamp*smoothstep(.88,.99,-(mat3(viewMatrix)*p).z/max(.001,d));
          brightness=(1.-smoothstep(4.,7.8,d))*smoothstep(.18,1.3,d)
            *smoothstep(.0,.48,diveDepth-p.y)*(.22+.78*daylight+1.35*beam)*(.35+.27*sin(seed*12.+time));
          brightness+=(1.-daylight)*smoothstep(.0,.45,diveDepth-p.y)*smoothstep(.17,.74,d)
            *(1.-smoothstep(2.,6.,d))*(.75+trail)*pow(.5+.5*sin(seed*5.+time*1.8),5.);
          float depth=max(0.,diveDepth-p.y);
          vec2 projected=cameraPosition.xz+p.xz+sun.xz*.735*depth/sqrt(max(.1,1.-.54*dot(sun.xz,sun.xz)));
          float focus=sin(dot(projected,vec2(1.6,2.8))+time*.62+.83*sin(projected.x*2.5-time*.3));
          sparkle=smoothstep(.32,1.,focus)*daylight*smoothstep(.01,.32,sun.y)
            *(1.-rain*.48-cover*.43)*exp(-depth*.095*opticalDensity);
          brightness*=clamp(opticalDensity,.6,1.8)*(.64+1.85*sparkle+.7*beam);
          gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
          gl_PointSize=clamp((6.+5.*beam+4.*sparkle)/max(.5,d),1.2,6.);
        }`,
      fragmentShader:`
        uniform float daylight;
        varying float sparkle;
        varying float brightness;
        void main(){
          vec2 v=gl_PointCoord*2.-1.;
          vec3 tint=mix(vec3(mix(.035,.62,daylight),.93,1.),vec3(1.,.96,.72),sparkle);
          gl_FragColor=vec4(tint,brightness*(1.-smoothstep(.08,1.,dot(v,v))));
        }`
    });
    this.points = new Points(geometry,material);
    this.points.frustumCulled=false;
    this.points.renderOrder=3;
    this.points.visible=false;
    this.ocean=ocean;
    scene.add(this.points);
  }
  update() {
    this.points.visible=this.ocean.uniforms.immersed.value>.65;
  }
}
