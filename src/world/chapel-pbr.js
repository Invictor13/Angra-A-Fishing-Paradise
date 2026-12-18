import {Box3,BoxGeometry,BufferGeometry,Color,DoubleSide,Mesh,MeshStandardMaterial,SphereGeometry,DataTexture,Float32BufferAttribute,LinearFilter,RedFormat,RepeatWrapping,
  SRGBColorSpace,TextureLoader,Vector3,Matrix3} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
async function photoSources(){
  if(location.protocol==='file:'){
    const script=document.createElement('script');
    script.src='./play/chapel.js';
    await new Promise((resolve,reject)=>{
      script.onload=resolve;
      script.onerror=reject;
      document.head.appendChild(script);
    });
    const photos=window.bonfimPhotos;
    delete window.bonfimPhotos;
    script.remove();
    return photos;
  }
  const files={plaster:'white_plaster_rough_01',wood:'wood_table_worn',tile:'clay_roof_tiles',rock:'rock_01'};
  return Object.fromEntries(Object.entries(files).map(([key,id])=>[key,
    ['diff','nor_gl','arm'].map(channel=>'./modelos/Ambientes/igreja-bonfim/pbr/'+id+'_'+channel+'_1k.webp')]));
}

// Project once in metres. UVs remain attached when the doors swing.
export function chapelUV(mesh,kind){
  const g=mesh.geometry=kind==='tile'&&mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
  const {position,normal}=g.attributes;
  const uv=new Float32Array(position.count*2);
  const p=new Vector3(),n=new Vector3(),matrix=new Matrix3().getNormalMatrix(mesh.matrixWorld);
  let front=false;
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
    n.fromBufferAttribute(normal,i).applyMatrix3(matrix).normalize();
    const x=.99749*p.x-.07082*p.z,z=.07082*p.x+.99749*p.z;
    const side=Math.abs(n.x)>Math.abs(n.z);
    const top=Math.abs(n.y)>.72;
    let u=side?z:x,v=p.y;
    if(kind==='tile'){
      // Roof courses run parallel to the eaves, in the island's local frame.
      if(i%3===0){
        // Keep the same projection for every vertex of a triangle at the hips.
        let nx=0,nz=0;
        for(let j=i;j<i+3;j++){nx+=normal.getX(j);nz+=normal.getZ(j);}
        front=Math.abs(nz)>Math.abs(nx);
      }
      u=(front?x:z)/5.4;
      v=p.y/2.65;
    }else if(kind==='wood'){
      const bench=mesh.name.startsWith('Banco');
      u=(bench||top?x:v)/1.85;
      v=(top?z:bench?p.y:side?z:x)/1.15;
    }else{
      u=(top?x:u)/1.62;
      v=(top?z:v)/1.62;
    }
    uv[2*i]=u;uv[2*i+1]=v;
  }
  g.setAttribute('uv',new Float32BufferAttribute(uv,2));
  g.deleteAttribute('tangent');
}

// Bake a small plan of contact shadows once. Moving doors never enter it.
export function porchContacts(model){
  const size=256,pixels=new Uint8Array(size*size).fill(255);
  model.traverse(mesh=>{
    if(!mesh.isMesh||!/^(Banco|Varanda.*pedestal|Fachada.*parede)/i.test(mesh.name))return;
    const {min,max}=new Box3().setFromObject(mesh);
    const lift=Math.max(0,min.y-1.82);
    if(lift>1.1)return;
    const width=.115+.43*lift;
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const x=(i+.5)/32-6,z=(j+.5)/32-.5;
      const d=Math.hypot(Math.max(0,min.x-x,x-max.x),Math.max(0,min.z-z,z-max.z));
      const shade=.63*Math.exp(-d/width-2*lift)+.16*Math.exp(-d/.48-lift);
      const k=j*size+i;
      pixels[k]=Math.min(pixels[k],Math.round(255*(1-shade)));
    }
  });
  const map=new DataTexture(pixels,size,size,RedFormat);
  map.minFilter=map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return map;
}

