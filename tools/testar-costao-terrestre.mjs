import assert from 'node:assert/strict';
import {MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {sculptShore,limestoneColonies,ShoreWetness} from '../src/world/bonfim-shore.js';
import {IslandCollision} from '../src/world/collision.js';
import {islandScale} from '../src/world/seabed-field.js';
import island from '../modelos/Ambientes/igreja-bonfim/igreja-bonfim-modulo.glb';

async function test(){
  const loader=new GLTFLoader();
  loader.register(parser=>({name:'ShoreGeometry',loadMaterial:i=>
    Promise.resolve(new MeshStandardMaterial({name:parser.json.materials[i].name}))}));
  const model=(await loader.parseAsync(island.buffer,'')).scene;
  model.scale.setScalar(islandScale);
  model.updateMatrixWorld(true);
  const rock=sculptShore(model);
  assert(rock);
  const {position,normal}=rock.geometry.attributes;
  assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite));
  assert(rock.geometry.index.count>100000);
  const ray=new Raycaster();
  for(let z=-3.7;z<9.4;z+=.1){
    ray.set(new Vector3(9,1.66,z),new Vector3(-1,0,0));
    assert(ray.intersectObject(rock,false)[0]?.point.x>=4,'Granite missing at z='+z);
  }
  for(let i=0;i<7;i++){
    ray.set(new Vector3(4.04+.28*i,3,-5.14-.21*i),new Vector3(0,-1,0));
    assert((ray.intersectObject(rock,false)[0]?.point.y??-1)<1.53-.208*i,'Blocked step '+i);
  }
  const collision=new IslandCollision(model);
  const colonies=limestoneColonies(model,0);
  const total=colonies.count;
  assert(total>0&&total<=5200);
  colonies.selectNear(new Vector3(500,0,0));
  assert.equal(colonies.count,0);
  colonies.selectNear(new Vector3(-3,1,25));
  assert(colonies.count>0&&colonies.count<total);
  assert(colonies.instanceMatrix.array.every(Number.isFinite));
  const p=new Vector3();
  let matches=0;
  for(let i=0;i<position.count;i+=19){
    p.fromBufferAttribute(position,i).applyMatrix4(rock.matrixWorld);
    if(normal.getY(i)<.8||p.y<.3)continue;
    const height=collision.ground(p,.25,.26);
    if(height!==null&&Math.abs(height-p.y)<.002)matches++;
  }
  assert(matches>30);
  console.log({vertices:position.count,colonies:colonies.count,matches});
  const wet=new ShoreWetness(),ocean={time:0,seaLevel:1,surface:()=>1.68};
  p.set(2,2,12);
  for(let i=0;i<8;i++)wet.update(ocean,p);
  assert(wet.high.every(h=>h>.67));
  ocean.surface=()=>1;
  ocean.time=2;
  for(let i=0;i<8;i++)wet.update(ocean,p);
  assert(wet.high.every(h=>h>.58&&h<.61));
  ocean.time=20;
  for(let i=0;i<8;i++)wet.update(ocean,p);
  assert(wet.high.every(h=>h===0));
}
test().catch(err=>{console.error(err);process.exitCode=1;});
