import assert from 'node:assert/strict';
import { bearing,destinations } from '../src/ui/dive-chart.js';
import { bedHeight } from '../src/world/seabed-field.js';

assert.equal(destinations.length,11);
assert.equal(new Set(destinations.map(s=>s.name)).size,11);
for(const {x,z} of destinations){
  assert(x>=-180 && x<=180 && z>=-65 && z<=135);
  assert(bedHeight(x,z)<0);
}
const home={x:10,z:10};
const north={x:0,z:-1};
assert.equal(bearing(home,north,{x:20,z:10}).turn,Math.PI/2);
assert.equal(bearing(home,north,{x:0,z:10}).turn,-Math.PI/2);
assert.equal(bearing(home,{x:1,z:0},{x:10,z:20}).turn,Math.PI/2);
assert(bearing(home,north,{x:13,z:14}).arrived);
assert(!bearing(home,north,{x:13,z:15}).arrived);
assert.equal(bearing(home,north,home).distance,0);
