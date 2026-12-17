import source from '../../modelos/Ambientes/ilha-velha/3-Topografia/rio.json';
import {MathUtils} from 'three';

// The river runs west here. Straight cross sections keep the widened
// banks from folding over one another at the two bends.
function basin(u,v,h,r){
  const t=(u-200)/27;
  const edge=Math.max(0,1-t*t);
  const blend=MathUtils.smoothstep(edge,0,.6);
  const width=r+edge*(15+1.8*Math.sin(u*.51)+1.3*Math.sin(u*.27));
  return [v+edge*(2.5+1.7*Math.sin(u*.22)),h+(6-h)*blend,width,blend];
}

export const riverRows=source.map(row=>{
  const [u,v,nx,nz,h,r,s]=row;
  if(u<=173 || u>=227)return row;
  const [center,level,width,blend]=basin(u,v,h,r);
  return [u,center,nx*(1-blend),nz+(-1-nz)*blend,level,width,s];
});

export function carveLake(grid,stride){
  for(let u=174;u<227;u+=2){
    const i=source.findIndex(row=>row[0]<=u);
    const a=source[i-1],b=source[i],t=(u-a[0])/(b[0]-a[0]);
    const at=k=>a[k]+(b[k]-a[k])*t;
    const [center,h,width,blend]=basin(u,at(1),at(4),at(5));
    for(let v=168;v<=246;v+=2){
      const k=(v/2+80)*stride+u/2+70;
      const d=Math.abs(v-center)/width;
      const floor=h+Math.max(-3.6,(d-.91)*6.5)+.17*Math.sin(v*.73+u*.3);
      const weight=blend*(1-MathUtils.smoothstep(d,1.06,1.62));
      grid[k]+=Math.round((floor*100-grid[k])*weight);
    }
  }
}

export function riverChart({origin,forward:f}){
  return riverRows.map(([u,v,,,level,r])=>({
    x:origin.x+(v-46)*f.x-(u-429)*f.z,
    z:origin.z+(v-46)*f.z+(u-429)*f.x,level,r
  }));
}
