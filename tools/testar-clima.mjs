import assert from 'node:assert/strict';
import {DirectionalLight,HemisphereLight} from 'three';
import {Weather,climates} from '../src/world/weather.js';
import {waveHeight} from '../src/world/waves.js';
const w=new Weather({shadowMap:{}},{sun:new DirectionalLight(),ambient:new HemisphereLight()});
w.setHour(23.95,false);
w.advance(2);
assert(Math.abs(w.hour-.05)<1e-6);
w.setHour(17.5,true);
w.advance(120);
assert.equal(w.hour,17.5);
for(const name of Object.keys(climates)){
  w.climate=name;
  for(const sea of [-1,0,.35,.68,1]){
    w.sea=sea;
    w.update();
    assert.equal(w.current,name);
    assert.equal(w.uniforms.seaState.value,sea<0?climates[name][2]:sea);
    assert.equal(w.uniforms.rain.value,climates[name][1]);
  }
}
w.testing=true;
w.update();
assert.equal(w.current,'Brisa');
w.testing=false;
w.update();
assert.equal(w.current,'Temporal');
w.climate='Auto';w.sea=-1;w.seed=27;
const seen=new Set();
for(let i=0;i<4000;i++){w.advance(1);seen.add(w.current);}
assert.equal(seen.size,8);
for(const state of [0,.35,.68,1]){
 let sum=0;
 for(let t=0;t<3000;t++)sum+=waveHeight(23,48,t/10,state)**2;
 console.log(state,Math.sqrt(sum/3000));
}
console.log('40 combinações, meia-noite e horário fixo OK');

const storm=new Weather({shadowMap:{}},{sun:new DirectionalLight(),ambient:new HemisphereLight()});
storm.climate='Temporal';
const camera={aspect:16/9,fov:70,getWorldDirection(v){return v.set(0,0,-1)}};
let strikes=0,previous=null;
for(let frame=0;frame<1800;frame++){
  storm.advanceSky(1/60,camera,true);
  if(storm.strike.placed && storm.strike!==previous){
    previous=storm.strike;
    strikes++;
    assert(storm.uniforms.flash.value>.85);
    assert(Math.abs(storm.uniforms.bearing.value+Math.PI/2)<.6);
    assert(storm.strike.heard);
    if(strikes===1)assert(storm.stormTime<1.5);
  }
}
assert.equal(storm.elapsed,0);
assert(strikes>=4);
storm.climate='Limpo';
storm.advance(.01,camera);
assert.equal(storm.uniforms.flash.value,0);
assert.equal(storm.strike,null);
console.log('Prévia de 30s, descargas no campo horizontal',strikes);
