import {BufferGeometry,Float32BufferAttribute,MeshStandardMaterial,Mesh,Group,
  IcosahedronGeometry,InstancedMesh,Object3D,DoubleSide,Color,Vector3,Raycaster} from 'three';
import {CollisionTree} from './collision-tree.js';
import {noise,randomAt,gorgeSite} from './seabed-field.js';
import {seaFan,sponge} from './reef-garden.js';

const ramp=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};

// Sweep both faces from below the bed, over the crest and down the outer slope.
// The inner face folds back on itself to form a swimmable recess.
function granite(){
  const xyz=[],colors=[],indices=[];
  const stride=113;
  for(const side of [-1,1]){
    const base=xyz.length/3;
    for(let j=0;j<=144;j++){
      const z=(j-72)*(15.36/72);
      const spur=noise(z*.36,side,875);
      const cap=side===1?-1.9-3.1*spur:-3.1-6.4*spur;
      const end=ramp(Math.abs(z),11.4,15.36);
      for(let i=0;i<stride;i++){
        const t=Math.min(1,i/84),back=Math.max(0,(i-84)/28);
        const y=-39+(39+cap)*(t-back**1.7);
        const joint=z+.078*y+.32*Math.sin(y*.44);
        const fracture=noise(joint*1.7,y*1.3,807)-.5;
        const block=noise(joint*.66,Math.floor(y*.75)*.47,891);
        // Steep joints run across the shallower bedding planes.
        const split=Math.abs(noise(joint*.51,y*.072,847)-.52);
        const seam=1-ramp(split,.014,.089);
        const shelf=noise(joint*.21,(y+.32*z)*.94,826);
        const shoulder=1-ramp(Math.abs(z+1.4*Math.sin(y*.18)-1.3),.58,2.35);
        const spurWidth=side===1?3.65+1.12*spur:4.54+3.6*spur-1.54*shoulder;
        const hollow=side===1?3.37*(1-ramp(Math.abs(z-3.3),1.1,3.3))*
          (1-ramp(Math.abs(y+9.2),.82,2.16)):0;
        const face=spurWidth+.52*Math.sin(joint*1.43)+.94*(block-.5)+fracture*.63
          +.88*(1-t)+hollow;
        const relief=Math.max(side===1?2.93:3.94,face+.62*seam+.67*(shelf-.5)+.32*fracture);
        const x=side*(relief+(14.8-relief)*back+.8*ramp(t,.93,1));
        xyz.push(x,y+(fracture*.43-.32*block)-end*(y+39),z+.14*fracture);
        const c=(.58+.56*block+.25*fracture)*(1-.26*hollow)*(1-.62*seam)*(.76+.36*shelf);
        colors.push(c,c*.96,c*.91);
        if(j&&i){
          const a=base+j*stride+i;
          const tri=[a-stride-1,a-1,a,a-stride-1,a,a-stride];
          indices.push(...(side===1?tri:tri.reverse()));
        }
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function buildGorge(underwater){
  const group=new Group();
  group.name=gorgeSite.name;
  const rock=new MeshStandardMaterial({name:'Rocha_Desfiladeiro',vertexColors:true,roughness:.78});
  underwater.shade(rock);
  const wall=new Mesh(granite(),rock);
  group.add(wall);
  const tree=new CollisionTree().fromGraphNode(wall);
  const probe=new Raycaster(),pose=new Object3D();
  for(const fan of [true,false]){
    const name=fan?'Gorgonia_Bonfim':'Coral_Esponja';
    const geo=fan?seaFan(1):sponge();
    const mat=new MeshStandardMaterial({name,vertexColors:true,side:DoubleSide,roughness:.78});
    underwater.shade(mat);
    const batch=new InstancedMesh(geo,mat,fan?18:144);
    batch.count=0;
    batch.name=name;
    for(let i=0;i<batch.instanceMatrix.count;i++){
      const rand=k=>randomAt(i,k,844);
      const cluster=fan?i:Math.floor(i/3);
      const side=cluster%4===3?-1:1;
      const z=fan?(i<3?5.54-i*1.28:rand(0)*21-10):
        (cluster<3?6.14-cluster*1.62:randomAt(cluster,0,133)*21-10)+.16*(i%3-1);
      const y=fan?(i<3?-9.63+.41*i:-5-rand(2)*13):
        (cluster<3?-10.14+.64*cluster:-5-randomAt(cluster,2,133)*12)+.19*(rand(2)-.5);
      probe.set(new Vector3(0,y,z),new Vector3(side,0,0));
      const hit=probe.intersectObject(wall,false)[0];
      if(!hit)continue;
      pose.position.copy(hit.point);
      pose.position.x+=side*.018;
      pose.rotation.set(.22*(rand(1)-.5),fan?-.48+.45*rand(4):.74*(rand(4)-.5),side*(.55+.79*rand(3)));
      const size=fan?.78+.62*rand(5):.15+.26*rand(5);
      pose.scale.set(size*(fan?1:1.54),size,size*(fan?1:1.4));
      pose.updateMatrix();
      batch.setMatrixAt(batch.count,pose.matrix);
      batch.setColorAt(batch.count++,new Color(fan?(i%2?0xc688bd:0xb381bc):(i%2?0xeb6f25:0xf6973c)));
    }
    group.add(batch);
  }
  // Small encrusting colonies follow the actual slopes of the exposed ledges.
  const crust=new MeshStandardMaterial({roughness:.92});
  underwater.shade(crust);
  const patches=new InstancedMesh(new IcosahedronGeometry(1,1),crust,1800);
  patches.name='Incrustações do desfiladeiro';
  patches.count=0;
  const up=new Vector3(0,1,0);
  for(let i=0;i<150;i++){
    const side=i%4===3?-1:1;
    const y=-5.1-10*randomAt(i,1,529),z=19*randomAt(i,2,529)-10;
    probe.set(new Vector3(0,y,z),new Vector3(side,0,0));
    const hit=probe.intersectObject(wall,false)[0];
    if(!hit)continue;
    const tri=hit.face,attr=wall.geometry.attributes.position;
    const a=new Vector3().fromBufferAttribute(attr,tri.a);
    const b=new Vector3().fromBufferAttribute(attr,tri.b).sub(a);
    const c=new Vector3().fromBufferAttribute(attr,tri.c).sub(a);
    pose.quaternion.setFromUnitVectors(up,tri.normal);
    for(let j=0;j<12;j++){
      const r=Math.sqrt(randomAt(i,j,511)),t=randomAt(i,j,512);
      pose.position.copy(a).addScaledVector(b,r*t).addScaledVector(c,r*(1-t));
      const scale=.016+.067*randomAt(i,j,513);
      pose.scale.set(scale,scale*.54,scale*.79);
      pose.updateMatrix();
      patches.setMatrixAt(patches.count,pose.matrix);
      patches.setColorAt(patches.count++,new Color([0xbd7431,0x93523a,0xba9871,0x847154][i%4]).multiplyScalar(.52+.64*t));
    }
  }
  group.add(patches);
  return {group,tree,sphere:wall.geometry.boundingSphere};
}
