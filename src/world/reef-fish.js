import {MeshPhysicalMaterial,DoubleSide,BufferGeometry,Float32BufferAttribute,Color} from 'three';

const {sin,cos,PI}=Math;

// Local +Z is forward. The skin, fin membranes and eyes share one draw per school.
// Pixel landmarks along the photographed flank, from lips to caudal peduncle.
// Each station stores x, dorsal edge and ventral edge, excluding fin membranes.
const sergeant=[
  [72,339,373],[98,314,405],[153,290,473],[213,264,536],[292,216,609],
  [372,174,671],[464,144,712],[575,127,756],[683,126,785],[798,137,803],
  [916,171,805],[1022,218,785],[1114,263,746],[1193,303,671],
  [1244,349,609],[1274,409,546],[1285,435,518]
];
// Flank landmarks for the yellowtail, normalized against an 800 x 500 frame.
const yellowtail=[
  [736,105,119],[710,90,143],[674,74,168],[628,63,195],[570,57,218],
  [516,68,247],[450,92,262],[382,133,273],[307,181,286],
  [262,213,284],[221,235,289],[188,251,298],[160,263,308]
];
// Blue chromis, sampled inside the silvery contour to exclude the white backdrop.
const chromis=[
  [965,224,246],[942,197,259],[907,155,270],[867,126,288],
  [814,102,313],[754,83,324],[682,67,316],[614,69,313],
  [546,78,305],[476,87,283],[410,112,254],[350,143,232],
  [305,151,220],[266,153,219],[232,151,215]
];
// Additional flank contours in a shared 600 x 350 reference frame.
// The two ends of each midline remove the pitch of the fish in the source.
const extra=[
  {axis:[227,149],depth:.068,width:.035,eye:[56,189],fin:0xe9c366,
    rows:[[37,214,235],[54,171,244],[83,132,252],[121,108,260],[173,94,255],[237,86,245],[295,106,238],[351,126,210],[401,143,178],[446,148,155]]},
  {axis:[221,126],depth:.065,width:.032,eye:[463,193],fin:0xf7d23a,
    rows:[[505,218,232],[486,182,242],[462,150,248],[419,118,254],[365,95,260],[298,80,257],[234,78,244],[172,93,222],[124,118,177],[86,111,151],[64,104,138]]},
  {axis:[276,79],depth:.064,width:.041,eye:[141,195],fin:0xd2936a,
    rows:[[42,255,284],[84,219,286],[138,157,289],[197,106,279],[254,73,258],[322,42,236],[393,28,210],[462,35,169],[514,61,122],[549,58,99]]},
  {axis:[280,143],depth:.07,width:.043,eye:[435,219],fin:0xbd9857,
    rows:[[551,274,294],[511,226,300],[451,163,305],[395,122,307],[329,94,308],[265,71,303],[199,67,279],[127,75,218],[82,87,198],[55,100,189]]},
  {axis:[219,176],depth:.023,width:.012,eye:[158,166],fin:0xb9a482,
    rows:[[18,216,219],[48,207,210],[88,191,195],[130,166,193],[158,152,193],[195,132,182],[234,117,172],[306,110,168],[382,122,172],[444,137,184],[491,154,181],[542,168,182]]}
];
function section(spec,t){
  const [x,top,bottom]=profile(t,spec.rows);
  const u=(x-spec.rows[0][0])/(spec.rows.at(-1)[0]-spec.rows[0][0]);
  return {x,top,bottom,u,mid:spec===extra[4]?(top+bottom)*.5:spec.axis[0]*(1-u)+spec.axis[1]*u};
}
function profile(t,stations=sergeant){
  const p=t*(stations.length-1);
  const i=Math.min(Math.floor(p),stations.length-2);
  return stations[i].map((value,k)=>value+(stations[i+1][k]-value)*(p-i));
}

