import assert from 'node:assert/strict';
import { Scene,PerspectiveCamera,Vector3 } from 'three';
import { FishingSession } from '../src/fishing/session.js';
import { loadFishingGear } from '../src/fishing/gear.js';
import { rig, baits } from '../src/fishing/tackle.js';
import { chooseSpecies,species } from '../src/fishing/species.js';

async function test(){
 const scene=new Scene(), camera=new PerspectiveCamera();
 const gear=await loadFishingGear(scene,camera);
 assert.equal(gear.fishModels.size,7);
 const ocean={time:0,surface:()=>0,wake:{emit(){}}};
 const weather={daylight:.2,twilight:.9,rain:.72};
 const cast={origin:new Vector3(),direction:new Vector3(0,0,-1),landing:new Vector3(0,0,-8),distance:8,reach:1.55,weather,habitat:{name:'Recife'}};
 const odds=(id,bait,w)=>Array.from({length:5000},(_,i)=>chooseSpecies(()=>(i+.5)/5000,true,null,baits[bait],w).id).filter(f=>f===id).length;
 assert(odds('Fantasma',3,weather)>odds('Fantasma',3,{daylight:1}));
 assert(odds('DouradoMar',2,{daylight:1})>odds('DouradoMar',0,{daylight:1}));
 const results=new Set();
 for(let i=0;i<120;i++){
  let roll=(i+.5)/120;
  const s=new FishingSession(()=>{const v=roll;roll=.12;return v;});
  s.rig=rig({bait:3,line:1,reel:1});
  s.begin(cast);
  const tick=(input={},movement={})=>{
    ocean.time+=1/30;
    s.update(1/30,input,()=>cast,()=>true,movement);
    gear.update(1/30,s,ocean,true);
  };
  while(s.state==='casting')tick();
  const fish=s.fish;
  if(results.has(fish.id))continue;
  assert(gear.fish.visible && gear.fishModels.get(fish.id).visible);
  while(s.state==='waiting')tick();
  assert.equal(s.state,'bite');
  tick({pressed:true});
  let seconds=0;
  for(let j=0;j<2400 && s.state==='hooked';j++){
    seconds+=1/30;
    tick({held:s.tension<.61},{strafe:-s.direction,forward:s.tension<.38?1:s.tension>.63?-1:0});
  }
  console.log(fish.name,s.state,seconds.toFixed(1));
  assert.equal(s.state,'landed');
  assert.equal(s.fish,fish);
  results.add(fish.id);
 }
 assert.equal(results.size,species.length);
 for(let line=0;line<2;line++)for(let reel=0;reel<2;reel++){
   const s=new FishingSession(()=>.1);
   s.rig=rig({line,reel});
   s.begin(cast);
   for(let i=0;i<600 && s.controlsRod;i++){
     s.update(1/60,{pressed:s.state==='bite',held:true},()=>cast,()=>true);
   }
   assert.equal(s.state,'broken');
   s.begin(cast);
   s.update(1/60,{cancel:true},()=>cast,()=>true);
   assert(!s.controlsRod);
 }
 console.log('4 combinações testadas');
}
test();
