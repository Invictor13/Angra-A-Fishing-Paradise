import assert from 'node:assert/strict';
import {DirectionalLight,HemisphereLight} from 'three';
import {Weather} from '../src/world/weather.js';

const weather=new Weather({shadowMap:{}},{
  sun:new DirectionalLight(),ambient:new HemisphereLight(),
});
function measure(fps,seconds){
  for(let i=0;i<fps*seconds;i++)weather.advanceSky(1/fps,null,true);
  return weather.uniforms.skySteps.value;
}
assert.equal(measure(30,1),12);
assert.equal(measure(30,8),8);
assert.equal(measure(52,5),8);
assert.equal(measure(60,12),16);
assert.equal(measure(52,5),16);
assert.equal(weather.elapsed,0);
for(const climate of ['Brisa','Ventania','Neblina','Chuva','Temporal']){
  weather.climate=climate;
  for(const hour of [0,6.35,13.2,17.65,22]){
    weather.setHour(hour,true);
    assert(weather.horizon.toArray().every(Number.isFinite));
    assert(Math.abs(weather.direction.length()-1)<1e-6);
    for(const key of ['cover','mist','rain','daylight','twilight']){
      const value=weather.uniforms[key].value;
      assert(value>=0 && value<=1,key);
    }
  }
}
console.log('Atmosfera OK');
