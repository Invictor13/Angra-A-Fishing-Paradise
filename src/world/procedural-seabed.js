import { sedimentColor } from './beach.js';
import {
  BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Mesh,
  MeshStandardMaterial, Object3D, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from '../../modelos/Ambientes/recife-referencia/pecas-procedurais.glb';
import corals from '../../modelos/Ambientes/recife-referencia/corais-oceano.glb';
import fauna from '../../modelos/Peixes/fauna-marinha/fauna-marinha.glb';
import colonies from '../../modelos/Ambientes/recife-referencia/colonias.glb';
import { DiveSites, discoveries } from './dive-sites.js';
import { diveSite, bankCover, bonfimHabitat, graniteRange } from './seabed-field.js';
import { ReefRelief } from './reef-relief.js';
import forest from '../../modelos/Ambientes/floresta-submarina/floresta-submarina.glb';
import library from '../../modelos/Ambientes/recife-referencia/biblioteca-marinha.glb';
import { Wildlife, animals } from './wildlife.js';
import { MarineLife } from './marine-life.js';
import {
  noise, bedVertex, biomeAt, biomes, modeledCell, chunkSize, gridStep, offshoreSite, outsideAuthored, randomAt,
} from './seabed-field.js';

const meadow = ['Alga_Pradaria','Alga_Pradaria','Alga_Carmesim','Alga_Sargaco'];
const kelp = ['Alga_Laminaria','Alga_Sargaco','Alga_Pradaria','Alga_Capim','Alga_Carmesim','Alga_Fita'];
const gardens = ['Coral_Atol','Coral_Crista','Coral_Terraço'];
const up = new Vector3(0,1,0);
const coralGarden = ['Coral_Roseta','Coral_Ramos','Coral_Placa','Gorgonia_Solar','Rocha_Estrato','Coral_Colonia','Coral_Tubos','Rocha_Bloco'];
const wall = ['Rocha_Estrato','Rocha_Bloco','Esponja_Lanterna','Gorgonia_Solar','Coral_Tubos','Rocha_Espigao'];
const abyss = ['Rocha_Estrato','Rocha_Bloco','Rocha_Espigao','Esponja_Lanterna','Gorgonia_Solar'];



export class ProceduralSeabed {
  constructor(scene, underwater) {
    this.group = new Group();
    this.group.visible = false;
    scene.add(this.group);
    this.underwater = underwater;
    this.chunks = new Map();
    this.relief = new ReefRelief(this.chunks);
    this.material = new MeshStandardMaterial({ vertexColors: true, roughness: .94 });
    this.material.name = 'Sedimento costeiro';
    this.transform = new Object3D();
    this.tint = new Color();
    this.normal = new Vector3();
  }

  prepare() {
    if (!this.loading) {
      const loader = new GLTFLoader();
      const sources = [asset, library, corals, fauna, forest, colonies, ...animals,...discoveries];
      this.loading = Promise.all(sources.map(bytes => loader.parseAsync(bytes.buffer, ''))).then(async assets => {
        this.templates = new Map();
        for (const { scene } of assets) {
          scene.traverse(object => { if (object.isMesh) this.templates.set(object.name, object); });
          this.underwater.shadeScene(scene);
        }
        this.relief.prepare(this.templates);
        this.sites=new DiveSites(this.templates);
        await this.sites.prepare();
        this.underwater.shade(this.material);
        this.wildlife = new Wildlife(this.group,this.templates,this.relief,this.underwater.rayPose.value);
        this.life = new MarineLife(this.group, this.templates, this.relief);
      }).catch(error => {
        this.loading = null;
        throw error;
      });
    }
    return this.loading;
  }

  update(camera, immersed, time = 0) {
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
    for(const group of this.chunks.values()) trimInstances(group,camera.position);
    const site = offshoreSite(camera.position.x,camera.position.z);
    this.life.update(camera, time, this.underwater.ocean.seaLevel, this.wildlife);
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
    const positions=[],indices=[],palette=[],normals=[];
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
      palette.push(blendColor.r,blendColor.g,blendColor.b);
      if(i<size-1 && j<size-1 && !modeledCell(x,z)){
        const a=j*size+i;
        indices.push(a,a+size+1,a+1,a,a+size,a+size+1);
      }
    }
    const terrain=new BufferGeometry();
    terrain.setAttribute('position',new Float32BufferAttribute(positions,3));
    terrain.setAttribute('color',new Float32BufferAttribute(palette,3));
    terrain.setAttribute('normal',new Float32BufferAttribute(normals,3));
    terrain.setIndex(indices);
    group.add(new Mesh(terrain,this.material));

    // Share the sampled grid between terrain, plant roots and baked contact shade.
    const landmark=diveSite(cx,cz);
    const patches=new Map();
    const roots=[];
    const colorAttr=terrain.getAttribute('color');
    function plant(name,x,z,id,base=false) {
      if(graniteRange(x,z)<10+randomAt(cx,cz,26100+id)*2)return;
      const cover=bankCover(x,z);
      if(cover>0 && randomAt(cx,cz,22000+id)<cover)return;
      if(landmark?.solid && Math.hypot(x-landmark.x,z-landmark.z)<9.7)return;
      const u=(x-baseX)/gridStep,v=(z-baseZ)/gridStep;
      const ix=Math.floor(u),iz=Math.floor(v),tx=u-ix,tz=v-iz;
      const si=(iz+1)*stride+ix+1;
      const y=heights[si]*(1-Math.max(tx,tz))+heights[si+stride+1]*Math.min(tx,tz)
        +heights[si+(tx>=tz?1:stride)]*Math.abs(tx-tz);
      if(y> -1.38) return;
      // Vary the margins of the hand-placed coral garden. No bare exclusion ring.
      const edge=Math.hypot((x-43)/11,(z+15)/7)+.22*(noise(x/4,z/4,80)-.5);
      if(edge<.85 || (edge<1.24 && randomAt(cx,cz,id+10600)>(edge-.85)/.39))return;
      if(base) roots.push({x,z,r:id>=1200 ? .66 : 1.13});
      if(!patches.has(name)) patches.set(name,[]);
      // Normal of the same triangle that provides the root height.
      const corner=heights[si+(tx>=tz?1:stride)];
      const dx=tx>=tz ? heights[si]-corner : corner-heights[si+stride+1];
      const dz=tx>=tz ? corner-heights[si+stride+1] : heights[si]-corner;
      patches.get(name).push([x,z,id,base,y,dx,dz]);
      const shade=base ? .43 : name.startsWith('Rocha') ? .62 : .84;
      for(let j=0;j<2;j++)for(let k=0;k<2;k++){
        const index=(iz+j)*size+ix+k;
        const amount=1-(1-shade)*(1-Math.abs(tx-k))*(1-Math.abs(tz-j));
        for(let c=0;c<3;c++)colorAttr.array[3*index+c]*=amount;
      }
    }
    for(let patch=0;patch<49;patch++){
      // Stratified seeds produce close colonies separated by clear swimmable runs.
      const sub=(patch%7+randomAt(cx,cz,4300+patch))/7;
      const row=(Math.floor(patch/7)+randomAt(cx,cz,4400+patch))/7;
      const px=baseX+sub*chunkSize,pz=baseZ+row*chunkSize;
      const depth=-heights[(1+Math.floor(row*(size-1)))*stride+1+Math.floor(sub*(size-1))];
      if(depth<1.15)continue;
      const habitat=bonfimHabitat(px,pz,depth);
      if(habitat?.sediment===1)continue;
      let garden=noise(px/12,pz/12,64);
      if(habitat)garden+=(habitat.fertility-garden)*habitat.blend*.65;
      const coast=outsideAuthored(px,pz)<.12;
      const flora=depth<24 && ((garden>.47 && patch%3!==0) || patch%5===0);
      const biome=biomeAt(px,pz);
      const rock=depth>38?abyss:depth>22?wall:coast || patch%2===0 ? coralGarden:biome.models;
      const plants=depth<3.4 || garden<.54?meadow:kelp;
      if(!flora && garden<.32 && patch%3!==0)continue;
      // Sandy runs alternate with small outcrops. Richer terraces follow
      // the reef, giving way to bare strata and sponges below the light zone.
      const sand=biome===biomes[0] && !coast;
      const reef=biome===biomes[1] || coast;
      const baseChance=sand ? .23 : reef ? .88 : .57;
      const habitatChance=habitat ? baseChance+habitat.blend*(.18+.5*habitat.rock+.29*habitat.fertility-baseChance) : baseChance;
      const chance=depth>30 ? 0 : habitatChance*Math.min(1,(31-depth)/10);
      const colony=depth>2.35 && randomAt(cx,cz,960+patch)<chance;
      const n=flora?10:depth>38?4:colony?8:sand?4:8;
      if(colony) {
        const pick=randomAt(cx,cz,810+patch);
        const kind=sand && pick<.68 ? gardens[0] : gardens[Math.floor(pick*gardens.length)];
        plant(kind,px,pz,900+patch,true);
        if(!sand && randomAt(cx,cz,1230+patch)<.78) {
          const angle=randomAt(cx,cz,1400+patch)*Math.PI*2;
          const sx=px+Math.cos(angle)*1.44,sz=pz+Math.sin(angle)*1.44;
          if(sx>=baseX && sx<baseX+chunkSize && sz>=baseZ && sz<baseZ+chunkSize) {
            const companion=gardens[(gardens.indexOf(kind)+1)%gardens.length];
            plant(companion,sx,sz,1200+patch,true);
          }
        }
      } else if(!flora && depth>2.5) {
        const folded=!sand && randomAt(cx,cz,770+patch)<(depth>18 ? .73 : .42);
        plant(folded?'Rocha_Dobra':'Rocha_Camada',px,pz,600+patch,true);
      }
      for(let i=0;i<n;i++){
        const id=patch*12+i;
        const angle=i*2.4+randomAt(cx,cz,5000+id);
        const spread=(colony || !flora ? 1.16 : 0)+Math.sqrt(i)*(.22+.33*randomAt(cx,cz,6000+id));
        const x=px+Math.cos(angle)*spread,z=pz+Math.sin(angle)*spread;
        if(x<baseX||x>=baseX+chunkSize||z<baseZ||z>=baseZ+chunkSize)continue;
        const options=flora && i%3!==2?plants:sand && depth<16?biome.models:rock;
        const name=options[Math.floor(randomAt(cx,cz,7000+id)*options.length)];
        plant(name,x,z,id);
      }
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
      placements.forEach(([x,z,i,base,ground,dx,dz],index)=>{
        const angle=randomAt(cx,cz,13+i*6)*Math.PI*2;
        const algae=name.startsWith('Alga_');
        const colony=base && gardens.includes(name);
        const variation=randomAt(cx,cz,14+i*6);
        const scale=base ? (i>=1200 ? .42+variation*.36 : (colony ? .76 : .91)+variation*.75) :
          (name.startsWith('Rocha')?1.39:algae ? .69:1.02)*(.58+variation*1.04);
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
        const size=Math.min(scale,(-ground-.34)/top);
        this.transform.position.set(x-baseX,ground-(base ? .068*size : .042),z-baseZ);
        const height = name==='Alga_Laminaria' ? Math.min(size*1.16,-ground*.72/template.geometry.boundingBox.max.y) : size;
        this.transform.scale.set(size,height,size);
        this.transform.updateMatrix();
        if(base)this.relief.add(group,this.templates.get(name+'_LOD'),this.transform);
        batch.setMatrixAt(index,this.transform.matrix);
        this.tint.setScalar(.74+randomAt(cx,cz,15+i*6)*.43);
        if(algae) {
          const gold=randomAt(cx,cz,8100+i);
          this.tint.multiply(new Color(.23+.39*gold,.47+.20*gold,.63));
        }
        if(colony) {
          const warmth=randomAt(cx,cz,8200+i)-.5;
          this.tint.r*=1+.62*warmth;
          this.tint.b*=1-.65*warmth;
          this.tint.g*=.85+.30*randomAt(cx,cz,8300+i);
        } else if(name.startsWith('Coral')) this.tint.multiply(new Color().setHSL(.06 + .10*randomAt(cx,cz,i), .68, .76));
        batch.setColorAt(index,this.tint);
      });
      batch.userData.original = {
        matrices: batch.instanceMatrix.array.slice(), colors: batch.instanceColor.array.slice()
      };
      batch.computeBoundingSphere();
      if(name.startsWith("Alga_"))batch.boundingSphere.radius+=1;
      group.add(batch);
      const low=this.templates.get(name+'_LOD');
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

// Repack only after a metre of travel. The last metre is already faded into
// open water. Keep the full tile bounds so turns never need to rebuild it.
function trimInstances(group,eye) {
  const local=group.userData;
  if(local.last && local.last.distanceToSquared(eye)<1)return;
  local.last ??= eye.clone();
  local.last.copy(eye);
  const x=eye.x-group.position.x,y=eye.y-group.position.y,z=eye.z-group.position.z;
  for(const batch of group.children){
    if(batch.userData.scenery){
      const sphere=batch.isInstancedMesh?batch.boundingSphere:batch.geometry.boundingSphere;
      const c=sphere.center;
      const d2=(x-batch.position.x-c.x)**2+(y-batch.position.y-c.y)**2+(z-batch.position.z-c.z)**2;
      batch.visible=d2<(35+sphere.radius)**2;
      continue;
    }
    if(!batch.isInstancedMesh)continue;
    const {matrices,colors}=batch.userData.original;
    const target=batch.instanceMatrix.array,tints=batch.instanceColor.array;
    let count=0,changed=false;
    for(let j=0;j<matrices.length;j+=16){
      const dx=matrices[j+12]-x,dy=matrices[j+13]-y,dz=matrices[j+14]-z;
      const d2=dx*dx+dy*dy+dz*dz;
      if(d2>35*35 || (batch.userData.near && d2>14*14) || (batch.userData.far && d2<=14*14))continue;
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
