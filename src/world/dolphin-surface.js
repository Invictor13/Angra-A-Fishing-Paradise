import {BufferGeometry,BufferAttribute,Points,ShaderMaterial,DynamicDrawUsage} from 'three';

// A passive ballistic arc joins the powered ascent and recovery tangentially.
export function surfacing(time,id,base,water){
  const cycle=Math.floor((time-5.4-id*1.28+6)/12);
  const t=time-5.4-id*1.28-cycle*12;
  const jump=(cycle+id)%2===0;
  const a=Math.abs(t),edge=jump?.65:1.25;
  const end=jump?2.35:3.15;
  if(a>=end)return null;
  const peak=jump?1.73:.035,g=jump?9.81:.82;
  const b=Math.min(a,edge);
  const y=water+peak-.5*g*b*b;
  const slope=-g*b;
  const u=Math.max(0,(a-edge)/(end-edge));
  const h=u*u*(3-2*u),m=u*(1-u)**2;
  const rise=(base-y)*6*u*(1-u)/(end-edge)+slope*(1-u)*(1-3*u);
  return {y:y+(base-y)*h+m*(end-edge)*slope,
    pitch:-Math.atan2(Math.sign(t)*rise,jump?3.7:2.34),blend:1-h,jump,t};
}

// Fixed-capacity particle buffers. Water attenuates bubbles seen from above
// and spray seen from below by drawing the far side before the ocean.
function layer(group,bubble){
  const n=768,geometry=new BufferGeometry();
  for(const key of ['position','motion','timing']){
    geometry.setAttribute(key,new BufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage));
  }
  geometry.setDrawRange(0,0);
  const material=new ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock:{value:0}},
    vertexShader:`
      attribute vec3 motion,timing;
      uniform float clock;
      varying float fade,foam;
      void main(){
        float age=max(0.,clock-timing.x),u=age/timing.y;
        foam=timing.z<0.?1.:0.;
        vec3 p=position+motion*age;
        ${bubble?'p.y+=.29*age*age; p.x+=.04*sin(age*8.+position.z);':
          'p.y-=4.905*age*age*(1.-foam);'}
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(abs(timing.z)*projectionMatrix[1][1]/max(.2,-view.z),1.,36.);
        fade=(1.-smoothstep(.25,1.,u))*smoothstep(.0,.025,age);
        if(u>=1.)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`
      varying float fade,foam;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float r=length(uv);
        float rim=1.-smoothstep(.68,1.,r);
        float glint=1.-smoothstep(.0,.4,length(uv+vec2(.32,.35)));
        float alpha=${bubble?'rim*(.1+.63*smoothstep(.36,.72,r))+.73*glint':'rim*.68+.27*glint'};
        alpha=mix(alpha,.52*(1.-smoothstep(.08,1.,r)),foam);
        gl_FragColor=vec4(mix(vec3(.59,.87,.96),vec3(1.),.38+glint*.62),alpha*fade);
      }`
  });
  const points=new Points(geometry,material);
  points.frustumCulled=false;
  points.visible=false;
  group.add(points);
  return {points,geometry,n,next:0,until:0};
}

export class DolphinSurface{
  constructor(group,ocean){
    this.ocean=ocean;
    this.layers=[layer(group,false),layer(group,true)];
    this.tracks=[];
  }
  begin(time,immersed,preview){
    if(this.preview!==preview||time<this.time||time-this.time>.45){
      this.tracks.length=0;
      for(const l of this.layers){
        l.next=l.until=0;
        l.geometry.setDrawRange(0,0);
      }
    }
    this.preview=preview;
    this.time=time;
    for(const [i,l] of this.layers.entries()){
      l.points.material.uniforms.clock.value=time;
      l.points.renderOrder=Boolean(i)===immersed?3:1;
      l.points.visible=time<l.until;
    }
  }
  emit(index,x,y,z,vx,vy,vz,life,size){
    const l=this.layers[index],i=l.next++%l.n;
    const {position,motion,timing}=l.geometry.attributes;
    position.setXYZ(i,x,y,z);
    motion.setXYZ(i,vx,vy,vz);
    timing.setXYZ(i,this.time,life,size);
    position.needsUpdate=motion.needsUpdate=timing.needsUpdate=true;
    l.geometry.setDrawRange(0,Math.min(l.n,l.next));
    l.until=Math.max(l.until,this.time+life);
    l.points.visible=true;
  }
  trace(id,x,y,z,water,dx,dz,pose){
    const now=this.time,depth=water-y;
    const track=this.tracks[id]??={next:0,last:-100};
    const crossing=now-track.last<.35 && (track.depth>0)!==(depth>0);
    track.last=now;
    track.depth=depth;
    const impact=crossing&&pose.jump;
    const breathe=!pose.jump&&pose.t>=-.13&&pose.t<.22;
    if(!impact&&(now<track.next||depth>1.15||depth<-.34))return;
    track.next=now+.055;
    if(impact||Math.abs(depth)<.22){
      this.ocean.wake?.emit('dolphin'+id,{x,z},this.ocean.time??now,impact?.39:.095,.28);
    }
    if(impact||breathe){
      for(let i=0;i<(impact?96:12);i++){
        const a=i*2.4+now,r=Math.random(),v=impact?.6+2.4*r:.35*r;
        const speed=impact?1.2+3.9*Math.random():1.4+1.8*Math.random();
        const offset=breathe?.68:.1;
        this.emit(0,x+dx*offset,water+(breathe?.21:.03),z+dz*offset,
          v*Math.cos(a)+dx*.76,speed,v*Math.sin(a)+dz*.76,
          breathe?.29:2*speed/9.81,6+Math.random()*22);
      }
    }
    // Diverging strands follow the actual path, including turns.
    for(let i=0;i<(impact?74:8);i++){
      const side=(i%2?1:-1)*(.22+Math.random()*.64),r=Math.random();
      const back=.28+r*.65;
      this.emit(1,x-dx*back+dz*side*.19,Math.min(y,water-.08)-r*.24,z-dz*back-dx*side*.19,
        dz*side+dx*.17,impact?-1.2*r:-.14,-dx*side+dz*.17,impact?1.8:1.05,5+14*r);
      if(i<6 && Math.abs(depth)<.32){
        // Negative sizes mark floating foam rather than ballistic droplets.
        this.emit(0,x-dx*back+dz*side*.45,water+.014,z-dz*back-dx*side*.45,
          dz*side*.72,0,-dx*side*.72,1.05+.55*r,-(18+42*r));
        const speed=.5+Math.random();
        this.emit(0,x-dx*back+dz*side*.3,water+.018,z-dz*back-dx*side*.3,
          dz*side,speed,-dx*side,speed/4.905,10+18*r);
      }
    }
  }
}
