import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Points, ShaderMaterial, Vector3 } from 'three';
import { bedHeight, oceanHabitat, biomeAt, biomes, bankCover, randomAt } from './seabed-field.js';

const capacity = 384;

// A single world-space pool for entrained air, exhalations and fin wash.
// Birth positions stay fixed when the diver turns around to inspect the trail.
export class DiveParticles {
  constructor(scene,ocean,lamp) {
    this.ocean = ocean;
    this.origin = new Vector3();
    this.previous = new Vector3();
    this.pool = Array.from({length:capacity},()=>({born:-Infinity,life:0}));
    this.position = new Float32BufferAttribute(new Float32Array(capacity*3),3).setUsage(DynamicDrawUsage);
    this.style = new Float32BufferAttribute(new Float32Array(capacity*3),3).setUsage(DynamicDrawUsage);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position',this.position);
    geometry.setAttribute('style',this.style);
    this.points = new Points(geometry,new ShaderMaterial({
      transparent:true, depthWrite:false,
      uniforms:{...ocean.uniforms,diveLamp:lamp,screenHeight:{value:540}},
      vertexShader:`
        attribute vec3 style;
        uniform float screenHeight, daylight, diveLamp, opticalDensity, diveDepth, immersed;
        varying vec3 tint;
        varying float alpha, air;
        void main(){
          vec4 eye=modelViewMatrix*vec4(position,1.);
          float d=length(eye.xyz);
          float beam=diveLamp*smoothstep(.81,.98,-eye.z/max(.01,d));
          float sunlit=daylight*exp(-.094*max(0.,diveDepth+cameraPosition.y-position.y));
          air=style.z;
          alpha=style.y*immersed*(1.-smoothstep(4.,10.,d*opticalDensity))*smoothstep(.08,.27,d);
          tint=mix(vec3(.83,.78,.57),vec3(.75,.96,1.),air)*(.17+.84*sunlit+.68*beam);
          gl_PointSize=clamp(style.x*screenHeight*projectionMatrix[1][1]*.5/max(.1,-eye.z),1.,mix(200.,29.,air));
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        varying vec3 tint;
        varying float alpha,air;
        void main(){
          vec2 q=gl_PointCoord*2.-1.;
          float r=dot(q,q);
          if(r>1.)discard;
          float core=exp(-3.9*r)*(1.-smoothstep(.6,1.,r));
          float rim=smoothstep(.31,.74,r)*(1.-smoothstep(.74,1.,r));
          float glint=1.-smoothstep(.06,.32,length(q+vec2(.29,.38)));
          gl_FragColor=vec4(tint*(1.+air*glint),alpha*mix(core,.065+.56*rim+.87*glint,air));
        }`
    }));
    this.points.frustumCulled=false;
    this.points.renderOrder=4;
    scene.add(this.points);
    this.reset();
  }

  reset() {
    this.points.visible=false;
    this.last=undefined;
    this.cursor=this.distance=0;
    for(const p of this.pool)p.born=-Infinity;
  }

  emit(camera,time,air,count,power) {
    const pos=this.origin;
    for(let i=0;i<count;i++){
      const id=this.cursor++ % capacity, p=this.pool[id];
      const a=randomAt(id,13,1), b=randomAt(id,13,2), c=randomAt(id,13,3);
      if(air){
        pos.set((i%2?1:-1)*(.12+.35*a),-.28+.16*b,-.42-.66*c)
          .applyQuaternion(camera.quaternion).add(camera.position);
      }
      p.x=pos.x; p.y=pos.y; p.z=pos.z;
      p.born=time+b*(air ? .32 : .17);
      p.air=air;
      p.life=air ? 1.6+1.8*a : 3.2+2.3*b;
      p.size=air ? .004+.019*b*b : (i%4===0 ? .018 : .42+.52*a);
      p.strength=air ? .91 : power*(i%4===0 ? .63 : .22);
      p.dx=(a-.5)*(air ? .24 : 1.05);
      p.dz=(c-.5)*(air ? .23 : 1.05);
      p.lift=air ? .29+.64*b : power*(.28+.66*c);
    }
  }

  update(camera,active,exhale,screenHeight) {
    const {time,seaLevel,uniforms}=this.ocean;
    if(!active || uniforms.immersed.value<.06){
      if(this.last!==undefined)this.reset();
      return;
    }
    const eye=camera.position;
    if(time<this.last || this.previous.distanceToSquared(eye)>9)this.reset();
    const dt=time-(this.last??time);
    const dx=eye.x-this.previous.x,dz=eye.z-this.previous.z;
    const run=dt>0 ? Math.hypot(dx,dz) : 0;
    const speed=run/Math.max(dt,.001);
    if(exhale || (this.last===undefined && uniforms.diveDepth.value<.6))
      this.emit(camera,time,true,exhale?48:28,1);
    this.distance+=speed>.36?run:0;
    if(this.distance>=.72){
      this.distance%=.72;
      const x=eye.x-.88*dx/run,z=eye.z-.88*dz/run;
      const floor=seaLevel+bedHeight(x,z);
      const clearance=eye.y-floor;
      if(clearance>.14 && clearance<1.42 && (bankCover(x,z)>.3 || (oceanHabitat(x,z)?.biome??biomeAt(x,z))===biomes[0])){
        this.origin.set(x,floor+.055,z);
        this.emit(camera,time,false,28,Math.min(1,speed*.69)*(1-Math.pow(clearance/1.45,2)));
      }
    }
    this.last=time;
    this.previous.copy(eye);
    let n=0;
    for(const p of this.pool){
      const age=time-p.born;
      if(age<0 || age>=p.life)continue;
      const u=age/p.life;
      const wobble=Math.sin(5*age+17*p.x);
      const spread=p.air?age:Math.sqrt(age);
      const x=p.x+p.dx*spread+.095*age+(p.air ? .038 : .023)*wobble;
      const z=p.z+p.dz*spread+.045*age;
      const y=p.y+p.lift*(p.air?age:4*u*(1-u));
      if(p.air && y>seaLevel-.65 && y>=this.ocean.surface(x,z)){p.born=-Infinity;continue;}
      const opacity=p.strength*Math.min(1,age*9)*(1-u*u);
      this.position.setXYZ(n,x,y,z);
      this.style.setXYZ(n++,p.size*(p.air?1+.22*u:.65+u),opacity,p.air?1:0);
    }
    this.points.material.uniforms.screenHeight.value=screenHeight;
    this.points.visible=n>0;
    this.points.geometry.setDrawRange(0,n);
    if(n)this.position.needsUpdate=this.style.needsUpdate=true;
  }
}
