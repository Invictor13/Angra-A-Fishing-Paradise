import {DataTexture,RedFormat,LinearFilter,BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,Vector3,Color} from 'three';
import {bedHeight,randomAt,slopeSite} from './seabed-field.js';

// One static batch for benthic life. Every arm follows the collision triangles.
export function slopeLife(underwater){
  const positions=[],colors=[],indices=[];
  const {x,z}=slopeSite;
  const floor=(u,v,h=0)=>new Vector3(u,bedHeight(x+u,z+v)+h,v);
  // Local occlusion at 1.56 cm per texel, sampled in world XZ.
  const pixels=new Uint8Array(1024*1024);
  function shade(u,v,r,strength){
    const x=(u+8)*64-.5,z=(v+8)*64-.5,d=r*64;
    for(let j=Math.max(0,Math.floor(z-d));j<=Math.min(1023,z+d);j++){
      for(let i=Math.max(0,Math.floor(x-d));i<=Math.min(1023,x+d);i++){
        const w=Math.max(0,1-((i-x)**2+(j-z)**2)/(d*d));
        const k=j*1024+i;
        pixels[k]=Math.max(pixels[k],strength*255*w*w);
      }
    }
  }
  shade(-1.17,.48,.49,.77);
  shade(-2.6,.1,1.51,.94);
  shade(-2.1,-.86,1.23,.88);
  const tau=Math.PI*2;
  function strand(path,radius,color){
    const tint=new Color(color);
    const axis=path.at(-1).clone().sub(path[0]).normalize();
    const ref=Math.abs(axis.y)>.9?new Vector3(1,0,0):new Vector3(0,1,0);
    for(let i=0;i<path.length;i++){
      const dir=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize();
      const a=dir.clone().cross(ref).normalize(),b=dir.clone().cross(a);
      const r=radius*(1-.95*i/(path.length-1));
      const k=positions.length/3;
      for(let j=0;j<6;j++){
        const angle=tau*j/6;
        positions.push(...path[i].clone().addScaledVector(a,r*Math.cos(angle)).addScaledVector(b,r*Math.sin(angle)).toArray());
        const l=i%3===1?.65:1;
        colors.push(tint.r*l,tint.g*l,tint.b*l);
        if(i){
          const m=k+j,n=k+(j+1)%6;
          indices.push(m-6,n-6,m,n-6,n,m);
        }
      }
    }
  }
  function star(u,v,size){
    shade(u,v,.122*size,.9);
    strand([floor(u,v,-.012),floor(u,v,.038*size),floor(u,v,.052*size)],.068*size,0xaf7045);
    for(let j=0;j<5;j++){
      const path=[];
      for(let i=0;i<=20;i++){
        const t=i/20,a=j*tau/5+.33*Math.sin(t*5+j+u)+.14*t;
        path.push(floor(u+.38*size*t*Math.cos(a),v+.38*size*t*Math.sin(a),.013*size));
      }
      for(const p of path)shade(p.x+.008,p.z-.012,.048*size,.71);
      strand(path,.016*size,0xbaa683);
    }
  }
  function pen(u,v,h){
    shade(u,v,.19*h,.86);
    for(let i=1;i<=12;i++)shade(u+.009*i*h,v-.022*i*h,.102*h,.49-i*.029);
    const root=floor(u,v,-.024);
    const lean=.14+.26*Math.sin(u*8+v);
    const stem=t=>root.clone().add(new Vector3(lean*t*t*h,t*h,.03*t));
    strand([stem(0),stem(.45),stem(.82),stem(1)],.026*h,0xba8975);
    for(let i=0;i<22;i++)for(const sign of [-1,1]){
      const t=.26+.031*i,p=stem(t),r=h*.115*Math.sin((t-.19)*3.8);
      strand([p,p.clone().add(new Vector3(sign*r*.65,.027*h,.024*h)),
        p.clone().add(new Vector3(sign*r,.095*h,.044*h))],.013*h,i%2?0x936d7d:0xd6bcae);
    }
  }
  star(-.48,1.5,1);star(.67,2.1,.72);star(-1.72,2.34,.64);
  pen(-1.53,1.14,.67);pen(.93,.05,.48);pen(-2.16,1.12,.26);
  for(let i=0;i<78;i++){
    const u=randomAt(i,52,8)*26-13,v=randomAt(i,53,8)*26-13;
    if(Math.hypot(u,v)<3.6||u>4)continue;
    (i%3?pen:star)(u,v,.31+.54*randomAt(i,54,8));
  }
  const map=new DataTexture(pixels,1024,1024,RedFormat);
  map.magFilter=map.minFilter=LinearFilter;
  map.needsUpdate=true;
  underwater.slopeShade.value=map;
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.84});
  underwater.shade(material);
  const mesh=new Mesh(geometry,material);
  mesh.name='Ofiúros e penas-do-mar';
  return mesh;
}
