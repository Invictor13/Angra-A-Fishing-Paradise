import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshBasicMaterial,Raycaster,Vector3} from 'three';
import {connectBeach} from '../src/world/beach.js';
import {bedHeight,bedVertex,islandScale} from '../src/world/seabed-field.js';
import island from '../modelos/Ambientes/igreja-bonfim/igreja-bonfim-modulo.glb';
import assert from 'node:assert/strict';
async function test(){
 const loader=new GLTFLoader();
 loader.register(()=>({name:'TestGeometry',loadMaterial:()=>Promise.resolve(new MeshBasicMaterial())}));
 const land=(await loader.parseAsync(island.buffer,'')).scene;
 land.scale.setScalar(islandScale);
 land.updateMatrixWorld(true);
 const perimeter=[];
 for(let z=-40;z<=32;z++)for(let x=-20;x<=20;x++)
   if(Math.abs(x)===20 || z===-40 || z===32)perimeter.push([x,z,bedVertex(x,z)]);
 connectBeach(land);
 const sand=land.getObjectByName('Ilha_Costao_Continuo_Areia');
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
 let error=0;
 for(const [x,z,y] of perimeter)assert(Math.abs(bedVertex(x,z)-y)<.00001);
 for(let z=-40;z<32;z++)for(let x=-20;x<20;x++){
   ray.ray.origin.set(x+.27,8,z+.68);
   const hit=ray.intersectObject(sand)[0];
   assert(hit);
   error=Math.max(error,Math.abs(hit.point.y-bedHeight(x+.27,z+.68)));
 }
 console.log(perimeter.length,'perímetro, 2880 células, desvio máximo',error);
 assert(error<.0001);
}
test();
