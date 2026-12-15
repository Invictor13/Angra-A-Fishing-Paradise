import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera } from 'three';
import { Underwater } from '../src/world/underwater.js';
import { ProceduralSeabed } from '../src/world/procedural-seabed.js';
import { slopeSite, slopeCover, bedHeight, offshoreSite } from '../src/world/seabed-field.js';

async function test(){
  const {x,z}=slopeSite;
  assert.equal(offshoreSite(x,z),slopeSite);
  assert.equal(slopeCover(0,54),0);
  assert(Math.abs(bedHeight(x,z)+34)<.2);
  assert(bedHeight(x+9,z)<bedHeight(x,z)-4);
  const scene=new Scene(),camera=new PerspectiveCamera(75,1.78,.03,500);
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  function visit(u){
    camera.position.set(u,bedHeight(u,z)+1.5,z);
    for(let i=0;i<10;i++)bed.update(camera,true,i*.05);
  }
  visit(x);
  const life=bed.benthos;
  const shadow=bed.underwater.slopeShade.value;
  const sample=(u,v)=>shadow.image.data[Math.floor((v+8)*64)*1024+Math.floor((u+8)*64)];
  assert(sample(-.48,1.5)>140);
  assert(sample(-1.53,1.14)>140);
  assert.equal(sample(6,0),0);
  assert(life.geometry.attributes.position.array.every(Number.isFinite));
  assert(bed.wildlife.previous.has('garoupa-talude'));
  assert(life.parent.parent===bed.group);
  visit(0);
  assert(!life.parent.parent);
  visit(x);
  assert.equal(bed.benthos,life);
  assert.equal(bed.underwater.slopeShade.value,shadow);
  assert(life.parent.parent===bed.group);
}
test().catch(error=>{console.error(error);process.exitCode=1;});

