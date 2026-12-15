import { CatmullRomCurve3,Vector3 } from 'three';
import { summarizeFrames } from './fps-benchmark.js';
import { diveSway } from '../player/view-motion.js';
import { diveSite,bedHeight, meadowAxis, slopeSite, gorgeSite } from '../world/seabed-field.js';

// Viewpoints only. Terrain and populations come from the same streamed tiles as play.
export const oceanSamples=[[-380,390,1.51],[375,-370,1.65],[-400,285,2.35],
  [365,5,2.43],[160,110,2.32],[400,-368,3.3]];

function ramp(t,a,b) {
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return u*u*(3-2*u);
}

// Closed first-person swim. Depth stays above the plants without following
// every ripple of the seabed or snapping at streaming boundaries.
export function meadowPassage(phase){
  return {x:-27+14*Math.cos(phase),z:54+7*Math.sin(phase),y:-2.86+.13*Math.cos(phase*2)};
}

// Local x, height above the keel and z. The two bends line up with the breaches.
export const wreckPassage=new CatmullRomCurve3([
  [8,2.6,3.8],[4,1.58,2.55],[1.8,1.45,2.5],[.42,1.44,2.34],[0,1.55,1.42],
  [0,1.59,0],[0,1.48,-1.76],[-.42,1.46,-2.51],[-2.2,1.42,-2.58],[-5,2.2,-2.5],
  [-7,4.4,1],[-4,5.2,7],[2,4.6,9],[7,3.7,7]
].map(p=>new Vector3(...p)),true);
const wreck=diveSite(1,2);
const deckFocus=new Vector3(0,1.37,0);

export class SandReview {
  constructor(base, ocean, renderer, toggle) {
    this.base = base;
    this.camera = base.clone(false);
    this.reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
    this.ocean = ocean;
    this.renderer = renderer;
    const open = document.getElementById('sand-open');
    const wreckOpen=document.getElementById('wreck-open');
    const faunaOpen=document.getElementById('fauna-open');
    const oceanOpen=document.getElementById('ocean-open');
    const gorgeOpen=document.getElementById('gorge-open');
    const deepOpen=document.getElementById('deep-open');
    const meadowOpen=document.getElementById('meadow-open');
    const graniteOpen = document.getElementById('granite-open');
    const graniteMode = document.getElementById('granite-mode');
    const graniteOptions = document.getElementById('granite-options');
    const panel = document.getElementById('sand-review');
    const buttons = panel.querySelectorAll('button');
    const water = document.getElementById('sand-water');
    const { opticalDensity, waveOffset } = ocean.uniforms;
    this.gl = renderer.getContext();
    this.timer = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.label = panel.querySelector('pre');
    const close = () => {
      this.active = false;
      this.resetTimer();
      panel.hidden = true;
      ocean.time = ocean.uniforms.time.value = this.savedTime;
      opticalDensity.value = this.savedDensity;
      waveOffset.value.copy(this.savedOffset);
      toggle(false);
      this.opener.focus();
    };
    const select = id => {
      this.resetTimer();
      const category=i=>i>=31?'wreck':i===30?'sand':i>=27?'fauna':i>=21?'ocean':i>=17?'gorge':i>=13?'deep':i>=9?'meadow':i>=5?'granite':'sand';
      const granite=category(id)==='granite';
      graniteOptions.hidden=!granite;
      this.hybrid=granite && graniteMode.value==='hybrid';
      buttons.forEach((b,i) => {
        if(b.id==='sand-close')return;
        b.hidden=category(i)!==category(id);
        b.setAttribute('aria-pressed',String(i===id));
      });
      this.view = id;
      this.breath = -1;
      this.start = this.last = undefined;
      this.samples = [];
      this.gpuSamples = [];
      this.refresh = 0;
    };
    wreckOpen.disabled = faunaOpen.disabled = oceanOpen.disabled = gorgeOpen.disabled = deepOpen.disabled = open.disabled = meadowOpen.disabled = graniteOpen.disabled = false;
    wreckOpen.onclick = faunaOpen.onclick = oceanOpen.onclick = gorgeOpen.onclick = deepOpen.onclick = open.onclick = meadowOpen.onclick = graniteOpen.onclick = event => {
      this.active = true;
      this.savedTime = ocean.time;
      this.savedDensity = opticalDensity.value;
      this.savedOffset = waveOffset.value.clone();
      waveOffset.value.set(42,16);
      opticalDensity.value = Number(water.value);
      panel.hidden = false;
      this.opener=event.currentTarget;
      select(this.opener===wreckOpen?31:this.opener===faunaOpen?27:this.opener===oceanOpen?21:this.opener===gorgeOpen?17:this.opener===deepOpen?13:this.opener===meadowOpen?9:this.opener===graniteOpen?5:0);
      toggle(true);
    };
    buttons.forEach((b,i) => b.onclick = b.id==='sand-close' ? close : () => select(i));
    graniteMode.onchange = () => select(this.view);
    water.onchange = () => {
      opticalDensity.value = Number(water.value);
      select(this.view);
    };
    window.addEventListener('keydown', e => {
      if (!this.active || e.repeat) return;
      if (e.code === 'Escape') close();
      if (e.code === 'KeyH') panel.hidden = !panel.hidden;
    });
  }

