import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from 'three';
import { surf } from './ocean-surface.js';
import { waveGLSL } from './waves.js';

// Sample the same filtered shoreline field as the ocean vertex shader.
export function coastalLift(u,x,z,time){
  const b=u.coastBounds?.value;
  if(!b || x<b.x || x>b.x+b.z || z>b.y || z<b.y-b.w)return 0;
  const {width:w,height:h,data}=u.coastDistance.value.image;
  const col=Math.max(0,Math.min(w-1.001,(x-b.x)*w/b.z-.5));
  const row=Math.max(0,Math.min(h-1.001,(b.y-z)*h/b.w-.5));
  const i=Math.floor(row)*w+Math.floor(col), a=col%1, f=row%1;
  const d=((data[i]*(1-a)+data[i+1]*a)*(1-f)+(data[i+w]*(1-a)+data[i+w+1]*a)*f)*8/255;
  const state=u.seaState.value;
  if(d>=1.6+2*state)return 0;
  const k=Math.max(0,(d-.35)/(1.25+2*state));
  const s=Math.sin(d*3.65+time*2.35+Math.sin(x*.56+z*.41+time*.35)*1.6+.72*Math.sin(z*1.4-x*.9));
  return (.035+.16*state*state+.065*u.gust.value*state)*(s+.84*Math.max(0,s)**2)*(1-k*k*(3-2*k));
}

// One static point buffer, launched by the approaching wave phase on the GPU.
export function createSpray(scene,u,level){
  if(!u.coastBounds)return null;
  const b=u.coastBounds.value;
  const {width:w,height:h,data}=u.coastDistance.value.image;
  const sites=[], seeds=[], positions=[];
  for(let y=1;y<h-1;y+=2)for(let x=1;x<w-1;x+=2){
    const i=y*w+x;
    if(data[i]<5 || data[i]>12)continue;
    const dx=data[i+1]-data[i-1], dz=data[i-w]-data[i+w];
    const len=Math.hypot(dx,dz);
    if(len>0)sites.push([b.x+(x+.5)*b.z/w,b.y-(y+.5)*b.w/h,dx/len,dz/len,data[i]*8/255]);
  }
  if(!sites.length)return null;
  for(let i=0;i<2400;i++){
    const [x,z,nx,nz,d]=sites[Math.floor(Math.random()*sites.length)];
    positions.push(x,level,z);
    seeds.push(nx,nz,d,Math.random());
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setAttribute('seed',new Float32BufferAttribute(seeds,4));
  const points=new Points(g,new ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time,gust,immersed;
      attribute vec4 seed;
      varying float opacity;
      ${surf}
      ${waveGLSL}
      void main(){
        vec3 p=position;
        float strength=smoothstep(.42,1.,seaState);
        float age=mod(surfPhase(p.xz,seed.z,time)-1.05-seed.w*.6,6.283185)/2.35;
        float r=fract(seed.w*239.7);
        float life=.27+strength*(.32+.29*r);
        float t=age/life;
        if(t>=1. || distance(cameraPosition,p)>49.){
          gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;opacity=0.;return;
        }
        float water=wavesAt(p.xz,time).x*seaStrength(time,seaState);
        p.y+=water+.15+strength*.19+t*(1.-t)*4.*(.12+strength*(.44+r*.85+gust*.31));
        p.xz+=age*(seed.xy*(.32+r)+vec2(seed.y,-seed.x)*(seed.w-.5)*1.9+vec2(.76,-.23)*strength);
        float dist=distance(cameraPosition,p);
        opacity=strength*(1.-immersed)*(1.-smoothstep(22.,49.,dist))*(1.-t*t)*smoothstep(.0,.09,t)*smoothstep(-.36,.22,water+.14);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize=clamp((38.+seed.w*78.)/max(dist,1.),1.,21.);
      }`,
    fragmentShader:`
      uniform float daylight,flash;
      varying float opacity;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(vec3(.78,.9,1.)*(.13+.76*daylight+flash),opacity*(1.-smoothstep(.01,1.,dot(q,q))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  points.frustumCulled=false;
  points.renderOrder=3;
  scene.add(points);
  return points;
}
