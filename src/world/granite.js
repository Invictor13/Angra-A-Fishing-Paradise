import {
  Color, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  LatheGeometry, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Vector2, Vector3
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { IslandCollision } from './collision.js';
import { frondTuft, trimGrowth } from './granite-growth.js';
import { bedHeight, randomAt, graniteSite } from './seabed-field.js';

const up=new Vector3(0,1,0);
const forward=new Vector3(0,0,1);
const {sin,cos,abs,pow}=Math;
const detail=14;

// Positions relative to the channel centre, then half-extents, dip and strike.
// Staggered outcrops leave an open ascent above the full length of the swim.
const blocks=[
  [-8,-5.9,-5.6,3.7,3.6,3.3,-.12,.34],
  [-4.8,-2.72,-4.85,3.75,2.37,3.43,-.19,.1],
  [-4.4,-7.04,-4.28,3.22,1.79,3.13,.08,-.1],
  [-3.2,-5.35,-6.52,4.55,4.3,2.74,.09,.18],
  [1.7,-5.24,-5.25,3.6,3.69,3.52,.18,-.34],
  [5.5,-5.48,-5.36,3.65,4.36,3.17,.12,.22],
  [9,-8.1,-4.9,3.11,4.45,3.48,-.24,.41],
  [-7.1,-6.85,4.5,3.52,2.84,3.42,.24,-.47],
  [-4.7,-6.28,4.25,3.4,2.75,2.9,.23,.22],
  [-1.6,-4.8,6.08,3.59,4.13,3.7,-.13,.21],
  [1.8,-6.98,4,3.86,2.86,2.61,-.16,-.27],
  [4.78,-4.75,5.31,3.3,4.12,3.53,-.04,-.34],
  [8.82,-7.21,5.3,3.71,3.59,3.07,.11,.41],
  [9.7,-8.66,.34,3.1,2.72,2.7,.1,-.1],
  [3.6,-7.51,-.65,2.03,1.66,1.6,.15,.3],
  [-2.36,-7.62,.79,1.98,1.34,1.54,.36,.19],
  [-6.2,-7.52,-.89,2.3,1.32,1.78,.05,-.1]
];

function stone(spec,id) {
  const [x,y,z,rx,ry,rz,dip,strike]=spec;
  const raw=new IcosahedronGeometry(1,id<blocks.length?detail:3);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const geometry=mergeVertices(raw);
  const pos=geometry.attributes.position;
  const p=new Vector3();
  const exponent=2.5+randomAt(id,2,17)*1.55;
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i);
    // Round the corners of a fractured block without shrinking its planar faces.
    const r=pow(pow(abs(p.x),exponent)+pow(abs(p.y),exponent)+pow(abs(p.z),exponent),-1/exponent);
    const fold=sin(p.x*3+p.y*4+id)*cos(p.z*4-id)+.4*sin(p.z*9+p.y*7);
    const ledge=abs(sin(3.6*p.y+1.5*p.x+.62*p.z+.34*sin(p.x*5+id)+id));
    const cut=.037*Math.exp(-ledge*10)+.014*cos(p.z*19+p.x*8+id)*sin(p.y*17);
    p.multiplyScalar(r*(.96+.059*fold+.012*cos(p.x*15+p.y*9+id)-cut));
    pos.setXYZ(i,p.x*rx,p.y*ry,p.z*rz);
  }
  geometry.rotateZ(dip).rotateY(strike).translate(x,y,z);
  // Keep swimmers clear of the top even when a trough hides the seabed.
  for(let i=0;i<pos.count;i++){
    const h=pos.getY(i);
    if(h> -1.35)pos.setY(i,-1.35+(h+1.35)*.52);
  }
  geometry.computeVertexNormals();
  const colors=[],normal=geometry.attributes.normal;
  const tone=new Color().setHSL(.077+randomAt(id,1,41)*.038,.13,.47+.15*randomAt(id,1,42));
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i);
    let shade=.6+.4*normal.getY(i);
    for(let k=0;k<blocks.length;k++){
      if(k===id)continue;
      const b=blocks[k];
      const d=((p.x-b[0])/b[3])**2+((p.y-b[1])/b[4])**2+((p.z-b[2])/b[5])**2;
      if(d<1.8)shade*=.28+.72*Math.max(0,(d-.8));
    }
    const light=.055+.82*shade;
    colors.push(tone.r*light,tone.g*light,tone.b*light);
  }
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  return geometry;
}

