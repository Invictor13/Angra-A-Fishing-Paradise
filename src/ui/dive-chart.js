import { Vector3 } from 'three';
import { bedVertex,bedHeight,offshoreSite,graniteSite,meadowSite,slopeSite,gorgeSite,diveSite } from '../world/seabed-field.js';
import { referenceReef } from '../world/dive-habitats.js';

export const destinations=[
  {...offshoreSite(-4,54),x:-4,z:54},graniteSite,referenceReef,meadowSite,slopeSite,gorgeSite,
  diveSite(1,1),diveSite(1,2),diveSite(2,1),diveSite(2,2),diveSite(-3,3)
];

export function bearing(origin,forward,target){
  const dx=target.x-origin.x,dz=target.z-origin.z;
  const distance=Math.hypot(dx,dz);
  const turn=Math.atan2(forward.x*dz-forward.z*dx,forward.x*dx+forward.z*dz);
  return {distance,turn,arrived:distance<=5};
}

const left=-180,top=-65,width=360,height=200;
const inside=(x,z)=>x>=left && x<=left+width && z>=top && z<=top+height;
const locate=(el,x,z)=>{
  el.style.left=(x-left)/width*100+'%';
  el.style.top=(z-top)/height*100+'%';
};

// Sample the same one-metre height grid used by the ocean, once on first open.
function drawChart(canvas){
  const ctx=canvas.getContext('2d');
  const map=ctx.createImageData(width,height);
  const palette=[[64,168,163],[38,136,145],[24,108,126],[17,85,111],[13,65,91],[9,49,73],[7,38,60]];
  const bands=new Int16Array(width*height);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const k=j*width+i;
    const d=-bedVertex(i+left,j+top);
    const band=bands[k]=Math.max(0,Math.floor(d/5));
    const rgb=d<=0?[181,173,125]:palette[Math.min(band,6)];
    const contour=(i && bands[k-1]!==band)||(j && bands[k-width]!==band);
    const light=contour?17:((i+left)%50===0 || (j+top)%50===0)?11:0;
    for(let c=0;c<3;c++)map.data[k*4+c]=rgb[c]+light;
    map.data[k*4+3]=255;
  }
  ctx.putImageData(map,0,0);
}

export class DiveChart{
  constructor(onChange){
    const el=id=>document.getElementById(id);
    this.panel=el('chart-map');
    this.player=el('chart-player');
    this.course=el('chart-course');
    this.choice=el('chart-destination');
    this.detail=el('chart-detail');
    this.onChange=onChange;
    this.forward=new Vector3();
    this.selected=0;
    this.target=null;
    this.pins=destinations.map((site,i)=>{
      const pin=document.createElement('button');
      locate(pin,site.x,site.z);
      pin.textContent=i+1;
      pin.title=site.name;
      pin.setAttribute('aria-label',site.name);
      pin.onclick=()=>this.select(i);
      this.panel.append(pin);
      this.choice.add(new Option((i+1)+' · '+site.name,i));
      return pin;
    });
    this.choice.onchange=()=>this.select(this.choice.selectedIndex);
    this.action=el('chart-action');
    this.action.onclick=()=>{
      const chosen=destinations[this.selected];
      this.target=this.target===chosen?null:chosen;
      this.select(this.selected);
      this.onChange?.(this.target);
    };
  }

  open(camera,records){
    this.camera=camera;
    this.records=records;
    if(!this.drawn){
      drawChart(this.panel.querySelector('canvas'));
      this.drawn=true;
    }
    const {x,z}=camera.position;
    this.player.hidden=!inside(x,z);
    locate(this.player,x,z);
    camera.getWorldDirection(this.forward);
    this.player.style.rotate=Math.atan2(this.forward.x,-this.forward.z)+'rad';
    this.select(this.selected);
  }

  select(index){
    this.selected=this.choice.selectedIndex=index;
    const site=destinations[index];
    const {x,z}=this.camera.position;
    const found=this.records.discoveries??[];
    this.pins.forEach((pin,i)=>{
      pin.setAttribute('aria-pressed',String(i===index));
      pin.classList.toggle('known',found.includes(destinations[i].name));
      pin.classList.toggle('guided',destinations[i]===this.target);
    });
    const dist=Math.round(Math.hypot(x-site.x,z-site.z));
    const depth=Math.max(0,-bedHeight(site.x,site.z)).toFixed(1).replace('.',',');
    this.detail.textContent=dist+' m de distância · Fundo ≈ '+depth+' m · '+
      (found.includes(site.name)?'Descoberto':'Por explorar')+(inside(x,z)?'':' · Você está fora da carta');
    this.action.textContent=this.target===site?'Encerrar guia':this.target?'Trocar destino':'Guiar até aqui';
    this.course.style.display=this.target?'block':'none';
    if(this.target){
      const line=this.course.querySelector('line');
      for(const [key,value] of Object.entries({x1:x,y1:z,x2:this.target.x,y2:this.target.z}))line.setAttribute(key,value);
    }
  }

  guidance(camera){
    if(!this.target || !camera)return null;
    camera.getWorldDirection(this.forward);
    const info=bearing(camera.position,this.forward,this.target);
    const yaw=Math.atan2(this.forward.x,-this.forward.z);
    return {target:this.target,yaw,...info};
  }

  heading(camera){
    if(!camera)return 0;
    camera.getWorldDirection(this.forward);
    return Math.atan2(this.forward.x,-this.forward.z);
  }

  update(){}
}
