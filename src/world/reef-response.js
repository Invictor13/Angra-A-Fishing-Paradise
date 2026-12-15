import { Vector3,Quaternion,Euler } from 'three';
import { channelAxis } from './reef-channel.js';
import { randomAt } from './seabed-field.js';

// Local reef coordinates. Reserve a different gap for each startled fish.
export class ReefResponse {
  constructor(rock,beds,schools){
    this.floor=rock.geometry.userData.clearance;
    this.shelters=[];
    for(const {mesh,roots} of beds){
      if(!/Gorgonia|Coral/.test(mesh.name))continue;
      for(const [matrix] of roots){
        const p=new Vector3().setFromMatrixPosition(matrix);
        const side=p.z-channelAxis(p.x);
        if(p.x<2 || p.x>13 || Math.abs(side)<1.4 || Math.abs(side)>3.15)continue;
        p.z-=Math.sign(side)*.26;
        p.y=this.floor(p.x,p.z)+.23;
        if(p.y> -7.25 || p.y< -10.8 || this.shelters.some(q=>q.distanceToSquared(p)<.33**2))continue;
        this.shelters.push(p);
      }
    }
    this.occupied=new Set();
    this.states=schools.map((school,j)=>Array.from({length:school.count},(_,i)=>({
      pos:new Vector3(),orientation:new Quaternion(),goal:new Vector3(),
      refuge:null,mode:'cruise',hold:0,lag:.05+.32*randomAt(i,j,342),delay:0
    })));
    this.delta=new Vector3();
    this.rot=new Euler(0,0,0,'YXZ');
    this.turn=new Quaternion();
    this.lastTime=null;
  }

  select(state,eye){
    const p=state.pos;
    let best=Infinity,chosen=null;
    for(const q of this.shelters){
      if(this.occupied.has(q) || q.distanceToSquared(eye)<1.9**2)continue;
      const route=p.distanceTo(q);
      const away=this.delta.subVectors(q,p);
      const toward=(away.x*(eye.x-p.x)+away.z*(eye.z-p.z))/Math.max(.01,route);
      const score=route+.65*Math.abs(q.x-p.x)+2*Math.max(0,toward)+3*Math.max(0,3-q.distanceTo(eye));
      if(score<best){best=score;chosen=q;}
    }
    if(chosen)this.occupied.add(chosen);
    state.refuge=chosen;
  }

  begin(time,eye,active){
    this.dt=this.lastTime===null?0:Math.min(.15,Math.max(0,time-this.lastTime));
    this.lastTime=active?time:null;
    this.reset=!active || !this.active;
    this.active=active;
    if(this.reset)this.occupied.clear();
    this.eye=eye;
    // Neighbours notice a startled schoolmate before the diver reaches them.
    for(const school of this.states){
      school.alert=active && school.some(s=>s.pos.distanceToSquared(eye)<2.65**2);
    }
  }

  move(pose,j,i){
    const school=this.states[j],s=school[i],p=s.pos,eye=this.eye,dt=this.dt;
    if(this.reset){
      p.copy(pose.position);s.orientation.copy(pose.quaternion);
      s.mode='cruise';s.refuge=null;s.delay=0;s.hold=0;
      return;
    }
    const distance=p.distanceTo(eye);
    const danger=distance<2.85 || (school.alert && distance<5.3);
    if(s.refuge && s.refuge.distanceTo(eye)<1.35){
      // A diver following a fish into cover forces a second escape.
      this.occupied.delete(s.refuge);
      s.refuge=null;
      s.mode='return';
      s.delay=1;
    }
    if(!s.refuge){
      s.delay=danger?s.delay+dt:0;
      if(distance<1.65 || s.delay>s.lag){
        this.select(s,eye);
        if(s.refuge){s.mode='flee';s.hold=1.8+s.lag*5;s.deadline=this.lastTime+6;}
      }
    }
    if(s.refuge){
      if(distance<3.4 || s.refuge.distanceTo(eye)<3.2)s.hold=Math.max(1.6,s.hold);
      else if(s.mode==='hide' || this.lastTime>s.deadline)s.hold-=dt;
      if(s.hold<=0){
        this.occupied.delete(s.refuge);s.refuge=null;s.mode='return';s.delay=0;
      }
    }
    if(!s.refuge && s.mode==='cruise'){
      p.copy(pose.position);s.orientation.copy(pose.quaternion);
      return;
    }
    const goal=s.goal.copy(s.refuge??pose.position);
    if(s.refuge){
      goal.y+=.045*Math.sin(this.lastTime*2.4+i);
      const away=this.delta.subVectors(p,eye);
      if(distance<1.55)goal.addScaledVector(away,(1.55-distance)*2/Math.max(.1,distance));
    }
    for(const other of school){
      if(other===s)continue;
      const d=this.delta.subVectors(p,other.pos);
      const len=d.length();
      if(len<.31)goal.addScaledVector(d,(.31-len)*1.3/Math.max(.01,len));
    }
    const dir=this.delta.subVectors(goal,p);
    const speed=s.refuge?2.8+2*s.lag:2.05;
    const len=dir.length();
    dir.multiplyScalar(Math.min(1-Math.exp(-dt*5),speed*dt/Math.max(.001,len)));
    // Keep a clearance margin across each step, including steep ledges.
    const floor=this.floor(p.x+dir.x,p.z+dir.z)+.17;
    if(p.y+dir.y<floor){
      if(floor-p.y>speed*dt){dir.x=0;dir.z=0;}
      dir.y=Math.min(speed*dt,floor-p.y);
    }
    p.add(dir);
    if(s.refuge && p.distanceTo(s.refuge)<.31)s.mode='hide';
    if(!s.refuge && p.distanceTo(pose.position)<.22){
      p.lerp(pose.position,1-Math.exp(-dt*9));
      s.orientation.slerp(pose.quaternion,1-Math.exp(-dt*8));
      if(p.distanceTo(pose.position)<.06)s.mode='cruise';
    }else if(dir.lengthSq()>1e-8 && len>.11){
      this.rot.set(-Math.atan2(dir.y,Math.hypot(dir.x,dir.z)),Math.atan2(dir.x,dir.z),0);
      s.orientation.slerp(this.turn.setFromEuler(this.rot),1-Math.exp(-dt*9));
    }
    pose.position.copy(p);
    pose.quaternion.copy(s.orientation);
  }
}

