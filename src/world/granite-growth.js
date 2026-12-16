import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { diameterPx, detailed, uploadInstances } from './screen-lod.js';
import { randomAt } from './seabed-field.js';

// Tapered ribbons with a raised midrib, alternating side shoots and curled edges.
export function frondTuft(red,far=false,flat=false) {
  const xyz=[],uv=[],colors=[],indices=[];
  const {sin,cos,PI}=Math;
  const ribbon=(root,angle,height,lean,width,phase,steps)=>{
    if(far)steps=Math.max(1,Math.round(steps*.36));
    const stride=flat?2:3;
    const first=xyz.length/3;
    for(let j=0;j<=steps;j++){
      const u=j/steps;
      const radius=height*(lean*u*u+.047*sin(7*u+phase)*u);
      const y=root.y+height*u*(1-.18*lean*u);
      const x=root.x+cos(angle)*radius, z=root.z+sin(angle)*radius;
      const spread=width*(.035+Math.pow(sin(PI*u),.72))*(1+.24*sin(19*u+phase));
      const twist=angle+1.24*sin(u*3.6+phase);
      for(let side=-1;side<=1;side+=flat?2:1){
        const curl=side===0 ? spread*.3 : spread*.28*sin(14*u+side+phase);
        xyz.push(x-side*spread*sin(twist),y+curl,z+side*spread*cos(twist));
        uv.push(side,u);
        const light=(.21+.79*u)*(flat?.985:side===0?1.14:.83);
        colors.push(light,light,light*.78);
      }
      if(j===steps)continue;
      for(let k=0;k<stride-1;k++){
        const a=first+j*stride+k;
        indices.push(a,a+stride,a+1,a+1,a+stride,a+stride+1);
      }
    }
  };
  for(let i=0;i<(red?6:5);i++){
    const angle=i*2.4, h=.47+.53*randomAt(i,76,1);
    const lean=.34+.66*randomAt(i,54,7);
    ribbon(new Vector3(),angle,h,lean,red? .031:.09,i,red?5:13);
    if(red)for(let k=1;k<=3;k++){
      const u=k*.22, r=h*(lean*u*u+.047*sin(7*u+i)*u);
      ribbon(new Vector3(cos(angle)*r,h*u*(1-.18*lean*u),sin(angle)*r),
        angle+(k%2?1:-1)*1.28,h*.38,1.14,.037,k+i,2);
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

// Reef roots never move. Cache both LOD bounds in reef coordinates once.
export function growthBounds(roots,mesh,distant){
  const full=mesh.geometry.boundingSphere;
  distant.geometry.computeBoundingSphere();
  const sphere=full.clone().union(distant.geometry.boundingSphere);
  return roots.map(([matrix])=>{
    const bound=sphere.clone().applyMatrix4(matrix);
    bound.radius+=.2;
    return bound;
  });
}

export function trimGrowth({mesh,roots,range,distant,near2=16,spheres,sectors,lod},eye,direction,cone,frustum,bounds,clip,pixels){
  let nearCount=0,farCount=0;
  let nearDirty=false,farDirty=false;
  const ids=frustum && sectors?.query(eye,range,frustum);
  const n=ids?ids.length:roots.length;
  for(let i=0;i<n;i++){
    const id=ids?ids[i]:i;
    const matrix=roots[id][0];
    const m=matrix.elements;
    const x=m[12]-eye.x,y=m[13]-eye.y,z=m[14]-eye.z;
    const d2=x*x+y*y+z*z;
    if(d2>=range*range)continue;
    if(frustum){
      if(!spheres){
        bounds.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix);
        bounds.radius+=.2;
      }
      if(!frustum.intersectsSphere(spheres?spheres[id]:bounds))continue;
    }else if(x*direction.x+y*direction.y+z*direction.z<cone*Math.sqrt(d2)-.8)continue;
    let far=distant && d2>near2;
    if(lod && pixels){
      const sphere=spheres[id];
      const size=diameterPx(sphere.center,sphere.radius-.2,clip,pixels);
      const high=d2<2.25 || detailed(size,lod.threshold,lod.high[id]);
      lod.high[id]=high?1:0;
      far=!high;
    }
    const batch=far?distant:mesh;
    const count=far?farCount++:nearCount++;
    const fading=d2>(range-1.5)**2;
    if(spheres){
      const slots=batch.growthSlots??=new Uint32Array(roots.length);
      if(!fading && count<batch.count && slots[count]===id+1)continue;
      slots[count]=fading?0:id+1;
    }
    if(far)farDirty=true;
    else nearDirty=true;
    batch.setMatrixAt(count,matrix);
    batch.setColorAt(count,roots[id][1]);
    if(fading){
      const scale=(range-Math.sqrt(d2))/1.5;
      const out=batch.instanceMatrix.array;
      for(let k=0;k<12;k++)out[16*count+k]*=scale;
    }
  }
  publish(mesh,nearCount,nearDirty);
  if(distant)publish(distant,farCount,farDirty);
}

function publish(mesh,count,dirty){
  mesh.count=count;
  mesh.visible=count>0;
  if(!dirty)return;
  for(const attribute of [mesh.instanceColor,mesh.instanceMatrix]){
    uploadInstances(attribute,count);
  }
}
