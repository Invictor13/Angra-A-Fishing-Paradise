import {BufferGeometry,Float32BufferAttribute,Mesh,ShaderMaterial,DoubleSide,
  Group,InstancedMesh,IcosahedronGeometry,MeshLambertMaterial,MeshStandardMaterial,Object3D,Color,Points,
  Matrix4,Quaternion,Euler,BoxGeometry,Vector3} from 'three';
import {riverRows as rows} from './ilha-velha-aguas.js';
import {randomAt,bedHeight} from './seabed-field.js';
import {IslandCollision} from './collision.js';

export function granite(maps,coastal=false){
  const geo=new IcosahedronGeometry(1,1);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const r=1+.13*Math.sin(5*x+3*z)*Math.cos(4*y-z)+.07*Math.sin(9*z+y);
    p.setXYZ(i,x*r,Math.min(.74,y*r)+.14*x,z*r);
  }
  geo.computeVertexNormals();
  const material=new MeshLambertMaterial();
  const clock={value:0};
  material.userData.clock=clock;
  material.customProgramCacheKey=()=>coastal?'coastal-granite':'river-granite';
  material.onBeforeCompile=shader=>{
    shader.uniforms.granitePhoto={value:maps?.albedo};
    shader.uniforms.riverClock=clock;
    shader.vertexShader='varying vec3 granitePos; varying vec3 graniteAxis; varying float topFace;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      granitePos=(instanceMatrix*vec4(position,1.)).xyz;
      topFace=normal.y;
      graniteAxis=abs(normal);
    `);
    shader.fragmentShader='uniform sampler2D granitePhoto; uniform float riverClock; varying vec3 granitePos; varying vec3 graniteAxis; varying float topFace;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 st=granitePos*.43;
      vec3 w=graniteAxis*graniteAxis;
      vec3 grain=texture2D(granitePhoto,st.yz).rgb*w.x+texture2D(granitePhoto,st.xz).rgb*w.y+texture2D(granitePhoto,st.xy).rgb*w.z;
      float moss=smoothstep(.52,1.04,topFace*.68+grain.g*1.7+.23*sin(st.x*2.+st.z));
      diffuseColor.rgb*=.38+3.7*grain;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.31,.047)*(.24+grain.g*2.),moss*${coastal?'.12':'1.'});
      ${coastal?'':`
      // Animated solar caustic shimmer on wet & submerged emerald river boulders.
      vec2 cu=granitePos.xz*.85;
      float cA=sin(cu.x*3.4+riverClock*1.4+sin(cu.y*2.7-riverClock*1.1));
      float cB=sin(cu.y*3.9-riverClock*1.3+cos(cu.x*2.9+riverClock*.9));
      float net=pow(max(.0001,1.-abs(cA+cB)*.46),4.0);
      diffuseColor.rgb+=vec3(.16,.34,.22)*net*smoothstep(.15,.95,topFace)*.55;
      `}
    `);
  };
  return {geo,material};
}

