import {Color, Float32BufferAttribute, Vector3} from 'three';
import {biomeValue,biomes,randomAt,bedVertex,installCoast} from './seabed-field.js';

const colors=biomes.map(b=>new Color(b.color));
const tint=new Color(), dry=new Color('#eed4a2'), wet=new Color('#ae8555');
export function sedimentColor(x,z,y,norm,hollow){
  const region=biomeValue(x,z);
  if(region<.51)tint.copy(colors[0]).lerp(colors[1],Math.min(1,Math.max(0,(region-.38)/.13)));
  else tint.copy(colors[1]).lerp(colors[2],Math.min(1,(region-.51)/.17));
  tint.lerp(colors[0],Math.max(0,1-Math.hypot(x,z)/22)*.58);
  tint.lerp(colors[2],Math.min(.82,(norm-2)*.9+Math.max(0,-y-12)*.016));
  if(y>-1.2)tint.lerp(wet,Math.min(1,(y+1.2)/1.2)).lerp(dry,Math.min(1,Math.max(0,(y-.015)*5.4)));
  return tint.multiplyScalar((.86+.23*randomAt(x,z,9))/(1+.54*hollow));
}

export function connectBeach(model){
  const beach=model.getObjectByName('Ilha_Costao_Continuo_Areia');
  const g=beach.geometry, pos=g.attributes.position;
  const grid=new Float32Array(41*73).fill(NaN);
  const p=new Vector3(), inv=beach.matrixWorld.clone().invert();
  const palette=[],normals=[];
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i).applyMatrix4(beach.matrixWorld);
    const x=Math.round(p.x),z=Math.round(p.z);
    const edge=Math.min(20-Math.abs(x),z+40,32-z);
    if(edge<0 || Math.hypot(x-p.x,z-p.z)>.001)throw Error('Grade da praia fora de alinhamento');
    // Snap the perimeter to the live generator, including changes to deep relief.
    const y=edge===0?bedVertex(x,z):p.y;
    grid[(z+40)*41+x+20]=y;
    p.set(x,y,z).applyMatrix4(inv);
    pos.setXYZ(i,p.x,p.y,p.z);
  }
  if(grid.some(Number.isNaN))throw Error('Grade incompleta da Bonfim');
  installCoast(grid);
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i).applyMatrix4(beach.matrixWorld);
    const x=Math.round(p.x),z=Math.round(p.z),y=bedVertex(x,z);
    const l=bedVertex(x-1,z),r=bedVertex(x+1,z),a=bedVertex(x,z-1),b=bedVertex(x,z+1);
    const n=Math.hypot(l-r,2,a-b);
    const color=sedimentColor(x,z,y,n,Math.max(0,l+r+a+b-4*y));
    palette.push(color.r,color.g,color.b);
    p.set(l-r,2,a-b).transformDirection(inv);
    normals.push(p.x,p.y,p.z);
  }
  g.setAttribute('color',new Float32BufferAttribute(palette,3));
  g.setAttribute('normal',new Float32BufferAttribute(normals,3));
  beach.material.vertexColors=true;
  beach.material.color.set(0xffffff);
  beach.material.name='Sedimento costeiro';
}
