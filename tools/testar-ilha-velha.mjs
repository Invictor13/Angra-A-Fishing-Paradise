import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Vector3} from 'three';
import {IlhaVelha} from '../src/world/ilha-velha.js';
import {riverChart} from '../src/world/ilha-velha-aguas.js';
import {WorldCollision} from '../src/world/collision.js';
import {trackIslandCoast} from '../src/world/coast-map.js';
import {coastalLift} from '../src/world/breakers.js';
import {progress,sellFish} from '../src/fishing/progression.js';

const records={Carapau:{count:5,kept:5,best:.6}};
const before=progress(records);
for(let i=0;i<5;i++)assert(sellFish(records,'Carapau'));
assert(!sellFish(records,'Carapau'));
assert.equal(progress(records).available,before.available+1);
assert.equal(progress(records).xp,before.xp);
assert.equal(records.Carapau.best,.6);
assert.equal(records.Carapau.kept,0);
import {bedHeight} from '../src/world/seabed-field.js';

const markers={
  spawn:new Vector3(1.1954,0,7.88389).multiplyScalar(1.25),
  fishing:new Vector3(15.75915,0,8.55014).multiplyScalar(1.25),
  datum:new Vector3()
};
const direction=markers.fishing.clone().sub(markers.spawn).normalize();
const collision=new WorldCollision([]);
const camera=new PerspectiveCamera();
const island=new IlhaVelha(new Scene(),markers,collision);
island.setSurfaceMaps({});
const probe=new Vector3();
function visit(distance){
  camera.position.copy(markers.fishing).addScaledVector(direction,distance);
  island.update(camera,0);
}
visit(0);
assert(island.horizon.visible);
let peak=0;
for(let d=0;d<=1200;d++){
  probe.copy(markers.fishing).addScaledVector(direction,d);
  if(d>1050)assert(bedHeight(probe.x,probe.z)<-.49);
  visit(d);
}
assert(island.ready);
const village=island.village;
{
  const uniforms={coastBounds:{value:null},coastRange:{},coastDistance:{},coastDepth:{},
    seaState:{value:.4},gust:{value:.1}};
  const follow=trackIslandCoast({uniforms,seaLevel:markers.datum.y},island.survey);
  const eye=new Vector3(452,2,-109).applyMatrix4(village.root.matrixWorld);
  follow(eye);
  const surf=new Vector3(452,0,-102).applyMatrix4(village.root.matrixWorld);
  const lifts=Array.from({length:24},(_,i)=>coastalLift(uniforms,surf.x,surf.z,i*.2));
  assert(Math.max(...lifts)-Math.min(...lifts)>.01);
  const texture=uniforms.coastDistance.value;
  const pixels=texture.image.data;
  const original=pixels.slice();
  follow(eye.clone().add(new Vector3(64,0,0)));
  assert.notDeepEqual(pixels,original);
  follow(eye);
  assert.equal(uniforms.coastDistance.value,texture);
  assert.equal(texture.image.data,pixels);
  assert.deepEqual(pixels,original);
  // Survey shoreline point and landward normal for each of the five sandy arcs.
  for(const [u,v,a,b] of [[78,368,1,-.1],[142,178,0,1],[468,108,-.36,.93],
    [692,200,-.58,.81],[748,346,-.88,.47]]){
    const at=d=>new Vector3(u+a*d,0,-v-b*d).applyMatrix4(village.root.matrixWorld);
    const dry=at(6),edge=at(0),sea=at(-1.8);
    follow(dry);
    for(const p of [dry,edge,sea])assert(island.survey(p.x,p.z,null,true)>.8,String(u));
    assert(island.survey(dry.x,dry.z)>.12 && island.survey(sea.x,sea.z)<0,String(u));
    assert(Math.abs(island.survey(edge.x,edge.z))<.1);
    for(const state of [.15,.75]){
      uniforms.seaState.value=state;
      const heights=[-.5,-1,-1.8,-2.5].map(at).map(p=>Array.from({length:60},(_,i)=>coastalLift(uniforms,p.x,p.z,i*.15)));
      assert(heights.some(h=>Math.max(...h)-Math.min(...h)>.01),JSON.stringify({u,state}));
    }
  }
  follow(markers.fishing);
  assert.equal(uniforms.coastBounds.value,null);
}
assert.equal(village.root.children.length,12);
const locals=village.root.getObjectByName('Moradores da Ilha Velha');
village.detail(20,1,10);
const morning=locals.count;
const shop=village.rooms.find(r=>r.u===404);
const visitor=new PerspectiveCamera();
visitor.position.set(404,shop.base+1.65,-shop.v+.5).applyMatrix4(village.root.matrixWorld);
visitor.lookAt(new Vector3(404,shop.base+1.58,-shop.v-1.62).applyMatrix4(village.root.matrixWorld));
const chat=village.interaction(visitor);
assert.match(chat.label,/Bento/);
assert.match(chat.talk(),/cinco peixes/);
village.detail(20,7,10);
assert.notEqual(village.interaction(visitor).label,chat.label);
visitor.lookAt(village.counter);
assert(village.interaction(visitor).trade);
assert(locals.geometry.attributes.cloth.count===locals.instanceMatrix.count);
assert(morning>100 && morning<=locals.instanceMatrix.count);
village.detail(20,2,23);
assert(locals.count>0 && locals.count<morning);
for(let t=0;t<100;t+=.5){
  village.detail(20,t,15);
  assert(locals.instanceMatrix.array.every(Number.isFinite));
}
village.detail(160,102,10);
assert(!locals.visible);
assert.equal(village.rooms.length,9);
for(const {u,front,base} of village.rooms){
  for(let i=-2;i<8;i++){
    probe.set(u,base+.05,-front-i*.25).applyMatrix4(village.root.matrixWorld);
    const ground=village.collider.ground(probe,.2,.4);
    assert(ground!==null && Math.abs(ground-base)<.2,JSON.stringify({u,i,ground,base}));
    probe.y=ground+.01;
    const start=probe.clone();
    village.collider.resolve(probe,.28,1.8);
    assert(probe.distanceTo(start)<.03);
  }
}
const paving=village.root.children.find(mesh=>mesh.geometry?.attributes?.joint);
assert.equal(paving.geometry.attributes.joint.count,paving.geometry.attributes.position.count);
assert(paving.geometry.attributes.position.array.every(Number.isFinite));
assert(island.forest.gardens.some(b=>b[2]==='banana'));
assert(island.forest.gardens.some(b=>b[2]==='scrub'));
for(const [u,v] of [[406,113],[438,133],[478,133]]){
  probe.set(u,0,-v).applyMatrix4(village.root.matrixWorld);
  probe.y=bedHeight(probe.x,probe.z);
  assert.equal(village.collider.ground(probe,1.8,.2),null);
}
const tiles=village.root.getObjectByName('Telhas de barro');
// Repeated gravity contacts must not push a stationary player downhill.
for(const [u,v] of [[412,119],[426,128],[438,126],[455,136]]){
  probe.set(u,0,-v).applyMatrix4(village.root.matrixWorld);
  const {x,z}=probe;
  probe.y=bedHeight(x,z);
  camera.position.copy(probe);
  for(let i=0;i<20;i++)island.update(camera,0);
  for(let frame=0;frame<120;frame++){
    probe.y-=.004;
    collision.resolve(probe,.28,1.75);
  }
  assert(Math.hypot(probe.x-x,probe.z-z)<.001 && Math.abs(probe.y-bedHeight(x,z))<.08,
    JSON.stringify({u,v,probe,x,z}));
}
for(let i=0;i<30;i++)visit(1200);
assert(tiles.count>1000 && tiles.instanceMatrix.array.every(Number.isFinite));
village.detail(180);
assert(!tiles.visible && !village.root.getObjectByName('Redes e amarras').visible);
village.detail(20);
assert(tiles.visible && village.root.getObjectByName('Redes e amarras').visible);
for(const [u,v] of [[406,76],[438,86],[478,97]]){
  probe.set(u,1.2,-v).applyMatrix4(village.root.matrixWorld);
  assert(Math.abs(collision.ground(probe,.25,.6)-1.01)<.001);
}
const [stream,mist,stones,ferns]=island.river.children;
assert(ferns.count>0 && ferns.instanceMatrix.array.every(Number.isFinite));
assert(stream.geometry.attributes.riverDepth.array.every(Number.isFinite));
assert(stones.count>0 && mist.geometry.attributes.position.count===4*72);
const water=stream.geometry.attributes.position;
const route=riverChart(island.forest);
const lake=route[600];
assert(lake.r>18 && lake.level-bedHeight(lake.x,lake.z)>3);
assert(route.slice(580,625).every(p=>p.level===lake.level));
assert(island.horizon.geometry.index.count/3<25000);
let previous=Infinity;
for(let i=4;i<water.count;i+=9){
  const y=water.getY(i);
  assert(y<=previous && Number.isFinite(y));
  previous=y;
}
assert(previous<0);
const forest=island.tiles.flatMap(t=>t.plants);
assert.deepEqual(new Set(forest.map(p=>p.kind)),new Set(['tree','palm','banana','scrub','restinga','grass']));
assert(forest.every(p=>p.y>0 && Number.isFinite(p.scale)));
assert([...island.forest.groups.keys()].filter(key=>key!=='shoreStones').length<=13);
const scree=island.tiles.flatMap(t=>t.stones);
assert(scree.length>0 && scree.every(p=>p.scale<.63 && island.survey(p.x,p.z,null,true)<=.95));
for(const {mesh} of island.forest.groups.values()){
  assert(mesh.count<=mesh.instanceMatrix.count);
  assert(Number.isFinite(mesh.boundingSphere.radius));
}
island.update(camera,1);
assert(!island.river.visible);
assert(!village.root.visible);
assert([...island.forest.groups.values()].every(g=>!g.mesh.visible));
island.update(camera,0);
assert(island.tiles.some(t=>t.mesh.material===island.detail));
for(const {mesh,step} of island.tiles){
  const {position,layers}=mesh.geometry.attributes;
  if(step>2)assert.equal(layers,undefined);
  else {
    assert.equal(layers.count,position.count);
    assert(layers.array.every(v=>v>=0 && v<=1));
  }
}
assert.equal(collision.ground(camera.position,1.4,.49),null);
let shore;
for(let d=1201;d<=1320;d++){
  visit(d);
  const {x,z}=camera.position;
  const h=bedHeight(x,z);
  if(h>0 && !shore)shore=d;
  if(h>0){
    probe.set(x,h+.1,z);
    const ground=collision.ground(probe,1,1,0);
    // The transect crosses the veranda at U=432. Check the terrain independently.
    const terrain=Math.max(...island.tiles.filter(t=>t.collider)
      .map(t=>t.collider.ground(probe,1,1,0)??-Infinity));
    assert(Math.abs(terrain-h)<.001);
    const porch=village.collider.ground(probe,1,1,0);
    assert.equal(ground,Math.max(terrain,porch??-Infinity));
  }
}
assert(shore>1200 && shore<1300);
for(let x=1152;x<=1856;x+=2)for(let z=-448;z<=576;z+=2)peak=Math.max(peak,bedHeight(x,z));
assert(peak>142 && peak<=145);
const shrub=forest.find(p=>p.kind==='scrub');
camera.position.set(shrub.x,shrub.y+2,shrub.z);
for(let i=0;i<180;i++)island.update(camera,0);
assert(island.forest.groups.get('scrub0').mesh.castShadow);
for(const [key,{mesh,geo}] of island.forest.groups){
  assert.equal(mesh.castShadow,key.endsWith('0'));
  if(key==='shoreStones'){
    assert(geo.attributes.normal.array.every(Number.isFinite));
    assert(mesh.instanceMatrix.array.every(Number.isFinite));
  }else if(!key.endsWith('2')){
    assert.equal(geo.attributes.uv.count,geo.attributes.position.count);
    assert(geo.attributes.uv.array.every(v=>v===-1 || v>=0 && v<=1));
  }
}
visit(0);
assert.equal(collision.islands.length,0);
assert.equal(island.forest.groups.size,0);
assert.equal(island.river,null);
assert.equal(island.village,null);
assert(island.tiles.every(tile=>!tile.plants));
assert(island.tiles.every(tile=>!tile.mesh));
console.log({shore,peak,triangles:island.horizon.geometry.index.count/3});
