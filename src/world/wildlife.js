import a0 from '../../modelos/Peixes/tartaruga-verde/tartaruga-verde.glb';
import a1 from '../../modelos/Peixes/arraia/arraia.glb';
import a2 from '../../modelos/Peixes/garoupa/garoupa.glb';
import a3 from '../../modelos/Peixes/barracuda/barracuda.glb';
import a4 from '../../modelos/Peixes/peixe-borboleta/peixe-borboleta.glb';
import a5 from '../../modelos/Peixes/agua-viva/agua-viva.glb';
import a6 from '../../modelos/Peixes/polvo/polvo.glb';
import { InstancedMesh, Object3D, Vector3 } from 'three';
import { bedHeight, randomAt, biomeAt, biomes, bankCover, graniteRange } from './seabed-field.js';
import { centerAt } from './marine-life.js';

export const animals=[a0,a1,a2,a3,a4,a5,a6];
const names=["tartaruga-verde","arraia","garoupa","barracuda","peixe-borboleta","agua-viva","polvo"];
const {sin,cos,hypot}=Math;

// One school hunter per visible neighbourhood. Other territories belong
// to the streamed terrain and expire with it.
export class Wildlife {
  constructor(parent,templates,relief,rayPose){
    this.rayPose=rayPose;
    this.relief=relief;
    this.pose=new Object3D();
    this.batches=names.map(name=>{
      const model=templates.get(name);
      const mesh=new InstancedMesh(model.geometry,model.material,8);
      mesh.name=name;
      mesh.frustumCulled=false;
      mesh.count=0;
      parent.add(mesh);
      return mesh;
    });
    this.hunter=new Vector3();
    this.target=new Vector3();
    this.previous=new Map();
  }

  territories(group){
    const sites=[];
    const {x,z}=group.position;
    const rocks=group.userData.rocks || [];
    const add=(type,u,v,y)=>sites.push({type,x:u,z:v,y,phase:randomAt(x,z,148+type)*6.28});
    const choose=(list,id)=>list[Math.floor(randomAt(x,z,id)*list.length)];
    const reef=rocks.filter(r=>r.coral && r.root< -2.6);
    const rock=rocks.filter(r=>r.root< -2.4 && r.reach>.72);
    if(reef.length){
      const r=choose(reef,171);
      add(4,r.x,r.z,r.root+r.height+.47);
    }
    for(const id of [2,6]){
      if(!rock.length)break;
      const r=choose(rock,182+id);
      // Approach from an open side. Octopuses favour the gap between two rocks.
      let best=Infinity,spot;
      for(let j=0;j<12;j++){
        const u=r.x+cos(j*.524)*r.reach,v=r.z+sin(j*.524)*r.reach;
        const y=bedHeight(u,v);
        if(y> -1.9)continue;
        let score=Math.abs(y-r.root);
        if(id===6){
          let gap=4;
          for(const q of rocks)if(q!==r)gap=Math.min(gap,Math.abs(hypot(q.x-u,q.z-v)-q.reach));
          score+=gap;
        }
        if(score<best){best=score;spot=[u,v,y];}
      }
      if(spot)add(id,...spot);
    }
    let sand,score=-Infinity;
    for(let j=0;j<12;j++){
      const u=x+5+22*randomAt(x,z,j+71),v=z+5+22*randomAt(x,z,j+91);
      const y=bedHeight(u,v);
      if(y> -2.1 || bankCover(u,v)>0 || graniteRange(u,v)<13)continue;
      let clear=5;
      for(const r of rocks)clear=Math.min(clear,hypot(u-r.x,v-r.z)-r.reach);
      const quality=clear+(biomeAt(u,v)===biomes[0]?3:0);
      if(y> -42 && quality>score){score=quality;sand=[u,v,y];}
      if(j===0 || j===6)add(5,u,v,y*.44);
    }
    if(sand)add(1,...sand);
    const grass=group.children.find(o=>o.name==='Alga_Pradaria'||o.name==='Alga_Sargaco');
    if(grass){
      const m=grass.userData.original.matrices;
      for(let i=12;i<m.length;i+=16)if(m[i+1]<-2.2 && m[i+1]>-18){
        add(0,x+m[i],z+m[i+2],m[i+1]);break;
      }
    }
    return sites;
  }

