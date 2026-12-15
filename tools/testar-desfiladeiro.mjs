import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Vector3,Raycaster} from 'three';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {gorgeSite,bedHeight,offshoreSite} from '../src/world/seabed-field.js';

async function test(){
  const {x,z}=gorgeSite;
  assert.equal(offshoreSite(x,z),gorgeSite);
  const scene=new Scene(),camera=new PerspectiveCamera(75,1.78,.03,500);
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  camera.position.set(x,-9,z+8);
  for(let i=0;i<10;i++)bed.update(camera,true,i*.05);
  const group=bed.gorge.group;
  group.updateWorldMatrix(true,true);
  const wall=group.children[0];
  assert(group.children[1].count>3 && group.children[2].count>10);
  assert(wall.geometry.attributes.position.array.every(Number.isFinite));
  for(let i=0;i<=360;i++){
    const t=i*Math.PI/180;
    const eye=new Vector3(x+1.5*Math.sin(t),-9.4+1.6*Math.cos(t),z+11*Math.cos(t));
    assert(eye.y-bedHeight(eye.x,eye.z)>20);
    const check=eye.clone();
    bed.relief.resolve(check,.34);
    assert(check.distanceTo(eye)<.0001);
  }
  for(const side of [-1,1]){
    const hit=new Raycaster(new Vector3(x,-9,z+3),new Vector3(side,0,0)).intersectObject(wall)[0];
    assert(hit && hit.distance>3);
    const eye=hit.point.clone().addScaledVector(hit.face.normal,.08);
    bed.relief.resolve(eye,.32);
    assert(eye.distanceTo(hit.point)>.25);
  }
  const fish=bed.life.batches.get('Fauna_Prata');
  assert(group.children[3].count>800);
  const p=new Vector3();
  let span=0;
  for(let frame=0;frame<=200;frame++){
    bed.update(camera,true,.5+frame*.1);
    assert(fish.count>=60);
    let front=-Infinity,back=Infinity;
    for(let i=0;i<fish.count;i++){
      p.fromArray(fish.instanceMatrix.array,i*16+12);
      assert(Math.abs(p.x-x)<3.6 && Number.isFinite(p.y));
      front=Math.max(front,p.z);
      back=Math.min(back,p.z);
    }
    span=Math.max(span,front-back);
  }
  assert(span>8);
  camera.position.set(0,-3,54);
  bed.update(camera,true,2);
  assert(!group.parent.parent);
  camera.position.set(x,-9,z);
  bed.update(camera,true,3);
  assert(group.parent.parent===bed.group);
}
test().catch(error=>{console.error(error);process.exitCode=1;});

