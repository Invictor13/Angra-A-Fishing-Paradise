import {Group,Mesh,BoxGeometry,BufferGeometry,Float32BufferAttribute,Color,MeshStandardMaterial,
  InstancedMesh,MeshLambertMaterial,Object3D,PointLight,Vector3,Matrix4,Quaternion,Euler} from 'three';
import {IslandCollision} from './collision.js';
import {residents} from './ilha-velha-moradores.js';
import {randomAt,bedHeight} from './seabed-field.js';
import {DoubleSide,CanvasTexture,PlaneGeometry,MeshBasicMaterial,SRGBColorSpace,NoColorSpace,RepeatWrapping,TextureLoader,Vector2} from 'three';
import {clayTiles,fishingNet,ropes,canoe,ageWalls} from './ilha-velha-oficios.js';
import {islandAerialFogGLSL} from './ilha-velha-rochas.js';
import {buildColonialLanterns,addVillageLife} from './ilha-velha-detalhes.js';
import trailUrl from '../../modelos/Ambientes/ilha-velha/trilha-barro.webp';
import trailNormalUrl from '../../modelos/Ambientes/ilha-velha/trilha-barro-normal.webp';

// Survey coordinates: U runs along the beach, V inland. Model Z points seaward.
const plots=[
  [390,115,0x4897b2],[404,123,0xffd17b],[418,135,0x76c4ae],
  [432,144,0xf8eee0],[465,145,0xf1bf68],[487,144,0x77aba3],
  [408,145,0xca7253],[386,137,0xf4e0bd],
  [414,96,0x66b6a9,true],[445,109,0xc99366,true],[485,119,0x6293ad,true],
  [514,128,0x6ba69f,true]
];
const docks=[[406,68,96],[438,85,120],[478,96,131],[536,102,132]];
export const street=[[382,105],[401,112],[420,124],[434,134],[449,137],[470,133],[493,135],[514,138],[536,136]];
// Plant along fences and behind cottages, keeping the central gates, street, and upper alleys free.
export function villageGardens(){
  const beds=[];
  function streetV(u){
    let i=1;
    while(i<street.length-1 && u>street[i][0])i++;
    const [a,b]=street[i-1],[c,d]=street[i];
    const t=Math.max(0,Math.min(1,(u-a)/(c-a)));
    return b+t*(d-b);
  }
  for(const [u,v,,hut] of plots){
    if(hut)continue;
    for(const side of [-1,1]){
      for(let i=0;i<3;i++){
        const x=u+side*(1.85+i*.82);
        const minZ=streetV(x)+2.05;
        const z=Math.max(minZ,v-4.85-randomAt(u,i,865)*.38);
        if(z>v-3.55 || Math.abs(x-408)<1.4 || Math.abs(x-386)<1.4 || Math.abs(x-411.5)<1.8 || Math.abs(x-381.5)<1.8)continue;
        beds.push([x,z,'scrub',.36+.24*randomAt(u,i,866)]);
      }
      const x=u+side*6.85;
      if(!plots.some(([a,b])=>Math.abs(a-x)<5.6 && Math.abs(b-v)<6) && Math.abs(x-411.5)>1.8 && Math.abs(x-381.5)>1.8)
        beds.push([x,v+1.8,'banana',.86+.32*randomAt(u,side,867)]);
    }
  }
  return beds;
}
export function streetVAtCoord(u){
  let i=1;
  while(i<street.length-1 && u>street[i][0])i++;
  const [a,b]=street[i-1],[c,d]=street[i];
  const t=Math.max(0,Math.min(1,(u-a)/(c-a)));
  return b+t*(d-b);
}
export function onVillageFootprint(u,v){
  for(let i=1;i<street.length;i++){
    const [a,b]=street[i-1],[x,z]=street[i];
    const t=Math.max(0,Math.min(1,(u-a)/(x-a)));
    if(Math.hypot(u-a-t*(x-a),v-b-t*(z-b))<2.4)return true;
  }
  return plots.some(([x,z, ,hut])=>Math.abs(x-u)<(hut?3.6:4.6) && Math.abs(z-v)<(hut?3.4:5.4)) ||
    (Math.abs(u-449)<6.2 && Math.abs(v-151)<8.2) ||
    (Math.abs(u-402)<4.0 && Math.abs(v-86.5)<4.0) ||
    (Math.abs(u-538)<4.2 && Math.abs(v-142.5)<3.8) ||
    (Math.abs(u-411.5)<1.6 && v>116 && v<144) ||
    (Math.abs(u-381.5)<1.6 && v>104 && v<136) ||
    docks.some(([x,a,b])=>Math.abs(u-x)<2.6 && v>=a && v<b+5);
}
export function villageReserve(u,v){
  for(let i=1;i<street.length;i++){
    const [a,b]=street[i-1],[x,z]=street[i];
    const t=Math.max(0,Math.min(1,(u-a)/(x-a)));
    if(Math.hypot(u-a-t*(x-a),v-b-t*(z-b))<5.2)return true;
  }
  return plots.some(([x,z])=>Math.abs(x-u)<7.5 && Math.abs(z-v)<8.5) ||
    (u>378 && u<542 && v>104 && v<147 && plots.some(([x,z,,hut])=>!hut && Math.abs(x-u)<3.2 && v<z)) ||
    (u>376 && u<396 && v>52 && v<108) ||
    (Math.abs(u-402)<5.5 && Math.abs(v-86)<6) ||
    (Math.abs(u-538)<7.5 && Math.abs(v-142)<6.5) ||
    (Math.abs(u-411.5)<2.4 && v>116 && v<144) ||
    (Math.abs(u-381.5)<2.4 && v>104 && v<136) ||
    (Math.abs(u-449)<13 && Math.abs(v-151)<16) ||
    docks.some(([x,a,b])=>Math.abs(u-x)<4.5 && v>=a && v<b+5);
}

