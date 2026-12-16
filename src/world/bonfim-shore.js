import {IcosahedronGeometry,BufferGeometry,Color,DataTexture,DoubleSide,Float32BufferAttribute,InstancedMesh,LinearFilter,Mesh,MeshStandardMaterial,Object3D,RedFormat,Vector3} from 'three';

// Keep the foot of the wall and the sand joins fixed. Vertices shared by
// the original material islands must move together, including the tide line.
export function sculptShore(model){
  const root=model.getObjectByName('Ilha_Costao_Continuo_Rochas_Patio_e_Praia');
  if(!root)return;
  const rocks=[],locked=new Set(),ids=new Map(),points=[],indices=[];
  const key=(x,y,z)=>Math.round(x*10000)+','+Math.round(y*10000)+','+Math.round(z*10000);
  const p=new Vector3();
  for(const child of root.children){
    if(!child.isMesh)continue;
    if(/^(Costão |Laje |Granito molhado)/.test(child.material.name)){
      rocks.push(child);
      continue;
    }
    const pos=child.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i);
      locked.add(key(p.x,p.y,p.z));
    }
  }
  if(!rocks.length)return;
  for(const child of rocks){
    const g=child.geometry,pos=g.attributes.position;
    const remap=new Uint32Array(pos.count);
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i);
      const id=key(p.x,p.y,p.z);
      if(!ids.has(id)){
        ids.set(id,points.length/3);
        if(!locked.has(id)){
          const {x,y,z}=p;
          const face=Math.abs(Math.sin(1.37*x+.41*z-.51*y+.34*Math.sin(2.2*z)));
          const bedding=Math.abs(Math.sin(.8*x-1.7*z+1.15*y));
          const breakage=.072*(face-.5)+.054*(bedding-.5)-.055*Math.exp(-face*face*66);
          p.y+=breakage*Math.min(1,Math.max(0,(y+1.35)*2));
        }
        points.push(p.x,p.y,p.z);
      }
      remap[i]=ids.get(id);
    }
    const count=g.index?.count??pos.count;
    for(let i=0;i<count;i++)indices.push(remap[g.index?g.index.getX(i):i]);
  }
  shoreFootings(model,root,points,indices);
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(points,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const material=new MeshStandardMaterial({name:'Costão | Bonfim 7.2',roughness:.8});
  material.userData.shore=true;
  const mesh=new Mesh(g,material);
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.name='Ilha_Costao_Continuo_Granito';
  for(const child of rocks)root.remove(child);
  root.add(mesh);
  mesh.updateMatrixWorld(true);
  return mesh;
}

