import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,
  InstancedMesh,MeshLambertMaterial,Object3D,TextureLoader,SRGBColorSpace,
  MeshDepthMaterial,RGBADepthPacking} from 'three';
import {noise,randomAt,bedHeight} from './seabed-field.js';
import {granite} from './ilha-velha-rio.js';
import {riverRows} from './ilha-velha-aguas.js';
import {villageReserve,villageGardens,streetVAtCoord,onVillageFootprint} from './ilha-velha-vila.js';
import {carregarEspecie,obterEspecieCarregada,obterGeometriaPorLod} from './natureza/carregador.js';

const river=[[315,425],[323,385],[307,346],[331,309],[302,273],[274,259],[246,220],
  [198,205],[154,206],[114,189],[92,185]];
const forestTrails=[
  [[382,105],[368,110],[352,116],[334,124],[312,135],[288,149],[262,165],[236,178],[212,188],[192,190],[182,196],[172,199],[165,199]],
  [[165,215],[174,216],[186,221.5],[199,223],[212,221],[218,220],[218,227]],
  [[536,136],[547,143],[558,150],[574,160],[594,171],[616,184],[634,193],[656,198],[676,199],[686,200]]
];
function onTrail(u,v){
  if(Math.abs(u-218)<4.2 && Math.abs(v-226.4)<4.2)return true;
  if(Math.abs(u-165)<3.0 && v>197 && v<217)return true;
  for(const pts of forestTrails){
    for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i-1],dx=pts[i][0]-x,dz=pts[i][1]-z,d2=dx*dx+dz*dz;
      const t=Math.max(0,Math.min(1,((u-x)*dx+(v-z)*dz)/d2));
      if((u-x-t*dx)**2+(v-z-t*dz)**2<9.0)return true;
    }
  }
  return false;
}
function riverBank(u,v){
  if(u>=173 && u<=227 && v>175 && v<237){
    const row=riverRows.find(p=>p[0]<=u);
    if(Math.abs(v-row[1])<row[5]+1)return true;
  }
  if(u>345 || v>440 || v<170)return false;
  for(let i=1;i<river.length;i++){
    const [x,z]=river[i-1],dx=river[i][0]-x,dz=river[i][1]-z;
    const t=Math.max(0,Math.min(1,((u-x)*dx+(v-z)*dz)/(dx*dx+dz*dz)));
    if((u-x-t*dx)**2+(v-z-t*dz)**2<100)return true;
  }
  return false;
}

