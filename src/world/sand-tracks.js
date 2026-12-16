import {CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, Float32BufferAttribute, SRGBColorSpace} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {bedHeight} from './seabed-field.js';

const capacity=36;

// Right foot, big toe on the inside. The other foot mirrors the UVs.
function imprint(){
  const canvas=document.createElement('canvas');
  canvas.width=96;
  canvas.height=192;
  const ctx=canvas.getContext('2d');
  function sole(offset,color){
    ctx.fillStyle=color;
    for(const [x,y,w,h,angle] of [
      [47,57,31,24,.24],[65,94,11,44,.05],[49,143,22,29,.12],
      [23,20,10,13,0],[42,17,7,10,0],[57,21,6,9,0],[70,27,5,8,0],[81,36,5,7,0]
    ]){
      ctx.beginPath();
      ctx.ellipse(x,y+offset,w,h,angle,0,Math.PI*2);
      ctx.fill();
    }
  }
  ctx.filter='blur(2px)';
  sole(4,'#fff3cc');
  sole(0,'#53321b');
  ctx.filter='blur(4px)';
  sole(3,'#947c5c');
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;
  return map;
}

export class SandTracks {
  constructor(scene){
    const tile=new PlaneGeometry(.153,.306,3,6);
    const geometry=mergeGeometries(Array(capacity).fill(tile));
    this.tile=tile.attributes;
    const rgba=new Float32Array(geometry.attributes.position.count*4).fill(1);
    for(let i=3;i<rgba.length;i+=4)rgba[i]=0;
    geometry.setAttribute('color',new Float32BufferAttribute(rgba,4));
    this.mesh=new Mesh(geometry,new MeshBasicMaterial({
      map:imprint(),transparent:true,vertexColors:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
    }));
    this.mesh.name='Pegadas na areia';
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    scene.add(this.mesh);
    this.marks=[];
    this.next=0;
    this.side=1;
    this.distance=0;
  }

  update(dt,player,ocean){
    const {x,y,z}=player.feet;
    const step=Math.hypot(x-this.x,z-this.z);
    this.x=x;
    this.z=z;
    const {position,uv,color}=this.mesh.geometry.attributes;
    const tile=this.tile.position, count=tile.count;
    if(!player.grounded || player.swimming || player.aboard || !(step<1)){
      this.distance=0;
    }else if((this.distance+=step) >= (player.sprinting ? .89 : .59)){
      this.distance=0;
      const side=this.side;
      this.side=-side;
      const yaw=player.yaw-side*.09, c=Math.cos(yaw),s=Math.sin(yaw);
      const cx=x+side*.095*c, cz=z-side*.095*s;
      const h=bedHeight(cx,cz);
      if(Math.abs(cx)<19.8 && cz>-39.8 && cz<31.8 &&
         Math.abs(h-y)<.055 && h>ocean.seaLevel-.05){
        const slot=this.next;
        this.next=(slot+1)%capacity;
        this.marks[slot]={x:cx,z:cz,h,life:1};
        for(let j=0;j<count;j++){
          const i=slot*count+j, u=tile.getX(j),v=tile.getY(j);
          const px=cx+c*u-s*v,pz=cz-s*u-c*v;
          position.setXYZ(i,px,bedHeight(px,pz)+.002,pz);
          uv.setX(i,side>0?this.tile.uv.getX(j):1-this.tile.uv.getX(j));
        }
        position.needsUpdate=uv.needsUpdate=true;
      }
    }
    let visible=false;
    for(let k=0;k<this.marks.length;k++){
      const m=this.marks[k];
      if(!m.life)continue;
      const wash=ocean.surface(m.x,m.z)>m.h;
      m.life=Math.max(0,m.life-dt*(wash?1.8:1/28));
      visible ||= m.life>0;
      const opacity=Math.min(1,m.life*2.5)*.48;
      if(opacity===m.opacity)continue;
      m.opacity=opacity;
      for(let j=0;j<count;j++)color.setW(k*count+j,opacity);
      color.needsUpdate=true;
    }
    this.mesh.visible=visible;
  }
}
