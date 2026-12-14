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
 const wraps=gear.bendMeshes.filter(({rest})=>rest[1]>1.5);
 assert(wraps.length>1,'As amarrações precisam acompanhar a haste');
 gear.bend(.25,.4);
 for(const {position,rest} of wraps)assert(position.getZ(0)<rest[2]);
 gear.bend(0,0);
 const practice=new FishingSession(()=>.1);
 practice.begin(cast);
 const step=(input={},look={})=>{
   ocean.time+=1/60;
   practice.update(1/60,input,()=>cast,()=>true,look);
   gear.update(1/60,practice,ocean,true);
 };
 while(practice.state==='casting')step();
 assert.equal(practice.state,'waiting');
 practice.waitForBite=Infinity;
 assert.equal(practice.caught,0);
 step({}, {yaw:.35,pitch:.54});
 const initialSide=practice.lure.side;
 for(let i=0;i<150;i++)step();
 assert(practice.lure.side>initialSide+.4 && practice.lure.depth>.65);
 step({pressed:true},{pitch:-.65});
 const clickStart=practice.distance;
 for(let i=0;i<24;i++)step();
 assert(practice.distance<clickStart && practice.distance>cast.reach);
 for(let i=0;i<1200 && practice.controlsRod;i++)step({held:true});
 assert.equal(practice.state,'retrieved');
 assert.equal(practice.distance,cast.reach);
 console.log('Isca livre: deslize, afundamento, clique e recolhimento completo OK');
 practice.begin(cast);
 step({cancel:true,held:true});
 assert.equal(practice.state,'cancelled');
 assert(!practice.controlsRod && !gear.line.visible);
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
  assert(!gear.fish.visible);
  while(s.state==='waiting')tick();
  assert(gear.fish.visible && gear.fishModels.get(fish.id).visible);
  assert.equal(s.state,'bite');
  tick({pressed:true});
  let seconds=0, jumped=false;
  for(let j=0;j<2400 && s.state==='hooked';j++){
    seconds+=1/30;
    const lift=s.tension<.38?1:s.tension>.63?-1:0;
    tick({held:s.tension<.61},{yaw:(-s.direction-s.rod.side)/3.2,pitch:(s.rod.lift-lift)/3.2});
    jumped ||= s.jump > .16 && gear.fish.position.y > 0;
  }
  assert(jumped, "O peixe deve saltar durante a briga");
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
     s.update(1/60,{pressed:s.state==='bite',held:s.state!=='waiting'},()=>cast,()=>true);
   }
   assert.equal(s.state,'broken');
   s.begin(cast);
   while(s.state==='casting')s.update(1/60,{},()=>cast,()=>true);
   s.update(1/60,{pressed:true,held:true},()=>cast,()=>true,{yaw:.19});
   assert(s.controlsRod && s.rod.side>0 && s.distance<cast.distance);
   // A fish can bite during retrieval. This case isolates a free lure.
   s.interest = 1;
   s.waitForBite = Infinity;
   for(let i=0;i<1800 && s.controlsRod;i++)s.update(1/60,{held:true},()=>cast,()=>true);
   assert.equal(s.state,'retrieved');
   assert.equal(s.distance,cast.reach);
 }
 console.log('4 combinaÃ§Ãµes testadas');
}
test();
