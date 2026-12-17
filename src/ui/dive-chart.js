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

const width=360,height=200;
const regions=['Igrejinha da Bonfim','Ilha Velha'];
const islandSites=()=>[[1220,65],[1200,-130],[1300,-352],[1530,-394],[1790,-173],[1850,110],[1720,412],[1420,465],[1210,254]]
  .map(([x,z])=>({...offshoreSite(x,z),x,z})).filter(p=>p.name && bedHeight(p.x,p.z)<-1);

function worldChart(canvas){
  const ctx=canvas.getContext('2d');
  const sea=ctx.createLinearGradient(0,0,540,300);
  sea.addColorStop(0,'#184e5d');sea.addColorStop(1,'#092b43');
  ctx.fillStyle=sea;ctx.fillRect(0,0,540,300);
  for(let y=0;y<300;y+=2)for(let x=0;x<540;x+=2){
    const h=bedVertex((x-97)*4.5,(y-135)*4.5);
    if(h< -12)continue;
    ctx.fillStyle=h>44?'#557b52':h>3?'#83a76b':h>0?'#eed6a0':h> -4?'#54ada5':'#287484';
    ctx.fillRect(x,y,2,2);
  }
  ctx.strokeStyle='#ffffff17';
  for(let i=0;i<540;i+=45){ctx.strokeRect(i,0,1,300);ctx.strokeRect(0,i,540,1);}
  ctx.strokeStyle='#ffe3ac';ctx.setLineDash([6,6]);ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(97,135);ctx.quadraticCurveTo(225,215,372,149);ctx.stroke();
  ctx.fillStyle='#daefea';ctx.font='bold 12px system-ui';ctx.fillText('N ↑',510,22);
  ctx.fillText('1,2 km',215,198);
}
const left=-180,top=-65;
const inside=(x,z)=>x>=left && x<=left+width && z>=top && z<=top+height;
const locate=(el,x,z)=>{
  el.style.left=(x-left)/width*100+'%';
  el.style.top=(z-top)/height*100+'%';
};

