import assert from 'node:assert/strict';
import { Mesh, Ray, Vector3 } from 'three';
import { graniteGeometry } from '../src/world/granite.js';
import { IslandCollision } from '../src/world/collision.js';
import { offshoreSite } from '../src/world/seabed-field.js';

const geometry=graniteGeometry();
for(const attr of Object.values(geometry.attributes))assert(attr.array.every(Number.isFinite));
const mesh=new Mesh(geometry);
mesh.position.set(34,0,-35);
const collider=new IslandCollision(mesh);
console.log(collider.bounds,geometry.index.count/3);
const up=new Vector3(0,1,0);
assert.equal(offshoreSite(34,-35).fish,'Garoupa');
for(let i=0;i<=174;i++){
  const x=25.2+i/10;
  const eye=new Vector3(x,-3.62-.46*Math.sin(i/174*Math.PI),-35);
  const feet=eye.clone().addScaledVector(up,-.3),original=feet.clone();
  collider.resolve(feet,.3,.6);
  assert(feet.distanceTo(original)<.0001,'Colisão no canal em '+x);
  assert(!collider.tree.rayIntersect(new Ray(eye,up)),'Teto no canal em '+x);
}
for(const side of [-1,1]){
  const ray=new Ray(new Vector3(29.5,-3.7,-35),new Vector3(0,0,side));
  const wall=collider.tree.rayIntersect(ray);
  assert(wall && wall.distance>.5 && wall.distance<5);
  console.log('Parede',side,wall.distance);
}
for(const [x,y,z] of [[29.58,-5.13,-36.53],[28.45,-3.47,-35.32],[27.4,-4.76,-34.79]]){
  const p=new Vector3(x,y,z),q=p.clone();
  collider.resolve(q,.3,.6);
  assert(p.distanceTo(q)<.001,'Abrigo bloqueado '+p.toArray());
}
