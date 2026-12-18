import { Vector3 } from 'three';
import { summarizeFrames } from './fps-benchmark.js';
import {encounterViews,tidePoolView,surfaceViews} from '../world/encounters.js';
import { meadowPassage, oceanSamples, wreckPassage } from './sand-review.js';
import { bedHeight, kelpAxis, diveSite, gorgeSite, meadowAxis, slopeSite } from '../world/seabed-field.js';
import { climates } from '../world/weather.js';

const kelp = diveSite(1, 1);
const cave = diveSite(2, 1);
const canyon = diveSite(2, 2);
const wreck = diveSite(1, 2);
const glowGarden = diveSite(-3, 3);
const deckFocus = new Vector3(0, 1.37, 0);

function ramp(t, a, b) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

export const tourStations = [
  {
    id: 'igrejinha-manha',
    name: 'Igrejinha da Bonfim · Manhã',
    kind: 'Igrejinha',
    climate: 'Brisa',
    hour: 9.5,
    sea: -1,
    water: 1,
    ms: 8000,
    pose(cam, t, seaLevel) {
      const a = 0.55 + t * 0.14;
      const r = 30 + Math.sin(t * 0.25) * 3;
      cam.position.set(Math.sin(a) * r, seaLevel + 11.5 + Math.sin(t * 0.3) * 1.4, Math.cos(a) * r);
      cam.lookAt(0, seaLevel + 3.2, 2);
    },
  },
  {
    id: 'recife',
    name: 'Mergulho · Recife de Corais',
    kind: 'Bioma',
    climate: 'Limpo',
    hour: 12.4,
    sea: -1,
    water: 0.8,
    ms: 8000,
    pose(cam, t, seaLevel) {
      const drift = Math.sin(t * 0.3) * 1.6;
      cam.position.set(39.2 + drift * 0.5, seaLevel - 7.9 + Math.cos(t * 0.4) * 0.35, -15 + drift);
      cam.lookAt(45.5, seaLevel - 9.0, -15);
    },
  },
  {
    id: 'igrejinha-prainha',
    name: 'Igrejinha e Prainha · Maré',
    kind: 'Igrejinha',
    climate: 'Limpo',
    hour: 16.7,
    sea: 0.35,
    water: 0.8,
    ms: 8000,
    pose(cam, t, seaLevel) {
      const p = Math.sin(t * 0.22);
      cam.position.set(18 + p * 4, seaLevel + 3.6, -16 + p * 3);
      cam.lookAt(2, seaLevel + 2.2, -1);
    },
  },
  {
    id: 'banco',
    name: 'Mergulho · Banco de Areia',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 11.2,
    sea: -1,
    water: 0.8,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const phase = t * Math.PI / 14;
      const x = -9 + 7 * Math.sin(phase);
      const z = 51 + 4 * (1 - Math.cos(phase));
      const y = seaLevel - 2.35;
      cam.position.set(x, y, z);
      cam.lookAt(x + 10, y - 1.1, z + 3);
    },
  },
  {
    id: 'igrejinha-entardecer',
    name: 'Igrejinha e Píer · Entardecer',
    kind: 'Igrejinha',
    climate: 'Ventania',
    hour: 17.85,
    sea: 0.68,
    water: 1,
    ms: 8000,
    pose(cam, t, seaLevel) {
      const a = 0.25 + t * 0.10;
      cam.position.set(22 + Math.sin(a) * 6, seaLevel + 4.4, 18 + Math.cos(a) * 5);
      cam.lookAt(1, seaLevel + 2.6, 3);
    },
  },
  {
    id: 'pradaria',
    name: 'Mergulho · Pradaria Marinha',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 13.2,
    sea: -1,
    water: 1,
    ms: 8000,
    pose(cam, t, seaLevel) {
      const phase = t * Math.PI / 18;
      const { x, z, y } = meadowPassage(phase);
      const ahead = meadowPassage(phase + 0.32);
      cam.position.set(x, seaLevel + y, z);
      cam.lookAt(ahead.x, seaLevel + ahead.y - 1.0, ahead.z);
    },
  },
  {
    id: 'igrejinha-temporal',
    name: 'Igrejinha · Temporal',
    kind: 'Igrejinha',
    climate: 'Temporal',
    hour: 6.25,
    sea: 1,
    water: 1.2,
    ms: 8000,
    pose(cam, t, seaLevel) {
      cam.position.set(22 + Math.sin(t * 0.2) * 2.5, seaLevel + 5.2, 24 + Math.cos(t * 0.18) * 2.5);
      cam.lookAt(-2, seaLevel + 3.0, 0);
    },
  },
  {
    id: 'costao',
    name: 'Mergulho · Costão Granítico',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 10.6,
    sea: -1,
    water: 1,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const progress = 0.5 - 0.5 * Math.cos(t * Math.PI / 12);
      const x = 25.2 + 16.5 * progress;
      cam.position.set(x, seaLevel - 3.6 - 0.45 * Math.sin(progress * Math.PI), -35);
      cam.lookAt(x + 9, seaLevel - 3.8, -35);
    },
  },
  {
    id: 'igrejinha-chuva',
    name: 'Igrejinha · Chuva no Píer',
    kind: 'Igrejinha',
    climate: 'Chuva',
    hour: 8.75,
    sea: 0.68,
    water: 1,
    ms: 8000,
    pose(cam, t, seaLevel) {
      const a = -0.3 + t * 0.1;
      cam.position.set(24 + Math.sin(a) * 4, seaLevel + 4.8, 12 + Math.cos(a) * 4);
      cam.lookAt(2, seaLevel + 2.4, 2);
    },
  },
  {
    id: 'kelp',
    name: 'Mergulho · Floresta de Algas',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 11.75,
    sea: -1,
    water: 0.9,
    ms: 24000,
    pose(cam, t, seaLevel) {
      const a=t*Math.PI/24;
      const v=10.6*Math.cos(a);
      const x=kelp.x+kelpAxis(v),z=kelp.z+v;
      const height=3.3+1.65*Math.sin(a)**2+.48*Math.sin(t*.54);
      const y=seaLevel+Math.min(-1.4,bedHeight(x,z)+height);
      const ahead=v-4.6*Math.sin(a);
      const turn=4.6*Math.cos(a)**15;
      cam.position.set(x,y,z);
      cam.lookAt(kelp.x+kelpAxis(ahead)+turn,y+1.08+.82*Math.sin(t*.41),kelp.z+ahead);
    },
  },
  {
    id: 'igrejinha-neblina',
    name: 'Igrejinha · Neblina Costeira',
    kind: 'Igrejinha',
    climate: 'Neblina',
    hour: 7.15,
    sea: 0,
    water: 1,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const a = 1.2 + t * 0.11;
      cam.position.set(Math.sin(a) * 26, seaLevel + 6.5, Math.cos(a) * 26);
      cam.lookAt(0, seaLevel + 3.0, 2);
    },
  },
  {
    id: 'casco',
    name: 'Mergulho · Casco Partido',
    kind: 'Bioma',
    climate: 'Nublado',
    hour: 14.0,
    sea: -1,
    water: 1,
    lamp: 0.45,
    ms: 8500,
    pose(cam, t, seaLevel) {
      const { x, z } = wreck;
      const y = seaLevel + wreck.y;
      const f = (t / 32) % 1;
      const p = wreckPassage.getPointAt(f);
      const q = wreckPassage.getPointAt((f + 0.038) % 1);
      const overlook = ramp(f, 0.49, 0.66) * (1 - ramp(f, 0.88, 1));
      q.lerp(deckFocus, overlook);
      cam.position.set(x + p.x, y + p.y, z + p.z);
      cam.lookAt(x + q.x, y + q.y, z + q.z);
    },
  },
  {
    id: 'igrejinha-noite',
    name: 'Igrejinha · Noite Estrelada',
    kind: 'Igrejinha',
    climate: 'Limpo',
    hour: 22.5,
    sea: 0.35,
    water: 1,
    ms: 8000,
    pose(cam, t, seaLevel) {
      const a = 2.6 + t * 0.12;
      const r = 28 + Math.sin(t * 0.2) * 2.5;
      cam.position.set(Math.sin(a) * r, seaLevel + 10.5 + Math.cos(t * 0.25) * 1.2, Math.cos(a) * r);
      cam.lookAt(0, seaLevel + 3.4, 2);
    },
  },
  {
    id: 'gruta',
    name: 'Mergulho · Gruta das Duas Bocas',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 12.15,
    sea: -1,
    water: 1,
    lamp: 0.5,
    ms: 22000,
    pose(cam, t, seaLevel) {
      // Turn outside each mouth if the station stays selected manually.
      const leg=Math.floor(t/22),u=t%22,sign=leg%2===0?1:-1;
      const f=ramp(u,0,19);
      const z=sign*(9.32-18.64*f);
      const pan=ramp(u,19,22)*Math.PI;
      const pocket=Math.exp(-.22*(z-1.35*sign)**2);
      const y=seaLevel+cave.y+1.96+.23*Math.cos(z*.61);
      cam.position.set(cave.x+.46*Math.sin(.59*z),y,cave.z+z);
      cam.lookAt(cam.position.x+sign*(4*Math.sin(pan)+1.84*pocket),
        y-.28+1.72*pocket,cam.position.z-sign*4*Math.cos(pan));
    },
  },
  {
    id: 'igrejinha-garoa',
    name: 'Igrejinha · Garoa ao Amanhecer',
    kind: 'Igrejinha',
    climate: 'Garoa',
    hour: 6.15,
    sea: 0.35,
    water: 1,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const a = -0.8 + t * 0.11;
      cam.position.set(Math.sin(a) * 25, seaLevel + 7.2, Math.cos(a) * 25);
      cam.lookAt(0, seaLevel + 2.8, 1);
    },
  },
  {
    id: 'garganta',
    name: 'Mergulho · Garganta Azul',
    kind: 'Bioma',
    climate: 'Limpo',
    hour: 12.5,
    sea: -1,
    water: 0.85,
    lamp: 0.45,
    ms: 8000,
    pose(cam, t, seaLevel) {
      const f = 0.5 - 0.5 * Math.cos(t * Math.PI / 14);
      const z = canyon.z + 9 - f * 18;
      const y = seaLevel + canyon.y + 3.2;
      cam.position.set(canyon.x + Math.sin(t * 0.3) * 1.1, y, z);
      cam.lookAt(canyon.x, y - 0.5, z - 6);
    },
  },
  {
    id: 'igrejinha-meio-dia',
    name: 'Igrejinha · Meio-Dia Tropical',
    kind: 'Igrejinha',
    climate: 'Limpo',
    hour: 12.25,
    sea: 0,
    water: 0.8,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const a = 0.9 + t * 0.13;
      cam.position.set(Math.sin(a) * 32, seaLevel + 13.5, Math.cos(a) * 32);
      cam.lookAt(0, seaLevel + 2.5, 0);
    },
  },
  {
    id: 'jardim-luz',
    name: 'Mergulho · Jardim Bioluminescente',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 22.5,
    sea: -1,
    water: .86,
    lamp: .075,
    ms: 24000,
    pose(cam, t, seaLevel) {
      const a=t*Math.PI/24;
      const u=-9.4*Math.cos(a), v=.84*Math.sin(u*.48);
      const x=glowGarden.x+u,z=glowGarden.z+v;
      const y=seaLevel+bedHeight(x,z)+1.55+.48*Math.cos(t*.53);
      const ahead=u+4.2*Math.sin(a);
      cam.position.set(x,y,z);
      cam.lookAt(glowGarden.x+ahead,y+.26+.92*Math.sin(t*.67),
        glowGarden.z+.84*Math.sin(ahead*.48)+3.4*Math.cos(a)**9+1.26*Math.sin(t*.64));

    },
  },
  {
    id: 'igrejinha-vista-mar',
    name: 'Igrejinha · Vista do Mar',
    kind: 'Igrejinha',
    climate: 'Brisa',
    hour: 15.3,
    sea: 0.35,
    water: 1,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const a = 0.2 + Math.sin(t * 0.2) * 0.25;
      cam.position.set(Math.sin(a) * 36, seaLevel + 5.2, Math.cos(a) * 36);
      cam.lookAt(0, seaLevel + 3.5, 0);
    },
  },
  {
    id: 'desfiladeiro',
    name: 'Mergulho · Desfiladeiro Submarino',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 12.0,
    sea: -1,
    water: 1,
    lamp: 0.35,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const { x, z } = gorgeSite;
      const phase = t * Math.PI / 14;
      const v = 10 * Math.cos(phase);
      cam.position.set(x + 1.5 * Math.sin(phase), seaLevel - 9.4 + 1.4 * Math.cos(phase), z + v);
      cam.lookAt(x, seaLevel - 9, z + v - 5);
    },
  },
  {
    id: 'igrejinha-costao',
    name: 'Igrejinha · Vento no Costão',
    kind: 'Igrejinha',
    climate: 'Ventania',
    hour: 10.75,
    sea: 0.68,
    water: 1,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const a = -1.7 + t * 0.1;
      cam.position.set(Math.sin(a) * 28, seaLevel + 8.5, Math.cos(a) * 28);
      cam.lookAt(0, seaLevel + 3.0, -2);
    },
  },
  {
    id: 'talude',
    name: 'Mergulho · Fundos Profundos',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 12.0,
    sea: -1,
    water: 1,
    lamp: 0.76,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const { x, z } = slopeSite;
      const f = 0.5 - 0.5 * Math.cos(t * Math.PI / 14);
      const u = 8 * f, v = 6 - 10 * f;
      const y = seaLevel + bedHeight(x + u, z + v) + 1.65;
      cam.position.set(x + u, y, z + v);
      cam.lookAt(x + u + 1, y - 1.85, z + v - 5);
    },
  },
  {
    id: 'igrejinha-crepusculo',
    name: 'Igrejinha · Crepúsculo Dourado',
    kind: 'Igrejinha',
    climate: 'Limpo',
    hour: 18.08,
    sea: 0,
    water: 1,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const a = 0.45 + t * 0.1;
      cam.position.set(Math.sin(a) * 27, seaLevel + 7.8, Math.cos(a) * 27);
      cam.lookAt(0, seaLevel + 3.2, 2);
    },
  },
  {
    id: 'fauna-polvo',
    name: 'Mergulho · Polvo e Água-Viva',
    kind: 'Bioma',
    climate: 'Limpo',
    hour: 11.4,
    sea: -1,
    water: 0.8,
    ms: 8000,
    fauna: { type: 6, depth: bedHeight(-4, 64) + 0.013 },
    pose(cam, t, seaLevel) {
      const y = seaLevel + bedHeight(-4, 64) + 0.013;
      const a = 0.61 * Math.sin(t * 0.34 - 1.2);
      cam.position.set(-4 + 0.87 * Math.sin(a), y + 0.52, 64 + 0.87 * Math.cos(a));
      cam.lookAt(-4, y + 0.112, 64);
    },
  },
  {
    id: 'igrejinha-nublado',
    name: 'Igrejinha · Mar Nublado',
    kind: 'Igrejinha',
    climate: 'Nublado',
    hour: 14.5,
    sea: 0.35,
    water: 1,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const a = 1.9 + t * 0.11;
      cam.position.set(Math.sin(a) * 31, seaLevel + 9.2, Math.cos(a) * 31);
      cam.lookAt(0, seaLevel + 3.2, 1);
    },
  },
  {
    id: 'oceano-recife',
    name: 'Mergulho · Oceano Aberto',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 10.4,
    sea: -1,
    water: 0.85,
    ms: 7500,
    pose(cam, t, seaLevel) {
      const [u, v, h] = oceanSamples[2];
      const y = seaLevel + bedHeight(u, v);
      cam.position.set(u + Math.sin(t * 0.2) * 1.4, y + h, v + 4.5);
      cam.lookAt(u, y + h - 0.94, v);
    },
  },
  {
    id: 'oceano-integrado',
    name: 'Mergulho · Travessia dos Biomas',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 11.2,
    sea: -1,
    water: .86,
    ms: 42000,
    pose(cam,t,seaLevel){
      const a=t*Math.PI/42;
      const x=-279.5-32.5*Math.cos(a),z=84+.68*Math.sin((x+312)*.2);
      const y=seaLevel+bedHeight(x,z)+2.16+.16*Math.cos(t*.61);
      cam.position.set(x,y,z);
      cam.lookAt(x+5*Math.sin(a),y-1.21,z+4*Math.cos(a)**17+.62*Math.sin(t*.52));
    },
  },
  {
    id: 'vida-recife',
    name: 'Mergulho · Vida no Recife',
    kind: 'Bioma',
    climate: 'Brisa',
    hour: 16.5,
    sea: -1,
    water: .86,
    lamp: .18,
    ms: 32000,
    pose(cam,t,seaLevel){
      const a=.47*Math.sin(t*.16),x=-269.65,z=79.88;
      const y=seaLevel+bedHeight(x,z);
      cam.position.set(x+5.4*Math.sin(a),y+2.8+.24*Math.sin(t*.41),z+5.4*Math.cos(a));
      cam.lookAt(x,y+1.1,z);
    },
  },
  ...encounterViews,
  tidePoolView,
  ...surfaceViews,
  ...[
    ['patio','Pátio em primeira pessoa',9.5,'Brisa',[1.5,3.39,9.9],[-2.85,4.04,2.7]],
    ['mar','Fachada vista do mar',9.5,'Brisa',[8,4.7,29],[-2,3,1]],
    ['cais','Cais dourado',17.2,'Brisa',[20,3.5,23],[-1,2.8,3]],
    ['chuva','Chuva na varanda',10,'Temporal',[.6,3.4,8.6],[-2.8,4,2]],
    ['granito','Granito ao sol',9.1,'Brisa',[3.6,3.25,28.8],[-2.4,1.84,15.6]],
    ['maresia','Linha da maresia',15.2,'Ventania',[-6,1.18,26.5],[-4,.72,21]],
    ['base','Muro da praia',9.4,'Brisa',[10,1.55,3],[4,1.52,2.8]],
    ['escada','Escada da praia',9.5,'Brisa',[7.4,1.32,-5.1],[4.4,1,-5.5]],
    ['amendoeira','Copa da amendoeira',9.5,'Brisa',[1.8,3.4,-5.9],[-3.36,5.65,-7.74]],
    ['aurora','Aurora na baía',6.35,'Brisa',[18,2.7,12],[42,8,3]],
    ['cumulos','Nuvens da Bonfim',13.2,'Ventania',[33,2.2,35],[0,12,0]],
    ['ocaso','Entardecer na baía',17.65,'Brisa',[32,3,23],[0,9,10]],
  ].map(([id,title,hour,climate,eye,target])=>({
    id:'bonfim-'+id,name:'Bonfim · '+title,kind:'Igrejinha',hour,climate,sea:-1,water:.8,ms:20000,
    pose(cam){cam.position.set(...eye);cam.lookAt(...target);}
  })),
  ...[
    ['cristas','Cristas de pedra',230,238,3.6],
    ['canal-areia','Canal de areia',-280,-288,2.4],
  ].map(([id,title,x,z,clearance])=>({
    id,name:'Mar aberto · '+title,kind:'Bioma',climate:'Brisa',hour:11.4,sea:-1,water:.86,ms:18000,
    pose(cam,t,seaLevel){
      const offset=4*Math.sin(t*.16);
      const u=x+.8*offset,v=z+.6*offset;
      const y=seaLevel+bedHeight(u,v)+clearance;
      cam.position.set(u,y,v);
      cam.lookAt(u+4,y-clearance*.68,v+3);
    },
  })),
  {
    id:'travessia-plataforma',name:'Mar aberto · Da lagoa ao recife',kind:'Bioma',
    climate:'Brisa',hour:11.4,sea:-1,water:.86,ms:64000,
    pose(cam,t,seaLevel){
      const along=-18+78*(.5-.5*Math.cos(t*Math.PI/64));
      const x=365-.6*along,z=-125+.8*along;
      const y=seaLevel+bedHeight(x,z)+2.7;
      cam.position.set(x,y,z);
      cam.lookAt(x-3,y-1.55,z+4);
    }
  },
];

