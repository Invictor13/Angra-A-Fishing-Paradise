import {AnimationMixer,BufferGeometry,Color,Float32BufferAttribute,Mesh,MeshStandardMaterial,
  Quaternion,SphereGeometry,Vector3} from 'three';

// Head in chest-local space, facing -Z. Sculpt sockets, cheekbones, lips and bridge
// on a continuous surface, with two morph targets for blinking and speech.
export function portrait(p,id,atlas){
  const positions=[],colors=[],indices=[],blink=[],speech=[],coords=[];
  const hair=[0x413126,0x78685e,0x271d1b,0x372924,0x291e1a,0x342820,0x402821][id];
  const tint=new Color(),skin=new Color(p.skin);
  function oval(x,y,z,w,h,d,tone,feature='',segments=12){
    const g=new SphereGeometry(1,segments,Math.max(7,segments*.7|0)),a=g.attributes.position;
    const offset=positions.length/3;
    for(let i=0;i<a.count;i++){
      const X=a.getX(i),Y=a.getY(i),Z=a.getZ(i);
      let u=x+X*w,v=y+Y*h,q=z+Z*d;
      tint.set(tone);
      if(feature==='face'){
        const jaw=Math.max(0,-Y);
        u*=1-(.28+.11*Math.sin(id*2))*jaw+.065*Math.sin(id*4);
        const mask=Math.max(0,-Z);
        const bump=(a,b,s,t)=>Math.exp(-(((Math.abs(u)-a)/s)**2+((v-b)/t)**2));
        const socket=bump(.041,.009,.028,.016);
        const nose=bump(0,-.013,.014,.042)+.63*bump(0,-.032,.019,.012);
        q-=mask*(.025*nose+.012*bump(.044,.033,.036,.015)+.012*bump(.053,-.02,.041,.022)
          +.021*bump(0,-.061,.051,.033)+.036*bump(0,-.103,.052,.024)-.009*socket);
        tint.copy(skin).multiplyScalar(.99-mask*.22*socket+.035*Math.sin(800*u)*Math.sin(1200*v));
      }
      if(feature==='hair')v-=.075*Math.max(0,Z)+.004*Math.sin(X*19)*Math.cos(Z*17);
      const photo=feature==='face' && Z<0;
      const row=id<4?0:1;
      const tx=.5-u*4.7;
      const ty=v>.009?.35-(v-.009)*4.15:.35+(.009-v)*5.72;
      coords.push((id%4+Math.min(.99,Math.max(.01,tx)))/4,
        1-(row+Math.min(.99,Math.max(.01,ty)))/2,photo?Math.min(1,-Z*2.1)*Math.max(0,Math.min(1,(.099-Math.abs(u))*50,(v+.135)*32)):0);
      positions.push(u,v,q);
      colors.push(tint.r,tint.g,tint.b);
      blink.push(0,feature==='eye'?-.98*(v-.009):0,0);
      speech.push(0,feature==='mouth'?-.009*(1-Y):0,0);
    }
    for(const i of g.index.array)indices.push(offset+i);
    g.dispose();
  }
  oval(0,-.148,.013,.064,.111,.068,p.skin);
  oval(0,0,0,.102,.145,.112,p.skin,'face',56);
  oval(0,.079,.012,.106,.082,.119,hair,'hair',28);
  for(const s of [-1,1]){
    oval(.097*s,-.012,0,.016,.034,.022,p.skin);
    oval(.107*s,-.011,-.008,.007,.018,.013,0x81452e);
    oval(.041*s,.009,-.096,.019,.0075,.008,0xe2d5b9,'eye');
    oval(.04*s,.009,-.103,.0068,.007,.0038,0x38271f,'eye');
    oval(.04*s,.009,-.106,.0036,.004,.002,0x151312,'eye');
    oval(.041*s,.028,-.108,.023,.004,.005,hair);
    oval(.009*s,-.037,-.132,.004,.002,.003,0x512a20);
  }
  oval(0,-.06,-.121,.031,.004,.005,0x682f27,'mouth',20);
  oval(0,-.066,-.119,.026,.004,.005,0xa15643,'mouth',20);
  if(id===1 || id===3)oval(0,-.052,-.122,.034,.006,.005,hair);
  if(id===2 || id===4 || id===6)oval(0,-.053,.094,.078,.139,.062,hair,'hair',20);
  if(p.role==='fish'||id===4){
    oval(0,.098,0,.227,.014,.221,0xd4ad71,'',32);
    oval(0,.127,0,.136,.085,.142,0xd4ab69,'',24);
    oval(0,.126,0,.138,.017,.144,0x614431,'',24);
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setAttribute('portraitUV',new Float32BufferAttribute(coords,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.morphTargetsRelative=true;
  geo.morphAttributes.position=[blink,speech].map(a=>new Float32BufferAttribute(a,3));
  const face=new Mesh(geo,new MeshStandardMaterial({vertexColors:true,roughness:.79}));
  if(atlas)face.material.onBeforeCompile=shader=>{
    shader.uniforms.faces=atlas;
    shader.uniforms.hasFace=atlas.ready;
    shader.vertexShader='attribute vec3 portraitUV; varying vec3 photoUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      photoUV=portraitUV;
    `);
    shader.fragmentShader='uniform sampler2D faces; uniform float hasFace; varying vec3 photoUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 portraitColor=texture2D(faces,photoUV.xy).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,portraitColor,photoUV.z*hasFace*.91);
    `);
  };
  face.position.y=.438;
  face.castShadow=face.receiveShadow=true;
  return face;
}

export function detailedResident(source,p,id,fabric,atlas){
  const rig=source.root.clone(true);
  rig.visible=true;
  rig.rotation.set(0,0,0);
  rig.position.set(0,0,0);
  const bones={},materials=[],skeletons=new Set();
  for(const name of ['Neck','Head','Pescador_Nadadeiras_Mesh'])rig.getObjectByName(name)?.removeFromParent();
  rig.traverse(part=>{
    if(part.isBone)bones[part.name]=part;
    if(!part.isSkinnedMesh)return;
    // Object3D.clone shares the player's skeleton. Bind a private copy by bone name.
    const skeleton=part.skeleton.clone();
    skeleton.bones=skeleton.bones.map(b=>rig.getObjectByName(b.name));
    part.bind(skeleton,part.bindMatrix);
    skeletons.add(part.skeleton);
    const shirt=part.name.includes('Camisa');
    const tone=shirt?p.shirt:part.name.includes('Bermuda')?0x38485b:p.skin;
    const mat=new MeshStandardMaterial({color:tone,roughness:.88});
    if(shirt)mat.onBeforeCompile=shader=>{
      shader.uniforms.cottonPhoto=fabric;
      shader.vertexShader='varying vec2 clothCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        clothCoord=uv;
      `);
      shader.fragmentShader='varying vec2 clothCoord; uniform sampler2D cottonPhoto;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        diffuseColor.rgb*=.68+.69*texture2D(cottonPhoto,clothCoord).g;
      `);
    };
    part.material=mat;
    materials.push(mat);
  });
  const face=portrait(p,id,atlas);
  bones.Chest.add(face);
  const mixer=new AnimationMixer(rig);
  const action=name=>mixer.clipAction(source.actions.get(name).getClip()).play();
  const idle=action('Idle_Stand'),walk=action('Walk');
  idle.time=id*.27;
  walk.timeScale=walk.getClip().duration*1.05/1.32;
  let blend=0;
  const axis=new Vector3(),direction=new Vector3(),q=new Quaternion(),parent=new Quaternion();
  function aim(bone,x,y,z){
    bone.updateWorldMatrix(true,false);
    bone.getWorldQuaternion(q);
    axis.set(0,1,0).applyQuaternion(q);
    direction.set(x,y,z).normalize().applyQuaternion(rig.getWorldQuaternion(parent));
    q.premultiply(parent.setFromUnitVectors(axis,direction));
    bone.parent.getWorldQuaternion(parent);
    bone.quaternion.copy(parent.invert().multiply(q));
  }
  const grip=new Vector3(),palm=new Vector3();
  const fingers=Object.values(bones).filter(b=>/^(Index|Middle|Ring|Pinky|Thumb)/.test(b.name));
  return {rig,grip,update(u,y,v,angle,time,dt,moving,speaking,turn){
    rig.visible=true;
    rig.position.set(u,y,-v);
    rig.rotation.y=angle+Math.PI;
    const size=.96+.05*Math.sin(id*5);
    rig.scale.set(size*(1+.09*Math.cos(id*3)),size,size*(1+.07*Math.sin(id*2)));
    blend+=(Number(moving)-blend)*(1-Math.exp(-dt*10));
    idle.setEffectiveWeight(1-blend);
    walk.setEffectiveWeight(blend);
    mixer.update(dt);
    const rhythm=time*1.9+id,breath=Math.sin(rhythm);
    face.rotation.set(.045+.025*breath+(speaking?.042*Math.sin(time*5):0),
      (p.role==='fish'?Math.max(-1,Math.min(1,turn)):0)+.09*Math.sin(time*.86+id),.028*Math.cos(rhythm*.61));
    face.morphTargetInfluences[0]=Math.max(0,(Math.sin(time*1.71+id)-.989)/.011);
    face.morphTargetInfluences[1]=speaking?.5+.45*Math.sin(time*18):0;
    if(p.role==='fish'||p.role==='shop'){
      const fish=p.role==='fish';
      for(const side of ['L','R']){
        const s=side==='L'?-1:1;
        aim(bones['UpperArm_'+side],s*.1,-1,fish?-.46:-.39);
        aim(bones['Forearm_'+side],fish?-s*.55:s*.12,fish?.22+.13*breath+s*.09:-.42+.13*breath,-1);
        aim(bones['Hand_'+side],fish?-s*.67:0,fish?.2:-.22,-1);
      }
      if(fish){
        for(const finger of fingers){
          const thumb=finger.name.startsWith('Thumb');
          finger.rotation.set(thumb?-.36:-.91,0,thumb?(finger.name.endsWith('L')?-.29:.29):0);
        }
        grip.set(0,0,0);
        for(const hand of [bones.Hand_L,bones.Hand_R]){
          hand.localToWorld(palm.set(0,.072,-.022));
          grip.add(rig.worldToLocal(palm));
        }
        grip.multiplyScalar(.5);
      }
    }
  },dispose(){
    rig.removeFromParent();
    mixer.stopAllAction();
    mixer.uncacheRoot(rig);
    face.geometry.dispose();face.material.dispose();
    for(const mat of materials)mat.dispose();
    for(const skeleton of skeletons)skeleton.dispose();
  }};
}
