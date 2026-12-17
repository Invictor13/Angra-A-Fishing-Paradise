import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,
  InstancedMesh,MeshLambertMaterial,Object3D,TextureLoader,SRGBColorSpace,
  MeshDepthMaterial,RGBADepthPacking} from 'three';
import {noise,randomAt,bedHeight} from './seabed-field.js';
import {granite} from './ilha-velha-rio.js';
import {riverRows} from './ilha-velha-aguas.js';
import {villageReserve,villageGardens} from './ilha-velha-vila.js';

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
function model(kind,lod){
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
  const palm=kind==='palm',banana=kind==='banana',bush=kind==='scrub';
  const height=palm?8.6:banana?2.3:bush?.45:6.8;
  const lean=palm?1.65:.28;
  const axis=t=>lean*t*(2-t);
  if(lod<2 && !bush){
    const sides=lod?4:8, rings=lod?2:6;
    function trunk(i,j){
      const t=j/rings,a=i*6.283185/sides,r=(banana?.15:palm?.21:.36)*(1.3-.68*t);
      return [axis(t)+r*cos(a),t*(height+1)-1,r*sin(a)];
    }
    for(let j=0;j<rings;j++)for(let i=0;i<sides;i++){
      const a=trunk(i,j),b=trunk(i+1,j),c=trunk(i+1,j+1),d=trunk(i,j+1);
      const bark=banana?0x889246:j%2?0x86684a:0x75573e;
      tri(a,d,c,bark);tri(a,c,b,bark);
    }
  }
  // Ground rosettes + upright scarlet heliconia stalks on close shrubs.
  if(bush && !lod){
    for(let i=0;i<16;i++){
      const angle=i*2.4,outer=i/16;
      function tip(t,k){
        const r=t*(.16+.63*outer),width=.105*k;
        return [.71+r*cos(angle)-width*sin(angle),
          .16+t*(.89-.5*outer)-.36*t*t*outer,.52+r*sin(angle)+width*cos(angle)];
      }
      for(let j=0;j<3;j++){
        const t=j/3,u=(j+1)/3;
        blade(tip(t,-1),tip(u,-1),tip(u,1),tip(t,1),3,t,u,0,1,i<5?0xff6037:0xcadf9a);
      }
    }
    for(let h=0;h<2;h++){
      const bx=.52+h*.34,bz=.38+h*.28;
      tri([bx-.03,.1,bz],[bx+.03,.1,bz],[bx,.95+h*.15,bz+.02],0x486d28);
      for(let b=0;b<4;b++){
        const by=.64+b*.11,dir=b%2?1:-1;
        tri([bx,by,bz],[bx+dir*.14,by+.09,bz+.03],[bx,by+.13,bz],b%2?0xe63b1f:0xff6624);
      }
    }
  }
  if(palm || banana){
    const count=lod?9:14,steps=lod?4:10;
    for(let i=0;i<count;i++){
      const a=i*2.4,f=i/count,L=(palm?4.6:2.35)*(.6+.4*f);
      const tint=f>.86?0xe1b375:i%2?0xf7ffe4:0xcce5bc;
      function leaf(t,k){
        const r=L*t,width=(palm?1.08:.61);
        return [lean+r*cos(a)-k*width*sin(a),
          height+L*t*(1.4-.83*f-t*(.64+.58*f))-Math.abs(k)*width*.45,
          r*sin(a)+k*width*cos(a)];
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
      if(u>370 && u<546 && v>52 && v<170 && villageReserve(u,v))continue;
      const slope=Math.hypot(this.survey(x+2,z)-this.survey(x-2,z),
        this.survey(x,z+2)-this.survey(x,z-2))*.25;
      if(slope>1.85)continue;
      // Compact crowns occupy ledges. Keep continuous granite faces clear.
      if(slope>.92){
        if(h<6 || noise(x/13,z/13,978)+rnd(59)*.46<.52+slope*.13)continue;
        plants.push({x,z,y:this.sea+h-.62,kind:'tree',scale:.55+.33*rnd(5),
          angle:rnd(6)*6.283,tint:new Color(0x99b87a).multiplyScalar(.77+.45*rnd(8))});
        continue;
      }
      const sand=this.survey(x,z,null,true);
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
    for(const {mesh} of this.groups.values())mesh.visible=visible;
    if(!visible || (this.last && this.last.distanceToSquared(eye)<64))return;
    this.last=eye.clone();
    for(const group of this.groups.values())group.list.length=0;
    for(const tile of tiles){
      if(Math.abs(tile.x+32-eye.x)<100 && Math.abs(tile.z+32-eye.z)<100){
        for(const stone of tile.stones){
          if((stone.x-eye.x)**2+(stone.z-eye.z)**2>(22+stone.scale*78)**2)continue;
          if(!this.groups.has('shoreStones'))this.groups.set('shoreStones',{...granite(this.maps,true),list:[]});
          this.groups.get('shoreStones').list.push(stone);
        }
      }
      for(const plant of tile.plants){
        const {x,y,z,kind}=plant;
        const d=(x-eye.x)**2+(z-eye.z)**2+(y-eye.y)**2;
        if(kind==='scrub' && d>70**2 || kind==='banana' && d>92**2 || kind==='palm' && d>360**2)continue;
        if(kind==='tree' && d>340**2 && plant.scale<.85)continue;
        const lod=d<(kind==='palm'?38:21)**2?0:kind==='tree' && d>68**2?2:1;
        const key=kind+lod;
        if(!this.groups.has(key))this.groups.set(key,{geo:model(kind,lod),list:[]});
        this.groups.get(key).list.push(plant);
      }
    }
    const obj=new Object3D();
    for(const [key,group] of this.groups){
      const {list,geo}=group;
      let mesh=group.mesh;
      if(!mesh || list.length>mesh.instanceMatrix.count){
        mesh?.removeFromParent();
        mesh?.dispose();
        mesh=group.mesh=new InstancedMesh(geo,group.material??(geo.attributes.uv?this.leaves:this.material),2**Math.ceil(Math.log2(Math.max(16,list.length))));
        mesh.castShadow=mesh.receiveShadow=key.endsWith('0');
        if(mesh.castShadow)mesh.customDepthMaterial=this.depth;
        mesh.name='Ilha Velha · '+key;
        this.scene.add(mesh);
      }
      mesh.count=list.length;
      for(let i=0;i<list.length;i++){
        const p=list[i];
        obj.position.set(p.x,p.y,p.z);
        obj.rotation.y=p.angle;
        // Alternate tall, narrow crowns with lower spreading trees.
        const aspect=p.kind==='tree'?1+.23*Math.sin(p.angle*3):1;
        obj.scale.set(p.scale/aspect,p.scale*aspect,p.scale/aspect);
        if(group.material)obj.scale.set(p.scale,p.scale*(.39+.16*Math.cos(p.angle)),p.scale*.74);
        obj.updateMatrix();
        mesh.setMatrixAt(i,obj.matrix);
        mesh.setColorAt(i,p.tint);
      }
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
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
    for(const {mesh,geo,material} of this.groups.values()){
      material?.dispose();
      mesh.removeFromParent();
      mesh.dispose();
      geo.dispose();
    }
    this.groups.clear();
    this.last=null;
  }
}
