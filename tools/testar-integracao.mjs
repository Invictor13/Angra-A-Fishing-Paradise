import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera} from 'three';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {oceanHabitat,schoolDensity,habitatAtRoll,bedHeight,bedVertex,seabedLandform,diveSite} from '../src/world/seabed-field.js';
import {tourStations} from '../src/core/auto-tour.js';
import {MarineLife} from '../src/world/marine-life.js';

async function test(){
  assert.equal(seabedLandform(0,56),null);
  assert.equal(seabedLandform(-279,84),null);
  assert(seabedLandform(230,238).crest>.85);
  assert(seabedLandform(-280,-288).channel>.85);
  for(let i=-12;i<=12;i++){
    const site=diveSite(i,6);
    if(site)assert.equal(seabedLandform(site.x,site.z),null);
    const x=i*32,z=194;
    const h=bedVertex(x,z);
    bedVertex(x+128,z-128);
    assert.equal(bedVertex(x,z),h);
    assert(Math.abs(bedHeight(x-.0001,z)-bedHeight(x+.0001,z))<.003);
  }
  for(const id of ['cristas','canal-areia']){
    const station=tourStations.find(s=>s.id===id);
    const probe=new PerspectiveCamera();
    for(let i=0;i<180;i++){
      station.pose(probe,i/10,0);
      const {x,y,z}=probe.position;
      assert(y<-.5&&y>bedHeight(x,z)+1.5);
    }
  }
  const scene=new Scene(),camera=new PerspectiveCamera();
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  const crossing=tourStations.find(s=>s.id==='travessia-plataforma');
  const regions=new Set();
  for(let i=0;i<=256;i++){
    crossing.pose(camera,i/4,0);
    const {x,y,z}=camera.position;
    assert(y<-.5 && y>bedHeight(x,z)+2);
    regions.add(oceanHabitat(x,z).kind);
    if(i%8===0){
      for(let n=0;n<9;n++)bed.update(camera,true,i/4);
      assert(bed.chunks.size<=9);
      assert(Math.abs(bed.relief.groundAt(x,z)-bedHeight(x,z))<1e-5);
    }
  }
  for(const region of ['sand','meadow','reef'])assert(regions.has(region),region);
  const tour=tourStations.find(s=>s.id==='oceano-integrado');
  const kinds=new Set();
  let hits=0;
  for(let i=0;i<=840;i++){
    tour.pose(camera,i/10,0);
    const p=camera.position,q=p.clone();
    const eco=oceanHabitat(p.x,p.z);
    kinds.add(eco.kind);
    assert(p.y>bedHeight(p.x,p.z)+.5 && p.y<-.5);
    const density=schoolDensity(eco.weights);
    assert(density>=3 && density<=28);
    if(i%4===0 || !i){
      for(let n=0;n<(i?1:10);n++)bed.update(camera,true,i/10);
      assert(bed.chunks.size<=9);
      for(const [dx,dz] of [[.33,.71],[-2.63,1.23],[.9,.09],[93,-67]]){
        const x=p.x+dx,z=p.z+dz;
        assert(Math.abs(bed.relief.groundAt(x,z)-bedHeight(x,z))<.00001);
      }
      for(const batch of bed.life.batches.values())assert(batch.count<=batch.instanceMatrix.count);
    }
    bed.relief.resolve(q,.3);
    if(p.distanceTo(q)>.001){
      if(hits===0)console.log('first contact',i/10,p.toArray(),q.toArray());
      hits++;
    }
  }
  assert.equal(hits,0);
  assert.deepEqual([...kinds],['sand','meadow','reef','granite']);
  const eco=oceanHabitat(-272,84);
  const mix=new Set(Array.from({length:100},(_,i)=>habitatAtRoll(eco,(i+.5)/100)));
  assert(mix.has('reef') && mix.has('meadow'));
  // Adjacent observers must agree on schools throughout the streamed ocean.
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const fauna=new Set();
    for(let i=0;i<20;i++){
      const cx=sx*(19+i*3),cz=sz*(31+i);
      const schools=MarineLife.collect(cx,cz);
      const neighbours=MarineLife.collect(cx+1,cz);
      for(const school of schools){
        if(Math.abs(school.x-(cx+1)*14)>12 || Math.abs(school.z-cz*14)>12)continue;
        fauna.add(school.model);
        const same=neighbours.find(s=>s.x===school.x && s.z===school.z && s.phase===school.phase);
        assert.deepEqual(same,school);
        assert(bed.life.batches.has(school.model));
      }
    }
    assert(fauna.size>=4);
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;});
