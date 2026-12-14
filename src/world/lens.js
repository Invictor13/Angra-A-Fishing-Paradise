import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { waterline } from './water-column.js';

// A short meniscus pass during a crossing. The lens clears on both sides.
export class Lens {
  constructor(scene,ocean){
    this.line=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
      transparent:true,depthTest:false,depthWrite:false,
      uniforms:ocean.uniforms,
      vertexShader:`
        varying vec2 screen;
        void main(){screen=uv; gl_Position=vec4(position.xy,0.,1.);}
      `,
      fragmentShader:`
        varying vec2 screen;
        uniform float immersed, time, daylight;
        ${waterline}
        void main(){
          float y=filmDistance(screen,immersed,time);
          float edge=exp(-abs(y)*106.);
          float film=exp(-abs(y+.042)*13.);
          vec3 tint=mix(vec3(.013,.32,.31),vec3(.88,1.,.97),edge)*(.18+.82*daylight);
          gl_FragColor=vec4(tint,.48*edge+.32*film);
        }`
    }));
    this.line.frustumCulled=false;
    this.line.renderOrder=1000;
    this.line.visible=false;
    scene.add(this.line);
    this.wet=false;
    this.layer=document.createElement('div');
    this.layer.style.cssText='position:fixed;inset:0;pointer-events:none;overflow:hidden;opacity:0;z-index:1';
    this.layer.setAttribute('aria-hidden','true');
    document.body.append(this.layer);
    for(let i=0;i<24;i++){
      const drop=document.createElement('i');
      const size=3+Math.random()**2*15;
      const x=(i%2?66:1)+Math.random()*32;
      drop.style.cssText='position:absolute;border-radius:57% 43% 52% 48%;background:radial-gradient(ellipse at 34% 20%,#fff9,transparent 23%,#00263825 64%,#d4ffff7a);box-shadow:0 1px 2px #05374055';
      Object.assign(drop.style,{left:x+'%',top:Math.random()*95+'%',width:size+'px',height:size*1.22+'px'});
      this.layer.append(drop);
    }
  }
  update(active,immersion){
    this.line.visible=active && immersion>0 && immersion<1;
    if(!active || immersion>.88){
      if(!this.wet || !active)this.effect?.cancel();
      this.wet=active;
    }else if(this.wet && immersion<.08){
      this.wet=false;
      this.effect?.cancel();
      this.effect=this.layer.animate([{opacity:.84,transform:'translateY(-2%)'},{opacity:0,transform:'translateY(7%)'}],
        {duration:1850,easing:'ease-out'});
    }
  }
}