// Strictly alternate Igrejinha <-> Mergulho em Bioma in the main menu showcase too (no turtle).
const menuOrder = [
  'igrejinha-manha',
  'recife',
  'igrejinha-prainha',
  'kelp',
  'igrejinha-entardecer',
  'casco',
  'igrejinha-noite',
  'jardim-luz',
].map(id => tourStations.findIndex(s => s.id === id));

function applyAtmosphere(weather, ocean, station) {
  weather.climate = station.climate;
  weather.sea = station.sea ?? -1;
  weather.setHour(station.hour, true);
  ocean.uniforms.opticalDensity.value = station.water ?? 1;
}

export class MenuShowcase {
  constructor(baseCamera, ocean, weather, surfaceOnly=false) {
    // Avoid activating the entire dive renderer while waiting at the menu.
    this.order=surfaceOnly?menuOrder.filter(i=>tourStations[i].id.startsWith('igrejinha-')):menuOrder;
    this.baseCamera = baseCamera;
    this.camera = baseCamera.clone(false);
    this.ocean = ocean;
    this.weather = weather;
    this.elapsed = 0;
    this.index = -1;
    this.active = true;
  }

  frame(dt) {
    if (!this.active) return this.baseCamera;
    this.elapsed += dt;
    const stopDuration = 8.5;
    const nextIdx = Math.floor(this.elapsed / stopDuration) % this.order.length;
    const localT = this.elapsed % stopDuration;
    const station = tourStations[this.order[nextIdx]];
    if (nextIdx !== this.index) {
      this.index = nextIdx;
      applyAtmosphere(this.weather, this.ocean, station);
    }
    this.camera.userData.fauna = station.fauna ? { ...station.fauna, yaw: -0.18 } : null;
    station.pose(this.camera, localT, this.ocean.seaLevel);
    if (this.camera.aspect !== this.baseCamera.aspect) {
      this.camera.aspect = this.baseCamera.aspect;
      this.camera.updateProjectionMatrix();
    }
    return this.camera;
  }

