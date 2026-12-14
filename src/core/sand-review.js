import { summarizeFrames } from './fps-benchmark.js';
import { diveSway } from '../player/view-motion.js';
import { bedHeight } from '../world/seabed-field.js';

function ramp(t,a,b) {
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return u*u*(3-2*u);
}

export class SandReview {
  constructor(base, ocean, renderer, toggle) {
    this.base = base;
    this.camera = base.clone(false);
    this.reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
    this.ocean = ocean;
    this.renderer = renderer;
    const open = document.getElementById('sand-open');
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
      (this.view>=5 ? graniteOpen : open).focus();
    };
    const select = id => {
      this.resetTimer();
      const granite=id>=5;
      graniteOptions.hidden=!granite;
      this.hybrid=granite && graniteMode.value==='hybrid';
      buttons.forEach((b,i) => {
        if(b.id==='sand-close')return;
        b.hidden=(i>=5)!==granite;
        b.setAttribute('aria-pressed',String(i===id));
      });
      this.view = id;
      this.breath = -1;
      this.start = this.last = undefined;
      this.samples = [];
      this.gpuSamples = [];
      this.refresh = 0;
    };
    open.disabled = graniteOpen.disabled = false;
    open.onclick = graniteOpen.onclick = event => {
      this.active = true;
      this.savedTime = ocean.time;
      this.savedDensity = opticalDensity.value;
      this.savedOffset = waveOffset.value.clone();
      waveOffset.value.set(42,16);
      opticalDensity.value = Number(water.value);
      panel.hidden = false;
      select(event.currentTarget===graniteOpen ? 5 : 0);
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
    if(this.view>=5){
      this.graniteView(t);
    }else if(this.view===4){
      this.immersionTour(t%20);
    }else{
      camera.position.set(x,y,z);
      camera.lookAt(x+10,y+[-1.25,-3,8,-1.25][this.view],z+3);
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

  report() {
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
    this.label.textContent = 'Bonfim · Brisa · 09h42 · '+canvas.width+'×'+canvas.height+'\n'+timing+' · GPU média '+gpu+
      '\n'+render.calls+' chamadas · '+render.triangles+' triângulos\n'+memory.geometries+' geometrias · '+memory.textures+' texturas\nH oculta o painel · Esc volta';
  }
}
