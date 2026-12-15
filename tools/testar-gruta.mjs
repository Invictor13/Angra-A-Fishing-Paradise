import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Vector3} from 'three';
import {WorldCollision} from '../src/world/collision.js';
import {Player} from '../src/player/player.js';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {bedHeight,diveSite,exitTunnel} from '../src/world/seabed-field.js';
import {tourStations} from '../src/core/auto-tour.js';

async function test(){
  const scene=new Scene(),camera=new PerspectiveCamera();
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  const {x,y,z}=diveSite(2,1);
  const origin=new Vector3(x,y,z);
  const tour=tourStations.find(station=>station.id==='gruta');
  camera.position.set(x,y+1.9,z);
  for(let i=0;i<10;i++)bed.update(camera,true,i*.04);
  const school=bed.life.schools.find(s=>s.cave && s.x===x && s.z===z);
  assert(school);
  function meanOffset(distance,time){
    camera.position.set(x,y+1.9,z+distance);
    bed.life.update(camera,time,0);
    const prefix=[x,z,school.phase,''].join(',');
    const fish=[...bed.life.last].filter(([id])=>id.startsWith(prefix));
    assert(fish.length>0);
    return fish.reduce((sum,[,p])=>{
      assert(p.y>bedHeight(p.x,p.z) && p.y<0);
      return sum+Math.abs(p.x-x);
    },0)/fish.length;
  }
  assert(meanOffset(0,2)>meanOffset(8,4)+.45,'school should retreat into side ledges');
  for(let i=0;i<=1320;i++){
    tour.pose(camera,i/30,0);
    const p=camera.position,q=p.clone();
    assert(p.y>bedHeight(p.x,p.z)+.35,'seabed at '+i);
    bed.relief.resolve(q,.30);
    assert(q.distanceTo(p)<.001,'blocked at '+i+' '+p.clone().sub(origin).toArray());
  }
  const collision=new WorldCollision([]);
  collision.reefRelief=bed.relief;
  for(const [u,v,h] of [[0,0,1.85],[2.53,1.35,1.74],[-2.53,-1.35,1.74],[0,5,2],[0,-5,2],[.27,1.32,4.25]]){
    const player=new Player(camera,collision,origin.clone(),0);
    player.swimming=true;
    player.eye.set(x+u,y+h,z+v);
    for(let n=0;n<1800 && player.eye.y<-.05;n++){
      const input={forward:0,strafe:0,vertical:1,sprint:true};
      exitTunnel(player.eye,player.yaw,0,input);
      player.move(1/120,input,0);
    }
    assert(player.eye.y>=-.05,'blocked ascent '+[u,v,h]+' '+player.eye.toArray());
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;});
