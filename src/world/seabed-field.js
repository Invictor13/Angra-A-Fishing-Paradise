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
export function bankDistance(x,z) {
  const dx=Math.abs(x-sandBank.x)-sandBank.halfWidth;
  const dz=Math.abs(z-sandBank.z)-sandBank.halfLength;
  return Math.hypot(Math.max(0,dx),Math.max(0,dz))+Math.min(0,Math.max(dx,dz));
}

export function bankCover(x,z) {
  if (z<=32 || z>84 || Math.abs(x)>31) return 0;
  const d=bankDistance(x,z);
  return smooth(32,35,z)*(1-smooth(2,6.5,d+smooth(2,5,d)*(noise(x/5,z/5,83)-.5)*2));
}

// Continuous habitat controls. Fade to the existing ocean in the last 8 metres.
export function bonfimHabitat(x,z,depth) {
  const b=bonfimBounds;
  const blend=smooth(0,8,Math.min(x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z));
  if(!blend)return null;
  const sediment=bankCover(x,z);
  const reef=1-smooth(10,23,Math.hypot(x-44,z+15));
  const cliff=1-smooth(8,20,Math.hypot(x-10,z+24));
  const rock=Math.max(reef,cliff,smooth(.4,.75,biomeValue(x,z)))*(1-sediment);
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
  // The reef is rooted directly in this continuous surface.
  if(z<=32 || z>=96 || Math.abs(x)>=32)return open;
  // Long offshore slope, short join on the beach side. Keep solid sites intact.
  const bank=(1-smooth(20,32,Math.abs(x)))*smooth(32,38.5,z)*(1-smooth(73.5,96,z));
  const sand=-4.08-.012*(z-56)+.12*Math.sin(.29*x+.19*z)
    +.048*Math.sin(x*1.41+z*.87+noise(x/6,z/6,82)*2);
  return open+(sand-open)*bank;
}

// Fixed first encounters, then deterministic habitats on the outer shelf.
const highlights=new Map([['1,1','kelp-gigante'],['2,1','caverna'],['2,2','canion'],
  ['1,2','naufragio'],['-3,3','jardim-luminoso']]);
const labels={'kelp-gigante':'Bosque das fitas',caverna:'Gruta das duas bocas',
  canion:'Garganta azul',naufragio:'Casco partido','jardim-luminoso':'Jardim de luz'};
const cache=new Map();
export function diveSite(cx,cz){
  const key=cx+','+cz;
  if(cache.has(key))return cache.get(key);
  const x=(cx+.5)*chunkSize,z=(cz+.5)*chunkSize;
  let kind=highlights.get(key);
  const y=originalBed(x,z);
  if(!kind && Math.hypot(x,z)>110 && y< -13){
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
export function bedVertex(x,z){
  if(coastGrid && x>=-20 && x<=20 && z>=-40 && z<=32 && Number.isInteger(x) && Number.isInteger(z))
    return coastGrid[(z+40)*41+x+20];
  const h=originalBed(x,z);
  const site=diveSite(Math.floor(x/chunkSize),Math.floor(z/chunkSize));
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

export function offshoreSite(x,z) {
  if(graniteRange(x,z)<10)return graniteSite;
  if(bankDistance(x,z)<=0)return {id:'BancoBonfim',name:'Banco de areia da Bonfim',fish:'Parati'};
  if (outsideAuthored(x,z)<.82) return null;
  const biome=biomeAt(x,z);
  const depth = -bedHeight(x,z);
  const habitat = depth>65 ? 'Bacia oceânica' : depth>33 ? 'Cânion submarino' :
    depth>16 ? 'Talude rochoso' : biome.name;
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
  if(site?.kind!=='caverna' || eye.y-level>site.y+4)return;
  const dx=eye.x-site.x,dz=eye.z-site.z;
  const c=Math.cos(site.angle),s=Math.sin(site.angle);
  const along=s*dx+c*dz,across=c*dx-s*dz;
  if(Math.abs(across)>2.1 || Math.abs(along)>8.5)return;
  const side=Math.max(-1,Math.min(1,-across*1.6));
  const dir=along<0?-1:1;
  const x=c*side+s*dir,z=c*dir-s*side;
  movement.forward=-Math.sin(yaw)*x-Math.cos(yaw)*z;
  movement.strafe=Math.cos(yaw)*x-Math.sin(yaw)*z;
  movement.vertical=Math.max(-1,Math.min(1,(level+site.y+1.85-eye.y)*1.6));
}
