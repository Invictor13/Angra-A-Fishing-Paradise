import {DoubleSide,InstancedBufferAttribute,InstancedMesh,MeshStandardMaterial,Object3D,PlaneGeometry,ShaderMaterial,Sphere} from 'three';
import {bedHeight,chunkSize,oceanHabitat,randomAt} from './seabed-field.js';
import {marineGeometry} from './marine-models.js';
import {DolphinSurface,surfacing} from './dolphin-surface.js';

const {sin,cos,PI,hypot}=Math;
const limits={dolphin:5,shark:2,whaleShark:1,shoal:224,star:16,urchin:20,siri:8,crab:8,goia:8,anemone:15,puffer:6};
const school=Array.from({length:limits.shoal},(_,i)=>{
  const r=2.48*Math.sqrt((i+.5)/limits.shoal);
  return {offset:(randomAt(i,7,111)-.5)*12,size:.23+.18*randomAt(i,7,109),
    side:r*cos(i*2.39996),height:.62*r*sin(i*2.39996)};
});
const roughness={dolphin:.28,shark:.39,whaleShark:.43,anemone:.31,star:.66,urchin:.53,puffer:.34};

// Projected diameter as a fraction of viewport height, with hysteresis.
export function marineLevel(previous,span){
  if(span>(previous===2?.24:.31))return 2;
  return span>(previous===0?.095:.068)?1:0;
}
const routes=[
  ['shoal',1.64,174,5.8],['dolphin',2.34,259,3.4],
  ['shark',1.24,219,8.7],['whaleShark',.94,1250,6.3]
];

// Each migration lane continues across the streaming grid. Wrap outside view.
export function passage(name,x,z,time){
  const [,speed,spacing,depth]=routes.find(r=>r[0]===name);
  const lane=Math.round((z-272)/64);
  const heading=randomAt(lane,7,671)>.5?1:-1;
  const travel=heading*time*speed+spacing*randomAt(lane,11,672);
  const u=travel+Math.round((x-travel)/spacing)*spacing;
  return {x:u,z:272+lane*64+9*sin(u*.036+lane),depth,heading};
}

export const encounterViews=[
  ['dolphin','Golfinhos e migração',3.4,5.3],
  ['shark','Tubarões em mar aberto',8.7,5.8],
  ['whaleShark','Tubarão-baleia',6.3,8.2]
].map(([name,title,depth,range])=>({
  id:'visit-'+name,name:'Mergulho · '+title,kind:'Bioma',hour:11.4,climate:'Brisa',sea:-1,water:.76,ms:24000,
  pose(cam,t,level){
    const a=t*.26,angle=(t-6)*(name==='dolphin'?2.04:1.22)/22;
    const x=22*sin(angle),z=274+22*(cos(angle)-1);
    cam.userData.encounter={name,x,z,angle,t};
    const along=range*.68*sin(a*.73),side=range+.8*cos(a);
    cam.position.set(x+along*cos(angle)+side*sin(angle),level-depth-.56+.54*sin(a),
      z+side*cos(angle)-along*sin(angle));
    cam.lookAt(x,level-depth+.08,z);
  }
}));

export const surfaceViews=[false,true].map(dive=>({
  id:dive?'salto-submerso':'salto-superficie',kind:'Bioma',
  name:dive?'Mergulho · Saltos por baixo':'Superfície · Golfinhos a bordo',
  hour:10.8,climate:'Brisa',sea:-1,water:.76,ms:24000,
  pose(cam,t,level){
    const x=2.34*(t-12),z=272;
    cam.userData.encounter={name:'dolphin',x,z,angle:0,t};
    cam.position.set(x-2,level+(dive?-2.1:1.85)+.075*sin(t*2),z+6.8);
    cam.lookAt(x-1.6,level-.12,z);
  }
}));

// The camera follows existing wild residents, without spawning a second set.
export const tidePoolView={
  id:'vida-fundo',name:'Mergulho · Pequenos habitantes do fundo',kind:'Bioma',
  hour:10.7,climate:'Brisa',sea:-1,water:.8,ms:26000,
  pose(cam,t,level){
    const u=.5-.5*cos(t*PI/13);
    const x=-268.29+4.25*u,z=76.82-.36*u;
    const y=bedHeight(x,z)+level;
    cam.position.set(x+.12*sin(t*.42),y+.76+.78*sin(t*PI/13)**2,z-.49);
    cam.lookAt(x,y+.08,z);
  }
};

