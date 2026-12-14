import { diveSite, exitTunnel } from '../src/world/seabed-field.js';
import { Player } from '../src/player/player.js';
import { WorldCollision } from '../src/world/collision.js';
import { Scene,PerspectiveCamera,Matrix4,Vector3,Frustum } from 'three';
import { Underwater } from '../src/world/underwater.js';
import { ProceduralSeabed } from '../src/world/procedural-seabed.js';
import { bedHeight,biomeAt,bankDistance,bankCover,bonfimBounds } from '../src/world/seabed-field.js';
import assert from 'node:assert/strict';

async function test(){
  const scene=new Scene(),camera=new PerspectiveCamera(75,1.78,.03,500);
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const u=new Underwater(scene,sea),bed=new ProceduralSeabed(scene,u);
  await bed.prepare();
  const detailed=[...bed.templates.keys()].filter(k=>k.endsWith('_LOD')).map(k=>k.slice(0,-4));
  console.log('X Z altura bioma próximas distantes triângulos semLOD noCampoVisual');
  assert.equal(detailed.length,5);
  const times=[], covered=new Set();
  const species=new Set();
  function step(){
    const t=performance.now();
    bed.update(camera,true,7);
    times.push(performance.now()-t);
    for(const batch of bed.wildlife.batches){
      if(batch.visible)species.add(batch.name);
      assert(batch.count<=8);
      assert(batch.instanceMatrix.array.every(Number.isFinite));
    }
    assert(bed.chunks.size<=9);
  }
  function point(x,z){
    const y=bedHeight(x,z)+2.5;
    camera.position.set(x,y,z);
    camera.lookAt(x+7,y-1.6,z+2);
    camera.updateMatrixWorld();
    do step();while(bed.pending.length);
    scene.updateMatrixWorld();
    const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let close=0,far=0,tris=0,full=0,inside=0;
    const seen=new Set();
    for(const chunk of bed.chunks.values())for(const obj of chunk.children){
      if(!obj.isInstancedMesh)continue;
      const data=obj.userData;
      if(!data.near && !data.far)continue;
      const template=bed.templates.get(obj.name.replace(/_LOD$/,''));
      assert(template);
      if(!obj.visible)continue;
      const n=obj.geometry.index.count/3;
      tris+=n*obj.count;
      if(frustum.intersectsObject(obj))inside+=n*obj.count;
      full+=template.geometry.index.count*obj.count/3;
      if(data.near)close+=obj.count;else far+=obj.count;
      for(let i=0;i<obj.count;i++){
        const m=new Matrix4();
        obj.getMatrixAt(i,m);m.premultiply(obj.matrixWorld);
        assert(m.elements.every(Number.isFinite));
        const p=new Vector3().setFromMatrixPosition(m);
        const key=p.toArray().join(',');
        assert(!seen.has(key));seen.add(key);
        assert(p.y<bedHeight(p.x,p.z)+.001);
        const d=p.distanceTo(camera.position);
        assert(data.near?d<14.02:d>13.98);
        const box=obj.geometry.boundingBox.clone().applyMatrix4(m);
        if(box.max.y>-.3){
          const a=obj.geometry.attributes.position,v=new Vector3();
          for(let k=0;k<a.count;k++)assert(v.fromBufferAttribute(a,k).applyMatrix4(m).y<-.29);
        }
        covered.add(template.name);
      }
    }
    console.log([x,z,y.toFixed(2),biomeAt(x,z).name,close,far,tris,full,inside].join(' '));
    assert(close+far>0);

    bed.update(camera,false,8);
    assert(!bed.group.visible);
    return [...seen].sort();
  }
  const a=point(13,48);
  assert.equal(bonfimBounds.maxX-bonfimBounds.minX,150);
  assert.equal(bonfimBounds.maxZ-bonfimBounds.minZ,150);
  for(let x=-20;x<=20;x++)for(let z=38.5;z<=73.5;z++){
    assert.equal(bankCover(x,z),1);
    assert.equal(biomeAt(x,z).name,'Banco de areia');
    assert(Math.abs(bedHeight(x,z)+4.08)<.41);
  }
  for(const chunk of bed.chunks.values())for(const mesh of chunk.children){
    const m=mesh.userData.original?.matrices;
    if(!m)continue;
    for(let i=12;i<m.length;i+=16)
      assert(bankDistance(chunk.position.x+m[i],chunk.position.z+m[i+2])>2);
  }
  assert(bed.wildlife.previous.has('bonfim'));
  for(const pair of [[1,60],[80,99],[172,-300],[42,-15],[-50,-33],[238,48],[998,991],[4,-33]])point(...pair);
  assert.deepEqual(a,point(13,48));
  assert.equal(covered.size,5);
  assert.equal(bed.relief.trees.size,5);
  let contacts=0, fish=0;
  for(const group of bed.chunks.values()){
    for(const rock of group.userData.rocks||[]){
      const {x,z,root,height}=rock;
      assert(rock.tree);
      const floor=bed.relief.fishFloor(x,z,bedHeight(x,z));
      if(floor>bedHeight(x,z)+.15)fish++;
      const eye=new Vector3(x,root+height+.6,z);
      for(let j=0;j<50;j++){
        eye.y-=.05;
        const prev=eye.clone();
        bed.relief.resolve(eye,.3);
        assert(eye.toArray().every(Number.isFinite));
        if(eye.distanceTo(prev)>.001){contacts++;break;}
      }
    }
  }
  console.log('Contatos e desvios dos peixes',contacts,fish);
  assert(contacts>80 && fish>80);
  // Verify that the nose (+Z) follows each fish through a full turn,
  // including the approach to the camera and a pause.
  console.log('Fauna', [...species]);
  assert.equal(species.size,7);
  bed.life.update(camera,8-1/30,0,bed.wildlife);
  let headings=0;
  for(let frame=0;frame<480;frame++){
    const time=8+frame/30;
    const prior=bed.life.last;
    bed.life.update(camera,time,0,bed.wildlife);
    for(const [key,fish] of bed.life.last){
      const old=prior.get(key);
      if(!old)continue;
      const dx=fish.x-old.x,dz=fish.z-old.z;
      if(Math.hypot(dx,dz)<1e-6)continue;
      assert(dx*Math.sin(fish.yaw)+dz*Math.cos(fish.yaw)>0);
      assert(Number.isFinite(fish.pitch+fish.bank));
      headings++;
    }
    if(frame===240){
      const frozen=bed.life.last;
      bed.life.update(camera,time,0,bed.wildlife);
      assert.deepEqual(bed.life.last,frozen);
    }
  }
  assert(headings>1000);
  console.log('Orientações verificadas',headings);
  const wildlife=bed.wildlife;
  const turtle=[...bed.chunks.values()].flatMap(g=>g.userData.sites??[]).find(s=>s.type===0);
  assert(turtle);
  camera.position.set(turtle.x,-2,turtle.z);
  let high=-Infinity,low=Infinity;
  for(let i=0;i<160;i++){
    wildlife.update(camera,i*.5,0,[]);
    const y=wildlife.previous.get(turtle.x+','+turtle.z+',0').y;
    high=Math.max(high,y);
    low=Math.min(low,y);
  }
  console.log('Tartaruga',low,high);
  assert(high>-.15 && low<-1);
  // Exercise hunting on the reef, away from the deliberately sparse bank.
  point(-50,-33);
  bed.life.last.clear();
  bed.life.update(camera,12,0,bed.wildlife);
  const hunted=bed.life.last;
  assert(wildlife.active);
  bed.life.last=new Map();
  bed.life.update(camera,12,0);
  assert([...hunted].some(([key,f])=>Math.abs(f.x-bed.life.last.get(key).x)>.02));
  const cpu=[];
  for(let i=0;i<450;i++){
    const x=13+i*.14;
    const floor=bedHeight(x,48);
    camera.position.set(x,floor+2.5,48);
    const start=performance.now();
    bed.update(camera,true,7+i*.04);
    bed.relief.resolve(camera.position,.30);
    cpu.push(performance.now()-start);
  }
  assert.equal(bed.relief.trees.size,5);
  const collision=new WorldCollision([]);
  collision.reefRelief=bed.relief;
  for(const [cx,cz] of [[1,1],[1,2],[2,1],[2,2],[-3,3]]){
    const site=diveSite(cx,cz);
    const {x,y,z,kind}=site;
    camera.position.set(x,y+2,z);
    do step();while(bed.pending.length);
    assert.equal(bed.update(camera,true,0).name,site.name);
    const chunk=bed.chunks.get(cx+','+cz);
    assert(chunk.children.some(m=>m.name===kind && m.visible));
    console.log(kind, y);
    if(!site.solid)continue;
    for(let i=-80;i<=80;i++){
      const v=kind==='naufragio'?new Vector3(x+2+i*.025,y+1.35,z+2.5):new Vector3(x,y+1.85,z+i*.1);
      const old=v.clone();
      bed.relief.resolve(v,.3);
      assert(v.distanceTo(old)<.001,kind+' blocked at '+i);
    }
    if(kind==='caverna'){
      const pl=new Player(camera,collision,new Vector3(x,y+.2,z),0);
      pl.swimming=true;
      pl.eye.set(x,y+1.85,z);
      for(let n=0;n<1200 && pl.eye.y<-.05;n++){
        const m={forward:0,strafe:0,vertical:1,sprint:true};
        exitTunnel(pl.eye,pl.yaw,0,m);
        pl.move(1/120,m,0);
      }
      console.log('Saída',pl.eye);
      assert(pl.eye.y>=-.05);
    }
  }
  cpu.sort((a,b)=>a-b);
  console.log('Travessia em ms (mediana, p95, máximo)',cpu[225],cpu[427],cpu.at(-1));
  times.sort((a,b)=>a-b);console.log('Montagem em ms (mínimo, mediana, p95, máximo)',times[0],times[Math.floor(times.length*.5)],times[Math.floor(times.length*.95)],times.at(-1));
}
test();
