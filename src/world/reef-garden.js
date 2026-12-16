import { diameterPx, detailed, uploadInstances } from './screen-lod.js';
import { GrowthSectors } from './growth-sectors.js';
import { photoFish, reefFish } from './reef-fish.js';
import { ReefResponse } from './reef-response.js';
import {
  BufferGeometry, Color, DoubleSide, FrontSide, Float32BufferAttribute, Group, InstancedMesh, Frustum, Matrix4, Sphere,
  LatheGeometry, MeshStandardMaterial, Object3D, SphereGeometry, Vector2, Vector3
} from 'three';
import { channelAxis } from './reef-channel.js';
import { bedHeight, randomAt } from './seabed-field.js';
import { frondTuft, growthBounds, trimGrowth } from './granite-growth.js';

const {sin,cos,PI}=Math;
const up=new Vector3(0,1,0);

// Rounded stems split into fine, swept ribbons at the outer edge of the fan.
export function seaFan(form=0,far=false){
  const ends=[];
  const xyz=[],colors=[],index=[];
  function branch(x,y,z,angle,length,width,depth,seed){
    const first=xyz.length/3;
    const sides=far?2:depth>=3?5:2;
    const steps=far?(depth<=2?1:2):depth>=3?4:3;
    for(let j=0;j<=steps;j++){
      const t=j/steps, radius=width*(1-.42*t)*(.96+.1*cos(seed+j));
      const a=angle+.32*sin(seed+t*5);
      if(j){
        // Straighten only the finest distant twigs, keeping both endpoints.
        const n=steps===1?2:1;
        for(let k=0;k<n;k++){
          const u=t-k*.5, angleAt=angle+.32*sin(seed+u*5);
          x+=sin(angleAt)*length/(steps*n);
          y+=cos(angleAt)*length/(steps*n);
          z+=.14*length*sin(seed+u*3);
        }
      }
      for(let m=0;m<sides;m++){
        const theta=2*PI*m/sides;
        const dx=cos(theta)*radius;
        xyz.push(x+dx*cos(a),y-dx*sin(a),z+radius*sin(theta));
        const light=(.24+.17*(5-depth+t))*(.94+.16*sin(seed+j*2));
        colors.push(light*1.39,light*1.14,light*1.25);
        if(!j || (sides===2 && m===1))continue;
        const k=first+j*sides+m,next=first+j*sides+(m+1)%sides;
        index.push(k-sides,k,next,k-sides,next,next-sides);
      }
    }
    if(!depth){
      ends.push(new Vector3(x,y,z));
      return;
    }
    for(const d of [-1,1]){
      const turn=.18+.49*randomAt(seed,d,3+form);
      branch(x,y,z,angle*(.68+.055*form)+d*turn+.15*sin(seed),length*(.67+.18*randomAt(seed,d,8)),width*.69,depth-1,seed*3+d);
    }
  }
  for(let i=-2;i<=2;i++){
    const seed=13+i+form*17;
    branch(0,0,0,i*(.46+.04*form)+.13*sin(seed),.24+.07*randomAt(seed,7,5),.014,5,seed);
  }
  // Thin links between adjacent tips form the porous web of a sea fan.
  for(let i=0;!far && i<ends.length;i++){
    const p=ends[i];
    let nearest=null,best=.098**2;
    for(let j=i+1;j<ends.length;j++){
      const d=p.distanceToSquared(ends[j]);
      if(d>.022**2 && d<best){nearest=ends[j];best=d;}
    }
    if(!nearest)continue;
    const k=xyz.length/3;
    const dx=nearest.x-p.x,dy=nearest.y-p.y;
    const w=.00155/Math.sqrt(best);
    for(let j=0;j<3;j++){
      const t=j*.5,bend=j===1? .14*sin(i):0;
      for(const side of [-1,1]){
        xyz.push(p.x+dx*t-dy*(bend+side*w),p.y+dy*t+dx*(bend+side*w),p.z+(nearest.z-p.z)*t);
        colors.push(1.42,1.12,1.36);
      }
    }
    index.push(k,k+2,k+1,k+1,k+2,k+3,k+2,k+4,k+3,k+3,k+4,k+5);
  }
  // Small side shoots break up the outlines between the major forks.
  for(let k=0,n=xyz.length;!far && k<n;k+=36){
    if(colors[k]<.82)continue;
    const i=xyz.length/3, x=xyz[k],y=xyz[k+1],z=xyz[k+2];
    const sign=sin(k)>0?1:-1;
    xyz.push(x,y,z,x+.003,y+.002,z,x+.025*sign,y+.023,z+.013*sin(k));
    colors.push(1,.8,.9,1,.8,.9,1.85,1.4,1.76);
    index.push(i,i+1,i+2);
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function mound(detail){
  const geo=new SphereGeometry(1,detail,Math.floor(detail*.67));
  const p=geo.attributes.position;
  const colors=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const wave=sin(x*7+z*3)*cos(y*6-z*7)+.45*cos(x*12-y*11);
    const r=1+.093*wave;
    p.setXYZ(i,x*r*1.14,y*r,z*r);
    const a=(.24+.78*Math.max(0,y+.2))*(1+.17*wave);
    colors.push(a,a,a);
  }
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

export function sponge(segments=14){
  const geo=new LatheGeometry([[.17,-.1],[.21,.35],[.16,.84],[.18,1],[.12,.97],[.1,.5],[0,.4]]
    .map(([x,y])=>new Vector2(x,y)),segments);
  const colors=[],p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const v=[.19,.68,.94,1.45,.58,.055,.01][i%7];
    colors.push(v,v,v);
    p.setX(i,p.getX(i)+.14*p.getY(i)**2);
  }
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

export class ReefGarden {
  constructor(reference,underwater,limited=false){
    this.limited=limited;
    const group=this.group=new Group();
    reference.add(group);
    group.name='Jardim da Bonfim';
    group.renderOrder=-2;
    const pose=this.pose=new Object3D();
    this.target=new Vector3();
    const beds=[
      ['Gorgonia_Bonfim',seaFan(),[0x995c88,0x8c5a81,0xb77586]],
      ['Coral_Cerebro',mound(25),[0xeab44c,0xc5893e,0xb7a263]],
      ['Coral_Esponja',sponge(),[0xcb642a,0xec943b,0xbb482b]],
      ['Alga_Bonfim',frondTuft(false),[0x96923f,0xb49137,0x746929]],
      ['Alga_Bonfim',frondTuft(true),[0xad4552,0x852944,0xa25432]],
      ['Coral_Lobado',mound(10),[0xc4ab7a,0x998955,0x95824d,0xbd8c74]]
    ].map(([name,geo,palette])=>({name,geo,palette,roots:[]}));
    const fansByForm=[beds[0],...[1,2].map(form=>({...beds[0],geo:seaFan(form),roots:[]}))];
    beds.push(...fansByForm.slice(1));
    const p=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3(),normal=new Vector3();
    const occupied=new Set();
    // Anchor large fans on the illuminated right shoulder, clear of the fairway.
    const fans=[[2.9,2.45],[4.7,3.4],[7,2.8],[9.5,-3.4]];
    const anchors=fans.map(()=>({distance:Infinity}));

    const rock=reference.children.find(child=>child.name.startsWith('Colisao_Recife'));
    rock.updateMatrix();
    const {index,attributes:{position}}=rock.geometry;
    for(let i=0;i<18500;i++){
      const rand=n=>randomAt(i,n,413);
      const tri=3*Math.floor(rand(1)*(index?.count??position.count)/3);
      const vertex=(v,j)=>v.fromBufferAttribute(position,index?index.getX(tri+j):tri+j).applyMatrix4(rock.matrix);
      vertex(a,0);vertex(b,1).sub(a);vertex(c,2).sub(a);
      normal.crossVectors(b,c).normalize();
      if(normal.y<.08)continue;
      const u=Math.sqrt(rand(2)),v=rand(3);
      p.copy(a).addScaledVector(b,u*v).addScaledVector(c,u*(1-v));
      if(p.y<bedHeight(38+p.x,-15+p.z)+.025 || Math.abs(p.z-channelAxis(p.x))<.97)continue;
      for(let f=0;f<fans.length;f++){
        const d=(p.x-fans[f][0])**2+(p.z-fans[f][1])**2;
        if(d<anchors[f].distance)anchors[f]={distance:d,root:p.clone()};
      }
      const cell=[p.x,p.y,p.z].map(n=>Math.floor(n*3.2)).join(',');
      if(occupied.has(cell))continue;
      occupied.add(cell);
      const patch=sin(p.x*2.2+p.z*.9)+cos(p.z*2.9-p.y)+.5*sin(p.x*5.1);
      const r=rand(4);
      const kind=r<.019?0:r<.061?1:r<.117?2:r<.34?5:patch>.52?3:4;
      const bed=kind===0?fansByForm[Math.floor(rand(38)*3)]:beds[kind];
      const scale=[.86,.34,.35,.56,.32,.129][kind]*(.65+rand(5));
      normal.lerp(up,kind===0? .75:.32).normalize();
      for(let k=0;k<(kind===2?3:kind===5?5:1);k++){
        pose.position.copy(p).addScaledVector(normal,kind===2?-.066:-.035);
        pose.quaternion.setFromUnitVectors(up,normal);
        pose.rotateY(kind===0?-1.25+1.2*(rand(6)-.5):rand(6)*6.28+k*2.4);
        if(k){
          pose.translateX((kind===5? .83:.22)*scale);
          pose.rotateZ(-.32);
        }
        pose.scale.setScalar(scale*(k? .52+.43*rand(9+k):1));
        if(kind===1)pose.scale.y*=.71;
        pose.updateMatrix();
        bed.roots.push([pose.matrix.clone(),new Color(bed.palette[Math.floor(rand(7)*bed.palette.length)])]);
      }
    }
    anchors.forEach(({root},i)=>{
      if(!root)return;
      pose.position.copy(root);
      pose.position.y-=.08;
      pose.rotation.set(-.36,-1.2+.2*sin(i),.1*cos(i));
      pose.scale.setScalar(1.56);
      pose.updateMatrix();
      fansByForm[i%3].roots.push([pose.matrix.clone(),new Color(0xc07ea6)]);
    });
    this.eye=new Vector3();
    this.direction=new Vector3();
    this.frustum=new Frustum();
    this.clip=new Matrix4();
    this.previousEye=new Vector3(Infinity,Infinity,Infinity);
    this.previousClip=new Matrix4();
    this.bounds=new Sphere();
    this.beds=[];
    const reduced=[seaFan(0,true),mound(11),sponge(7),frondTuft(false,true,true),
      frondTuft(true,true,true),mound(7),seaFan(1,true),seaFan(2,true)];
    for(const [i,{name,geo,roots}] of beds.entries()){
      const mat=new MeshStandardMaterial({name,vertexColors:!!geo.attributes.color,side:i===1||i===5?FrontSide:DoubleSide,roughness:.79});
      mat.userData.bonfimReef=true;
      underwater.shade(mat);
      const mesh=new InstancedMesh(geo,mat,roots.length);
      mesh.name=name;
      mesh.frustumCulled=false;
      mesh.visible=false;
      const range=name==='Alga_Bonfim'?8:name==='Coral_Lobado'?7:13;
      const distant=new InstancedMesh(reduced[i],mat,roots.length);
      distant.name=name+'_LOD';
      distant.frustumCulled=false;
      distant.visible=false;
      // Set instance colours before background shader compilation.
      mesh.setColorAt(0,roots[0][1]);
      distant.setColorAt(0,roots[0][1]);
      geo.computeBoundingSphere();
      const spheres=growthBounds(roots,mesh,distant);
      const sectors=new GrowthSectors(roots,spheres);
      const threshold=[585,235,135,270,210,99,585,585][i];
      const lod={threshold,high:new Uint8Array(roots.length)};
      this.beds.push({mesh,roots,spheres,sectors,lod,range:limited?range*.82:range,distant,near2:limited?6.25:16});
      group.add(mesh,distant);
      mesh.renderOrder=-1;
    }
    this.schools=['Fauna_Listrada','Fauna_Dourada','Fauna_Azul','Fauna_Xareu','Fauna_Corcoroca','Fauna_Caranha','Fauna_GaroupaPintada'].map((name,j)=>{
      const {geometry,material}=photoFish(underwater,j,name);
      const fish=new InstancedMesh(geometry,material,[14,22,19,8,13,4,3][j]);
      for(let i=0;i<fish.count;i++){
        const tone=.61+.42*randomAt(i,j,63);
        const warmth=.32*(randomAt(i,j,64)-.5);
        fish.setColorAt(i,new Color(tone*(1+warmth),tone*(.88+.16*randomAt(i,j,65)),tone*(1-warmth)));
      }
      fish.name=name;
      const distant=new InstancedMesh(reefFish(j,true),material,fish.count);
      distant.name=name+'_LOD';
      distant.visible=false;
      distant.frustumCulled=false;
      distant.setColorAt(0,new Color());
      geometry.computeBoundingSphere();
      fish.detail={distant,medium:distant.geometry,small:reefFish(j,'small'),colors:fish.instanceColor.array.slice(),near:new Uint8Array(fish.count)};
      group.add(distant);
      fish.frustumCulled=false;
      group.add(fish);
      return fish;
    });
    this.response=new ReefResponse(rock,this.beds,this.schools);
  }

  fishPose(i,j,time){
    const pose=this.pose;
    const phase=randomAt(i,j,11)*2*PI;
    const t=time*[.24,.29,.34,.32,.235,.18,.14][j]+j*2.1+.6+i*.062+.084*sin(time*.74+phase);
    const x=7.4+2.9*cos(t)+1.4*(randomAt(i,j,1)-.5);
    const z=channelAxis(x)-.52+1.05*sin(t)+(j===0 && i===0?-.36*sin(t):1.12*(randomAt(i,j,2)-.5));
    const y=[-7.95,-7.52,-7.09,-6.57,-8.34,-7.8,-8.54][j]+.21*sin(2*t+i)+.059*sin(time*1.34+phase)+.65*(randomAt(i,j,3)-.5);
    pose.position.set(x,Math.max(y,this.response.floor(x,z)+.23),z);
    pose.rotation.set(-.105*cos(2*t+i),Math.atan2(-2.9*sin(t),1.05*cos(t)-2.9*sin(t)*(.325*cos(.57*x)-.255*cos(1.16*x))),.09*sin(t*2+i*.15),'YXZ');
    const size=[.98,.73,.61,1.08,.78,1.24,1.06][j]*(.71+.63*randomAt(i,j,4));
    pose.scale.set(size*(.9+.22*randomAt(i,j,5)),size*(.87+.26*randomAt(i,j,6)),size);
  }

  follow(camera,time,species=0){
    this.fishPose(0,species,time);
    const target=this.target.copy(this.pose.position).add(this.group.parent.position);
    const yaw=this.pose.rotation.y;
    const distance=[.73,.62,.56,.89,.7,1.04,.91][species];
    camera.position.set(-distance*cos(yaw)+.16*sin(yaw),.055,distance*sin(yaw)+.16*cos(yaw)).add(target);
    camera.lookAt(target);
  }

  approach(camera,elapsed){
    const phase=elapsed%18;
    const blend=Math.min(1,phase/6,Math.max(0,(12-phase)/4));
    const x=6.6*blend*blend*(3-2*blend);
    camera.position.set(x,-7.95,channelAxis(x)).add(this.group.parent.position);
    camera.lookAt(camera.position.x+4,-8.65,this.group.parent.position.z);
  }

  update(camera,time,diving=false,height=1080){
    const group=this.group;
    group.visible=group.parent.visible && Math.hypot(camera.position.x-44,camera.position.z+15)<29;
    if(!group.visible){this.response.active=false;this.response.lastTime=null;return;}
    const pose=this.pose;
    const eye=group.parent.worldToLocal(this.eye.copy(camera.position));
    camera.getWorldDirection(this.direction);
    const slope=Math.tan(camera.getEffectiveFOV()*Math.PI/360)*Math.hypot(1,camera.aspect);
    const cone=Math.cos(Math.atan(slope)+.16);
    camera.updateMatrixWorld();
    this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(group.parent.matrixWorld);
    this.frustum.setFromProjectionMatrix(this.clip);
    const pixels=height*camera.projectionMatrix.elements[5];
    // Only repack static colonies when the camera actually moves.
    if(this.previousPixels!==pixels||!this.previousClip.equals(this.clip)||!this.previousEye.equals(eye)){
      this.previousPixels=pixels;
      this.previousClip.copy(this.clip);
      this.previousEye.copy(eye);
      for(const bed of this.beds)trimGrowth(bed,eye,this.direction,cone,this.frustum,this.bounds,this.clip,pixels);
    }
    this.response.begin(time,eye,diving);
    this.schools.forEach((school,j)=>{
      const {distant,colors,near,medium,small}=school.detail;
      let largest=0;
      school.count=distant.count=0;
      for(let i=0;i<near.length;i++){
        this.fishPose(i,j,time);
        this.response.move(pose,j,i);
        pose.updateMatrix();
        this.bounds.copy(school.geometry.boundingSphere).applyMatrix4(pose.matrix);
        this.bounds.radius+=.14;
        if(!this.frustum.intersectsSphere(this.bounds))continue;
        const size=diameterPx(this.bounds.center,this.bounds.radius-.14,this.clip,pixels);
        near[i]=pose.position.distanceToSquared(eye)<2.25 || detailed(size,205,near[i])?1:0;
        if(!near[i])largest=Math.max(largest,size);
        const batch=near[i]?school:distant;
        const n=batch.count++;
        batch.setMatrixAt(n,pose.matrix);
        for(let k=0;k<3;k++)batch.instanceColor.array[n*3+k]=colors[i*3+k];
      }
      // A common mesh for the whole distant batch preserves two draws
      // (body and fins). The largest visible member determines its tier.
      distant.geometry=detailed(largest,72,distant.geometry===medium)?medium:small;
      for(const batch of [school,distant]){
        batch.visible=batch.count>0;
        if(batch.visible){
          uploadInstances(batch.instanceMatrix,batch.count);
          uploadInstances(batch.instanceColor,batch.count);
        }
      }
    });
  }
}

