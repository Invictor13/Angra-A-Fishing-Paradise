export class Dive {
  constructor(meter) {
    this.capacity=150;
    this.strength=1;
    this.efficiency=1;
    this.meter=meter;
    this.reset();
  }

  reset(){
    this.signature=null;
    this.air=1;
    this.lamp=false;
    this.submerged=false;
    this.rescue=false;
    this.breath=0;
    this.meter.hidden=true;
    this.meter.parentElement.classList.remove('diving');
  }

  update(dt,depth,movement,pace,toggle){
    const was=this.submerged;
    this.submerged=depth>(was ? .045 : .18);
    this.exhale=false;
    this.warning=false;
    if(this.submerged){
      if(toggle)this.lamp=!this.lamp;
      const effort=Math.min(1,(pace+Math.abs(movement.vertical)*2)/3);
      const before=this.air;
      const burn = 1 + effort * (movement.sprint ? .65 : .23) * (this.efficiency ?? 1);
      this.air=Math.max(0,this.air-dt*burn/this.capacity);
      this.warning=(before>.25 && this.air<=.25)||(before>.1 && this.air<=.1);
      this.breath-=dt;
      if(this.breath<=0){
        this.exhale=true;
        this.breath=3.45-effort*.78-(this.air<.25 ? .65 : 0);
      }
      if(this.air===0)this.rescue=true;
    }else{
      this.air=Math.min(1,this.air+dt/10);
      this.breath=0;
      if(this.air>=.2)this.rescue=false;
    }
    if(this.rescue){
      movement.vertical=1;
      movement.sprint=true;
    }
    const show=this.submerged||this.air<.999;
    const state=Math.ceil(this.air*100);
    const signature=state+':'+this.submerged+':'+this.lamp+':'+this.rescue+':'+show;
    if(signature===this.signature)return;
    this.signature=signature;
    const m=this.meter;
    m.hidden=!show;
    m.parentElement.classList.toggle('diving',this.submerged);
    m.classList.toggle('low',this.air<=.25);
    m.classList.toggle('lit',this.lamp && this.submerged);
    m.style.setProperty('--air',state+'%');
    m.setAttribute('aria-valuenow',String(state));
    m.querySelector('b').textContent=this.rescue?'↑':state+'%';
  }
}