  get lamp() {
    if (!this.active || this.index < 0) return 0;
    return tourStations[this.order[this.index]].lamp ?? 0;
  }
}

export class AutoTour {
  constructor(baseCamera, ocean, weather, renderer, onToggle) {
    this.base = baseCamera;
    this.camera = baseCamera.clone(false);
    this.ocean = ocean;
    this.weather = weather;
    this.renderer = renderer;
    this.onToggle = onToggle;

    const el = id => document.getElementById(id);
    this.hud = el('tour-hud');
    this.titleEl = el('tour-title');
    this.metaEl = el('tour-meta');
    this.statsEl = el('tour-stats');
    this.reportModal = el('fps-report');
    this.reportText = el('fps-results');
    this.reportBtn = el('tour-report-btn');
    this.closeBtn = el('tour-close');
    this.reportClose = el('fps-close');

    this.footer = el('tour-footer');
    this.toggleBtn = el('tour-toggle');
    this.drawer = el('tour-drawer');
    this.autoBtn = el('tour-auto-btn');
    this.prevBtn = el('tour-prev');
    this.nextBtn = el('tour-next');
    this.biomeSelect = el('tour-biome');
    this.climateSelect = el('tour-climate');
    this.waterSelect = el('tour-water');
    this.seaSelect = el('tour-sea');
    this.hourSlider = el('tour-hour');
    this.hourLabel = el('tour-hour-label');

    this.gl = renderer.getContext();
    this.timer = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');

    this.active = false;
    this.autoCycle = true;
    this.index = 0;
    this.stationElapsed = 0;
    this.samples = [];
    this.gpuSamples = [];
    this.results = new Map();
    this.refresh = 0;
    this.query = null;
    this.gpu = null;

    tourStations.forEach((s, i) => this.biomeSelect?.add(new Option(`${i + 1}. ${s.name}`, i)));
    if (this.climateSelect) {
      this.climateSelect.add(new Option('Automático', 'Auto'));
      for (const name of Object.keys(climates)) this.climateSelect.add(new Option(name, name));
    }

    this.toggleBtn?.addEventListener('click', () => this.setDrawer(!this.drawerOpen));
    this.autoBtn?.addEventListener('click', () => {
      this.autoCycle = !this.autoCycle;
      this.syncControls();
    });
    this.prevBtn?.addEventListener('click', () => {
      this.autoCycle = false;
      this.select((this.index - 1 + tourStations.length) % tourStations.length, true);
    });
    this.nextBtn?.addEventListener('click', () => {
      this.autoCycle = false;
      this.select((this.index + 1) % tourStations.length, true);
    });
    this.biomeSelect?.addEventListener('change', () => {
      this.autoCycle = false;
      this.select(this.biomeSelect.selectedIndex, true);
    });
    this.climateSelect?.addEventListener('change', () => {
      this.weather.climate = this.climateSelect.value;
      this.weather.update();
      this.syncHeader();
    });
    this.waterSelect?.addEventListener('change', () => {
      this.ocean.uniforms.opticalDensity.value = Number(this.waterSelect.value);
      this.syncHeader();
    });
    this.seaSelect?.addEventListener('change', () => {
      this.weather.sea = Number(this.seaSelect.value);
      this.weather.update();
      this.syncHeader();
    });
    this.hourSlider?.addEventListener('input', () => {
      const h = Number(this.hourSlider.value) / 60;
      this.weather.setHour(h, true);
      this.syncHourText(h);
      this.syncHeader();
    });
    this.reportBtn?.addEventListener('click', () => {
      this.renderReport();
      this.reportModal.hidden = !this.reportModal.hidden;
    });
    this.reportClose?.addEventListener('click', () => { this.reportModal.hidden = true; });
    this.closeBtn?.addEventListener('click', () => this.close());

    window.addEventListener('keydown', e => {
      if (!this.active || e.repeat) return;
      if (e.code === 'Escape') {
        if (!this.reportModal.hidden) this.reportModal.hidden = true;
        else this.close();
      } else if (e.code === 'KeyH') {
        this.setUiHidden(!this.uiHidden);
      } else if (e.code === 'KeyC') {
        if (this.uiHidden) {
          this.setUiHidden(false);
          this.setDrawer(true);
        } else {
          this.setDrawer(!this.drawerOpen);
        }
      } else if (e.code === 'ArrowRight') {
        this.autoCycle = false;
        this.select((this.index + 1) % tourStations.length, true);
      } else if (e.code === 'ArrowLeft') {
        this.autoCycle = false;
        this.select((this.index - 1 + tourStations.length) % tourStations.length, true);
      }
    });
  }

