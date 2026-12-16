import { ArmContact } from './arm-contact.js';
import { installRig } from './fauna-rig.js';
import a0 from '../../modelos/Peixes/tartaruga-verde/tartaruga-verde.glb';
import a1 from '../../modelos/Peixes/arraia/arraia.glb';
import a2 from '../../modelos/Peixes/garoupa/garoupa.glb';
import a3 from '../../modelos/Peixes/barracuda/barracuda.glb';
import a4 from '../../modelos/Peixes/peixe-borboleta/peixe-borboleta.glb';
import a5 from '../../modelos/Peixes/agua-viva/agua-viva.glb';
import a6 from '../../modelos/Peixes/polvo/polvo.glb';
import { InstancedMesh, Object3D, Vector3 } from 'three';
import { bedHeight, randomAt, oceanHabitat, biomeAt, biomes, bankCover, graniteRange, meadowAxis, meadowCover, gorgeCover, slopeCover, slopeSite } from './seabed-field.js';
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
    this.contact=new ArmContact();
    this.pose=new Object3D();
    this.batches=names.map(name=>{
      const model=templates.get(name);
      const mesh=new InstancedMesh(model.geometry,model.material,8);
      mesh.name=name;
      if(model.isSkinnedMesh)mesh.animateRig=installRig(model,this.contact);
      if(name==='agua-viva')mesh.renderOrder=4;
      // Refit the batch after movement, including room for swimming animation.
      model.geometry.computeBoundingSphere();
      mesh.count=0;
      parent.add(mesh);
      return mesh;
    });
    this.hunter=new Vector3();
    this.target=new Vector3();
    this.hunt='idle';
    this.elapsed=0;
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
          const incline=hypot(bedHeight(u+.25,v)-bedHeight(u-.25,v),bedHeight(u,v+.25)-bedHeight(u,v-.25));
          score+=incline*4;
        }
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
      const local=oceanHabitat(u,v,-y);
      const quality=clear+3*(local?local.weights.sand:(biomeAt(u,v)===biomes[0]?1:0));
      if(y> -42 && quality>score){score=quality;sand=[u,v,y];}
      if((j===0 || j===6) && local?.kind!=='gorge' && local?.kind!=='meadow')add(5,u,v,y*.44);
    }
    if(sand)add(1,...sand);
    const grass=group.children.find(o=>o.name==='Alga_Oceano'||o.name==='Alga_Pradaria'||o.name==='Alga_Sargaco');
    if(grass){
      const m=grass.userData.original.matrices;
      for(let i=12;i<m.length;i+=16)if(m[i+1]<-2.2 && m[i+1]>-18){
        add(0,x+m[i],z+m[i+2],m[i+1]);break;
      }
    }
    return sites;
  }

  update(camera,time,level,schools,daylight=1,twilight=0){
    const eye=camera.position;
    const dt=time-this.time;
    this.time=time;
    const next=new Map();
    let nearest=10;
    this.octPose?.set(1000,1000,0,1);
    for(const batch of this.batches)batch.count=0;
    const place=(type,key,x,y,z,size,yaw,pitch=0)=>{
      const batch=this.batches[type];
      const dist=hypot(eye.x-x,eye.y-level-y,eye.z-z);
      const range=type===6?13:type===5?17:25;
      if(dist>=range || batch.count>=8)return;
      if(type===6){
        const surface=this.contact.update(batch.count,key,x,z,level,time,this.relief);
        y=surface+.012;
      }
      const last=this.previous.get(key);
      let bank=0;
      if(key!=='preview' && key!=='garoupa-talude' && last && dt>=0 && dt<.25 && type!==5){
        const dx=x-last.x,dz=z-last.z;
        yaw=hypot(dx,dz)>.00001?Math.atan2(dx,dz):last.yaw;
        if(type===0 || type===6){
          const delta=Math.atan2(Math.sin(yaw-last.yaw),Math.cos(yaw-last.yaw));
          yaw=last.yaw+delta*(1-Math.exp(-dt*(type===0?3:5)));
          if(type===0)bank=-.16*Math.sin(delta);
        }
      }
      if(type===6 && dist<nearest && y-bedHeight(x,z)<.31){
        this.octPose?.set(x,z,sin(yaw),cos(yaw));
        nearest=dist;
      }
      next.set(key,{x,y,z,yaw});
      this.pose.position.set(x,y+level,z);
      this.pose.rotation.set(pitch,yaw,bank,'YXZ');
      this.pose.scale.setScalar(size*Math.min(1,(range-dist)/5));
      this.pose.updateMatrix();
      batch.setMatrixAt(batch.count++,this.pose.matrix);
    };
    if(camera.userData?.fauna){
      this.prey=null;
      this.hunt='idle';
      const {type,depth,yaw}=camera.userData.fauna;
      this.active=false;
      this.rayPose?.set(1000,1000,0,1);
      const stroke=time*2.7;
      const bob=type===5?.034*Math.sin(stroke):type===0?.046*Math.sin(.56*stroke):0;
      place(type,'preview',-4,depth+bob,64,1,yaw,type===0?-.09:0);
    }else{
      this.populate(eye,level,schools,time,dt,place,next,daylight,twilight);
    }
    this.previous=next;
    for(const batch of this.batches){
      batch.visible=batch.count>0;
      if(batch.visible){
        batch.animateRig?.(time);
        batch.computeBoundingSphere();
        batch.boundingSphere.radius+=.6;
        batch.instanceMatrix.needsUpdate=true;
      }
    }
    return this.active?this.hunter:null;
  }

  populate(eye,level,schools,time,dt,place,next,daylight,twilight){
    if(schools.some(s=>!s.motion)){
      schools=schools.map(s=>({...s,motion:centerAt(s,time,daylight)}));
    }
    if(slopeCover(eye.x,eye.z)){
      const x=slopeSite.x-1.17,z=slopeSite.z+.48+.055*sin(time*.84);
      place(2,'garoupa-talude',x,bedHeight(x,z)+.158+.012*sin(time*2),z,.84,1.2);
    }
    // One resident ray crosses the channel, independent of chunk lifetime.
    const phase=time*.19;
    const u=-2.9+1.65*sin(phase),v=55.65+2.55*cos(phase);
    const heading=Math.atan2(1.65*cos(phase),-2.55*sin(phase));
    this.rayPose?.set(u,v,sin(heading),cos(heading));
    place(1,'bonfim',u,bedHeight(u,v)+.45+.045*sin(phase*4),v,1.4,heading);
    if(hypot(eye.x+36,eye.z-54)<31){
      const t=time*.145-.75;
      const tx=-35.2-4.6*sin(t),tz=51.5+2.6*cos(t);
      place(0,'tartaruga-pradaria',tx,-2.17+.21*sin(2*t),tz,1.42,Math.atan2(-4.6*cos(t),-2.6*sin(t)));
      const rz=55.8+3.7*sin(time*.155),rx=meadowAxis(rz)-.35;
      const yaw=Math.atan2(.609*cos((rz-53)*.42)+.382*cos((rz-54)*.83),1)+(cos(time*.155)<0?Math.PI:0);
      place(1,'arraia-pradaria',rx,bedHeight(rx,rz)+.24+.027*sin(time*2),rz,.91,yaw);
      if(meadowCover(eye.x,eye.z)>.35){
        const angle=next.get('arraia-pradaria')?.yaw??yaw;
        this.rayPose?.set(rx,rz,sin(angle),cos(angle));
      }
    }
    for(const group of this.relief.chunks.values()){
      if(hypot(group.position.x+16-eye.x,group.position.z+16-eye.z)>54)continue;
      const sites=group.userData.sites??=this.territories(group);
      for(const site of sites){
        const {x,z,y,phase:p,type}=site;
        if(gorgeCover(x,z)>.25 || slopeCover(x,z)>.28 || meadowCover(x,z)>.35)continue;
        const dist=hypot(x-eye.x,z-eye.z);
        if(dist>31 || (type!==0 && Math.abs(y+level-eye.y)>32))continue;
        const floor=(u,v)=>this.relief.fishFloor(u,v,this.relief.groundAt(u,v));
        const key=x+','+z+','+type;
        if(type===0){
          const t=time*.29+p;
          const u=x+2.1*cos(t),v=z+1.6*sin(t);
          const rise=Math.min(1,Math.max(0,(sin(time*.083+p)-.26)/.68));
          const grazing=Math.max(y,floor(u,v))+.68+.19*sin(t*3);
          place(type,key,u,Math.min(-.125,grazing*(1-rise)-.125*rise),v,1,-t,.19*(1-rise)-.36*cos(time*.083+p)*rise);
        }else if(type===1){
          const t=p+time*.27,u=x+3.1*cos(t),v=z+2*sin(t);
          place(type,key,u,Math.min(-.38,floor(u,v)+.39+.06*sin(3*t)),v,.91,-t);
        }else if(type===4){
          const t=p+time*.69;
          for(let j=0;j<2;j++){
            const a=t-j*.49,r=.24+.95*daylight,u=x+r*cos(a),v=z+.84*r*sin(a);
            const graze=daylight*(.5+.5*sin(3.4*time+p+j));
            place(type,key+j,u,Math.min(-.35,Math.max(floor(u,v)+.21,y+.21*sin(2*a)+j*.1-.24*graze)),v,1.12,-a,.37*graze);
          }
        }else if(type===2){
          // The grouper guards a fixed rock. Interrupt patrol for nearby shoals.
          const a=p+time*.38;
          let dx=.68*cos(a),dz=.68*sin(a),nearest=3.9;
          for(const {motion:c} of schools){
            const d=hypot(c.x-x,c.z-z,c.y-y);
            if(d>=nearest)continue;
            nearest=d;
            const reach=Math.min(.82,2.15/Math.max(.01,d));
            dx=(c.x-x)*reach;
            dz=(c.z-z)*reach;
          }
          const caution=Math.min(1,Math.max(0,(dist-1.35)/2.2));
          const activity=caution*(.49+.51*daylight+.32*twilight);
          let u=x+dx*activity,v=z+dz*activity;
          const last=this.previous.get(key);
          if(last && dt>=0 && dt<.25){
            const f=1-Math.exp(-dt*(nearest<3.9?3.7:1.8));
            u=last.x+(u-last.x)*f;
            v=last.z+(v-last.z)*f;
          }
          place(type,key,u,Math.min(-.4,floor(u,v)+.32+.25*activity),v,1,Math.atan2(dx,dz));
        }else if(type===5){
          const t=p+time*.19;
          const u=x+3*sin(t),v=z+1.6*cos(.74*t);
          place(type,key,u,Math.min(-.4,Math.max(bedHeight(u,v)+1,y+.68*sin(t)+.09*sin(time*2.7))),v,1.1,p);
        }else if(type===6){
          const t=p+time*.16;
          const alert=Math.max(0,Math.min(1,(dist-1.6)/4));
          const reach=.64*alert*(.52+.48*sin(t));
          const u=x+reach*cos(t),v=z+reach*sin(t);
          place(type,key,u,bedHeight(u,v),v,1,t);
        }
      }
    }
    // Keep the same target across sector changes, excluding enclosed passages.
    let target=null,best=Infinity;
    for(const s of schools){
      if(s.gorge||s.cave||s.wreck||s.forest||slopeCover(s.x,s.z)||s.y>=-.85)continue;
      const c=s.motion;
      const distance=hypot(c.x-eye.x,c.z-eye.z,c.y+level-eye.y);
      const same=s.x===this.prey?.x && s.z===this.prey.z && s.phase===this.prey.phase;
      if(distance>(same?22:18))continue;
      const score=distance-3*c.feed-.08*s.count-(same?25:0);
      if(score<best){best=score;target=s;}
    }
    this.active=false;
    if(target){
      const c=target.motion;
      const h=this.hunter;
      const reset=!this.prey || !(dt>=0 && dt<.25) || hypot(h.x-c.x,h.z-c.z)>32;
      if(reset || this.prey.x!==target.x || this.prey.z!==target.z || this.prey.phase!==target.phase){
        this.hunt='stalk';
        this.elapsed=0;
      }
      if(!reset)this.elapsed+=dt;
      const distance=hypot(h.x-c.x,h.z-c.z,h.y-c.y);
      const wait=4.1+4*(1-daylight)-2.2*twilight;
      if(this.hunt==='stalk' && distance<4.8 && this.elapsed>wait){
        this.hunt='charge';this.elapsed=0;
      }else if(this.hunt==='charge' && (distance<.85 || this.elapsed>1.45)){
        this.hunt='recover';this.elapsed=0;
      }else if(this.hunt==='recover' && this.elapsed>3.2){
        this.hunt='stalk';this.elapsed=0;
      }
      const rush=this.hunt==='charge',recover=this.hunt==='recover';
      const lead=rush?centerAt(target,time+.36,daylight):c;
      const a=time*.24+target.phase;
      const radius=rush?0:recover?5.2:3.1;
      this.target.set(lead.x+radius*cos(a),lead.y+.18,lead.z+radius*sin(a));
      const speed=rush?5.6:recover?1.65:2.1;
      if(reset)h.copy(this.target);
      else h.lerp(this.target,Math.min(1,dt*speed/Math.max(.001,h.distanceTo(this.target))));
      h.y=Math.min(-.35,Math.max(h.y,this.relief.fishFloor(h.x,h.z,this.relief.groundAt(h.x,h.z))+.48));
      place(3,'hunter',h.x,h.y,h.z,1,Math.atan2(c.x-h.x,c.z-h.z));
      this.prey=target;
      this.active=this.batches[3].count>0;
    }else{this.prey=null;this.hunt='idle';}
  }
}