// One shared model per species and distance. All dimensions in metres.
export function model(kind,lod){
  const points=[],colors=[],color=new Color(),uv=[];
  const {sin,cos}=Math;
  function tri(a,b,c,tint,light=1){
    uv.push(-1,0,-1,0,-1,0);
    points.push(...a,...b,...c);
    color.setHex(tint).multiplyScalar(light);
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
  }
  function blade(a,b,c,d,cell,t,u,left,right,tint){
    const x=(cell%2)*.5+.006,y=cell<2?.506:.006;
    const l=x+.488*left,r=x+.488*right,v=y+.488*t,w=y+.488*u;
    tri(a,b,c,tint);tri(a,c,d,tint);
    uv.length-=12;
    uv.push(l,v,l,w,r,w,l,v,r,w,r,v);
  }
  const palm=kind==='palm',banana=kind==='banana',bush=kind==='scrub',grass=kind==='grass',restinga=kind==='restinga';
  if(grass){
    const tufts=lod?4:7;
    for(let i=0;i<tufts;i++){
      const a=i*2.399+0.4,r=0.06+0.16*(i/tufts);
      const h=(0.24+0.18*((i*7)%5)/4);
      const leanX=cos(a)*0.14,leanZ=sin(a)*0.14;
      const w=0.042;
      const px=r*cos(a),pz=r*sin(a);
      const tint=i%3===0?0x7fb052:i%2?0x689e46:0x8ebd5c;
      tri([px-w*sin(a),0,pz+w*cos(a)],[px+w*sin(a),0,pz-w*cos(a)],[px+leanX,h,pz+leanZ],tint);
    }
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(points,3));
    geo.setAttribute('color',new Float32BufferAttribute(colors,3));
    geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    return geo;
  }
  if(restinga){
    // True coastal beach restinga (salsa-da-praia / Ipomoea pes-caprae + low creeping dune grass):
    // prostrate horizontal runners radiating FLAT across the sand, NOT upright bushes!
    const runners=lod?4:7;
    for(let i=0;i<runners;i++){
      const ang=i*(6.283185/runners)+.35*sin(i*4.1);
      const reach=lod?.95:1.15+.32*((i*5)%3)/2;
      const segs=lod?3:5;
      let px=0,py=.022,pz=0;
      for(let s=1;s<=segs;s++){
        const t=s/segs;
        const bend=.22*sin(t*3.2+i*1.9);
        const nx=cos(ang+bend)*reach*t;
        const nz=sin(ang+bend)*reach*t;
        const ny=.016+.035*sin(t*2.4+i)+.014*t;
        // Thin trailing stem lying almost flush on the sand
        const sw=.016*(1-t*.35);
        const sx=-sin(ang+bend)*sw,sz=cos(ang+bend)*sw;
        tri([px-sx,py,pz-sz],[nx-sx,ny,nz-sz],[nx+sx,ny,nz+sz],0x6f7f38);
        tri([px-sx,py,pz-sz],[nx+sx,ny,nz+sz],[px+sx,py,pz+sz],0x5e6e2e);
        // Rounded / bilobed waxy olive-yellow leaves sprouting flat along the runner
        if(s>=1){
          for(const side of [-1,1]){
            if(lod && side<0 && s%2===0)continue;
            const la=ang+bend+side*(1.05+.25*sin(s+i));
            const leafR=.095+.035*(1-t*.45);
            const lx=nx+cos(la)*.055,lz=nz+sin(la)*.055;
            const ly=ny+.028+.02*cos(i+s);
            const lTint=(i+s+side)%3===0?0x7d9c44:(i+s)%2?0x688b3a:0x8eab4e;
            const fx=cos(la),fz=sin(la),rx=-fz,rz=fx;
            const p0=[nx,ny+.012,nz];
            const p1=[lx+rx*leafR*.68,ly+.016,lz+rz*leafR*.68];
            const p2=[lx+fx*leafR*.92,ly+.004,lz+fz*leafR*.92];
            const p3=[lx-rx*leafR*.68,ly+.016,lz-rz*leafR*.68];
            tri(p0,p1,p2,lTint);
            tri(p0,p2,p3,lTint,0.92);
          }
        }
        // Occasional delicate pinkish-lilac salsa-da-praia blossom on LOD 0
        if(!lod && s===segs-1 && i%2===0){
          const bx=nx+.04*cos(ang+1.2),bz=nz+.04*sin(ang+1.2),by=ny+.075;
          for(let p=0;p<4;p++){
            const pa=p*1.57+i*.6;
            const fx=cos(pa)*.048,fz=sin(pa)*.048;
            const sx2=-sin(pa)*.032,sz2=cos(pa)*.032;
            tri([bx,by,bz],[bx+fx+sx2,by+.025,bz+fz+sz2],[bx+fx-sx2,by+.025,bz+fz-sz2],p%2?0xd782b8:0xe59bc9);
          }
        }
        px=nx;py=ny;pz=nz;
      }
    }
    // Low wispy curved dune-grass shoots peeking cleanly from the crown
    const blades=lod?4:8;
    for(let i=0;i<blades;i++){
      const a=i*2.399+.8,r=.04+.18*(i/blades);
      const h=.16+.14*((i*3)%4)/3;
      const ox=r*cos(a),oz=r*sin(a);
      const wx=-sin(a)*.024,wz=cos(a)*.024;
      const tx=ox+cos(a)*.19,tz=oz+sin(a)*.19;
      tri([ox-wx,.005,oz-wz],[ox+wx,.005,oz+wz],[tx,h,tz],i%2?0x8ea854:0xa2b666);
    }
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(points,3));
    geo.setAttribute('color',new Float32BufferAttribute(colors,3));
    geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    return geo;
  }
  const height=palm?8.6:banana?2.5:bush?.45:6.8;
  const lean=palm?1.65:banana?.18:.28;
  const axis=t=>lean*t*(2-t);
  if(lod<2 && !bush){
    const sides=lod?4:8, rings=lod?2:6;
    function trunk(i,j){
      const t=j/rings,a=i*6.283185/sides,r=(banana?.20:palm?.21:.36)*(1.38-.66*t);
      return [axis(t)+r*cos(a),t*(height+1)-1,r*sin(a)];
    }
    for(let j=0;j<rings;j++)for(let i=0;i<sides;i++){
      const a=trunk(i,j),b=trunk(i+1,j),c=trunk(i+1,j+1),d=trunk(i,j+1);
      const bark=banana?(j<2?0x6d613b:0x768a3e):j%2?0x86684a:0x75573e;
      tri(a,d,c,bark);tri(a,c,b,bark);
    }
  }
  // Ground rosettes + softer natural heliconia stalks on close shrubs.
  if(bush && !lod){
    for(let i=0;i<18;i++){
      const angle=i*2.4,outer=i/18;
      function tip(t,k){
        const r=t*(.18+.62*outer),width=.105*k;
        return [.45+r*cos(angle)-width*sin(angle),
          .14+t*(.78-.44*outer)-.34*t*t*outer,.35+r*sin(angle)+width*cos(angle)];
      }
      for(let j=0;j<3;j++){
        const t=j/3,u=(j+1)/3;
        blade(tip(t,-1),tip(u,-1),tip(u,1),tip(t,1),3,t,u,0,1,i%3===0?0x9ec77a:0x7ea85d);
      }
    }
    for(let h=0;h<2;h++){
      const bx=.36+h*.26,bz=.28+h*.22;
      tri([bx-.025,.08,bz],[bx+.025,.08,bz],[bx,.78+h*.12,bz+.02],0x426625);
      for(let b=0;b<3;b++){
        const by=.54+b*.09,dir=b%2?1:-1;
        tri([bx,by,bz],[bx+dir*.10,by+.07,bz+.02],[bx,by+.10,bz],b%2?0xb83324:0xd44b2a);
      }
    }
  }
  if(palm || banana){
    const count=banana?(lod?8:11):(lod?9:14),steps=lod?4:10;
    for(let i=0;i<count;i++){
      const a=i*2.399,f=i/count,L=(palm?4.6:2.25)*(.65+.35*f);
      const tint=banana?(i%3===0?0xa6cf82:i%2?0xc4e29d:0x8eb86b):(f>.86?0xe1b375:i%2?0xf7ffe4:0xcce5bc);
      function leaf(t,k){
        const r=L*t,width=(palm?1.08:.72)*(banana?Math.sin(Math.min(1,t*1.12)*Math.PI)*.78+.22:1);
        const yOff=banana
          ? height-.18*f+L*t*(1.05-.42*f-t*(.78+.38*f))-Math.abs(k)*width*.24
          : height+L*t*(1.4-.83*f-t*(.64+.58*f))-Math.abs(k)*width*.45;
        return [lean+r*cos(a)-k*width*sin(a),yOff,r*sin(a)+k*width*cos(a)];
      }
      for(let j=0;j<steps;j++){
        const t=j/steps,u=(j+1)/steps;
        for(const k of [-1,1]){
          const a0=leaf(t,0),b=leaf(u,0),c=leaf(u,k),d=leaf(t,k);
          blade(a0,b,c,d,palm?2:3,t,u,.5,.5+k*.5,tint);
        }
      }
    }
    // Hanging golden-green banana bunch on close banana trees (03-vila-caicara foreground).
    if(banana && !lod){
      const bx=lean+.22,by=height-.34;
      for(let r=0;r<4;r++){
        const ry=by-r*.15,rad=.15-r*.02;
        for(let s=0;s<5;s++){
          const a1=s*1.256,a2=(s+1)*1.256;
          tri([bx+rad*cos(a1),ry,rad*sin(a1)],[bx+rad*cos(a2),ry,rad*sin(a2)],[bx,ry-.16,0],r<2?0xc4cf44:0xe5c842);
        }
      }
    }
  }else{
    // Overlapping leaf fans share the same cutout atlas at every distance.
    const radius=bush?1.24:4.6;
    const fans=lod===2?3:lod?7:14;
    for(let i=0;i<fans;i++){
      const angle=i*(lod===2?Math.PI/3:2.4), w=radius*(lod===2?1.08:.74);
      const r=radius*(i%3===0?.08:.42);
      const cx=r*cos(angle),cz=r*sin(angle);
      const cy=height+radius*(.15*sin(i*3.7)-(lod===2?.36:0));
      function edge(side,t){
        const offset=t*radius*.22;
        return [cx+offset*cos(angle)-side*w*sin(angle),cy+radius*(t-.57)*1.53,cz+offset*sin(angle)+side*w*cos(angle)];
      }
      blade(edge(-1,0),edge(-1,1),edge(1,1),edge(1,0),0,0,1,0,1,i%2?0xbad69b:0x95bc81);
      if(!lod && !bush && i%3===1){
        tri([lean-.18,3.7,0],[lean+.18,3.7,0],[cx,cy,cz],0x725139);
      }
    }
    if(lod<2){
      const count=bush?(lod?4:12):(lod?7:32);
      for(let i=0;i<count;i++){
        const a=i*2.4, tier=(i%4)/3;
        const radius=bush?1.24:4.6;
        const width=radius*(lod?.64:.47);
        function corner(side,t){
          const r=radius*(.38+t*(.84-.26*tier));
          const y=height+radius*(tier-.94+t*(.71+.31*tier));
          return [r*cos(a)-side*width*sin(a),y,r*sin(a)+side*width*cos(a)];
        }
        blade(corner(-1,0),corner(-1,1),corner(1,1),corner(1,0),
          i%5===0?1:0,0,1,0,1,i%5===0?0xb4ce97:0xffffff);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(points,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  return geo;
}

export class IslandForest{
  constructor(scene,markers,survey){
    this.scene=scene;
    this.survey=survey;
    this.forward=markers.fishing.clone().sub(markers.spawn).setY(0).normalize();
    this.origin=markers.fishing.clone().addScaledVector(this.forward,1200);
    this.sea=markers.datum.y;
    this.groups=new Map();
    this.gardens=villageGardens();
    this.leaves=new MeshLambertMaterial({vertexColors:true,side:DoubleSide});
    this.depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking,side:DoubleSide});
    // Negative UVs mark solid bark and the shaded interior of the canopy.
    const mask=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #ifdef USE_MAP
          vec4 texelLeaf=texture2D(map,vMapUv);
          if(vMapUv.x>=0.)diffuseColor*=texelLeaf;
        #endif
      `);
    };
    this.depth.onBeforeCompile=mask;
    this.leaves.onBeforeCompile=shader=>{
      mask(shader);
      this.material.onBeforeCompile(shader);
    };
    this.material=new MeshLambertMaterial({vertexColors:true,side:DoubleSide});
    this.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
        float haze=.00028+.065*max(0.,fogDensity-.0032);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-haze*haze*vFogDepth*vFogDepth));
      `);
    };
  }

  seed(tile){
    const {cos,sin}=Math;
    if(!this.natureRequested){
      this.natureRequested=true;
      for(const kind of ['banana','palm','tree','scrub','restinga','grass','shoreStones']){
        carregarEspecie(kind).then(d=>{if(d)this.last=null;});
      }
    }
    if(this.url && !this.atlas){
      this.atlas=new TextureLoader().load(this.url,texture=>{
        if(texture!==this.atlas)return;
        texture.colorSpace=SRGBColorSpace;
        for(const material of [this.leaves,this.depth]){
          material.map=texture;
          material.alphaTest=.39;
          material.needsUpdate=true;
        }
      });
    }
    const plants=[];
    tile.stones=[];
    const F=this.forward;
    for(const [u,v,kind,scale] of this.gardens){
      const x=this.origin.x+(v-46)*F.x-(u-429)*F.z;
      const z=this.origin.z+(v-46)*F.z+(u-429)*F.x;
      if(x<tile.x || x>=tile.x+64 || z<tile.z || z>=tile.z+64)continue;
      plants.push({x,z,y:this.sea+this.survey(x,z)-.08,kind,scale,
        angle:u*2.4,tint:new Color(0xe1eeb7)});
    }
    for(let i=0;i<16;i++)for(let j=0;j<16;j++){
      const a=tile.x+4*i,b=tile.z+4*j;
      const rnd=k=>randomAt(a,b,840+k);
      const x=a+.25+3.5*rnd(0),z=b+.25+3.5*rnd(1);
      const h=this.survey(x,z);
      if(!(h>.08))continue;
      const dx=x-this.origin.x,dz=z-this.origin.z;
      const u=429-F.z*dx+F.x*dz,v=46+F.x*dx+F.z*dz;
      if(riverBank(u,v) || onTrail(u,v))continue;
      const slope=Math.hypot(this.survey(x+2,z)-this.survey(x-2,z),
        this.survey(x,z+2)-this.survey(x,z-2))*.25;
      const sand=this.survey(x,z,null,true);
      const inVillageZone=u>370 && u<546 && v>52 && v<170;
      const reserved=inVillageZone && villageReserve(u,v);
      const footprint=inVillageZone && onVillageFootprint(u,v);
      const sv=inVillageZone?streetVAtCoord(u):0;
      // Village lawn 3D grass tufts & coastal slope restinga + boulders (matching 02-chegada-de-barco / 05-vista-aerea).
      if(inVillageZone && !footprint && v>sv+1.8 && slope<.75 && h>1.3 && sand<.48 && rnd(71)<.88){
        for(let g=0;g<3;g++){
          const gx=x+(rnd(72+g)-.5)*2.8,gz=z+(rnd(74+g)-.5)*2.8;
          const gdx=gx-this.origin.x,gdz=gz-this.origin.z;
          const gu=429-F.z*gdx+F.x*gdz,gv=46+F.x*gdx+F.z*gdz;
          if(onVillageFootprint(gu,gv))continue;
          const gh=this.survey(gx,gz);
          if(gh>1.3)plants.push({x:gx,z:gz,y:this.sea+gh-.04,kind:'grass',scale:.85+.55*rnd(76+g),
            angle:rnd(78+g)*6.283,tint:new Color().setHSL(.22+.05*rnd(80+g),.42,.56+.18*rnd(82+g))});
        }
      }
      if(inVillageZone && !footprint && v>56 && v<sv-2.0 && h>.40 && h<4.8 && (slope>.18 || u<394 || u>522)){
        const nearDock=[406,438,478,536].some(du=>Math.abs(u-du)<4.2) || (Math.abs(u-385)<4.2 && v<105);
        if(!nearDock){
          if(sand<=.95 && rnd(84)<.78){
            for(let k=0;k<3;k++){
              const ang=rnd(85+k)*6.283,ox=x+k*.65*cos(ang),oz=z+k*.65*sin(ang);
              const oh=this.survey(ox,oz);
              if(oh<.30 || this.survey(ox,oz,null,true)>.95)continue;
              const sc=.38+.24*rnd(87+k);
              tile.stones.push({x:ox,y:this.sea+oh-.08*sc,z:oz,angle:ang,scale:sc,
                tint:new Color(oh<1.2?0x7d766b:0xaba18e).multiplyScalar(.84+.26*rnd(89+k))});
            }
          }
          if(h>.75 && rnd(88)<.78){
            plants.push({x,z,y:this.sea+h-.015,kind:'restinga',scale:.82+.68*rnd(89),
              angle:rnd(90)*6.283,tint:new Color().setHSL(.20+.06*rnd(91),.38,.66+.14*rnd(92))});
          }
        }
      }
      if(reserved)continue;
      if(slope>1.85)continue;
      // Compact crowns occupy ledges. Keep continuous granite faces clear.
      if(slope>.92){
        if(h<6 || noise(x/13,z/13,978)+rnd(59)*.46<.52+slope*.13)continue;
        plants.push({x,z,y:this.sea+h-.62,kind:'tree',scale:.55+.33*rnd(5),
          angle:rnd(6)*6.283,tint:new Color(0x99b87a).multiplyScalar(.77+.45*rnd(8))});
        continue;
      }
      if(h<4.6 && sand>.025 && sand<.94 && rnd(20)<.82){
        // Small scree fans, with progressively finer fragments toward open sand.
        for(let k=0;k<5;k++){
          const angle=rnd(21+k)*6.283,spread=k*.38;
          const sx=x+spread*cos(angle),sz=z+spread*sin(angle);
          const y=bedHeight(sx,sz);
          if(y<.05 || this.survey(sx,sz,null,true)>.95)continue;
          const scale=(.17+.45*rnd(26+k))*(1-.62*sand)/(1+.47*k);
          tile.stones.push({x:sx,y:this.sea+y-.06*scale,z:sz,angle,scale,
            tint:new Color(y<.42?0x69635a:0xa19885).multiplyScalar(.78+.39*rnd(31+k))});
        }
      }
      if(h<1.35)continue;
      if(h<5.4 && sand>.05 && slope<.63 && (sand<.78 || h>2.5) &&
        noise(x/9,z/9,941)+.34*rnd(40)>.55){
        for(let k=0;k<4;k++){
          const angle=rnd(41+k)*6.283;
          const sx=x+k*.53*cos(angle),sz=z+k*.53*sin(angle);
          const y=bedHeight(sx,sz);
          if(y<1.25 || (y<2.4 && this.survey(sx,sz,null,true)>.8))continue;
          const scale=(.22+.42*rnd(45+k))*Math.min(1,y*.37);
          plants.push({x:sx,z:sz,y:this.sea+y-.12*scale,kind:'scrub',scale,angle,
            tint:new Color().setHSL(.18+.06*rnd(49+k),.35,.61+.19*rnd(53+k))});
        }
      }
      if(sand>.32 && h<2.85)continue;
      const village=((u-439)/84)**2+((v-125)/40)**2<1;
      const grove=noise(x/21,z/21,847);
      let kind;
      if(h<10 && slope<.47 && (sand>.2 || h<5) && rnd(2)<.19)kind='palm';
      else if(village)continue;
      else if(h<27 && slope<.52 && grove>.62 && rnd(3)<.48)kind='banana';
      else if(h<4 || rnd(4)>.51+.43*grove-.19*slope)kind='scrub';
      else kind='tree';
      const scale=.66+.69*rnd(5);
      plants.push({x,z,y:this.sea+h-.13,kind,scale,angle:rnd(6)*6.283,
        tint:new Color().setHSL(.13+.22*rnd(7),.38,.57+.4*rnd(8))});
      if(kind==='tree' && rnd(9)<.72){
        plants.push({x:x+.9,z:z+.75,y:this.sea+this.survey(x+.9,z+.75)-.2,kind:'scrub',scale:scale*1.34,
          angle:rnd(10)*6.283,tint:plants[plants.length-1].tint});
      }
    }
    tile.plants=plants;
  }

  update(tiles,eye,visible){
    for(const g of this.groups.values())for(const m of (g.meshes??[g.mesh]))if(m)m.visible=visible;
    if(!visible || (this.last && this.last.distanceToSquared(eye)<64))return;
    this.last=eye.clone();
    for(const group of this.groups.values())group.list.length=0;
    for(const tile of tiles){
      if(Math.abs(tile.x+32-eye.x)<100 && Math.abs(tile.z+32-eye.z)<100){
        for(const stone of tile.stones){
          if((stone.x-eye.x)**2+(stone.z-eye.z)**2>(22+stone.scale*78)**2)continue;
          const existingStone=this.groups.get('shoreStones');
          const loadedStone=obterEspecieCarregada('shoreStones');
          if(!existingStone || (!existingStone.glb && loadedStone)){
            const st=existingStone?.material?{material:existingStone.material}:granite(this.maps,true);
            if(existingStone && !existingStone.glb){
              for(const m of (existingStone.meshes??[existingStone.mesh])){m?.removeFromParent();m?.dispose();}
              existingStone.geo?.dispose();
            }
            const geo=loadedStone?.parts[0]?.geometria??granite(this.maps,true).geo;
            this.groups.set('shoreStones',{parts:[{geometria:geo,material:st.material}],geo,material:st.material,scaleNorm:loadedStone?.scaleNorm??1,usarTint:true,glb:Boolean(loadedStone),meshes:[],mesh:null,list:[]});
          }
          this.groups.get('shoreStones').list.push(stone);
        }
      }
      for(const plant of tile.plants){
        const {x,y,z,kind}=plant;
        const d=(x-eye.x)**2+(z-eye.z)**2+(y-eye.y)**2;
        if(kind==='scrub' && d>70**2 || kind==='banana' && d>92**2 || kind==='palm' && d>360**2)continue;
        if((kind==='grass' || kind==='restinga') && d>58**2)continue;
    if(kind==='grass')continue;
        if(kind==='tree' && d>340**2 && plant.scale<.85)continue;
        const lod=(kind==='grass' || kind==='restinga')?(d<24**2?0:1):(d<(kind==='palm'?38:21)**2?0:kind==='tree' && d>68**2?2:1);
        const key=kind+lod;
        const existing=this.groups.get(key);
        const skipGlb = kind === 'restinga';
        if(!existing || (!skipGlb && lod===0 && !existing.glb && obterEspecieCarregada(kind))){
          if(existing && !existing.glb){
            for(const m of (existing.meshes??[existing.mesh])){m?.removeFromParent();m?.dispose();}
            existing.geo?.dispose();
          }
          const spec = skipGlb
            ? { parts: [{ geometria: model(kind, lod), material: null }], scaleNorm: 1, usarTint: true, procedural: true }
            : obterGeometriaPorLod(kind,lod,model);
          this.groups.set(key,{parts:spec.parts,geo:spec.parts[0].geometria,scaleNorm:spec.scaleNorm,usarTint:spec.usarTint,glb:!spec.procedural,meshes:[],mesh:null,list:[]});
        }
        this.groups.get(key).list.push(plant);
      }
    }
    const obj=new Object3D();
    for(const [key,group] of this.groups){
      const {list,parts}=group;
      const cap=2**Math.ceil(Math.log2(Math.max(16,list.length)));
      if(!group.meshes.length || list.length>group.meshes[0].instanceMatrix.count){
        for(const m of group.meshes){m.removeFromParent();m.dispose();}
        group.meshes=[];
        for(let pIdx=0;pIdx<parts.length;pIdx++){
          const part=parts[pIdx];
          const mat=part.material??group.material??(part.geometria.attributes.uv?this.leaves:this.material);
          const m=new InstancedMesh(part.geometria,mat,cap);
          m.castShadow=m.receiveShadow=key.endsWith('0');
          if(m.castShadow)m.customDepthMaterial=part.depthMaterial??this.depth;
          m.name=parts.length>1?`Ilha Velha · ${key}[${pIdx}]`:'Ilha Velha · '+key;
          this.scene.add(m);
          group.meshes.push(m);
        }
        group.mesh=group.meshes[0]??null;
      }
      const normScale=group.scaleNorm??1;
      for(const m of group.meshes)m.count=list.length;
      for(let i=0;i<list.length;i++){
        const p=list[i];
        obj.position.set(p.x,p.y,p.z);
        obj.rotation.y=p.angle;
        // Alternate tall, narrow crowns with lower spreading trees.
        const aspect=p.kind==='tree'?1+.23*Math.sin(p.angle*3):1;
        const s=p.scale*normScale;
        obj.scale.set(s/aspect,s*aspect,s/aspect);
        if(group.material)obj.scale.set(s,s*(.39+.16*Math.cos(p.angle)),s*.74);
        obj.updateMatrix();
        for(const m of group.meshes){
          m.setMatrixAt(i,obj.matrix);
          if(group.usarTint!==false)m.setColorAt(i,p.tint);
        }
      }
      for(const m of group.meshes){
        m.instanceMatrix.needsUpdate=true;
        if(m.instanceColor)m.instanceColor.needsUpdate=true;
        m.computeBoundingSphere();
      }
    }
  }

  clear(tiles){
    if(this.atlas){
      this.atlas.dispose();
      this.atlas=null;
      for(const material of [this.leaves,this.depth]){
        material.map=null;
        material.alphaTest=0;
        material.needsUpdate=true;
      }
    }
    for(const tile of tiles)tile.plants=tile.stones=null;
    for(const group of this.groups.values()){
      if(!group.glb)group.material?.dispose();
      for(const m of (group.meshes??[group.mesh])){
        m?.removeFromParent();
        m?.dispose();
      }
      if(!group.glb)group.geo?.dispose();
    }
    this.groups.clear();
    this.last=null;
  }
}