// Conical limestone plates with a recessed dark aperture. Sample directly
// on the final triangles. A single batch stays outside the collision octree.
export function limestoneColonies(model,level){
  const rock=model.getObjectByName('Ilha_Costao_Continuo_Granito');
  if(!rock)return;
  const xyz=[],colors=[],indices=[];
  for(const [row,[r,h,c]] of [[1,-.18,.46],[.64,.97,1],[.37,.89,.79],[.23,.43,.13]].entries()){
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3;
      xyz.push(r*Math.cos(a),h,r*Math.sin(a));
      colors.push(c,c,c);
      if(row){
        const i=row*6+j,k=row*6+(j+1)%6;
        indices.push(i-6,i,k,k,k-6,i-6);
      }
    }
  }
  indices.push(18,20,19,18,21,20,18,22,21,18,23,22);
  const shell=new BufferGeometry();
  shell.setAttribute('position',new Float32BufferAttribute(xyz,3));
  shell.setAttribute('color',new Float32BufferAttribute(colors,3));
  shell.setIndex(indices);
  shell.computeVertexNormals();
  const cap=5200;
  const colonies=new InstancedMesh(shell,new MeshStandardMaterial({vertexColors:true,roughness:.77,side:DoubleSide}),cap);
  const {index,attributes:{position}}=rock.geometry;
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3();
  const pose=new Object3D(),color=new Color(),up=new Vector3(0,1,0);
  let seed=792,count=0;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<index.count;i+=3){
    a.fromBufferAttribute(position,index.getX(i));
    b.fromBufferAttribute(position,index.getX(i+1));
    c.fromBufferAttribute(position,index.getX(i+2));
    if(Math.min(a.y,b.y,c.y)>.63||Math.max(a.y,b.y,c.y)<-.26)continue;
    b.sub(a);c.sub(a);
    n.crossVectors(b,c);
    const area=n.length()*.5;
    if(area<1e-7||n.normalize().y<-.16)continue;
    const patches=Math.max(0,Math.sin(a.x*4.3+a.y)*Math.cos(a.z*2.53)+.26);
    const density=Math.floor(area*patches*8+rand());
    for(let j=0;j<density;j++){
      const u=Math.sqrt(rand()),v=rand();
      const cluster=3+Math.floor(rand()*6);
      for(let k=0;k<cluster;k++){
        const t=Math.max(0,Math.min(1,u+.24*(rand()-.5)));
        const s=Math.max(0,Math.min(1,v+.28*(rand()-.5)));
        pose.position.copy(a).addScaledVector(b,t*s).addScaledVector(c,t*(1-s));
        const height=pose.position.y*model.scale.y-level;
        if(height<-.22||height>.6+.11*patches)continue;
        pose.quaternion.setFromUnitVectors(up,n);
        pose.rotateY(rand()*6.28);
        const size=.01+.022*rand();
        pose.scale.set(size,size*(.61+rand()*.52),size*.88);
        pose.updateMatrix();
        // Reservoir sampling prevents late sections of the coast being starved.
        const slot=count<cap?count:Math.floor(rand()*(count+1));
        count++;
        if(slot>=cap)continue;
        colonies.setMatrixAt(slot,pose.matrix);
        colonies.setColorAt(slot,color.setRGB(.7,.59,.44).multiplyScalar(.4+.57*rand()));
      }
    }
  }
  colonies.count=Math.min(count,cap);
  colonies.name='Cracas_da_Bonfim';
  colonies.receiveShadow=true;
  rock.add(colonies);
  colonies.updateWorldMatrix(true,false);
  colonies.computeBoundingSphere();
  const total=colonies.count,original=colonies.instanceMatrix.array.slice();
  const tints=colonies.instanceColor.array.slice();
  const last=new Vector3(1e6,0,0),eye=new Vector3();
  const aim=new Vector3(),previous=new Vector3();
  const inverse=colonies.matrixWorld.clone().invert();
  colonies.selectNear=(camera,view)=>{
    let cone=-1;
    if(view?.isPerspectiveCamera){
      view.getWorldDirection(aim).transformDirection(inverse);
      const m=view.projectionMatrix.elements;
      cone=1/Math.sqrt(1+1/(m[0]*m[0])+1/(m[5]*m[5]));
    }else aim.set(0,0,0);
    if(last.distanceToSquared(camera)<.16&&previous.distanceToSquared(aim)<.01&&colonies.userData.cone===cone)return;
    previous.copy(aim);
    colonies.userData.cone=cone;
    last.copy(camera);
    eye.copy(camera).applyMatrix4(inverse);
    let visible=0;
    const target=colonies.instanceMatrix.array;
    for(let i=0;i<total;i++){
      const o=16*i;
      const x=original[o+12]-eye.x,y=original[o+13]-eye.y,z=original[o+14]-eye.z;
      const d2=x*x+y*y+z*z;
      if(d2>=100)continue;
      if(cone>0&&x*aim.x+y*aim.y+z*aim.z<(cone-.11)*Math.sqrt(d2)-.78)continue;
      const fade=Math.min(1,(100-d2)/44);
      for(let j=0;j<16;j++)target[16*visible+j]=original[o+j]*(j<12?fade:1);
      for(let j=0;j<3;j++)colonies.instanceColor.array[3*visible+j]=tints[3*i+j];
      visible++;
    }
    colonies.count=visible;
    colonies.visible=visible>0;
    if(visible){
      colonies.instanceMatrix.needsUpdate=true;
      colonies.instanceColor.needsUpdate=true;
    }
  };
  return colonies;
}

// One metre per texel. Update interleaved rows to amortize wave and wake
// sampling. The floating-point history retains slow drying below byte precision.
export class ShoreWetness{
  constructor(){
    this.high=new Float32Array(32*64);
    this.texture=new DataTexture(new Uint8Array(this.high.length),32,64,RedFormat);
    this.texture.minFilter=this.texture.magFilter=LinearFilter;
    this.texture.needsUpdate=true;
    this.rows=new Float64Array(8).fill(-100);
    this.step=0;
  }
  update(ocean,eye){
    if(Math.abs(eye.x)>68||Math.abs(eye.z)>92||eye.y<ocean.seaLevel-12)return;
    const row=this.step++%8,dt=Math.max(0,ocean.time-this.rows[row]);
    this.rows[row]=ocean.time;
    for(let j=row;j<64;j+=8)for(let i=0;i<32;i++){
      const index=j*32+i;
      const wave=ocean.surface(i-15.5,j-39.5)-ocean.seaLevel;
      const high=this.high[index]=Math.max(wave,this.high[index]-.042*dt);
      this.texture.image.data[index]=Math.round(255*Math.min(1,Math.max(0,(high+1)/2)));
    }
    this.texture.needsUpdate=true;
  }
}

