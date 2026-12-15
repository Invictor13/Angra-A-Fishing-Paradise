import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Matrix4} from 'three';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {bedHeight,diveSite} from '../src/world/seabed-field.js';
import {tourStations} from '../src/core/auto-tour.js';

async function test(){
  const scene=new Scene(),camera=new PerspectiveCamera();
  const time={value:0};
  const sea={seaLevel:0,uniforms:{time,immersed:{value:1}}};
  const water=new Underwater(scene,sea);
  const bed=new ProceduralSeabed(scene,water);
  await bed.prepare();
  const {x,y,z,kind}=diveSite(-3,3);
  camera.position.set(x,y+2,z);
  for(let i=0;i<10;i++)bed.update(camera,true,i*.04);
  const group=bed.chunks.get('-3,3');
  const patch=group.getObjectByName(kind);
  assert.equal(patch.count,64);
  assert.equal(group.getObjectByName('Bioluminescent halos').count,64);
  const m=new Matrix4();
  for(const [name,count] of [['Medusas luminosas',7],['Ctenóforos',24]]){
    const batch=group.getObjectByName(name);
    assert.equal(batch.count,count);
    const first=batch.instanceMatrix.array.slice();
    bed.update(camera,true,count);
    assert.notDeepEqual(batch.instanceMatrix.array,first,'drift while diver is still');
    for(let i=0;i<count;i++){
      batch.getMatrixAt(i,m);
      assert(m.elements.every(Number.isFinite));
      const [u,h,v]=m.elements.slice(12,15);
      assert(h>bedHeight(x+u-16,z+v-16)+.4);
    }
  }
  for(let i=0;i<patch.count;i++){
    patch.getMatrixAt(i,m);
    const [u,h,v]=m.elements.slice(12,15);
    assert(Math.abs(h+.04-bedHeight(x+u-16,z+v-16))<.001);
    assert(Math.abs(v-16-.84*Math.sin((u-16)*.48))>1.85);
  }
  const plankton=water.plankton;
  function tick(dx){
    camera.position.x+=dx;
    time.value+=1/60;
    plankton.update(camera);
    return plankton.wake.value.w;
  }
  assert.equal(tick(0),0);
  assert.equal(plankton.points.geometry.drawRange.count,2600);
  for(let i=0;i<30;i++)tick(.03);
  assert(tick(.03)>.95);
  assert(tick(0)>.8);
  for(let i=0;i<180;i++)tick(0);
  assert(tick(0)<.01);
  tick(.03);
  assert.equal(tick(5),0);
  assert.equal(tick(24),0);
  assert.equal(plankton.points.geometry.drawRange.count,850);
  const tour=tourStations.find(s=>s.id==='jardim-luz');
  assert.equal(tour.hour,22.5);
  for(let i=0;i<=1440;i++){
    tour.pose(camera,i/30,.3);
    const p=camera.position;
    assert(p.y>bedHeight(p.x,p.z)+1.3);
    assert(camera.quaternion.toArray().every(Number.isFinite));
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;});
