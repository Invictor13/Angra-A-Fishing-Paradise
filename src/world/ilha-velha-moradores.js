import {detailedResident} from './ilha-velha-retrato.js';
import {InstancedMesh,InstancedBufferAttribute,SphereGeometry,MeshStandardMaterial,Vector3,Object3D,Color,Matrix4,TextureLoader,RepeatWrapping,SRGBColorSpace} from 'three';

const voices=[
  ['Bento','Como funciona a troca?','A cada cinco peixes vendidos, você ganha um ponto. Abra o caderno para escolher a melhoria.','Onde vendo?','Olhe para o balcão e use a opção de vender peixe.'],
  ['Dito','Veio cedo?','Com a praia quieta dá pra ver o cardume chegando. Antes do meio-dia já recolho a linha.','E depois?','Vou remendar a rede na varanda. Um furo pequeno vira um rasgo num instante.'],
  ['Lia','O que está olhando?','A sombra do trapiche. Os peixinhos se escondem ali, bem junto das estacas.','Alguma dica?','Na mochila você pode trocar a isca e conferir quais peixes ela atrai.'],
  ['Neco','Pesca até tarde?','Até as oito. Gosto de ver a cor da água mudar quando o sol baixa.','E a canoa?','Deixo amarrada aqui. Com a maré subindo, sempre dou uma folga na corda.'],
  ['Rosa','Onde fica a venda?','Procure a casa amarela com a placa verde. O Bento fica atrás do balcão.','O que ele compra?','O peixe que você guardou no viveiro. Seus recordes ficam no caderno.'],
  ['Caio','Conhece a cachoeira?','Conheço as quatro quedas. Lá de cima a gente escuta a água antes de enxergar o rio.','E a capela?','Siga o calçamento até a escadaria da torre branca.'],
  ['Iara','O que vale fotografar?','As canoas vistas da ponta do trapiche. De tarde o reflexo fica bonito.','Como guardo a foto?','Selecione a câmera na mochila rápida e use o comando de fotografar.']
];