export function reefFish(species,lite=false){
  const spec=extra[species-3];
  const xyz=[],uv=[],rgb=[],indices=[],photo=[];
  const depth=spec?.depth??[.082,.046,.064][species], width=spec?.width??[.033,.031,.028][species];
  const fin=new Color(spec?.fin??[0xdbb657,0xdd9534,0x90b1c5][species]);
  function vertex(x,y,z,u,v,color,px=0,py=0){
    xyz.push(x,y,z);
    uv.push(u,v);
    photo.push(px/1648,1-py/1140);
    rgb.push(color.r,color.g,color.b);
  }
  function grid(rows,cols,emit){
    const start=xyz.length/3;
    for(let i=0;i<=rows;i++)for(let k=0;k<=cols;k++){
      emit(i/rows,k/cols);
      if(!i||!k)continue;
      const a=start+i*(cols+1)+k,b=a-cols-1;
      indices.push(b-1,a,b,a,b-1,a-1);
    }
  }
  const white=new Color(0xffffff);
  const curve=t=>Math.pow(Math.max(0,sin(PI*t)),.64)*(1.29-.78*t);
  const small=lite==='small';
  const rings=small?12:lite?18:64,segments=small?8:lite?12:32;
  grid(rings,segments,(t,s)=>{
    const a=s*2*PI;
    if(spec){
      const {x,top,bottom,u,mid}=section(spec,t);
      const y=(top+bottom-(bottom-top)*sin(a))*.5;
      const h=(mid-y)/(species===7?35:98);
      vertex(width*(.09+curve(u))*cos(a)*(species===7?Math.min(1,(bottom-top)/45):1),h*depth,.158-.315*u,u,h,white,x*1648/600,y*1140/350);
      return;
    }
    if(species===0){
      const [px,top,bottom]=profile(t);
      const u=(px-72)/1213;
      const py=(top+bottom)*.5-(bottom-top)*.5*sin(a);
      const h=(367+125*u-py)/355;
      const span=.037*(.10+.95*curve(u));
      vertex(span*cos(a),h*.089,.158-.315*u,u,h,white,px,py);
      return;
    }
    if(species===1){
      const [px,top,bottom]=profile(t,yellowtail);
      const u=(736-px)/576;
      const py=(top+bottom)*.5-(bottom-top)*.5*sin(a);
      const h=(112+173*u-py)/91;
      vertex(width*(.08+curve(u))*cos(a),h*.046,.158-.315*u,u,h,white,px*1648/800,py*1140/500);
      return;
    }
    const [px,top,bottom]=profile(t,chromis);
    const u=(965-px)/733;
    const py=(top+bottom)*.5-(bottom-top)*.5*sin(a);
    const h=(229-45*u-py)/133;
    vertex(width*(.09+.93*curve(u))*cos(a),h*.059,.158-.315*u,u,h,white,px*1.648,py*2.28);
  });
  // Close the mouth and peduncle rings without sampling outside the photograph.
  for(const start of [0,rings*(segments+1)]){
    for(let k=1;k<segments-1;k++){
      if(start)indices.push(start,start+k,start+k+1);
      else indices.push(start,start+k+1,start+k);
    }
  }
  const finStart=indices.length;
  // Swept fork with a narrow peduncle and widening caudal rays.
  grid(small?1:lite?2:6,small?6:lite?10:24,(t,s)=>{
    const f=2*s-1;
    vertex(.004*sin(4*s)*t,f*(.01+t*depth*(species===1?1.28:.8)),-.139-t*(species===6? .1-.024*f*f:.074+.058*f*f),2+t,s,fin);
  });
  for(const side of [-1,1]){
    grid(small?1:lite?2:4,small?6:lite?10:20,(t,s)=>{
      if(spec){
        const {u,top,bottom,mid}=section(spec,species===7? .73+.2*s:.29+.58*s);
        const y=(mid-(side>0?top:bottom))*depth/(species===7?35:98);
        const rise=side>0? .022+.012*cos(6*s):.016;
        vertex(0,y*.91+side*t*rise*sin(PI*s),.158-.315*u-.023*t,2+t,s,fin);
        return;
      }
      if(species===0){
        const [px,top,bottom]=profile(.35+.59*s);
        const f=(px-72)/1213;
        const y=(367+125*f-(side>0?top:bottom))*.089/355;
        const rise=side>0? .018+.021*s:.043*s;
        vertex(0,y*.92+side*t*rise*Math.pow(sin(PI*s),.53),.158-.315*f-.035*t,2+t,s,fin);
        return;
      }
      if(species===1){
        const [px,top,bottom]=profile(.22+.63*s,yellowtail);
        const f=(736-px)/576;
        const y=(112+173*f-(side>0?top:bottom))*.046/91;
        vertex(0,y*.93+side*t*.022*sin(PI*s),.158-.315*f-.026*t,2+t,s,fin);
        return;
      }
      const [px,top,bottom]=profile(.26+.53*s,chromis);
      const f=(965-px)/733;
      const y=(229-45*f-(side>0?top:bottom))*.059/133;
      const rise=side>0? .022+.015*s:.029*s;
      vertex(0,y*.93+side*t*rise*sin(PI*s),.158-.315*f-.029*t,2+t,s,fin);
    });
    grid(small?1:lite?2:5,small?4:lite?6:14,(t,s)=>{
      vertex(side*width*(.84+t*1.03),depth*(-.13+t*(s-.72)*.56),
        .064-t*(.072+.03*sin(PI*s)),4+t,s,fin);
    });
  }
  const eyeStart=indices.length;
  for(const side of [-1,1]){
    // A raised iris and pupil on each side, with a small corneal highlight.
    grid(small?2:lite?3:6,small?5:lite?8:16,(t,s)=>{
      const angle=2*PI*s,r=.0115*t;
      const color=new Color(t<.59?0x070d10:t<.9?(species===0?0x86968b:0xc6a861):0x262526);
      if(t>.18 && t<.44 && s>.11 && s<.25)color.setRGB(1.45,1.5,1.5);
      if(spec){
        const [x,y]=spec.eye;
        const u=(x-spec.rows[0][0])/(spec.rows.at(-1)[0]-spec.rows[0][0]);
        if(species===7){
          vertex(side*.011,.004+r*.43*sin(angle),.158-.315*u-r*.43*cos(angle),-1,0,color);
          return;
        }
        const h=(spec.axis[0]*(1-u)+spec.axis[1]*u-y)/98;
        vertex(side*(width*(.09+curve(u))+.003*(1-t*t)+.004*t*cos(angle)),h*depth+r*sin(angle),.158-.315*u-r*cos(angle),-1,0,color);
        return;
      }
      if(species===0){
        vertex(side*(.021+.004*(1-t*t)+.005*t*cos(angle)),.006+r*1.12*sin(angle),
          .119-r*1.12*cos(angle),-1,0,color);
        return;
      }
      if(species===1){
        vertex(side*(.016+.004*(1-t*t)+.003*t*cos(angle)),.008+r*sin(angle),
          .124-r*cos(angle),-1,0,color);
        return;
      }
      if(t>.59)color.setHex(t<.9?0x557994:0x1b2b3b);
      vertex(side*(.019+.004*(1-t*t)+.005*t*cos(angle)),.011+r*1.42*sin(angle),
        .116-r*1.42*cos(angle),-1,0,color);
    });
  }
  const geo=new BufferGeometry();
  for(const [key,array,n] of [['position',xyz,3],['color',rgb,3],['uv',uv,2],['photoCoord',photo,2]])
    geo.setAttribute(key,new Float32BufferAttribute(array,n));
  // One opaque pass for body and eyes, one blended pass for membranes.
  geo.setIndex([...indices.slice(0,finStart),...indices.slice(eyeStart),...indices.slice(finStart,eyeStart)]);
  const solidCount=indices.length-eyeStart+finStart;
  geo.addGroup(0,solidCount,0);
  geo.addGroup(solidCount,eyeStart-finStart,1);
  geo.computeVertexNormals();
  return geo;
}