  update(camera,time,level,schools){
    const eye=camera.position;
    const dt=time-this.time;
    this.time=time;
    const next=new Map();
    for(const batch of this.batches)batch.count=0;
    const place=(type,key,x,y,z,size,yaw,pitch=0)=>{
      const batch=this.batches[type];
      const dist=hypot(eye.x-x,eye.y-level-y,eye.z-z);
      if(dist>=25 || batch.count>=8)return;
      const last=this.previous.get(key);
      if(last && dt>=0 && dt<.25 && type!==5){
        const dx=x-last.x,dz=z-last.z;
        yaw=hypot(dx,dz)>.00001?Math.atan2(dx,dz):last.yaw;
      }
      next.set(key,{x,y,z,yaw});
      this.pose.position.set(x,y+level,z);
      this.pose.rotation.set(pitch,yaw,0,'YXZ');
      this.pose.scale.setScalar(size*Math.min(1,(25-dist)/5));
      this.pose.updateMatrix();
      batch.setMatrixAt(batch.count++,this.pose.matrix);
    };
    // One resident ray crosses the channel, independent of chunk lifetime.
    const phase=time*.19;
    const u=-2.9+1.65*sin(phase),v=55.65+2.55*cos(phase);
    const heading=Math.atan2(1.65*cos(phase),-2.55*sin(phase));
    this.rayPose?.set(u,v,sin(heading),cos(heading));
    place(1,'bonfim',u,bedHeight(u,v)+.45+.045*sin(phase*4),v,1.4,heading);
    for(const group of this.relief.chunks.values()){
      if(hypot(group.position.x+16-eye.x,group.position.z+16-eye.z)>54)continue;
      const sites=group.userData.sites??=this.territories(group);
      for(const site of sites){
        const {x,z,y,phase:p,type}=site;
        const dist=hypot(x-eye.x,z-eye.z);
        if(dist>31 || (type!==0 && Math.abs(y+level-eye.y)>32))continue;
        const floor=(u,v)=>this.relief.fishFloor(u,v,bedHeight(u,v));
        const key=x+','+z+','+type;
        if(type===0){
          const t=time*.29+p;
          const u=x+2.1*cos(t),v=z+1.6*sin(t);
          const rise=Math.min(1,Math.max(0,(sin(time*.083+p)-.26)/.68));
          const grazing=Math.max(y,floor(u,v))+.59+.19*sin(t*3);
          place(type,key,u,Math.min(-.105,grazing*(1-rise)-.105*rise),v,1,-t,.19*(1-rise)-.36*cos(time*.083+p)*rise);
        }else if(type===1){
          const t=p+time*.27,u=x+3.1*cos(t),v=z+2*sin(t);
          place(type,key,u,Math.min(-.38,floor(u,v)+.39+.06*sin(3*t)),v,.91,-t);
        }else if(type===4){
          const t=p+time*.69;
          for(let j=0;j<2;j++){
            const a=t-j*.49,u=x+1.19*cos(a),v=z+sin(a);
            place(type,key+j,u,Math.min(-.35,Math.max(floor(u,v)+.29,y+.21*sin(2*a)+j*.1)),v,1.12,-a);
          }
        }else if(type===5){
          const t=p+time*.19;
          const u=x+3*sin(t),v=z+1.6*cos(.74*t);
          place(type,key,u,Math.min(-.4,Math.max(bedHeight(u,v)+1,y+.68*sin(t)+.09*sin(time*2.7))),v,1.1,p);
        }else{
          const oct=type===6,t=p+time*(oct?.16:.33);
          const alert=Math.max(0,Math.min(1,(dist-1.6)/4));
          const reach=(oct?.64:1.8)*alert*(.52+.48*sin(t));
          const u=x+reach*cos(t),v=z+reach*sin(t);
          place(type,key,u,Math.min(-.4,floor(u,v)+(oct?.09:.32+.25*alert)),v,1,t);
        }
      }
    }
    // Follow a visible school, alternating stalking and short charges.
    const prey=schools.find(s=>hypot(s.x-eye.x,s.z-eye.z,s.y+level-eye.y)<18 && s.y<-.85);
    this.active=false;
    if(prey){
      const target=schools.find(s=>s.x===this.prey?.x && s.z===this.prey?.z && s.y===this.prey?.y && hypot(s.x-eye.x,s.z-eye.z,s.y+level-eye.y)<22)??prey;
      const c=centerAt(target,time),t=time*.69;
      const charge=Math.max(0,sin(t));
      this.target.set(c.x+(4.4-4*charge)*cos(t*.56),target.y-.33,c.z+(4.4-4*charge)*sin(t*.56));
      if(!this.prey || !(dt>=0 && dt<.25) || this.hunter.distanceTo(this.target)>32)this.hunter.copy(this.target);
      else this.hunter.lerp(this.target,Math.min(1,dt*(1.5+4*charge)/Math.max(.001,this.hunter.distanceTo(this.target))));
      const h=this.hunter;
      h.y=Math.min(-.35,Math.max(h.y,this.relief.fishFloor(h.x,h.z,bedHeight(h.x,h.z))+.48));
      place(3,'hunter',h.x,h.y,h.z,1,Math.atan2(c.x-h.x,c.z-h.z));
      this.prey=target;
      this.active=this.batches[3].count>0;
    }else this.prey=null;
    this.previous=next;
    for(const batch of this.batches){
      batch.visible=batch.count>0;
      if(batch.visible)batch.instanceMatrix.needsUpdate=true;
    }
    return this.active?this.hunter:null;
  }
}
