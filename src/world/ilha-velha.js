import { getTurfCarpetTexture } from './bonfim-pbr.js';
import {BufferGeometry,CanvasTexture,Color,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,LinearFilter,LinearMipmapLinearFilter,Mesh,MeshBasicMaterial,MeshLambertMaterial,MeshStandardMaterial,MathUtils,NoColorSpace,Object3D,Points,RepeatWrapping,ShaderMaterial,Vector3} from 'three';
import samples from '../../modelos/Ambientes/ilha-velha/3-Topografia/ilha-velha-2m.bin';
import {bedVertex,installIslandHeight,noise} from './seabed-field.js';
import {IslandCollision} from './collision.js';
import {beachSand} from './beach-sand.js';
import {carveLake,riverRows} from './ilha-velha-aguas.js';
import {IslandForest} from './ilha-velha-mata.js';
import {buildRiver} from './ilha-velha-rio.js';
import {buildVillage,street} from './ilha-velha-vila.js';
import {buildIslandRocks} from './ilha-velha-rochas.js';

// Plan coordinates U,V start at (-140,-160). Signed centimetres every two metres.
const grid=new DataView(samples.buffer,samples.byteOffset,samples.byteLength);
const columns=566;
const beachOffset=columns*451*2;
// Sculpt only the sandy shoulders. Coast, collision and distant terrain
// all sample the same centimetre grid. Leave the village and river intact.
const heights=new Int16Array(beachOffset/2);
for(let k=0;k<heights.length;k++){
  heights[k]=grid.getInt16(k*2,true);
  if(heights[k]<-65 || heights[k]>550)continue;
  const mask=grid.getUint8(beachOffset+k)/255;
  if(mask<=0 || mask>=.94)continue;
  const u=k%columns*2-140,v=Math.floor(k/columns)*2-160;
  if((u>370 && u<508 && v>61 && v<173)||(u>65 && u<160 && v>163 && v<216))continue;
  const band=MathUtils.smoothstep(mask,0,.23)*(1-MathUtils.smoothstep(mask,.46,.94));
  const slab=noise(u/7,v/5,923)*.71+noise(u/3,v/3,924)*.29;
  const rise=MathUtils.smoothstep(slab,.31,.82)*band;
  heights[k]+=Math.round(175*rise*(1-MathUtils.smoothstep(heights[k],300,550)));
}
carveLake(heights,columns);
// Weathered buttresses on the valley walls. The central channel stays
// untouched and the new relief feeds the collision grid as well as the mesh.
for(let v=262;v<=444;v+=2)for(let u=244;u<=390;u+=2){
  const i=(v/2+80)*columns+u/2+70;
  const steep=Math.hypot(grid.getInt16(i*2+2,true)-grid.getInt16(i*2-2,true),
    grid.getInt16((i+columns)*2,true)-grid.getInt16((i-columns)*2,true))/400;
  if(steep<.68 || heights[i]<1200)continue;
  if(riverRows.some(p=>(u-p[0])**2+(v-p[1])**2<(p[5]+1.5)**2))continue;
  const fade=MathUtils.smoothstep(Math.min(v-262,444-v,u-244,390-u),0,18);
  const split=Math.abs(noise((u+.23*v)/7,v/17,982)-.5);
  const ledge=noise(u/11,v/6,983);
  const shape=MathUtils.smoothstep(split,.025,.27)*2.6+ledge*1.5-1.15;
  heights[i]+=Math.round(100*shape*fade*MathUtils.smoothstep(steep,.68,1.7)*
    (1-MathUtils.smoothstep(heights[i],11900,13800)));
}
const read=i=>heights[i]*.01;
const forest=new Color('#385732'), canopy=new Color('#84934c');
const rock=new Color('#897962'), sand=new Color('#e1c58f');

let cachedCanopy=null;
function paintCanopyCanvas(canvas){
  const size=canvas.width,ctx=canvas.getContext('2d');
  if(!ctx)return;
  let state=0x6d2b79f5;
  const rnd=()=>{
    state=(state+0x6d2b79f5)|0;
    let t=Math.imul(state^(state>>>15),1|state);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/4294967296;
  };
  ctx.fillStyle='rgb(112,126,118)';
  ctx.fillRect(0,0,size,size);
  const stamp=(x,y,r,fill)=>{
    for(let ox=-size;ox<=size;ox+=size)for(let oy=-size;oy<=size;oy+=size){
      const px=x+ox,py=y+oy;
      if(px+r<0||px-r>size||py+r<0||py-r>size)continue;
      ctx.fillStyle=fill;
      ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fill();
    }
  };
  for(let i=0;i<90;i++){
    const x=rnd()*size,y=rnd()*size,r=14+rnd()*22;
    const g=Math.round(55+rnd()*175),b=Math.round(70+rnd()*130),lum=Math.round(92+rnd()*78);
    stamp(x,y,r,`rgba(${lum},${g},${b},0.34)`);
  }
  for(let i=0;i<520;i++){
    const x=rnd()*size,y=rnd()*size,r=4.2+rnd()*6.5;
    const shade=Math.round(45+rnd()*45),warm=Math.round(85+rnd()*145),minr=Math.round(65+rnd()*110);
    stamp(x+1.4,y+1.4,r*1.04,`rgba(${shade},${warm},${minr},0.48)`);
    const lit=Math.round(145+rnd()*105);
    stamp(x-.8,y-.8,r*.78,`rgba(${lit},${Math.min(255,warm+22)},${minr},0.55)`);
  }
  for(let i=0;i<1800;i++){
    const x=rnd()*size,y=rnd()*size,r=1.2+rnd()*2.4;
    const lum=Math.round(50+rnd()*195),g=Math.round(60+rnd()*180),b=Math.round(45+rnd()*200);
    stamp(x,y,r,`rgba(${lum},${g},${b},0.28)`);
  }
}
function getCanopyTexture(){
  if(cachedCanopy)return cachedCanopy;
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const texture=new CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=RepeatWrapping;
  texture.magFilter=LinearFilter;
  texture.minFilter=LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.colorSpace=NoColorSpace;
  texture.userData={painted:false,paint(){
    if(this.painted)return;
    this.painted=true;
    paintCanopyCanvas(canvas);
    texture.needsUpdate=true;
  }};
  // Scheduled off critical boot/menu path; painted before or at first render.
  setTimeout(()=>texture.userData.paint(),0);
  cachedCanopy=texture;
  return texture;
}