  get drawerOpen() {
    return Boolean(this.drawer && !this.drawer.hidden);
  }

  setUiHidden(hidden) {
    this.uiHidden = Boolean(hidden);
    if (this.hud) this.hud.hidden = this.uiHidden;
    if (this.footer) this.footer.hidden = this.uiHidden;
    if (this.uiHidden && this.reportModal) this.reportModal.hidden = true;
  }

  setDrawer(open) {
    if (!this.drawer || !this.toggleBtn) return;
    this.drawer.hidden = !open;
    this.toggleBtn.setAttribute('aria-expanded', String(open));
    this.toggleBtn.textContent = open ? '▼ Ocultar controles (C)' : '▲ Câmeras, biomas e clima (C)';
  }

  open() {
    this.active = true;
    this.autoCycle = true;
    this.results.clear();
    this.savedDensity = this.ocean.uniforms.opticalDensity.value;
    this.savedOffset = this.ocean.uniforms.waveOffset.value.clone();
    this.ocean.uniforms.waveOffset.value.set(42, 16);
    this.setUiHidden(false);
    this.reportModal.hidden = true;
    this.setDrawer(false);
    this.onToggle(true);
    this.select(0, true);
  }

  close() {
    if (!this.active) return;
    this.active = false;
    this.resetTimer();
    this.hud.hidden = true;
    this.footer.hidden = true;
    this.reportModal.hidden = true;
    this.ocean.uniforms.opticalDensity.value = this.savedDensity ?? 1;
    if (this.savedOffset) this.ocean.uniforms.waveOffset.value.copy(this.savedOffset);
    this.onToggle(false);
  }

