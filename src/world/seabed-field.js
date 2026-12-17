export const islandScale = 1.25;
const seed = 260217;
export const chunkSize = 32;
export const graniteSite={id:'PassagemGranito',name:'Passagem de granito',x:34,z:-35,fish:'Garoupa'};
export function graniteRange(x,z){
  return Math.max(Math.abs(x-graniteSite.x),Math.abs(z-graniteSite.z));
}
export const gridStep = 1;

export const biomes = [
  { name: 'Banco de areia', fish: 'Parati', density: 138, color: '#b9a47d', depth: -5.1,
    models: ['Alga_Capim', 'Alga_Fita', 'Alga_Oliva', 'Rocha_Seixo', 'Rocha_Laje'],
    fauna: ['Fauna_Prata', 'Fauna_Dourada', 'Fauna_Agulha'] },
  { name: 'Recife de corais', fish: 'Sargo', density: 252, color: '#95876a', depth: -7.2,
    models: ['Coral_Roseta', 'Coral_Colonia', 'Coral_Tubos', 'Coral_Ramos', 'Coral_Placa', 'Alga_Leque', 'Alga_Plumosa', 'Alga_Rubra', 'Rocha_Estrato', 'Rocha_Laje'],
    fauna: ['Fauna_Azul', 'Fauna_Cobre', 'Fauna_Listrada', 'Fauna_Prata'] },
  { name: 'Costão profundo', fish: 'Garoupa', density: 194, color: '#5d5246', depth: -11.2,
    models: ['Rocha_Bloco', 'Rocha_Espigao', 'Rocha_Estrato', 'Alga_Oliva', 'Alga_Rubra', 'Coral_Colonia', 'Coral_Tubos', 'Coral_Placa'],
    fauna: ['Fauna_Costal', 'Fauna_Listrada', 'Fauna_Azul'] },
];

export function randomAt(x, z, channel = 0) {
  let value = seed ^ Math.imul(x, 0x85ebca6b) ^ Math.imul(z, 0xc2b2ae35) ^ Math.imul(channel, 0x27d4eb2d);
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d);
  value = Math.imul(value ^ (value >>> 12), 0x297a2d39);
  return ((value ^ (value >>> 15)) >>> 0) / 4294967296;
}

const smooth = (a,b,x) => {
  const t = Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
};

export function noise(x,z,channel) {
  const i=Math.floor(x), j=Math.floor(z);
  const u=smooth(0,1,x-i), v=smooth(0,1,z-j);
  const a=randomAt(i,j,channel)*(1-u)+randomAt(i+1,j,channel)*u;
  const b=randomAt(i,j+1,channel)*(1-u)+randomAt(i+1,j+1,channel)*u;
  return a*(1-v)+b*v;
}

// 150 m square in world coordinates. The authored coast ends at z=32.
export const bonfimBounds = { minX:-55, maxX:95, minZ:-45, maxZ:105 };
export const sandBank = { x:0, z:56, halfWidth:20, halfLength:17.5 };
export const meadowSite={id:'PradariaBonfim',name:'Pradaria marinha da Bonfim',fish:'Parati',x:-36,z:54};
export function meadowAxis(z){
  return meadowSite.x+1.45*Math.sin((z-53)*.42)+.46*Math.sin((z-54)*.83);
}
export function meadowCover(x,z){
  const a=Math.abs(x-meadowSite.x),b=Math.abs(z-meadowSite.z);
  if(a>=20 || b>=24)return 0;
  return (1-smooth(11,20,a))*(1-smooth(16,24,b));
}
export function meadowDensity(x,z){
  const cover=meadowCover(x,z);
  if(!cover || x>=-20 || x<=-52 || z<=33 || z>=77)return 0;
  // Sparse runners advance into the sediment, leaving the bank itself clear.
  const edge=noise(x*.32,z*.32,733)-.5;
  const border=smooth(-52,-49,x)*smooth(33,37,z)*(1-smooth(71,77,z));
  const runners=(1-smooth(-25,-20,x+edge*2.3))*(1-bankCover(x,z));
  const fringe=noise(x*1.2,z*1.2,315);
  const distance=Math.abs(x-meadowAxis(z))+.48*(fringe-.5);
  const lane=smooth(.98,1.78,distance+.27*Math.sin(z*1.7));
  const clearing=smooth(1.15,2.6,Math.hypot(x+42,z-49)+fringe*.65);
  const patch=smooth(.14,.63,noise(x*.29,z*.29,314)+fringe*.18);
  return border*runners*smooth(.22,.96,cover+.15*edge)*lane*clearing*(.15+.85*patch);
}
export function bankDistance(x,z) {
  const dx=Math.abs(x-sandBank.x)-sandBank.halfWidth;
  const dz=Math.abs(z-sandBank.z)-sandBank.halfLength;
  const core=Math.hypot(Math.max(0,dx),Math.max(0,dz))+Math.min(0,Math.max(dx,dz));
  const shoal=Math.hypot((x-3)*.83,z-73)-18+1.6*Math.sin(x*.24);
  // An elongated sand tongue runs east from the bank toward the granite ledges.
  const along=Math.min(1,Math.max(0,(x-15)/36));
  const tongue=Math.hypot(x-(15+36*along),z-(54-22*along)-2*Math.sin(Math.PI*along))
    -(12-6*along);
  return Math.min(core,tongue,shoal);
}