// Grade the main street (west to Porto das Canoas), dock ramps, south stairway, and building terraces.
const grades=[7.6,6.8,6.1,5.45,4,2.12,1.8,1.72,1.65];
function streetLevel(x){
  let i=1;
  while(i<street.length-1 && x>street[i][0])i++;
  const [a,b]=street[i-1],[c,d]=street[i];
  const t=MathUtils.clamp((x-a)/(c-a),0,1);
  return [b+t*(d-b),grades[i-1]+t*(grades[i]-grades[i-1])];
}
const southStair=[[388,60,1.02],[386,69,2.45],[383.5,80,5.05],[382,92,7.15],[382,105,7.6]];
function southStairLevel(z){
  let i=1;
  while(i<southStair.length-1 && z>southStair[i][1])i++;
  const [u0,v0,y0]=southStair[i-1],[u1,v1,y1]=southStair[i];
  const t=MathUtils.clamp((z-v0)/(v1-v0),0,1);
  return [u0+t*(u1-u0),y0+t*(y1-y0)];
}
const approaches=[406,438,478,536].map((x,i)=>[x,[95.5,119.5,130.5,132.0][i],...streetLevel(x)]);
// Natural terraced elevations for upper cottages & the church yard so stairs land cleanly on the street.
const terraces=[
  [390,115,7.45,4.2,6.8],
  [386,137,9.65,5.8,8.8],
  [408,145,9.10,5.5,8.5],
  [404,123,7.55,4.8,7.6],
  [418,135,8.05,5.0,7.8],
  [432,144,7.45,5.4,8.4],
  [449,151,6.45,7.5,11.2],
  [449,141.5,5.15,4.2,6.8],
  [465,145,4.45,5.2,8.2],
  [487,144,2.85,4.8,7.6],
  [538,143,1.65,4.5,7.2],
];
const stairCorridors=[
  [418,130.5,123.0,7.95,6.15],
  [432,139.5,132.5,7.35,5.55],
  [465,140.5,134.0,4.35,2.55],
  [449,143.5,137.0,6.35,4.00],
];
function grade(x,z,h){
  const [v,y]=streetLevel(x);
  let level=y,dist=Math.hypot(Math.max(381-x,x-538,0),z-v);
  for(const [u,start,end,top] of approaches){
    if(Math.abs(x-u)>6 || z>end+1.5)continue;
    const d=Math.hypot(x-u,Math.max(0,start-z));
    if(d<6){
      const t=MathUtils.clamp((z-start)/(end-start),0,1);
      const s=t*t*(3-2*t);
      const ramp=.97+(top-.97)*s;
      const blend=MathUtils.smoothstep(dist-d,-1.8,1.8);
      level+=(ramp-level)*blend;
      dist=Math.min(dist,d);
    }
  }
  if(x>375 && x<396 && z>=56 && z<=107){
    const [su,sy]=southStairLevel(z);
    const sd=Math.hypot(x-su,Math.max(0,59-z,z-105));
    if(sd<5.6){
      const blend=MathUtils.smoothstep(dist-sd,-1.8,1.8);
      level+=(sy-level)*blend;
      dist=Math.min(dist,sd);
    }
  }
  let res=h+(level-h)*(1-MathUtils.smoothstep(dist,2.4,5.4));
  for(const [tu,tv,ty,inner,outer] of terraces){
    const td=Math.hypot((x-tu)*.88,z-tv);
    if(td<outer){
      // Keep the main street & dock junction corridor undisturbed when blending upper terraces.
      const roadClear=MathUtils.smoothstep(dist,2.1,4.8);
      const w=(1-MathUtils.smoothstep(td,inner,outer))*roadClear;
      res+=(ty-res)*w;
    }
  }
  for(const [su,zTop,zBot,yTop,yBot] of stairCorridors){
    const dx=Math.abs(x-su);
    if(dx>4.2 || z>zTop+1.5 || z<zBot-.5)continue;
    const t=MathUtils.clamp((z-zBot)/(zTop-zBot),0,1);
    const target=yBot+(yTop-yBot)*t-.14;
    const w=(1-MathUtils.smoothstep(dx,1.4,4.2))*MathUtils.smoothstep(z,zBot-.5,zBot+1.2)*(1-MathUtils.smoothstep(z,zTop,zTop+1.5));
    res+=Math.min(0,target-res)*w;
  }
  return res;
}

