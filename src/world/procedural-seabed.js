import {seaFan,sponge} from './reef-garden.js';
import {buildGorge} from './gorge.js';
import { slopeLife } from './deep-slope.js';
import { Meadow, ribbons } from './meadow.js';
import {Encounters} from './encounters.js';
import { installPhotoFish } from './reef-fish.js';
import { sedimentColor } from './beach.js';
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Mesh,
  MeshStandardMaterial, Object3D, Vector3, Matrix4, Frustum, Sphere,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from '../../modelos/Ambientes/recife-referencia/pecas-procedurais.glb';
import corals from '../../modelos/Ambientes/recife-referencia/corais-oceano.glb';
import fauna from '../../modelos/Peixes/fauna-marinha/fauna-marinha.glb';
import colonies from '../../modelos/Ambientes/recife-referencia/colonias.glb';
import { DiveSites, discoveries } from './dive-sites.js';
import { kelpAxis, gorgeCover,gorgeSite,slopeCover, slopeSite, diveSite, bankCover, bonfimHabitat, meadowCover, graniteRange } from './seabed-field.js';
import { ReefRelief } from './reef-relief.js';
import forest from '../../modelos/Ambientes/floresta-submarina/floresta-submarina.glb';
import library from '../../modelos/Ambientes/recife-referencia/biblioteca-marinha.glb';
import { Wildlife, animals } from './wildlife.js';
import { MarineLife } from './marine-life.js';
import {
  noise, oceanHabitat, habitatAtRoll, bedVertex, coastalMixture, biomes, modeledCell, chunkSize, gridStep, offshoreSite, outsideAuthored, randomAt,
} from './seabed-field.js';

const meadow = ['Alga_Pradaria','Alga_Pradaria','Alga_Carmesim','Alga_Sargaco'];
// Distances in world metres. Each apron crosses tile boundaries while the
// authored centre keeps its own collision geometry and swimming lanes.
const aprons=[
  [34,-35,29,23,'granite'], [44,-15,31,27,'reef'],
  [-39,55,34,38,'grass'], [48,48,25,25,'kelp'],
  [48,80,29,26,'wreck'], [80,48,28,25,'cave'],
  [80,80,23,35,'canyon'], [-80,112,31,27,'garden']
];
function bonfimApron(x,z){
  let nearest=1, habitat;
  for(const [cx,cz,rx,rz,kind] of aprons){
    const d=((x-cx)/rx)**2+((z-cz)/rz)**2;
    if(d<nearest){
      nearest=d;
      habitat=kind;
    }
  }
  return nearest<.68+.32*noise(x/9,z/9,2107) ? habitat : null;
}

function coastalGrowth(x,z,depth){
  const distance=Math.hypot(x,(z+5)*.79);
  const edge=4*(noise(x/9,z/9,2111)-.5);
  return Math.min(1,Math.max(0,Math.min((depth-1.6)/5,(distance+edge-14)/17)));
}
const kelp = ['Alga_Laminaria','Alga_Sargaco','Alga_Pradaria','Alga_Capim','Alga_Carmesim','Alga_Fita'];
const gardens = ['Coral_Atol','Coral_Crista','Coral_Terraço'];
const up = new Vector3(0,1,0);

function assembleBarracuda(scene) {
  scene.updateMatrixWorld(true);
  const byMaterial = new Map();
  scene.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    g.translate(0, 0, 0.088);
    g.rotateY(-Math.PI / 2);
    g.scale(0.34, 0.34, 0.34);
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    mat.name = 'Animal_barracuda';
    if (!byMaterial.has(mat)) byMaterial.set(mat, []);
    byMaterial.get(mat).push(g);
  });
  const materials = [];
  const parts = [];
  for (const [mat, geos] of byMaterial) {
    materials.push(mat);
    parts.push(geos.length === 1 ? geos[0] : mergeGeometries(geos, false));
  }
  const merged = mergeGeometries(parts, true);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  const barracuda = new Mesh(merged, materials.length === 1 ? materials[0] : materials);
  barracuda.name = 'barracuda';
  return barracuda;
}
const coralGarden = ['Coral_Roseta','Coral_Ramos','Coral_Placa','Gorgonia_Solar','Rocha_Estrato','Coral_Colonia','Coral_Tubos','Rocha_Bloco'];
const wall = ['Rocha_Estrato','Rocha_Bloco','Esponja_Lanterna','Gorgonia_Solar','Coral_Tubos','Rocha_Espigao'];
const abyss = ['Rocha_Estrato','Rocha_Bloco','Rocha_Espigao','Esponja_Lanterna','Gorgonia_Solar'];