export function bankCover(x,z) {
  if (z<=18 || z>100 || x< -31 || x>65) return 0;
  const d=bankDistance(x,z);
  const shoreFade=1-smooth(19,30,x);
  return smooth(24+8*shoreFade,27+8*shoreFade,z)*(1-smooth(2,6.5,d+smooth(2,5,d)*(noise(x/5,z/5,83)-.5)*2));
}

function bonfimLedges(x,z){
  if(x<17 || x>60 || z<=-43 || z>=43)return 0;
  const axis=39+6*Math.sin((z+13)*.046);
  const edge=1-smooth(4,15,Math.abs(x-axis));
  return edge*smooth(-43,-29,z)*(1-smooth(29,43,z))*(1-bankCover(x,z));
}

// Continuous habitat controls. Fade to the existing ocean in the last 8 metres.
export function bonfimHabitat(x,z,depth) {
  const b=bonfimBounds;
  const blend=smooth(0,8,Math.min(x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z));
  if(!blend)return null;
  const sediment=bankCover(x,z);
  const reef=1-smooth(10,23,Math.hypot(x-44,z+15));
  const cliff=1-smooth(8,20,Math.hypot(x-10,z+24));
  const rock=Math.max(bonfimLedges(x,z),Math.max(reef,cliff,smooth(.4,.75,biomeValue(x,z)))*(1-sediment));
  const current=noise(x/18,z/18,86);
  const light=Math.exp(-depth*.074);
  const fertility=(.45*noise(x/12,z/12,64)+.3*light+.25*current)*(1-sediment);
  return {blend,rock,sediment,current,light,fertility};
}

export function biomeValue(x,z) {
  const cover=bankCover(x,z);
  if(cover===1)return .2;
  return (noise(x/61,z/61,2)*.68+noise(x/135,z/135,3)*.32)*(1-cover)+.2*cover;
}

// Overlap both sides of each biome threshold, retaining coherent patches.
export function coastalMixture(x,z){
  const native=biomeValue(x,z);
  const ledges=bonfimLedges(x,z);
  const reef=1-smooth(12,38,Math.hypot(x-44,z+15));
  const v=native+(.66-.19*reef-native)*ledges;
  const sand=1-smooth(.28,.44,v);
  const granite=smooth(.51,.67,v);
  return {sand,reef:1-sand-granite,granite};
}

export function biomeAt(x,z) {
  const value=biomeValue(x,z);
  return biomes[value<.36?0:value<.59?1:2];
}

export function outsideAuthored(x,z) {
  return Math.min(smooth(36,65,Math.hypot(x+1,z)),
    smooth(23,41,Math.hypot(x-44,z+15)));
}

// The Bonfim transition shares the modeled beach's coordinates and nearshore grade.
const pierRotation = Math.PI + Math.atan(.071);
const pierCos = Math.cos(pierRotation);
const pierSin = Math.sin(pierRotation);

function coastalFloor(x, z) {
  const dx = x - 16.1;
  const dz = 8.55 - z;
  const bx = -17.82 + pierCos * dx + pierSin * dz;
  const by = 11.88 - pierSin * dx + pierCos * dz;
  const distance = Math.hypot((bx + 1) / 1.28, (by + 1) / 3.05);
  return -.72 - .225 * Math.max(0, distance - 4.1)
    + .14 * Math.sin(bx * .44 + by * .21) * Math.sin(by * .38 - bx * .18);
}