// Sample the same one-metre height grid used by the ocean, once on first open.
function drawChart(canvas,region,river){
  const ctx=canvas.getContext('2d');
  const map=ctx.createImageData(width,height);
  const palette=[[64,168,163],[38,136,145],[24,108,126],[17,85,111],[13,65,91],[9,49,73],[7,38,60]];
  const bands=new Int16Array(width*height);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const k=j*width+i;
    const d=region?-bedVertex(600+i*5,-440+j*5):-bedVertex(i+left,j+top);
    const band=bands[k]=Math.max(0,Math.floor(d/5));
    const rgb=d< -6?[108,146,87]:d<=0?[181,173,125]:palette[Math.min(band,6)];
    const contour=(i && bands[k-1]!==band)||(j && bands[k-width]!==band);
    const light=contour?17:((i+left)%50===0 || (j+top)%50===0)?11:0;
    for(let c=0;c<3;c++)map.data[k*4+c]=rgb[c]+light;
    map.data[k*4+3]=255;
  }
  ctx.putImageData(map,0,0);
  if(region && river){
    ctx.fillStyle='#43b6b2';
    for(const p of river){
      ctx.beginPath();
      ctx.arc((p.x-600)/5,(p.z+440)/5,p.r/5,0,Math.PI*2);
      ctx.fill();
    }
  }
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
    this.local=document.getElementById('chart');
    this.world=el('world-map');
    this.tabs=[el('chart-local'),el('chart-world')];
    this.tabs.forEach((btn,i)=>btn.onclick=()=>this.view(i));
    this.ports=[el('world-bonfim'),el('world-velha')];
    this.ports.forEach((btn,i)=>btn.onclick=()=>this.route(i));
    this.go=el('crossing-go');
    this.go.onclick=()=>{if(this.destination!==this.region)this.travel?.(this.destination);};
    this.action=el('chart-action');
    this.action.onclick=()=>{
      const chosen=this.sites[this.selected];
      this.target=this.target===chosen?null:chosen;
      this.select(this.selected);
      this.onChange?.(this.target);
    };
  }

  view(world){
    this.world.hidden=!world;
    this.local.hidden=!!world;
    this.tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===world)));
    this.local.parentElement.querySelector('footer small').textContent=world?'Travessia de barco · cerca de 9 s':'O ponto marcado guia a bússola (2)';
    if(world){
      if(!this.plotted)worldChart(this.world.querySelector('canvas'));
      this.plotted=true;
      this.route(1-this.region);
    }
  }

  route(i){
    this.destination=i;
    this.ports.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
    this.go.disabled=i===this.region;
    this.go.textContent=this.go.disabled?'Região atual':'Viajar para '+regions[i];
    document.getElementById('crossing-info').textContent='Você está em '+regions[this.region]+'. '+(this.go.disabled?'Selecione a outra ilha.':'Embarque pelo píer da região e desembarque em '+regions[i]+'.');
  }

  project(x,z){
    return this.region?[(x-600)/5+left,(z+440)/5+top]:[x,z];
  }

  populate(){
    this.pins?.forEach(pin=>pin.remove());
    this.choice.replaceChildren();
    this.sites=this.region?(this.islandSites??=islandSites()):destinations;
    if(this.region && this.river && !this.sites.some(p=>p.inland)){
      for(const [index,name] of [[620,'Lago da Mata'],[100,'Cachoeira Alta'],[774,'Rio da Ilha Velha']]){
        const p=this.river[index],q=this.river[index+1];
        const scale=(p.r+2)/Math.hypot(q.x-p.x,q.z-p.z);
        this.sites.push({name,inland:true,x:p.x-(q.z-p.z)*scale,z:p.z+(q.x-p.x)*scale});
      }
    }
    this.pins=this.sites.map((site,i)=>{
      const pin=document.createElement('button');
      locate(pin,...this.project(site.x,site.z));
      pin.textContent=i+1;
      pin.title=site.name;
      pin.setAttribute('aria-label',site.name);
      pin.onclick=()=>this.select(i);
      this.panel.append(pin);
      this.choice.add(new Option((i+1)+' · '+site.name,i));
      return pin;
    });
    this.choice.onchange=()=>this.select(this.choice.selectedIndex);
  }

  open(camera,records){
    this.camera=camera;
    this.records=records;
    const {x,z}=camera.position;
    const region=Number(x>635);
    if(this.region!==region){
      this.region=region;
      this.populate();
      drawChart(this.panel.querySelector('canvas'),region,this.river);
      this.panel.querySelector('canvas').setAttribute('aria-label','Profundidades · '+regions[region]);
      this.panel.querySelector('.chart-scale').textContent=region?'250 m':'50 m';
      this.selected=0;
    }
    this.local.parentElement.querySelector('header small').textContent='ANGRA · '+regions[region];
    this.view(0);
    const [a,b]=this.project(x,z);
    this.player.hidden=!inside(a,b);
    locate(this.player,a,b);
    camera.getWorldDirection(this.forward);
    this.player.style.rotate=Math.atan2(this.forward.x,-this.forward.z)+'rad';
    this.select(this.selected);
  }

  select(index){
    this.selected=this.choice.selectedIndex=index;
    const site=this.sites[index];
    const {x,z}=this.camera.position;
    const found=this.records.discoveries??[];
    this.pins.forEach((pin,i)=>{
      pin.setAttribute('aria-pressed',String(i===index));
      pin.classList.toggle('known',found.includes(this.sites[i].name));
      pin.classList.toggle('guided',this.sites[i]===this.target);
    });
    const dist=Math.round(Math.hypot(x-site.x,z-site.z));
    const depth=Math.max(0,-bedHeight(site.x,site.z)).toFixed(1).replace('.',',');
    this.detail.textContent=site.inland?dist+' m de distância · Margem · '+site.name:dist+' m de distância · Fundo ≈ '+depth+' m · '+
      (found.includes(site.name)?'Descoberto':'Por explorar')+(inside(...this.project(x,z))?'':' · Você está fora da carta');
    this.action.textContent=this.target===site?'Encerrar guia':this.target?'Trocar destino':'Guiar até aqui';
    this.course.style.display=this.sites.includes(this.target)?'block':'none';
    if(this.sites.includes(this.target)){
      const line=this.course.querySelector('line');
      const [x1,y1]=this.project(x,z),[x2,y2]=this.project(this.target.x,this.target.z);
      for(const [key,value] of Object.entries({x1,y1,x2,y2}))line.setAttribute(key,value);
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
