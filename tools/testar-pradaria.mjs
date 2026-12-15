import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera, Matrix4 } from 'three';
import { Underwater } from '../src/world/underwater.js';
import { ProceduralSeabed } from '../src/world/procedural-seabed.js';
import { meadowAxis, meadowDensity, bedHeight } from '../src/world/seabed-field.js';

async function test(){
  const scene=new Scene(), camera=new PerspectiveCamera(75,1.78,.03,500);
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  for(const name of ['tartaruga-verde','arraia']){
    const geo=bed.templates.get(name).geometry;
    for(const attr of ['position','normal','color'])assert(geo.attributes[attr].array.every(Number.isFinite),name);
    geo.computeBoundingBox();
    const {min,max}=geo.boundingBox;
    assert(Math.abs(max.x+min.x)<.005 && max.x>.7,name);
    assert(name==='arraia'?min.z < -1.4:max.z>.7,name);
  }
  for(let z=44;z<=64;z+=.25){
    assert.equal(meadowDensity(meadowAxis(z),z),0);
    assert.equal(meadowDensity(0,z),0);
    assert(bedHeight(meadowAxis(z),z)<-3);
  }
  camera.position.set(-35.2,-2.72,60);
  camera.lookAt(-35,-3,54);
  for(let i=0;i<10;i++)bed.update(camera,true,i*.05);
  for(const key of ['tartaruga-pradaria','arraia-pradaria'])assert(bed.wildlife.previous.has(key),key);
  const {tiles,group}=bed.meadow;
  assert(group.visible && tiles.some(t=>t.meshes[1].visible));
  assert(tiles.some(t=>t.meshes[0].visible&&!t.meshes[1].visible));
  const shade=bed.meadow.underwater.rootShade.value.image;
  const shadowAt=(x,z)=>shade.data[Math.floor((z-32)*12.5)*shade.width+Math.floor((x+52)*12.5)];
  for(let z=44;z<=64;z++)assert.equal(shadowAt(meadowAxis(z),z),0);
  const matrix=new Matrix4();
  for(const {meshes:[base,detail]} of tiles){
    assert.equal(base.count,detail.count);
    for(let i=0;i<base.count;i++){
      base.getMatrixAt(i,matrix);
      const [x,y,z]=matrix.elements.slice(12);
      assert(meadowDensity(x,z)>0);
      assert(shadowAt(x,z)>0);
      assert(Math.abs(y+.04-bedHeight(x,z))<.001);
    }
  }
  camera.position.set(80,-2,60);
  bed.meadow.update(camera);
  assert(!group.visible);
}
test().catch(error=>{console.error(error);process.exitCode=1;});

