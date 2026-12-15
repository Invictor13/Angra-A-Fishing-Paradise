import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene} from 'three';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {surfaceViews,passage} from '../src/world/encounters.js';
import {Wake} from '../src/world/wake.js';
import {surfacing} from '../src/world/dolphin-surface.js';

async function test(){
  const ocean={seaLevel:.8,time:0,wake:new Wake(),surface:()=>1.03,uniforms:{immersed:{value:0}}};
  const bed=new ProceduralSeabed(new Scene(),new Underwater(new Scene(),ocean));
  await bed.prepare();
  const cam=new PerspectiveCamera(),e=bed.encounters;
  const apex=surfacing(5.4,0,-3,0);
  assert(apex.jump && apex.y>1.5);
  assert(surfacing(5,0,-3,0).pitch<0 && surfacing(5.8,0,-3,0).pitch>0);
  assert(!surfacing(17.4,0,-3,0).jump);
  for(const dive of [false,true]){
    ocean.uniforms.immersed.value=Number(dive);
    const view=surfaceViews[Number(dive)];
    let air=false,spray=false,bubbles=false;
    for(let frame=0;frame<300;frame++){
      const t=frame/30;
      ocean.time+=1/30;
      view.pose(cam,t,ocean.seaLevel);
      bed.update(cam,dive,ocean.time);
      assert.equal(bed.group.visible,dive);
      assert.equal(e.batches.dolphin.count,5);
      if(!dive)assert.equal(bed.chunks.size,0);
      for(const m of e.batches.dolphin.levels){
        for(let j=0;j<m.count;j++){
          const y=m.instanceMatrix.array[j*16+13];
          assert(Number.isFinite(y));
          if(y>2.6)air=true;
        }
      }
      const [drops,foam]=e.surface.layers;
      spray||=drops.points.visible;
      bubbles||=foam.points.visible;
      for(const l of e.surface.layers)assert(l.geometry.drawRange.count<=l.n);
    }
    assert(air&&spray&&bubbles);
    assert(ocean.wake.events.some(v=>v.w>.3));
  }
  cam.userData.encounter=null;
  const p=passage('dolphin',0,272,5.4);
  cam.position.set(p.x,2.7,p.z+6);
  bed.update(cam,false,5.4);
  assert(e.batches.dolphin.count>0);
  cam.position.set(0,2,0);
  bed.update(cam,false,9);
  assert(e.surface.layers.every(l=>!l.points.visible));
}
test().catch(e=>{console.error(e);process.exitCode=1;});
