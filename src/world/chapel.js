import {BoxGeometry, MathUtils, Mesh, PointLight, Raycaster, Vector3} from 'three';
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
  }

  illuminate(day){
    const night=1-MathUtils.smoothstep(day,.05,.78);
    for(const {lamp,bulb,inside,veranda} of this.lamps){
      bulb.intensity=inside?3+night*13:night*(veranda?24:38);
      lamp.material.emissiveIntensity=inside?.72+night:night*2.1;
    }
  }


  reset(){this.main.reset();this.lavabo.reset();}
  update(dt,player){this.main.update(dt,player);this.lavabo.update(dt,player);}
  interaction(camera){return this.main.interaction(camera) ?? this.lavabo.interaction(camera);}
}
