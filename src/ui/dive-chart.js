import { Vector3 } from 'three';
import { bedVertex,bedHeight,offshoreSite,graniteSite,meadowSite,slopeSite,gorgeSite,diveSite } from '../world/seabed-field.js';
import { referenceReef } from '../world/dive-habitats.js';
import { placeThumbnail } from './place-thumbs.js';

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

function drawCompassRose(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#5c4126aa';
  ctx.fillStyle = '#5c4126cc';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.18);
    ctx.lineTo(r * 0.22, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.18);
    ctx.lineTo(-r * 0.22, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  ctx.font = 'bold 9px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -r * 1.32);
  ctx.restore();
}

function worldChart(canvas){
  const ctx=canvas.getContext('2d');
  const sea=ctx.createLinearGradient(0,0,540,300);
  sea.addColorStop(0,'#1e7b96');sea.addColorStop(0.55,'#145b78');sea.addColorStop(1,'#0b3952');
  ctx.fillStyle=sea;ctx.fillRect(0,0,540,300);
  for(let y=0;y<300;y+=2)for(let x=0;x<540;x+=2){
    const h=bedVertex((x-97)*4.5,(y-135)*4.5);
    if(h< -8)continue;
    ctx.fillStyle=h>44?'#2e6e3e':h>3?'#4a8e4d':h>0?'#ebd7a7':h> -3?'#39aab5':'#1d788f';
    ctx.fillRect(x,y,2,2);
  }
  // Highlight Igrejinha da Bonfim landmass & chapel landmark
  ctx.fillStyle='#45a8b0';
  ctx.beginPath();ctx.ellipse(97,135,38,24,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#ebd7a7';
  ctx.beginPath();ctx.ellipse(97,134,26,15,-0.15,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#4a8e4d';
  ctx.beginPath();ctx.ellipse(96,133,18,10,-0.15,0,Math.PI*2);ctx.fill();
  // Chapel miniature on Bonfim
  ctx.fillStyle='#f5f2eb';ctx.fillRect(91,126,12,8);
  ctx.fillStyle='#b34d34';ctx.fillRect(90,123,14,4);
  ctx.strokeStyle='#ffffff22';
  for(let i=0;i<540;i+=45){ctx.strokeRect(i,0,1,300);ctx.strokeRect(0,i,540,1);}
  ctx.strokeStyle='#ffe082';ctx.setLineDash([6,6]);ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(97,135);ctx.quadraticCurveTo(225,215,372,149);ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle='#fff3c4';ctx.font='italic bold 12px Georgia, serif';
  ctx.fillText('~ 1,2 km ~',205,198);
  drawCompassRose(ctx,495,46,16);
}
const left=-180,top=-65;
const inside=(x,z)=>x>=left && x<=left+width && z>=top && z<=top+height;
const locate=(el,x,z)=>{
  el.style.left=(x-left)/width*100+'%';
  el.style.top=(z-top)/height*100+'%';
};

// Colorful bathymetric nautical chart with crisp depth contours & compass rose.
function drawChart(canvas,region,river){
  const ctx=canvas.getContext('2d');
  const map=ctx.createImageData(width,height);
  const palette=[[69,184,191],[47,155,173],[32,126,153],[23,99,131],[17,76,109],[13,57,87],[10,42,68]];
  const bands=new Int16Array(width*height);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const k=j*width+i;
    const d=region?-bedVertex(600+i*5,-440+j*5):-bedVertex(i+left,j+top);
    const band=bands[k]=Math.max(0,Math.floor(d/5));
    const rgb=d< -6?[66,133,69]:d<=0?[230,208,156]:palette[Math.min(band,6)];
    const contour=(i && bands[k-1]!==band)||(j && bands[k-width]!==band);
    const grid=((i+left)%60===0 || (j+top)%60===0);
    const shade=contour?-26:grid?-10:0;
    for(let c=0;c<3;c++)map.data[k*4+c]=Math.max(0,Math.min(255,rgb[c]+shade));
    map.data[k*4+3]=255;
  }
  ctx.putImageData(map,0,0);
  if(region && river){
    ctx.fillStyle='#59c7cc';
    for(const p of river){
      ctx.beginPath();
      ctx.arc((p.x-600)/5,(p.z+440)/5,p.r/5,0,Math.PI*2);
      ctx.fill();
    }
  }
  drawCompassRose(ctx,width-26,28,12);
}

export class DiveChart{
  constructor(onChange){
    const el=id=>document.getElementById(id);
    this.panel=el('chart-map');
    this.player=el('chart-player');
    this.course=el('chart-course');
    this.tooltip=el('chart-tooltip');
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
  }

  view(world){
    this.world.hidden=!world;
    this.local.hidden=!!world;
    this.tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===world)));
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
  }

  project(x,z){
    return this.region?[(x-600)/5+left,(z+440)/5+top]:[x,z];
  }

  populate(){
    this.pins?.forEach(pin=>pin.remove());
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
      pin.setAttribute('aria-label',site.name);
      pin.onclick=()=>{
        this.target=this.target===site?null:site;
        this.select(i);
        this.showTip(i);
        this.onChange?.(this.target);
      };
      pin.onmouseenter=()=>this.showTip(i);
      pin.onfocus=()=>this.showTip(i);
      pin.onmouseleave=()=>{if(this.tooltip)this.tooltip.hidden=true;};
      pin.onblur=()=>{if(this.tooltip)this.tooltip.hidden=true;};
      this.panel.append(pin);
      return pin;
    });
  }

  showTip(index){
    if(!this.tooltip || !this.camera)return;
    const site=this.sites[index];
    const {x,z}=this.camera.position;
    const dist=Math.round(Math.hypot(x-site.x,z-site.z));
    const depth=Math.max(0,-bedHeight(site.x,site.z)).toFixed(1).replace('.',',');
    const found=(this.records?.discoveries??[]).includes(site.name);
    const thumb=found?`<img class="chart-tip-img" src="${placeThumbnail(site.name)}" alt="${site.name}">`:'';
    this.tooltip.innerHTML=`${thumb}<strong>${site.name}</strong><small>${dist} m · ${site.inland?'Margem':'Fundo '+depth+' m'}</small>`;
    const [px,pz]=this.project(site.x,site.z);
    locate(this.tooltip,px,pz);
    this.tooltip.classList.toggle('is-below',(pz-top)/height<0.38);
    this.tooltip.hidden=false;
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
      this.panel.querySelector('canvas').setAttribute('aria-label','Carta náutica · '+regions[region]);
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
    if(this.tooltip)this.tooltip.hidden=true;
    this.select(this.selected);
  }

  select(index){
    this.selected=index;
    const {x,z}=this.camera.position;
    const found=this.records.discoveries??[];
    this.pins.forEach((pin,i)=>{
      pin.setAttribute('aria-pressed',String(this.sites[i]===this.target));
      pin.classList.toggle('known',found.includes(this.sites[i].name));
      pin.classList.toggle('guided',this.sites[i]===this.target);
    });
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