export function islandSurvey(markers){
  const forward=markers.fishing.clone().sub(markers.spawn).setY(0).normalize();
  const quay=markers.fishing.clone().addScaledVector(forward,1200);
  return function elevation(x,z,offshore,beach=false){
    const dx=x-quay.x,dz=z-quay.z;
    const u=569-forward.z*dx+forward.x*dz;
    const v=206+forward.x*dx+forward.z*dz;
    const margin=Math.min(u,v,1130-u,900-v);
    if(margin<=0)return null;
    const i=Math.floor(u/2),j=Math.floor(v/2),k=j*columns+i;
    const a=u*.5-i,b=v*.5-j;
    if(beach){
      const p=beachOffset+k;
      return ((grid.getUint8(p)*(1-a)+grid.getUint8(p+1)*a)*(1-b)
        +(grid.getUint8(p+columns)*(1-a)+grid.getUint8(p+columns+1)*a)*b)/255;
    }
    const h=(read(k)*(1-a)+read(k+1)*a)*(1-b)
      +(read(k+columns)*(1-a)+read(k+columns+1)*a)*b;
    if(u>510 && u<690 && v>212 && v<324)return grade(u-140,v-160,h);
    if(margin>=64 || !offshore)return h;
    const t=margin/64;
    return h+(offshore(x,z)-h)*(1-t*t*(3-2*t));
  };
}