// A warped shelf edge, a continental slope and branching fault valleys.
// Do not flatten the far field: the mean level falls logarithmically while
// ridges and channels continue to vary at every coordinate.
function bathymetry(x,z) {
  const r = Math.hypot(x,z);
  if (r < 32) return 0;
  const warp = noise(x/52,z/52,21)-.5;
  const shelf = r + 32*warp + 5*Math.sin(z*.09+x*.023);
  const wall = smooth(45,78,shelf);
  const slope = smooth(78,220,r);
  const deep = Math.max(0,r-135);
  const basin = 37*Math.log1p(deep/170);
  const fault = Math.abs(noise(x/74+warp*.52,z/78,22)-.48);
  const trench = (1-smooth(.015,.145,fault))*(8*wall+24*slope);
  const ridge = smooth(.46,.81,noise(x/47,z/50,23));
  const small = noise(x/11,z/12,24);
  return smooth(32,58,r) * (wall*(9+7*warp) + slope*17 + basin + trench
    - ridge*(wall*6+slope*14) + (small-.5)*(3+6*slope));
}

export const gorgeSite={id:'DesfiladeiroBonfim',name:'Desfiladeiro submarino',fish:'Xaréu',x:-144,z:16};
export function gorgeCover(x,z){
  return 1-smooth(16,33,Math.max(Math.abs(x-gorgeSite.x),.55*Math.abs(z-gorgeSite.z)));
}

export const slopeSite={id:'TaludeBonfim',name:'Fundos profundos da Bonfim',fish:'Garoupa',x:144,z:16};
export function slopeCover(x,z){
  return 1-smooth(16,36,Math.hypot(x-slopeSite.x,.62*(z-slopeSite.z)));
}

// Submerged shelves. Coordinates are in metres, relative to Bonfim.
// Each has a sheltered lagoon, a sandy passage and an exposed reef rim.
// Use world-space fields so a colony never depends on the loaded tile set.
// Regional preferences reuse the species already supported by each substrate.
const regions=[
  {name:'Lajes Douradas', algae:'Alga_Sargaco', sand:'Fauna_Dourada', reef:'Fauna_Cobre', granite:'Fauna_Costal',
    rock:'Rocha_Camada', shape:[1.24,.62,1.12], strike:-.64, coral:'Coral_Terraço'},
  {name:'Agulhas Azuis', algae:'Alga_Laminaria', sand:'Fauna_Agulha', reef:'Fauna_Azul', granite:'Fauna_Azul',
    rock:'Rocha_Dobra', shape:[.73,1.36,.76], strike:.93, coral:'Coral_Crista'},
  {name:'Jardim Rubro', algae:'Alga_Carmesim', sand:'Fauna_Prata', reef:'Fauna_Listrada', granite:'Fauna_Listrada',
    rock:'Rocha_Dobra', shape:[1.13,.86,1.05], strike:.28, coral:'Coral_Atol'},
  {name:'Cristas de Cobre', algae:'Alga_Fita', sand:'Fauna_Dourada', reef:'Fauna_Cobre', granite:'Fauna_Listrada',
    rock:'Rocha_Camada', shape:[1.35,1.08,.61], strike:.64, coral:'Coral_Crista'},
  {name:'Terraços do Norte', algae:'Alga_Capim', sand:'Fauna_Prata', reef:'Fauna_Azul', granite:'Fauna_Costal',
    rock:'Rocha_Camada', shape:[.88,.77,1.32], strike:-.28, coral:'Coral_Terraço'}
];
const shelves=[
  // Centre, axes, rotation, signed bay position and drop in metres.
  [365,-125,201,113,.8,.6,.24,5],
  [-392,-121,163,96,.6,-.8,-.31,7],
  [27,416,224,128,.96,-.28,.12,4],
  [-490,160,139,91,.8,-.6,-.17,6],
  [102,-436,196,108,.96,.28,.34,8]
];

// Terrain, slope and habitat queries reuse the same metre grid.
const shelfCache=new Array(128*128);
export function outerShelf(x,z){
  if(!Number.isInteger(x)||!Number.isInteger(z))return sampleShelf(x,z);
  const index=(x&127)+128*(z&127);
  const entry=shelfCache[index];
  if(entry && entry.x===x && entry.z===z)return entry.value;
  const value=sampleShelf(x,z);
  shelfCache[index]={x,z,value};
  return value;
}