export function graniteGeometry() {
  const pieces=blocks.map(stone);
  const largeIndices=pieces.reduce((sum,piece)=>sum+piece.index.count,0);
  for(let i=0;i<68;i++){
    const x=randomAt(i,53,2)*19-9.5;
    const z=(i%2?1:-1)*(.34+randomAt(i,54,2)*3.2);
    const s=.19+.92*randomAt(i,55,2)**2;
    const y=bedHeight(graniteSite.x+x,z+graniteSite.z)-.18*s;
    pieces.push(stone([x,y,z,s*1.37,s*.79,s,.26*sin(i),i*.73],i+blocks.length));
  }
  const geometry=mergeGeometries(pieces);
  geometry.userData.largeTriangles=largeIndices/3;
  return geometry;
}

// Use triangle samples so colonies follow the sides and undersides too.
function samples(geometry,count,visit,wallOnly=false) {
  const point=new Vector3(),normal=new Vector3(),v=new Vector3();
  const {position}=geometry.attributes;
  for(let i=0;i<count;i++){
    const unit=geometry.userData.largeTriangles/blocks.length;
    const tri=3*Math.floor(wallOnly ? unit*(1+randomAt(i,9,78)) : randomAt(i,9,8)*geometry.userData.largeTriangles);
    const u=Math.sqrt(randomAt(i,61,5)),w=randomAt(i,51,7);
    point.set(0,0,0);normal.set(0,0,0);
    for(let j=0;j<3;j++){
      const k=geometry.index.getX(tri+j);
      const weight=j===0?1-u:j===1?u*(1-w):u*w;
      point.addScaledVector(v.fromBufferAttribute(position,k),weight);
      normal.addScaledVector(v.fromBufferAttribute(geometry.attributes.normal,k),weight);
    }
    normal.normalize();
    if(abs(point.z)>7.6 || point.y>-.44 || point.y< -7.7)continue;
    if(abs(point.z)<.98 && point.y> -5.2)continue;
    visit(point,normal,i,tri);
  }
}