// Scarlet & emerald bromeliad rosettes clinging to mossy riverside boulders.
function bromeliads(sites){
  const points=[],colors=[];
  for(let j=0;j<10;j++){
    const a=j*2.4,inner=j<4;
    const length=inner?.22:.42+(j%3)*.06;
    const col=inner?[0.78,0.12,0.10]:[0.14,0.36,0.09];
    const tip=inner?[0.94,0.28,0.14]:[0.32,0.52,0.14];
    for(let k=0;k<4;k++){
      const t=k/4,t2=(k+1)/4;
      const r0=t*length,r1=t2*length;
      const y0=t*(inner?.38:.24)-t*t*.12,y1=t2*(inner?.38:.24)-t2*t2*.12;
      const w=.042*(1-t*.7);
      const cx=Math.cos(a),cz=Math.sin(a),sx=-cz,sz=cx;
      points.push(r0*cx-w*sx,y0,r0*cz-w*sz,r1*cx,y1,r1*cz,r0*cx+w*sx,y0,r0*cz+w*sz);
      colors.push(...col,...tip,...col);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(points,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh=new InstancedMesh(geo,new MeshLambertMaterial({vertexColors:true,side:DoubleSide}),sites.length);
  const obj=new Object3D();
  sites.forEach(([x,y,z],i)=>{
    obj.position.set(x,y-.02,z);
    obj.rotation.set(.12*Math.sin(i),i*2.1,.12*Math.cos(i));
    obj.scale.setScalar(.75+randomAt(i,3,871)*.65);
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
  });
  mesh.receiveShadow=true;
  return mesh;
}

// Rustic river crossing bridge, lakeside pole-rail boardwalk, and waterfall stilt lookout cabin.
function waterfallStructures(forest,maps,riverRoot){
  const {origin:O,forward:F,sea,survey}=forest;
  const solidGroup=new Group();
  const toWorld=new Matrix4();
  const anchor=new Vector3(O.x-46*F.x+429*F.z,sea,O.z-46*F.z-429*F.x);
  toWorld.makeRotationY(Math.atan2(-F.x,-F.z));
  toWorld.setPosition(anchor);
  solidGroup.matrixAutoUpdate=false;
  solidGroup.matrix.copy(toWorld);

  const cube=new BoxGeometry().toNonIndexed(),mat=new Matrix4(),rot=new Quaternion(),scl=new Vector3(),pt=new Vector3(),col=new Color(),eul=new Euler();
  const batches={wood:{pos:[],col:[],uv:[]},solid:{pos:[],col:[],uv:[]},tile:{pos:[],col:[],uv:[]}};
  function addBox(key,u,y,v,w,h,d,hex,rz=0,rx=0,yaw=0){
    const b=batches[key];
    mat.compose(pt.set(u,y,-v),rot.setFromEuler(eul.set(rx,yaw,rz,'YXZ')),scl.set(w,h,d));
    col.setHex(hex);
    const {position,uv}=cube.attributes;
    for(let i=0;i<position.count;i++){
      pt.fromBufferAttribute(position,i).applyMatrix4(mat);
      b.pos.push(pt.x,pt.y,pt.z);
      b.col.push(col.r,col.g,col.b);
      b.uv.push(uv.getX(i)*w*.5,uv.getY(i)*h*.5);
    }
  }
  const hAt=(u,v)=>{
    pt.set(u,0,-v).applyMatrix4(toWorld);
    return survey(pt.x,pt.z);
  };
  const woodMain=0x8d6745,woodWet=0x6f5136,woodLight=0xa57c53,white=0xffffff;

  // Helper to build a rustic plank deck with log posts & two-tier pole railings between waypoints.
  function walkway(nodes,width,stepLen=.55){
    for(let s=1;s<nodes.length;s++){
      const [u0,v0,y0]=nodes[s-1],[u1,v1,y1]=nodes[s];
      const len=Math.hypot(u1-u0,v1-v0);
      const count=Math.max(2,Math.ceil(len/stepLen));
      const yaw=Math.atan2(u1-u0,-(v1-v0));
      const pitch=-Math.atan2(y1-y0,len);
      const nx=-(v1-v0)/len,nz=(u1-u0)/len;
      // Solid collision deck for the whole segment
      addBox('solid',(u0+u1)*.5,(y0+y1)*.5-.08,(v0+v1)*.5,width,.16,Math.hypot(len,y1-y0)+.15,white,0,pitch,yaw);
      for(let i=0;i<count;i++){
        const t=(i+.5)/count;
        const u=u0+(u1-u0)*t,v=v0+(v1-v0)*t,y=y0+(y1-y0)*t;
        const plankTone=i%3===0?woodWet:i%2?woodMain:woodLight;
        addBox('wood',u,y-.065,v,width,.13,len/count-.02,plankTone,0,pitch,yaw);
        if(i%5===0 || i===count-1){
          for(const side of [-1,1]){
            const pu=u+nx*side*(width*.5-.1),pv=v+nz*side*(width*.5-.1);
            const groundY=Math.min(y-.6,hAt(pu,pv)-.5);
            addBox('wood',pu,(y+groundY)*.5,pv,.17,y-groundY,.17,woodWet);
            addBox('wood',pu,y+.46,pv,.16,.96,.16,woodMain);
          }
        }
      }
      // Side stringer beams and two horizontal pole rails
      const span3d=Math.hypot(len,y1-y0)+.12;
      for(const side of [-1,1]){
        const off=side*(width*.5-.1);
        const mu=(u0+u1)*.5+nx*off,mv=(v0+v1)*.5+nz*off,my=(y0+y1)*.5;
        addBox('wood',mu,my-.16,mv,.14,.18,span3d,woodWet,0,pitch,yaw);
        addBox('wood',mu,my+.45,mv,.085,.085,span3d,woodLight,0,pitch,yaw);
        addBox('wood',mu,my+.86,mv,.10,.10,span3d,woodMain,0,pitch,yaw);
      }
    }
  }

  // 1. Ponte Rústica sobre o Rio (165, 199 -> 165, 215) with gentle center arch over the crystal gorge
  walkway([[165,198.5,6.68],[165,203,7.12],[165,207,7.32],[165,211,7.15],[165,215.5,6.88]],2.15,.46);

  // 2. Passarela do Lago da Mata (04-cachoeiras foreground) hugging the turquoise pool shore
  walkway([[165,215.5,6.88],[174,215.8,6.62],[186,221.5,6.52],[199,223.0,6.48],[212,221.2,6.52],[217.5,219.5,6.58]],2.05,.52);

  // 3. Cabana / Mirante sobre palafitas (218, 226) overlooking Lago da Mata & the waterfall drops
  {
    const cu=218.2,cv=226.4,cw=4.6,cd=4.2,cy=8.45,ch=2.45;
    // Wooden stairs from boardwalk (217.5, 219.5, y=6.58) up onto the cabin veranda (218, 223.2, y=8.45)
    const steps=10,sStart=219.6,sEnd=223.2;
    for(let i=0;i<steps;i++){
      const t=(i+.5)/steps;
      const sv=sStart+(sEnd-sStart)*t;
      const su=217.5+(cu-217.5)*t;
      const sy=6.58+(cy-6.58)*((i+1)/steps);
      addBox('wood',su,sy-.07,sv,1.6,.14,(sEnd-sStart)/steps+.06,i%2?woodMain:woodLight);
      addBox('solid',su,sy-.07,sv,1.6,.14,(sEnd-sStart)/steps+.06,white);
      if(i%3===0){
        const gf=Math.min(sy-.6,hAt(su,sv)-.4);
        for(const s of [-.7,.7])addBox('wood',su+s,(sy+gf)*.5,sv,.15,sy-gf,.15,woodWet);
      }
    }
    // Cabin stilt deck & railings
    addBox('wood',cu,cy-.08,cv,cw,.16,cd,woodMain);
    addBox('solid',cu,cy-.08,cv,cw,.16,cd,white);
    for(const sx of [-1,0,1])for(const sz of [-1,1]){
      const px=cu+sx*(cw*.5-.2),pz=cv+sz*(cd*.5-.2);
      const gf=Math.min(cy-1.2,hAt(px,pz)-.6);
      addBox('wood',px,(cy+gf)*.5,pz,.20,cy-gf,.20,woodWet);
      addBox('wood',px,cy+ch*.5,pz,.16,ch,.16,woodMain);
    }
    // Back timber shelter wall + side porch railings (open view toward the pool & waterfalls)
    addBox('wood',cu,cy+ch*.5,cv+cd*.5-.14,cw-.2,ch,.14,0x7e5a3b);
    addBox('solid',cu,cy+ch*.5,cv+cd*.5-.14,cw-.2,ch,.14,white);
    for(const side of [-1,1]){
      addBox('wood',cu+side*(cw*.5-.14),cy+.85,cv,.11,.11,cd-.2,woodLight);
      addBox('solid',cu+side*(cw*.5-.14),cy+.5,cv,.14,1.0,cd-.2,white);
    }
    // Pitched rustic roof
    const rPitch=.42,rRise=(cw*.5)*Math.tan(rPitch),rHalf=cw*.5+.45;
    for(const s of [-1,1]){
      addBox('tile',cu+s*rHalf*.5,cy+ch+rRise+.04-rHalf*.5*Math.tan(rPitch),cv,rHalf/Math.cos(rPitch)+.08,.15,cd+.8,0xa55b38,-s*rPitch);
    }
    addBox('tile',cu,cy+ch+rRise+.12,cv,.22,.22,cd+.85,0x8f4c2e);
  }

  for(const [k,b] of Object.entries(batches)){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(b.pos,3));
    g.setAttribute('color',new Float32BufferAttribute(b.col,3));
    g.setAttribute('uv',new Float32BufferAttribute(b.uv,2));
    g.computeVertexNormals();
    if(k==='solid'){
      const m=new Mesh(g,new MeshStandardMaterial({color:white}));
      solidGroup.add(m);
    }else{
      const map=k==='wood'?maps?.wood?.[0]:null;
      const m=new Mesh(g,new MeshStandardMaterial({vertexColors:true,...(map?{map}:{}),roughness:k==='wood'?.82:.9}));
      m.castShadow=m.receiveShadow=true;
      m.position.copy(anchor);
      m.rotation.y=Math.atan2(-F.x,-F.z);
      m.name='Ilha Velha · Mirante Cachoeira · '+k;
      riverRoot.add(m);
    }
  }
  cube.dispose();
  solidGroup.updateMatrixWorld(true);
  const collider=new IslandCollision(solidGroup);
  for(const m of solidGroup.children)m.geometry.dispose();
  return collider;
}
// A shared rosette with paired pinnae along each drooping frond.
function ferns(sites){
  const points=[],colors=[];
  for(let j=0;j<8;j++){
    const a=j*2.4,length=.54+j*.083;
    function leaf(t,w){
      return [length*t*Math.cos(a)-w*Math.sin(a),t*(1.9-.09*j)-t*t*1.12,
        length*t*Math.sin(a)+w*Math.cos(a)];
    }
    for(let k=0;k<10;k++){
      const t=k/10;
      for(const side of [-1,1]){
        const width=side*(.035+.14*Math.sin(t*Math.PI));
        points.push(...leaf(t,-.009*side),...leaf(t+.13,width),...leaf(t+.11,.009*side));
        colors.push(.043,.13,.018,.24,.39,.053,.082,.22,.031);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(points,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh=new InstancedMesh(geo,new MeshLambertMaterial({vertexColors:true,side:DoubleSide}),sites.length);
  const obj=new Object3D();
  sites.forEach(([x,y,z],i)=>{
    obj.position.set(x,y-.04,z);
    obj.rotation.y=i*2.4;
    obj.scale.setScalar(.75+randomAt(i,0,859)*.74);
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
  });
  mesh.receiveShadow=true;
  return mesh;
}

export function buildRiver(forest,maps){
  const sites=[],depths=[],bromSites=[];
  const root=new Group(),pos=[],flow=[],indices=[],rocks=[],spray=[];
  root.name='Ilha Velha · Rio';
  const {origin,forward:F,sea,survey}=forest;
  const segments=8;
  let impact=-100,travel=0;
  for(let i=0;i<rows.length;i++){
    const [u,v,nx,nz,h,r,s]=rows[i];
    const drop=i?rows[i-1][4]-h:0;
    const fall=Math.min(1,drop*3);
    if(fall>.7)impact=s;
    travel+=Math.hypot(drop,.5)/(1+fall*5);
    const foam=Math.exp(-(s-impact)*.18);
    const cx=origin.x+(v-46)*F.x-(u-429)*F.z;
    const cz=origin.z+(v-46)*F.z+(u-429)*F.x;
    const dx=nz*F.x-nx*F.z,dz=nz*F.z+nx*F.x;
    if(i%4===0 && s<365){
      for(const side of [-1,1]){
        const off=side*r*(1.03+.45*randomAt(i,side,861));
        const x=cx+dx*off,z=cz+dz*off,y=survey(x,z);
        if(fall>.3 || Math.hypot(survey(x+.5,z)-survey(x-.5,z),survey(x,z+.5)-survey(x,z-.5))>1.1)continue;
        if(randomAt(i,side,862)<.29){
          const size=.6+randomAt(i,side,863)*1.1;
          rocks.push([x,sea+y-size*.27,z,size,0]);
        }else if(y>h+.13 && Math.abs(survey(x+.6,z)-y)<.65){
          sites.push([x,sea+y,z]);
          if(randomAt(i,side,872)<.38)bromSites.push([x+(randomAt(i,side,873)-.5)*1.1,sea+y+.14,z+(randomAt(i,side,874)-.5)*1.1]);
        }
      }
    }
    if(fall<.7 && s-impact<.61){
      for(let j=0;j<72;j++){
        const off=(randomAt(i,j,856)-.5)*r*1.4;
        const drift=.5+randomAt(i,j,857)*3.6;
        spray.push(cx+dx*off-dz*drift,sea+h,cz+dz*off+dx*drift);
      }
    }
    for(let k=0;k<=segments;k++){
      const across=k*2/segments-1;
      const offset=r*across*1.11*(1+fall*(.056*Math.sin(s*1.4)+.082*Math.sin(s*.8+across)));
      const x=cx+dx*offset,z=cz+dz*offset;
      const depth=h-survey(x,z);
      depths.push(depth);
      // Project the falling sheet away from the steep triangulated rock face.
      const push=fall*(1.43+.37*Math.sin(across*13.+s*.21)+.22*Math.cos(s*1.23+across*4.));
      pos.push(x-dz*push,sea+h,z+dx*push);
      flow.push(across,travel,fall,foam);
      const j=i*(segments+1)+k;
      const prev=j-segments-1;
      if(i && k)indices.push(prev-1,j-1,j,prev-1,j,prev);
      if(fall<.3 && (k===1 || k===segments-1) && i%6===0 && s<374 && depth>-.8 &&
        randomAt(i,k,850)<.54+foam*.4){
        rocks.push([x,sea+h-.32,z,.55+randomAt(i,k,851)*1.6,depth]);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(pos,3));
  geo.setAttribute('flow',new Float32BufferAttribute(flow,4));
  geo.setAttribute('riverDepth',new Float32BufferAttribute(depths,1));
  geo.setIndex(indices);
  const material=new ShaderMaterial({
    transparent:true,side:DoubleSide,depthWrite:false,
    uniforms:{clock:{value:0},day:{value:1},grain:{value:maps?.albedo},ripples:{value:maps?.sandNormal}},
    vertexShader:`
      attribute vec4 flow;
      attribute float riverDepth;
      varying float channelDepth;
      varying vec4 route;
      varying vec3 point;
      void main(){
        route=flow;
        channelDepth=riverDepth;
        point=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain,ripples;
      uniform float clock,day;
      varying float channelDepth;
      varying vec4 route;
      varying vec3 point;
      void main(){
        vec3 eye=normalize(cameraPosition-point);
        float bank=smoothstep(.32,.91,abs(route.x));
        vec2 uv=vec2(route.x*1.7,(route.y-clock*1.65)*.22);
        vec2 wave=texture2D(ripples,uv).rg-.5;
        wave+=texture2D(ripples,point.xz*.21+clock*vec2(.03,.054)).gr-.5;
        float fine=texture2D(grain,uv*vec2(3.,.76)+wave*.09).g;
        float streak=texture2D(grain,uv*vec2(1.4,.31)).g;
        float fresnel=pow(1.-clamp(abs(eye.y+dot(wave,eye.xz)*.6),0.,1.),4.);
        float shallow=1.-smoothstep(.1,2.8,channelDepth);
        vec3 water=mix(vec3(.009,.175,.163),vec3(.15,.37,.214),shallow);
        float caustic=1.-smoothstep(.01,.085,abs(wave.x-wave.y));
        water+=vec3(.14,.26,.14)*caustic*(.45+.55*shallow);
        water=mix(water,vec3(.24,.56,.58),.64*fresnel);
        water+=vec3(.42,.57,.58)*smoothstep(.19,.47,wave.x+wave.y);
        float strands=texture2D(grain,uv*vec2(4.,.095)+wave*.04).r;
        float curtain=texture2D(grain,vec2(route.x*2.4+wave.x*.075,route.y*.08-clock*.39)).g;
        float rivulet=.5+.5*sin(route.x*15.+1.7*sin(route.x*6.+route.y*.19)+wave.x*.8);
        float veil=.29+.39*smoothstep(.04,.3,curtain)+.39*rivulet;
        float falls=route.z*(.65+.82*streak+fine+strands)*veil*(1.-bank*.72);
        float churn=(1.-route.z)*route.w*(1.-bank*.79)*(.51+2.6*fine+streak+wave.y*.51);
        float foam=clamp(max(falls,churn)+bank*smoothstep(.22,.42,fine)*.31,0.,1.);
        vec3 col=mix(water,vec3(.84,.94,.96),foam);
        float alpha=mix(.71-.45*shallow+.17*fresnel,.97,foam);
        gl_FragColor=vec4(col*(.08+.92*day),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass=true;
  const surface=new Mesh(geo,material);
  surface.renderOrder=3;
  root.add(surface);
  const mist=new BufferGeometry();
  mist.setAttribute('position',new Float32BufferAttribute(spray,3));
  const plume=new Points(mist,new ShaderMaterial({
    uniforms:material.uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock;
      varying float opacity;
      void main(){
        float seed=float(gl_VertexID)*23.67;
        float age=fract(clock*.62+seed);
        vec3 p=position+vec3(cos(seed)*age*3.+age*age*1.4,age*(4.+sin(seed)),sin(seed)*age*3.);
        vec4 v=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((740.+age*850.)/max(1.,-v.z),1.,120.);
        opacity=.17*sin(age*3.14159)*(1.-smoothstep(85.,210.,-v.z));
      }`,
    fragmentShader:`
      varying float opacity;
      uniform float day;
      void main(){
        gl_FragColor=vec4(vec3(.08+.9*day),opacity*(1.-smoothstep(0.,.5,length(gl_PointCoord-.5))));
        #include <colorspace_fragment>
      }`
  }));
  plume.renderOrder=4;
  root.add(plume);
  const rock=granite(maps);
  const stones=new InstancedMesh(rock.geo,rock.material,rocks.length);
  const obj=new Object3D();
  rocks.forEach(([x,y,z,r,depth],i)=>{
    const sink=Math.max(0,depth*.57);
    obj.position.set(x,y-sink,z);
    obj.rotation.set(.32*Math.sin(i),i*2.4,.28*Math.cos(i));
    obj.scale.set(r,r*.68+sink,r*1.27);
    obj.updateMatrix();
    stones.setMatrixAt(i,obj.matrix);
    stones.setColorAt(i,new Color(i%3?0x615e4b:0x525438));
  });
  stones.receiveShadow=true;
  root.add(stones);
  const foliage=ferns(sites);
  root.add(foliage);
  const broms=bromeliads(bromSites);
  root.add(broms);
  root.collider=waterfallStructures(forest,maps,root);
  root.tick=(time,daylight,eye)=>{
    plume.visible=mist.boundingSphere ? mist.boundingSphere.distanceToPoint(eye)<215 : true;
    foliage.visible=broms.visible=eye.x>1220 && eye.x<1700 && eye.z<95 && eye.z>-430 && eye.y<190;
    material.uniforms.clock.value=time;
    rock.material.userData.clock.value=time;
    material.uniforms.day.value=daylight;
  };
  return root;
}
