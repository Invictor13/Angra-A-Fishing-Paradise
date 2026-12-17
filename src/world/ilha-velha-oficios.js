import {BufferGeometry,Float32BufferAttribute,Color,DoubleSide,InstancedMesh,
  MeshLambertMaterial,LineBasicMaterial,LineSegments,Object3D} from 'three';

// Half-round clay caps overlap down the slope. One draw for all nearby roofs.
export function clayTiles(roofs){
  const vertices=[];
  for(let i=0;i<3;i++){
    function edge(j,x){
      const angle=j*Math.PI/3;
      return [x,Math.sin(angle)*.084+.027*x,Math.cos(angle)*.5];
    }
    vertices.push(...edge(i,0),...edge(i,1),...edge(i+1,1),
      ...edge(i,0),...edge(i+1,1),...edge(i+1,0));
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geo.computeVertexNormals();
  let count=0;
  for(const roof of roofs){
    roof.cols=Math.ceil(roof.width/.275);
    roof.rows=Math.ceil(roof.run/.43);
    count+=roof.cols*roof.rows*2;
  }
  const tiles=new InstancedMesh(geo,new MeshLambertMaterial({side:DoubleSide}),count);
  const obj=new Object3D(),color=new Color();
  tiles.name='Telhas de barro';
  tiles.receiveShadow=true;
  let k=0;
  for(const {u,v,run,width,y,pitch,cols,rows} of roofs){
    for(const side of [-1,1]){
      obj.rotation.set(0,side===1?0:Math.PI,-pitch,'YXZ');
      obj.scale.set(run/rows+.042,1,width/cols*.76);
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const t=i*run/rows;
        obj.position.set(u+side*t*Math.cos(pitch),y-t*Math.sin(pitch),-v-width/2+(j+.5)*width/cols);
        obj.updateMatrix();
        tiles.setMatrixAt(k,obj.matrix);
        color.setHex(0xba6941).multiplyScalar(.78+.21*Math.sin(k*71.38)+.11*Math.cos(k*.77));
        tiles.setColorAt(k++,color);
      }
    }
  }
  return tiles;
}

export function fishingNet(lines,u,v,y,width){
  const nx=28,ny=9;
  function node(i,j){
    const t=i/nx,s=j/ny;
    return [u+width*t,y-.59*Math.sin(Math.PI*t)-s*(.75+.17*Math.sin(7*t)),
      -v+.12*Math.sin(t*11+s)+.22*s];
  }
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    lines.push(...node(i,j),...node(i+1,j+1),...node(i+1,j),...node(i,j+1));
    if(!j)lines.push(...node(i,0),...node(i+1,0));
  }
}

export function ropes(lines){
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(lines,3));
  const material=new LineBasicMaterial({color:0xb19162,transparent:true,opacity:.56,depthWrite:false});
  // Fade subpixel strands before several diamonds occupy a single pixel.
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying float strandFade;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      strandFade=1.-smoothstep(7.,39.,length(mvPosition.xyz));
    `);
    shader.fragmentShader='varying float strandFade;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      diffuseColor.a*=strandFade;
      #include <opaque_fragment>
    `);
  };
  const mesh=new LineSegments(geo,material);
  mesh.name='Redes e amarras';
  return mesh;
}

export function canoe(b,box,u,v,paint,yOffset=0,yaw=0,pitch=0){
  const color=new Color();
  const cs=Math.cos(yaw),sn=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  function xform(lx,ly,lz){
    const py=ly*cp-lz*sp,pz=ly*sp+lz*cp;
    return [u+lx*cs+pz*sn,yOffset+py,-v-lx*sn+pz*cs];
  }
  function panel(a,c,d,e,tint){
    color.setHex(tint);
    for(const point of [a,c,d,a,d,e]){
      b.positions.push(...point);
      b.colors.push(color.r,color.g,color.b);
      b.uv.push(point[2]*.6,point[1]);
    }
  }
  function hull(t,side,h){
    const beam=.69*(1-t*t)*(.58+.42*h);
    return xform(side*beam,-.21+h*.56+.26*t**4,t*2.65);
  }
  for(let i=0;i<20;i++){
    const a=i/10-1,c=a+.1;
    for(const side of [-1,1]){
      for(const [low,high,tint] of [[0,.37,0x993726],[.37,.77,paint],[.77,.93,0xffe6ad],[.93,1,0x824427]]){
        panel(hull(a,side,low),hull(c,side,low),hull(c,side,high),hull(a,side,high),tint);
      }
    }
    panel(hull(a,-1,0),hull(a,1,0),hull(c,1,0),hull(c,-1,0),0x7b4c2c);
  }
  for(const t of [-.53,0,.53]){
    const [bx,by,bz]=xform(0,.21,t*2.65);
    box('paint',bx,by,-bz,1.24*(1-t*t),.068,.32,0xb17e4e,0,pitch,-yaw);
  }
}

export function ageWalls(material,rock){
  if(!rock)return;
  material.onBeforeCompile=shader=>{
    shader.uniforms.patina={value:rock};
    shader.vertexShader='varying vec3 plasterPoint; varying float foot;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      plasterPoint=position;
      foot=uv.y;
    `);
    shader.fragmentShader='uniform sampler2D patina; varying vec3 plasterPoint; varying float foot;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 wall=vec2(plasterPoint.x+plasterPoint.z,plasterPoint.y);
      float stain=texture2D(patina,wall*.28).g;
      float chips=texture2D(patina,wall*1.7).r;
      float wet=1.-smoothstep(.01,.36,foot+.55*(stain-.2));
      float flake=smoothstep(.33,.57,stain+.48*chips+.09*wet);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.41,.32,.225),flake*.72);
      diffuseColor.rgb*=1.-wet*(.28+.39*chips);
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      // Warm bounce from the sand, driven by the scene's indirect illumination.
      reflectedLight.indirectDiffuse*=mix(vec3(1.49,1.32,1.17),vec3(1.08),wet);
    `);
  };
}
