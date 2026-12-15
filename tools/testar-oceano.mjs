import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera} from 'three';
import {Underwater} from '../src/world/underwater.js';
import {ProceduralSeabed} from '../src/world/procedural-seabed.js';
import {bedHeight,oceanHabitat,offshoreSite} from '../src/world/seabed-field.js';
import {oceanSamples} from '../src/core/sand-review.js';

async function test(){
  const scene=new Scene(),camera=new PerspectiveCamera(75,1.78,.03,500);
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  for(const [x,z] of [[0,55],[44,-15],[34,-35],[-36,54],[-144,16],[144,16]])
    assert.equal(oceanHabitat(x,z),null);
  const found=new Set();
  for(let x=-630;x<=630;x+=11)for(let z=-630;z<=630;z+=11){
    const eco=oceanHabitat(x,z);
    if(!eco)continue;
    found.add(eco.kind);
    assert(Math.abs(Object.values(eco.weights).reduce((s,w)=>s+w,0)-1)<1e-6);
    assert(eco.depth>0);
    if(eco.depth>14)assert.equal(eco.weights.meadow,0);
    if(eco.depth>28)assert.equal(eco.weights.reef,0);
  }
  assert.equal(found.size,6);
  const kinds=['sand','meadow','reef','granite','deep','gorge'];
  function check(i){
    const [x,z,h]=oceanSamples[i];
    const eco=oceanHabitat(x,z);
    assert.equal(eco.kind,kinds[i]);
    assert(offshoreSite(x,z).name.startsWith(eco.biome.name));
    const y=bedHeight(x,z)+h;
    assert(y>bedHeight(x,z+4.5)+.3 && y<0);
    camera.position.set(x,y,z+4.5);
    for(let frame=0;frame<10;frame++)bed.update(camera,true,frame*.05);
    assert.equal(bed.chunks.size,9);
    const counts={};
    for(const tile of bed.chunks.values()){
      for(const mesh of tile.children){
        const data=mesh.userData.original?.matrices;
        if(!data)continue;
        for(let k=0;k<data.length;k+=16){
          if(Math.hypot(data[k+12]+tile.position.x-x,data[k+14]+tile.position.z-z)>6)continue;
          counts[mesh.name]=(counts[mesh.name]??0)+1;
        }
      }
    }
    console.log(eco.kind,counts);
    if(i===0)assert.equal(Object.keys(counts).length,0);
    if(i===1)assert(counts.Alga_Oceano>40);
    if(i===2)assert(Object.keys(counts).some(n=>n.startsWith('Coral_')));
    if(i===3)assert(Object.keys(counts).some(n=>n.startsWith('Rocha_')));
    return counts;
  }
  const samples=kinds.map((_,i)=>check(i));
  assert.deepEqual(check(1),samples[1]);
}
test().catch(error=>{console.error(error);process.exitCode=1;});