export class ProceduralSeabed {
  constructor(scene, underwater) {
    this.group = new Group();
    this.surfaceGroup=new Group();
    scene.add(this.surfaceGroup);
    this.meadow=new Meadow(this.group,underwater);
    this.group.visible = false;
    scene.add(this.group);
    this.underwater = underwater;
    this.chunks = new Map();
    this.relief = new ReefRelief(this.chunks);
    this.material = new MeshStandardMaterial({ vertexColors: true, roughness: .94 });
    this.material.name = 'Sedimento oceânico';
    this.transform = new Object3D();
    this.viewDirection=new Vector3();
    this.viewUp=new Vector3();
    this.clip=new Matrix4();
    this.frustum=new Frustum();
    this.placement=new Sphere();
    this.tint = new Color();
    this.normal = new Vector3();
  }

  prepare() {
    if (!this.loading) {
      const loader = new GLTFLoader();
      const sources = [asset, library, corals, fauna, forest, colonies, ...animals,...discoveries];
      const parse=async()=>{
        const assets=[];
        for(let i=0;i<sources.length;i+=2){
          const pair=sources.slice(i,i+2);
          assets.push(...await Promise.all(pair.map(bytes=>loader.parseAsync(bytes.buffer,''))));
          await new Promise(resolve=>setTimeout(resolve,0));
        }
        return assets;
      };
      this.loading = parse().then(async assets => {
        this.templates = new Map();
        for (const { scene } of assets) {
          if (scene.getObjectByName('Barracuda') && !scene.getObjectByName('barracuda')) {
            const barracuda = assembleBarracuda(scene);
            this.templates.set('barracuda', barracuda);
            this.underwater.shadeScene(barracuda);
            continue;
          }
          scene.traverse(object => { if (object.isMesh) this.templates.set(object.name, object); });
          this.underwater.shadeScene(scene);
        }
        const blades=ribbons(false,7);
        blades.computeBoundingBox();
        const leaf=new MeshStandardMaterial({name:'Alga_Bonfim',vertexColors:true,side:DoubleSide,roughness:.55});
        this.underwater.shade(leaf);
        const grass=new Mesh(blades,leaf);
        grass.name='Alga_Oceano';
        this.templates.set(grass.name,grass);
        const farBlades=ribbons(false,3,3);
        farBlades.computeBoundingBox();
        farBlades.computeBoundingSphere();
        const farGrass=new Mesh(farBlades,leaf);
        farGrass.name='Alga_Oceano_LOD';
        this.templates.set(farGrass.name,farGrass);
        for(const [name,geo] of [['Gorgonia_Bonfim',seaFan(2)],['Coral_Esponja',sponge()]]){
          geo.computeBoundingBox();
          const mat=new MeshStandardMaterial({name,vertexColors:true,side:DoubleSide,roughness:.78});
          this.underwater.shade(mat);
          const model=new Mesh(geo,mat);
          model.name=name;
          this.templates.set(name,model);
        }
        installPhotoFish(this.underwater,this.templates);
        this.relief.prepare(this.templates);
        this.sites=new DiveSites(this.templates,this.underwater.ocean.uniforms);
        await this.sites.prepare();
        this.underwater.shade(this.material);
        this.wildlife = new Wildlife(this.group,this.templates,this.relief,this.underwater.rayPose.value);
        this.wildlife.octPose=this.underwater.octPose.value;
        this.life = new MarineLife(this.group, this.templates, this.relief);
        this.encounters=new Encounters(this.group,this.underwater,this.relief,this.surfaceGroup);
      }).catch(error => {
        this.loading = null;
        throw error;
      });
    }
    return this.loading;
  }

