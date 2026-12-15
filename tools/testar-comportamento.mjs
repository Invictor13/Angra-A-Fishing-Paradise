import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera} from 'three';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {centerAt} from '../src/world/marine-life.js';
import {tourStations} from '../src/core/auto-tour.js';
import {diveResolution} from '../src/core/view.js';

async function test(){
  const quality=diveResolution();
  for(let i=0;i<40;i++)assert.equal(quality(true,.05),1);
  for(let i=0;i<200;i++)quality(true,.05);
  assert.equal(quality(true,0),.84);
  for(let i=0;i<850;i++)quality(true,1/60);
  assert.equal(quality(true,0),1);
  for(let i=0;i<70;i++)quality(true,.05);
  assert.equal(quality(false,0),1);
  const scene=new Scene(),camera=new PerspectiveCamera();
  const sea={seaLevel:0,uniforms:{immersed:{value:1},daylight:{value:1},twilight:{value:0}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  const tour=tourStations.find(s=>s.id==='vida-recife');
  tour.pose(camera,0,0);
  for(let i=0;i<10;i++)bed.update(camera,true,i/30);
  const school=bed.life.schools.find(s=>s.food>.7 && Math.hypot(s.x+269.65,s.z-79.88)<.1);
  assert(school);
  const day=centerAt(school,3,1),night=centerAt(school,3,0);
  assert(day.feed>.7 && !night.feed && !day.rest && night.rest>0);
  assert(day.y<school.y);
  const wild=bed.wildlife;
  const states=new Set();
  const samples=[];
  for(let i=0;i<960;i++){
    const t=i/30;
    tour.pose(camera,t,0);
    const q=camera.position.clone();
    bed.relief.resolve(q,.3);
    assert(q.distanceTo(camera.position)<.001);
    const start=performance.now();
    bed.update(camera,true,t);
    if(i>=60)samples.push(performance.now()-start);
    states.add(wild.hunt);
    assert(bed.chunks.size<=9);
    for(const batch of bed.life.batches.values()){
      assert(batch.count<=batch.instanceMatrix.count);
      if(batch.count)assert(Number.isFinite(batch.boundingSphere.radius));
    }
  }
  samples.sort((a,b)=>a-b);
  console.log('Seabed simulation ms (median, p95)',samples[450],samples[855]);
  console.log('hunt',...states);
  for(const state of ['stalk','charge','recover'])assert(states.has(state));
  function firstAttack(daylight,twilight){
    wild.update(camera,0,0,[]);
    for(let i=0;i<480;i++){
      wild.update(camera,i/30,0,[school],daylight,twilight);
      if(wild.hunt==='charge')return i/30;
    }
    throw Error('no attack');
  }
  const dusk=firstAttack(.5,1),noon=firstAttack(1,0),dark=firstAttack(0,0);
  console.log('attack seconds',dusk,noon,dark);
  assert(dusk<noon && noon<dark);
  const {x,z,bottom:y}=school;
  const key=x+','+z+',2';
  for(const group of bed.chunks.values())group.userData.sites=[];
  bed.chunks.values().next().value.userData.sites.push({x,z,y,type:2,phase:0});
  const visitor={...school,x:x+3,phase:Math.PI/2,y:y+.5,food:1};
  const range=()=>{
    const fish=wild.previous.get(key);
    return Math.hypot(fish.x-x,fish.z-z);
  };
  wild.update(camera,0,0,[visitor]);
  assert(range()>1.5 && range()<2.16);
  for(let i=1;i<=90;i++)wild.update(camera,i/30,0,[]);
  assert(range()<.8);
}
test().catch(e=>{console.error(e);process.exitCode=1;});