function sampleShelf(x,z){
  for(let index=0;index<shelves.length;index++){
    const [cx,cz,length,width,c,s,bayOffset,drop]=shelves[index];
    const dx=x-cx,dz=z-cz;
    if(Math.abs(dx)>length+width || Math.abs(dz)>length+width)continue;
    const u=(dx*c+dz*s)/length;
    const v=(dz*c-dx*s)/width+.16*Math.sin(u*5)+.12*(noise(x/35,z/35,261)-.5);
    const r=Math.hypot(u,v);
    if(r>=1)continue;
    const blend=1-smooth(.67,1,r);
    // Widen the sandy run near the centre and taper it between the ledges.
    const widening=.038*(1-smooth(.18,.68,Math.abs(u)));
    const mainChannel=1-smooth(.07+widening,.19+widening,Math.abs(v+.12*Math.sin(8*u)));
    // A side channel opens into a sheltered bowl cut through the rocky rim.
    const across=v*Math.sign(bayOffset);
    const bend=u-bayOffset+.055*Math.sin(12*across+bayOffset*7);
    const branch=(1-smooth(.019,.07,Math.abs(bend)))*smooth(-.18,.04,across)
      *(1-smooth(.54,.75,across));
    const bay=1-smooth(.48,1,Math.hypot(bend/.20,(across-.47)/.25));
    const clearing=1-smooth(.46,1,Math.hypot((u+bayOffset)/.086,(across+.47)/.105));
    const inlet=Math.max(mainChannel,branch,bay,clearing);
    const rim=smooth(.36,.65,r)*(1-inlet);
    const grass=(1-rim)*(1-inlet)*smooth(-.21,.15,v);
    const scarp=smooth(.56,.56+5/width,r+.036*Math.sin(14*u+bayOffset))
      *smooth(-.32,.16,across)*(1-inlet);
    const depth=4.9+3.8*rim+1.4*inlet+1.2*noise(x/26,z/26,262)
      +drop*scarp+1.7*bay+1.2*branch;
    return {blend,inlet,rim,grass,depth,region:regions[index]};
  }
  return null;
}

function originalBed(x,z) {
  const region=biomeValue(x,z);
  const reef=smooth(.32,.46,region);
  const cliff=smooth(.55,.68,region);
  const target=biomes[0].depth+(biomes[1].depth-biomes[0].depth)*reef+(biomes[2].depth-biomes[1].depth)*cliff;
  const relief=(noise(x/17,z/17,5)-.5)*(1.05+reef*1.9+cliff*2.1)+(noise(x/4,z/4,6)-.5)*(.36+cliff*.70);
  const ripples=Math.sin(x*.70+z*.30+noise(x/8,z/8,8)*2)*.080*(1-reef);
  const coastBlend = smooth(21, 55, Math.hypot(x / islandScale + 1, z / islandScale));
  const terrace = smooth(20,41,Math.hypot(x,z)) * (1-coastBlend);
  const open = -bathymetry(x,z) -terrace*2.1 + coastalFloor(x/islandScale,z/islandScale) * islandScale * (1-coastBlend) + (target+relief+ripples) * coastBlend;
  // Submerged banks on the outer shelf. Keep the ocean basin and Bonfim intact.
  const distance=Math.hypot(x,z);
  if(distance>175 && distance<750){
    const ridge=noise(x/94,z/94,941)*.83+.17*noise(x/39,z/39,942);
    const rise=smooth(.47,.76,ridge)*smooth(175,256,distance)*(1-smooth(550,750,distance));
    const summit=-3.7-4.3*noise(x/38,z/38,943)+.13*Math.sin(x*.54+z*.37);
    const floor=open+rise*(summit-open);
    const shelf=outerShelf(x,z);
    if(!shelf)return floor;
    const top=-shelf.depth+relief*(.07+.62*shelf.rim)+.09*Math.sin(x*.72+z*.36);
    return floor+shelf.blend*(top-floor);
  }
  const gorge=gorgeCover(x,z);
  if(gorge){
    const channel=1-smooth(2,10,Math.abs(x-gorgeSite.x));
    return open+gorge*(-26-9*channel+1.3*Math.sin(z*.64)+noise(x,z,978)-open);
  }
  const weight=slopeCover(x,z);
  if(weight){
    const u=x-slopeSite.x,v=z-slopeSite.z;
    const lip=u-2+.76*Math.sin(.51*v);
    const silt=-34-.19*u-.26*(lip+Math.sqrt(lip*lip+2.1))+.09*v+.14*Math.sin(u*1.14+v*.78)
      +.18*(noise(x*.47,z*.47,621)-.5);
    return open+(silt-open)*weight;
  }
  // The reef is rooted directly in this continuous surface.
  const meadow=meadowCover(x,z);
  const extension=bankCover(x,z)*Math.max(smooth(20,32,x),smooth(73,81,z));
  const ledges=bonfimLedges(x,z);
  if(!extension && !ledges && !meadow && (z<=32 || z>=96 || Math.abs(x)>=32))return open;
  // Long offshore slope, short join on the beach side. Keep solid sites intact.
  const bank=Math.max(extension,(1-smooth(20,32,Math.abs(x)))*smooth(32,38.5,z)*(1-smooth(73.5,96,z)));
  const sand=-4.08-.012*(z-56)+.12*Math.sin(.29*x+.19*z)
    +.048*Math.sin(x*1.41+z*.87+noise(x/6,z/6,82)*2);
  const granite=open+ledges*(.63*Math.sin(x*.48+z*.10)+.4*Math.sin(z*.34));
  const base=granite+(sand-granite)*bank;
  if(!meadow)return base;
  const shelf=-4.14+.16*Math.sin(x*.42+z*.28)+.07*Math.cos(z*.82-x*.38)+.24*(noise(x*.2,z*.2,317)-.5);
  return base+(shelf-base)*meadow*(1-bank);
}