export const fishMotion=`
  float tail=1.-smoothstep(-.25,.11,position.z);
  float beat=8.7;
  #ifdef USE_INSTANCING_COLOR
    beat+=2.4*(instanceColor.r-.6);
    swimPhase+=instanceColor.b*7.;
  #endif
  float wave=waterTime*beat+swimPhase*3.6+position.z*15.;
  transformed.x+=sin(wave)*tail*tail*.052;
  transformed.z+=.008*tail*tail*sin(wave)*sin(wave);
  if(uv.x>3.5)transformed.y+=.019*(uv.x-4.)*sin(wave*1.65);
`;

export const fishSkin=`
  float u=fishUV.x, h=fishUV.y;
  if(u>=0. && u<1.5){
    vec2 cell=vec2(u*42.,h*11.);
    float fade=1.-smoothstep(.28,1.,length(fwidth(cell)));
    cell.x+=.5*mod(floor(cell.y),2.);
    vec2 d=fract(cell)-.5;
    float rim=smoothstep(.29,.5,length(d))*smoothstep(-.25,.28,d.x);
    vec3 pigment=texture2D(reefSkin,skinUV).rgb;
    vec3 silver=pow(max(pigment,vec3(.001)),vec3(.78))*vec3(1.27,1.22,1.04);
    vec3 flank=silver*(1.+fade*(.18*rim-.07));
    float lip=h-.022+.64*u;
    flank*=1.-.72*(1.-smoothstep(.032,.078,u))*exp(-1800.*lip*lip);
    if(schoolIndex==1)flank*=vec3(.76,.79,.67);
    else if(schoolIndex==2)flank*=vec3(.57,.84,1.08);
    else if(schoolIndex>=3)flank*=vec3(1.47,1.13,1.12);
    diffuseColor.rgb*=flank;
  }else if(u>1.5){
    if(schoolIndex==0)diffuseColor.rgb=mix(vec3(.12,.155,.14),vec3(.38,.42,.38),fract(u));
    float rays=.5+.5*cos(h*119.+2.6*sin(h*13.)+.54*u+sin(53.*h));
    float span=clamp(u-(u>3.?4.:2.),0.,1.);
    float margin=smoothstep(.74,.99,span);
    float rib=smoothstep(.53,.98,rays);
    diffuseColor.a*=clamp(.64-.41*span+.29*rib+.11*margin,.25,.94);
    diffuseColor.rgb*=.22+.18*rays+.19*margin+.09*sin(21.*h+u*1.4);
    diffuseColor.rgb+=vec3(.034,.095,.088)*(.38+margin);
  }
`;