// The hipped roof uses the original GLB's local frame. Merge all rafters
// into one static draw and keep them out of the gameplay collision mesh.
export function porchTimber(roof,wood){
  const parts=[];
  function timber(from,to,w,h){
    const a=new Vector3(...from),b=new Vector3(...to);
    const axis=b.clone().sub(a);
    const part=new BoxGeometry(w,h,axis.length());
    const uv=part.attributes.uv;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,uv.getX(i)*.16,uv.getY(i)*axis.length()*.56);
    }
    part.rotateX(-Math.asin(axis.y/axis.length()));
    part.rotateY(Math.atan2(axis.x,axis.z));
    part.translate(...a.lerp(b,.5).toArray());
    parts.push(part);
  }
  const mid=-.59;
  for(const s of [-1,1]){
    const edge=mid+s*1.58;
    timber([edge,3.235,-8.02],[edge,3.235,-2.15],.074,.108);
    timber([edge,3.22,-8.02],[mid,4.34,-6.59],.105,.115);
    for(let j=0;j<14;j++){
      const z=-2.24-j*.425;
      const reach=Math.min(1,(-6.59-z)/1.45);
      timber([edge,3.21,z],[mid+s*1.58*Math.max(0,reach),4.34-1.13*Math.max(0,reach),z],.069,.083);
    }
  }
  timber([-2.18,3.225,-8.02],[1,3.225,-8.02],.075,.1);
  for(let j=-4;j<=4;j++){
    const x=mid+j*.315,f=1-Math.abs(j)*.2;
    timber([x,3.21,-8.02],[x,3.21+1.13*f,-8.02+1.43*f],.069,.08);
  }
  const frame=new Mesh(mergeGeometries(parts),wood);
  frame.name='Caibros_Bonfim';
  frame.castShadow=frame.receiveShadow=true;
  roof.add(frame);
  for(const part of parts)part.dispose();
  return frame;
}

// Hollow clay ends project beyond the existing tiled planes. Each strip runs
// uphill in the original hip's local frame and shortens near the hip corners.
export function clayEaves(roof,maps){
  const xyz=[],rgb=[],faces=[],uv=[],tone=new Color();
  function cap(x,z,dx,dz,slope,length,seed){
    const first=xyz.length/3;
    const hue=.5+.5*Math.sin(seed*73.16);
    tone.setRGB(1.54+.46*hue,1.33+.43*hue,1.17+.34*hue);
    const lip=.059+.015*Math.cos(seed*5.71);
    for(let row=0;row<3;row++){
      const along=row===2?length:-lip;
      for(let k=0;k<=8;k++){
        const angle=k*Math.PI/8,w=(row===0?.066:row===1?.081:.068);
        const lateral=w*Math.cos(angle);
        const height=3.282+slope*along+w*Math.sin(angle);
        xyz.push(x+dx*along-dz*lateral,height,z+dz*along+dx*lateral);
        uv.push((k/8+seed)/25,(along+lip)/4.15+.17*(seed%5));
        const value=(row===0?.38:1)*(.58+.42*Math.sin(angle));
        rgb.push(tone.r*value,tone.g*value,tone.b*value);
        if(row&&k){
          const i=first+row*9+k;
          faces.push(i-10,i-1,i,i-10,i,i-9);
        }
      }
    }
  }
  for(let i=0;i<16;i++)cap(-2.09+.2*i,-8.04,0,1,1.14/1.45,Math.min(.31,.08+.17*Math.min(i,15-i)),i);
  for(const side of [-1,1])for(let j=0;j<29;j++){
    cap(-.59+side*1.6,-7.94+j*.202,-side,0,1.14/1.6,Math.min(.31,.1+.22*j),40+30*side+j);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new Float32BufferAttribute(uv,2));
  g.setIndex(faces);
  g.computeVertexNormals();
  const [map,normalMap,roughnessMap]=maps;
  const surface=new MeshStandardMaterial({map,normalMap,roughnessMap,vertexColors:true,side:DoubleSide});
  surface.normalScale.setScalar(.33);
  const mesh=new Mesh(g,surface);
  mesh.name='Beiral_de_barro';
  mesh.castShadow=mesh.receiveShadow=true;
  roof.add(mesh);
  return mesh;
}

// Attach the rivets to the moving leaf, never to the static facade.
export function doorIronwork(door){
  const parts=[];
  for(const y of [.27,1.21]){
    for(const x of [.056,.154,.245,.34]){
      const rivet=new SphereGeometry(.013,8,5);
      rivet.scale(1,1,.62).translate(x,y,-.041);
      parts.push(rivet);
    }
  }
  const plate=new BoxGeometry(.067,.164,.012);
  parts.push(plate.translate(1.147,.72,-.036));
  for(const y of [.656,.784])parts.push(new SphereGeometry(.008,8,4).translate(1.147,y,-.043));
  const hardware=new Mesh(mergeGeometries(parts),new MeshStandardMaterial({
    color:0x67432b,roughness:.53,metalness:.46
  }));
  hardware.name='Ferragens_Bonfim';
  hardware.receiveShadow=true;
  door.add(hardware);
  for(const part of parts)part.dispose();
  return hardware;
}