// Fixed first encounters, then deterministic habitats on the outer shelf.
// Local cross-track offset shared by planting, schools and the guided swim.
export function kelpAxis(v){
  return 1.62*Math.sin(v*.30)+.43*Math.sin(v*.58+.5);
}

const highlights=new Map([['1,1','kelp-gigante'],['2,1','caverna'],['2,2','canion'],
  ['1,2','naufragio'],['-3,3','jardim-luminoso']]);
const labels={'kelp-gigante':'Floresta de Algas',caverna:'Gruta das duas bocas',
  canion:'Garganta azul',naufragio:'Casco partido','jardim-luminoso':'Jardim Bioluminescente'};
const cache=new Map();
export function diveSite(cx,cz){
  const key=cx+','+cz;
  if(cache.has(key))return cache.get(key);
  const x=(cx+.5)*chunkSize,z=(cz+.5)*chunkSize;
  let kind=highlights.get(key);
  const y=originalBed(x,z);
  const nearIsland=islandHeight && x>980 && x<2070 && islandHeight(x,z)!==null;
  if(!kind && !nearIsland && !gorgeCover(x,z) && !slopeCover(x,z) && Math.hypot(x,z)>110 && y< -13){
    const r=randomAt(cx,cz,5307);
    if(r<.13)kind='caverna';
    else if(r<.28)kind='canion';
    else if(r<.32)kind='naufragio';
    else if(r<.58)kind=y< -28?'jardim-luminoso':'kelp-gigante';
  }
  const solid=['caverna','canion','naufragio'].includes(kind);
  const angle=highlights.has(key)?0:Math.floor(randomAt(cx,cz,7031)*4)*Math.PI*.5;
  const site=kind?{kind,solid,x,z,y,angle,name:labels[kind],id:'Sitio_'+key}:null;
  if(cache.size>=128)cache.delete(cache.keys().next().value);
  cache.set(key,site);
  return site;
}

