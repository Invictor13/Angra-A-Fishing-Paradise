import { Group, InstancedMesh, Object3D, Frustum, Matrix4, Sphere } from 'three';
import { diameterPx, detailed, uploadInstances } from './screen-lod.js';
import { biomes,habitatAtRoll, oceanBiomes, schoolDensity } from './seabed-field.js';
import { kelpAxis, diveSite, chunkSize, islandScale, bedHeight, oceanHabitat, biomeAt, outsideAuthored, randomAt, bankCover, graniteRange, gorgeSite, gorgeCover, slopeCover } from './seabed-field.js';

const sector = 14;
const range = 26;
const nearBonfim = [
  { x: 15.5, z: 8.5, y: -1.25, model: 'Fauna_Prata', count: 15, phase: 1.15 },
  { x: 11, z: -7.6, y: -.95, model: 'Fauna_Dourada', count: 9, phase: .6 },
  { x: 13, z: 6.6, y: -.96, model: 'Fauna_Prata', count: 14, phase: 1.7 },
  { x: 18, z: 9.6, y: -1.8, model: 'Fauna_Agulha', count: 7, phase: 4.2 },
  { x: 12, z: -19, y: -1.1, model: 'Fauna_Azul', count: 9, phase: 3.2 },
  { x: 27, z: -6, y: -2.2, model: 'Fauna_Listrada', count: 10, phase: 2.2 },
  { x: 34, z: -12, y: -.74, model: 'Fauna_Cobre', count: 12, phase: 5.2 },
  { x: 46, z: -14.3, y: -.82, model: 'Fauna_Dourada', count: 12, phase: 2.4 },
  { x: 53, z: -17, y: -4.1, model: 'Fauna_Costal', count: 6, phase: 5.1 },
].map(s => s.x < 24 ? { ...s, x:s.x*islandScale, z:s.z*islandScale, y:s.y*islandScale } : s);
nearBonfim.push({x:4,z:59,y:-.75,model:'Fauna_Prata',count:6,phase:1.8});

nearBonfim.push(
  {x:gorgeSite.x-1,z:gorgeSite.z-.9,y:-9.14,model:'Fauna_Prata',count:68,phase:.68,gorge:true},
  {x:146,z:11,y:-32.8,model:'Fauna_Prata',count:7,phase:3.4},
  {x:-33.4,z:53,y:-3.07,model:'Fauna_Prata',count:10,phase:2.7},
  {x:-39,z:48,y:-2.87,model:'Fauna_Dourada',count:7,phase:1.1}
);

export const pierSchool = nearBonfim[0];

export function centerAt(s, time,daylight=1) {
  const phase = s.phase + time * .43;
  const flow=Math.sin(time*.37-s.x*.046-s.z*.028);
  const rest=s.bottom!==undefined?(1-daylight)*(s.model==='Fauna_Costal'?.13:.83):0;
  const feed=(s.food??0)*daylight*Math.min(1,Math.max(0,.52+1.4*Math.sin(time*.24+s.phase)));
  const range=1-.72*rest-.69*feed;
  const x=s.x+range*(Math.cos(phase)*2.2+.43*flow);
  const z=s.z+range*(Math.sin(phase)*1.7+.215*flow);
  const y=s.y+(feed+rest)*((s.bottom??s.y)+.48-s.y);
  return {phase,x,y,z,feed,rest};
}

// Surface fishing queries the same trajectories without loading any meshes.
export function schoolAtLure(point, time,daylight=1) {
  const schools = MarineLife.collect(Math.floor(point.x/sector), Math.floor(point.z/sector), 1);
  return schools.some(s => {
    if (s.y < -9) return false;
    const p = centerAt(s,time,daylight);
    return Math.hypot(p.x-point.x,p.z-point.z) < (s.y < -4 ? 2.6 : 3.8);
  });
}

export class MarineLife {
  constructor(parent, templates, relief) {
    this.relief = relief;
    this.group = new Group();
    parent.add(this.group);
    this.batches = new Map();
    this.view=new Frustum();
    this.clip=new Matrix4();
    this.bound=new Sphere();
    this.pose = new Object3D();
    this.last = new Map();
    this.visible=[];
    for (const [name, model] of templates) {
      if (!name.startsWith('Fauna_')) continue;
      const fish = new InstancedMesh(model.geometry, model.material, 180);
      fish.count = 0;
      fish.boundingSphere=new Sphere();
      model.geometry.computeBoundingSphere();
      if(model.small)fish.lod={medium:model.geometry,small:model.small,largest:0};
      fish.userData.reach=2*model.geometry.boundingSphere.radius+.3;
      this.batches.set(name, fish);
      this.group.add(fish);
    }
  }

