import assert from 'node:assert/strict';
import { Mesh, Ray, Vector3, Scene, PerspectiveCamera } from 'three';
import { GranitePass } from '../src/world/granite.js';
import { graniteAtlas } from '../src/world/granite-material.js';
import { offshoreSite } from '../src/world/seabed-field.js';

const ocean={seaLevel:0,uniforms:{immersed:{value:1}}};
const templates=new Map([['garoupa',new Mesh()],['Fauna_Prata',new Mesh()]]);
const pass=new GranitePass(new Scene(),{ocean,shade(){}},templates,{islands:[]});
const geometry=pass.rock.geometry;
for(const attr of Object.values(geometry.attributes))assert(attr.array.every(Number.isFinite));
const collider=pass.collider;
const camera=new PerspectiveCamera();
const atlas=graniteAtlas();
assert(atlas.generateMipmaps);
assert.equal(atlas.image.data.length,512*512*4);
camera.position.set(28.45,-3.47,-35.32);
camera.lookAt(29.84,-3.4,-37.6);
pass.update(camera,0,false);
for(const {mesh,roots} of pass.details){
  console.log(mesh.name,mesh.count,roots.length);
  assert(mesh.count>0 && mesh.count<roots.length);
  assert(mesh.instanceMatrix.array.every(Number.isFinite));
  const {uv,position}=mesh.geometry.attributes;
  assert.equal(uv.itemSize,2);
  assert.equal(uv.count,position.count);
  for(const attr of Object.values(mesh.geometry.attributes))assert(attr.array.every(Number.isFinite));
}
const visibleCount=()=>pass.details.reduce((sum,{mesh})=>sum+mesh.count,0);
const narrow=visibleCount();
camera.aspect=2;
camera.updateProjectionMatrix();
pass.update(camera,.5,false);
assert(visibleCount()>narrow);
camera.position.set(60,-3,-35);
pass.update(camera,1,false);
assert(pass.details.every(({mesh})=>!mesh.visible));
camera.position.set(28.45,-3.47,-35.32);
pass.update(camera,2,true);
assert(pass.details.every(({mesh})=>mesh.visible));
assert(pass.splats.count>0);
console.log('Splats',pass.splats.count);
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