// Registered after the Blender module loads. Cells are half-open, vertices inclusive.
let coastGrid;
export function installCoast(grid){coastGrid=grid;}
export function modeledCell(x,z){
  return !!coastGrid && x>=-20 && x<20 && z>=-40 && z<32;
}
// Long erosion lines cross chunk boundaries. Keep the authored island,
// slope, gorge and landmark footprints on their original bathymetry.
export function seabedLandform(x,z,site=diveSite(Math.floor(x/chunkSize),Math.floor(z/chunkSize))){
  const r=Math.hypot(x,z);
  if(r<=115)return null;
  let strength=smooth(115,158,r)*(1-gorgeCover(x,z))*(1-slopeCover(x,z));
  // Preserve the authored sand -> meadow -> reef -> granite transect.
  if(x< -215 && x> -344 && z>52 && z<116){
    strength*=smooth(12,31,Math.hypot(Math.max(0,Math.abs(x+279.5)-32.5),z-84));
  }
  if(site)strength*=smooth(11,15.8,Math.max(Math.abs(x-site.x),Math.abs(z-site.z)));
  if(!strength)return null;
  const u=.8*x+.6*z,v=.8*z-.6*x;
  const bend=19*(noise(u/54,v/42,1801)-.5);
  const across=v+bend;
  const fault=Math.abs(noise(u/81,across/26,1802)-.5);
  const shelf=outerShelf(x,z);
  const mix=shelf?.blend??0;
  const channel=strength*((1-mix)*(1-smooth(.035,.136,fault))+mix*(shelf?.inlet??0));
  const stone=strength*((1-mix)*smooth(.42,.73,noise(x/62,z/62,1803))+mix*(shelf?.rim??0))*(1-channel);
  const crest=stone*(1-smooth(.035,.28,Math.abs(noise(u/36,across/10,1804)-.51)));
  const step=smooth(.36,.68,noise(u/33,across/18,1805));
  const relief=2.75*crest+stone*1.45*(step-.5)-channel*(1.4+.24*Math.sin(across*1.34+.2*u));
  return {channel,stone,crest,relief,shelf};
}
// The same vertices are sampled by terrain, fish, collision probes and normals.
// A bounded direct-mapped cache holds four by four tiles without string keys.
const gridCache=new Float64Array(128*128*3).fill(NaN);
let islandHeight;
export function installIslandHeight(sample){
  islandHeight=sample;
  gridCache.fill(NaN);
  cache.clear();
}
export function bedVertex(x,z){
  if(coastGrid && x>=-20 && x<=20 && z>=-40 && z<=32 && Number.isInteger(x) && Number.isInteger(z))
    return coastGrid[(z+40)*41+x+20];
  if(!Number.isInteger(x)||!Number.isInteger(z))return sampleFloor(x,z);
  const i=3*((x&127)+128*(z&127));
  if(gridCache[i]===x && gridCache[i+1]===z)return gridCache[i+2];
  const h=sampleFloor(x,z);
  gridCache[i]=x;
  gridCache[i+1]=z;
  gridCache[i+2]=h;
  return h;
}

function sampleFloor(x,z){
  if(islandHeight && x>980 && x<2070){
    const elevation=islandHeight(x,z,openFloor);
    if(elevation!==null)return elevation;
  }
  return openFloor(x,z);
}

function openFloor(x,z){
  const site=diveSite(Math.floor(x/chunkSize),Math.floor(z/chunkSize));
  const base=originalBed(x,z);
  const form=seabedLandform(x,z,site);
  const h=form?base+form.relief*smooth(3,10,-base):base;
  if(site?.kind==='jardim-luminoso'){
    const dx=x-site.x,dz=z-site.z;
    const blend=1-smooth(9,15.9,Math.max(Math.abs(dx),Math.abs(dz)));
    const shelf=site.y+.28*Math.cos(dx*.72+dz*.4)+.18*Math.sin(dz*1.55)-.12*dz;
    return h+blend*(shelf-h);
  }
  if(site?.kind==='kelp-gigante'){
    const dx=x-site.x,dz=z-site.z;
    const blend=1-smooth(7,15.9,Math.max(Math.abs(dx),Math.abs(dz)));
    const shelf=site.y+.48*Math.sin(dx*.58+dz*.39)+.25*Math.cos(dz*.83)-.1*dz;
    return h+.9*blend*(1-bankCover(x,z))*(shelf-h);
  }
  if(!site?.solid)return h;
  const dx=x-site.x,dz=z-site.z;
  const radial=Math.hypot(dx,dz);
  const blend=1-smooth(7.8,15.8,radial);
  const across=Math.abs(dx*Math.cos(site.angle)-dz*Math.sin(site.angle));
  const bank=site.kind==='canion'?2.8*smooth(1.6,5,across):0;
  return h+blend*(site.y+bank+.17*Math.sin(dx*1.5+dz*.6)-h);
}