  resetTimer() {
    if (this.query) this.gl.deleteQuery(this.query);
    this.query = null;
    this.gpu = null;
  }

  // Sample the main pass asynchronously. Never wait for the GPU to catch up.
  beginRender() {
    if (!this.timer) return;
    const gl = this.gl;
    if (this.query) {
      if (!gl.getQueryParameter(this.query,gl.QUERY_RESULT_AVAILABLE)) return;
      this.gpu = gl.getParameter(this.timer.GPU_DISJOINT_EXT) ? null :
        gl.getQueryParameter(this.query,gl.QUERY_RESULT)/1e6;
      if (this.gpu !== null && this.samples.length) {
        this.gpuSamples.push(this.gpu);
        if (this.gpuSamples.length>60) this.gpuSamples.shift();
      }
      gl.deleteQuery(this.query);
      this.query = null;
    }
    if (this.last < this.nextQuery) return;
    this.nextQuery = this.last + 100;
    this.query = gl.createQuery();
    if (!this.query) return;
    gl.beginQuery(this.timer.TIME_ELAPSED_EXT,this.query);
    this.running = true;
  }

  frame(now) {
    this.start ??= now;
    const t = (now-this.start)/1000;
    if (this.last !== undefined && t>1) {
      this.samples.push(now-this.last);
      if (this.samples.length>300) this.samples.shift();
    }
    this.last = now;
    const phase = this.view===3 ? t*Math.PI/12 : 0;
    const x = -9 + 7*Math.sin(phase);
    const z = 51 + 4*(1-Math.cos(phase));
    const y = this.ocean.seaLevel - (this.view===1 ? 3.42 : 2.45);
    const camera = this.camera;
    camera.aspect = this.base.aspect;
    camera.updateProjectionMatrix();
    this.ocean.time = this.ocean.uniforms.time.value = t;
    this.exhale=false;
    camera.userData.fauna=null;
    if(this.view>=31){
      const {x,z}=wreck,y=this.ocean.seaLevel+wreck.y;
      const shot=(u,h,v,a,b,c)=>{
        camera.position.set(x+u,y+h,z+v);
        camera.lookAt(x+a,y+b,z+c);
      };
      if(this.view===31)shot(8.7,4.54,7.85,0,1.86,0);
      else if(this.view===32)shot(.16,1.39,3.96,-.19,1.54,-1.12);
      else if(this.view===33)shot(.39,1.58,-2.41,0,1.34,-4.27);
      else{
        const f=this.reducedMotion.matches ? .18 : t/48%1;
        const p=wreckPassage.getPointAt(f),q=wreckPassage.getPointAt((f+.038)%1);
        const overlook=ramp(f,.49,.66)*(1-ramp(f,.88,1));
        q.lerp(deckFocus,overlook);
        shot(p.x,p.y,p.z,q.x,q.y,q.z);
        const breath=Math.floor(t/4.3);
        this.exhale=!this.reducedMotion.matches && this.breath!==breath;
        this.breath=breath;
      }
    }else if(this.view===30){
      const phase=this.reducedMotion.matches?1.27:t*Math.PI/35;
      const {x,z,y}=meadowPassage(phase);
      const ahead=meadowPassage(phase+.32);
      camera.position.set(x,this.ocean.seaLevel+y,z);
      camera.lookAt(ahead.x,this.ocean.seaLevel+ahead.y-1.12,ahead.z);
      const breath=Math.floor(t/4.3);
      this.exhale=!this.reducedMotion.matches && this.breath!==breath;
      this.breath=breath;
    }else if(this.view>=27){
      const [type,depth,rise,range,yaw]=[
        [5,-1.88,.02,.94,.3],[6,bedHeight(-4,64)+.013,.52,.87,-.18],[0,-2.42,.71,1.62,-.32]
      ][this.view-27];
      const y=this.ocean.seaLevel+depth;
      const a=this.reducedMotion.matches?0:.61*Math.sin(t*.29-1.45);
      camera.userData.fauna={type,depth,yaw};
      const close=type===0 && !this.reducedMotion.matches ? Math.max(0,Math.sin(.29*t-3.66))**2 : 0;
      camera.position.set(-4+range*Math.sin(a)-.18*close,y+rise-.47*close,64+(range-.45*close)*Math.cos(a));
      camera.lookAt(-4-.18*close,y+(type===5?-.137:type===6?.112:.08*close),64+.56*close);
    }else if(this.view>=21){
      const [u,v,h]=oceanSamples[this.view-21];
      const y=this.ocean.seaLevel+bedHeight(u,v);
      this.camera.position.set(u,y+h,v+4.5);
      this.camera.lookAt(u,y+h-.94,v);
    }else if(this.view>=17){
      this.gorgeView(t);
    }else if(this.view>=13){
      this.slopeView(t);
    }else if(this.view>=9){
      this.meadowView(t);
    }else if(this.view>=5){
      this.graniteView(t);
    }else if(this.view===4){
      this.immersionTour(t%20);
    }else{
      camera.position.set(x,y,z);
      camera.lookAt(x+10,y+[-1.25,-3,8,-1.25][this.view],z+3);
    }
  }