function colonies(group,geometry,underwater) {
  const pose=new Object3D(), shells=[],kelp=[],turf=[];
  // Bake a soft footprint into nearby rock vertices once, even beyond the detail range.
  const {position,color}=geometry.attributes;
  const occlusion=new Float32Array(position.count);
  function grow(p,n,i,tri){
    const band=abs(p.y+3.36-.46*sin(p.x*1.66)-.13*cos(7*p.x));
    const ledge=p.z<0 && p.x< -2 && p.z> -3.5 && band<.46;
    const patch=sin(p.x*2.6+p.y*1.8)+cos(p.z*3.7-p.y*2.4)+.62*sin(p.x*6.5+p.z*4.4)+(ledge?2.1:0);
    if(patch<.32 || n.y<-.78 || n.z*p.z>.45 || abs(p.z)>5.8 || p.y<bedHeight(graniteSite.x+p.x,graniteSite.z+p.z))return;
    for(let j=0;j<3;j++){
      const k=geometry.index.getX(tri+j);
      const d2=(position.getX(k)-p.x)**2+(position.getY(k)-p.y)**2+(position.getZ(k)-p.z)**2;
      occlusion[k]=Math.max(occlusion[k],.54*Math.exp(-d2/.024));
    }
    const bright=(n.y>.12 || (ledge && n.y>-.19 && i%3===0)) && p.y> -5.9;
    if(i%4===0 || n.y<-.31){
      const tube=patch>1.55 && i%5===0;
      for(let k=0;k<(tube?4:6);k++){
        pose.quaternion.setFromUnitVectors(up,n);
        pose.rotateY(i*4.21+k*2.4);
        pose.position.copy(p).addScaledVector(n,-.011);
        pose.translateX((tube? .065:.034)*Math.sqrt(k));
        pose.rotateZ(.15*sin(i+k));
        const r=(tube? .043:.014)+(tube? .038:.031)*randomAt(i,k,213);
        pose.scale.set(r,r*(tube ? 2.15+.72*sin(k+i) : 1.16),r);
        pose.updateMatrix();
        shells.push([pose.matrix.clone(),tube?[0xbe541c,0xdf8632,0xa93812][(i+k)%3]:[0xb59a72,0xe0c9a4,0x92785c,0x9f542e][(i+k)%4]]);
      }
      return;
    }
    const leafy=bright && i%3!==1;
    const size=(leafy? .16:.086)+(leafy? .38:.19)*randomAt(i,4,51);
    pose.position.copy(p).addScaledVector(n,-.018);
    pose.quaternion.setFromUnitVectors(up,n.lerp(up,leafy? .48:.26).normalize());
    pose.rotateY(i*2.39);
    pose.scale.setScalar(size);
    pose.updateMatrix();
    const palette=leafy?[0x8e710f,0xb19829,0x8a9427,0x63751e]:[0xb83836,0xb9452b,0x96263b,0x9f3044];
    (leafy?kelp:turf).push([pose.matrix.clone(),palette[Math.floor(4*randomAt(i,81,6))]]);
  }
  samples(geometry,18000,grow);
  samples(geometry,5100,(p,n,i,tri)=>{
    if(p.z> -3.5 && n.z>.17)grow(p,n,i+18000,tri);
  },true);
  for(let k=0;k<color.count;k++){
    const light=1-occlusion[k];
    color.setXYZ(k,color.getX(k)*light,color.getY(k)*light,color.getZ(k)*light);
  }
  const lip=new LatheGeometry([[1,-.7],[.83,.49],[.62,1],[.39,.93],[.28,.25],[0,.18]]
    .map(([x,y])=>new Vector2(x,y)),16);
  const colors=[];
  for(let i=0;i<lip.attributes.position.count;i++){
    const rib=Math.floor(i/6)%2;
    const shade=[.13,.66,1,.47,.07,.018][i%6]*(rib? .76:1);
    const pos=lip.attributes.position;
    const radius=(rib? .94:1)+.043*sin(Math.floor(i/6)*Math.PI*6/16);
    pos.setXYZ(i,pos.getX(i)*radius,pos.getY(i)*(rib? .96:1),pos.getZ(i)*radius);
    colors.push(shade,shade,shade);
  }
  lip.setAttribute('color',new Float32BufferAttribute(colors,3));
  lip.computeVertexNormals();
  const shellMat=new MeshStandardMaterial({roughness:.8,vertexColors:true});
  shellMat.name='Cracas Bonfim';
  underwater.shade(shellMat);
  const details=[];
  // Retain the immutable roots; submit only the nearby portion of each bed.
  function distribute(name,geo,material,items){
    const mesh=new InstancedMesh(geo,material,items.length);
    mesh.name=name;
    mesh.frustumCulled=false;
    const roots=items.map(([m,c])=>[m,new Color(c)]);
    group.add(mesh);
    details.push({mesh,roots,range:name==='Cracas'?4.7:name==='Sargaço'?12:6.5});
  }
  distribute('Cracas',lip,shellMat,shells);
  const leaves=new MeshStandardMaterial({side:DoubleSide,vertexColors:true,roughness:.62});
  leaves.name='Alga_Bonfim';
  underwater.shade(leaves);
  distribute('Sargaço',frondTuft(false),leaves,kelp);
  distribute('Algas vermelhas',frondTuft(true),leaves,turf);
  return details;
}

// Synthetic tangent-plane Gaussian kernels, with the solid mesh as depth support.
// No photo-trained radiance or per-view colour coefficients are assumed.
function mineralSplats(geometry,underwater) {
  const pose=new Object3D(),marks=[];
  samples(geometry,76000,(p,n,i)=>{
    if(p.x>1 || p.x< -9 || abs(p.z)>4.8 || n.z*p.z>0)return;
    const s=.027+.092*randomAt(i,5,22);
    pose.position.copy(p).addScaledVector(n,.007);
    pose.quaternion.setFromUnitVectors(forward,n);
    pose.rotateZ(i*.37);
    pose.scale.set(s,s*(.35+.6*randomAt(i,9,22)),1);
    pose.updateMatrix();
    marks.push(pose.matrix.clone());
  });
  const mat=new MeshStandardMaterial({transparent:true,depthWrite:false,roughness:.72});
  mat.name='Cristais';
  underwater.shade(mat);
  const compile=mat.onBeforeCompile;
  mat.onBeforeCompile=shader=>{
    compile(shader);
    shader.vertexShader='varying vec2 kernel;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nkernel=position.xy*2.;');
    shader.fragmentShader='varying vec2 kernel;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a*=.86*exp(-4.5*dot(kernel,kernel));\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey=()=>'bonfim-mineral-gaussian';
  const batch=new InstancedMesh(new PlaneGeometry(2,2),mat,marks.length);
  marks.forEach((m,i)=>{
    batch.setMatrixAt(i,m);
    batch.setColorAt(i,new Color([0xf4dfae,0x211f1c,0x918647,0xb04d27,0xf0eee1][i%5]));
  });
  return batch;
}

