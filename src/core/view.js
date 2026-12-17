import { createSmaa } from './smaa.js';
import {
  Box3, ACESFilmicToneMapping, Color, DirectionalLight, FogExp2, HemisphereLight, Frustum, Matrix4,
  Group, PerspectiveCamera, Scene, Vector4, WebGLRenderer,
} from 'three';

// Separate thresholds prevent repeated buffer reallocations around the 60 FPS target.
export function diveResolution(scales=[1,.92,.84]){
  let step=0,slow=0,fast=0;
  return (submerged,dt)=>{
    if(!submerged){
      step=0;slow=fast=0;
    }else if(dt>0 && dt<.15){
      slow=Math.max(0,slow+(dt>1/54?dt:-dt*.35));
      fast=Math.max(0,fast+(dt<1/57?dt:-dt*4));
      if(slow>2.5 || fast>6){
        step=slow>2.5?Math.min(scales.length-1,step+1):Math.max(0,step-1);
        slow=fast=0;
      }
    }
    return scales[step];
  };
}

// Three's compileAsync walks hidden descendants too. Give it a read-only
// view of visible renderables and keep the real scene as lighting target.
export async function warmVisible(renderer,scene,camera,frustumOnly=false,onProgress=null){
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  const view=new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  // Compile a few distinct materials per frame instead of the whole scene in
  // one blocking compileAsync: weak GPUs froze for seconds at 94% with no
  // feedback. Same programs get compiled, just spread across frames with
  // real progress reported to the loading screen.
  const seen=new Set(),queue=[];
  scene.traverseVisible(object=>{
    if(!object.material || !object.layers.test(camera.layers))return;
    if(frustumOnly && object.frustumCulled && !object.isSprite && !view.intersectsObject(object))return;
    const materials=Array.isArray(object.material)?object.material:[object.material];
    if(materials.every(material=>seen.has(material)))return;
    materials.forEach(material=>seen.add(material));
    queue.push(object);
  });
  const total=Math.max(1,queue.length);
  const parallel=renderer.extensions.has('KHR_parallel_shader_compile')?3:1;
  const pending=new Set();let done=0,failure;
  while(queue.length && !failure){
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const objects=queue.splice(0,3);
    const batch=new Group();
    batch.traverse=visit=>objects.forEach(visit);
    const work=renderer.compileAsync(batch,camera,scene).then(()=>{
      done+=objects.length;
      onProgress?.(done/total);
    });
    pending.add(work);
    work.then(()=>pending.delete(work),error=>{failure=error;pending.delete(work);});
    if(pending.size>=parallel)await Promise.race(pending);
  }
  await Promise.all(pending);
  if(failure)throw failure;
  onProgress?.(1);
}

// Hidden reefs share most programs across species and levels of detail.
// Queue only a few distinct materials per frame and never reparent meshes.
export async function warmDive(renderer,scene,camera,roots,stop,maps={},ready=[]){
  const uploads=['normal','arm','coral','skin','chromis','yellowtail','jack','grunt','snapper','grouper','needle','ray','turtle']
    .map(key=>maps[key]).filter(Boolean);
  const seen=new Set(),queue=[];
  for(const root of roots)root.traverse(object=>{
    if(!object.material || seen.has(object.material))return;
    seen.add(object.material);
    queue.push(object);
  });
  // Let the driver link programs concurrently, without issuing all
  // compilations in a single animation frame. Avoid competing with input.
  const pending=new Set();
  let failure;
  const parallel=renderer.extensions.has('KHR_parallel_shader_compile')?3:1;
  while((queue.length || uploads.length) && !failure && !stop()){
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(stop())break;
    if(uploads.length){
      const map=uploads.shift();
      // Large JPEGs can be evicted from the browser's decode cache.
      if(map.image?.decode)await map.image.decode().catch(()=>{});
      if(stop())break;
      renderer.initTexture(map);
    }
    if(!queue.length)continue;
    const objects=queue.splice(0,3);
    const batch=new Group();
    batch.traverse=visit=>objects.forEach(visit);
    const work=renderer.compileAsync(batch,camera,scene).then(()=>{
      if(!stop())ready.push(...objects);
    });
    pending.add(work);
    work.then(()=>pending.delete(work),error=>{failure=error;pending.delete(work);});
    if(pending.size>=parallel)await Promise.race(pending);
  }
  await Promise.all(pending);
  if(failure)throw failure;
}

