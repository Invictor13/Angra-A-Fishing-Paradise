import {BoxGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, PointLight, Raycaster, SphereGeometry, SpotLight, Vector3} from 'three';
import {IslandCollision} from './collision.js';

// Only the 12 triangles of this moving collider need rebuilding when the leaf turns.
class HingedDoor {
  constructor(model,collision,name,width,height){
    this.door=model.getObjectByName(name);
    this.width=width;
    this.closed=this.door.quaternion.clone();
    this.hinge=this.door.getWorldPosition(new Vector3());
    this.proxy=new Mesh(new BoxGeometry(width,height,.072).translate(width/2,height/2,0));
    this.proxy.matrixAutoUpdate=false;
    this.hit=new Raycaster();
    this.hit.far=3;
    this.point=new Vector3();
    this.collision=collision;
    this.index=collision.islands.length;
    this.reset();
  }
  reset(){
    this.open=false;
    this.progress=0;
    this.pose(0);
    this.sync();
  }
  pose(t){
    this.door.quaternion.copy(this.closed);
    this.door.rotateY(-Math.PI*.5*t*t*(3-2*t));
    this.door.updateWorldMatrix(true,true);
  }
  sync(){
    this.proxy.matrix.copy(this.door.matrixWorld);
    this.proxy.matrixWorldNeedsUpdate=true;
    this.collision.islands[this.index]=new IslandCollision(this.proxy);
  }
  update(dt,player){
    const target=this.open?1:0;
    if(this.progress===target)return;
    const t=MathUtils.clamp(this.progress+(this.open?1:-1)*dt/.68,0,1);
    this.pose(t);
    const p=this.door.worldToLocal(this.point.copy(player.feet));
    if(p.y<1.87 && p.y> -1.38 && Math.hypot(p.x-MathUtils.clamp(p.x,0,this.width),p.z)<.249){
      this.pose(this.progress);
      return;
    }
    this.progress=t;
    this.sync();
  }
  interaction(camera){
    if(camera.position.distanceToSquared(this.hinge)>18)return null;
    this.hit.setFromCamera({x:0,y:0},camera);
    const hit=this.hit.intersectObject(this.door,true)[0];
    if(!hit || this.collision.islands[0].tree.rayIntersect(this.hit.ray)?.distance<hit.distance-.04)return null;
    return {door:this,hit:hit.point,label:this.open?'para fechar a porta':'para abrir a porta'};
  }
}

export class Chapel {
  constructor(scene,model,collision){
    this.main=new HingedDoor(model,collision,'Porta_Bonfim',1.29,1.83);
    this.lavabo=new HingedDoor(model,collision,'Porta_Lavabo',1.056,1.61);
    const verde=model.getObjectByName('Porta_Verde');
    this.sacristia=verde?new HingedDoor(model,collision,'Porta_Verde',verde.userData.width||1.06,verde.userData.height||1.88):null;
    this.lamps=['Cais','Patio','Nave','Varanda_A','Varanda_B'].map((tag,i)=>{
      const lamp=model.getObjectByName('Luz_'+tag);
      lamp.material=lamp.material.clone();
      lamp.material.emissive.setHex(i===0?0xffebbc:0xffc374);
      const bulb=new PointLight(i===0?0xffebcf:0xffd197,0,i===2?4.6:i>2?5.7:9,2);
      lamp.getWorldPosition(bulb.position);
      bulb.position.y-=i===2?.24:.13;
      scene.add(bulb);
      return {bulb,lamp,inside:i===2, veranda:i>2};
    });
    this.lamps.push(createBathroomLamp(scene));
    this.floodlight=createRearWallFloodlight(scene,model);
  }

  illuminate(day){
    const night=1-MathUtils.smoothstep(day,.05,.78);
    for(const {lamp,bulb,inside,veranda} of this.lamps){
      bulb.intensity=inside?4+night*14:night*(veranda?24:38);
      lamp.material.emissiveIntensity=inside?.82+night*1.2:night*2.1;
    }
    if(this.floodlight){
      this.floodlight.spot.intensity=night*64;
      this.floodlight.lens.material.emissiveIntensity=.08+night*2.6;
    }
  }