  static collect(cx, cz, span = 2) {
    const schools = [...nearBonfim];
    const tx=Math.floor((cx+.5)*sector/chunkSize),tz=Math.floor((cz+.5)*sector/chunkSize);
    for(let j=tz-1;j<=tz+1;j++)for(let i=tx-1;i<=tx+1;i++){
      const site=diveSite(i,j);
      if(site?.kind==='kelp-gigante')schools.push({forest:site,x:site.x,z:site.z,y:site.y+4.4,
        model:'Fauna_Prata',count:22,phase:3.73});
      if(site?.kind==='caverna')schools.push({cave:site,x:site.x,z:site.z,y:site.y+1.91,
        model:'Fauna_Dourada',count:18,phase:2.48});
      if(site?.kind==='naufragio')schools.push({wreck:site,x:site.x,z:site.z,y:site.y+1.36,
        model:'Fauna_Azul',count:13,phase:1.77});
    }
    for (let z = cz - span; z <= cz + span; z++) {
      for (let x = cx - span; x <= cx + span; x++) {
        const px = (x + .21 + .58 * randomAt(x,z,91)) * sector;
        const pz = (z + .21 + .58 * randomAt(x,z,92)) * sector;
        if (gorgeCover(px,pz)>.2 || slopeCover(px,pz)>.24 || outsideAuthored(px,pz) < .01 || bankCover(px,pz)>.15 || graniteRange(px,pz)<14) continue;
        const bottom = bedHeight(px,pz);
        const eco=oceanHabitat(px,pz,-bottom);
        const habitat=eco && randomAt(x,z,81)<eco.blend?eco:null;
        const kind=habitat && habitatAtRoll(habitat,randomAt(x,z,82));
        const biome=habitat?oceanBiomes[kind]:biomeAt(px,pz);
        const variant = Math.floor(randomAt(x,z,93) * biome.fauna.length);
        const preferred=habitat?.region?.[kind];
        const model=preferred && randomAt(x,z,185)<.58*habitat.form.shelf.blend
          ? preferred : biome.fauna[variant];
        const phase = randomAt(x,z,94) * Math.PI * 2;
        // A stable foraging patch shared with the unloaded fishing simulation.
        const w=habitat?.weights;
        const food=w?Math.min(1,1.3*w.meadow+1.15*w.reef+.41*w.granite+.15*w.sand):
          (bottom< -18 ? 0 : biome===biomes[1]?.85:biome===biomes[0]?.18:.51);
        schools.push({ x: px, z: pz, bottom,food,y: Math.min(-.61, bottom + .85 + 1.75 * randomAt(x,z,95)),
          count: (habitat?schoolDensity(habitat.weights):13) + Math.floor(randomAt(x,z,96) * (habitat?6:11)), model, phase });
        // Open-water schools bridge the sunlit surface and the canyon floor.
        for(let layer=1;layer*17 < -bottom-5;layer++) {
          const channel=120+layer*3;
          const flow=habitat?.flow??.5;
          const roll=randomAt(x,z,channel+2);
          const model=habitat && layer>1 && roll<.28?'Fauna_Costal':
            roll>.73-.5*flow?'Fauna_Prata':'Fauna_Azul';
          schools.push({x:px-2.2,z:pz+1.7,y:-layer*17+randomAt(x,z,channel)*6-3,
            count:7+Math.floor(flow*4+randomAt(x,z,channel+1)*8),
            model,phase:phase+layer*1.63});
        }
        if (bottom < -4.2 && randomAt(x,z,98) > .36) {
          schools.push({ x: px + 2.8, z: pz - 2.3, y: -1.35 - randomAt(x,z,99) * 1.5,
            count: 22, model: randomAt(x,z,100) > .55 ? 'Fauna_Agulha' : 'Fauna_Prata', phase: phase + 2.4 });
        }
      }
    }
    return schools;
  }

