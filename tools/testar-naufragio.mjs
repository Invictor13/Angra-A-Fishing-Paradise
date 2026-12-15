import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Vector3} from 'three';
import {WorldCollision} from '../src/world/collision.js';
import {Player} from '../src/player/player.js';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {diveSite,exitTunnel} from '../src/world/seabed-field.js';
import {wreckPassage} from '../src/core/sand-review.js';

async function test(){
  const scene=new Scene(),camera=new PerspectiveCamera();
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  const {x,y,z}=diveSite(1,2);
  camera.position.set(x,y+1.5,z);
  for(let i=0;i<10;i++)bed.update(camera,true,i*.04);
  const tile=bed.chunks.get('1,2');
  assert.equal(tile.getObjectByName('Gorgônias do casco').count,5);
  assert.equal(tile.getObjectByName('Esponjas do casco').count,40);
  assert(bed.life.schools.some(s=>s.wreck && s.x===x && s.z===z));
  const origin=new Vector3(x,y,z);
  for(let i=0;i<=960;i++){
    const p=wreckPassage.getPointAt(i/960).add(origin),q=p.clone();
    bed.relief.resolve(q,.30);
    assert(q.distanceTo(p)<.001,'Blocked route '+i+' '+p.sub(origin).toArray());
  }
  const collision=new WorldCollision([]);
  collision.reefRelief=bed.relief;
  for(const [u,v] of [[0,2],[1.15,2.5],[-1.1,-2.5],[.98,-1.5],[-1,1.5]]){
    const player=new Player(camera,collision,origin.clone(),0);
    player.swimming=true;
    player.eye.set(x+u,y+1.34,z+v);
    for(let n=0;n<1800 && player.eye.y<-.05;n++){
      const input={forward:0,strafe:0,vertical:1,sprint:true};
      exitTunnel(player.eye,player.yaw,0,input);
      player.move(1/120,input,0);
    }
    assert(player.eye.y>=-.05,'Blocked ascent '+u+','+v+' '+player.eye.toArray());
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;});