export class Encounters{
  constructor(group,underwater,relief,surfaceGroup=group){
    this.surface=new DolphinSurface(surfaceGroup,underwater.ocean);
    this.relief=relief;
    this.pose=new Object3D();
    const shade=new ShaderMaterial({
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
      vertexShader:`varying vec2 delta;
        void main(){
          delta=position.xz*2.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 delta;
        void main(){
          gl_FragColor=vec4(.008,.018,.023,.56*(1.-smoothstep(.0,.94,dot(delta,delta))));
        }`
    });
    this.shadows=new InstancedMesh(new PlaneGeometry(1,1).rotateX(-PI/2),shade,80);
    this.shadows.frustumCulled=false;
    group.add(this.shadows);
    this.batches={};
    for(const [name,n] of Object.entries(limits)){
      const material=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:roughness[name]??.46});
      material.name='Marine_'+name;
      material.userData.marine=name;
      underwater.shade(material);
      const levels=(name==='shoal'?[0,1]:[0,1,2]).map(level=>{
        const geometry=marineGeometry(name,level);
        geometry.setAttribute('marinePhase',new InstancedBufferAttribute(new Float32Array(n),1));
        const mesh=new InstancedMesh(geometry,material,n);
        mesh.name=name;
        mesh.count=0;
        mesh.boundingSphere=new Sphere();
        (name==='dolphin'?surfaceGroup:group).add(mesh);
        return mesh;
      });
      const radius=Math.max(...levels.map(({geometry:g})=>g.boundingSphere.radius+g.boundingSphere.center.length()));
      this.batches[name]={name,levels,radius,count:0,previous:new Uint8Array(n).fill(1)};
    }
    this.species=Object.values(this.batches);
    this.meshes=this.species.flatMap(b=>b.levels);
  }
  put(name,x,y,z,size,yaw,pitch=0,roll=0,identity=null){
    const batch=this.batches[name];
    if(batch.count>=limits[name]||size<=0)return;
    const p=this.pose;
    p.position.set(x,y+this.level,z);
    const span=size*batch.radius*this.focal/Math.max(.01,p.position.distanceTo(this.eye));
    const site=typeof identity==='object' && identity;
    const index=site||identity===null?batch.count:identity;
    const previous=site?site.detail??1:batch.previous[index];
    const level=Math.min(batch.levels.length-1,marineLevel(previous,span));
    if(site)site.detail=level;
    else batch.previous[index]=level;
    const mesh=batch.levels[level];
    batch.count++;
    mesh.geometry.attributes.marinePhase.setX(mesh.count,site?site.phase:index*2.4);
    p.scale.setScalar(size);
    p.rotation.set(pitch,yaw,roll,'YXZ');
    p.updateMatrix();
    mesh.setMatrixAt(mesh.count++,p.matrix);
    // Include tail deformation and the full limb span in the batch bounds.
    mesh.boundingSphere.expandByPoint(p.position);
    const data=mesh.userData;
    data.margin=Math.max(data.margin,size*(batch.radius+.15));
  }
  swim(name,route,time,eye){
    const {x,z,depth,heading,angle=0}=route;
    if(hypot(x-eye.x,z-eye.z,depth+eye.y-this.level)>36)return;
    const small=name==='shoal',dolphin=name==='dolphin',rare=name==='whaleShark';
    const ca=cos(angle),sa=sin(angle);
    for(let i=0;i<limits[name];i++){
      const seed=i*2.39996,a=time*.73+seed;
      const offset=small?school[i].offset:dolphin?-Math.ceil(i/2)*2.74:-i*4.6;
      const along=heading*(offset+.43*sin(a));
      const side=small?school[i].side+.55*sin(offset*.56+time*.62):
        (i%2?1:-1)*Math.ceil(i/2)*1.54+.66*cos(a*.48);
      let u=x+along*ca+side*sa;
      let v=z+side*ca-along*sa;
      let y=-depth+(small?school[i].height+.29*cos(a):dolphin?.96*sin(a)+i*.16:.5*sin(a*.51));
      const pose=dolphin?surfacing(time,i,y,0):null;
      let water=this.level;
      if(pose){
        const boost=pose.jump?1.36*pose.t*pose.blend:0;
        u+=heading*boost*ca;
        v-=heading*boost*sa;
        water=this.surface.ocean.surface?.(u,v)??this.level;
        y=pose.y+(water-this.level)*pose.blend;
      }
      const distance=hypot(u-eye.x,v-eye.z,y+this.level-eye.y);
      if(distance>27)continue;
      const size=small?school[i].size:rare?6.2:dolphin?2.37-.14*i:2.8-.39*i;
      const safe=small?2.65:rare?4:2.4;
      const evade=Math.max(0,1-distance/safe);
      v+=(v>=eye.z?1:-1)*safe*evade*evade;
      y-=evade*.38;
      const bottom=this.relief.groundAt(u,v);
      if(y-bottom<1+size*.22)continue;
      const fade=Math.min(1,(27-distance)/6,(y-bottom-1-size*.22)/2);
      let pitch=small?.085*sin(a):dolphin?-.29*cos(a):-(rare?.19:.15)*cos(a*.51);
      if(pose){
        pitch+=(pose.pitch-pitch)*pose.blend;
        if(fade>.25)this.surface.trace(i,u,y+this.level,v,water,heading*ca,-heading*sa,pose);
      }
      const turn=.14*sin(a*.48)+evade*.45;
      this.put(name,u,y,v,size*fade,heading*PI/2+angle+turn,pitch,small?.08*sin(a):-.55*turn+.035*sin(a),i);
    }
  }
  // Seed once per loaded tile. Use the collision silhouettes to leave crevices open.
  residents(group){
    const sites=[],rocks=group.userData.rocks??[];
    const ground=(x,z)=>this.relief.groundAt(x,z);
    const {x,z}=group.position;
    for(let i=0;i<72;i++){
      const r=k=>randomAt(x,z,6780+i*7+k);
      let u=x+1+30*r(0),v=z+1+30*r(1);
      const rock=rocks.length && i%2===0?rocks[Math.floor(r(2)*rocks.length)]:null;
      if(rock){
        const a=2*PI*r(3);
        u=rock.x+(rock.reach+.19)*sin(a);
        v=rock.z+(rock.reach+.19)*cos(a);
      }
      if(u<x||u>=x+chunkSize||v<z||v>=z+chunkSize)continue;
      const y=ground(u,v);
      if(y>-.92||y< -29)continue;
      const dx=(ground(u+.16,v)-ground(u-.16,v))/.32;
      const dz=(ground(u,v+.16)-ground(u,v-.16))/.32;
      const slope=hypot(dx,dz);
      if(slope>.69)continue;
      const eco=rock?null:oceanHabitat(u,v,-y,slope);
      const hard=rock || (eco && eco.weights.granite+eco.weights.reef>r(4));
      const options=hard?['urchin','goia','anemone','crab','urchin','puffer','anemone']:['star','siri','star','puffer'];
      const name=rock && i%6===0?'goia':options[Math.floor(r(5)*options.length)];
      if(!hard && r(6)>.5)continue;
      if(rocks.some(o=>hypot(o.x-u,o.z-v)<o.reach+.08))continue;
      if(sites.some(s=>hypot(s.x-u,s.z-v)<.54))continue;
      sites.push({name,x:u,y,z:v,dx,dz,phase:r(1)*6.28,size:.73+.57*r(4)});
    }
    return sites;
  }
  update(camera,time,level,immersed=true){
    this.level=level;
    const eye=camera.position,preview=camera.userData?.encounter;
    this.surface.begin(preview?.t??time,immersed,preview?.name);
    this.eye=eye;
    this.focal=camera.projectionMatrix?.elements[5]??1;
    this.shadows.count=0;
    for(const species of this.species)species.count=0;
    for(const batch of this.meshes){
      batch.count=0;
      batch.boundingSphere.makeEmpty();
      batch.userData.margin=0;
    }
    if(preview){
      const {name,x,z,angle,t}=preview;
      for(const [kind,,,depth] of routes)if(kind===name || (immersed&&kind==='shoal')){
        const offset=kind==='shoal'?4:0;
        this.swim(kind,{x:x-offset*sin(angle),z:z-offset*cos(angle),depth,angle,heading:1},t,eye);
      }
    }else if(hypot(eye.x,eye.z)>135 && eye.y-level> -34 && this.relief.groundAt(eye.x,eye.z)< -14){
      for(const [name] of routes)if(immersed||name==='dolphin')this.swim(name,passage(name,eye.x,eye.z,time),time,eye);
    }
    if(immersed && !preview && eye.y-level> -34)for(const group of this.relief.chunks.values()){
      const dx=eye.x-group.position.x,dz=eye.z-group.position.z;
      if(dx< -10||dz< -10||dx>chunkSize+10||dz>chunkSize+10)continue;
      const sites=group.userData.residents??=this.residents(group);
      for(const s of sites){
        const puffer=s.name==='puffer',range=puffer?10:7;
        const d2=(s.x-eye.x)**2+(s.y+level-eye.y)**2+(s.z-eye.z)**2;
        if(d2>=range*range)continue;
        const d=Math.sqrt(d2);
        const a=s.phase+time*.65;
        const mobile=puffer||s.name==='goia'||s.name==='crab'||s.name==='siri';
        const step=mobile?(puffer?.64:.13)*sin(a)*Math.min(1,d/1.4):0;
        const u=s.x+step*cos(s.phase),v=s.z-step*sin(s.phase);
        const y=mobile?this.relief.groundAt(u,v):s.y;
        const size=s.size*Math.min(1,(range-d)/2);
        if(puffer){
          this.put(s.name,u,y+.62+.12*cos(a),v,size*(1+.38*Math.max(0,1-d/1.6)),s.phase+PI/2+.4*sin(a),0,0,s);
        }else{
          const pitch=-Math.atan(s.dx*sin(s.phase)+s.dz*cos(s.phase));
          const roll=Math.atan((s.dx*cos(s.phase)-s.dz*sin(s.phase))*cos(pitch));
          this.put(s.name,u,y-.004,v,size,s.phase,pitch,roll,s);
          if(d<6){
            this.pose.position.y+=.012;
            this.pose.scale.setScalar(size*(s.name==='urchin'?.29:.39)*Math.min(1,6-d));
            this.pose.updateMatrix();
            this.shadows.setMatrixAt(this.shadows.count++,this.pose.matrix);
          }
        }
      }
    }
    this.shadows.visible=this.shadows.count>0;
    if(this.shadows.visible)this.shadows.instanceMatrix.needsUpdate=true;
    for(const mesh of this.meshes){
      mesh.visible=mesh.count>0;
      if(mesh.visible){
        mesh.geometry.attributes.marinePhase.needsUpdate=true;
        mesh.boundingSphere.radius+=mesh.userData.margin;
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
}