export function buildVillage(forest,photos){
  const {origin,forward:F,sea,survey}=forest;
  const root=new Group(),solid=new Group(),batches=new Map();
  const roofs=[],lines=[],buntingSpans=[],nightLights=[];
  const lanternPosts=[],pierLanterns=[],porchLanterns=[];
  root.name='Ilha Velha · Vila caiçara';
  root.position.set(origin.x-46*F.x+429*F.z,sea,origin.z-46*F.z-429*F.x);
  root.rotation.y=Math.atan2(-F.x,-F.z);
  root.updateMatrixWorld();
  solid.matrixAutoUpdate=false;
  solid.matrix.copy(root.matrixWorld);
  const point=new Vector3();
  function height(u,v){
    point.set(u,0,-v).applyMatrix4(root.matrixWorld);
    return survey(point.x,point.z);
  }
  const cube=new BoxGeometry().toNonIndexed(),matrix=new Matrix4(),rotation=new Quaternion();
  const scale=new Vector3(),tint=new Color(),euler=new Euler();
  function batch(key){
    if(!batches.has(key))batches.set(key,{positions:[],colors:[],uv:[]});
    return batches.get(key);
  }
  function box(key,u,y,v,w,h,d,color,rz=0,rx=0,yaw=0){
    const b=batch(key);
    matrix.compose(point.set(u,y,-v),rotation.setFromEuler(euler.set(rx,yaw,rz,'YXZ')),scale.set(w,h,d));
    tint.setHex(color);
    const {position,uv}=cube.attributes;
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(matrix);
      b.positions.push(point.x,point.y,point.z);
      b.colors.push(tint.r,tint.g,tint.b);
      const face=Math.floor(i/12),repeat=key==='tile'?2.8:2;
      b.uv.push(uv.getX(i)*(face===0?d:w)/repeat,uv.getY(i)*(face===1?d:h)/repeat);
    }
  }
  const timber=0xd5a373,white=0xfff6da;
  const rooms=[];
  const counter=new Vector3(),look=new Vector3(),toward=new Vector3();
  function streetVAt(u){
    let i=1;
    while(i<street.length-1 && u>street[i][0])i++;
    const [a,b]=street[i-1],[c,d]=street[i];
    const t=Math.max(0,Math.min(1,(u-a)/(c-a)));
    return b+t*(d-b);
  }
  function addStairs(u,topY,zStart,zTarget,width,key='rock',handrails=false,extendBack=0){
    const backLen=Math.max(0,extendBack);
    const runTotal=Math.max(.55,zStart-zTarget);
    const groundEnd=height(u,zTarget);
    const drop=topY-groundEnd;
    if(backLen>0){
      const midZ=(zStart+zStart+backLen)*.5;
      const foot=Math.min(topY-.8,height(u,midZ)-.4);
      for(const k of [key,'solid'])box(k,u,(topY+foot)*.5,midZ,width,topY-foot,backLen,k===key?0xe6dbc6:white);
    }
    if(drop<=.09){
      const foot=Math.min(topY-.6,groundEnd-.4);
      for(const k of [key,'solid'])box(k,u,(topY+foot)*.5,zStart-.25,width,topY-foot,.52,k===key?0xe3d6be:white);
      return zStart-.5;
    }
    const minTread=runTotal>3.5?.28:.32;
    const maxSteps=Math.max(2,Math.floor(runTotal/minTread));
    const steps=Math.max(2,Math.min(maxSteps,Math.ceil(drop/.175)));
    const hasLanding=steps>=8 && runTotal>4.2;
    const landingLen=hasLanding?.85:0;
    const tread=(runTotal-landingLen)/steps;
    const riser=drop/steps;
    const midStep=hasLanding?Math.floor(steps/2):-1;
    const matTint=key==='wood'?timber:0xe4d7c0;
    const skirtTint=key==='wood'?0x8b623f:0xb8ab93;
    let z=zStart;
    for(let i=0;i<steps;i++){
      if(i===midStep){
        const y=topY-i*riser;
        const f=Math.min(y-.7,height(u,z-landingLen*.5)-.45);
        for(const k of [key,'solid'])box(k,u,(y+f)*.5,z-landingLen*.5,width,y-f,landingLen+.04,k===key?matTint:white);
        z-=landingLen;
      }
      const y=topY-(i+1)*riser;
      const zMid=z-tread*.5;
      if(key==='wood'){
        box('wood',u,y-.065,zMid,width,.13,tread+.05,timber);
        box('solid',u,y-.065,zMid,width,.13,tread+.05,white);
        if(i%2===0 || i===steps-1){
          const postFoot=Math.min(y-.5,height(u,zMid)-.45);
          for(const s of [-1,1])box('wood',u+s*(width*.5-.12),(y+postFoot)*.5,zMid,.14,y-postFoot,.14,0x7d573a);
        }
      }else{
        const f=Math.min(y-.65,height(u,zMid)-.45);
        const hBox=Math.max(.36,y-f);
        box('rock',u,y-hBox*.5,zMid,width,hBox,tread+.04,i%2?matTint:0xd8cab2);
        box('solid',u,y-hBox*.5,zMid,width,hBox,tread+.04,white);
        if(width>2.5){
          for(const s of [-1,1])box('rock',u+s*(width*.5+.14),y-hBox*.5+.09,zMid,.28,hBox+.18,tread+.06,skirtTint);
        }
      }
      z-=tread;
    }
    if(handrails && steps>=5){
      const bottomY=height(u,z);
      const actualRun=Math.max(.35,zStart-z);
      const actualDrop=topY-bottomY;
      const midY=(topY+bottomY)*.5+.88;
      const midZ=(zStart+z)*.5;
      const slopeLen=Math.hypot(actualRun,actualDrop);
      // World -v maps to +Z, so descending toward the sea requires positive X-pitch.
      const pitch=Math.atan2(actualDrop,actualRun);
      for(const s of [-1,1]){
        const rx=u+s*(width*.5-.06);
        const postTopFoot=Math.min(topY-.15,height(rx,zStart-.08)-.15);
        const postBotFoot=Math.min(bottomY-.15,height(rx,z+.08)-.15);
        const postTopH=topY+.92-postTopFoot;
        const postBotH=bottomY+.92-postBotFoot;
        box('wood',rx,postTopFoot+postTopH*.5,zStart-.08,.11,postTopH,.11,timber);
        box('wood',rx,postBotFoot+postBotH*.5,z+.08,.11,postBotH,.11,timber);
        if(steps>=8){
          const midG=height(rx,midZ)-.15;
          const midPostTop=(topY+bottomY)*.5+.92;
          box('wood',rx,(midG+midPostTop)*.5,midZ,.11,midPostTop-midG,.11,timber);
        }
        box('wood',rx,midY,midZ,.09,.09,slopeLen+.16,timber,0,pitch);
        box('wood',rx,midY-.36,midZ,.06,.06,slopeLen+.06,timber,0,pitch);
      }
    }
    return z;
  }
  function interior(u,v,w,d,h,base,chapel,color){
    const front=v-d/2,opening=chapel?2.1:1.62,lintel=chapel?3.4:2.24;
    rooms.push({u,v,base,front});
    function block(key,x,y,z,width,height,depth,tone){
      box(key,u+x,base+y,v+z,width,height,depth,tone);
      box('solid',u+x,base+y,v+z,width,height,depth,white);
    }
    block('wood',0,-.058,0,w,.14,d,timber);
    block('plaster',0,h/2,d/2-.1,w,h,.2,color);
    for(const side of [-1,1]){
      block('plaster',side*(w/2-.1),h/2,0,.2,h,d,color);
      block('plaster',side*(w+opening)/4,h/2,-d/2+.1,(w-opening)/2,h,.2,color);
      box('wood',u+side*(opening/2+.045),base+lintel/2,front,.12,lintel,.32,timber);
    }
    block('plaster',0,(h+lintel)/2,-d/2+.1,opening,h-lintel,.2,color);
    box('wood',u,base+lintel+.06,front,opening+.24,.14,.32,timber);
    for(let i=-2;i<=2;i++)box('wood',u,base+h-.13,v+i*d/5,w,.2,.17,timber);
    if(chapel){
      for(const side of [-1,1])for(let i=0;i<5;i++){
        block('wood',side*2.35,.25,i*1.3-3.4,2.7,.48,.48,timber);
        box('wood',u+side*2.35,base+.68,v+i*1.3-3.59,2.7,.43,.085,timber);
      }
      block('plaster',0,.54,4,3.2,1.06,.9,white);
      box('wood',u,base+3.28,v+5.65,.25,3.6,.13,timber);
      box('wood',u,base+4,v+5.65,2,.22,.13,timber);
    }else if(u===404){
      counter.set(u,base+1.02,-v-.28).applyMatrix4(root.matrixWorld);
      block('wood',0,.52,.67,4.1,1,.78,timber);
      box('paint',u,base+1.06,v+.67,4.28,.09,.92,0xb98954);
      for(let i=0;i<3;i++){
        const y=.54+i*.72;
        box('wood',u,base+y,v+2.76,5.75,.095,.54,timber);
        for(let j=0;j<13;j++){
          const tint=[0x488d87,0xe4b254,0xa74934,0xe3d7b4][(i+j)%4];
          box('paint',u-2.52+j*.42,base+y+.21,v+2.76,.29,.32,.34,tint);
        }
      }
      for(const side of [-1,1])block('wood',side*2.85,.36,-.6,.84,.7,1.19,timber);
    }else{
      const side=u%4===0?1:-1;
      block('wood',side*1.71,.4,.14,1.6,.79,.95,timber);
      block('wood',side*1.71,.24,-.86,1.42,.46,.4,timber);
      block('wood',-side*2.52,.27,1.13,1.55,.54,2.33,timber);
      box('paint',u-side*2.52,base+.61,v+1.13,1.52,.16,2.3,color);
      box('plaster',u-side*2.52,base+.74,v+1.95,1.21,.16,.48,white);
    }
  }
  function house(u,v,color,hut=false,chapel=false){
    const w=chapel?9:hut?5.6:7.4,d=chapel?12:hut?5:6.6,h=chapel?6.5:3.1;
    const front=v-d/2;
    let base=1.64;
    if(!hut){
      for(let i=0;i<=Math.ceil(w);i++)for(let j=0;j<=Math.ceil(d);j++)
        base=Math.max(base,height(u-w/2+w*i/Math.ceil(w),front+d*j/Math.ceil(d))+.16);
    }
    const bottom=hut?base-.22:Math.min(...[-1,1].map(i=>height(u+i*w/2,front)))-.85;
    box('rock',u,(bottom+base)/2,v,w+.26,base-bottom,d+.24,0xf9f1dc);
    if(hut)for(const i of [-1,0,1])for(const j of [-1,1])
      box('wood',u+i*2.42,-.75,v+j*2.1,.23,4.8,.23,timber);
    if(hut){
      box('plaster',u,base+h/2,v,w,h,d,color);
      box('solid',u,(bottom+base+h)/2,v,w,base+h-bottom,d,white);
    }else interior(u,v,w,d,h,base,chapel,color);
    const pitch=.44,rise=w/2*Math.tan(pitch);
    roofs.push({u,v,run:(w/2+.58)/Math.cos(pitch),width:d+1.14,y:base+h+rise+.235,pitch});
    for(let i=0;i<10;i++){
      box('plaster',u,base+h+rise*(i+.5)/10,v,w*(1-i/10),rise/10+.01,d,color);
    }
    for(const side of [-1,1]){
      const half=w/2+.58;
      box('tile',u+side*half/2,base+h+rise+.12-half/2*Math.tan(pitch),v,half/Math.cos(pitch)+.08,.19,d+1.14,white,-side*pitch);
      box('wood',u+side*w*.49,base+h/2,front-.045,.18,h,.14,chapel?0xffd89b:timber);
    }
    box('tile',u,base+h+rise+.23,v,.24,.24,d+1.2,white);
    const shutterColors=[0x2c6e7f,0x3f7a58,0xb8593c,0x365b84,0xc48b3b];
    const trim=chapel?0xc49b63:hut?0x68432d:shutterColors[Math.abs(Math.round(u))%shutterColors.length];
    function opening(x,y,width,t){
      // Raised white colonial surround frame
      box('plaster',x,y,front-.058,width+.28,t+.28,.13,chapel?0xc8a469:white);
      box('wood',x,y,front-.14,width,t,.085,trim);
      if(x!==u){
        // Detailed shuttered colonial window with stone sill, muntin cross & hinged open shutters
        box('rock',x,y-t*.5-.10,front-.19,width+.36,.11,.26,0xe2d8c5);
        box('window',x,y,front-.20,width*.78,t*.80,.05,0x29383a);
        box('wood',x,y,front-.25,.058,t*.92,.055,white);
        box('wood',x,y,front-.25,width*.92,.058,.055,white);
        box('wood',x,y+t*.22,front-.245,width*.90,.038,.045,white);
        box('wood',x,y-t*.22,front-.245,width*.90,.038,.045,white);
        // Open colonial louvered wood shutters flanking each window
        for(const s of [-1,1]){
          const sx=x+s*(width*.5+0.26);
          box('wood',sx,y,front-.16,0.34,t*.96,0.055,trim,0,0,s*0.18);
          for(let l=-2;l<=2;l++)box('paint',sx,y+l*(t*.15),front-.195,0.28,0.04,0.02,0x243436,0,0,s*0.18);
          box('paint',x+s*(width*.5+0.08),y+t*.28,front-.18,0.06,0.08,0.04,0x272a2e);
          box('paint',x+s*(width*.5+0.08),y-t*.28,front-.18,0.06,0.08,0.04,0x272a2e);
        }
      }else{
        // Paneled colonial door with stone threshold, raised wood panels, transom & brass handle
        box('rock',x,y-t*.5+.04,front-.22,width+.34,.10,.34,0xd9cfbc);
        box('wood',x,y,front-.18,width*.92,t*.96,.065,trim);
        for(const py of [-0.30,0.26]){
          box('wood',x,y+t*py,front-.215,width*.68,t*.30,.045,0x4d3221);
        }
        box('paint',x+width*.30,y-.06,front-.235,0.07,0.16,0.04,0xd9b35a); // brass handle plate
        box('paint',x+width*.30,y-.06,front-.265,0.045,0.045,0.05,0xeed07e); // brass knob
        box('window',x,y+t*.5-.16,front-.215,width*.76,0.22,0.04,0x2c3c3e); // glass transom light
      }
    }
    const door=chapel?3.4:2.23;
    if(hut)opening(u,base+door/2,1.2,door);
    else {
      // Walk-in colonial houses & chapel: stone threshold, overhead transom & ajar wooden door leaf!
      const openW=chapel?2.1:1.62;
      box('rock',u,base+.04,front-.16,openW+.38,.09,.48,0xd9cfbc);
      box('wood',u,base+door-.02,front-.18,openW+.24,.10,.26,trim);
      if(!chapel){
        // Hinged paneled door swung open inward on the left jamb (leaves doorway fully walkable!)
        const leafW=.78;
        box('wood',u-openW*.5+.10,base+door*.5-.02,front+.42,leafW,door-.08,.07,trim,0,0,1.22);
        box('paint',u-openW*.5+.26,base+.96,front+.76,0.06,0.14,0.06,0xd9b35a);
      }
    }
    for(const side of [-1,1])opening(u+side*w*.32,base+(chapel?4.35:1.65),1,1.45);
    for(const side of [-1,1])for(const off of [-.24,.24]){
      const x=u+side*w/2,y=base+(chapel?3.6:1.65),z=v+off*d;
      box('plaster',x,y,z,.19,1.56,1.28,white);
      box('rock',x+side*.14,y-.82,z,.24,.10,1.44,0xe2d8c5); // side window sill
      box('window',x+side*.11,y,z,.08,1.34,1.08,0x334547);
      box('wood',x+side*.17,y,z,.075,1.34,.065,white);
      box('wood',x+side*.17,y,z,.075,.065,1.08,white);
      // Open side shutters on side walls
      for(const sz of [-1,1]){
        box('wood',x+side*.14,y,z+sz*.72,.055,1.34,.32,trim);
      }
    }
    if(!chapel){
      const porch=front-1.17;
      box('wood',u,base+2.32,porch,w,.14,.16,timber);
      for(let i=-3;i<=3;i++)box('wood',u+i*w/7,base+2.48,front-.69,.09,.11,1.48,timber,0,.21);
      // Full continuous veranda deck across both wings and center doorway.
      box('wood',u,base-.095,front-.62,w,.19,1.4,timber);
      box('solid',u,base-.095,front-.62,w,.19,1.4,white);
      if(!hut){
        const cFoot=Math.min(base-.8,height(u,porch)-.5);
        box('rock',u,(base+cFoot-.19)/2,front-.63,2.04,base-cFoot-.19,1.33,0xbca685);
        box('solid',u,(base+cFoot)/2,front-.63,2.04,base-cFoot,1.33,white);
      }else{
        for(const x of [u-1.1,u+1.1]){
          box('wood',x,-.75,porch+.2,.21,4.8,.21,timber);
        }
      }
      for(const side of [-1,1]){
        const span=w/2-1.37,x=u+side*(1+span/2);
        for(const y of [.2,.88])box('wood',x,base+y,porch,span,.09,.1,timber);
        for(let i=0;i<=8;i++)box('wood',x+span*(i/8-.5),base+.46,porch,.06,.92,.068,timber);
        box('solid',x,base+.38,porch,span,.99,.1,timber);
        if(!hut){
          const foot=Math.min(base-.8,height(x,porch)-.5);
          box('rock',x,(base+foot-.19)/2,front-.63,span+.16,base-foot-.19,1.33,0xbca685);
          box('solid',x,(base+foot)/2,front-.63,span+.16,base-foot,1.33,white);
        }
      }
      if(hut || u===390 || u===418){
        fishingNet(lines,u-w/2+.35,porch-.14,base+2.29,w/2-.65);
        for(let n=0;n<3;n++){
          const x=u-w/2+.51+n*.45;
          box('paint',x,base+1.97-.26*n,porch-.25,.12,.22,.12,n===1?0xffc450:0xe26336);
        }
      }
      // Rustic porch benches, covos (fish-trap cages) & hanging amber veranda lanterns.
      if(!hut && (u===390 || u===404 || u===418 || u===432)){
        box('wood',u-1.95,base+.38,front-.42,.92,.08,.40,0xa97c50);
        for(const lx of [-.34,.34])box('wood',u-1.95+lx,base+.19,front-.42,.09,.38,.32,0x7d5837);
        box('wood',u+1.65,base+.25,porch+.22,.56,.50,.56,0xb38a57);
        if(u===390)box('wood',u+1.65,base+.72,porch+.25,.48,.42,.48,0xa57c4a);
        // Hanging colonial wrought-iron lantern right of the doorway
        porchLanterns.push([u+1.1,base+1.98,porch-.14]);
      }
      // Rustic clay/plaster chimney on the blue cottage (390,115) matching 02-chegada-de-barco.
      if(u===390){
        box('plaster',u-2.1,base+h+1.35,v-1.2,.56,2.2,.56,0xc96b4d);
        box('rock',u-2.1,base+h+2.48,v-1.2,.68,.12,.68,0xe5d8c2);
      }
      box('tile',u,base+2.6,front-.66,w+.42,.14,1.56,white,.0,.21);
      for(const side of [-1,1]){
        const x=u+side*(w/2-.36);
        const low=hut?base:height(x,front-1.18);
        box('wood',x,(base+2.45+low)/2,front-1.18,.14,base+2.45-low,.14,timber);
      }
      if(hut){
        box('wood',u,base-.09,front-.7,w,.18,1.54,timber);
        box('solid',u,base-.09,front-.7,w,.18,1.54,white);
        // Wooden stairs down to the beach from the front of the stilt veranda.
        addStairs(u,base,porch-.16,porch-2.25,1.72,'wood',true);
      }
    }
    if(chapel){
      for(const side of [-1,1]){
        for(const x of [1.36,4.21]){
          box('plaster',u+side*x,base+3.23,front-.17,.29,6.46,.29,white);
          box('plaster',u+side*x,base+.32,front-.2,.45,.64,.42,0xdab478);
        }
        box('plaster',u+side*2.22,base+h+rise*.5,front-.21,4.96,.31,.35,white,-side*pitch);
      }
      box('plaster',u,base+h-.14,front-.16,9.46,.28,.36,white);
      for(let i=0;i<10;i++){
        const dy=(i-4.5)*.1;
        box('wood',u,base+7.32+dy,front-.15,2*Math.sqrt(.25-dy*dy),.102,.13,0x463322);
      }
      const x=u-5.55;
      box('plaster',x,base+4.5,front+1.55,2.9,11,3.1,white);
      box('solid',x,base+4.5,front+1.55,2.9,11,3.1,white);
      for(const y of [6.6,9.9])box('plaster',x,base+y,front+1.55,3.32,.28,3.52,0xdab478);
      box('wood',x,base+8.26,front-.05,1.36,2.14,.12,0x271c12);
      for(let j=0;j<9;j++)box('plaster',x,base+10.12+j*.19,front+1.55,2.9-j*.3,.2,3-j*.3,white);
      for(const [a,b,c] of [[x,base+12.3,front+1.55],[u,base+h+rise+1,front]]){
        box('wood',a,b,c,.14,1.9,.15,timber);
        box('wood',a,b+.29,c,1.1,.14,.15,timber);
      }
    }
    if(!hut){
      if(chapel){
        // Churchyard terrace landing (adro) + monumental two-flight stone staircase ending flush at the street edge.
        const adroZ=front-1.65;
        addStairs(u,base,adroZ,138.65,3.85,'rock',true,1.75);
      }else{
        const zStart=front-1.32;
        const backRow=u===408 || u===386;
        const sv=streetVAt(u);
        const zTarget=backRow?zStart-2.45:Math.max(sv+1.45,zStart-5.2);
        addStairs(u,base,zStart,zTarget,1.88,'rock',!backRow && base-height(u,zTarget)>1.2);
      }
    }
  }
  for(const plot of plots)house(...plot);
  house(449,151,white,false,true);
  for(const [u,start,end] of docks){
    const boat=u+(u===438?-2.65:2.65),along=start+4;
    canoe(batch('paint'),box,boat,along,u===406?0x277b85:u===438?0x39795b:u===478?0x315884:0xb35c3b);
    lines.push(boat,.54,-along+2.65,u+Math.sign(boat-u)*1.16,1.24,-start-.2);
    const len=end-start;
    box('solid',u,.89,(start+end)/2,2.55,.24,len,white);
    for(let i=0;i<len*4;i++)box('wood',u,.935,start+.125+i*.25,2.55,.15,.242,i%3?timber:0xf4d6a6);
    for(const s of [-1,1]){
      box('wood',u+s*.92,.74,(start+end)/2,.21,.26,len,timber);
      for(let v=start+.2;v<end;v+=3){
        box('wood',u+s*1.16,-1.35,v,.21,5.55,.21,timber);
        // Underwater intertidal oyster & barnacle clusters on every submerged pier piling (06-mergulho.png).
        for(let k=0;k<4;k++){
          const ang=k*1.57+v,oy=-.95+(k%3)*.42;
          box('rock',u+s*1.16+Math.cos(ang)*.13,oy,v+Math.sin(ang)*.13,.15,.22,.15,k%2?0x948c7c:0x767062);
        }
      }
    }
    // Rubber tire fender, mooring bollard & colonial lantern post at the outer head of each pier.
    box('paint',u+1.26,.78,start+1.8,.16,.58,.58,0x272a2e);
    box('wood',u+1.02,1.22,start+1.0,.22,.56,.22,0x5f422b);
    box('solid',u-.96,1.95,start+1.2,.20,2.20,.20,white);
    pierLanterns.push([u-.96,1.01,start+1.2]);
  }
  // Beached painted wooden canoes resting angled on the cove sand (02-chegada-de-barco.png).
  for(const [bu,bv,bcol,byaw,bpitch] of [[394,74,0xd69b3a,.42,.06],[424,98,0x2e7588,-.34,.04],[524,127.5,0x497d56,.28,.05]]){
    canoe(batch('paint'),box,bu,bv,bcol,height(bu,bv)+.14,byaw,bpitch);
  }
  // Open-air Rancho de Pesca on pilings directly beside Dock 1 (406), with hanging buoys, nets & fish traps.
  {
    const ru=401.9,rv=86.5,rw=5.6,rd=5.8,ry=1.01,rh=2.55;
    box('solid',ru,ry-.11,rv,rw,.22,rd,white);
    for(let i=0;i<22;i++)box('wood',ru,ry-.07,rv-rd/2+.13+i*(rd/22),rw,.14,rd/22-.01,i%2?timber:0xc69464);
    for(const sx of [-1,0,1])for(const sz of [-1,1]){
      const px=ru+sx*(rw/2-.24),pz=rv+sz*(rd/2-.24);
      box('wood',px,ry-1.5,pz,.21,3.2,.21,0x7d5638);
      if(sz===-1 || sx===-1 || sx===1)box('wood',px,ry+rh/2,pz,.17,rh,.17,0x8f6644);
    }
    for(const [bx,bz,bw,bd] of [[ru-rw/2+.16,rv,0.12,rd-.3],[ru,rv-rd/2+.16,rw-.3,0.12]]){
      box('wood',bx,ry+.86,bz,bw,.12,bd,timber);
      box('solid',bx,ry+.5,bz,bw+.08,1.0,bd+.08,white);
    }
    const rPitch=.38,rRise=(rw/2)*Math.tan(rPitch),rHalf=rw/2+.48;
    roofs.push({u:ru,v:rv,run:rHalf/Math.cos(rPitch),width:rd+.85,y:ry+rh+rRise+.14,pitch:rPitch});
    for(const s of [-1,1])box('tile',ru+s*rHalf/2,ry+rh+rRise+.04-rHalf/2*Math.tan(rPitch),rv,rHalf/Math.cos(rPitch)+.08,.16,rd+.85,white,-s*rPitch);
    box('tile',ru,ry+rh+rRise+.14,rv,.22,.22,rd+.9,white);
    fishingNet(lines,ru-rw/2+.3,rv-rd/2-.06,ry+rh-.12,rw-.6);
    for(let n=0;n<4;n++){
      const fx=ru-rw/2+.75+n*1.1;
      box('paint',fx,ry+1.98-.12*(n%2),rv-rd/2-.1,.16,.26,.16,[0xe25833,0xf2c144,0x347c98,0xd97d3a][n]);
    }
    // Stacked wooden fish crates / traps inside the shed
    for(const [cx,cy,cz] of [[ru-1.7,ry+.28,rv+1.4],[ru-1.7,ry+.82,rv+1.5],[ru-1.0,ry+.28,rv+1.7]]){
      box('wood',cx,cy,cz,.68,.54,.54,0x9e734c);
      box('solid',cx,cy,cz,.68,.54,.54,white);
    }
  }
  // Boatyard (Estaleiro) at Porto das Canoas (538, 142): open timber shelter with hull under construction on stocks.
  {
    const eu=538,ev=142.5,ew=6.2,ed=5.2,eh=2.9;
    const eb=Math.max(height(eu,ev),1.65);
    box('rock',eu,eb-.22,ev,ew+.2,.46,ed+.2,0xc7b99e);
    box('solid',eu,eb-.22,ev,ew+.2,.46,ed+.2,white);
    for(const sx of [-1,0,1])for(const sz of [-1,1]){
      box('wood',eu+sx*(ew/2-.22),eb+eh/2,ev+sz*(ed/2-.22),.19,eh,.19,0x7e5a3b);
    }
    const ePitch=.38,eRise=(ew/2)*Math.tan(ePitch),eHalf=ew/2+.5;
    roofs.push({u:eu,v:ev,run:eHalf/Math.cos(ePitch),width:ed+.9,y:eb+eh+eRise+.14,pitch:ePitch});
    for(const s of [-1,1])box('tile',eu+s*eHalf/2,eb+eh+eRise+.04-eHalf/2*Math.tan(ePitch),ev,eHalf/Math.cos(ePitch)+.08,.16,ed+.9,white,-s*ePitch);
    box('tile',eu,eb+eh+eRise+.14,ev,.22,.22,ed+.94,white);
    // Boat keel & hull raised onto sawhorses inside the Estaleiro
    for(const dz of [-1.2,1.2])box('wood',eu,eb+.28,ev+dz,1.4,.52,.18,0x8b623f);
    canoe(batch('paint'),box,eu,ev,0xc48b58,eb+.42);
  }
  // Connect each waterfront stilt hut directly to its adjacent wooden pier (and Peixaria 514,128 to east street).
  for(const [dockU,hutU,hutV] of [[406,414,96],[438,445,109],[478,485,119]]){
    const zBridge=hutV-2.5-.62;
    const uStart=dockU+1.26,uEnd=hutU-2.75;
    const span=uEnd-uStart;
    const steps=4;
    const stepW=span/steps;
    for(let i=0;i<steps;i++){
      const sx=uStart+(i+.5)*stepW;
      const sy=1.01+((i+1)/steps)*(1.64-1.01);
      box('wood',sx,sy-.075,zBridge,stepW+.05,.15,1.88,i%2?timber:0xe4b887);
      box('solid',sx,sy-.075,zBridge,stepW+.05,.15,1.88,white);
      if(i===1 || i===3){
        for(const sz of [-.78,.78])box('wood',sx,-1.1,zBridge+sz,.17,4.8,.17,timber);
      }
    }
  }
  // Timber boardwalk along the east side of Peixaria (514,128) connecting street (517.9,136.5) to its veranda.
  box('wood',517.9,1.64-.08,130.6,2.1,.16,12.2,timber);
  box('solid',517.9,1.64-.08,130.6,2.1,.16,12.2,white);
  for(const sz of [125.5,130.5,135.5])for(const sx of [517.0,518.8])box('wood',sx,.45,sz,.16,2.4,.16,0x7d5638);
  box('wood',516.8,1.64-.08,124.9,1.8,.16,1.4,timber);
  box('solid',516.8,1.64-.08,124.9,1.8,.16,1.4,white);
  // Keep gates open opposite doors, keep fences behind the street curb, and leave alleys/chapel clear.
  for(const [x,vHouse] of [[390,115],[404,123],[418,135],[465,145],[487,144]]){
    const idealZ=vHouse-5.25;
    for(const side of [-1,1]){
      const center=x+side*2.63;
      const z=Math.max(idealZ,streetVAt(center)+1.92);
      if(z>vHouse-3.55 || Math.abs(center-411.5)<1.6)continue;
      box('solid',center,height(center,z)+.45,z,2.38,1,.11,white);
      for(let j=0;j<10;j++){
        const a=x+side*(1.46+j*.25);
        const pz=Math.max(idealZ,streetVAt(a)+1.92);
        const y=height(a,pz);
        box('wood',a,y+.48,pz,.12,1.04+.07*Math.sin(j*2),.095,timber);
        if(j<9)for(const h of [.28,.78])box('wood',a+side*.125,y+h,pz+.08,.28,.095,.072,timber);
      }
    }
  }
  // Unified organic Voronoi 3D granite flagstones (matching BonfimWalkStone quality) across all cobble corridors.
  const joints=[];
  const cobbleSegments=[];
  const trailRoutes=[];
  function clipConvexPolyHalfPlane(poly,mx,mz,nx,nz){
    const out=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length];
      const da=(a[0]-mx)*nx+(a[1]-mz)*nz;
      const db=(b[0]-mx)*nx+(b[1]-mz)*nz;
      if(da<=0){
        out.push(a);
        if(db>0){
          const t=da/(da-db);
          out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
        }
      }else if(db<=0){
        const t=da/(da-db);
        out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
      }
    }
    return out;
  }
  function path(nodes,width,stepped=false,kind='cobble'){
    const targetKey=stepped?'rock':kind;
    for(let j=1;j<nodes.length;j++){
      const [x,z]=nodes[j-1],[a,c]=nodes[j],len=Math.hypot(a-x,c-z);
      if(len<.05)continue;
      if(stepped){
        const midSteps=Math.max(1,Math.ceil(len/.42));
        for(let i=0;i<midSteps;i++){
          const t0=i/midSteps,t1=(i+1)/midSteps,tm=(t0+t1)*.5;
          const u=x+(a-x)*tm,v=z+(c-z)*tm;
          point.set(u,0,-v).applyMatrix4(root.matrixWorld);
          const py=bedHeight(point.x,point.z)+.085;
          const yaw=Math.atan2(a-x,-(c-z));
          const tileLen=len/midSteps+.05;
          box(targetKey,u,py-.22,v,width,.44,tileLen,kind==='trail'?0x9c8e7a:0xc9cdc8,0,0,-yaw);
          box('solid',u,py-.22,v,width,.44,tileLen,white,0,0,-yaw);
        }
        continue;
      }
      if(kind==='cobble'){
        cobbleSegments.push({
          x0:x,z0:z,x1:a,z1:c,dx:a-x,dz:c-z,len2:len*len,halfW:width*.5,
          minU:Math.min(x,a)-width*.5-.65,maxU:Math.max(x,a)+width*.5+.65,
          minV:Math.min(z,c)-width*.5-.65,maxV:Math.max(z,c)+width*.5+.65,
        });
      }
    }
    if(!stepped && kind==='trail' && nodes.length>=2){
      trailRoutes.push({nodes,width});
    }
  }
  function buildDirtTrails(){
    if(!trailRoutes.length)return;
    const b=batch('trail');
    b.indices=[];
    b.trailCoord=[];
    const sampleGround=(u,v)=>{
      point.set(u,0,-v).applyMatrix4(root.matrixWorld);
      return bedHeight(point.x,point.z)-root.position.y;
    };
    const catmull=(p0,p1,p2,p3,t)=>{
      const t2=t*t,t3=t2*t;
      return .5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t2+(-p0+3*p1-3*p2+p3)*t3);
    };
    const pushPebble=(cu,cv,ry,radX,radZ,h,seed)=>{
      const nSeg=7;
      const col=0x8d8578;
      tint.setHex(col).multiplyScalar(.80+.34*seed);
      const yaw=seed*Math.PI*2;
      const cosY=Math.cos(yaw),sinY=Math.sin(yaw);
      const baseStart=b.positions.length/3;
      const topStart=baseStart+nSeg;
      const centerIdx=topStart+nSeg;
      for(let k=0;k<nSeg;k++){
        const a=(k/nSeg)*Math.PI*2;
        const wobble=.84+.26*randomAt(Math.round(cu*10)+k,Math.round(cv*10),965);
        const lx=Math.cos(a)*radX*wobble,lz=Math.sin(a)*radZ*wobble;
        const px=cu+(lx*cosY-lz*sinY);
        const pz=-cv+(lx*sinY+lz*cosY);
        const gy=sampleGround(px,-pz);
        b.positions.push(px,gy-.022,pz);
        b.colors.push(tint.r*.58,tint.g*.58,tint.b*.56);
        b.uv.push(px*.8,pz*.8);
        b.trailCoord.push(9.0,seed);
      }
      for(let k=0;k<nSeg;k++){
        const a=(k/nSeg)*Math.PI*2;
        const wobble=.84+.26*randomAt(Math.round(cu*10)+k,Math.round(cv*10),965);
        const lx=Math.cos(a)*radX*wobble*.72,lz=Math.sin(a)*radZ*wobble*.72;
        const px=cu+(lx*cosY-lz*sinY);
        const pz=-cv+(lx*sinY+lz*cosY);
        const gy=sampleGround(px,-pz);
        b.positions.push(px,gy+h*.72,pz);
        b.colors.push(tint.r,tint.g,tint.b);
        b.uv.push(px*.8,pz*.8);
        b.trailCoord.push(9.0,seed);
      }
      b.positions.push(cu,ry+h,-cv);
      b.colors.push(Math.min(1,tint.r*1.08),Math.min(1,tint.g*1.08),Math.min(1,tint.b*1.08));
      b.uv.push(cu*.8,-cv*.8);
      b.trailCoord.push(9.0,seed);
      // Right-handed Y-up winding: outer angle increases CW viewed from +Y.
      for(let k=0;k<nSeg;k++){
        const next=(k+1)%nSeg;
        b.indices.push(baseStart+k,topStart+k,topStart+next);
        b.indices.push(baseStart+k,topStart+next,baseStart+next);
        b.indices.push(centerIdx,topStart+next,topStart+k);
      }
    };
    const cols=10;
    let routeIdx=0;
    for(const {nodes,width} of trailRoutes){
      routeIdx++;
      // Resample smoothly along a Catmull-Rom curve so bends never show flat segment seams.
      const samples=[];
      for(let i=0;i<nodes.length-1;i++){
        const p0=nodes[Math.max(0,i-1)];
        const p1=nodes[i];
        const p2=nodes[i+1];
        const p3=nodes[Math.min(nodes.length-1,i+2)];
        const segLen=Math.hypot(p2[0]-p1[0],p2[1]-p1[1]);
        const steps=Math.max(3,Math.ceil(segLen/.55));
        for(let k=0;k<steps;k++){
          const t=k/steps;
          samples.push([catmull(p0[0],p1[0],p2[0],p3[0],t),catmull(p0[1],p1[1],p2[1],p3[1],t)]);
        }
      }
      samples.push([...nodes[nodes.length-1]]);
      const arcS=[0];
      for(let i=1;i<samples.length;i++){
        arcS.push(arcS[i-1]+Math.hypot(samples[i][0]-samples[i-1][0],samples[i][1]-samples[i-1][1]));
      }
      const totalLen=arcS[arcS.length-1];
      const baseVertex=b.positions.length/3;
      const skirtScale=1.30;
      const halfBase=width*.5;
      const pebbleJobs=[];
      for(let i=0;i<samples.length;i++){
        const [cu,cv]=samples[i];
        const prev=samples[Math.max(0,i-1)];
        const next=samples[Math.min(samples.length-1,i+1)];
        let tu=next[0]-prev[0],tv=next[1]-prev[1];
        const tl=Math.max(.001,Math.hypot(tu,tv));
        tu/=tl;tv/=tl;
        // Lateral normal in (u,v): with T=(1,0), N=(0,1) maps to -Z, giving +Y outward winding.
        const nu=-tv,nv=tu;
        const s=arcS[i];
        const centerH=sampleGround(cu,cv);
        const halfW=halfBase*(.94+.15*Math.sin(s*.37+routeIdx)+.08*Math.cos(s*.89-routeIdx*.7));
        const endFade=Math.min(1,s/.65,(totalLen-s)/.65);
        for(let k=0;k<=cols;k++){
          const uFrac=k/cols;
          const t=uFrac*2-1;
          const tNorm=t*skirtScale;
          const off=tNorm*halfW;
          const u=cu+nu*off,v=cv+nv*off;
          const rawH=sampleGround(u,v);
          const clampedH=centerH+Math.max(-.18,Math.min(.18,rawH-centerH));
          // Real 3D trail cross-section: gently crowned center, two recessed worn tracks, soft berms & sunken feathered skirt.
          const absT=Math.abs(tNorm);
          const rut=Math.exp(-Math.pow((absT-.24)/.15,2))*.013;
          const crown=Math.exp(-Math.pow(absT/.16,2))*.007;
          const berm=Math.exp(-Math.pow((absT-.76)/.14,2))*.016;
          const coreLift=.046-rut+crown+berm;
          const edgeDrop=Math.max(0,(absT-.78)/(skirtScale-.78));
          const skirtLift=coreLift*(1-edgeDrop*edgeDrop)-.024*(edgeDrop*edgeDrop);
          const micro=.008*Math.sin(s*2.7+tNorm*3.1)+.005*Math.cos(s*6.3-tNorm*4.9);
          const y=clampedH+skirtLift+micro*(1-edgeDrop*.6);
          const posZ=-v;
          b.positions.push(u,y,posZ);
          // Warm earthy vertex modulation: subtle darkening in worn foot tracks and slightly softer shoulders.
          const trackAO=1-.10*Math.exp(-Math.pow((absT-.24)/.18,2));
          const nVar=.94+.10*randomAt(Math.round(s*2)+routeIdx*100,k,960);
          const shade=trackAO*nVar*(.94+.06*endFade);
          b.colors.push(shade,shade,shade);
          b.uv.push(tNorm*halfBase*.85,s*.85);
          b.trailCoord.push(tNorm,s);
        }
        // Queue small half-buried 3D river pebbles & gravel stones organically along trail shoulders (emitted after ribbon indexing).
        if(i>1 && i<samples.length-2){
          const ps=randomAt(i,routeIdx,962);
          if(ps>.50){
            const side=randomAt(i,routeIdx,963)>.5?1:-1;
            const lat=(.56+.46*randomAt(i,routeIdx,964))*halfW*side;
            const pu=cu+nu*lat+(ps-.5)*.22;
            const pv=cv+nv*lat+(randomAt(i,routeIdx,966)-.5)*.22;
            const py=sampleGround(pu,pv)+.014;
            const rad=.045+.055*randomAt(i,routeIdx,967);
            const stretch=.75+.55*randomAt(i,routeIdx,968);
            pebbleJobs.push([pu,pv,py,rad,rad*stretch,.024+.022*randomAt(i,routeIdx,969),ps]);
          }
        }
      }
      const stride=cols+1;
      for(let i=0;i<samples.length-1;i++){
        for(let k=0;k<cols;k++){
          const a=baseVertex+i*stride+k;
          const bIdx=a+stride;
          const c=bIdx+1;
          const d=a+1;
          b.indices.push(a,bIdx,c);
          b.indices.push(a,c,d);
        }
      }
      for(const job of pebbleJobs)pushPebble(...job);
    }
  }
  function buildCobbleFlagstones(){
    if(!cobbleSegments.length)return;
    let minU=Infinity,maxU=-Infinity,minV=Infinity,maxV=-Infinity;
    for(const seg of cobbleSegments){
      minU=Math.min(minU,seg.minU);maxU=Math.max(maxU,seg.maxU);
      minV=Math.min(minV,seg.minV);maxV=Math.max(maxV,seg.maxV);
    }
    const sampleGround=(lx,lz)=>{
      point.set(lx,0,lz).applyMatrix4(root.matrixWorld);
      return bedHeight(point.x,point.z)-root.position.y;
    };
    const envelope=(u,v)=>{
      let best=-Infinity;
      for(let i=0;i<cobbleSegments.length;i++){
        const s=cobbleSegments[i];
        if(u<s.minU||u>s.maxU||v<s.minV||v>s.maxV)continue;
        const t=Math.max(0,Math.min(1,((u-s.x0)*s.dx+(v-s.z0)*s.dz)/s.len2));
        const d=Math.hypot(u-(s.x0+s.dx*t),v-(s.z0+s.dz*t));
        const margin=s.halfW-d;
        if(margin>best)best=margin;
      }
      if(best===-Infinity)return -1;
      const wave=.14*Math.sin(v*1.65+u*1.15)+.09*Math.cos(v*2.85-u*2.1);
      return best+wave*.44;
    };
    const stepU=.44,stepV=.41;
    const seeds=[],buckets=new Map();
    const bucketKey=(gx,gz)=>gx+','+gz;
    let row=0;
    for(let v=minV;v<=maxV;v+=stepV,row++){
      const uOff=(row%2)*(stepU*.5);
      let col=0;
      for(let u=minU+uOff;u<=maxU;u+=stepU,col++){
        const r1=randomAt(row,col,941);
        const r2=randomAt(row,col,942);
        const su=u+(r1-.5)*stepU*.64;
        const sv=v+(r2-.5)*stepV*.64;
        const env=envelope(su,sv);
        if(env<-.18)continue;
        if(env<.04 && randomAt(row,col,943)>.48)continue;
        const sx=su,sz=-sv;
        const sy=sampleGround(sx,sz);
        if(sy<.25)continue;
        const idx=seeds.length;
        seeds.push({x:sx,z:sz,y:sy,r:row,c:col});
        const key=bucketKey(Math.floor(sx),Math.floor(sz));
        if(!buckets.has(key))buckets.set(key,[]);
        buckets.get(key).push(idx);
      }
    }
    const palette=[
      new Color(0xa6a9a5),
      new Color(0xb2b3ad),
      new Color(0x959996),
      new Color(0xbdbcb5),
      new Color(0x9fa19c),
    ];
    const b=batch('cobble');
    b.indices=[];
    const R=.56;
    const baseRing=Array.from({length:8},(_,k)=>{
      const a=(k/8)*Math.PI*2;
      return [Math.cos(a)*R,Math.sin(a)*R];
    });
    for(let i=0;i<seeds.length;i++){
      const s=seeds[i];
      let poly=baseRing.map(([ox,oz])=>[s.x+ox,s.z+oz]);
      const gx=Math.floor(s.x),gz=Math.floor(s.z);
      let broken=false;
      for(let ox=-1;ox<=1 && !broken;ox++){
        for(let oz=-1;oz<=1;oz++){
          const list=buckets.get(bucketKey(gx+ox,gz+oz));
          if(!list)continue;
          for(let n=0;n<list.length;n++){
            const j=list[n];
            if(j===i)continue;
            const o=seeds[j];
            const dx=o.x-s.x,dz=o.z-s.z;
            const d2=dx*dx+dz*dz;
            if(d2>1.35 || d2<1e-6)continue;
            const d=Math.sqrt(d2);
            poly=clipConvexPolyHalfPlane(poly,(s.x+o.x)*.5,(s.z+o.z)*.5,dx/d,dz/d);
            if(poly.length<3){broken=true;break;}
          }
        }
      }
      if(broken || poly.length<3)continue;
      let cx=0,cz=0,dblArea=0;
      for(let k=0;k<poly.length;k++){
        const [ax,az]=poly[k],[bx,bz]=poly[(k+1)%poly.length];
        const cr=ax*bz-bx*az;
        dblArea+=cr;
        cx+=(ax+bx)*cr;
        cz+=(az+bz)*cr;
      }
      if(dblArea<=0)continue;
      const area=dblArea*.5;
      if(area<.028)continue;
      cx/=3*dblArea;
      cz/=3*dblArea;
      const rGap=randomAt(s.r,s.c,944);
      const rH=randomAt(s.r,s.c,945);
      const rTX=randomAt(s.r,s.c,946);
      const rTZ=randomAt(s.r,s.c,947);
      const rCol=randomAt(s.r,s.c,948);
      const rShade=randomAt(s.r,s.c,949);
      const gap=.019+.015*rGap;
      const outerRing=[];
      for(let k=0;k<poly.length;k++){
        const vx=poly[k][0]-cx,vz=poly[k][1]-cz;
        const len=Math.hypot(vx,vz);
        if(len<gap+.045){outerRing.length=0;break;}
        const sc=Math.max(.45,(len-gap)/len);
        outerRing.push([cx+vx*sc,cz+vz*sc]);
      }
      if(outerRing.length<3)continue;
      // Chamfer every corner so blocks look softly rounded & naturally worn.
      const rounded=[];
      for(let k=0;k<outerRing.length;k++){
        const a=outerRing[k],next=outerRing[(k+1)%outerRing.length];
        rounded.push([a[0]*.80+next[0]*.20,a[1]*.80+next[1]*.20]);
        rounded.push([a[0]*.20+next[0]*.80,a[1]*.20+next[1]*.80]);
      }
      const nPts=rounded.length;
      const slabH=.036+.024*rH;
      const tiltX=(rTX-.5)*.022;
      const tiltZ=(rTZ-.5)*.022;
      const baseColor=palette[Math.floor(rCol*palette.length)%palette.length];
      const shadeMul=.90+.20*rShade;
      const cr=baseColor.r*shadeMul,cg=baseColor.g*shadeMul,cb=baseColor.b*shadeMul;
      const uvScale=.58;
      const baseStart=b.positions.length/3;
      for(let k=0;k<nPts;k++){
        const [px,pz]=rounded[k];
        const gy=sampleGround(px,pz);
        b.positions.push(px,gy-.048,pz);
        b.colors.push(cr*.52,cg*.52,cb*.50);
        b.uv.push(px*uvScale,pz*uvScale);
      }
      const topStart=b.positions.length/3;
      let sumTopY=0;
      for(let k=0;k<nPts;k++){
        const [px,pz]=rounded[k];
        const vx=px-cx,vz=pz-cz;
        const len=Math.max(.001,Math.hypot(vx,vz));
        const bevel=Math.min(.026,len*.24);
        const tx=cx+vx*((len-bevel)/len);
        const tz=cz+vz*((len-bevel)/len);
        const gy=sampleGround(tx,tz);
        const ty=gy+slabH+(tx-cx)*tiltX+(tz-cz)*tiltZ;
        sumTopY+=ty;
        b.positions.push(tx,ty,tz);
        b.colors.push(cr,cg,cb);
        b.uv.push(tx*uvScale,tz*uvScale);
      }
      const centerIdx=b.positions.length/3;
      const centerGround=sampleGround(cx,cz);
      const centerY=Math.max(centerGround+slabH,sumTopY/nPts)+.014;
      b.positions.push(cx,centerY,cz);
      b.colors.push(Math.min(1,cr*1.05),Math.min(1,cg*1.05),Math.min(1,cb*1.05));
      b.uv.push(cx*uvScale,cz*uvScale);
      // Right-handed Y-up winding: outer angle increases CW viewed from +Y, so top cap is (center, next, k) and sides face outward.
      for(let k=0;k<nPts;k++){
        const next=(k+1)%nPts;
        b.indices.push(baseStart+k,topStart+k,topStart+next);
        b.indices.push(baseStart+k,topStart+next,baseStart+next);
        b.indices.push(centerIdx,topStart+next,topStart+k);
      }
    }
  }
  path(street,3);
  // Front-row cottage walks stop cleanly at each staircase foot.
  for(const [x,z] of [[390,115],[404,123],[418,135],[432,144],[465,145],[487,144]]){
    const sv=streetVAt(x),front=z-3.3,zStart=front-1.32;
    const zTarget=Math.max(sv+1.45,zStart-5.2);
    if(zTarget>sv+.4)path([[x,sv],[x,zTarget+.15]],1.6);
  }
  // Upper-row cottage walks route cleanly through open side alleys with flat stone steps (never clipping roofs).
  path([[382,105],[381.4,116]],1.55,false);
  path([[381.4,116],[381.4,130.5]],1.55,true);
  path([[381.4,130.5],[386,130.5]],1.55,false);
  path([[411.5,118.5],[411.5,127]],1.55,false);
  path([[411.5,127],[411.5,137.2]],1.55,true);
  path([[411.5,137.2],[408,137.2]],1.55,false);
  function wall(start,end,v0,slope,pierStart=true,pierEnd=true){
    const yaw=Math.atan(slope);
    for(let row=0;row<5;row++){
      let x=start;
      while(x<end-.01){
        const stone=randomAt(Math.round(x*100),row,869);
        const len=Math.min(end-x,x===start && row%2?.33:.48+.42*stone);
        const u=x+len*.5,v=v0+(u-start)*slope;
        const low=height(x,v0+(x-start)*slope),high=height(x+len,v0+(x+len-start)*slope);
        const angle=Math.atan2(high-low,len/Math.cos(yaw));
        const cap=row===4;
        const y=(low+high)*.5+row*.222-.06-(cap?.028:0);
        const tone=cap?0xf3dfb9:stone>.68?0xe6cfaf:stone>.32?0xbab4a5:0x988569;
        box('rock',u,y,v,Math.max(.03,Math.hypot(len/Math.cos(yaw),high-low)-.014),
          row===0?.54:cap?.15+.026*stone:.211,cap?.62:.43+.16*stone,tone,angle,0,yaw);
        if(cap){
          box('solid',u,y-.44,v,len/Math.cos(yaw),1.04,.57,white,angle,0,yaw);
          box('rock',u,y-.5,v,len/Math.cos(yaw)+.01,1,.39,0x695f4c,angle,0,yaw);
        }
        x+=len;
      }
    }
    for(const [flag,px,pv] of [[pierStart,start,v0],[pierEnd,end,v0+(end-start)*slope]]){
      if(!flag)continue;
      const py=height(px,pv);
      for(const k of ['rock','solid'])box(k,px,py+.48,pv,.68,1.35,.68,k==='rock'?0xded1ba:white,0,0,yaw);
      box('rock',px,py+1.19,pv,.78,.14,.78,0xf3dfb9,0,0,yaw);
    }
  }
  // Seaside parapet walls follow Rua das Canoas with clean stone-pier openings ONLY for the dock paths.
  wall(385,401,103.95,7/19,true,false);
  wall(401,404.3,109.84,12/19,false,true);
  wall(407.7,420,114.07,12/19,true,false);
  wall(420,434,121.65,10/14,false,false);
  wall(434,436.3,131.65,3/15,false,true);
  wall(439.7,449,132.79,3/15,true,false);
  wall(449,470,134.65,-4/21,false,false);
  wall(470,476.3,130.84,2/23,false,true);
  wall(479.7,493,131.68,2/23,true,false);
  wall(493,516.4,132.84,3/21,false,true);
  wall(519.4,534.0,135.42,-2/22,true,true);
  // Cais de pedra & Escadaria da Ponta Sul (388,59 -> 382,105).
  box('rock',388,.35,59,4.4,1.34,4.2,0xb8ab95);
  box('solid',388,.35,59,4.4,1.34,4.2,white);
  box('rock',388,1.03,59,4.5,.1,4.3,0xe4d7c0);
  for(const sx of [386.3,389.7])box('wood',sx,1.25,57.4,.22,.56,.22,0x7d5638);
  path([[388,61],[386,69],[383.5,80],[382,92]],2.35,true);
  path([[382,92],[382,105]],2.35,false);
  // Dock approaches along the waterfront (Porto das Canoas 536 uses stepped path cleanly; 406/438/478 stay smooth).
  for(const [x,,z] of docks){
    const topV=x===406?114.5:x===438?135:x===478?134.5:136;
    path([[x,z],[x,topV]],2.3,false);
  }
  // Trilha do Rio: shaded jungle footpath from Rua das Canoas (382,105) to the Ponte Rústica & Cachoeiras (165,199).
  path([[382,105],[368,110],[352,116],[334,124],[312,135],[288,149],[262,165],[236,178],[212,188],[192,190]],1.55,false,'trail');
  path([[192,190],[182,196],[172,199],[165,199]],1.55,true,'trail');
  // Trilha Leste: stepped climb out of Porto das Canoas (536,136) over the coastal ridge to the eastern beach cove (686,200).
  path([[536,136],[547,143],[558,150]],1.55,true,'trail');
  path([[558,150],[574,160],[594,171],[616,184],[634,193]],1.55,false,'trail');
  path([[634,193],[656,198]],1.55,true,'trail');
  path([[656,198],[676,199],[686,200]],1.55,false,'trail');
  buildCobbleFlagstones();
  buildDirtTrails();

  // Colonial wrought-iron street lamp posts along Rua das Canoas, the churchyard, and pier entrances.
  const lampSpecs=[
    [386,105.0,0],[397,111.2,1],[411.5,116.5,-1],[424,125.0,1],[438,133.5,-1],
    [453,136.0,-1],[470,132.0,1],[486,133.0,-1],[505,135.5,-1],[526,135.2,1],
    [445.5,140.2,1],[452.5,140.2,-1],
  ];
  for(const [lu,lv,side] of lampSpecs){
    const y0=height(lu,lv);
    const dir=side===0?1:side;
    box('solid',lu,y0+1.45,lv,.22,2.9,.22,white);
    lanternPosts.push([lu+dir*.54,y0+3.14,lv]);
  }

  // Festive colonial bunting garlands (bandeirinhas) overhead along Rua das Canoas, churchyard & piers.
  const garlandRoutes=[
    [[390,111.8,height(390,111.8)+3.4],[397,111.2,height(397,111.2)+3.1]],
    [[397,111.2,height(397,111.2)+3.1],[404,118.2,height(404,118.2)+3.5]],
    [[404,118.2,height(404,118.2)+3.5],[411.5,116.5,height(411.5,116.5)+3.1]],
    [[411.5,116.5,height(411.5,116.5)+3.1],[418,129.8,height(418,129.8)+3.5]],
    [[418,129.8,height(418,129.8)+3.5],[424,125.0,height(424,125.0)+3.1]],
    [[424,125.0,height(424,125.0)+3.1],[432,138.8,height(432,138.8)+3.5]],
    [[438,133.5,height(438,133.5)+3.1],[445.5,140.2,height(445.5,140.2)+3.1]],
    [[445.5,140.2,height(445.5,140.2)+3.1],[452.5,140.2,height(452.5,140.2)+3.1]],
    [[452.5,140.2,height(452.5,140.2)+3.1],[465,139.2,height(465,139.2)+3.5]],
    [[465,139.2,height(465,139.2)+3.5],[470,132.0,height(470,132.0)+3.1]],
    [[470,132.0,height(470,132.0)+3.1],[487,138.8,height(487,138.8)+3.5]],
    [[402-2.6,83.6,3.5],[402+2.6,83.6,3.5]],
  ];
  for(const [a,b] of garlandRoutes){
    const segs=12;
    const span=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const sag=Math.min(.65,span*.075);
    for(let i=0;i<segs;i++){
      const t0=i/segs,t1=(i+1)/segs;
      const p0=[a[0]+(b[0]-a[0])*t0,a[2]+(b[2]-a[2])*t0-Math.sin(Math.PI*t0)*sag,-(a[1]+(b[1]-a[1])*t0)];
      const p1=[a[0]+(b[0]-a[0])*t1,a[2]+(b[2]-a[2])*t1-Math.sin(Math.PI*t1)*sag,-(a[1]+(b[1]-a[1])*t1)];
      lines.push(...p0,...p1);
      if(i>0 && i<segs)buntingSpans.push({
        x:(p0[0]+p1[0])*.5,y:(p0[1]+p1[1])*.5,z:(p0[2]+p1[2])*.5,
        yaw:Math.atan2(p1[2]-p0[2],p1[0]-p0[0]),index:buntingSpans.length
      });
    }
  }

  // Street benches along the sea-wall promenade, barrels/crates, and terracotta flowerpots at entrances.
  for(const [bu,bv,byaw] of [[425,123.5,-.55],[457,134.8,.15],[497,134.0,-.12],[444.2,141.8,0]]){
    const by=height(bu,bv);
    box('wood',bu,by+.42,bv,1.45,.09,.48,0xa57449,0,0,byaw);
    box('wood',bu,by+.72,bv-.18,1.45,.28,.08,0x8d5e37,0,0,byaw);
    box('solid',bu,by+.36,bv,1.48,.74,.52,white,0,0,byaw);
    for(const lx of [-.56,.56])box('wood',bu+lx*Math.cos(byaw),by+.21,bv+lx*Math.sin(byaw),.11,.42,.42,0x6e4729,0,0,byaw);
  }
  for(const [pu,pv] of [[402.7,118.2],[405.3,118.2],[446.6,139.2],[451.4,139.2],[416.7,130.0],[419.3,130.0]]){
    const py=height(pu,pv);
    box('paint',pu,py+.22,pv,.38,.44,.38,0xb85b3b);
    box('paint',pu,py+.46,pv,.44,.08,.44,0xc86d49);
    box('paint',pu,py+.60,pv,.46,.28,.46,0x3f7b3a);
    box('paint',pu+.06,py+.78,pv,.14,.14,.14,0xe85d3c);
  }
  for(const [cu,cv] of [[401.2,118.8],[478.8,128.5],[535.2,131.5]]){
    const cy=cv<133 && cu>450 ? 1.01 : height(cu,cv);
    box('wood',cu,cy+.34,cv,.54,.68,.54,0x7d5333);
    box('paint',cu,cy+.54,cv,.57,.07,.57,0x2b3036);
    box('paint',cu,cy+.16,cv,.57,.07,.57,0x2b3036);
  }

  // Strategic warm PointLights + colonial lanterns, bakery, chicken coop & beach campfires (1 Group = preserves 14-child test invariant!).
  const lightsGroup=new Group();
  lightsGroup.name='Luzes noturnas';
  for(const [lu,lv,lyOff,dist] of [
    [401,114,3.4,34],[424,126,3.4,32],[449,141,4.2,36],[477,132,3.4,32],[516,134,3.4,32],[438,90,3.4,34]
  ]){
    const lgt=new PointLight(0xffbe6a,0,dist,1.7);
    lgt.position.set(lu,height(lu,lv)+lyOff,-lv);
    lgt.visible=false;
    lightsGroup.add(lgt);
    nightLights.push(lgt);
  }
  root.add(lightsGroup);
  const applyAerialFog=(mat,keyName)=>{
    if(keyName==='solid')return;
    const prev=mat.onBeforeCompile;
    const prevKey=mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey=()=>(prevKey?prevKey():keyName)+'-vvfog';
    mat.onBeforeCompile=(shader,renderer)=>{
      if(prev)prev.call(mat,shader,renderer);
      shader.uniforms.uAerialLevel={value:sea};
      if(!shader.vertexShader.includes('vAerialWorld')){
        shader.vertexShader='varying vec3 vAerialWorld;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vAerialWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
          #else
            vAerialWorld=(modelMatrix*vec4(transformed,1.)).xyz;
          #endif`
        );
      }
      if(!shader.fragmentShader.includes('uniform float uAerialLevel')){
        shader.fragmentShader='varying vec3 vAerialWorld;\nuniform float uAerialLevel;\n'+shader.fragmentShader;
      }
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',islandAerialFogGLSL);
    };
  };
  const colonialLanterns=buildColonialLanterns(lampSpecs,pierLanterns,porchLanterns,height,applyAerialFog);
  lightsGroup.add(colonialLanterns.group);
  const villageLife=addVillageLife(box,height,lightsGroup,nightLights,applyAerialFog);
  const batchMaterials={};
  for(const [key,b] of batches){
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(b.positions,3));
    geo.setAttribute('color',new Float32BufferAttribute(b.colors,3));
    geo.setAttribute('uv',new Float32BufferAttribute(b.uv,2));
    if(b.indices)geo.setIndex(b.indices);
    geo.computeVertexNormals();
    let [map,normalMap,roughnessMap]=photos?.[key]??[null,null,null];
    if(key==='cobble'){
      const [rockDiff,rockNorm,rockArm]=photos?.rock??[null,null,null];
      map=null;
      normalMap=rockNorm??null;
      roughnessMap=null;
      const mat=new MeshStandardMaterial({vertexColors:true,normalMap,roughness:.86,metalness:.03});
      if(normalMap)mat.normalScale=new Vector2(.72,.72);
      mat.onBeforeCompile=shader=>{
        if(rockDiff)shader.uniforms.stoneTex={value:rockDiff};
        if(rockArm)shader.uniforms.stoneArm={value:rockArm};
        const defs=(rockDiff?'#define VV_STONE_TEX\n':'')+(rockArm?'#define VV_STONE_ARM\n':'');
        shader.vertexShader='varying vec3 vStonePos;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvStonePos=(modelMatrix*vec4(transformed,1.)).xyz;'
        );
        shader.fragmentShader=defs+`
          varying vec3 vStonePos;
          #ifdef VV_STONE_TEX
            uniform sampler2D stoneTex;
          #endif
          #ifdef VV_STONE_ARM
            uniform sampler2D stoneArm;
          #endif
          float vvHash(vec2 p){vec3 n=fract(vec3(p.xyx)*vec3(.1031,.1077,.0973));n+=dot(n,n.yzx+33.33);return fract((n.x+n.y)*n.z);}
          float vvNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(vvHash(i),vvHash(i+vec2(1.,0.)),f.x),mix(vvHash(i+vec2(0.,1.)),vvHash(i+vec2(1.,1.)),f.x),f.y);}
          float vvFbm(vec2 p){return vvNoise(p)*.56+vvNoise(p*2.13+7.1)*.29+vvNoise(p*4.67-3.4)*.15;}
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float sMacro=vvFbm(vStonePos.xz*1.55);
          float sCrack=vvFbm(vStonePos.xz*4.8+sMacro*1.9);
          float sGrain=vvNoise(vStonePos.xz*34.+vStonePos.y*14.);
          float sMicro=vvNoise(vStonePos.xz*82.);
          #ifdef VV_STONE_TEX
            vec3 stA=texture2D(stoneTex,vStonePos.xz*.85).rgb;
            vec3 stB=texture2D(stoneTex,vStonePos.xz*2.45+vec2(2.3,4.1)).rgb;
            float stLuma=dot(stA*.58+stB*.42,vec3(.30,.58,.12));
            float crystal=smoothstep(.55,.85,stLuma);
            diffuseColor.rgb*=mix(.70,1.30,clamp(stLuma*1.48,0.,1.));
            diffuseColor.rgb+=vec3(.048,.050,.046)*crystal;
          #endif
          float fissure=1.-smoothstep(0.,.08,abs(sCrack-.5));
          float mica=smoothstep(.74,.94,sGrain*.6+sMicro*.4);
          diffuseColor.rgb*=mix(1.,.64,fissure*.62);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.58,mica*.42);
          diffuseColor.rgb*=.88+.22*sMacro+.13*(sGrain-.5);
          #ifdef VV_STONE_ARM
            float stoneAo=texture2D(stoneArm,vStonePos.xz*1.18).r;
            diffuseColor.rgb*=mix(.70,1.06,stoneAo);
          #endif
        `).replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          #ifdef VV_STONE_ARM
            roughnessFactor=clamp(texture2D(stoneArm,vStonePos.xz*1.18).g,.60,.94);
          #endif
        `);
      };
      applyAerialFog(mat,key);
      batchMaterials[key]=mat;
      const mesh=new Mesh(geo,mat);
      mesh.castShadow=false;
      mesh.receiveShadow=true;
      root.add(mesh);
      continue;
    }else if(key==='trail'){
      if(b.trailCoord)geo.setAttribute('trailCoord',new Float32BufferAttribute(b.trailCoord,2));
      if(typeof document!=='undefined'){
        const tl=new TextureLoader();
        const loadTex=(url,srgb)=>{
          const t=tl.load(url);
          t.colorSpace=srgb?SRGBColorSpace:NoColorSpace;
          t.wrapS=t.wrapT=RepeatWrapping;
          t.anisotropy=16;
          return t;
        };
        map=loadTex(trailUrl,true);
        normalMap=loadTex(trailNormalUrl,false);
      }
      const mat=new MeshStandardMaterial({vertexColors:true,map,normalMap,roughness:.92,metalness:.0});
      if(normalMap)mat.normalScale=new Vector2(1.75,1.75);
      mat.onBeforeCompile=shader=>{
        shader.vertexShader='attribute vec2 trailCoord; varying vec2 vTrail; varying vec3 vTrailWorld;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvTrail=trailCoord;\nvTrailWorld=(modelMatrix*vec4(transformed,1.)).xyz;'
        );
        shader.fragmentShader=`
          varying vec2 vTrail;
          varying vec3 vTrailWorld;
          float trHash(vec2 p){vec3 n=fract(vec3(p.xyx)*vec3(.1031,.1077,.0973));n+=dot(n,n.yzx+33.33);return fract((n.x+n.y)*n.z);}
          float trNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(trHash(i),trHash(i+vec2(1.,0.)),f.x),mix(trHash(i+vec2(0.,1.)),trHash(i+vec2(1.,1.)),f.x),f.y);}
          float trFbm(vec2 p){return trNoise(p)*.52+trNoise(p*2.17+5.3)*.28+trNoise(p*4.83-2.9)*.14+trNoise(p*9.71+1.7)*.06;}
          float trFoot(vec2 p,float side){
            p.x*=side;
            // Rounded heel + arched midfoot + wider forefoot/sole impression
            float heel=length((p-vec2(-0.008,-0.095))/vec2(0.044,0.056))-1.0;
            float sole=length((p-vec2(0.012,0.058))/vec2(0.058,0.092))-1.0;
            float arch=length((p-vec2(0.018,-0.022))/vec2(0.032,0.060))-1.0;
            return min(min(heel,sole),arch);
          }
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float trIsPebble=step(4.0,vTrail.x);
          float trBump=0.0;
          float trWet=0.0;
          float trFootIn=0.0;
          if(trIsPebble>.5){
            float pMac=trFbm(vTrailWorld.xz*2.8);
            float pGrn=trNoise(vTrailWorld.xz*42.+vTrailWorld.y*18.);
            diffuseColor.rgb=mix(vec3(.24,.21,.17),vec3(.48,.44,.38),pMac*.7+pGrn*.3)*(.88+.24*pGrn);
            trBump=.018*(pMac-.5)+.009*(pGrn-.5);
          }else{
            float tCross=vTrail.x;
            float sAlong=vTrail.y;
            float xM=tCross*0.775;
            float absT=abs(tCross);
            float nMacro=trFbm(vTrailWorld.xz*0.62);
            float nMed=trFbm(vTrailWorld.xz*2.65+vec2(4.1,1.9));
            float nFine=trNoise(vTrailWorld.xz*16.0);
            float nGrit=trNoise(vTrailWorld.xz*52.0);
            float nBlade=trNoise(vTrailWorld.xz*26.0+vec2(nMed*2.0,-nMed*1.5));
            // Feathered serrated grass-to-dirt edge so there is ZERO straight ruler cut!
            float edgeWarp=(nMed-.5)*.46+(nBlade-.5)*.22+(nMacro-.5)*.24;
            float edgeDist=absT+edgeWarp;
            if(edgeDist>1.04)discard;
            float grassFringe=smoothstep(.66,1.02,edgeDist);
            // Rich Atlantic Forest clay/loam base (desaturate orange texture into authentic earth)
            float texLuma=dot(diffuseColor.rgb,vec3(.30,.58,.12));
            vec3 soilDeep=vec3(.19,.125,.072);
            vec3 soilMid=vec3(.33,.225,.132);
            vec3 soilDust=vec3(.46,.34,.21);
            vec3 earth=mix(soilDeep,soilMid,smoothstep(.24,.74,nMacro*.55+nMed*.45));
            earth=mix(earth,soilDust,smoothstep(.58,.90,nMed*.6+nFine*.4)*(.45+.55*smoothstep(.25,.78,absT)));
            earth*=mix(.78,1.22,clamp(texLuma*1.35,0.,1.));
            // Two compacted darker footpath lanes
            float track=exp(-pow((absT-.24)/.19,2.));
            earth*=1.-.16*track;
            // Damp mud pockets & darker low hollows
            trWet=smoothstep(.58,.84,nMacro*.62+nMed*.38)*(.55+.45*track)*(1.-grassFringe);
            earth=mix(earth,earth*.58,trWet*.78);
            // Alternating left/right human footprints pressed into the worn clay!
            float bestIn=0.0,bestRim=0.0;
            for(int trk=0;trk<2;trk++){
              float trkSign=trk==0?1.0:-1.0;
              float stride=trk==0?0.64:0.78;
              float trkX=trk==0?0.13:-0.16;
              float baseCell=floor(sAlong/stride);
              for(int o=-1;o<=1;o++){
                float cid=baseCell+float(o);
                float h1=trHash(vec2(cid*1.31,float(trk)*17.3+3.1));
                float h2=trHash(vec2(cid*2.17+7.7,float(trk)*31.1+1.9));
                float skipThresh=trk==0?0.12:0.46;
                if(h1<skipThresh)continue;
                float footSide=mod(cid,2.0)*2.0-1.0;
                float fcX=trkX+footSide*0.095+(h1-.5)*0.065;
                float fcZ=(cid+0.5)*stride+(h2-.5)*0.11;
                vec2 d=vec2(xM-fcX,(sAlong-fcZ)*trkSign);
                if(abs(d.x)>0.16 || abs(d.y)>0.22)continue;
                float ang=footSide*(0.15+0.08*(h2-.5));
                float ca=cos(ang),sa=sin(ang);
                vec2 lp=vec2(d.x*ca-d.y*sa,d.x*sa+d.y*ca);
                float sdf=trFoot(lp,footSide);
                float depth=(trk==0?0.88:0.62)*(0.55+0.45*h2);
                float pIn=(1.0-smoothstep(-0.34,0.06,sdf))*depth;
                float pRim=smoothstep(-0.04,0.18,sdf)*(1.0-smoothstep(0.18,0.48,sdf))*depth;
                bestIn=max(bestIn,pIn);
                bestRim=max(bestRim,pRim);
              }
            }
            trFootIn=bestIn*(1.-grassFringe);
            float fRim=bestRim*(1.-grassFringe);
            // Pressed-in footprints darken & moisten soil; pushed-up rims catch sunlight
            earth*=1.-.32*trFootIn+.11*fRim;
            // Fine quartz grit, tiny gravel & embedded pebble flecks
            float grit=smoothstep(.76,.93,nFine*.42+nGrit*.58)*(1.-.6*grassFringe);
            vec3 gravelCol=mix(vec3(.48,.43,.36),vec3(.66,.61,.52),nGrit);
            earth=mix(earth,gravelCol,grit*.65);
            // Exposed small dark roots winding near the shaded trail borders
            float rootBand=smoothstep(.35,.78,absT)*smoothstep(.76,.90,sin(sAlong*1.9+xM*6.5+nMacro*5.2)*.5+.5)*smoothstep(.45,.75,nMed);
            earth=mix(earth,vec3(.16,.105,.060),rootBand*.68);
            // Scattered dry forest leaf litter tucked along trail shoulders
            float leafZone=smoothstep(.42,.82,absT)*(1.-grassFringe*.6);
            float leafMask=smoothstep(.79,.91,trNoise(vTrailWorld.xz*14.5+3.7)*0.6+nFine*0.4)*leafZone;
            vec3 leafCol=mix(vec3(.24,.21,.08),vec3(.44,.28,.11),nGrit);
            earth=mix(earth,leafCol,leafMask*.72);
            // Blend outer edge seamlessly into matching forest grass tone
            vec3 grassCol=mix(vec3(.11,.21,.048),vec3(.22,.33,.082),nMacro*.6+nBlade*.4);
            diffuseColor.rgb=mix(earth,grassCol,grassFringe*.82);
            // Combined height bump driving screen-space normal perturbation
            trBump=-0.028*trFootIn+0.013*fRim+0.014*(nMed-.5)+0.008*(nFine-.5)+0.005*(nGrit-.5)+0.012*grit+0.016*rootBand+0.009*leafMask-0.010*track;
          }
        `).replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          if(trIsPebble>.5){
            roughnessFactor=.78;
          }else{
            roughnessFactor=mix(.94,.36,trWet*.82);
            roughnessFactor=mix(roughnessFactor,.56,trFootIn*.70);
          }
        `).replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          vec3 tDpX=dFdx(vTrailWorld),tDpY=dFdy(vTrailWorld);
          vec2 tDh=vec2(dFdx(trBump),dFdy(trBump));
          vec3 tRx=cross(mat3(viewMatrix)*tDpY,normal);
          vec3 tRy=cross(normal,mat3(viewMatrix)*tDpX);
          float tDet=dot(mat3(viewMatrix)*tDpX,tRx);
          vec3 tGrad=sign(tDet)*(tDh.x*tRx+tDh.y*tRy)/max(1e-8,abs(tDet));
          float tFade=1.-smoothstep(22.,56.,distance(cameraPosition,vTrailWorld));
          normal=normalize(normal-tFade*tGrad/(1.+length(tGrad)));
        `);
      };
      applyAerialFog(mat,key);
      batchMaterials[key]=mat;
      const mesh=new Mesh(geo,mat);
      mesh.castShadow=false;
      mesh.receiveShadow=true;
      root.add(mesh);
      continue;
    }
    const mat=new MeshStandardMaterial({vertexColors:true,map,normalMap,roughnessMap});
    if(key==='lamp'){
      mat.emissive.setHex(0xffc76a);
      mat.emissiveIntensity=0;
      mat.roughness=.28;
    }else if(key==='window'){
      mat.emissive.setHex(0xffab4a);
      mat.emissiveIntensity=0;
      mat.roughness=.22;
    }
    if(key==='plaster')ageWalls(mat,photos?.rock?.[0]);
    if(key==='rock'){
      while(joints.length<b.uv.length)joints.push(.5,.5);
      geo.setAttribute('joint',new Float32BufferAttribute(joints,2));
      mat.onBeforeCompile=shader=>{
        shader.vertexShader='attribute vec2 joint; varying vec2 slab;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          slab=joint;
        `);
        shader.fragmentShader='varying vec2 slab;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 rim=min(slab,1.-slab);
          float edge=min(rim.x,rim.y);
          float aa=max(.003,fwidth(edge));
          float groove=1.-smoothstep(.014-aa,.014+aa,edge);
          diffuseColor.rgb*=1.-.62*groove*(1.-smoothstep(.06,.27,aa));
        `);
      };
    }
    if(key==='paint')mat.side=DoubleSide;
    mat.color.multiplyScalar(key==='plaster'?1.65:key==='wood'?2.1:1);
    applyAerialFog(mat,key);
    batchMaterials[key]=mat;
    const mesh=new Mesh(geo,mat);
    mesh.castShadow=mesh.receiveShadow=key!=='lamp' && key!=='window';
    (key==='solid'?solid:root).add(mesh);
  }
  cube.dispose();
  // Instanced festive triangular bunting flags (1 draw call for the whole village)
  const flagGeo=new BufferGeometry();
  flagGeo.setAttribute('position',new Float32BufferAttribute([-0.13,0,0, 0.13,0,0, 0,-0.25,0],3));
  flagGeo.computeVertexNormals();
  const flags=new InstancedMesh(flagGeo,new MeshLambertMaterial({side:DoubleSide}),Math.max(1,buntingSpans.length));
  flags.name='Bandeirinhas';
  const fObj=new Object3D();
  const flagPalette=[0xf4b942,0xd95d39,0x3ba89c,0xf7eed7,0xe76f51,0x52b788];
  const fTint=new Color();
  for(let i=0;i<buntingSpans.length;i++){
    const f=buntingSpans[i];
    fObj.position.set(f.x,f.y,f.z);
    fObj.rotation.set(0,-f.yaw,0);
    fObj.updateMatrix();
    flags.setMatrixAt(i,fObj.matrix);
    flags.setColorAt(i,fTint.setHex(flagPalette[i%flagPalette.length]));
  }
  if(buntingSpans.length)flags.instanceMatrix.needsUpdate=true;
  if(flags.instanceColor && buntingSpans.length)flags.instanceColor.needsUpdate=true;
  const caps=clayTiles(roofs),nets=ropes(lines);
  if(caps.material)applyAerialFog(caps.material,'caps');
  if(flags.material)applyAerialFog(flags.material,'flags');
  root.add(caps,nets,flags);
  let sign;
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas');
    canvas.width=768;canvas.height=100;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#164747';ctx.fillRect(0,0,768,100);
    ctx.strokeStyle='#f8dfa2';ctx.lineWidth=4;ctx.strokeRect(6,6,756,88);
    ctx.fillStyle='#fff0c2';ctx.font='bold 56px Georgia';ctx.textAlign='center';
    ctx.fillText('VENDA DO PESCADOR',384,69);
    const map=new CanvasTexture(canvas);
    map.colorSpace=SRGBColorSpace;
    sign=new Mesh(new PlaneGeometry(3.42,.45),new MeshBasicMaterial({map}));
    const shop=rooms.find(r=>r.u===404);
    sign.position.set(shop.u,shop.base+2.55,-shop.front+1.55);
    root.add(sign);
  }
  solid.updateMatrixWorld(true);
  const collider=new IslandCollision(solid);
  const locals=residents(street,rooms.find(r=>r.u===404),height,forest.cottonUrl,forest.residentSource);
  root.add(locals.mesh);
  function release(group){
    for(const mesh of group.children){mesh.dispose?.();mesh.geometry?.dispose();mesh.material?.dispose();}
  }
  release(solid);
  return {root,collider,rooms,counter,interaction(camera){
    if(!root.visible)return null;
    const conversation=locals.interaction(camera);
    if(conversation)return conversation;
    if(camera.position.distanceToSquared(counter)>6.25)return null;
    toward.subVectors(counter,camera.position);
    if(toward.y>0 || toward.y< -1.5)return null;
    toward.y=0;
    if(camera.getWorldDirection(look).dot(toward.normalize())>.44)
      return {trade:true,label:'para vender peixe'};
    return null;
  },detail(range,time=0,hour=9,eye){
    locals.update(root.visible?range:Infinity,time,hour,eye);
    caps.visible=range<145;
    nets.visible=range<120;
    flags.visible=range<140;
    const sunElev=Math.sin((hour-6)*Math.PI/12);
    const night=1-Math.max(0,Math.min(1,(sunElev+0.08)/0.38));
    if(batchMaterials.lamp)batchMaterials.lamp.emissiveIntensity=night*2.6;
    if(batchMaterials.window)batchMaterials.window.emissiveIntensity=night*0.92;
    colonialLanterns.setNight(night);
    villageLife.update(time,root.visible,night,range);
    const showLights=root.visible && night>0.02 && range<250;
    for(const lgt of nightLights){
      lgt.visible=showLights;
      if(showLights)lgt.intensity=night*32;
    }
  },dispose(){root.removeFromParent();locals.dispose();colonialLanterns.dispose();villageLife.dispose();sign?.material.map.dispose();release(root);}};
}
