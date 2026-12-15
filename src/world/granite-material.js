import { DataTexture, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { randomAt } from './seabed-field.js';

// Periodic cell fields: fractured mineral grains, pits, lichen and broken seams.
// Generate once, then let the GPU filter the four channels together at distance.
export function graniteAtlas() {
  const size=512, data=new Uint8Array(size*size*4);
  const field=new Float32Array(size*size);
  for(let n=4,weight=.51;n<=256;n*=2,weight*=.62){
    const grid=Float32Array.from({length:n*n},(_,i)=>randomAt(i,n,235)-.5);
    for(let y=0;y<size;y++){
      const v=y*n/size, row=Math.floor(v), a=row*n,b=((row+1)%n)*n;
      const t=(v-row)**2*(3-2*(v-row));
      for(let x=0;x<size;x++){
        const u=x*n/size,i=Math.floor(u),j=(i+1)%n;
        const f=(u-i)**2*(3-2*(u-i));
        const p=grid[a+i]+f*(grid[a+j]-grid[a+i]);
        field[y*size+x]+=weight*(p+t*(grid[b+i]+f*(grid[b+j]-grid[b+i])-p));
      }
    }
  }
  const byte=x=>Math.max(0,Math.min(255,Math.round(x*255)));
  for(let k=0;k<field.length;k++){
    const x=k%size,y=Math.floor(k/size);
    const warp=field[k], grain=randomAt(x,y,115)-.5;
    for(const n of [8,96]){
      const u=x*n/size+warp*.85,v=y*n/size+field[(k+5243)%field.length]*.69;
      const a=Math.floor(u),b=Math.floor(v);
      let first=9,second=9,crystal=0;
      for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++){
        const id=(i&(n-1))+n*(j&(n-1));
        const dx=u-i-.12-.76*randomAt(id,n,101),dy=v-j-.12-.76*randomAt(id,n,102);
        const d=dx*dx+dy*dy;
        if(d<first){
          second=first;first=d;crystal=randomAt(id,n,103);
        }else if(d<second)second=d;
      }
      const edge=Math.sqrt(second)-Math.sqrt(first);
      if(n===8){
        data[4*k+2]=byte(.5+1.39*warp+.24*grain);
        data[4*k+3]=byte(Math.exp(-edge*31)*(.55+warp));
      }else{
        data[4*k]=byte(.5+(crystal-.5)*1.12+.44*grain);
        data[4*k+1]=byte(.53+.5*warp+.34*grain-.37*Math.exp(-edge*10)+.34*(crystal-.5));
      }
    }
  }
  const atlas=new DataTexture(data,size,size);
  atlas.wrapS=atlas.wrapT=RepeatWrapping;
  atlas.magFilter=LinearFilter;
  atlas.minFilter=LinearMipmapLinearFilter;
  atlas.generateMipmaps=true;
  atlas.anisotropy=4;
  atlas.needsUpdate=true;
  return atlas;
}

export const graniteLibrary=`
  uniform sampler2D graniteMap;
  vec4 stoneSample(vec3 p,vec3 weights){
    return texture2D(graniteMap,p.yz)*weights.x+
      texture2D(graniteMap,p.zx)*weights.y+texture2D(graniteMap,p.xy)*weights.z;
  }
`;

export const granitePigment=`
  vec3 gPos=waterWorld-vec3(34.,seaLevel,-35.);
  vec3 faceN=normalize(vNormal*mat3(viewMatrix));
  vec3 axes=faceN*faceN;
  axes*=axes;
  axes/=dot(axes,vec3(1.));
  vec4 rock=stoneSample(gPos*.72,axes);
  vec4 grit=stoneSample(gPos*2.36+vec3(.16,.72,.34),axes);
  vec4 dust=stoneSample(gPos*5.17,axes);
  float chips=rock.r+.68*(grit.r-.5)+.56*(dust.r-.5);
  float fleck=rock.b+.46*(grit.b-.5)+.25*(dust.b-.5);
  float vein=abs(sin(dot(gPos,vec3(1.27,2.48,.73))+rock.b*.64+.12*grit.b));
  float fracture=max(rock.a, (1.-smoothstep(.01,.065,vein))*smoothstep(.18,.66,rock.b));
  vec3 mineral=mix(vec3(.18,.19,.203),vec3(.88,.79,.68),smoothstep(.05,.91,chips));
  mineral+=vec3(.59,.51,.43)*smoothstep(.74,1.16,chips);
  mineral*=mix(vec3(.82,.91,1.05),vec3(1.23,.84,.54),smoothstep(.32,.88,fleck));
  float patchValue=sin(gPos.x*2.6+gPos.y*1.8)+cos(gPos.z*3.7-gPos.y*2.4)+.62*sin(gPos.x*6.5+gPos.z*4.4);
  float band=abs(gPos.y+3.36-.46*sin(gPos.x*1.66)-.13*cos(7.*gPos.x));
  float ledge=(1.-smoothstep(.23,.64,band))*smoothstep(-3.8,-3.3,gPos.z)
    *(1.-smoothstep(-1.,0.,gPos.z))*(1.-smoothstep(-2.5,-1.6,gPos.x));
  float matDensity=patchValue*.26+fleck+.18*faceN.y+ledge*.74;
  float coating=smoothstep(.51,.91,matDensity);
  vec3 algae=mix(vec3(.45,.063,.041),vec3(.31,.37,.061),smoothstep(.29,.81,grit.b+.4*faceN.y));
  algae*=.32+1.4*grit.g+.57*(dust.r-.5);
  vec3 rockColor=mix(mineral*(.72+.47*fleck),algae,coating);
  float crust=smoothstep(.78,.96,grit.b+.22*chips)*smoothstep(.38,.76,matDensity);
  rockColor=mix(rockColor,vec3(1.34,.73,.36)*(.4+grit.r),crust);
  diffuseColor.rgb=vColor.rgb*rockColor*(1.-.84*fracture);
  reefBump=.006*rock.g+.0014*grit.g-.011*fracture+.004*coating+.003*crust;
  contact*=.72+.22*rock.b-.2*coating;
`;
