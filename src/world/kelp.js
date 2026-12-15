import { Float32BufferAttribute } from 'three';

// tools/exploracao.py emits 8 stem vertices and 8 rows of 3 per blade.
export function mapKelp(geometry){
  if(geometry.hasAttribute('blade'))return;
  const count=geometry.attributes.position.count;
  const position=geometry.attributes.position;
  const heights=Array.from({length:count},(_,i)=>position.getY(i));
  const uv=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    const k=i%32-8;
    // Smooth the longitudinal folds without moving the stem, attachment or tip.
    if(k>=3 && k<21){
      position.setY(i,.6*heights[i]+.2*(heights[i-3]+heights[i+3]));
    }
    uv[3*i]=k<0?0:k%3-1;
    uv[3*i+1]=k<0?-1:Math.floor(k/3)/7;
    uv[3*i+2]=Math.floor(i/32)*2.39996;
  }
  geometry.setAttribute('blade',new Float32BufferAttribute(uv,3));
  position.needsUpdate=true;
  geometry.computeVertexNormals();
}

export const kelpPigment=`
  float crust=0.;
  if(frond.y>=0.){
    float seed=frond.z;
    float t=frond.y;
    float u=frond.x;
    float side=abs(u);
    float wave=sin(41.*t+seed+3.*u);
    float margin=.946+.032*wave+.019*sin(109.*t+seed*3.+u);
    float bite=pow(max(0.,sin(t*24.+seed+u*2.)),16.);
    if(side>margin-.115*bite)discard;
    // Sample only the left blade of David Csepp's NOAA photograph.
    vec2 photoUV=vec2(295.+u*37.+8.*sin(seed),222.+t*343.+10.*cos(seed));
    vec3 tissue=texture2D(kelpPhoto,vec2(photoUV.x/1010.,1.-photoUV.y/798.)).rgb;
    float grain=clamp(sqrt(dot(tissue,vec3(.58,.31,.11))),.04,.9);
    float rib=1.-smoothstep(.018,.114,side);
    float fine=sin(64.*u+wave+seed+5.*t);
    float folds=sin(18.*u+2.*wave+3.*t);
    vec3 pigment=mix(vec3(.69,.77,.67),vec3(1.66,1.03,.48),.5+.5*sin(seed));
    diffuseColor.rgb*=pigment*(.57+1.77*grain+.08*fine+.13*folds);
    diffuseColor.rgb+=vec3(.14,.12,.022)*(rib+.48*smoothstep(.74,.98,side));
    // Patchy calcareous epiphytes, concentrated on older basal tissue.
    vec2 cell=vec2(u*9.,t*84.)+seed;
    float fleck=fract(sin(dot(floor(cell),vec2(41.7,73.3)))*1437.2);
    crust=smoothstep(.76,.97,fleck)*(1.-smoothstep(.18,.44,length(fract(cell)-.5)))
      *smoothstep(.45,.94,sin(17.*t+3.*u+seed))*(1.-t);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.64,.41),crust);
  }
`;
