import { diveSite, exitTunnel } from '../src/world/seabed-field.js';
import { Player } from '../src/player/player.js';
import { WorldCollision } from '../src/world/collision.js';
import { Mesh,Scene,PerspectiveCamera,Matrix4,Vector3,Frustum } from 'three';
import { Underwater } from '../src/world/underwater.js';
import { ProceduralSeabed } from '../src/world/procedural-seabed.js';
import { bedHeight,biomeAt,bankCover,bonfimBounds,coastalMixture } from '../src/world/seabed-field.js';
import assert from 'node:assert/strict';
import { DiveHabitats } from '../src/world/dive-habitats.js';
import { ReefGarden } from '../src/world/reef-garden.js';
import { diameterPx, detailed as useDetail } from '../src/world/screen-lod.js';
import { channelAxis } from '../src/world/reef-channel.js';

async function test(){
  const scene=new Scene(),camera=new PerspectiveCamera(75,1.78,.03,500);
  const probe=new Vector3(0,0,-5);
  const projected=h=>diameterPx(probe,.2,camera.projectionMatrix,h*camera.projectionMatrix.elements[5]);
  assert.equal(projected(1080),2*projected(540));
  assert(!useDetail(94,100,false) && useDetail(94,100,true));
  assert(!useDetail(89,100,true) && useDetail(100,100,false));
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const u=new Underwater(scene,sea),bed=new ProceduralSeabed(scene,u);
  await bed.prepare();
  for(const name of ['Prata','Agulha','Azul','Cobre','Costal','Listrada','Dourada']){
    const model=bed.templates.get('Fauna_'+name);
    assert(model.small.index.count<model.geometry.index.count);
    assert(model.small.attributes.photoCoord.array.every(Number.isFinite));
    assert.deepEqual(model.small.groups.map(g=>g.materialIndex),[0,1]);
    assert(model.geometry.attributes.photoCoord.array.every(Number.isFinite));
    assert(model.geometry.attributes.position.array.every(Number.isFinite));
    assert(model.material[1].transparent);
  }
  const silver=bed.templates.get('Fauna_Prata');
  const habitats=new DiveHabitats(scene,u,new Map([['Parati',new Mesh(silver.geometry,silver.material)]]),{islands:[]});
  await habitats.loadReference();
  const garden=new ReefGarden(habitats.reference,u);
  const ledges=habitats.reference.children[0].geometry;
  assert.equal(ledges.attributes.uv.count,ledges.attributes.position.count);
  assert(ledges.attributes.uv.array.every(Number.isFinite));
  for(const [i,fish] of garden.schools.entries()){
    const [body,fin]=fish.material;
    assert(body.isMeshPhysicalMaterial && body.clearcoat>0 && !body.transparent);
    assert(fin.transparent && !fin.depthWrite && fin.userData.reefSpecies===i);
    assert.equal(fish.geometry.groups.length,2);
    for(const {start,count,materialIndex} of fish.geometry.groups){
      for(let k=start;k<start+count;k++){
        const u=fish.geometry.attributes.uv.getX(fish.geometry.index.getX(k));
        assert.equal(u>1.5,materialIndex===1);
      }
    }
    const {photoCoord,uv}=fish.geometry.attributes;
    let mapped=0;
    for(let v=0;v<uv.count;v++){
      if(uv.getX(v)<0 || uv.getX(v)>1)continue;
      assert(photoCoord.getX(v)>0 && photoCoord.getX(v)<1);
      assert(photoCoord.getY(v)>0 && photoCoord.getY(v)<1);
      mapped++;
    }
    assert(mapped>1000);
  }
  function visit(x,y,z,time){
    camera.position.set(x,y,z);
    habitats.update(camera,time,0,1);
    garden.update(camera,time);
  }
  visit(38,-7.67,-15,0);
  camera.lookAt(45,-9.12,-15);
  const channel=habitats.referenceCollisions[0];
  for(let x=38;x<=51;x+=.1){
    const z=-15+channelAxis(x-38);
    const h=bedHeight(x,z);
    const floor=channel.ground(new Vector3(x,0,z),0,20);
    assert(floor!==null && floor<h+.05);
    const point=new Vector3(x,h+.55,z);
    const initial=point.clone();
    channel.resolve(point,.24,1);
    assert(point.distanceTo(initial)<.001);
  }
  garden.update(camera,0);
  assert(garden.group.visible);
  assert(garden.beds.every(({mesh,roots})=>mesh.count<roots.length));
  // Hysteresis may keep a different tier, but every colour and transform
  // (including fades) must return exactly once after a camera turn.
  const snapshot=()=>garden.beds.map(({mesh,distant})=>[mesh,distant].flatMap(batch=>
    Array.from({length:batch.count},(_,i)=>[
      ...batch.instanceMatrix.array.subarray(i*16,i*16+16),
      ...batch.instanceColor.array.subarray(i*3,i*3+3)
    ].join(','))
  ).sort());
  const initialBeds=snapshot();
  const rotation=camera.quaternion.clone();
  camera.rotateY(Math.PI);
  garden.update(camera,0);
  camera.quaternion.copy(rotation);
  garden.update(camera,0);
  assert.deepEqual(snapshot(),initialBeds);
  // The index may reorder instances but must never skip a visible root.
  for(const angle of [0,.37,1.5,Math.PI,-.7]){
    camera.quaternion.copy(rotation);
    camera.rotateY(angle);
    garden.update(camera,0);
    for(const bed of garden.beds){
      const ids=bed.sectors.query(garden.eye,bed.range,garden.frustum);
      const selected=new Set(ids);
      assert.equal(selected.size,ids.length);
      const point=new Vector3();
      bed.roots.forEach(([matrix],id)=>{
        if(point.setFromMatrixPosition(matrix).distanceToSquared(garden.eye)>=bed.range**2)return;
        if(garden.frustum.intersectsSphere(bed.spheres[id]))assert(selected.has(id));
      });
    }
  }
  camera.quaternion.copy(rotation);
  garden.update(camera,0);
  assert.deepEqual(snapshot(),initialBeds);
  for(const mesh of garden.group.children){
    console.log(mesh.name,mesh.count);
    assert.equal(mesh.visible,mesh.count>0);
    assert(mesh.count<=mesh.instanceMatrix.count && mesh.instanceMatrix.array.every(Number.isFinite));
    const geo=mesh.geometry;
    for(const attr of Object.values(geo.attributes)){
      assert.equal(attr.count,geo.attributes.position.count);
      assert(attr.array.every(Number.isFinite));
    }
    assert(geo.index.array.every(k=>k<geo.attributes.position.count));
  }
  const fans=garden.beds.filter(({mesh})=>mesh.name==='Gorgonia_Bonfim');
  assert.equal(fans.length,3);
  assert.notDeepEqual(fans[0].mesh.geometry.attributes.position.array,fans[1].mesh.geometry.attributes.position.array);
  const closeup=camera.clone();
  for(let j=0;j<garden.schools.length;j++)for(let t=0;t<46;t+=.25){
    garden.follow(closeup,t,j);
    const subject=garden.pose.position.clone().add(habitats.reference.position);
    closeup.updateMatrixWorld();
    assert(subject.distanceTo(closeup.position)>.55);
    subject.project(closeup);
    assert(Math.hypot(subject.x,subject.y)<.001);
    const bottom=channel.ground(closeup.position,10,25,0);
    assert(bottom!==null && closeup.position.y>bottom+.1);
  }
  const lodView=camera.clone();
  const measure=height=>{
    garden.update(lodView,0,false,height);
    return garden.group.children.reduce((result,m)=>{
      result.count+=m.count;
      result.triangles+=m.count*m.geometry.index.count/3;
      return result;
    },{count:0,triangles:0});
  };
  const lowView=measure(540),highView=measure(2160);
  assert.equal(lowView.count,highView.count);
  assert(lowView.triangles<highView.triangles);
  for(let j=0;j<garden.schools.length;j++){
    garden.follow(lodView,0,j);
    garden.update(lodView,0,false,1080);
    assert(garden.schools[j].count>0);
    assert.equal(garden.schools[j].detail.near[0],1);
  }
  garden.update(camera,0);
  const initial=garden.response.states.map(school=>school.map(f=>f.pos.clone()));
  assert(garden.schools.some(f=>f.detail.distant.count>0));
  visit(44,-8,-15,5);
  garden.schools.forEach((mesh,i)=>{
    assert(mesh.count+mesh.detail.distant.count<=initial[i].length);
    assert.notDeepEqual(garden.response.states[i].map(f=>f.pos),initial[i]);
  });
  const response=garden.response;
  const agents=response.states.flat();
  console.log('Refuges',response.shelters.length);
  let hidden=0;
  let followed,oldSpot;
  for(let frame=0;frame<900;frame++){
    camera.position.set(frame<240?44.8:35,-7.8,-15);
    if(frame===195){
      followed=agents.find(s=>s.mode==='hide');
      oldSpot=followed.refuge;
      camera.position.copy(oldSpot).add(habitats.reference.position);
    }
    garden.update(camera,5+frame/30,true);
    if(frame===195)assert(followed.refuge && followed.refuge!==oldSpot);
    hidden=Math.max(hidden,agents.filter(s=>s.mode==='hide').length);
    assert.equal(response.occupied.size,agents.filter(s=>s.refuge).length);
    for(const s of agents){
      assert(Number.isFinite(s.pos.y));
      if(s.mode==='hide')assert(s.pos.y>=response.floor(s.pos.x,s.pos.z));
    }
  }
  console.log('Hidden, still away',hidden,agents.filter(s=>s.mode!=='cruise').length);
  assert(hidden>0);
  assert(agents.every(s=>s.mode==='cruise'));
  await habitats.prepareComparison();
  u.reef.reefStrength.value=0;
  visit(44,-8,-15,6);
  assert(!garden.group.visible && habitats.original.visible);
  u.reef.reefStrength.value=1;
  visit(0,-3,56,7);
  assert(!garden.group.visible);
  const detailed=[...bed.templates.keys()].filter(k=>k.endsWith('_LOD')).map(k=>k.slice(0,-4));
  console.log('X Z altura bioma próximas distantes triângulos semLOD noCampoVisual');
  assert.equal(detailed.length,6);
  assert(detailed.includes('Alga_Oceano'));
  const times=[], covered=new Set();
  const species=new Set();
  function step(){
    const t=performance.now();
    bed.update(camera,true,7);
    times.push(performance.now()-t);
    for(const batch of bed.wildlife.batches){
      if(batch.visible)species.add(batch.name);
      assert(batch.count<=8);
      assert(batch.instanceMatrix.array.every(Number.isFinite));
    }
    assert(bed.chunks.size<=9);
  }
  function point(x,z){
    const y=bedHeight(x,z)+2.5;
    // Full detail to 14 m in shallows, tapering to 10 m below 17 m depth.
    const lodDistance=y>=-9 ? 14 : y<=-17 ? 10 : 14+(y+9)*.5;
    camera.position.set(x,y,z);
    camera.lookAt(x+7,y-1.6,z+2);
    camera.updateMatrixWorld();
    do step();while(bed.pending.length);
    scene.updateMatrixWorld();
    const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let close=0,far=0,tris=0,full=0,inside=0;
    const seen=new Set();
    for(const chunk of bed.chunks.values())for(const obj of chunk.children){
      if(!obj.isInstancedMesh)continue;
      const data=obj.userData;
      if(!data.near && !data.far)continue;
      const template=bed.templates.get(obj.name.replace(/_LOD$/,''));
      assert(template);
      if(!obj.visible)continue;
      const n=obj.geometry.index.count/3;
      tris+=n*obj.count;
      if(frustum.intersectsObject(obj))inside+=n*obj.count;
      full+=template.geometry.index.count*obj.count/3;
      if(data.near)close+=obj.count;else far+=obj.count;
      for(let i=0;i<obj.count;i++){
        const m=new Matrix4();
        obj.getMatrixAt(i,m);m.premultiply(obj.matrixWorld);
        assert(m.elements.every(Number.isFinite));
        const p=new Vector3().setFromMatrixPosition(m);
        const key=p.toArray().join(',');
        assert(!seen.has(key));seen.add(key);
        assert(p.y<bedHeight(p.x,p.z)+.001);
        const d=p.distanceTo(camera.position);
        assert(data.near?d<lodDistance+.02:d>lodDistance-.02);
        const box=obj.geometry.boundingBox.clone().applyMatrix4(m);
        if(box.max.y>-.3){
          const a=obj.geometry.attributes.position,v=new Vector3();
          for(let k=0;k<a.count;k++)assert(v.fromBufferAttribute(a,k).applyMatrix4(m).y<-.29);
        }
        covered.add(template.name);
      }
    }
    console.log([x,z,y.toFixed(2),biomeAt(x,z).name,close,far,tris,full,inside].join(' '));
    assert(close+far>0);

    bed.update(camera,false,8);
    assert(!bed.group.visible);
    return [...seen].sort();
  }
  const a=point(13,48);
  for(const [x,z] of [[28,48],[42,40],[51,32]]){
    assert.equal(bankCover(x,z),1);
    assert(bedHeight(x,z)>-5,'sand route interrupted by a drop');
  }
  assert(coastalMixture(48,21).granite>.8);
  assert(coastalMixture(43,0).reef>.8);
  assert.equal(bonfimBounds.maxX-bonfimBounds.minX,150);
  assert.equal(bonfimBounds.maxZ-bonfimBounds.minZ,150);
  for(let x=-20;x<=20;x++)for(let z=38.5;z<=73.5;z++){
    assert.equal(bankCover(x,z),1);
    assert.equal(biomeAt(x,z).name,'Banco de areia');
    assert(Math.abs(bedHeight(x,z)+4.08)<.41);
  }
  for(const chunk of bed.chunks.values())for(const mesh of chunk.children){
    const m=mesh.userData.original?.matrices;
    if(!m)continue;
    for(let i=12;i<m.length;i+=16)
      assert(bankCover(chunk.position.x+m[i],chunk.position.z+m[i+2])<1);
  }
  assert(bed.wildlife.previous.has('bonfim'));
  for(const pair of [[1,60],[80,99],[172,-300],[42,-15],[-50,-33],[238,48],[998,991],[4,-33]])point(...pair);
  assert.deepEqual(a,point(13,48));
  point(375,-370);
  assert.deepEqual(covered,new Set(detailed));
  point(13,48);
  assert.equal(bed.relief.trees.size,5);
  let contacts=0, fish=0;
  for(const group of bed.chunks.values()){
    for(const rock of group.userData.rocks||[]){
      const {x,z,root,height}=rock;
      assert(rock.tree);
      const floor=bed.relief.fishFloor(x,z,bedHeight(x,z));
      if(floor>bedHeight(x,z)+.15)fish++;
      const eye=new Vector3(x,root+height+.6,z);
      for(let j=0;j<50;j++){
        eye.y-=.05;
        const prev=eye.clone();
        bed.relief.resolve(eye,.3);
        assert(eye.toArray().every(Number.isFinite));
        if(eye.distanceTo(prev)>.001){contacts++;break;}
      }
    }
  }
  console.log('Contatos e desvios dos peixes',contacts,fish);
  assert(contacts>80 && fish>80);
  // Verify that the nose (+Z) follows each fish through a full turn,
  // including the approach to the camera and a pause.
  console.log('Fauna', [...species]);
  assert.equal(species.size,7);
  bed.life.update(camera,8-1/30,0,bed.wildlife);
  let headings=0;
  for(let frame=0;frame<480;frame++){
    const time=8+frame/30;
    const prior=bed.life.last;
    bed.life.update(camera,time,0,bed.wildlife);
    for(const [key,fish] of bed.life.last){
      const old=prior.get(key);
      if(!old)continue;
      const dx=fish.x-old.x,dz=fish.z-old.z;
      if(Math.hypot(dx,dz)<1e-6)continue;
      assert(dx*Math.sin(fish.yaw)+dz*Math.cos(fish.yaw)>0);
      assert(Number.isFinite(fish.pitch+fish.bank));
      headings++;
    }
    if(frame===240){
      const frozen=bed.life.last;
      bed.life.update(camera,time,0,bed.wildlife);
      assert.deepEqual(bed.life.last,frozen);
    }
  }
  assert(headings>1000);
  console.log('Orientações verificadas',headings);
  const wildlife=bed.wildlife;
  const turtle=[...bed.chunks.values()].flatMap(g=>g.userData.sites??[]).find(s=>s.type===0);
  assert(turtle);
  camera.position.set(turtle.x,-2,turtle.z);
  let high=-Infinity,low=Infinity;
  for(let i=0;i<160;i++){
    wildlife.update(camera,i*.5,0,[]);
    const y=wildlife.previous.get(turtle.x+','+turtle.z+',0').y;
    high=Math.max(high,y);
    low=Math.min(low,y);
  }
  console.log('Tartaruga',low,high);
  assert(high>-.15 && low<-1);
  // Exercise hunting on the reef, away from the deliberately sparse bank.
  point(-50,-33);
  bed.life.last.clear();
  bed.life.update(camera,12,0,bed.wildlife);
  const hunted=bed.life.last;
  assert(wildlife.active);
  bed.life.last=new Map();
  bed.life.update(camera,12,0);
  assert([...hunted].some(([key,f])=>Math.abs(f.x-bed.life.last.get(key).x)>.02));
  const cpu=[];
  for(let i=0;i<450;i++){
    const x=13+i*.14;
    const floor=bedHeight(x,48);
    camera.position.set(x,floor+2.5,48);
    const start=performance.now();
    bed.update(camera,true,7+i*.04);
    bed.relief.resolve(camera.position,.30);
    cpu.push(performance.now()-start);
  }
  assert.equal(bed.relief.trees.size,5);
  const collision=new WorldCollision([]);
  collision.reefRelief=bed.relief;
  for(const [cx,cz] of [[1,1],[1,2],[2,1],[2,2],[-3,3]]){
    const site=diveSite(cx,cz);
    const {x,y,z,kind}=site;
    camera.position.set(x,y+2,z);
    do step();while(bed.pending.length);
    assert.equal(bed.update(camera,true,0).name,site.name);
    const chunk=bed.chunks.get(cx+','+cz);
    assert(chunk.children.some(m=>m.name===kind && m.visible));
    console.log(kind, y);
    if(!site.solid)continue;
    for(let i=-80;i<=80;i++){
      const v=kind==='naufragio'?new Vector3(x+2+i*.025,y+1.35,z+2.5):new Vector3(x,y+1.85,z+i*.1);
      const old=v.clone();
      bed.relief.resolve(v,.3);
      assert(v.distanceTo(old)<.001,kind+' blocked at '+i);
    }
    if(kind==='caverna'){
      const pl=new Player(camera,collision,new Vector3(x,y+.2,z),0);
      pl.swimming=true;
      pl.eye.set(x,y+1.85,z);
      for(let n=0;n<1200 && pl.eye.y<-.05;n++){
        const m={forward:0,strafe:0,vertical:1,sprint:true};
        exitTunnel(pl.eye,pl.yaw,0,m);
        pl.move(1/120,m,0);
      }
      console.log('Saída',pl.eye);
      assert(pl.eye.y>=-.05);
    }
  }
  cpu.sort((a,b)=>a-b);
  console.log('Travessia em ms (mediana, p95, máximo)',cpu[225],cpu[427],cpu.at(-1));
  times.sort((a,b)=>a-b);console.log('Montagem em ms (mínimo, mediana, p95, máximo)',times[0],times[Math.floor(times.length*.5)],times[Math.floor(times.length*.95)],times.at(-1));
}
test();
