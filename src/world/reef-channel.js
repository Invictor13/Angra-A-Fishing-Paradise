import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { bedHeight, randomAt } from './seabed-field.js';

const {sin,cos}=Math;
function ramp(x){
  const t=Math.max(0,Math.min(1,x));
  return t*t*(3-2*t);
}

export const channelAxis=x=>.57*sin(x*.57)-.22*sin(1.16*x);

// The mesh falls below the continuous seabed along each shore and outer edge.
export function reefChannel(originX,originZ,atlas){
  const points=[],colors=[],indices=[],uv=[];
  const nx=174,nz=124;
  for(let j=0;j<=nz;j++){
    for(let i=0;i<=nx;i++){
      const x=-4+20*(i+.33*(randomAt(i,j,18)-.5))/nx;
      const z=-8+16*(j+.33*(randomAt(i,j,19)-.5))/nz;
      const side=z-channelAxis(x);
      const d=Math.abs(side);
      const wave=.23*sin(x*2.1)+.13*cos(x*4.3);
      const rise=ramp((d-.65+wave)/(side>0?3.65:4.7));
      const edge=ramp((8-Math.abs(z))/2.9)*ramp((x+4)/3)*ramp((16-x)/4);
      const mounds=.47*sin(1.67*x+z)+.29*cos(2.7*z-x)+.18*sin(x*3.8+z*4.6);
      const rough=.09*sin(9*x+3*z)+.07*cos(13*z-5*x)+.12*(randomAt(i,j,66)-.5);
      const height=edge*(rise*(side>0?5.45:4.05)+Math.sqrt(rise)*(mounds+rough));
      const y=bedHeight(originX+x,originZ+z)+height-.16;
      points.push(x,y,z);
      uv.push(x/2.35,(z+Math.sign(side)*height*.45)/2.35);
      const light=(.59+.32*mounds+.9*rough)*(.55+.45*ramp(height));
      const turf=.5+.5*sin(3*x+2*z+3*mounds);
      colors.push(light*(.62+.32*turf),light*(.54-.31*turf),light*(.24+.09*turf));
      if(i && j){
        const k=j*(nx+1)+i;
        indices.push(k-nx-2,k-1,k,k-nx-2,k,k-nx-1);
      }
    }
  }
  // Resample the height and exposure channels; BA retain the fine pore texture.
  const {data,width}=atlas.image;
  for(let j=0;j<width;j++){
    const z=20*((j+.5)/width-.5);
    const v=(z+8)*nz/16;
    for(let i=0;i<width;i++){
      const x=6+20*((i+.5)/width-.5);
      const u=(x+4)*nx/20;
      const pixel=4*(i+j*width);
      let h=-16;
      if(v>=0 && v<nz){
        const k=3*(Math.floor(u)+Math.floor(v)*(nx+1))+1;
        const row=k+3*(nx+1);
        const a=u%1,b=v%1;
        h=(1-b)*((1-a)*points[k]+a*points[k+3])+b*((1-a)*points[row]+a*points[row+3]);
      }
      const d=Math.abs(z-channelAxis(x));
      data[pixel]=Math.round(255-66*ramp((d-.6)/1.2)*(1-ramp((d-2)/2)));
      data[pixel+1]=Math.round(255*Math.min(1,Math.max(0,(h+16)/12)));
    }
  }
  atlas.needsUpdate=true;
  const geo=new BufferGeometry();
  // Conservative local height for swimmers, including the jittered grid edges.
  geo.userData.clearance=(x,z)=>{
    const col=Math.round((x+4)*nx/20),row=Math.round((z+8)*nz/16);
    let h=bedHeight(originX+x,originZ+z);
    for(let j=Math.max(0,row-1);j<=Math.min(nz,row+1);j++)
      for(let i=Math.max(0,col-1);i<=Math.min(nx,col+1);i++)
        h=Math.max(h,points[3*(j*(nx+1)+i)+1]);
    return h;
  };
  geo.setAttribute('position',new Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh=new Mesh(geo,new MeshStandardMaterial({name:'Rocha_Recife',vertexColors:true,roughness:.87}));
  mesh.name='Colisao_Recife_Canal';
  const scene=new Group();
  // Depth first, then opaque colonies, then the exposed rock. Reuse the
  // same position buffer and transform so the depth pass has no seams.
  mesh.material.userData.bonfimReef=true;
  scene.renderOrder=-1;
  const depth=new Mesh(geo,new MeshBasicMaterial({colorWrite:false}));
  depth.name='Profundidade_Recife';
  const prepass=new Group();
  prepass.renderOrder=-3;
  prepass.add(depth);
  scene.add(mesh,prepass);
  return scene;
}