  update(camera, immersed, time = 0, height=1080) {
    if(!immersed)this.encounters?.update(camera,time,this.underwater.ocean.seaLevel,false);
    if (!immersed && (!this.templates || camera.position.y > this.underwater.ocean.seaLevel + 1.35)) {
      this.group.visible = false;
      return null;
    }
    if (!this.templates) {
      if (!this.loading) this.prepare().catch(error => console.warn('Fundo procedural indisponível.', error));
      return null;
    }
    this.group.visible = immersed;
    const cx=Math.floor(camera.position.x/chunkSize), cz=Math.floor(camera.position.z/chunkSize);
    const key=cx+','+cz;
    if (key!==this.center) {
      this.center=key;
      const nearby=[];
      for (let z=-1;z<=1;z++) for (let x=-1;x<=1;x++) nearby.push([cx+x,cz+z,x*x+z*z]);
      nearby.sort((a,b)=>a[2]-b[2]);
      const keep=new Set(nearby.map(([x,z])=>x+','+z));
      for (const [id, group] of this.chunks) {
        if (keep.has(id)) continue;
        group.removeFromParent();
        for (const mesh of group.children) {
          if (mesh.isInstancedMesh) mesh.dispose();
          else if(mesh.material===this.material)mesh.geometry.dispose();
        }
        this.chunks.delete(id);
      }
      this.pending=nearby.filter(([x,z])=>!this.chunks.has(x+','+z));
    }
    if (this.pending.length) this.build(...this.pending.shift());
    if (!immersed) return null;
    if(camera.isPerspectiveCamera){
      camera.getWorldDirection(this.viewDirection);
      this.viewUp.setFromMatrixColumn(camera.matrixWorld,1).normalize();
      this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    for(const group of this.chunks.values()){
      trimInstances(group,camera,this);
      group.userData.updateDrift?.(time);
    }
    const site = offshoreSite(camera.position.x,camera.position.z);
    this.meadow.update(camera);
    const {daylight,twilight}=this.underwater.ocean.uniforms;
    this.life.update(camera,time,this.underwater.ocean.seaLevel,this.wildlife,daylight?.value,twilight?.value,height);
    this.encounters.update(camera,time,this.underwater.ocean.seaLevel);
    const landmark=diveSite(cx,cz);
    if(landmark && Math.hypot(camera.position.x-landmark.x,camera.position.z-landmark.z,
      camera.position.y-this.underwater.ocean.seaLevel-landmark.y-2)<10)return landmark;
    return site;
  }

  build(cx,cz) {
    const group = new Group();
    const baseX = cx*chunkSize;
    const baseZ = cz*chunkSize;
    group.position.set(baseX,this.underwater.ocean.seaLevel,baseZ);
    const positions=[],indices=[],palette=[],normals=[],sediments=[];
    const size=chunkSize/gridStep+1;
    const stride = size + 2;
    const heights = new Float32Array(stride * stride);
    for (let row = 0; row < stride; row++) {
      for (let column = 0; column < stride; column++) {
        heights[row * stride + column] = bedVertex(
          baseX + (column - 1) * gridStep, baseZ + (row - 1) * gridStep,
        );
      }
    }
    const landmark=diveSite(cx,cz);
    for(let j=0;j<size;j++) for(let i=0;i<size;i++){
      const x=baseX+i*gridStep,z=baseZ+j*gridStep;
      const sample = (j + 1) * stride + i + 1;
      positions.push(i*gridStep,heights[sample],j*gridStep);
      const dx=heights[sample-1]-heights[sample+1];
      const dz=heights[sample-stride]-heights[sample+stride];
      const norm=Math.hypot(dx,2*gridStep,dz);
      normals.push(dx/norm,2*gridStep/norm,dz/norm);
      const hollow=Math.max(0,heights[sample-1]+heights[sample+1]+heights[sample-stride]+heights[sample+stride]-4*heights[sample]);
      const blendColor=sedimentColor(x,z,heights[sample],norm,hollow);
      const eco=oceanHabitat(x,z,-heights[sample],Math.hypot(dx,dz)/(2*gridStep));
      if(eco){
        const w=eco.weights;
        const crest=eco.form?.crest??0;
        const turf=eco.blend*w.meadow,stone=eco.blend*Math.max(crest,w.granite+w.gorge);
        blendColor.r*=1-.29*turf-.26*stone;
        blendColor.g*=1-.09*turf-.18*stone;
        blendColor.b*=1-.33*turf-.08*stone;
      }
      sediments.push(Math.max(bankCover(x,z),eco?eco.blend*Math.max(eco.form?.channel??0,eco.weights.sand+.49*eco.weights.meadow):0),
        eco?eco.blend*eco.weights.deep:0,eco?eco.blend*eco.weights.meadow:0);
      if(landmark?.kind==='kelp-gigante'){
        const dx=x-landmark.x,dz=z-landmark.z;
        const c=Math.cos(landmark.angle),s=Math.sin(landmark.angle);
        const v=s*dx+c*dz,u=c*dx-s*dz-kelpAxis(v);
        const shade=Math.max(0,Math.min(1,(Math.abs(u)-1)/3,(14-Math.abs(v))/3,(13-Math.abs(u))/3));
        blendColor.multiplyScalar(1-shade*(.25+.34*noise(x/2,z/2,43)));
      }
      palette.push(blendColor.r,blendColor.g,blendColor.b);
      if(i<size-1 && j<size-1 && !modeledCell(x,z)){
        const a=j*size+i;
        indices.push(a,a+size+1,a+1,a,a+size,a+size+1);
      }
    }
    const terrain=new BufferGeometry();
    terrain.setAttribute('position',new Float32BufferAttribute(positions,3));
    terrain.setAttribute('color',new Float32BufferAttribute(palette,3));
    terrain.setAttribute('habitat',new Float32BufferAttribute(sediments,3));
    terrain.setAttribute('normal',new Float32BufferAttribute(normals,3));
    terrain.setIndex(indices);
    group.userData.bedPositions=terrain.attributes.position;
    group.add(new Mesh(terrain,this.material));

    // Share the sampled grid between terrain, plant roots and baked contact shade.
    const patches=new Map();
    const roots=[];
    const colorAttr=terrain.getAttribute('color');
    function plant(name,x,z,id,base=false,maturity=1,formation=null) {
      // A colony may straddle a tile. Only the tile containing the root emits it.
      if(x<baseX||x>=baseX+chunkSize||z<baseZ||z>=baseZ+chunkSize)return;
      const slopeWeight=Math.max(gorgeCover(x,z),slopeCover(x,z));
      if(id<30000 && slopeWeight && slopeWeight>randomAt(cx,cz,31000+id))return;
      const fringe=meadowCover(x,z);
      if((fringe>0 && fringe>.18+.44*randomAt(cx,cz,23900+id)) ||
        graniteRange(x,z)<9.8+randomAt(cx,cz,26100+id)*3.8)return;
      const cover=bankCover(x,z);
      if(cover>0 && randomAt(cx,cz,22000+id)<cover)return;
      if(landmark?.kind==='jardim-luminoso' && Math.abs(z-landmark.z-.84*Math.sin((x-landmark.x)*.48))<1.7)return;
      if(landmark?.solid && Math.hypot(x-landmark.x,z-landmark.z)<9.7)return;
      const u=(x-baseX)/gridStep,v=(z-baseZ)/gridStep;
      const ix=Math.floor(u),iz=Math.floor(v),tx=u-ix,tz=v-iz;
      const si=(iz+1)*stride+ix+1;
      const y=heights[si]*(1-Math.max(tx,tz))+heights[si+stride+1]*Math.min(tx,tz)
        +heights[si+(tx>=tz?1:stride)]*Math.abs(tx-tz);
      if(y> -1.38) return;
      if(Math.abs(x)<35 && Math.abs(z+5)<43){
        const growth=coastalGrowth(x,z,-y);
        if(growth<.16 || (growth<.72 && name!=='Rocha_Seixo' && name!=='Alga_Capim'))return;
      }
      let growth=maturity;
      if(id>=4000 && id<30000){
        if(name.startsWith('Alga_') && y< -14)return;
        if(name.startsWith('Coral_') && y< -26)return;
        // Reuse the substrate already sampled at each terrain vertex.
        const vertex=3*(iz*size+ix);
        const channel=c=>{
          const a=vertex+c,b=a+size*3;
          return (sediments[a]*(1-tx)+sediments[a+3]*tx)*(1-tz)
            +(sediments[b]*(1-tx)+sediments[b+3]*tx)*tz;
        };
        const blades=channel(2);
        const openSand=channel(0)-.49*blades;
        if(openSand>.78 || randomAt(cx,cz,91231+id)<openSand*openSand)return;
        if(name==='Alga_Oceano'){
          if(randomAt(cx,cz,81871+id)>Math.min(1,.14+1.26*blades))return;
          growth*=.48+.52*Math.min(1,blades*1.2);
        }else growth*=1-.53*openSand;
      }
      // Vary the margins of the hand-placed coral garden. No bare exclusion ring.
      const edge=Math.hypot((x-43)/11,(z+15)/7)+.22*(noise(x/4,z/4,80)-.5);
      if(edge<.85 || (edge<1.24 && randomAt(cx,cz,id+10600)>(edge-.85)/.39))return;
      // Normal of the same triangle that provides the root height.
      const corner=heights[si+(tx>=tz?1:stride)];
      const dx=tx>=tz ? heights[si]-corner : corner-heights[si+stride+1];
      const dz=tx>=tz ? corner-heights[si+stride+1] : heights[si]-corner;
      // Broad colonies overhang the steep margins of the kelp shelf.
      if(landmark?.kind==='kelp-gigante' && !name.startsWith('Alga_')
        && Math.hypot(dx,dz)>.62*gridStep)return;
      if(base) roots.push({x,z,r:id>=1200 ? .66 : 1.13});
      if(!patches.has(name)) patches.set(name,[]);
      patches.get(name).push([x,z,id,base,y,dx,dz,growth,formation]);
      const shade=base ? .43 : name.startsWith('Rocha') ? .62 : .84;
      for(let j=0;j<2;j++)for(let k=0;k<2;k++){
        // Boundary vertices belong to both tiles. Keep their common substrate.
        if(!ix&&!k || !iz&&!j || ix+k===size-1 || iz+j===size-1)continue;
        const index=(iz+j)*size+ix+k;
        const amount=1-(1-shade)*(1-Math.abs(tx-k))*(1-Math.abs(tz-j));
        for(let c=0;c<3;c++)colorAttr.array[3*index+c]*=amount;
      }
    }
    // A one-cell halo covers the largest colony radius (under 4 m).
    // Regenerate only seeds that can reach this tile, regardless of load order.
    for(let row=-1;row<=7;row++)for(let col=-1;col<=7;col++){
      const sourceX=cx+Math.floor(col/7),sourceZ=cz+Math.floor(row/7);
      const patch=(row+7)%7*7+(col+7)%7;
      const px=sourceX*chunkSize+(patch%7+randomAt(sourceX,sourceZ,4300+patch))*chunkSize/7;
      const pz=sourceZ*chunkSize+(Math.floor(patch/7)+randomAt(sourceX,sourceZ,4400+patch))*chunkSize/7;
      if(px<baseX-4||px>baseX+chunkSize+4||pz<baseZ-4||pz>baseZ+chunkSize+4)continue;
      const sx=Math.floor(px),sz=Math.floor(pz);
      const height=(x,z)=>{
        const i=x-baseX+1,j=z-baseZ+1;
        return i>=0 && j>=0 && i<stride && j<stride ? heights[j*stride+i] : Math.fround(bedVertex(x,z));
      };
      const depth=-height(sx,sz);
      if(depth<1.15)continue;
      if(Math.abs(px)<35 && Math.abs(pz+5)<43){
        const density=coastalGrowth(px,pz,depth);
        if(density<.16)continue;
        if(density<.72 || randomAt(sourceX,sourceZ,21200+patch)>density*density){
          if(randomAt(sourceX,sourceZ,21300+patch)<density){
            const small=patch%3===0?'Alga_Capim':'Rocha_Seixo';
            plant(small,px,pz,5000+patch,false,.22+.48*density);
          }
          continue;
        }
      }
      if(px>-115 && px<110 && pz>-60 && pz<141){
        const area=bonfimApron(px,pz);
        if(area){
          if(bankCover(px,pz)>.8)continue;
          const draw=k=>randomAt(sourceX,sourceZ,24000+patch*100+k);
          const patchiness=noise(px/10,pz/10,2108);
          if(area==='grass' || area==='kelp'){
            if(patchiness<.3 || depth>19)continue;
            for(let i=0;i<12;i++){
              const angle=i*2.4, radius=2.8*draw(i);
              plant(area==='grass'?'Alga_Oceano':'Alga_Laminaria',px+radius*Math.cos(angle),
                pz+radius*Math.sin(angle),5000+patch*12+i,false,.65+.55*patchiness);
            }
            continue;
          }
          const channel=area==='canyon' ? Math.abs(px-80-2*Math.sin(pz*.2)) :
            area==='cave' ? Math.abs(px-80) : Infinity;
          if(channel<4 || patchiness<.26)continue;
          if(area==='wreck' && draw(0)<.64)continue;
          const reef=area==='reef' && depth>4 && patchiness>.45;
          const rock=area==='cave'||area==='granite'?'Rocha_Dobra':'Rocha_Camada';
          const size=area==='wreck'?.58:area==='canyon'?1.42:.75+.47*patchiness;
          plant(reef?gardens[Math.floor(draw(1)*gardens.length)]:rock,px,pz,900+patch,true,size);
          const pool=reef?coralGarden:area==='garden'?abyss:wall;
          const count=reef?12:area==='wreck'?2:5;
          for(let i=0;i<count;i++){
            const radius=1+1.65*draw(i+2);
            plant(pool[Math.floor(draw(i+20)*pool.length)],px+radius*Math.cos(i*2.4),
              pz+radius*Math.sin(i*2.4),5000+patch*12+i,false,.48+.54*patchiness);
          }
          continue;
        }
      }
      const grade=.5*Math.hypot(height(sx+1,sz)-height(sx-1,sz),height(sx,sz+1)-height(sx,sz-1));
      const eco=oceanHabitat(px,pz,depth,grade);
      if(eco && randomAt(sourceX,sourceZ,4500+patch)<eco.blend){
        // Choose a whole colony, not each individual, in a transition zone.
        const w=eco.weights;
        const kind=habitatAtRoll(eco,randomAt(sourceX,sourceZ,4710+patch));
        if(kind==='sand'||kind==='gorge'||eco.form?.channel>.67)continue;
        const rand=n=>randomAt(sourceX,sourceZ,50000+patch*600+n);
        const grass=kind==='meadow',deep=kind==='deep',reef=kind==='reef';
        const region=eco.region && !deep && rand(553)<eco.form.shelf.blend ? eco.region : null;
        // Food and shelter vary over several tiles, independently of the seed grid.
        const food=noise(px/37,pz/37,950);
        const ridge=eco.form?.crest??0;
        if(deep && rand(0)>.065+.21*food+.38*ridge)continue;
        const maturity=.61+.39*w[kind];
        if(!grass){
          const models=reef?gardens:ridge>.5?['Rocha_Camada']:['Rocha_Dobra','Rocha_Camada'];
          const relief=kind==='granite'?1+w.granite*(.03+.67*noise(px/8,pz/8,170)):1;
          const formation=region && !reef ? region : null;
          const model=region && rand(554)<.78 ? (reef?region.coral:region.rock) : models[Math.floor(rand(1)*models.length)];
          plant(model,px,pz,900+patch,true,maturity*relief*(1+.25*ridge),formation);
        }
        const count=grass?Math.round(96+62*w.meadow):deep?2:Math.round(6+13*w.reef);
        const choices=grass?['Alga_Oceano']:deep?abyss:reef?biomes[1].models:wall;
        for(let i=0;i<count;i++){
          const a=2.4*i+rand(3*i+2)*.59;
          const r=grass?2.79*Math.sqrt(rand(3*i+3)):1.1+rand(3*i+3)*1.45;
          // Stretched colonies follow the strike of the same rock bands.
          const along=r*Math.cos(a),across=r*Math.sin(a);
          const u=px+along+ridge*(.42*along-.27*across);
          const v=pz+across+ridge*(1.06*along-.64*across);
          if(u<baseX||u>=baseX+chunkSize||v<baseZ||v>=baseZ+chunkSize)continue;
          // Fringes borrow low growth from their neighbours within the same budget.
          const fringe=rand(540+i%50);
          let pool=choices;
          if(!deep && !grass && i>=2){
            if(fringe<w.meadow)pool=['Alga_Oceano'];
            else if(fringe<w.meadow+w.reef)pool=biomes[1].models;
            else pool=wall;
          }
          const star=reef && i===0 && rand(432)<.49;
          let name=star?'Gorgonia_Bonfim':reef && i%6===1?'Coral_Esponja':
            pool[Math.floor(rand(3*i+4)*pool.length)];
          if(grass && i%14===0 && fringe<w.reef+w.granite)name='Alga_Sargaco';
          if(region && depth<14 && (name.startsWith('Alga_') && !grass || i%(grass?12:6)===1)){
            name=region.algae;
          }
          plant(name,u,v,4000+patch*180+i,false,maturity);
        }
        continue;
      }
      const habitat=bonfimHabitat(px,pz,depth);
      if(habitat?.sediment===1)continue;
      let garden=noise(px/12,pz/12,64);
      if(habitat)garden+=(habitat.fertility-garden)*habitat.blend*.65;
      const coast=outsideAuthored(px,pz)<.12;
      const flora=depth<24 && ((garden>.47 && patch%3!==0) || patch%5===0);
      const mix=coastalMixture(px,pz);
      const pickBiome=randomAt(sourceX,sourceZ,26500+patch);
      const biome=biomes[pickBiome<mix.sand?0:pickBiome<1-mix.granite?1:2];
      const rock=depth>38?abyss:depth>22?wall:coast || patch%2===0 ? coralGarden:biome.models;
      const plants=depth<3.4 || garden<.54?meadow:kelp;
      if(!flora && garden<.32 && patch%3!==0)continue;
      // Sandy runs alternate with small outcrops. Richer terraces follow
      // the reef, giving way to bare strata and sponges below the light zone.
      const sand=biome===biomes[0] && !coast;
      const baseChance=coast ? .88 : .23*mix.sand+.88*mix.reef+.57*mix.granite;
      const habitatChance=habitat ? baseChance+habitat.blend*(.18+.5*habitat.rock+.29*habitat.fertility-baseChance) : baseChance;
      const chance=depth>30 ? 0 : habitatChance*Math.min(1,(31-depth)/10);
      const colony=depth>2.35 && randomAt(sourceX,sourceZ,960+patch)<chance;
      const n=flora?10:depth>38?4:colony?8:sand?4:8;
      if(colony) {
        const pick=randomAt(sourceX,sourceZ,810+patch);
        const kind=sand && pick<.68 ? gardens[0] : gardens[Math.floor(pick*gardens.length)];
        plant(kind,px,pz,900+patch,true);
        if(!sand && randomAt(sourceX,sourceZ,1230+patch)<.78) {
          const angle=randomAt(sourceX,sourceZ,1400+patch)*Math.PI*2;
          const sx=px+Math.cos(angle)*1.44,sz=pz+Math.sin(angle)*1.44;
          const companion=gardens[(gardens.indexOf(kind)+1)%gardens.length];
          plant(companion,sx,sz,1200+patch,true);
        }
      } else if(!flora && depth>2.5) {
        const folded=!sand && randomAt(sourceX,sourceZ,770+patch)<(depth>18 ? .73 : .42);
        plant(folded?'Rocha_Dobra':'Rocha_Camada',px,pz,600+patch,true);
      }
      for(let i=0;i<n;i++){
        const id=patch*12+i;
        const angle=i*2.4+randomAt(sourceX,sourceZ,5000+id);
        const spread=(colony || !flora ? 1.16 : 0)+Math.sqrt(i)*(.22+.33*randomAt(sourceX,sourceZ,6000+id));
        const x=px+Math.cos(angle)*spread,z=pz+Math.sin(angle)*spread;
        if(x<baseX||x>=baseX+chunkSize||z<baseZ||z>=baseZ+chunkSize)continue;
        const options=flora && i%3!==2?plants:sand && depth<16?biome.models:rock;
        const name=options[Math.floor(randomAt(sourceX,sourceZ,7000+id)*options.length)];
        plant(name,x,z,id);
      }
    }
    if(baseX+chunkSize/2===gorgeSite.x && baseZ+chunkSize/2===gorgeSite.z){
      const gorge=this.gorge??=buildGorge(this.underwater);
      gorge.group.position.set(chunkSize/2,0,chunkSize/2);
      group.add(gorge.group);
      gorge.group.updateWorldMatrix(true,false);
      const matrix=gorge.group.matrixWorld.clone();
      group.userData.structure={matrix,inverse:matrix.clone().invert(),tree:gorge.tree,
        sphere:gorge.sphere.clone().applyMatrix4(matrix)};
    }
    if(baseX===slopeSite.x-chunkSize/2 && baseZ===slopeSite.z-chunkSize/2){
      this.benthos??=slopeLife(this.underwater);
      this.benthos.position.set(chunkSize/2,0,chunkSize/2);
      group.add(this.benthos);
      const ledge=[[-2.6,.1],[-3.2,-.68],[-2.1,-.86],[-3.8,1.15],[-4.4,-1.9],[-5.1,-5.2]];
      ledge.forEach(([u,v],i)=>plant(i%2?'Rocha_Camada':'Rocha_Dobra',slopeSite.x+u,slopeSite.z+v,30000+i,true));
    }
    for(const [name,placements] of patches){
      // Keep low tufts and isolated branches clear of neighbouring bases.
      for(let idx=placements.length-1;idx>=0;idx--) {
        const [x,z,,base]=placements[idx];
        if(!base && roots.some(p=>(x-p.x)**2+(z-p.z)**2<p.r*p.r))placements.splice(idx,1);
      }
      if(!placements.length)continue;
      const template=this.templates.get(name);
      if(!template) continue;
      const batch=new InstancedMesh(template.geometry,template.material,placements.length);
      batch.name=name;
      placements.forEach(([x,z,i,base,ground,dx,dz,growth,formation],index)=>{
        const turn=randomAt(cx,cz,13+i*6);
        const angle=formation ? formation.strike+(turn-.5)*.65 : turn*Math.PI*2;
        const algae=name.startsWith('Alga_');
        const colony=base && gardens.includes(name);
        const variation=randomAt(cx,cz,14+i*6);
        let scale;
        if(name==='Coral_Esponja')scale=.18+.31*variation;
        else if(name==='Gorgonia_Bonfim')scale=.76+.53*variation;
        else if(i>=30000)scale=i<30002?1.01:.75;
        else if(base)scale=i>=1200?.42+variation*.36:(colony?.76:.91)+variation*.75;
        else scale=(name.startsWith('Rocha')?1.39:algae?.69:1.02)*(.58+variation*1.04);
        scale*=growth;
        const bounds=template.geometry.boundingBox;
        let top=Math.max(.1,bounds.max.y);
        if(base) {
          // Lay the footprint along the slope, limiting tilt on cliff faces.
          const slope=Math.hypot(dx,dz);
          this.normal.set(dx,Math.max(gridStep,slope*1.15),dz).normalize();
          this.transform.quaternion.setFromUnitVectors(up,this.normal);
          this.transform.rotateY(angle);
          top+=Math.sqrt(1-this.normal.y*this.normal.y)*template.geometry.boundingSphere.radius;
        } else this.transform.rotation.set(0,angle,0);
        const size=Math.min(scale,(-ground-.34)/(top*(formation?Math.max(...formation.shape):1)));
        this.transform.position.set(x-baseX,ground-(base ? .068*size : .042),z-baseZ);
        const height = name==='Alga_Laminaria' ? Math.min(size*1.16,-ground*.72/template.geometry.boundingBox.max.y) : size;
        if(name==='Alga_Oceano')this.transform.scale.set(1.08*growth,(.78+.54*variation)*growth,1.08*growth);
        else if(formation)this.transform.scale.fromArray(formation.shape).multiplyScalar(size);
        else this.transform.scale.set(size,height,size);
        this.transform.updateMatrix();
        if(base)this.relief.add(group,this.templates.get(name+'_LOD'),this.transform);
        batch.setMatrixAt(index,this.transform.matrix);
        this.tint.setScalar(.74+randomAt(cx,cz,15+i*6)*.43);
        if(i>=30000)this.tint.multiplyScalar(.46);
        if(name==='Alga_Oceano'){
          this.tint.setHSL(.18+.1*variation,.67,.14+.11*randomAt(cx,cz,i+773));
        }else if(algae) {
          const gold=randomAt(cx,cz,8100+i);
          this.tint.multiply(new Color(.23+.39*gold,.47+.20*gold,.63));
        }
        if(colony) {
          const warmth=randomAt(cx,cz,8200+i)-.5;
          this.tint.r*=1+.62*warmth;
          this.tint.b*=1-.65*warmth;
          this.tint.g*=.85+.30*randomAt(cx,cz,8300+i);
        } else if(name==='Gorgonia_Bonfim')this.tint.setHSL(.78+.12*variation,.38,.54);
        else if(name==='Coral_Esponja')this.tint.setHSL(.032+.049*variation,.85,.49);
        else if(name.startsWith('Coral')) this.tint.multiply(new Color().setHSL(.06 + .10*randomAt(cx,cz,i), .68, .76));
        batch.setColorAt(index,this.tint);
      });
      batch.userData.original = {
        matrices: batch.instanceMatrix.array.slice(), colors: batch.instanceColor.array.slice()
      };
      if(name==='Gorgonia_Bonfim'||name==='Coral_Esponja')batch.userData.detail=true;
      batch.computeBoundingSphere();
      // Bound each placement about its pivot, including sway and both LODs.
      const bounds=batch.geometry.boundingSphere;
      const low=this.templates.get(name+'_LOD');
      if(low && !low.geometry.boundingSphere)low.geometry.computeBoundingSphere();
      const other=low?.geometry.boundingSphere??bounds;
      const radius=Math.max(bounds.center.length()+bounds.radius,other.center.length()+other.radius);
      const margins=batch.userData.original.margins=new Float32Array(placements.length);
      for(let i=0;i<margins.length;i++){
        batch.getMatrixAt(i,this.transform.matrix);
        margins[i]=radius*this.transform.matrix.getMaxScaleOnAxis()+2;
      }
      if(name.startsWith("Alga_"))batch.boundingSphere.radius+=1;
      group.add(batch);
      if(low) {
        const far=new InstancedMesh(low.geometry,low.material,placements.length);
        far.name=low.name;
        far.instanceColor=batch.instanceColor.clone();
        far.instanceMatrix.copy(batch.instanceMatrix);
        far.boundingSphere=batch.boundingSphere.clone();
        far.boundingSphere.radius+=.25;
        far.userData.original=batch.userData.original;
        // Both batches filter the same immutable placements with complementary ranges.
        batch.userData.near=true;
        far.userData.far=true;
        group.add(far);
      }
    }
    if(landmark)this.sites.mount(group,landmark,cx,cz);
    this.group.add(group);
    this.chunks.set(cx+','+cz,group);
  }
}

// Keep the immutable tile bounds for streaming. Test individual placements
// against all six camera planes with extra padding between repacks.
function trimInstances(group,camera,{viewDirection,viewUp,placement,frustum}) {
  const eye=camera.position;
  const local=group.userData;
  const perspective=!!camera.isPerspectiveCamera;
  if(local.last && local.last.distanceToSquared(eye)<.25 && local.perspective===perspective &&
    (!perspective || (local.projection.equals(camera.projectionMatrix) &&
    local.direction.distanceToSquared(viewDirection)<.0016 && local.up.distanceToSquared(viewUp)<.0016)))return;
  local.perspective=perspective;
  if(perspective){
    (local.direction??=new Vector3()).copy(viewDirection);
    (local.up??=new Vector3()).copy(viewUp);
    (local.projection??=new Matrix4()).copy(camera.projectionMatrix);
  }
  local.last ??= eye.clone();
  local.last.copy(eye);
  const x=eye.x-group.position.x,y=eye.y-group.position.y,z=eye.z-group.position.z;
  // Reduce distant detail gradually with dive depth. The two LODs still
  // use complementary ranges and the full terrain remains in view.
  const deep=Math.min(1,Math.max(0,(-y-9)/8));
  const near2=(14-4*deep)**2;
  for(const batch of group.children){
    if(batch.userData.scenery){
      const sphere=batch.isInstancedMesh?batch.boundingSphere:batch.geometry.boundingSphere;
      const c=sphere.center;
      const d2=(x-batch.position.x-c.x)**2+(y-batch.position.y-c.y)**2+(z-batch.position.z-c.z)**2;
      batch.visible=d2<(35+sphere.radius)**2;
      continue;
    }
    if(!batch.isInstancedMesh)continue;
    const {matrices,colors,margins}=batch.userData.original;
    const target=batch.instanceMatrix.array,tints=batch.instanceColor.array;
    const small=!batch.userData.far && !batch.userData.near && batch.geometry.boundingSphere.radius<1.75;
    const grass=batch.name.startsWith('Alga_Oceano');
    const range2=batch.userData.detail?144:grass?25**2:small?(32-8*deep)**2:1225;
    let count=0,changed=false;
    for(let j=0;j<matrices.length;j+=16){
      const dx=matrices[j+12]-x,dy=matrices[j+13]-y,dz=matrices[j+14]-z;
      const d2=dx*dx+dy*dy+dz*dz;
      if(d2>range2 || (batch.userData.near && d2>near2) || (batch.userData.far && d2<=near2))continue;
      if(perspective){
        placement.center.set(dx+eye.x,dy+eye.y,dz+eye.z);
        placement.radius=margins[j/16]+.06*Math.sqrt(d2);
        if(!frustum.intersectsSphere(placement))continue;
      }
      const off=count*16;
      if(target[off+12]!==matrices[j+12]||target[off+13]!==matrices[j+13]||target[off+14]!==matrices[j+14]){
        for(let k=0;k<16;k++)target[off+k]=matrices[j+k];
        for(let k=0;k<3;k++)tints[count*3+k]=colors[j/16*3+k];
        changed=true;
      }
      count++;
    }
    batch.visible=count>0;
    batch.count=count;
    if(changed){
      batch.instanceMatrix.needsUpdate=true;
      batch.instanceColor.needsUpdate=true;
    }
  }
}
