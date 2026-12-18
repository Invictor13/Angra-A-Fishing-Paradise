import { BufferGeometry, BufferAttribute, Color, Matrix4, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector3, WebGLRenderTarget } from 'three';

// Two silhouette batches. No duplicate textures, lighting passes or shadow maps.
function silhouette(root, moving, material, level) {
  root.updateWorldMatrix(true,true);
  const inverse=new Matrix4();
  if(moving) inverse.copy(root.matrixWorld).invert();
  const point=new Vector3(), transform=new Matrix4();
  const vertices=[], colors=[], indices=[];
  root.traverseVisible(obj=>{
    if(!obj.isMesh || obj.isInstancedMesh || obj.material.name==='BonfimGrass' || obj.name==='Ilha_Costao_Continuo_Areia')return;
    const g=obj.geometry, pos=g.attributes.position;
    transform.multiplyMatrices(inverse,obj.matrixWorld);
    if(!g.boundingSphere)g.computeBoundingSphere();
    const radius=g.boundingSphere.radius*transform.getMaxScaleOnAxis();
    if(radius<(moving ? .085 : .54))return;
    if(!moving && point.copy(g.boundingSphere.center).applyMatrix4(transform).y+radius<level)return;
    const tint=obj.material.color ?? new Color(.5,.5,.5);
    // Weld dense foliage and shoreline details at reflection resolution.
    const foliage=/Arvores/.test(obj.name+' '+obj.parent?.name);
    const cell=moving ? 0 : foliage ? .56 : pos.count>2000 ? .34 : 0;
    const cells=new Map(), remap=new Uint32Array(pos.count);
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(transform);
      if(cell){
        const key=Math.round(point.x/cell)*1048576+Math.round(point.y/cell)*1024+Math.round(point.z/cell);
        const previous=cells.get(key);
        if(previous!==undefined){remap[i]=previous; continue;}
        cells.set(key,vertices.length/3);
      }
      remap[i]=vertices.length/3;
      vertices.push(point.x,point.y,point.z);
      colors.push(tint.r,tint.g,tint.b);
    }
    const at=i=>remap[g.index?g.index.getX(i):i];
    for(let i=0;i<(g.index?.count??pos.count);i+=3){
      const a=at(i),b=at(i+1),c=at(i+2);
      if(a!==b && b!==c && a!==c)indices.push(a,b,c);
    }
  });
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(vertices),3));
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(colors),3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new Mesh(geometry,material);
}

export class SeaMirror {
  constructor(ocean,island,boat){
    this.ocean=ocean;
    this.boat=boat;
    this.scene=new Scene();
    this.cam=new PerspectiveCamera();
    const res=ocean.light ? [256, 144] : ocean.limited ? [384, 216] : [512, 288];
    this.target=new WebGLRenderTarget(res[0], res[1]);
    this.color=new Color();
    this.dir=new Vector3();
    this.matrix=new Matrix4();
    this.next=0;
    const u=ocean.uniforms;
    u.mirrorMap={value:this.target.texture};
    u.mirrorVP={value:this.matrix};
    u.mirrorStrength={value:0};
    u.mirrorLevel={value:ocean.seaLevel};
    const material=new ShaderMaterial({
      uniforms:{level:u.mirrorLevel,daylight:u.daylight,rain:u.rain,flash:u.flash},vertexColors:true,
      vertexShader:`varying vec3 tint; varying float elevation;
        void main(){
          vec4 w=modelMatrix*vec4(position,1.);
          tint=color*(.61+.34*max(0.,(mat3(modelMatrix)*normal).y));
          elevation=w.y;
          gl_Position=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader:`uniform float level,daylight,rain,flash;
        varying float elevation; varying vec3 tint;
        void main(){
          if(elevation<level)discard;
          gl_FragColor=vec4(tint*(.09+.84*daylight-.29*rain*daylight+flash),1.);
        }`
    });
    this.land=silhouette(island,false,material,ocean.seaLevel);
    this.hull=silhouette(boat,true,material,ocean.seaLevel);
    this.hull.matrixAutoUpdate=false;
    this.scene.add(this.land,this.hull);
  }

  update(renderer,camera){
    const {seaLevel,uniforms:u}=this.ocean;
    u.mirrorLevel.value=seaLevel;
    const p=camera.position;
    const dist=Math.min(p.length(),p.distanceTo(this.boat.position));
    if(p.y<=seaLevel || u.immersed.value>.2 || dist>130){
      u.mirrorStrength.value=0;
      return;
    }
    u.mirrorStrength.value=Math.min(1,(130-dist)/32);
    if(this.ocean.light){this.skip=!this.skip;if(this.skip && this.readyOnce)return;}
    this.readyOnce=true;
    this.land.visible=p.length()<135;
    this.boat.updateWorldMatrix(true,false);
    this.hull.matrix.copy(this.boat.matrixWorld);
    this.hull.matrixWorldNeedsUpdate=true;
    const c=this.cam;
    c.position.copy(p).y=2*seaLevel-p.y;
    camera.getWorldDirection(this.dir);
    this.dir.y*=-1;
    c.up.set(0,1,0).applyQuaternion(camera.quaternion);
    c.up.y*=-1;
    c.lookAt(this.dir.add(c.position));
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.projectionMatrix.elements[0]*=.9;
    c.projectionMatrix.elements[5]*=.9;
    c.updateMatrixWorld();
    this.matrix.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
    renderer.getClearColor(this.color);
    const shadows=renderer.shadowMap.needsUpdate;
    try{
      renderer.shadowMap.needsUpdate=false;
      renderer.setRenderTarget(this.target);
      renderer.setClearColor(0,0);
      renderer.render(this.scene,c);
    }finally{
      renderer.setRenderTarget(previous);
      renderer.setClearColor(this.color,alpha);
      renderer.shadowMap.needsUpdate=shadows;
    }
  }
}