// Routes are sections of the paved street, in island survey coordinates.
export function residents(street,shop,height,cottonUrl,source){
  const people=[
    {role:'shop',u:shop.u,v:shop.v+1.62,y:shop.base,shirt:0xf2dda3,skin:0xa96947},
    {role:'fish',u:406,v:68.68,y:1.01,shirt:0x527f96,skin:0xac6948,start:5,end:12},
    {role:'fish',u:437.22,v:85.65,y:1.01,shirt:0xd6a054,skin:0x87492f,start:7,end:18},
    {role:'fish',u:478,v:96.7,y:1.01,shirt:0xb65e46,skin:0xb77a50,start:14,end:20},
    {role:'walk',route:[street[0],street[1],[416,121.47]],shirt:0xb44737,skin:0x935538,start:6,end:19},
    {role:'walk',route:street.slice(2,4),shirt:0x4d9982,skin:0xb67651,start:8,end:17},
    {role:'walk',route:street.slice(5),shirt:0xf1cf81,skin:0x824b36,start:9,end:21}
  ];
  for(const person of people)if(person.route){
    person.length=0;
    person.segments=person.route.slice(1).map(([x,z],i)=>{
      const [u,v]=person.route[i],len=Math.hypot(x-u,z-v);
      person.length+=len;
      return {u,v,du:(x-u)/len,dv:(z-v)/len,len};
    });
  }
  const mesh=new InstancedMesh(new SphereGeometry(1,10,7),
    new MeshStandardMaterial({roughness:.86}),people.length*72);
  const cloth=new InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count),1);
  mesh.geometry.setAttribute('cloth',cloth);
  // Poly Haven Fabric Pattern 07 (CC0). Use the weave as a scalar, preserving shirt dyes.
  const fabric={value:null};
  let texture,faces,disposed=false;
  const atlas={value:null,ready:{value:0}};
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.cotton=fabric;
    shader.vertexShader='attribute float cloth; varying vec3 weave;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      weave=vec3(uv,cloth);
      if(cloth>0.){
        transformed.xz*=1.+.14*position.y+.44*position.y*position.y;
        transformed.y*=.91;
      }
    `);
    shader.fragmentShader='uniform sampler2D cotton; varying vec3 weave;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(weave.z>0.){
        vec3 thread=texture2D(cotton,weave.xy*vec2(1.5,.82)).rgb;
        float pattern=mix(.38,1.55,thread.g);
        diffuseColor.rgb*=mix(1.,pattern,weave.z);
      }
    `);
  };
  mesh.name='Moradores da Ilha Velha';
  mesh.castShadow=mesh.receiveShadow=true;
  const obj=new Object3D(),up=new Vector3(0,1,0),dir=new Vector3(),color=new Color();
  const frame=new Matrix4(),matrix=new Matrix4(),body=new Matrix4(),turnHead=new Matrix4();
  let count=0,last=-Infinity,lastHour=-1,now=0,active=null,fabricWeight=0;
  const eye=new Vector3(),target=new Vector3(),view=new Vector3(),inverse=new Matrix4();
  for(const p of people){p.head=new Vector3();p.delay=0;p.turn=0;}
  function piece(x,y,z,w,h,d,tone,axis){
    obj.position.set(x,y,z);
    obj.scale.set(w,h,d);
    if(axis)obj.quaternion.setFromUnitVectors(up,axis);
    else obj.quaternion.identity();
    obj.updateMatrix();
    mesh.setMatrixAt(count,matrix.multiplyMatrices(frame,obj.matrix));
    cloth.setX(count,fabricWeight);
    mesh.setColorAt(count++,color.setHex(tone));
  }
  function limb(x,y,z,a,b,c,r,tone){
    dir.set(a-x,b-y,c-z);
    const length=dir.length();
    piece((x+a)/2,(y+b)/2,(z+c)/2,r,length*.5+r*.32,r,tone,dir.normalize());
  }
  function draw(p,id,time,dt){
    const {role,shirt,skin}=p;
    const speaking=active===p && time<p.until;
    if(speaking)p.delay+=dt;
    let {u,v,y}=p,angle=0,step=0,moving=false;
    if(p.route){
      const distance=((time-p.delay)*1.05+id*13)%(2*p.length+8);
      const back=distance>=p.length+4;
      const pause=back?distance-2*p.length-4:distance-p.length;
      const turn=Math.max(0,Math.min(1,(pause-2.6)/1.4));
      let s=back?Math.max(0,2*p.length+4-distance):Math.min(p.length,distance);
      moving=s>0 && s<p.length && !speaking;
      if(moving)step=Math.sin(s*5.1)*(back?-1:1);
      for(const part of p.segments){
        if(s>part.len && part!==p.segments.at(-1)){s-=part.len;continue;}
        u=part.u+s*part.du;v=part.v+s*part.dv;
        angle=Math.atan2(part.du,-part.dv)+(back?Math.PI:0)+Math.PI*turn*turn*(3-2*turn);
        break;
      }
      y=height(u,v)+.067;
      if(speaking)step=0;
    }
    const fishing=role==='fish',breath=Math.sin(time*1.9+id),bob=.035*Math.abs(step)+.006*breath;
    if(role==='shop')angle=.13*Math.sin(time*.72);
    const delta=Math.atan2(eye.x-u,eye.z+v)-angle;
    const desired=speaking?Math.atan2(Math.sin(delta),Math.cos(delta)):0;
    p.turn+=(desired-p.turn)*Math.min(1,dt*6);
    if(!fishing)angle+=p.turn;
    frame.makeRotationY(angle);
    frame.scale(dir.setScalar(.96+.05*Math.sin(id*5)));
    frame.setPosition(u,y,-v);
    p.head.set(0,1.64+bob,.018).applyMatrix4(frame);
    const close=source && p.head.distanceToSquared(eye)<(p.actor?.rig.visible?16:13)**2;
    if(close){
      if(!p.actor){
        if(!faces && source.facesUrl)faces=new TextureLoader().load(source.facesUrl,t=>{
          if(disposed)return;
          t.colorSpace=SRGBColorSpace;
          atlas.value=t;atlas.ready.value=1;
        });
        p.actor=detailedResident(source,p,id,fabric,atlas);
        mesh.add(p.actor.rig);
      }
      p.actor.update(u,y,v,angle,time,dt,moving,speaking,p.turn);
    }else{
      if(p.actor)p.actor.rig.visible=false;
      const shorts=id%2?0x38485b:0x524637,hair=[0x46352a,0x675749,0x231b19,0x433528,0x241c18,0x251e19,0x462c1b][id];
      fabricWeight=fabric.value?(id%2?.48:.94):0;
      piece(0,1.18+bob,0,.201,.35,.132,shirt);
      piece(0,1.349+bob,0,.217,.119,.122,shirt);
      fabricWeight=0;
      piece(0,.91+bob,0,.205,.145,.144,shorts);
      piece(0,1.006+bob,0,.202,.029,.14,0x49342a);
      piece(0,1.012+bob,.139,.036,.021,.007,0xb69b6f);
      piece(0,1.48+bob,0,.078,.108,.079,skin);
      body.copy(frame);
      if(fishing)frame.multiply(turnHead.makeRotationY(Math.max(-1.1,Math.min(1.1,p.turn))));
      piece(0,1.64+bob,.018,.127,.166,.132,skin);
      piece(0,1.715+bob,-.014,.136,.112,.138,hair);
      piece(0,1.626+bob,.146,.024,.035,.025,skin);
      piece(0,1.561+bob,.052,.096,.091,.093,skin);
      const mouth=speaking?.012+.009*Math.sin(time*19):.004;
      piece(0,1.57+bob,.145,.037,mouth,.006,0x57261c);
      const blink=Math.sin(time*1.83+id*3.1)>.995;
      if(id===2 || id===4 || id===6)piece(0,1.62+bob,-.115,.105,.17,.078,hair);
      if(id===1 || id===3)piece(0,1.53+bob,.079,.093,.067,.062,hair);
      if(fishing || id===4){
        piece(0,1.75+bob,0,.27,.019,.27,0xd2a766);
        piece(0,1.786+bob,0,.152,.104,.15,0xdab77b);
        piece(0,1.788+bob,0,.156,.022,.155,shorts);
      }
      for(const side of [-1,1]){
        piece(side*.048,1.661+bob,.139,.021,blink?.002:.009,.006,blink?hair:0xe9d6b8);
        if(!blink)piece(side*.048,1.661+bob,.145,.008,.009,.004,0x251c18);
        limb(side*.024,1.684+bob+(speaking?.007:0),.141,side*.072,1.682+bob,.119,.006,hair);
        limb(side*.021,1.57+bob,.146,side*.042,1.575+bob+(speaking?.006:0),.136,.004,0x74372a);
        piece(side*.126,1.63+bob,0,.019,.037,.021,skin);
      }
      frame.copy(body);
      for(const side of [-1,1]){
        const x=side*.109,swing=step*side;
        limb(x,.93+bob,0,x,.49,.145*swing,.112,shorts);
        limb(x,.515,.145*swing,x,.105,.31*swing,.074,skin);
        piece(x,.487,.145*swing,.076,.078,.079,skin);
        piece(x,.152,.29*swing,.054,.103,.054,skin);
        piece(x,.069,.31*swing+.048,.079,.061,.149,0x47392d);
        const elbow=fishing?.13:-.14*swing,hand=fishing?.38:role==='shop'?.32:.04-.29*swing;
        const hx=fishing?.038*side:side*.274,hy=fishing?1.19+.038*breath:role==='shop'?1.09+.035*breath:.84;
        fabricWeight=fabric.value?.45:0;
        limb(side*.176,1.395+bob,0,side*.282,1.134,elbow,.084,shirt);
        fabricWeight=0;
        piece(side*.282,1.15,elbow,.061,.068,.06,skin);
        limb(side*.282,1.15,elbow,hx,hy,hand,.058,skin);
        piece(hx,hy,hand,.054,.075,.051,skin);
      }
    }
    if(fishing){
      const lift=1.95+.24*breath+.28*Math.max(0,Math.sin(time*.57+id))**8;
      const handY=close?p.actor.grip.y:1.16+.038*breath;
      const handZ=close?-p.actor.grip.z:.38;
      const slope=(lift-handY)/(3.06-handZ);
      limb(0,handY-.22*slope,handZ-.22,0,lift,3.06,.017,0x372917);
      limb(0,handY-.15*slope,handZ-.15,0,handY+.13*slope,handZ+.13,.024,0x805337);
      limb(0,lift,3.06,0,-1.08,3.66,.004,0xb1c1b6);
      piece(0,handY+.13*slope-.05,handZ+.13,.045,.048,.046,0xb9ac82);
    }
  }
  return {mesh,dispose(){disposed=true;texture?.dispose();faces?.dispose();for(const p of people)p.actor?.dispose();},interaction(camera){
    if(!mesh.visible)return null;
    eye.copy(camera.position);
    inverse.copy(mesh.parent.matrixWorld).invert();
    eye.applyMatrix4(inverse);
    camera.getWorldDirection(view).transformDirection(inverse);
    let best=null,score=.9;
    for(const [i,p] of people.entries()){
      if(!p.visible)continue;
      target.subVectors(p.head,eye);
      if(target.lengthSq()>(i===0?15:8))continue;
      const dot=target.normalize().dot(view);
      if(dot>score && (i!==0 || dot>.993)){score=dot;best=i;}
    }
    if(best===null)return null;
    const p=people[best],lines=voices[best];
    const question=p.next??1;
    return {label:lines[0]+' · '+lines[question],talk(){
      active=p;p.until=now+5;p.next=question===1?3:1;
      return lines[0]+' — '+lines[question+1];
    }};
  },update(range,time,hour,cameraPosition){
    mesh.visible=range<145;
    if(!mesh.visible)return;
    if(cottonUrl && !texture)texture=new TextureLoader().load(cottonUrl,t=>{
      if(disposed)return;
      t.wrapS=t.wrapT=RepeatWrapping;
      fabric.value=t;
    });
    now=time;
    const interval=range<55?1/30:1/12;
    if(time>=last && time-last<interval && Math.floor(hour)===lastHour)return;
    const dt=Math.min(.2,Math.max(0,time-last));
    last=time;lastHour=Math.floor(hour);
    count=0;
    if(cameraPosition)eye.copy(cameraPosition).applyMatrix4(inverse.copy(mesh.parent.matrixWorld).invert());
    for(let i=0;i<people.length;i++){
      const p=people[i];
      p.visible=p.role==='shop'||(hour>=p.start && hour<p.end);
      if(p.visible)draw(p,i,time,dt);
      else if(p.actor)p.actor.rig.visible=false;
    }
    mesh.count=count;
    mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor.needsUpdate=true;
    cloth.needsUpdate=true;
    mesh.computeBoundingSphere();
  }};
}
