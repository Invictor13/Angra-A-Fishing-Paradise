import {Vector3,MathUtils} from 'three';
import {portrait} from '../world/ilha-velha-retrato.js';

export function villagePort(markers){
  const f=markers.fishing.clone().sub(markers.spawn).setY(0).normalize();
  const at=(u,v,y)=>markers.fishing.clone().addScaledVector(f,1200+v-46)
    .addScaledVector(new Vector3(-f.z,0,f.x),u-429).setY(markers.datum.y+y);
  return {name:'Ilha Velha',landing:at(438.41,85.85,1.01),moor:at(439.6,81.9,0)};
}

const ease=(x,a,b)=>MathUtils.smoothstep(x,a,b);
export function crossing(boat,player,body,camera,weather){
  const banner=document.getElementById('crossing');
  const progress=banner.querySelector('progress');
  const forward=new Vector3(),side=new Vector3(),seat=new Vector3(),aim=new Vector3();
  let start,from,to,face,heading;
  function begin(index){
    from=boat.ports[1-index];to=boat.ports[index];
    forward.subVectors(to.moor,from.moor).setY(0).normalize();
    side.set(-forward.z,0,forward.x);
    heading=Math.atan2(-forward.x,-forward.z);
    boat.moor(from);
    boat.aboard=true;
    boat.pose();
    start=null;
    face??=portrait({skin:0xb77a50},3);
    body.bones.get('Chest').add(face);
    for(const fin of body.finsMeshes)fin.visible=false;
    banner.hidden=false;
    banner.querySelector('strong').textContent=to.name==='Bonfim'?'Igrejinha da Bonfim':to.name;
    banner.querySelector('small').textContent=from.name+'  →  '+to.name+'   ·   '+weather.current+'   ·   '+
      [Math.floor(weather.hour),Math.floor(weather.hour%1*60)].map(n=>String(n).padStart(2,'0')).join(':');
  }

  function frame(now,dt,ready){
    start??=now;
    const t=(now-start)/1000;
    const embark=ease(t,.22,1.94),sit=ease(t,1.15,2.03);
    const arrival=ease(t,5.6,7.02);
    const exit=ease(t,7.13,8.75);
    const seated=sit*(1-ease(t,6.84,7.53));
    progress.value=Math.min(.99,t/9.05);
    banner.style.opacity=String(Math.min(1,t*4));
    // Three real-speed shots, separated by cuts over the open sea.
    const launch=ease(t,2.08,3.45);
    boat.yaw=heading+Math.PI*.5*(1-launch-arrival);
    if(t<3.45){
      const run=Math.max(0,t-2.05);
      boat.speed=run*4.6;
      boat.position.copy(from.landing).setY(from.moor.y)
        .addScaledVector(forward,1.75+run*run*2.3).addScaledVector(side,-1.06*(1-launch));
    }else if(t<5.6){
      boat.speed=6.6;
      boat.position.lerpVectors(from.moor,to.moor,.52).addScaledVector(forward,(t-3.45)*6.6);
    }else{
      boat.speed=6.5*(1-arrival);
      boat.position.copy(to.landing).setY(to.moor.y)
        .addScaledVector(forward,-1.75-5.5*(1-arrival)**2).addScaledVector(side,1.06*arrival);
    }
    boat.course=boat.yaw;
    boat.pose(dt);
    boat.model.updateMatrixWorld(true);
    seat.set(0,-.46,1.06).applyMatrix4(boat.model.matrixWorld);
    body.root.visible=true;
    const landing=t<5.6?from.landing:to.landing;
    const step=t<5.6?embark:1-exit;
    body.root.position.lerpVectors(landing,seat,step);
    body.root.position.y=MathUtils.lerp(landing.y,seat.y,ease(step,.35,1))
      +Math.sin(step*Math.PI)*.13;
    const yaw=heading+(boat.yaw-heading)*seated;
    body.root.rotation.set(boat.model.rotation.x*seated,yaw,boat.model.rotation.z*seated);
    const walk=(1-seated)*ease(t,.1,.45)*(1-ease(t,8.35,8.78));
    for(const [name,action] of body.actions){
      const weight=name==='Walk'?walk:name==='Boat_Sit'?seated:name==='Idle_Stand'?1-seated-walk:0;
      action.enabled=weight>0;
      action.setEffectiveWeight(weight);
    }
    body.mixer.update(dt);
    aim.copy(boat.position).setY(boat.model.position.y+.92);
    if(t<3.45){
      camera.position.copy(aim).addScaledVector(side,3.75+t*.55).addScaledVector(forward,3.55-t*1.55);
      camera.position.y+=1.1+t*.47;
      aim.lerp(from.landing,.38*(1-embark));
    }else if(t<5.6){
      camera.position.copy(aim).addScaledVector(side,-6.8).addScaledVector(forward,5.1-(t-3.45)*3.5);
      camera.position.y+=1.12+(t-3.45)*.66;
      aim.addScaledVector(forward,1.45);
    }else{
      camera.position.copy(aim).addScaledVector(forward,-8+arrival*4).addScaledVector(side,2.7-arrival*1.4);
      camera.position.y+=4.7-arrival*3.1;
      aim.addScaledVector(forward,3.5-2.4*arrival);
      aim.lerp(body.root.position,.48*exit);
      aim.y+=1.04*exit;
    }
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    if(t<9.05 || !ready)return false;
    body.root.visible=false;
    face.removeFromParent();
    for(const [name,action] of body.actions){
      action.enabled=true;
      action.setEffectiveWeight(body.weights.get(name)??0);
    }
    boat.moor(to);
    boat.aboard=false;
    boat.pose();
    player.place(to.landing,heading);
    camera.updateMatrixWorld();
    banner.hidden=true;
    return true;
  }
  return {begin,frame};
}
