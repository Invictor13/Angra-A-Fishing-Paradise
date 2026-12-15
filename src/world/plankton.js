import {slopeCover,diveSite,chunkSize} from './seabed-field.js';
import {Vector3,Vector4} from 'three';
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from 'three';
import { randomAt } from './seabed-field.js';

// A moving cell in world space. Crossing its edges wraps only invisible particles.
export class Plankton {
  constructor(scene, ocean, lamp) {
    this.garden={value:new Vector4(0,0,0,0)};
    this.wake={value:new Vector4(0,0,0,0)};
    this.last=new Vector3();
    this.delta=new Vector3();
    const seeds = new Float32Array(2600*3);
    for(let i=0;i<seeds.length;i++) seeds[i]=randomAt(i,18,46)*16;
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(seeds,3));
    const material=new ShaderMaterial({
      uniforms:{...ocean.uniforms,diveLamp:lamp,garden:this.garden,wake:this.wake}, depthWrite:false, transparent:true, blending:AdditiveBlending,
      vertexShader:`
        uniform float time, diveDepth, daylight, diveLamp, opticalDensity;
        uniform vec3 sun;
        uniform vec4 garden,wake;
        uniform float cover,rain;
        varying float sparkle;
        varying float brightness;
        varying float cyan;
        void main(){
          float deep=smoothstep(20.,32.,diveDepth)*(1.-smoothstep(16.,36.,length(cameraPosition.xz-vec2(144.,16.))));
          float seed=position.x+position.z;
          vec3 current=vec3(.12*time,.026*time+.20*sin(time*.61+seed),.22*cos(time*.73+seed));
          if(gl_VertexID>=850)current.y-=time*(.024+.043*fract(seed*8.72));
          vec3 p=mod(position+current-cameraPosition+8.,16.)-8.;
          if(gl_VertexID>=850 && garden.w>0.){
            p=mod(position+current-cameraPosition+4.,8.)-4.;
          }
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
          cyan=deep*step(.86,fract(seed*31.3))*pow(.5+.5*sin(seed*137.+time*(.66+fract(seed))),5.);
          brightness*=1.+deep*.23+cyan*3.6;
          if(gl_VertexID>=850)brightness*=deep;
          float flash=0.;
          if(garden.w>0.){
            float proximity=1.-smoothstep(.36,2.95,d);
            flash=garden.w*wake.w*proximity*smoothstep(.12,.58,d);
            p+=flash*(.52*p/max(.1,d)-.37*wake.xyz+.22*vec3(sin(seed),cos(3.*seed),sin(time+seed)));
            float blink=pow(.5+.5*sin(time*1.36+seed*32.),8.);
            brightness+=garden.w*(1.-smoothstep(2.,3.52,d))*smoothstep(.22,1.,d)*(.035+.48*blink)
              +flash*(.79+.65*blink);
            cyan=max(cyan,garden.w);
          }
          gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
          gl_PointSize=clamp((6.+5.*beam+4.*sparkle)/max(.5,d),1.2,6.)+flash*5.;
        }`,
      fragmentShader:`
        uniform float daylight;
        varying float sparkle;
        varying float brightness;
        varying float cyan;
        void main(){
          vec2 v=gl_PointCoord*2.-1.;
          vec3 tint=mix(vec3(mix(.035,.62,daylight),.93,1.),vec3(1.,.96,.72),sparkle);
          tint=mix(tint,vec3(.08,.88,1.),cyan);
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
  update(camera) {
    const {x,z}=camera.position;
    const deep=this.ocean.uniforms.diveDepth?.value>20 && slopeCover(x,z)>0;
    const site=diveSite(Math.floor(x/chunkSize),Math.floor(z/chunkSize));
    const garden=this.garden.value,wake=this.wake.value;
    const t=this.ocean.uniforms.time?.value??0,dt=t-this.lastTime;
    const delta=this.delta.subVectors(camera.position,this.last);
    const distance=delta.length();
    garden.w=0;
    if(site?.kind==='jardim-luminoso'){
      const floor=site.y+this.ocean.seaLevel;
      const margin=16-Math.max(Math.abs(x-site.x),Math.abs(z-site.z),Math.abs(camera.position.y-floor)*1.3);
      garden.set(site.x,floor,site.z,Math.max(0,Math.min(1,margin/5)));
    }
    if(!garden.w || !(dt>=0 && dt<.4) || distance>2)wake.set(0,0,0,0);
    else if(dt>0){
      const target=Math.min(1,distance/(dt*1.6));
      const intensity=target+(wake.w-target)*Math.exp(-dt*(target>wake.w?9:1.85));
      if(distance>.0001)wake.set(delta.x/distance,delta.y/distance,delta.z/distance,intensity);
      else wake.w=intensity;
    }
    this.last.copy(camera.position);
    this.lastTime=t;
    this.points.geometry.setDrawRange(0,deep||garden.w>0?2600:850);
    this.points.visible=this.ocean.uniforms.immersed.value>.65;
  }
}
