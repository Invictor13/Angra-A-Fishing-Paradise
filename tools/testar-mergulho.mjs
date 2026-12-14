import assert from 'node:assert/strict';
import { Dive } from '../src/player/dive.js';
const classList={toggle(){},remove(){}};
const meter={classList,parentElement:{classList},style:{setProperty(){}},setAttribute(){},querySelector(){return this;}};
const dive=new Dive(meter);
const move={vertical:0,sprint:false};
let alerts=0, breaths=0;
for(let i=0;i<9001;i++){
  dive.update(1/60,10,move,0,i===1);
  if(dive.warning)alerts++;
  if(dive.exhale)breaths++;
  if(i===4499)assert(Math.abs(dive.air-.5)<.001);
}
assert.equal(alerts,2);
assert(breaths>40 && breaths<60);
assert(dive.lamp && dive.rescue && move.vertical===1 && !meter.hidden);
for(let i=0;i<601;i++)dive.update(1/60,-.1,move,0,false);
assert(meter.hidden && !dive.rescue && dive.air===1);
dive.reset();
assert(!dive.lamp);
for(let i=0;i<5500;i++)dive.update(1/60,5,{vertical:-1,sprint:true},3,false);
assert(dive.rescue);
console.log({alerts,breaths});