// The collision surface uses the same two triangles as the generated mesh.
export function bedHeight(x,z) {
  const x0=Math.floor(x/gridStep)*gridStep, z0=Math.floor(z/gridStep)*gridStep;
  const u=(x-x0)/gridStep, v=(z-z0)/gridStep;
  const a=bedVertex(x0,z0), d=bedVertex(x0+gridStep,z0+gridStep);
  if (u>=v) {
    const b=bedVertex(x0+gridStep,z0);
    return a*(1-u)+b*(u-v)+d*v;
  }
  const c=bedVertex(x0,z0+gridStep);
  return a*(1-v)+c*(v-u)+d*u;
}

export const oceanBiomes={
  sand:biomes[0],reef:biomes[1],
  granite:{...biomes[2],name:'Costão granítico'},
  meadow:{name:'Pradaria marinha',fish:'Parati',fauna:['Fauna_Prata','Fauna_Dourada']},
  deep:{name:'Fundos profundos',fish:'Garoupa',fauna:['Fauna_Prata','Fauna_Costal']},
  gorge:{name:'Desfiladeiro submarino',fish:'Xaréu',fauna:['Fauna_Prata','Fauna_Agulha']}
};

// One deterministic draw per colony or shoal keeps neighbours together.
export function habitatAtRoll(eco,roll){
  for(const key in eco.weights){
    roll-=eco.weights[key];
    if(roll<0)return key;
  }
  return eco.kind;
}

export function schoolDensity(w){
  return Math.round(5*w.sand+11*w.meadow+21*w.reef+10*w.granite+28*w.gorge+3*w.deep);
}

// A stable light budget (independent of the weather) and substrate are shared
// by the terrain, habitat clusters, benthic fish and the location label.
export function oceanHabitat(x,z,depth,slope){
  const radius=Math.hypot(x,z);
  if(radius<=97)return null;
  const b=bonfimBounds;
  const margin=Math.max(b.minX-x,x-b.maxX,b.minZ-z,z-b.maxZ);
  const blend=smooth(97,126,radius)*smooth(0,12,margin)*(1-slopeCover(x,z))*(1-gorgeCover(x,z));
  if(!blend)return null;
  depth??=-bedHeight(x,z);
  slope??=Math.hypot(bedHeight(x+1,z)-bedHeight(x-1,z),bedHeight(x,z+1)-bedHeight(x,z-1))*.5;
  const light=Math.exp(-.076*Math.max(0,depth));
  const coast=1-smooth(95,240,radius);
  const site=diveSite(Math.floor(x/chunkSize),Math.floor(z/chunkSize));
  const form=seabedLandform(x,z,site);
  const channel=form?.channel??0;
  const shelf=form?.shelf;
  const mix=shelf?.blend??0;
  const stone=(1-mix)*smooth(.31,.62,biomeValue(x,z)+.09*coast+.28*(form?.stone??0))
    +mix*(shelf?.rim??0);
  const steep=smooth(.29,1.03,slope);
  const flow=(1-mix)*noise(x/23,z/23,944)+mix*(.21+.61*(shelf?.grass??0)+.55*(shelf?.rim??0));
  // Taper before the tile boundary so the neighbouring tile samples the same bed.
  const distance=site?Math.hypot(x-site.x,z-site.z):Infinity;
  const canyon=site?.kind==='canion' ? 1-smooth(5,13,distance):0;
  const shelter=site?(1-smooth(5,15.8,distance))*(site.solid?.85:site.kind==='kelp-gigante'?.55:.23):0;
  const hard=(1-(1-stone)*(1-steep)*(1-shelter))*(1-channel);
  const rockFace=steep+(1-steep)*shelter;
  const deep=smooth(23,37,depth);
  const grass=smooth(.36,.61,light)*smooth(.36,.66,flow)*(1-smooth(.13,.5,slope))*(1-channel);
  const reef=smooth(.13,.39,light)*(1-steep)*smooth(.2,.58,flow+.16*coast);
  const weights={
    sand:(1-hard)*(1-grass)*(1-deep),
    meadow:(1-hard)*grass*(1-deep),
    reef:hard*reef*(1-deep),
    granite:hard*(1-reef)*(1-deep)+rockFace*deep*.61,
    deep:deep*(1-.61*rockFace)
  };
  let kind='sand';
  for(const key in weights){
    weights[key]*=1-canyon;
    if(weights[key]>weights[kind])kind=key;
  }
  weights.gorge=canyon;
  if(canyon>weights[kind])kind='gorge';
  return {blend,depth,slope,light,flow,shelter,weights,kind,biome:oceanBiomes[kind],form,
    region:mix>0?shelf.region:null};
}