  select(index, applyPreset = true) {
    this.resetTimer();
    this.index = index;
    this.stationElapsed = 0;
    this.lastFrame = undefined;
    this.samples = [];
    this.gpuSamples = [];
    this.refresh = 0;
    const station = tourStations[index];
    if (applyPreset) applyAtmosphere(this.weather, this.ocean, station);
    this.syncControls();
    this.syncHeader();
  }

  syncHourText(hour) {
    if (!this.hourLabel) return;
    const m = Math.round(((hour % 24) + 24) % 24 * 60) % 1440;
    this.hourLabel.textContent = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }

  syncControls() {
    if (this.biomeSelect) this.biomeSelect.selectedIndex = this.index;
    if (this.autoBtn) {
      this.autoBtn.setAttribute('aria-pressed', String(this.autoCycle));
      this.autoBtn.textContent = this.autoCycle ? 'Tour automático: Ligado' : 'Tour automático: Fixo';
    }
    if (this.climateSelect) this.climateSelect.value = this.weather.climate;
    if (this.waterSelect) this.waterSelect.value = String(this.ocean.uniforms.opticalDensity.value);
    if (this.seaSelect) this.seaSelect.value = String(this.weather.sea);
    if (this.hourSlider) this.hourSlider.value = Math.round(((this.weather.hour % 24) + 24) % 24 * 60) % 1440;
    this.syncHourText(this.weather.hour);
  }