// Round the edges of solid rectangular bench boards, preserving the envelope.
export function softenBoard(source){
  source.computeBoundingBox();
  const size=source.boundingBox.getSize(new Vector3()),center=source.boundingBox.getCenter(new Vector3());
  const radius=Math.min(.012,Math.min(size.x,size.y,size.z)*.22);
  const g=new BoxGeometry(size.x,size.y,size.z,3,3,3);
  const {position,normal}=g.attributes;
  const half=size.multiplyScalar(.5).addScalar(-radius);
  const lo=half.clone().negate(),p=new Vector3(),inner=new Vector3();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    for(const axis of ['x','y','z']){
      if(Math.abs(p[axis])<half[axis])p[axis]=Math.sign(p[axis])*half[axis];
    }
    inner.copy(p).clamp(lo,half);
    p.sub(inner).normalize();
    normal.setXYZ(i,p.x,p.y,p.z);
    p.multiplyScalar(radius).add(inner).add(center);
    position.setXYZ(i,p.x,p.y,p.z);
  }
  g.clearGroups();
  return g;
}

export async function loadChapelPhotos(anisotropy){
  const loader=new TextureLoader(),sets={};
  const maps=await photoSources();
  await Promise.all(Object.entries(maps).map(async ([key,urls])=>{
    sets[key]=await Promise.all(urls.map(async (url,i)=>{
      let t;
      try {
        t=await loader.loadAsync(url);
      } catch (error) {
        // A missing photo must never take the whole island down with it:
        // fall back to a neutral placeholder and keep playing.
        console.warn('Textura não carregou, usando placeholder:', url, error);
        t=new DataTexture(new Uint8Array([168,160,148,255]),1,1);
        t.needsUpdate=true;
      }
      t.wrapS=t.wrapT=RepeatWrapping;
      t.anisotropy=Math.min(i===0?4:2,anisotropy);
      if(i===0)t.colorSpace=SRGBColorSpace;
      return t;
    }));
  }));
  return sets;
}

export function dressChapel(model,sets){
  const contacts=porchContacts(model);
  const batches=new Map();
  let roof,wood;
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(mesh.name.startsWith('Pátio_|_terra_junto')){
      mesh.material=mesh.material.clone();
      mesh.material.name='Patio_Bonfim';
      return;
    }
    const m=mesh.material,name=m.name;
    if(mesh.name.startsWith('Varanda_longitudinal')&&mesh.name.endsWith('águas'))roof=mesh;
    if(mesh.name.startsWith('Banco')){
      wood=m;
      if(mesh.geometry.attributes.position.count===24)mesh.geometry=softenBoard(mesh.geometry);
    }
    if(mesh.name==='Varanda_|_soleira'){
      // Extend only the hidden lower course to the uneven terrain.
      const g=mesh.geometry=mesh.geometry.clone(),p=g.attributes.position;
      for(let i=0;i<p.count;i++)if(p.getY(i)<1.39)p.setY(i,1.21);
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
    const kind=name.startsWith('Telha |')?'tile':name.startsWith('Portas |')?'wood':
      /^(Cal \| (Branco|Molduras|Embasamento)|Muro \| cal)/.test(name)?'plaster':null;
    if(!kind)return;
    chapelUV(mesh,kind);
    if(/^(Banco_|Varanda_\|_(fuste|capitel|pedestal|viga))/.test(mesh.name)){
      if(!batches.has(m))batches.set(m,[]);
      batches.get(m).push(mesh);
    }
    if(m.userData.chapel)return;
    m.userData.chapel=kind;
    if(kind==='plaster')m.userData.contacts=contacts;
    [m.map,m.normalMap,m.roughnessMap]=sets[kind];
    m.aoMap=m.roughnessMap;
    m.aoMapIntensity=.45;
    m.roughness=1;
    m.normalScale.setScalar(kind==='tile'?.44:kind==='wood'?.38:.5);
    if(kind==='wood'){
      m.color.setHex(name.includes('verde')?0x6adba1:name.includes('cedro')?0xe8ba91:0xc5a17e);
    }
    m.needsUpdate=true;
  });
  // Static pieces only. Retain original nodes for collision and scene markers.
  const inverse=model.matrixWorld.clone().invert();
  for(const [material,parts] of batches){
    if(parts.length<2)continue;
    const pieces=parts.map(p=>{
      const g=p.geometry.index?p.geometry.toNonIndexed():p.geometry.clone();
      for(const attr of Object.keys(g.attributes)){
        if(!['position','normal','uv'].includes(attr))g.deleteAttribute(attr);
      }
      return g.applyMatrix4(inverse.clone().multiply(p.matrixWorld));
    });
    const group=new Mesh(mergeGeometries(pieces),material);
    group.name='Bonfim_estatico_'+material.name;
    group.castShadow=group.receiveShadow=true;
    model.add(group);
    for(const p of parts)p.visible=false;
    for(const g of pieces)g.dispose();
  }
  if(roof&&wood){
    porchTimber(roof,wood);
    clayEaves(roof,sets.tile);
  }
  const door=model.getObjectByName('Porta_Bonfim');
  if(door)doorIronwork(door);
}