  gorgeView(t){
    const {x,z}=gorgeSite,sea=this.ocean.seaLevel;
    const shot=(u,h,v,a,b,c)=>{
      this.camera.position.set(x+u,sea+h,z+v);
      this.camera.lookAt(x+a,sea+b,z+c);
    };
    if(this.view===18)shot(1.74,-9.3,5.85,6.4,-9.48,3.1);
    else if(this.view===19)shot(1.82,-9.7,3.95,-2,-8.45,-1);
    else if(this.view===20){
      const phase=t*Math.PI/18,v=11*Math.cos(phase);
      shot(1.5*Math.sin(phase),-9.4+1.6*Math.cos(phase),v,0,-9,v-5);
    }else shot(1.96,-8.86,8.65,2.16,-9.27,1);
  }

  slopeView(t){
    const {x,z}=slopeSite,sea=this.ocean.seaLevel;
    const shot=(u,v,h,a,b,dy)=>{
      const y=sea+bedHeight(x+u,z+v)+h;
      this.camera.position.set(x+u,y,z+v);
      this.camera.lookAt(x+a,y+dy,z+b);
    };
    if(this.view===14)shot(.4,3.1,.7,-.48,1.5,-.63);
    else if(this.view===15)shot(2,1,1.55,6,-4,-1.58);
    else if(this.view===16){
      const f=.5-.5*Math.cos(t*Math.PI/18);
      shot(8*f,6-10*f,1.65,8*f+1,1-10*f,-1.85);
    }else shot(-.48,3.93,1.09,.48,-1,-1.38);
  }

