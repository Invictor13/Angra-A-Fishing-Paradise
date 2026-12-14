// Animate only on emergence. Keep the optical center clear for fishing.
export class Lens {
  constructor(){
    this.wet=false;
    this.layer=document.createElement('div');
    this.layer.style.cssText='position:fixed;inset:0;pointer-events:none;overflow:hidden;opacity:0;z-index:1';
    this.layer.setAttribute('aria-hidden','true');
    document.body.append(this.layer);
    for(let i=0;i<24;i++){
      const drop=document.createElement('i');
      const size=3+Math.random()**2*15;
      const x=(i%2?66:1)+Math.random()*32;
      drop.style.cssText='position:absolute;border-radius:57% 43% 52% 48%;background:radial-gradient(ellipse at 34% 20%,#fff9,transparent 23%,#00263825 64%,#d4ffff7a);box-shadow:0 1px 2px #05374055';
      Object.assign(drop.style,{left:x+'%',top:Math.random()*95+'%',width:size+'px',height:size*1.22+'px'});
      this.layer.append(drop);
    }
  }
  update(active,immersion){
    if(!active || immersion>.88){
      if(!this.wet || !active)this.effect?.cancel();
      this.wet=active;
    }else if(this.wet && immersion<.08){
      this.wet=false;
      this.effect=this.layer.animate([{opacity:.84,transform:'translateY(-2%)'},{opacity:0,transform:'translateY(7%)'}],
        {duration:1850,easing:'ease-out'});
    }
  }
}