export function offshoreSite(x,z) {
  if(gorgeCover(x,z)>.72)return gorgeSite;
  if(slopeCover(x,z)>.72)return slopeSite;
  if(meadowCover(x,z)>.72)return meadowSite;
  if(graniteRange(x,z)<10)return graniteSite;
  if(bankDistance(x,z)<=0)return {id:'BancoBonfim',name:'Banco de areia da Bonfim',fish:'Parati'};
  if (outsideAuthored(x,z)<.82) return null;
  const ecology=oceanHabitat(x,z);
  const biome=ecology?.biome??biomeAt(x,z);
  const depth = ecology?.depth??-bedHeight(x,z);
  let habitat = ecology ? biome.name : depth>65 ? 'Bacia oceânica' : depth>33 ? 'Fundos profundos' :
    depth>16 ? 'Talude rochoso' : biome.name;
  if(ecology && ecology.blend>.65){
    const {weights,kind}=ecology;
    let neighbour;
    for(const key in weights)if(key!==kind && weights[key]>=.3 &&
      (!neighbour||weights[key]>weights[neighbour]))neighbour=key;
    if(neighbour)habitat+=' ↔ '+oceanBiomes[neighbour].name;
    if(ecology.form?.shelf?.blend>.5)habitat+=' · '+ecology.region.name;
  }
  return {
    id: 'Oceano_'+Math.floor(x/chunkSize)+'_'+Math.floor(z/chunkSize),
    name: habitat+' · '+Math.floor(x/chunkSize)+', '+Math.floor(z/chunkSize),
    fish: biome.fish,
  };
}

// At zero air, steer along the tunnel if the player isn't steering manually.
export function exitTunnel(eye,yaw,level,movement){
  if(movement.forward || movement.strafe)return;
  const site=diveSite(Math.floor(eye.x/chunkSize),Math.floor(eye.z/chunkSize));
  if(site?.kind==='naufragio'){
    const c=Math.cos(site.angle),s=Math.sin(site.angle);
    const u=c*(eye.x-site.x)-s*(eye.z-site.z);
    const v=s*(eye.x-site.x)+c*(eye.z-site.z);
    const h=eye.y-level-site.y;
    if(h>2.56 || Math.abs(u)>2.5 || Math.abs(v)>5.3 || Math.abs(u)<.35)return;
    // Aim for the nearest open water, outside the rail or through the hatch.
    const hull=(1.28+.34*h)*(1-.86*(Math.abs(v)/7.25)**3);
    const direction=Math.sign(u)*(Math.abs(u)>hull?1:-1);
    movement.forward=direction*(s*Math.cos(yaw)-c*Math.sin(yaw));
    movement.strafe=direction*(c*Math.cos(yaw)+s*Math.sin(yaw));
    movement.vertical=Math.max(-1,Math.min(1,(1.45-h)*1.6));
    return;
  }
  if(site?.kind!=='caverna' || eye.y-level>site.y+5.63)return;
  const dx=eye.x-site.x,dz=eye.z-site.z;
  const c=Math.cos(site.angle),s=Math.sin(site.angle);
  const along=s*dx+c*dz,across=c*dx-s*dz;
  // The middle chamber widens into two low recesses. Clear the shelves
  // sideways before swimming toward the nearer mouth.
  const chamber=Math.abs(along)<3.3;
  if(Math.abs(across)>(chamber?4.6:3.1) || Math.abs(along)>8.35)return;
  if(Math.abs(across)<.42 && Math.abs(along)<.57)return;
  const side=Math.max(-1,Math.min(1,-across*1.6));
  const dir=(along<0?-1:1)*(Math.abs(across)>1.22?0:1);
  const x=c*side+s*dir,z=c*dir-s*side;
  movement.forward=-Math.sin(yaw)*x-Math.cos(yaw)*z;
  movement.strafe=Math.cos(yaw)*x-Math.sin(yaw)*z;
  movement.vertical=Math.max(-1,Math.min(1,(level+site.y+1.85-eye.y)*1.6));
}
