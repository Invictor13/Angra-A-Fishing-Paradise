import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshStandardMaterial,PerspectiveCamera,Vector3,Scene} from 'three';
import {Chapel} from '../src/world/chapel.js';
import {porchContacts,porchTimber,clayEaves,doorIronwork,chapelUV,softenBoard} from '../src/world/chapel-pbr.js';
import {IslandCollision,WorldCollision} from '../src/world/collision.js';
import {Player} from '../src/player/player.js';
import {islandScale} from '../src/world/seabed-field.js';
import island from '../modelos/Ambientes/igreja-bonfim/igreja-bonfim-modulo.glb';
import assert from 'node:assert/strict';
async function test(){
 const loader=new GLTFLoader();
 loader.register(()=>({name:'TestGeometry',loadMaterial:()=>Promise.resolve(new MeshStandardMaterial())}));
 const land=(await loader.parseAsync(island.buffer,'')).scene;
 land.scale.setScalar(islandScale);
 land.updateMatrixWorld(true);
 const collision=new WorldCollision([new IslandCollision(land)]);
 const contacts=porchContacts(land);
 const seat=land.getObjectByName('Banco_|_assento').geometry;
 const rounded=softenBoard(seat);
 rounded.computeBoundingBox();
 assert(rounded.boundingBox.min.distanceTo(seat.boundingBox.min)<.0001);
 assert(rounded.boundingBox.max.distanceTo(seat.boundingBox.max)<.0001);
 assert(contacts.image.data.some(n=>n<110));
 assert(contacts.image.data.some(n=>n===255));
 const roof=land.getObjectByProperty('name','Varanda_longitudinal_|_águas');
 assert(roof,'porch roof');
 chapelUV(roof,'tile');
 const frameMesh=porchTimber(roof,new MeshStandardMaterial());
 const tiles=clayEaves(roof,[null,null,null]);
 assert.equal(tiles.geometry.attributes.position.count,74*27);
 const fittings=doorIronwork(land.getObjectByName('Porta_Bonfim'));
 for(const m of [roof,frameMesh,tiles,fittings]){
   const {uv,position}=m.geometry.attributes;
   assert.equal(uv.count,position.count);
   assert(uv.array.every(Number.isFinite)&&position.array.every(Number.isFinite));
 }
 const chapel=new Chapel(new Scene(),land,collision);
 const camera=new PerspectiveCamera();
 const frame=chapel.main.door.matrixWorld.clone();
 const at=(x,y,z)=>new Vector3(x,y,z).applyMatrix4(frame);
 const relative=pt=>pt.clone().applyMatrix4(frame.clone().invert());
 const player=new Player(camera,collision,at(.65,-.05,-1.24),0);
 const start=()=>{
   player.feet.copy(at(.65,-.05,-1.24));
   player.grounded=true;
   player.verticalVelocity=0;
 };
 function walk(dir,n){
   for(let i=0;i<n;i++){
     player.delta.set(0,0,dir).transformDirection(frame).multiplyScalar(.033);
     player.walk(1/60,0);
   }
   console.log(relative(player.feet).toArray());
 }
 start();
 camera.position.copy(at(.65,1.25,-1.24));
 camera.lookAt(at(.65,1,0));
 camera.updateMatrixWorld();
 assert(chapel.interaction(camera)?.door,'open prompt');
 walk(1,68);
 assert(relative(player.feet).z<0,'closed');
 start();
 chapel.main.open=true;
 for(let i=0;i<50;i++)chapel.update(1/60,player);
 assert.equal(chapel.main.progress,1);
 walk(1,78);
 assert(relative(player.feet).z>.61,'entered');
 camera.position.copy(player.feet).add(new Vector3(0,1.65,0));
 camera.lookAt(at(0,1,.73));
 camera.updateMatrixWorld();
 assert(chapel.interaction(camera)?.door,'close prompt');
 walk(-1,78);
 assert(relative(player.feet).z<-.7,'left');
 chapel.main.open=false;
 for(let i=0;i<50;i++)chapel.update(1/60,player);
 assert.equal(chapel.main.progress,0);
 const wc=chapel.lavabo;
 frame.copy(wc.door.matrixWorld);
 player.feet.copy(at(.55,.005,-.83));
 player.grounded=true;
 camera.position.copy(player.feet).add(new Vector3(0,1.65,0));
 camera.lookAt(at(.54,.95,0));
 camera.updateMatrixWorld();
 assert(chapel.interaction(camera)?.door===wc,'lavabo prompt');
 wc.open=true;
 for(let i=0;i<50;i++)chapel.update(1/60,player);
 assert.equal(wc.progress,1);
 walk(1,49);
 assert(relative(player.feet).z>.32,'lavabo inside');
 walk(-1,49);
 assert(relative(player.feet).z<-.55,'lavabo outside');
 wc.open=false;
 for(let i=0;i<50;i++)chapel.update(1/60,player);
 assert.equal(wc.progress,0);
 // Walk down and back up the full flight on the actual exported geometry.
 player.feet.copy(at(.26,-.006,-.885));
 player.grounded=true;
 player.verticalVelocity=0;
 for(const dir of [-1,1]){
   for(let i=0;i<(dir<0?100:180);i++){
     player.delta.set(dir,0,0).transformDirection(frame).multiplyScalar(.033);
     player.walk(1/60,0);
   }
   const local=relative(player.feet);
   console.log('Escada',local.toArray());
   if(dir<0)assert(local.x<-2.43 && local.y<-.94,'descida');
   else assert(local.x>-.1 && local.y>-.1,'subida');
 }
 chapel.illuminate(1);
 assert.equal(chapel.lamps[0].bulb.intensity,0);
 chapel.illuminate(0);
 assert(chapel.lamps.every(l=>l.bulb.intensity>0));
 console.log('Entrada, saída, fechamento e luminárias OK');
}
test();