export const reefSkinKeys=['skin','yellowtail','chromis','jack','grunt','snapper','grouper','needle'];

export const speciesReefIndex={
  Sargo:0,
  Parati:1,
  Carapau:3,
  Garoupa:6,
  Robalo:7,
};

export function applyFishSkinShader(shader,school,texture,schoolTint=school,includeRoughness=false){
  shader.uniforms.reefSkin={value:texture};
  shader.vertexShader='attribute vec2 photoCoord; varying vec2 skinUV;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nskinUV=photoCoord;');
  shader.fragmentShader='uniform sampler2D reefSkin; varying vec2 skinUV;\n'+shader.fragmentShader;
  shader.vertexShader='varying vec2 fishUV;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nfishUV=uv;');
  shader.uniforms.schoolIndex={value:schoolTint};
  let frag='#define SCHOOL\nuniform int schoolIndex;\nvarying vec2 fishUV;\n'+shader.fragmentShader.replace(
    '#include <color_fragment>','#include <color_fragment>\n'+fishSkin);
  if(includeRoughness){
    frag=frag.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=fishUV.x<0.?.14:(fishUV.x>1.5?.55:.28+.12*abs(fishUV.y));');
  }
  shader.fragmentShader=frag;
}

function baseFishMaterials(name){
  const mat=new MeshPhysicalMaterial({name,vertexColors:true,roughness:.34,side:DoubleSide,ior:1.41,clearcoat:.23,clearcoatRoughness:.26,iridescence:.16,iridescenceIOR:1.34});
  const fin=mat.clone();
  fin.transparent=true;
  fin.depthWrite=false;
  fin.forceSinglePass=true;
  fin.clearcoat=.06;
  return [mat,fin];
}

export function studioFishMaterial(j,reefMaps,name='Studio_'+j){
  const key=reefSkinKeys[j];
  const texture=reefMaps?.[key];
  const [mat,fin]=baseFishMaterials(name);
  for(const [index,item] of [mat,fin].entries()){
    item.userData.reefSpecies=j;
    item.onBeforeCompile=shader=>{
      if(texture)applyFishSkinShader(shader,j,texture,0,true);
    };
    item.customProgramCacheKey=()=>`studio-fish-${j}-${index}-${Boolean(texture)}`;
  }
  return [mat,fin];
}

export function photoFish(underwater,j,name,lite=false){
  const [mat,fin]=baseFishMaterials(name);
  mat.userData.reefSpecies=j;
  fin.userData.reefSpecies=j;
  underwater.shade(mat);
  underwater.shade(fin);
  return {geometry:reefFish(j,lite),material:[mat,fin]};
}

// Existing ambient schools use the same skins at a lower vertex count.
export function installPhotoFish(underwater,templates){
  const replacements={Fauna_Listrada:0,Fauna_Dourada:1,Fauna_Azul:2,Fauna_Prata:3,
    Fauna_Agulha:7,Fauna_Cobre:4,Fauna_Costal:5,garoupa:6};
  for(const [name,j] of Object.entries(replacements)){
    if(!templates.has(name))continue;
    const model=photoFish(underwater,j,'Fauna_'+j,true);
    if(j===7)model.geometry.scale(.8,.8,1.24);
    if(name==='garoupa')model.geometry.scale(1.7,1.7,1.7);
    if(name.startsWith('Fauna_')){
      model.small=reefFish(j,'small');
      if(j===7)model.small.scale(.8,.8,1.24);
    }
    templates.set(name,model);
  }
}