  syncHeader() {
    const station = tourStations[this.index];
    if (this.titleEl) this.titleEl.textContent = `${station.name}`;
    const m = Math.round(((this.weather.hour % 24) + 24) % 24 * 60) % 1440;
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const density = this.ocean.uniforms.opticalDensity.value;
    const waterName = density <= 0.85 ? 'Cristalina' : density >= 2 ? 'Turva' : 'Tropical';
    if (this.metaEl) {
      this.metaEl.textContent = `${station.kind} · ${this.index + 1}/${tourStations.length} · ${this.weather.current} · ${hh}:${mm} · Água ${waterName}`;
    }
  }

  resetTimer() {
    if (this.query) this.gl.deleteQuery(this.query);
    this.query = null;
    this.gpu = null;
  }

  beginRender() {
    if (!this.timer) return;
    const gl = this.gl;
    if (this.query) {
      if (!gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) return;
      this.gpu = gl.getParameter(this.timer.GPU_DISJOINT_EXT)
        ? null
        : gl.getQueryParameter(this.query, gl.QUERY_RESULT) / 1e6;
      if (this.gpu !== null && this.samples.length) {
        this.gpuSamples.push(this.gpu);
        if (this.gpuSamples.length > 60) this.gpuSamples.shift();
      }
      gl.deleteQuery(this.query);
      this.query = null;
    }
    const now = performance.now();
    if (now < (this.nextQuery ?? 0)) return;
    this.nextQuery = now + 100;
    this.query = gl.createQuery();
    if (!this.query) return;
    gl.beginQuery(this.timer.TIME_ELAPSED_EXT, this.query);
    this.running = true;
  }