// Some drivers defer pipeline creation until the first real draw. Exercise
// one linked material just before the normal full-frame clear. No copies of
// geometry, no extra framebuffer, and no changes to the scene hierarchy.
export function divePreview(renderer,scene){
  const stage=new Scene(),rect=new Vector4(),queue=[];
  stage.matrixWorldAutoUpdate=false;
  stage.fog=scene.fog;
  const lights=scene.children.filter(o=>o.isLight);
  const gl=renderer.getContext();
  let fence=null;
  return {queue,draw(camera){
    // Never block on the preceding preview or pile up driver work.
    if(fence){
      const status=gl.clientWaitSync(fence,0,0);
      if(status===gl.TIMEOUT_EXPIRED)return;
      gl.deleteSync(fence);
      fence=null;
    }
    if(!queue.length || renderer.shadowMap.needsUpdate || gl.isContextLost())return;
    const mesh=queue.shift();
    if(!mesh.isMesh)return;
    let root=mesh;
    while(root.parent)root=root.parent;
    if(root!==scene)return;
    const {visible,frustumCulled,count}=mesh;
    const scissor=renderer.getScissorTest();
    renderer.getScissor(rect);
    try{
      stage.children.push(...lights,mesh);
      mesh.visible=true;
      mesh.frustumCulled=false;
      if(mesh.isInstancedMesh)mesh.count=1;
      renderer.setScissor(0,0,8,8);
      renderer.setScissorTest(true);
      renderer.render(stage,camera);
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    }finally{
      renderer.setScissor(rect);
      renderer.setScissorTest(scissor);
      mesh.visible=visible;
      mesh.frustumCulled=frustumCulled;
      if(mesh.isInstancedMesh)mesh.count=count;
      stage.children.length=0;
    }
  }};
}

// Long, flat coast meshes have bounding spheres extending far beyond the
// shore. Their static world boxes are tighter when looking out to sea.
export function shoreVisibility(model){
  const view=new Frustum(),clip=new Matrix4();
  const coast=['Granito','Areia'].map(s=>model.getObjectByName('Ilha_Costao_Continuo_'+s))
    .filter(mesh=>mesh?.isMesh).map(mesh=>{
      mesh.updateWorldMatrix(true,false);
      mesh.geometry.computeBoundingBox();
      const box=new Box3().copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld).expandByScalar(.5);
      return {mesh,box};
    });
  const hidden=[];
  return {
    cull(camera){
      camera.updateWorldMatrix(true,false);
      view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for(const {mesh,box} of coast)if(mesh.visible && !view.intersectsBox(box)){
        hidden.push(mesh);
        mesh.visible=false;
      }
    },
    restore(){
      for(const mesh of hidden)mesh.visible=true;
      hidden.length=0;
    }
  };
}

export function renderProfile(search,hardware){
  const mode=new URLSearchParams(search).get('modo');
  const light=mode==='leve',fullHD=mode==='1080p';
  const limited=!fullHD&&(light||hardware.deviceMemory<=4||hardware.hardwareConcurrency<=4);
  return {limited,light,fullHD,budget:fullHD?1920*1080:light?960*540:limited?1280*720:2560*1440,
    textureLimit:light?1024:limited?1536:Infinity};
}

export function createView(canvas) {
  const {limited,light,fullHD,budget,textureLimit}=renderProfile(location.search,navigator);
  const smaa=new URLSearchParams(location.search).get('aa')==='smaa';
  const renderer = new WebGLRenderer({ canvas, antialias: !limited && !smaa, powerPreference: 'high-performance' });
  const finishFrame=smaa?createSmaa(renderer):null;
  renderer.userData={limited,light,textureLimit:Math.min(renderer.capabilities.maxTextureSize,textureLimit)};
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new Scene();
  scene.background = new Color('#b7d6dd');
  scene.fog = new FogExp2(scene.background, 0.003);
  const ambient = new HemisphereLight('#e2f4ff', '#869077', 2.1);
  scene.add(ambient);

  const sun = new DirectionalLight('#fff0d5', 2.15);
  sun.position.set(-19, 34, 24);
  sun.target.position.set(3, 0, 0);
  sun.castShadow = true;
  const shadowSize=limited?1024:2048;
  sun.shadow.mapSize.set(shadowSize,shadowSize);
  sun.shadow.camera.left = -27;
  sun.shadow.camera.right = 27;
  sun.shadow.camera.top = 29;
  sun.shadow.camera.bottom = -29;
  sun.shadow.camera.far = 95;
  sun.shadow.bias = -0.00042;
  sun.shadow.normalBias = 0.028;
  scene.add(sun, sun.target);

  const camera = new PerspectiveCamera(64, 1, 0.045, 2400);
  const resolution=diveResolution([1,.9,.8,.7,.6]);
  let scale=1;
  function adjustResolution(dt,photograph=false){
    const target=fullHD||photograph?1:resolution(true,dt);
    if(scale===target)return;
    scale=target;
    resize();
  }
  function resize() {
    const width=canvas.clientWidth||1,height=canvas.clientHeight||1;
    const ratio=fullHD?Math.min(1920/width,1080/height):Math.min(devicePixelRatio||1,1.5,Math.sqrt(budget/(width*height)));
    renderer.setDrawingBufferSize(width,height,ratio*scale);
    camera.aspect = width/height;
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);
  resize();
  return { renderer, scene, camera, adjustResolution, finishFrame, lighting: { sun, ambient } };
}
