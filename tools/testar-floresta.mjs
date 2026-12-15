import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Matrix4} from 'three';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {bedHeight,diveSite,kelpAxis} from '../src/world/seabed-field.js';
import {tourStations} from '../src/core/auto-tour.js';

async function test(){
  const scene=new Scene(),camera=new PerspectiveCamera();
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  const site=diveSite(1,1);
  camera.position.set(site.x,site.y+4,site.z);
  for(let i=0;i<10;i++)bed.update(camera,true,i*.04);
  const forest=scene.getObjectByName(site.kind);
  assert(forest?.isInstancedMesh && forest.count===72);
  assert(Number.isFinite(forest.boundingSphere.radius));
  const {blade,position}=forest.geometry.attributes;
  assert.equal(blade.count,position.count);
  assert.equal(blade.count,48*32);
  const indices=forest.geometry.index.array;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i];
    for(const b of [indices[i+1],indices[i+2]]){
      assert.equal(blade.getZ(a),blade.getZ(b),'triangle spans two blades');
      assert.equal(blade.getY(a)<0,blade.getY(b)<0,'stem and leaf UVs mixed');
    }
  }
  assert(bed.life.schools.some(s=>s.forest?.id===site.id));
  const matrix=new Matrix4();
  for(let i=0;i<forest.count;i++){
    forest.getMatrixAt(i,matrix);
    const [x,y,z]=matrix.elements.slice(12,15);
    assert(Math.abs(x-16-kelpAxis(z-16))>=3.1);
    assert(Math.abs(y+.11-bedHeight(32+x,32+z))<.001);
    assert(y+forest.geometry.boundingBox.max.y*matrix.elements[5]<-.8);
  }
  const tour=tourStations.find(s=>s.id==='kelp');
  for(let i=0;i<=1440;i++){
    tour.pose(camera,i/30,.35);
    const {x,y,z}=camera.position;
    assert(y<0 && y>bedHeight(x,z)+2.5);
    assert(Math.abs(x-site.x-kelpAxis(z-site.z))<.001);
    assert(camera.quaternion.toArray().every(Number.isFinite));
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;});