function terrain(x,z,width,length,step,material,level,survey,isHorizon=false){
  const layers=material.isMeshStandardMaterial?[]:null;
  const vertices=[],colors=[],shores=[],indices=[],tint=new Color();
  const cols=Math.round(width/step),rows=Math.round(length/step);
  const stride=cols+1;
  let hGrid=null;
  if(isHorizon){
    hGrid=new Float32Array((cols+1)*(rows+1));
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      hGrid[j*stride+i]=bedVertex(x+i*step,z+j*step);
    }
    // Localized summit smoothing on distant mesh only: rounds low-poly peak facets
    // without altering bedVertex/collision heights or close-up terrain tiles.
    const tmp=new Float32Array(hGrid.length);
    for(let pass=0;pass<2;pass++){
      tmp.set(hGrid);
      for(let j=1;j<rows;j++)for(let i=1;i<cols;i++){
        const idx=j*stride+i,h=tmp[idx];
        if(h<=42)continue;
        const w=MathUtils.smoothstep(h,42,98)*.56;
        const avg=(tmp[idx-1]+tmp[idx+1]+tmp[idx-stride]+tmp[idx+stride])*.25;
        hGrid[idx]=h+(avg-h)*w;
      }
    }
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const px=x+i*step,pz=z+j*step;
    const h=hGrid?hGrid[j*stride+i]:bedVertex(px,pz);
    vertices.push(i*step,h,j*step);
    const slope=Math.hypot(bedVertex(px+2,pz)-bedVertex(px-2,pz),
      bedVertex(px,pz+2)-bedVertex(px,pz-2))*.25;
    const shade=noise(px/18,pz/18,890);
    const beach=h<6 ? survey(px,pz,null,true)??0 : 0;
    const granite=Math.max(MathUtils.smoothstep(slope,.46,1.12),
      (1-beach)*(1-MathUtils.smoothstep(h,2,10)));
    const sandCover=beach*(1-MathUtils.smoothstep(h,2.2,5))*
      (1-MathUtils.smoothstep(slope,.32,.86));
    if(layers)layers.push(sandCover,granite);
    shores.push(beach);
    tint.copy(forest).lerp(canopy,shade*.83).lerp(rock,granite);
    if(beach>0){
      tint.lerp(sand,sandCover);
      tint.multiplyScalar(.61+.39*MathUtils.smoothstep(h,-.08,.57));
    }
    tint.multiplyScalar(.78+.35*noise(px/5,pz/5,891));
    colors.push(tint.r,tint.g,tint.b);
    if(i && j){
      const d=j*stride+i,a=d-stride-1;
      if(Math.max(h,vertices[a*3+1],vertices[(a+1)*3+1],vertices[(d-1)*3+1])>-5)
        indices.push(a,d,d-stride,a,d-1,d);
    }
  }
  // Match the one-metre border of adjacent sectors at every level of detail.
  if(width===64 && step>1){
    const last=stride-1;
    const edges=new Set();
    for(let k=0;k<last;k++){
      edges.add(k);
      edges.add((last-1)*stride+k);
      edges.add(k*stride);
      edges.add(k*stride+last-1);
    }
    const interior=[];
    for(let k=0;k<indices.length;k+=6){
      if(!edges.has(indices[k]))interior.push(...indices.slice(k,k+6));
    }
    indices.length=0;
    indices.push(...interior);
    function point(u,v,source){
      const index=vertices.length/3;
      vertices.push(u,bedVertex(x+u,z+v),v);
      if(layers)layers.push(layers[source*2],layers[source*2+1]);
      shores.push(shores[source]);
      colors.push(...colors.slice(source*3,source*3+3));
      return index;
    }
    for(const a of edges){
      const u=vertices[a*3],v=vertices[a*3+2];
      const centre=point(u+step/2,v+step/2,a);
      const ring=[a];
      if(!u)for(let k=1;k<step;k++)ring.push(point(u,v+k,a));
      ring.push(a+stride);
      if(v+step===64)for(let k=1;k<step;k++)ring.push(point(u+k,64,a+stride));
      ring.push(a+stride+1);
      if(u+step===64)for(let k=1;k<step;k++)ring.push(point(64,v+step-k,a+stride+1));
      ring.push(a+1);
      if(!v)for(let k=1;k<step;k++)ring.push(point(u+step-k,0,a+1));
      ring.push(a);
      for(let k=1;k<ring.length;k++){
        if(Math.max(vertices[centre*3+1],vertices[ring[k-1]*3+1],vertices[ring[k]*3+1])>-5)
          indices.push(centre,ring[k-1],ring[k]);
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setAttribute('shore',new Float32BufferAttribute(shores,1));
  if(layers)geometry.setAttribute('layers',new Float32BufferAttribute(layers,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh=new Mesh(geometry,material);
  mesh.receiveShadow=step<=2;
  mesh.position.set(x,level,z);
  mesh.name='Ilha Velha';
  mesh.updateMatrixWorld();
  return mesh;
}

function islandAtmosphere(forest){
  const {origin:O,forward:F,sea}=forest;
  const yaw=Math.atan2(-F.x,-F.z);
  const toW=(u,y,v)=>new Vector3(u,y,-v).applyAxisAngle(new Vector3(0,1,0),yaw).add(new Vector3(O.x-46*F.x+429*F.z,sea,O.z-46*F.z-429*F.x));
  const group=new Group();
  group.name='Ilha Velha · Atmosfera';

  // 1. Blue cottage chimney smoke + mid-mountain orographic mist wisps
  const smokePos=[],smokeMeta=[];
  const chim=toW(387.9,13.45,113.8);
  for(let i=0;i<26;i++){
    smokePos.push(chim.x,chim.y,chim.z);
    smokeMeta.push(i/26,1.0);
  }
  for(const [mu,my,mv,span] of [[315,52,320,75],[360,64,370,90],[455,58,310,85],[255,44,265,65],[515,48,295,70]]){
    for(let k=0;k<6;k++){
      const p=toW(mu+(k-2.5)*(span/6),my+(k%3)*4.5,mv+Math.sin(k*2.1)*18);
      smokePos.push(p.x,p.y,p.z);
      smokeMeta.push((k/6+mu*.01)%1,0.0);
    }
  }
  const smokeGeo=new BufferGeometry();
  smokeGeo.setAttribute('position',new Float32BufferAttribute(smokePos,3));
  smokeGeo.setAttribute('aMeta',new Float32BufferAttribute(smokeMeta,2));
  const smokeMat=new ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock:{value:0},day:{value:1}},
    vertexShader:`
      uniform float clock;
      attribute vec2 aMeta;
      varying float vOp,vKind;
      void main(){
        vKind=aMeta.y;
        vec3 p=position;
        if(vKind>.5){
          float age=fract(clock*.18+aMeta.x);
          p+=vec3(-age*5.8+sin(age*5.+clock)*.55,age*7.2,age*2.2+cos(age*4.+clock)*.45);
          vOp=smoothstep(0.,.14,age)*(1.-smoothstep(.35,1.,age))*.28;
          vec4 mv=viewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp((220.+age*540.)/max(1.,-mv.z),2.,64.);
        }else{
          float drift=sin(clock*.06+aMeta.x*6.283)*14.;
          p.x+=drift; p.y+=cos(clock*.08+aMeta.x*6.283)*1.8;
          vec4 mv=viewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mv;
          float d=length(mv.xyz);
          vOp=smoothstep(70.,220.,d)*(1.-smoothstep(950.,1900.,d))*.16;
          gl_PointSize=clamp(5200./max(10.,d),4.,140.);
        }
      }`,
    fragmentShader:`
      uniform float day;
      varying float vOp,vKind;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float r2=dot(q,q);
        if(r2>1.)discard;
        float a=exp(-r2*2.6)*(1.-r2)*vOp;
        vec3 col=mix(vec3(.24,.30,.38),vKind>.5?vec3(.92,.93,.95):vec3(.88,.93,.97),day);
        gl_FragColor=vec4(col,a);
        #include <colorspace_fragment>
      }`
  });
  const wisps=new Points(smokeGeo,smokeMat);
  wisps.frustumCulled=false;
  group.add(wisps);

  // 2. Circling coastal seabirds (gaivotas) over the village cove
  const birdGeo=new BufferGeometry();
  birdGeo.setAttribute('position',new Float32BufferAttribute([
    0,0,.22,  -.62,.08,-.05,  0,.02,-.06,
    0,0,.22,  0,.02,-.06,     .62,.08,-.05,
    0,.02,-.06, -.16,.03,-.30, .16,.03,-.30
  ],3));
  birdGeo.computeVertexNormals();
  const birdMat=new MeshBasicMaterial({color:0xf8fafc,side:DoubleSide});
  const gullCount=10;
  const gulls=new InstancedMesh(birdGeo,birdMat,gullCount);
  const obj=new Object3D();
  const centers=Array.from({length:gullCount},(_,i)=>({
    center:toW(415+(i%5)*28,15+(i%4)*3.8,88+(i%3)*18),
    rad:16+(i%4)*7,
    spd:.22+(i%3)*.06,
    phase:i*.9
  }));
  group.tick=(time,daylight,eye)=>{
    wisps.visible=true;
    smokeMat.uniforms.clock.value=time;
    smokeMat.uniforms.day.value=daylight;
    const dist=eye.distanceTo(centers[0].center);
    gulls.visible=dist<480;
    if(!gulls.visible)return;
    for(let i=0;i<gullCount;i++){
      const g=centers[i],a=time*g.spd+g.phase;
      const flap=Math.sin(time*6.2+i*1.7);
      obj.position.set(g.center.x+Math.cos(a)*g.rad,g.center.y+Math.sin(a*2)*.9+flap*.14,g.center.z+Math.sin(a)*g.rad);
      obj.rotation.set(.12*flap,-a,Math.cos(a)*.22);
      obj.scale.set(1,.7+flap*.65,1);
      obj.updateMatrix();
      gulls.setMatrixAt(i,obj.matrix);
    }
    gulls.instanceMatrix.needsUpdate=true;
  };
  group.add(gulls);
  group.dispose=()=>{
    smokeGeo.dispose();smokeMat.dispose();
    birdGeo.dispose();birdMat.dispose();
  };
  return group;
}

export class IlhaVelha {
  constructor(scene,markers,collision){
    this.survey=islandSurvey(markers);
    this.forest=new IslandForest(scene,markers,this.survey);
    installIslandHeight(this.survey);
    this.scene=scene;
    this.collision=collision;
    this.level=markers.datum.y;
    this.canopyMap=getCanopyTexture();
    this.material=new MeshLambertMaterial({vertexColors:true});
    this.material.onBeforeCompile=shader=>{
      shader.uniforms.canopyMap={value:this.canopyMap};
      shader.uniforms.islandLevel={value:this.level};
      shader.uniforms.hasCanopy={value:this.canopyMap?1:0};
      shader.uniforms.turfMap={value:getTurfCarpetTexture()};
      shader.uniforms.hasTurf={value:getTurfCarpetTexture()?1:0};
      shader.vertexShader='attribute float shore;\nvarying vec3 islandPoint;\nvarying vec3 islandNormal;\nvarying float islandShore;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        islandPoint=(modelMatrix*vec4(position,1.)).xyz;
        islandNormal=normalize(mat3(modelMatrix)*objectNormal);
        islandShore=shore;
      `);
      shader.fragmentShader=`
        varying vec3 islandPoint;
        varying vec3 islandNormal;
        varying float islandShore;
        uniform sampler2D canopyMap;
        uniform float islandLevel;
        uniform float hasCanopy;
        uniform sampler2D turfMap;
        uniform float hasTurf;
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=islandPoint;
        vec3 wN=normalize(islandNormal);
        float h=p.y-islandLevel;
        float steep=1.-clamp(wN.y,0.,1.);
        float distView=length(vViewPosition);
        // World-space multi-scale sampling tuned so tree-crown granularity resolves cleanly from ~1.5 km
        vec3 cMacro=vec3(.5),cCanopy=vec3(.5),cFine=vec3(.5),cWall=vec3(.5);
        if(hasCanopy>.5){
          vec2 uvMacro=p.xz*.0048+vec2(.13,.41);
          vec2 uvCanopy=p.xz*.0115+vec2(.67,.23);
          vec2 uvFine=vec2(p.x*.8-p.z*.6,p.x*.6+p.z*.8)*.024;
          vec2 uvWall=vec2((p.x+p.z)*.016,p.y*.022);
          cMacro=texture2D(canopyMap,uvMacro).rgb;
          cCanopy=texture2D(canopyMap,uvCanopy).rgb;
          cFine=texture2D(canopyMap,uvFine).rgb;
          cWall=texture2D(canopyMap,uvWall).rgb;
        }
        // Short irregular sand pockets only on low flat beaches; elsewhere rock/forest reach the water
        float sandBreak=smoothstep(.46,.74,cMacro.r*.56+cFine.g*.44);
        float sandRule=islandShore*sandBreak*(1.-smoothstep(.9,2.5,h))*(1.-smoothstep(.07,.17,steep));
        // 4+ Atlantic Forest greens (rich deep valleys, dense mid olive, sunlit canopies, golden-green spots)
        vec3 fDark=vec3(.009,.031,.007);
        vec3 fMid=vec3(.021,.072,.012);
        vec3 fLight=vec3(.048,.132,.018);
        vec3 fYellow=vec3(.135,.185,.020);
        float sunAspect=clamp(dot(wN,vec3(.46,.74,-.38)),0.,1.);
        float toneSeed=clamp(cMacro.g*.48+cCanopy.g*.30+cFine.g*.22+sunAspect*.18-.12*smoothstep(45.,115.,h),0.,1.);
        vec3 fColor=mix(fDark,fMid,smoothstep(.16,.45,toneSeed));
        fColor=mix(fColor,fLight,smoothstep(.44,.73,toneSeed));
        fColor=mix(fColor,fYellow,smoothstep(.65,.90,toneSeed)*smoothstep(.38,.78,cCanopy.g));
        // Strong dappled crown micro-contrast (dark inter-canopy gaps vs sunlit treetops)
        float canopyGrain=smoothstep(.18,.84,cCanopy.r*.58+cFine.r*.42);
        fColor*=.44+1.14*canopyGrain;
        // Warm Angra/Serra granite rock with bedding strata, dark vertical rainwater flutes & crevice AO (matches 3D rock kit).
        vec3 rShadow=vec3(.110,.102,.092);
        vec3 rMid=vec3(.245,.226,.202);
        vec3 rLit=vec3(.415,.386,.348);
        float rockTex=cWall.b*.58+cFine.b*.42;
        vec3 rColor=mix(rShadow,mix(rMid,rLit,smoothstep(.30,.82,rockTex)),smoothstep(.16,.76,cWall.r*.5+rockTex*.5));
        float rStrata=1.-smoothstep(0.,.11,abs(fract(p.y*.52+cMacro.b*1.6)-.5));
        float rFlute=smoothstep(.48,.86,sin(p.x*.17+p.z*.13+cMacro.r*3.5)*.5+.5)*smoothstep(.18,.55,steep);
        rColor*=1.-.28*rStrata-.32*rFlute*smoothstep(12.,70.,h);
        float cliffRock=smoothstep(.20,.44,steep+(cWall.b-.5)*.12);
        float gullyMoss=smoothstep(.54,.78,cCanopy.g*.6+cFine.g*.4);
        float peakRock=smoothstep(54.,112.,h)*smoothstep(.08,.26,steep+(cMacro.b-.46)*.18)*(1.-.55*gullyMoss);
        float lowShoreRock=(1.-smoothstep(.85,3.2,h))*(1.-sandRule)*(1.-smoothstep(.24,.64,cCanopy.g*.5+cFine.g*.5));
        float rockMask=clamp(max(max(cliffRock,peakRock),lowShoreRock),0.,1.);
        rColor*=.62+.38*smoothstep(-.05,1.1,h);
        // Subtle olive moss/lichen cap on upward-facing granite ledges.
        float rMoss=smoothstep(.58,.86,wN.y)*smoothstep(2.5,14.,h)*smoothstep(.32,.72,cCanopy.g);
        rColor=mix(rColor,vec3(.078,.112,.032),rMoss*.55);
        vec3 sColor=mix(vec3(.34,.25,.14),vec3(.56,.44,.26),smoothstep(.08,1.1,h)*(.75+.5*cFine.b));
        vec3 painted=mix(fColor,rColor,rockMask);
        painted=mix(painted,sColor,sandRule);
        // Preserve close-range PBR handoff (<174 m) while painting distant island slopes cleanly
        float distRule=smoothstep(68.,180.,distView);
        diffuseColor.rgb=mix(diffuseColor.rgb,painted,distRule);
        if(hasTurf>0.5 && distView<130.){
          vec3 turfCol=texture2D(turfMap,p.xz*0.65).rgb;
          float flatLawn=smoothstep(0.35,0.68,wN.y)*smoothstep(0.85,1.7,h)*(1.-smoothstep(85.,130.,distView));
          float isGreen=smoothstep(-0.02,0.03,diffuseColor.g-diffuseColor.r*0.85)*smoothstep(0.02,0.08,diffuseColor.g-diffuseColor.b);
          diffuseColor.rgb=mix(diffuseColor.rgb,turfCol*0.95,flatLawn*isGreen*0.92);
        }
        float veins=sin(p.y*1.6+p.x*.68+p.z*.28+2.7*sin(p.z*.61+p.y*.33)+2.*sin(p.x*.34+p.z*.52));
        float stone=smoothstep(.75,1.15,diffuseColor.r/max(.001,diffuseColor.g));
        float lines=smoothstep(.76,.98,veins)*(1.-smoothstep(.3,1.3,fwidth(veins)));
        diffuseColor.rgb*=1.-.105*lines*stone*smoothstep(2.,8.,p.y)*(1.-smoothstep(28.,78.,distView));
      `).replace('#include <fog_fragment>',`
        // Distance-proportional blueish aerial haze starting beyond ~45 m (zero near-field obfuscation at Bonfim/village)
        float dFog=max(0.,vFogDepth-45.);
        float baseHaze=.00054+.048*max(0.,fogDensity-.0022);
        float altClear=1.-.24*smoothstep(25.,130.,islandPoint.y-islandLevel);
        float ridgeMist=1.-smoothstep(0.,36.,abs(islandPoint.y-48.-10.*sin(islandPoint.z*.031)));
        float effHaze=baseHaze*altClear+.00014*ridgeMist*smoothstep(360.,1050.,vFogDepth);
        float fogAmt=clamp(1.-exp(-effHaze*effHaze*dFog*dFog),0.,.94);
        float isDayBlue=smoothstep(.05,.22,fogColor.b-fogColor.r)*(1.-smoothstep(.0022,.0036,fogDensity));
        vec3 aerialTint=mix(fogColor,clamp(fogColor*vec3(.84,.96,1.15),0.,1.),.55*isDayBlue*(1.-fogAmt*.45));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,aerialTint,fogAmt);
      `);
    };
    this.horizon=terrain(1152,-448,704,1024,6.4,this.material,this.level,this.survey,true);
    scene.add(this.horizon);
    this.tiles=[];
    for(let x=1152;x<1856;x+=64)for(let z=-448;z<576;z+=64){
      this.tiles.push({x,z,step:0,mesh:null,collider:null});
    }
  }

  // Share the reef textures on the two closest levels only.
  setSurfaceMaps(maps,water){
    this.maps=maps;
    this.forest.maps=maps;
    this.detail=new MeshStandardMaterial({vertexColors:true});
    this.detail.onBeforeCompile=shader=>{
      this.material.onBeforeCompile(shader);
      for(const key of ['sand','sandNormal','albedo','normal','arm']){
        shader.uniforms['isle_'+key]={value:maps[key]};
      }
      const sea=water.ocean.uniforms;
      Object.assign(shader.uniforms,{waterTime:sea.time,waterSea:sea.seaState,waterDay:sea.daylight,
        sandAtlas:water.beachAtlas(),siltPhoto:{value:maps.sand}});
      shader.uniforms.isleSea=sea.seaLevel;
      shader.uniforms.waterGust=sea.gust;
      shader.vertexShader='attribute vec2 layers; varying vec2 habitat;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n habitat=layers;');
      shader.fragmentShader=`
        varying vec2 habitat;
        uniform float isleSea,waterTime,waterSea,waterDay,waterGust;
        uniform sampler2D sandAtlas,siltPhoto;
        uniform sampler2D isle_sand,isle_sandNormal,isle_albedo,isle_normal,isle_arm;
        float ivSedHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
        float ivSedNoise(vec2 p){vec2 g=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ivSedHash(g),ivSedHash(g+vec2(1.,0.)),f.x),mix(ivSedHash(g+vec2(0.,1.)),ivSedHash(g+1.),f.x),f.y);}
      `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 q=islandPoint;
        float fadeNear=1.-smoothstep(68.,174.,length(vViewPosition));
        vec3 N=normalize(normal*mat3(viewMatrix));
        vec3 w=pow(abs(N),vec3(4.));
        w/=w.x+w.y+w.z;
        vec2 top=q.xz*.19, side=q.zy*.19, front=q.xy*.19;
        vec3 rgbStone=texture2D(isle_albedo,side).rgb*w.x+
          texture2D(isle_albedo,top).rgb*w.y+texture2D(isle_albedo,front).rgb*w.z;
        float grit=dot(rgbStone,vec3(.3,.55,.15));
        float patches=texture2D(isle_albedo,q.xz*.032).g;
        float edge=clamp((patches-.15)*1.6+(grit-.15)*.8,-.27,.27);
        float beach=smoothstep(.10,.82,habitat.x+edge*.56)*smoothstep(.66,.93,N.y);
        float cliff=smoothstep(.16,.78,max(habitat.y,1.-smoothstep(.64,.9,N.y))-edge)*(1.-beach);
        float plants=1.-cliff-beach;
        vec2 uvSand=q.xz*.88;
        vec3 dry=vec3(.84,.69,.46);
        float wet=0.,ridge=0.,sandBumpDune=0.;
        if(beach>.001){
          vec3 waterWorld=q;
          float seaLevel=isleSea,beachBand=1.;
          vec2 bedUV=q.xz+q.y*vec2(.51,.83);
          float mottling=ivSedNoise(bedUV*.9)*.54+ivSedNoise(bedUV*3.8)*.30+ivSedNoise(bedUV*16.)*.16;
          ${beachSand}
          dry=finalBeach;
          wet=beach*(wetSand*.78+dampHalo*.22);
          ridge=rippleFade*cos(ripplePhase)*.17;
          sandBumpDune=(sandHeight-.5)*tidalSmooth*.32;
        }
        vec3 granite=mix(vec3(grit),rgbStone,.52)*.82+vec3(.078,.070,.060);
        float wall=cliff*(1.-smoothstep(.45,.86,N.y));
        float fissure=abs(patches-.165+.09*(grit-.2));
        float splitShade=1.-smoothstep(.002,.024+fwidth(fissure),fissure);
        granite*=1.-wall*(.24*splitShade+.15*(1.-smoothstep(.04,.26,grit)));
        float damp=1.-smoothstep(75.,145.,length(q.xz-vec2(1490.,-45.)));
        float moss=damp*smoothstep(.32,.73,patches+grit*.72+N.y*.23);
        granite=mix(granite,vec3(.12,.19,.041)*(.5+grit),moss*.86);
        float heightAbove=q.y-isleSea+edge*.34;
        float wash=1.-smoothstep(.04,.35+.38*waterSea,heightAbove);
        float lichen=smoothstep(.45,1.5,heightAbove)*smoothstep(.44,.76,patches+grit+.2*N.y);
        granite=mix(granite,vec3(.26,.28,.115)*(.62+grit),lichen*.56);
        granite*=mix(vec3(1.),vec3(.39,.47,.44),wash);
        vec3 turfTile=hasTurf>0.5?texture2D(turfMap,q.xz*1.45).rgb:vec3(.18,.32,.08);
        vec3 scrub=turfTile*mix(vec3(.68,.78,.64),vec3(1.16,1.10,.78),
          clamp(.1+patches*1.7+grit*.75,0.,1.));
        vec3 surface=dry*beach+granite*cliff+scrub*plants;
        diffuseColor.rgb=mix(diffuseColor.rgb,surface,fadeNear);
        vec2 sA=texture2D(isle_sandNormal,uvSand).xy*2.-1.;
        vec2 sB=texture2D(isle_sandNormal,mat2(.78,.62,-.62,.78)*q.xz*1.92+vec2(.37,.61)).xy*2.-1.;
        vec2 s=sA*.62+sB*.38;
        vec2 a=texture2D(isle_normal,side).xy*2.-1.;
        vec2 b=texture2D(isle_normal,top).xy*2.-1.;
        vec2 c=texture2D(isle_normal,front).xy*2.-1.;
        vec3 bump=w.x*vec3(0.,a.y,a.x)+w.y*vec3(b.x,0.,b.y)+w.z*vec3(c,0.);
        bump=bump*(cliff*.9+plants*.52)+vec3(s.x,0.,s.y)*(.88*beach-.46*wet)+vec3(.18,0.,1.)*(ridge+sandBumpDune)*beach;
        normal=mat3(viewMatrix)*normalize(N+fadeNear*(bump-N*dot(N,bump)));
        vec2 arm=texture2D(isle_arm,top).rg;
        diffuseColor.rgb*=1.-fadeNear*cliff*.45*(1.-arm.r);
        roughnessFactor=mix(1.,.89-.71*wet+cliff*(mix(arm.g,.29,wash)-.89),fadeNear);
      `);
    };
  }

  update(camera,immersion,time=0,daylight=1,hour=9,preload=false){
    const eye=camera.position;
    const distance=Math.hypot(eye.x-1504,eye.z-64);
    const close=distance<(this.loaded?1140:1070);
    const underwater=immersion>.55;
    const villageRange=Math.hypot(eye.x-1294,eye.z-75);
    if(this.village && villageRange>620){
      this.village.dispose();
      const index=this.collision.islands.indexOf(this.village.collider);
      if(index>=0)this.collision.islands.splice(index,1);
      this.village=null;
    }
    if(!underwater && !this.ready && distance<2850)this.canopyMap?.userData?.paint?.();
    this.horizon.visible=!underwater && !this.ready && distance<2850;
    if(!close){
      this.horizon.visible=!underwater && distance<2850;
      if(this.loaded){
        if(this.river){
          if(this.river.collider){const idx=this.collision.islands.indexOf(this.river.collider);if(idx>=0)this.collision.islands.splice(idx,1);}
          this.river.removeFromParent();
          for(const mesh of this.river.children){
            mesh.geometry.dispose();
            mesh.material.dispose();
            mesh.dispose?.();
          }
          this.river=null;
        }
        if(this.atmosphere){this.atmosphere.removeFromParent();this.atmosphere.dispose();this.atmosphere=null;}
        if(this.rocks){this.rocks.dispose();this.rocks=null;}
        this.forest.clear(this.tiles);
        for(const tile of this.tiles){
          if(tile.collider)this.collision.islands.splice(this.collision.islands.indexOf(tile.collider),1);
          tile.mesh?.removeFromParent();
          tile.mesh?.geometry.dispose();
          tile.mesh=tile.collider=null;
          tile.step=0;
        }
        this.loaded=this.ready=false;
      }
      return;
    }
    let pending=0;
    const queue=[];
    for(const tile of this.tiles){
      const d=Math.hypot(eye.x-tile.x-32,eye.z-tile.z-32);
      const step=d<(tile.step===1?92:84)?1:d<180?2:d<380?4:8;
      if(tile.step!==step)queue.push({tile,d,step});
      if(!tile.step)pending++;
      if(tile.collider && d>92){
        const list=this.collision.islands;
        list.splice(list.indexOf(tile.collider),1);
        tile.collider=null;
      }
    }
    queue.sort((a,b)=>a.d-b.d);
    let processed=0;
    for(const {tile,d,step} of queue){
      if(d>=84 && processed>=(preload?6:1))break;
      processed++;
      if(tile.mesh){
        tile.mesh.removeFromParent();
        tile.mesh.geometry.dispose();
      }
      tile.mesh=terrain(tile.x,tile.z,64,64,step,step<=2 && this.detail?this.detail:this.material,this.level,this.survey);
      tile.step=step;
      if(step===1 && tile.mesh.geometry.index?.count){
        if(!this.turfMap)this.turfMap=getTurfCarpetTexture();
        if(this.turfMap && !this.turfShellMats){
          this.turfShellMats=[
            {dy:0.015,alphaTest:0.44,lift:0.96},
            {dy:0.032,alphaTest:0.62,lift:1.04},
            {dy:0.050,alphaTest:0.78,lift:1.12},
          ].map(layer=>{
            const m=new MeshStandardMaterial({map:this.turfMap,alphaTest:layer.alphaTest,transparent:false,roughness:0.88,metalness:0.0});
            m.onBeforeCompile=s=>{
              s.uniforms.uDy={value:layer.dy};
              s.uniforms.uLift={value:layer.lift};
              s.uniforms.uLevel={value:this.level};
              s.vertexShader='attribute vec2 layers;\nvarying vec2 vLayers;\nvarying vec3 vTurfP;\nvarying vec3 vTurfN;\nuniform float uDy;\n'+s.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                vLayers=layers;
                vTurfP=(modelMatrix*vec4(position,1.0)).xyz;
                vTurfN=normalize(mat3(modelMatrix)*objectNormal);
                transformed.y+=uDy;`
              );
              s.fragmentShader='varying vec2 vLayers;\nvarying vec3 vTurfP;\nvarying vec3 vTurfN;\nuniform float uLift,uLevel;\n'+s.fragmentShader.replace(
                '#include <map_fragment>',
                `if(vLayers.x>0.35 || vLayers.y>0.35 || vTurfN.y<0.52 || vTurfP.y<uLevel+0.9)discard;
                vec4 sampledDiffuseColor=texture2D(map,vTurfP.xz*1.45);
                sampledDiffuseColor.rgb*=uLift;
                diffuseColor*=sampledDiffuseColor;`
              );
            };
            m.customProgramCacheKey=()=>`ilha-turf-shell-${layer.dy}`;
            return m;
          });
        }
        if(this.turfShellMats){
          for(const m of this.turfShellMats){
            const sh=new Mesh(tile.mesh.geometry,m);
            sh.castShadow=false;
            sh.receiveShadow=true;
            tile.mesh.add(sh);
          }
        }
      }
      if(!tile.plants)this.forest.seed(tile);
      this.loaded=true;
      this.scene.add(tile.mesh);
      if(step===1 && tile.mesh.geometry.index.count && !tile.collider){
        tile.collider=new IslandCollision(tile.mesh);
        tile.collider.terrain=true;
        this.collision.islands.push(tile.collider);
      }
    }
    this.ready=close && pending===0;
    if(this.ready && !this.village && villageRange<565){
      this.village=buildVillage(this.forest,this.photos);
      this.scene.add(this.village.root);
      this.collision.islands.push(this.village.collider);
    }
    if(this.village){
      this.village.root.visible=this.ready && !underwater;
      this.village.detail(Math.hypot(villageRange,eye.y-this.level),time,hour,eye);
    }
    if(this.ready && !this.river){
      this.river=buildRiver(this.forest,this.maps);
      this.scene.add(this.river);
      if(this.river.collider)this.collision.islands.push(this.river.collider);
    }
    if(this.river){
      this.river.visible=this.ready && !underwater;
      if(this.river.collider)this.river.collider.enabled=this.river.visible;
      if(this.river.visible)this.river.tick(time,daylight,eye);
      if(!this.atmosphere){this.atmosphere=islandAtmosphere(this.forest);this.scene.add(this.atmosphere);}
    }
    if(this.atmosphere){
      this.atmosphere.visible=this.ready && !underwater;
      if(this.atmosphere.visible)this.atmosphere.tick(time,daylight,eye);
    }
    if(this.ready && !this.rocks){
      this.rocks=buildIslandRocks(this.forest,this.photos,this.level);
      this.scene.add(this.rocks);
    }
    if(this.rocks){
      this.rocks.visible=this.ready && !underwater;
    }
    this.forest.update(this.tiles,eye,this.ready && !underwater);
    this.horizon.visible=!underwater && !this.ready && distance<2850;
    for(const tile of this.tiles)if(tile.mesh)tile.mesh.visible=this.ready && !underwater;
  }
}