  frame(now, dt) {
    if (!this.active) return this.base;
    this.stationElapsed += dt;
    if (this.lastFrame !== undefined && this.stationElapsed > 0.6) {
      this.samples.push(now - this.lastFrame);
      if (this.samples.length > 300) this.samples.shift();
    }
    this.lastFrame = now;

    const station = tourStations[this.index];
    if (this.autoCycle && this.stationElapsed * 1000 >= station.ms) {
      const summary = summarizeFrames(this.samples);
      if (summary) this.results.set(station.name, summary);
      const next = (this.index + 1) % tourStations.length;
      if (next === 0 && !this.reportModal.hidden) this.renderReport();
      this.select(next, true);
    }

    const activeStation = tourStations[this.index];
    this.camera.userData.fauna = activeStation.fauna ? { ...activeStation.fauna, yaw: -0.18 } : null;
    this.camera.userData.encounter=null;
    activeStation.pose(this.camera, this.stationElapsed, this.ocean.seaLevel);
    if (this.camera.aspect !== this.base.aspect) {
      this.camera.aspect = this.base.aspect;
      this.camera.updateProjectionMatrix();
    }
    return this.camera;
  }

  get lamp() {
    if (!this.active) return 0;
    return tourStations[this.index].lamp ?? 0;
  }

