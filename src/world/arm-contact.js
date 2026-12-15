import { DataTexture, RedFormat, LinearFilter, Ray } from 'three';
import { bedHeight } from './seabed-field.js';

const side=9, step=.14, cells=side*side;
const probe=new Ray();

// The rock trees use world matrices including sea level. Bed height is relative.
export function support(x,z,level,rocks){
  let floor=bedHeight(x,z);
  for(const rock of rocks){
    const {center,radius}=rock.sphere;
    if((x-center.x)**2+(z-center.z)**2>radius**2)continue;
    probe.origin.set(x,center.y+radius+.01,z);
    probe.direction.set(0,-1,0);
    probe.applyMatrix4(rock.inverse);
    const hit=rock.tree.rayIntersect(probe);
    if(hit)floor=Math.max(floor,hit.position.applyMatrix4(rock.matrix).y-level);
  }
  return floor;
}

export class ArmContact{
  constructor(){
    this.grid=new DataTexture(new Uint8Array(cells*8),side,side*8,RedFormat);
    this.grid.minFilter=this.grid.magFilter=LinearFilter;
    this.slots=[];
  }

  // One world-aligned patch per visible octopus. Turning in place reuses it.
  update(slot,key,x,z,level,time,relief){
    const last=this.slots[slot];
    if(last?.key===key && time>=last.time && time-last.time<.25 &&
       Math.hypot(x-last.x,z-last.z)<.018)return last.height;
    const rocks=[];
    for(const group of relief.chunks.values()){
      if(Math.abs(group.position.x+16-x)>22 || Math.abs(group.position.z+16-z)>22)continue;
      for(const rock of group.userData.rocks??[]){
        const {center,radius}=rock.sphere;
        if((x-center.x)**2+(z-center.z)**2<(radius+.8)**2)rocks.push(rock);
      }
    }
    const height=support(x,z,level,rocks);
    const data=this.grid.image.data;
    for(let j=0;j<side;j++)for(let i=0;i<side;i++){
      const floor=support(x+(i-4)*step,z+(j-4)*step,level,rocks);
      const offset=Math.max(-.16,Math.min(.16,floor-height));
      data[slot*cells+j*side+i]=128+Math.round(offset*790);
    }
    this.grid.needsUpdate=true;
    this.slots[slot]={key,x,z,height,time};
    return height;
  }
}

export const settleArms=`
  #ifdef USE_INSTANCING
    vec2 footprint=(mat3(instanceMatrix)*transformed).xz;
    vec2 cell=clamp(footprint/${step}+4.,0.,8.);
    vec2 sampleAt=(cell+vec2(.5,.5+float(gl_InstanceID)*9.))/vec2(9.,72.);
    float supportDelta=(texture2D(armFloor,sampleAt).r*255.-128.)/790.;
    float reachArm=smoothstep(.075,.22,length(footprint))*(1.-smoothstep(.11,.19,position.y));
    transformed.y+=reachArm*(supportDelta-.012);
  #endif
`;