  meadowView(t){
    const camera=this.camera,sea=this.ocean.seaLevel;
    if(this.view===10){
      camera.position.set(-33.4,sea-3.39,57);
      camera.lookAt(-34.2,sea-3.06,52);
    }else if(this.view===11){
      camera.position.set(-34.9,sea-2.8,59.5);
      camera.lookAt(-34.7,sea-4,56);
    }else if(this.view===12){
      const z=55+11*Math.cos(t*Math.PI/18);
      camera.position.set(meadowAxis(z),sea-2.91+.09*Math.sin(t),z);
      camera.lookAt(meadowAxis(z-4),sea-3.17,z-5);
    }else{
      camera.position.set(-35.2,sea-2.72,60);
      camera.lookAt(-35.3,sea-3.05,54);
    }
  }

  graniteView(t) {
    const camera=this.camera, sea=this.ocean.seaLevel;
    if(this.view===6){
      camera.position.set(27.4,sea-4.76,-34.79);
      camera.lookAt(29.84,sea-5.1,-36.44);
    }else if(this.view===7){
      camera.position.set(28.45,sea-3.47,-35.32);
      camera.lookAt(29.84,sea-3.4,-37.6);
    }else{
      const progress=this.view===8 ? .5-.5*Math.cos(t*Math.PI/15) : .08;
      const x=25.2+17.4*progress;
      camera.position.set(x,sea-3.62-.46*Math.sin(progress*Math.PI),-35);
      camera.lookAt(x+9,sea-3.81,-35);
    }
  }

  // Dive, kick across the bank, glance back at the settling plume, then surface.
  immersionTour(t) {
    const travel=ramp(t,4,10);
    const depth=ramp(t,1,5)*(1-ramp(t,14,19));
    const turn=ramp(t,8.4,11)*(1-ramp(t,13,16));
    const x=-12+10*(travel-ramp(t,14,20)), z=54;
    const y=this.ocean.seaLevel+.52+(bedHeight(x,z)+.18)*depth;
    const sway=diveSway(t,6*t,Math.sin(Math.PI*travel));
    const motion=this.reducedMotion.matches ? 0 : depth;
    this.camera.position.set(x,y+sway.lift*motion,z);
    this.camera.rotation.set(-.17-.18*turn+.48*ramp(t,13,16)*(1-ramp(t,17,20))+sway.pitch*motion,
      -Math.PI*.5+Math.PI*turn,sway.roll*motion,'YXZ');
    const breath=Math.floor((t-2.5)/3.45);
    this.exhale=breath>=0 && breath!==this.breath && depth>.2;
    this.breath=breath;
  }

  report(splats=0) {
    if (this.running) {
      this.gl.endQuery(this.timer.TIME_ELAPSED_EXT);
      this.running = false;
    }
    if (this.last < this.refresh) return;
    this.refresh = this.last + 450;
    const {render,memory} = this.renderer.info;
    const stats = summarizeFrames(this.samples);
    const timing = stats ? stats.fps.toFixed(1)+' FPS · p95 '+stats.p95.toFixed(1)+' ms' : 'Aquecendo…';
    const canvas = this.renderer.domElement;
    const gpu = this.gpuSamples.length ? (this.gpuSamples.reduce((a,b)=>a+b,0)/this.gpuSamples.length).toFixed(1)+' ms' : '—';
    const location=this.view>=31?'Casco Partido · X 48 Z 80':this.view===30?'Banco de areia ↔ Pradaria':this.view>=27?'Fauna da Bonfim':this.view>=21?'Oceano · X '+oceanSamples[this.view-21][0]+' Z '+oceanSamples[this.view-21][1]:'Bonfim';
    this.label.textContent = location+' · Brisa · 09h42 · '+canvas.width+'×'+canvas.height+'\n'+timing+' · GPU média '+gpu+
      '\n'+render.calls+' chamadas · '+render.triangles+' triângulos\n'+memory.geometries+' geometrias · '+memory.textures+' texturas'+
      (this.hybrid?'\n'+splats.toLocaleString('pt-BR')+' splats de superfície · sintéticos':'')+'\nH oculta o painel · Esc volta';
  }
}
