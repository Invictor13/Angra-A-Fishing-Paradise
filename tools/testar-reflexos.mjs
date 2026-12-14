import { SeaMirror } from '../src/world/mirror.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshBasicMaterial, PerspectiveCamera } from 'three';
import assert from 'node:assert/strict';
import island from '../modelos/Ambientes/igreja-bonfim/igreja-bonfim-modulo.glb';
import boat from '../modelos/Veiculos/barco-bonfim/barco-bonfim.glb';
import { islandScale } from '../src/world/seabed-field.js';

async function run(){
  const loader=new GLTFLoader();
  loader.register(()=>({name:'TestGeometry',loadMaterial:()=>Promise.resolve(new MeshBasicMaterial())}));
  const land=(await loader.parseAsync(island.buffer,'')).scene;
  land.scale.setScalar(islandScale);
  const floor=land.getObjectByName('Ilha_Costao_Continuo_Fundo');
  if(floor)floor.visible=false;
  const hull=(await loader.parseAsync(boat.buffer,'')).scene.getObjectByName('Barco_Bonfim');
  const ocean={seaLevel:0,uniforms:{immersed:{value:0}}};
  const mirror=new SeaMirror(ocean,land,hull);
  for(const model of [mirror.land,mirror.hull]){
    const tris=model.geometry.index.count/3;
    console.log('Triângulos no reflexo',tris);
    assert(tris>0 && tris<120000);
  }
  let passes=0;
  const renderer={shadowMap:{needsUpdate:true},getRenderTarget(){},getClearAlpha(){},getClearColor(){},setRenderTarget(){},setClearColor(){},render(){passes++}};
  const camera=new PerspectiveCamera();
  camera.position.set(0,2,10);
  for(let t=0;t<1000;t+=10)mirror.update(renderer,camera,t);
  assert(passes>0 && passes<=12);
  assert.equal(mirror.cam.position.y,-2);
  assert(renderer.shadowMap.needsUpdate);
  const before=passes;
  camera.position.y=-1;
  mirror.update(renderer,camera,1500);
  camera.position.set(500,2,500);
  mirror.update(renderer,camera,2000);
  assert.equal(before,passes);
  console.log(passes,'atualizações em 1s, zero submerso ou distante');
}
run();
