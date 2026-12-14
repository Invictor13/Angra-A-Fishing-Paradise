import { Group, InstancedMesh, Object3D } from 'three';
import { islandScale, bedHeight, biomeAt, outsideAuthored, randomAt, bankCover, graniteRange } from './seabed-field.js';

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

export const pierSchool = nearBonfim[0];

export function centerAt(s, time) {
  const phase = s.phase + time * .43;
  const flow=Math.sin(time*.37-s.x*.046-s.z*.028);
  return { phase, x:s.x+Math.cos(phase)*2.2+.43*flow, z:s.z+Math.sin(phase)*1.7+.215*flow };
}

// Surface fishing queries the same trajectories without loading any meshes.
export function schoolAtLure(point, time) {
  const schools = MarineLife.collect(Math.floor(point.x/sector), Math.floor(point.z/sector), 1);
  return schools.some(s => {
    if (s.y < -9) return false;
    const p = centerAt(s,time);
    return Math.hypot(p.x-point.x,p.z-point.z) < (s.y < -4 ? 2.6 : 3.8);
  });
}

export class MarineLife {
  constructor(parent, templates, relief) {
    this.relief = relief;
    this.group = new Group();
    parent.add(this.group);
    this.batches = new Map();
    this.pose = new Object3D();
    this.last = new Map();
    for (const [name, model] of templates) {
      if (!name.startsWith('Fauna_')) continue;
      const fish = new InstancedMesh(model.geometry, model.material, 180);
      fish.count = 0;
      fish.frustumCulled = false;
      this.batches.set(name, fish);
      this.group.add(fish);
    }
  }

  static collect(cx, cz, span = 2) {
    const schools = [...nearBonfim];
    for (let z = cz - span; z <= cz + span; z++) {
      for (let x = cx - span; x <= cx + span; x++) {
        const px = (x + .21 + .58 * randomAt(x,z,91)) * sector;
        const pz = (z + .21 + .58 * randomAt(x,z,92)) * sector;
        if (outsideAuthored(px,pz) < .01 || bankCover(px,pz)>.15 || graniteRange(px,pz)<14) continue;
        const biome = biomeAt(px,pz);
        const variant = Math.floor(randomAt(x,z,93) * biome.fauna.length);
        const phase = randomAt(x,z,94) * Math.PI * 2;
        const bottom = bedHeight(px,pz);
        schools.push({ x: px, z: pz, y: Math.min(-.61, bottom + .85 + 1.75 * randomAt(x,z,95)),
          count: 13 + Math.floor(randomAt(x,z,96) * 11), model: biome.fauna[variant], phase });
        // Open-water schools bridge the sunlit surface and the canyon floor.
        for(let layer=1;layer*17 < -bottom-5;layer++) {
          const channel=120+layer*3;
          schools.push({x:px-2.2,z:pz+1.7,y:-layer*17+randomAt(x,z,channel)*6-3,
            count:9+Math.floor(randomAt(x,z,channel+1)*8),
            model:randomAt(x,z,channel+2)>.48?'Fauna_Prata':'Fauna_Azul',phase:phase+layer*1.63});
        }
        if (bottom < -4.2 && randomAt(x,z,98) > .36) {
          schools.push({ x: px + 2.8, z: pz - 2.3, y: -1.35 - randomAt(x,z,99) * 1.5,
            count: 22, model: randomAt(x,z,100) > .55 ? 'Fauna_Agulha' : 'Fauna_Prata', phase: phase + 2.4 });
        }
      }
    }
    return schools;
  }

  update(camera, time, seaLevel, wildlife) {
    const cx = Math.floor(camera.position.x / sector), cz = Math.floor(camera.position.z / sector);
    const key = cx + ',' + cz;
    if (key !== this.cell) {
      this.cell = key;
      this.schools = MarineLife.collect(cx, cz);
    }
    for (const batch of this.batches.values()) batch.count = 0;
    let total = 0;
    const next = new Map();
    const { x, y, z } = camera.position;
    const visible = this.schools.map(school => ({ school, d: Math.hypot(school.x-x, school.z-z, (school.y+seaLevel-y)*.93) }))
      .filter(entry => entry.d < range).sort((a,b) => a.d-b.d).slice(0,7);
    const hunter=wildlife?.update(camera,time,seaLevel,visible.map(entry=>entry.school));
    for (const { school, d } of visible) {
      const batch = this.batches.get(school.model);
      if (!batch) continue;
      const {phase, x:cx, z:cz} = centerAt(school,time);
      // The shoal follows the same path sampled by fishing, with delayed turns.
      const count=school.count;
      const sparse=Math.ceil(count*.58);
      const density=Math.min(1,Math.max(0,(17-d)/5));
      const alarm=Math.max(0,1-d/5);
      for (let i = 0; i < count; i++) {
        if(i>=sparse && !density) break;
        const t = school.phase + i * 2.39996;
        const radius=(.32+Math.sqrt(i)*.41)*(1+.12*Math.sin(phase*1.7)+alarm*.32);
        const lag=.15*Math.sin(t)*radius;
        const turn=t+phase*.31+.16*Math.sin(phase*1.2+t);
        let px=cx+Math.cos(turn)*radius+Math.sin(phase)*lag;
        let pz=cz+Math.sin(turn)*radius+Math.cos(phase)*lag;
        const dist=Math.hypot(px-x,pz-z,school.y+seaLevel-y);
        const flee=Math.max(0,1-dist/3.6)**2*2.45;
        px+=(px-x)*flee;
        pz+=(pz-z)*flee;
        if(hunter){
          const rx=px-hunter.x,rz=pz-hunter.z;
          const danger=Math.max(0,1-Math.hypot(rx,rz,school.y-hunter.y)/3.8);
          px+=rx*danger*danger*2.7;
          pz+=rz*danger*danger*2.7;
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
        const ground = bedHeight(px,pz);
        const bottom = school.y-ground>5 ? ground : this.relief.fishFloor(px,pz,ground);
        const spread=Math.min(.89,Math.max(.16,-school.y*.12));
        const py = Math.min(-.28, Math.max(bottom + .38, school.y
          + Math.sin(t*2.7)*spread + Math.sin(t + time * .92) * .23));
        this.pose.position.set(px, py + seaLevel, pz);
        // Local +Z is the nose. Include vertical travel and avoidance in the heading.
        const dx = valid ? px-prev.x : -Math.sin(phase)*2.2;
        const dz = valid ? pz-prev.z : Math.cos(phase)*1.7;
        const dy = valid ? py-prev.y : 0;
        const travel=Math.hypot(dx,dz);
        const yaw=valid && travel<1e-7 ? prev.yaw : Math.atan2(dx,dz);
        const pitch=valid && dt===0 ? prev.pitch : -Math.atan2(dy,travel);
        const bank=valid && dt>0 ? Math.max(-.28,Math.min(.28,Math.sin(yaw-prev.yaw)*.13/dt)) : prev?.bank ?? 0;
        this.pose.rotation.set(pitch,yaw,bank+.035*Math.sin(t+time*2),'YXZ');
        next.set(id,{x:px,y:py,z:pz,time,yaw,pitch,bank});
        this.pose.scale.setScalar((.94+.70*randomAt(i,Math.floor(school.phase*10),97))*Math.min(1,(range-d)/4)*(i<sparse?1:density));
        this.pose.updateMatrix();
        batch.setMatrixAt(batch.count++, this.pose.matrix);
        total++;
      }
    }
    for (const batch of this.batches.values()) {
      batch.visible = batch.count > 0;
      if (batch.visible) batch.instanceMatrix.needsUpdate = true;
    }
    this.last = next;
    return total;
  }
}