// Survey coordinates in metres, after the Bonfim model scale. Keep all
// additions in the same draw and collision mesh as the original granite.
function shoreFootings(model,root,points,indices){
  const inverse=root.matrixWorld.clone().invert(),p=new Vector3();
  function vertex(x,y,z){
    p.set(x,y,z).applyMatrix4(inverse);
    return points.push(p.x,p.y,p.z)/3-1;
  }
  // Weld across grass material seams before closing the exposed banks.
  const edges=new Map();
  model.traverse(m=>{
    if(!m.isMesh||!m.name.startsWith('Laje_|_embasamento')||!m.material.name.startsWith('Transição'))return;
    const g=m.geometry,pos=g.attributes.position;
    const verts=Array.from({length:pos.count},(_,i)=>{
      const v=new Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      return {v,id:v.toArray().map(n=>Math.round(n*10000)).join(',')};
    });
    const at=i=>verts[g.index?g.index.getX(i):i];
    for(let i=0;i<(g.index?.count??pos.count);i+=3){
      for(let j=0;j<3;j++){
        const a=at(i+j),b=at(i+(j+1)%3);
        const key=[a.id,b.id].sort().join('/');
        if(!edges.delete(key))edges.set(key,[a.v,b.v]);
      }
    }
  });
  for(const [a,b] of edges.values()){
    const i=vertex(a.x,a.y,a.z),j=vertex(b.x,b.y,b.z);
    const k=vertex(a.x,-.22,a.z),l=vertex(b.x,-.22,b.z);
    indices.push(j,i,k,j,k,l);
  }

  const unit=new IcosahedronGeometry(1,2),pos=unit.attributes.position;
  function block(x,y,z,w,h,d,angle){
    const ids=new Map(),c=Math.cos(angle),s=Math.sin(angle);
    const round=t=>Math.sign(t)*Math.pow(Math.abs(t),.78);
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i),v=pos.getY(i),r=pos.getZ(i);
      const key=[u,v,r].map(n=>Math.round(n*1000)).join(',');
      if(!ids.has(key)){
        const f=1+.055*Math.sin(5*u+3*r+x)*Math.cos(4*v+z);
        const a=w*round(u)*f,b=d*round(r)*f;
        ids.set(key,vertex(x+c*a-s*b,y+h*(round(v)*f+.12*r-.13*u),z+s*a+c*b));
      }
      indices.push(ids.get(key));
    }
  }
  // Follow the outside corners of the lime walls. Leave openings at
  // the beach steps and the pier. The upper lip tucks into the plaster.
  function bank(x,z,X,Z){
    const length=Math.hypot(X-x,Z-z),nx=(Z-z)/length,nz=(x-X)/length;
    const count=Math.ceil(length/.28);
    let last;
    for(let i=0;i<=count;i++){
      const t=i/count,a=x+(X-x)*t,b=z+(Z-z)*t;
      const f=.14*Math.sin(4*a+3*b)+.09*Math.cos(11*b-7*a);
      const row=[[-.19,1.73],[.07,1.71],[.24+f*.55,1.58+f*.37],[.43+f,.97+f],[.65+f,-.28]]
        .map(([r,y])=>vertex(a+r*nx,y,b+r*nz));
      if(i===0||i===count){
        const base=vertex(a-.19*nx,-.28,b-.19*nz);
        for(let j=1;j<row.length;j++){
          if(i===0)indices.push(base,row[j-1],row[j]);
          else indices.push(base,row[j],row[j-1]);
        }
      }
      if(last)for(let j=1;j<row.length;j++)
        indices.push(last[j],last[j-1],row[j],row[j],last[j-1],row[j-1]);
      last=row;
    }
  }
  bank(4.11,-3.86,4.14,-1.79);
  bank(4.24,-1.92,5.43,9.45);
  bank(5.30,11.93,5.18,14.48);
  bank(5.18,14.48,-5.48,14.86);
  bank(-5.48,14.86,-7.99,6.1);
  bank(-7.99,6.1,-9.96,-1.05);
  bank(-9.96,-1.05,-10.39,-4.64);
  bank(3.98,-7.9,4,-6.12);
  for(let i=0;i<10;i++){
    const z=-3.06+i*1.23,x=4.46+.104*(z+1.92);
    block(x,.78,z,.62+.14*Math.cos(i*4),.93+.14*Math.sin(i*2),.86+.18*Math.cos(i*3),.31*Math.sin(i));
  }
  block(5.65,.49,2.7,.87,.83,1.14,-.32);
  block(6.25,.27,3.5,.46,.4,.59,.46);
  block(4.23,.75,-7.08,.63,.94,.76,.18);
  block(4.94,.48,-7.54,.62,.65,.63,-.24);
  block(3.73,1.09,-6.35,.36,.59,.42,-.26);
  // A diagonal shoulder follows the right stringer, burying the thin
  // tips of turf between the stair faces and the larger boulders.
  for(let i=0;i<6;i++){
    const h=.85-.098*i;
    block(3.47+.285*i,h,-6.04-.21*i,.37,h+.04,.34,-.64);
  }
  block(4.83,.64,-3.53,.69,.81,.48,-.43);
  unit.dispose();
}
