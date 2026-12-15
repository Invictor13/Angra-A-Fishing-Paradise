import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera} from 'three';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {passage,encounterViews,tidePoolView,marineLevel} from '../src/world/encounters.js';
import {bedHeight} from '../src/world/seabed-field.js';

async function test(){
  const scene=new Scene(),camera=new PerspectiveCamera();
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  const {batches}=bed.encounters;
  assert.equal(marineLevel(0,.08),0);
  assert.equal(marineLevel(1,.08),1);
  assert.equal(marineLevel(2,.27),2);
  assert.equal(marineLevel(1,.27),1);
  assert.equal(marineLevel(0,.4),2);
  assert.equal(marineLevel(2,.02),0);
  for(const batch of Object.values(batches)){
    let last=0;
    for(const {geometry} of batch.levels){
      assert(geometry.index.count>last,batch.name);
      last=geometry.index.count;
      for(const attr of Object.values(geometry.attributes))assert(attr.array.every(Number.isFinite));
    }
    const {position,uv,normal}=batch.levels[1].geometry.attributes;
    assert.equal(uv.count,position.count);
    assert(uv.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
    assert(Number.isFinite(batch.radius));
  }
  const samples=[];
  let mixed=false;
  for(const station of encounterViews){
    for(let t=0;t<24;t+=.25){
      station.pose(camera,t,0);
      bed.update(camera,true,t);
      const start=performance.now();
      bed.encounters.update(camera,t,0);
      samples.push(performance.now()-start);
      const name=camera.userData.encounter.name;
      assert(batches[name].count>0);
      for(const species of [batches[name],batches.shoal]){
        assert.equal(species.count,species.levels.reduce((n,m)=>n+m.count,0));
      }
      for(const batch of [...batches[name].levels,...batches.shoal.levels]){
        const center=camera.position.clone();
        for(let i=0;i<batch.count;i++){
          center.fromArray(batch.instanceMatrix.array,16*i+12);
          assert(batch.boundingSphere.containsPoint(center));
        }
      }
      assert(batches.shoal.count>180);
      if(name==='dolphin' && batches[name].levels.filter(m=>m.count).length>1)mixed=true;
      assert(bed.chunks.size<=9);
    }
  }
  assert(mixed,'Dolphins must select detail independently');
  samples.sort((a,b)=>a-b);
  console.log('encounter CPU ms median/p95',samples[144],samples[273]);
  camera.userData.encounter=null;
  for(const name of ['dolphin','shark','whaleShark','shoal']){
    let visits=0;
    for(let t=0;t<1250/.94;t+=5){
      const p=passage(name,0,272,t);
      if(Math.abs(p.x)<15)visits++;
    }
    assert(visits>0);
    if(name==='whaleShark')assert(visits>=6 && visits<=7);
    const p=passage(name,0,272,10);
    camera.position.set(p.x,-p.depth,p.z+6);
    bed.update(camera,true,10);
    assert(batches[name].count>0,name);
  }
  const seen=new Set();
  for(let x=-310;x<-247;x+=5){
    camera.position.set(x,bedHeight(x,84)+1.5,84);
    for(let i=0;i<10;i++)bed.update(camera,true,15+i/30);
    for(const [name,batch] of Object.entries(batches))if(batch.count)seen.add(name);
  }
  console.log([...seen].join(','));
  for(const name of ['urchin','anemone','star','crab','siri','goia','puffer'])assert(seen.has(name),name);
  let contacts=0;
  for(let i=0;i<=520;i++){
    tidePoolView.pose(camera,i/20,0);
    const p=camera.position,q=p.clone();
    bed.relief.resolve(q,.25);
    if(p.distanceTo(q)>.001){
      if(!contacts)console.log(i/20,p.toArray());
      contacts++;
    }
  }
  assert.equal(contacts,0);
}
test().catch(e=>{console.error(e);process.exitCode=1;});
