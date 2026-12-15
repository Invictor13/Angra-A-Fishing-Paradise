import {
  DataTexture, RedFormat, LinearFilter, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh,
  MeshStandardMaterial, Object3D
} from 'three';
import { bedHeight, meadowDensity, meadowSite, noise, randomAt } from './seabed-field.js';

// The first three leaves form the distant silhouette. Close blades fill the gaps.
export function ribbons(detail,bladeCount=3,steps=5){
  const xyz=[],colors=[],uv=[],indices=[];
  for(let i=detail?3:0;i<(detail?10:bladeCount);i++){
    const a=i*2.4;
    const curl=randomAt(i,29,6);
    const lean=.14+.32*randomAt(i,28,5);
    const h=.56+.47*randomAt(i,17,2);
    const width=(detail? .026:.046)*(.69+.58*randomAt(i,19,1));
    const first=xyz.length/3;
    for(let j=0;j<=steps;j++){
      const t=j/steps;
      const r=.046+lean*t*t+.053*t*Math.sin(t*(5+4*curl)+i);
      const theta=a+(.58+curl)*Math.sin(3*t+i)+t*t*(curl-.5)*2;
      const w=width*(1-.33*t)*(j===steps? .09+.44*curl:1);
      for(const side of [-1,1]){
        xyz.push(Math.cos(a)*r+side*w*Math.sin(theta),
          t*h-.025-lean*curl*t**4*.54+(j===steps?side*.019:0),Math.sin(a)*r-side*w*Math.cos(theta));
        const light=.045+.83*t**1.2;
        colors.push(light*(.65+.57*t),light,light*(.85-.35*t));
        uv.push(side,t);
      }
      const k=first+2*j;
      if(j)indices.push(k-2,k,k+1,k-2,k+1,k-1);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class Meadow {
  constructor(parent,underwater){
    this.group=new Group();
    this.group.name='Pradaria da Bonfim';
    this.group.position.y=underwater.ocean.seaLevel;
    this.group.visible=false;
    parent.add(this.group);
    this.underwater=underwater;
    this.tiles=[];
    // 8 cm texels. Accumulate a soft footprint at each actual root.
    const ao=new DataTexture(new Uint8Array(400*576),400,576,RedFormat);
    ao.magFilter=ao.minFilter=LinearFilter;
    ao.needsUpdate=true;
    underwater.rootShade={value:ao};
  }

  grow(){
    const mat=new MeshStandardMaterial({name:'Alga_Bonfim',vertexColors:true,side:DoubleSide,roughness:.55});
    mat.userData.meadow=true;
    this.underwater.shade(mat);
    const layers=[ribbons(false,3,4),ribbons(true,10,6)];
    for(const [index,geometry] of layers.entries()){
      const layer=new Float32Array(geometry.attributes.position.count).fill(index);
      geometry.setAttribute('leafLayer',new Float32BufferAttribute(layer,1));
    }
    const pose=new Object3D(),tint=new Color();
    for(let x0=-52;x0< -20;x0+=3)for(let z0=33;z0<76;z0+=3){
      const roots=[];
      for(let i=0;i<169;i++){
        const rand=k=>randomAt(x0,z0,12300+i*8+k);
        const x=x0+(i%13+rand(0))*3/13,z=z0+(Math.floor(i/13)+rand(1))*3/13;
        const density=meadowDensity(x,z);
        if(rand(2)>=density)continue;
        const h=bedHeight(x,z);
        if(h< -5.75)continue;
        const patch=noise(x*.32,z*.32,27);
        const size=(.31+.78*patch+.34*rand(3))*(.48+.6*density);
        const data=this.underwater.rootShade.value.image.data;
        const u=(x+52)*12.5-.5,v=(z-32)*12.5-.5;
        for(let row=Math.floor(v)-4;row<=v+4;row++)for(let col=Math.floor(u)-4;col<=u+4;col++){
          if(col<0||col>=400||row<0||row>=576)continue;
          const k=row*400+col;
          data[k]=Math.min(255,data[k]+170*size*Math.exp(-.26*((col-u)**2+(row-v)**2)));
        }
        pose.position.set(x,h-.04,z);
        pose.rotation.y=rand(4)*Math.PI*2;
        pose.scale.set(.62+.42*rand(6),size,.64+.4*rand(5));
        pose.updateMatrix();
        const color=tint.setHSL(.177+.115*patch+.048*(rand(5)-.5),.57+.29*rand(6),.105+.095*patch+.106*rand(7));
        roots.push([pose.matrix.clone(),color.clone()]);
      }
      if(!roots.length)continue;
      const meshes=layers.map((geo,j)=>{
        const mesh=new InstancedMesh(geo,mat,roots.length);
        mesh.name=j?'Folhas próximas':'Pradaria';
        roots.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
        mesh.computeBoundingSphere();
        mesh.boundingSphere.radius+=.7;
        this.group.add(mesh);
        return mesh;
      });
      this.tiles.push({x:x0+1.5,z:z0+1.5,meshes});
    }
    this.underwater.rootShade.value.needsUpdate=true;
  }

  update(camera){
    const {x,z}=camera.position;
    this.group.visible=this.underwater.ocean.uniforms.immersed.value>.3 &&
      Math.hypot(x-meadowSite.x,z-meadowSite.z)<48;
    if(!this.group.visible)return;
    if(!this.tiles.length)this.grow();
    for(const tile of this.tiles){
      const d=Math.hypot(x-tile.x,z-tile.z);
      tile.meshes[0].visible=d<26;
      // Detail has already faded at 6.8 m, plus the half diagonal of a tile.
      tile.meshes[1].visible=d<9;
    }
  }
}

