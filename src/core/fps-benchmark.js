import { Vector3 } from 'three';

const stations = [
  { name: 'Superfície inicial', x: 1, z: 60, from: 1.2, to: 1.2, ms: 4000 },
  { name: 'Entrada no mergulho', x: 1, z: 60, from: 1.2, to: -2.0, ms: 2400 },
  { name: 'Banco de areia', x: 1, z: 60, from: -2.0, to: -2.0, ms: 4300, warmup: 450 },
  { name: 'Recife de corais', x: 35, z: -17, from: -2.4, to: -2.4, ms: 4800, warmup: 750 },
  { name: 'Troca de trechos', x: 18, z: 48, travel: 32, from: -2.4, to: -2.4, ms: 5600 },
  { name: 'Floresta de Algas', x: 42, z: 46, from: -12, to: -12, ms: 3300, warmup: 550 },
  { name: 'Casco partido', x: 42, z: 78, from: -16, to: -16, ms: 3300, warmup: 550 },
  { name: 'Gruta das duas bocas', x: 80, z: 59, travel: 0, along: -16, from: -19.4, to: -19.4, ms: 4700, warmup: 550 },
  { name: 'Garganta azul', x: 80, z: 90, travel: 0, along: -16, from: -18, to: -18, ms: 4200, warmup: 550 },
  { name: 'Jardim Bioluminescente', x: -86, z: 110, from: -31, to: -31, ms: 3300, warmup: 550 },
  { name: 'Bacia oceânica', x: 172, z: -300, from: -68, to: -68, ms: 4200, warmup: 750 },
  { name: 'Costão profundo', x: 80, z: 99, from: -15.5, to: -15.5, ms: 4800, warmup: 750 },
  { name: 'Subida à superfície', x: 80, z: 99, from: -15.5, to: 1.2, ms: 4200 },
  { name: 'Superfície após mergulho', x: 80, z: 99, from: 1.2, to: 1.2, ms: 4000, warmup: 400 },
];

export function summarizeFrames(samples) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a,b)=>a-b);
  const total = samples.reduce((sum,sample)=>sum+sample,0);
  return { fps: samples.length * 1000 / total, p95: sorted[Math.ceil(.95*sorted.length)-1],
    max: sorted.at(-1), slow: samples.filter(sample=>sample>50).length };
}

export class FpsBenchmark {
  constructor(camera) {
    this.baseCamera = camera;
    this.camera = camera.clone(false);
    this.target = new Vector3();
    this.panel = document.getElementById('fps-report');
    this.label = document.getElementById('fps-results');
  }

  start() {
    this.index = 0;
    this.since = undefined;
    this.previous = undefined;
    this.samples = [];
    this.results = [];
    this.done = false;
    this.panel.hidden = false;
    this.show();
  }

  show() {
    const lines = this.results.map(({ name, data }) => data
      ? `${name}: ${data.fps.toFixed(1)} FPS · p95 ${data.p95.toFixed(1)} ms · pico ${data.max.toFixed(1)} ms · >50 ms: ${data.slow}`
      : `${name}: sem amostras`);
    if (!this.done) lines.push('Medindo: ' + stations[this.index].name + '…');
    this.label.textContent = lines.join('\n');
  }

  update(now) {
    if (this.done) return false;
    this.since ??= now;
    const step = stations[this.index];
    const age = now - this.since;
    if (this.previous !== undefined && age >= (step.warmup ?? 0)) this.samples.push(now - this.previous);
    this.previous = now;
    const mix = Math.min(1, age / step.ms);
    const y = step.from + (step.to - step.from) * mix;
    const x = step.x + mix * (step.travel ?? 3);
    const z=step.z+mix*(step.along??0);
    this.camera.position.set(x, y, z);
    this.target.set(x + 17, y - (y > 0 ? 1.1 : 2.0), step.z + 6);
    if(step.along)this.target.set(x,y-.45,z-9);
    this.camera.lookAt(this.target);
    if (this.camera.aspect !== this.baseCamera.aspect) {
      this.camera.aspect = this.baseCamera.aspect;
      this.camera.updateProjectionMatrix();
    }
    if (age >= step.ms) {
      this.results.push({ name: step.name, data: summarizeFrames(this.samples) });
      this.index++;
      this.done = this.index === stations.length;
      this.since = this.previous = undefined;
      this.samples = [];
      this.show();
    }
    return !this.done;
  }
}