export class GranitePass {
  constructor(scene,underwater,templates,collision) {
    this.underwater=underwater;
    this.group=new Group();
    this.group.name='Passagem de granito';
    this.group.position.set(graniteSite.x,underwater.ocean.seaLevel,graniteSite.z);
    this.group.visible=false;
    scene.add(this.group);
    const material=new MeshStandardMaterial({vertexColors:true,roughness:.79});
    material.name='Granito Bonfim';
    underwater.shade(material);
    this.rock=new Mesh(graniteGeometry(),material);
    this.group.add(this.rock);
    this.group.updateMatrixWorld(true);
    this.collider=new IslandCollision(this.rock);
    collision.islands.push(this.collider);
    this.details=colonies(this.group,this.rock.geometry,underwater);
    this.eye=new Vector3();
    this.lastEye=new Vector3(Infinity,0,0);
    this.direction=new Vector3();
    this.lastDirection=new Vector3();
    const fish=templates.get('Fauna_Prata');
    this.school=new InstancedMesh(fish.geometry,fish.material,64);
    this.school.frustumCulled=false;
    const grouper=templates.get('garoupa');
    this.grouper=new InstancedMesh(grouper.geometry,grouper.material,1);
    this.grouper.frustumCulled=false;
    this.pose=new Object3D();
    this.group.add(this.school,this.grouper);
  }

  update(camera,time,hybrid) {
    this.group.visible=this.underwater.ocean.uniforms.immersed.value>.34 &&
      camera.position.distanceToSquared(this.group.position)<46*46;
    if(!this.group.visible)return;
    this.eye.subVectors(camera.position,this.group.position);
    camera.getWorldDirection(this.direction);
    const slope=Math.tan(camera.getEffectiveFOV()*Math.PI/360)*Math.hypot(1,camera.aspect);
    if(this.lastSlope!==slope || this.eye.distanceToSquared(this.lastEye)>.014 || this.direction.dot(this.lastDirection)<.995){
      this.lastSlope=slope;
      const cone=Math.cos(Math.atan(slope)+.15);
      for(const bed of this.details)trimGrowth(bed,this.eye,this.direction,cone);
      this.lastEye.copy(this.eye);
      this.lastDirection.copy(this.direction);
    }
    if(hybrid && !this.splats){
      this.splats=mineralSplats(this.rock.geometry,this.underwater);
      this.group.add(this.splats);
    }
    if(this.splats)this.splats.visible=hybrid;
    const p=this.pose;
    for(let i=0;i<this.school.count;i++){
      const t=.24*time+i*.051+randomAt(i,6,6)*.53;
      const x=2.58+3.95*cos(t),z=.96*sin(t)+.28*sin(i*2.4);
      p.position.set(x,-2.8+.52*cos(i*4.3)+.42*cos(t*2+i*.13),z);
      p.rotation.set(.06*sin(t+i),Math.atan2(-3.95*sin(t),.96*cos(t)),0,'YXZ');
      p.scale.setScalar(.84+.52*randomAt(i,7,11));
      p.scale.y*=.68;
      p.updateMatrix();
      this.school.setMatrixAt(i,p.matrix);
    }
    this.school.instanceMatrix.needsUpdate=true;
    p.position.set(-4.42+.21*sin(time*.38),-5.13+.06*cos(time*.76),-1.53+.14*cos(time*.38));
    p.rotation.set(.02,-.16+.15*sin(time*.38),0,'YXZ');
    p.scale.setScalar(1.24);
    p.updateMatrix();
    this.grouper.setMatrixAt(0,p.matrix);
    this.grouper.instanceMatrix.needsUpdate=true;
  }
}