  update(camera, time, seaLevel, wildlife,daylight=1,twilight=0,height=1080) {
    const cx = Math.floor(camera.position.x / sector), cz = Math.floor(camera.position.z / sector);
    const key = cx + ',' + cz;
    if (key !== this.cell) {
      this.cell = key;
      this.schools = MarineLife.collect(cx, cz);
      // Keep transient motion off shared reference schools and fishing queries.
      this.candidates=this.schools.map(s=>({...s,d:0,motion:null}));
    }
    for (const batch of this.batches.values()){
      batch.count = 0;
      batch.boundingSphere.makeEmpty();
      if(batch.lod)batch.lod.largest=0;
    }
    let total = 0;
    const next = new Map();
    const { x, y, z } = camera.position;
    const visible=this.visible;
    visible.length=0;
    for(const s of this.candidates){
      const dx=s.x-x,dz=s.z-z,dy=(s.y+seaLevel-y)*.93;
      const d2=dx*dx+dz*dz+dy*dy;
      if(d2>=range*range)continue;
      s.d=Math.sqrt(d2);
      visible.push(s);
    }
    visible.sort((a,b)=>a.d-b.d);
    if(visible.length>7)visible.length=7;
    for(const s of visible)s.motion=centerAt(s,time,daylight);
    if(camera.isPerspectiveCamera){
      camera.updateWorldMatrix(true,false);
      this.view.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    const pixels=camera.isPerspectiveCamera?height*camera.projectionMatrix.elements[5]:0;
    const hunter=wildlife?.update(camera,time,seaLevel,visible,daylight,twilight);
    for (const school of visible) {
      const {d,motion}=school;
      const batch = this.batches.get(school.model);
      if (!batch) continue;
      const {phase,x:cx,z:cz,feed,rest}=motion;
      // The shoal follows the same path sampled by fishing, with delayed turns.
      const count=Math.min(school.count,batch.instanceMatrix.count-batch.count);
      if(!count)continue;
      const sparse=Math.ceil(count*.45);
      const density=Math.min(1,Math.max(0,(16-d)/5));
      const dangerRange=hunter?Math.hypot(cx-hunter.x,cz-hunter.z,motion.y-hunter.y):Infinity;
      const alarm=Math.max(0,1-d/5,1-dangerRange/5);
      const settled=(feed+rest)*(1-alarm);
      for (let i = 0; i < count; i++) {
        if(i>=sparse && !density) break;
        const t = school.phase + i * 2.39996;
        const radius=(.32+Math.sqrt(i)*.41)*(1+.12*Math.sin(phase*1.7)+alarm*.32-.39*settled);
        const lag=.15*Math.sin(t)*radius;
        const turn=t+phase*.31+.16*Math.sin(phase*1.2+t);
        let px=cx+Math.cos(turn)*radius+Math.sin(phase)*lag;
        let pz=cz+Math.sin(turn)*radius+Math.cos(phase)*lag;
        // Each fish follows the same curved path with a delay along the shoal.
        let lift=(motion.y-school.y)*(1-alarm);
        if(school.forest){
          const course=time*.29+.17*Math.sin(t)+.065*i;
          const v=8.2*Math.sin(course);
          const u=kelpAxis(v)+1.25*Math.cos(course)+Math.sin(t)*radius*.65;
          const c=Math.cos(school.forest.angle),s=Math.sin(school.forest.angle);
          px=school.x+c*u+s*v;
          pz=school.z+c*v-s*u;
          lift=.84*Math.cos(course*2)+.22*Math.sin(time+t);
        }
        if(school.gorge){
          const row=((i*29)%count)/count-.5;
          const course=time*.32-1.9*row-1.18;
          const lane=Math.sin(t)*(.67+.15*Math.cos(time*.54+t));
          px=school.x+3.45*Math.sin(course)+lane;
          pz=school.z+5.8*Math.cos(course)-lane*.63+.44*Math.sin(t*3);
          lift=.84*Math.sin(course+.32)+.1*Math.cos(t+time);
        }
        const dist=Math.hypot(px-x,pz-z,school.y+lift+seaLevel-y);
        const flee=Math.max(0,1-dist/3.6)**2*2.45;
        px+=(px-x)*flee;
        pz+=(pz-z)*flee;
        if(hunter){
          const rx=px-hunter.x,rz=pz-hunter.z;
          const danger=Math.max(0,1-Math.hypot(rx,rz,school.y+lift-hunter.y)/3.8);
          px+=rx*danger*danger*2.7;
          pz+=rz*danger*danger*2.7;
        }
        if(school.gorge)px=gorgeSite.x-.75+2.72*Math.tanh((px-gorgeSite.x+.75)/2.72);
        if(school.cave){
          const a=school.cave.angle,c=Math.cos(a),s=Math.sin(a);
          const side=i%2?1:-1;
          const drift=phase*.91+t;
          const swim=.83+.63*Math.sin(drift);
          const u=side*swim,v=side*1.23+1.21*Math.cos(drift);
          const dx=school.x+c*u+s*v-x,dz=school.z-s*u+c*v-z;
          const retreat=Math.max(0,Math.min(1,(4.4-Math.hypot(dx,dz,school.y+seaLevel-y))/2.75));
          const blend=retreat*retreat*(3-2*retreat);
          const across=u+blend*(side*(2.47+.29*Math.sin(t))-u);
          const along=v+blend*(side*1.35+.49*Math.cos(t)-v);
          px=school.x+c*across+s*along;
          pz=school.z-s*across+c*along;
          lift=-.2*blend;
        }
        if(school.wreck){
          // Thread the open central aisle and retreat toward the far compartment.
          const a=school.wreck.angle,c=Math.cos(a),s=Math.sin(a);
          const side=.39*Math.sin(t+phase*.7);
          const diver=(x-school.x)*s+(z-school.z)*c;
          const lane=2.69*Math.sin(phase-i*.117)+.31*Math.sin(t);
          const along=lane+(2.8*Math.tanh((lane-diver)*1.3)-lane)*alarm*.8;
          px=school.x+c*side+s*along;
          pz=school.z-s*side+c*along;
        }
        const id=school.x+','+school.z+','+school.phase+','+i;
        const prev=this.last.get(id);
        const dt=prev ? time-prev.time : Infinity;
        const valid=dt>=0 && dt<.22;
        if(valid) {
          // Fast escape, slower regrouping. Limit speed through sudden camera moves.
          const dx=px-prev.x,dz=pz-prev.z;
          const follow=Math.min(1-Math.exp(-dt*(4+alarm*7)),dt*(2.1+alarm*2)/Math.max(.001,Math.hypot(dx,dz)));
          px=prev.x+dx*follow;
          pz=prev.z+dz*follow;
        }
        const ground = this.relief.groundAt(px,pz);
        const bottom = school.y-ground>5 ? ground : this.relief.fishFloor(px,pz,ground);
        const spread=school.cave ? .29 : school.wreck ? .24 : school.gorge ? .42 : Math.min(.89,Math.max(.16,-school.y*.12));
        const cruising=school.y+lift+Math.sin(t*2.7)*spread+Math.sin(t+time*.92)*.23;
        const peck=settled?.5+.5*Math.sin(time*3.2+t):0;
        const py = Math.min(-.28, Math.max(bottom + .30,cruising+
          settled*(bottom+.39+.27*peck-cruising)));
        this.pose.position.set(px, py + seaLevel, pz);
        // Local +Z is the nose. Include vertical travel and avoidance in the heading.
        const dx = valid ? px-prev.x : -Math.sin(phase)*2.2;
        const dz = valid ? pz-prev.z : Math.cos(phase)*1.7;
        const dy = valid ? py-prev.y : 0;
        const travel=Math.hypot(dx,dz);
        const yaw=valid && travel<1e-7 ? prev.yaw : Math.atan2(dx,dz);
        const pitch=valid && dt===0 ? prev.pitch : -Math.atan2(dy,travel);
        const bank=valid && dt>0 ? Math.max(-.28,Math.min(.28,Math.sin(yaw-prev.yaw)*.13/dt)) : prev?.bank ?? 0;
        this.pose.rotation.set(pitch+.38*feed*(1-alarm)*(1-peck),yaw,bank+.035*Math.sin(t+time*2),'YXZ');
        next.set(id,{x:px,y:py,z:pz,time,yaw,pitch,bank});
        this.pose.scale.setScalar((school.wreck||school.cave ? .62 : 1)*(.94+.70*randomAt(i,Math.floor(school.phase*10),97))*Math.min(1,(range-d)/4)*(i<sparse?1:density));
        if(camera.isPerspectiveCamera){
          this.bound.center.copy(this.pose.position);
          this.bound.radius=batch.userData.reach;
          if(!this.view.intersectsSphere(this.bound))continue;
          if(batch.lod){
            const radius=batch.lod.medium.boundingSphere.radius*this.pose.scale.x;
            const size=diameterPx(this.pose.position,radius,this.clip,pixels);
            batch.lod.largest=Math.max(batch.lod.largest,size);
          }
        }
        this.pose.updateMatrix();
        batch.setMatrixAt(batch.count++, this.pose.matrix);
        batch.boundingSphere.expandByPoint(this.pose.position);
        total++;
      }
    }
    for (const batch of this.batches.values()) {
      batch.visible = batch.count > 0;
      if(batch.visible)batch.boundingSphere.radius+=batch.userData.reach;
      if(!batch.visible)continue;
      if(batch.lod){
        const {medium,small,largest}=batch.lod;
        batch.geometry=!pixels || detailed(largest,72,batch.geometry===medium)?medium:small;
      }
      uploadInstances(batch.instanceMatrix,batch.count);
    }
    this.last = next;
    return total;
  }
}