  reset(){this.main.reset();this.lavabo.reset();this.sacristia?.reset();}
  update(dt,player){this.main.update(dt,player);this.lavabo.update(dt,player);this.sacristia?.update(dt,player);}
  interaction(camera){
    return this.main.interaction(camera)
      ?? this.lavabo.interaction(camera)
      ?? this.sacristia?.interaction(camera)
      ?? null;
  }
}

function createBathroomLamp(scene){
  const fixture=new Group();
  fixture.name='Luz_Banheiro';
  fixture.position.set(-10.70,4.02,-5.94);

  const brass=new MeshStandardMaterial({color:0xb8964e,roughness:.36,metalness:.72});
  const base=new Mesh(new CylinderGeometry(.10,.12,.028,16),brass);
  base.position.y=-.014;
  fixture.add(base);

  const globeMat=new MeshStandardMaterial({
    color:0xf6f0e4,
    emissive:0xffca7a,
    emissiveIntensity:.82,
    roughness:.22,
  });
  const dome=new Mesh(new SphereGeometry(.095,16,12),globeMat);
  dome.scale.set(1,.72,1);
  dome.position.y=-.055;
  fixture.add(dome);
  scene.add(fixture);

  const bulb=new PointLight(0xffd7a1,4,7.8,1.7);
  bulb.position.set(-10.70,3.76,-5.94);
  scene.add(bulb);
  return {bulb,lamp:dome,inside:true,veranda:false};
}

function createRearWallFloodlight(scene,model){
  const wall=model.getObjectByName('Muro_|_lateral_da_praia,_trecho_dos_fundos');
  const mount=new Vector3(3.85,2.55,-7.05);
  const aim=new Vector3(-2.8,3.15,-8.8);
  if(wall){
    wall.updateMatrixWorld(true);
    const wb=wall.geometry.boundingBox??(wall.geometry.computeBoundingBox(),wall.geometry.boundingBox);
    const center=wb.getCenter(new Vector3()).applyMatrix4(wall.matrixWorld);
    mount.set(center.x,2.55,center.z);
  }

  const rig=new Group();
  rig.name='Holofote_Muro';
  rig.position.copy(mount);

  const metal=new MeshStandardMaterial({color:0x272a30,roughness:.44,metalness:.68});
  const basePlate=new Mesh(new BoxGeometry(.14,.024,.14),metal);
  basePlate.position.y=.012;
  rig.add(basePlate);

  const stem=new Mesh(new CylinderGeometry(.024,.03,.11,10),metal);
  stem.position.y=.075;
  rig.add(stem);

  const head=new Group();
  head.position.set(0,.145,0);
  rig.add(head);
  scene.add(rig);
  rig.updateMatrixWorld(true);
  head.lookAt(aim);

  const housing=new Mesh(new BoxGeometry(.28,.19,.13),metal);
  housing.castShadow=true;
  head.add(housing);

  const visor=new Mesh(new BoxGeometry(.30,.022,.08),metal);
  visor.position.set(0,.095,.09);
  visor.rotation.x=.14;
  head.add(visor);

  const lensMat=new MeshStandardMaterial({
    color:0xeef4f8,
    emissive:0xffe4b5,
    emissiveIntensity:.08,
    roughness:.18,
    metalness:.1,
  });
  const lens=new Mesh(new BoxGeometry(.24,.15,.018),lensMat);
  lens.position.z=.068;
  head.add(lens);

  const spot=new SpotLight(0xffe5bd,0,32,.72,.62,1.3);
  const fwd=aim.clone().sub(mount).normalize();
  spot.position.copy(mount).addScaledVector(fwd,.20);
  spot.position.y+=.15;
  spot.target.position.copy(aim);
  scene.add(spot);
  scene.add(spot.target);
  return {rig,lens,spot};
}