  renderReport() {
    if (!this.reportText) return;
    const currentSummary = summarizeFrames(this.samples);
    if (currentSummary) this.results.set(tourStations[this.index].name, currentSummary);
    const lines = tourStations.map(s => {
      const data = this.results.get(s.name);
      return data
        ? `${s.name}: ${data.fps.toFixed(1)} FPS · p95 ${data.p95.toFixed(1)} ms · pico ${data.max.toFixed(1)} ms · >50 ms: ${data.slow}`
        : `${s.name}: aguardando medição…`;
    });
    this.reportText.textContent = lines.join('\n');
  }

  report(now) {
    if (this.running) {
      this.gl.endQuery(this.timer.TIME_ELAPSED_EXT);
      this.running = false;
    }
    if (now < this.refresh) return;
    this.refresh = now + 350;
    const stats = summarizeFrames(this.samples);
    const { render } = this.renderer.info;
    const gpu = this.gpuSamples.length
      ? `${(this.gpuSamples.reduce((a, b) => a + b, 0) / this.gpuSamples.length).toFixed(1)} ms`
      : '—';
    const timing = stats ? `${stats.fps.toFixed(1)} FPS · p95 ${stats.p95.toFixed(1)} ms` : 'Aquecendo…';
    if (this.statsEl) {
      this.statsEl.textContent = `${timing} · ${this.renderer.domElement.width}×${this.renderer.domElement.height} · GPU ${gpu} · ${render.calls} draws · ${render.triangles.toLocaleString('pt-BR')} tri`;
    }
  }
}
