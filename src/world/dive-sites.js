import { AdditiveBlending,PlaneGeometry,ShaderMaterial,Color, Mesh, Object3D, InstancedMesh } from 'three';
import {mapKelp} from './kelp.js';
import {polypColony,combTemplate,driftingLife} from './glow-garden.js';
import {CollisionTree} from './collision-tree.js';
import cave from '../../modelos/Ambientes/caverna/caverna.glb';
import canyon from '../../modelos/Ambientes/canion/canion.glb';
import wreck from '../../modelos/Ambientes/naufragio/naufragio.glb';
import kelp from '../../modelos/Ambientes/kelp-gigante/kelp-gigante.glb';
import glow from '../../modelos/Ambientes/jardim-luminoso/jardim-luminoso.glb';
import { bankCover, bedHeight, kelpAxis, randomAt, chunkSize } from './seabed-field.js';

export const discoveries=[cave,canyon,wreck,kelp,glow];

export class DiveSites {
  constructor(templates,uniforms){
    this.uniforms=uniforms;
    this.haloQuad=new PlaneGeometry(1,1);
    this.haloMaterial=new ShaderMaterial({
      uniforms:{time:uniforms.time,immersed:uniforms.immersed},
      transparent:true,depthWrite:false,blending:AdditiveBlending,
      vertexShader:`
        uniform float time,immersed;
        varying vec2 coord;
        varying vec3 glow;
        void main(){
          vec4 center=modelMatrix*instanceMatrix[3];
          vec4 eye=viewMatrix*center;
          float d=length(eye.xyz);
          float phase=dot(center.xyz,vec3(.52,.28,.89));
          float pulse=.68+.32*sin(time*1.64+phase);
          glow=instanceColor*pulse*immersed*smoothstep(.3,1.6,d)*(1.-smoothstep(5.,21.,d));
          coord=position.xy*2.;
          eye.xy+=position.xy*length(instanceMatrix[0].xyz);
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        varying vec2 coord;
        varying vec3 glow;
        void main(){
          float r=dot(coord,coord);
          gl_FragColor=vec4(glow,.18*max(0.,exp(-4.*r)-.019));
        }`
    });
    this.templates=templates;
    this.trees=new Map();
    this.pose=new Object3D();
  }
  async prepare(){
    mapKelp(this.templates.get('kelp-gigante').geometry);
    for(const key of ['caverna','canion','naufragio']){
      const model=this.templates.get(key);
      this.trees.set(key,new CollisionTree().fromGraphNode(new Mesh(model.geometry,model.material)));
      if(typeof requestAnimationFrame==='function')await new Promise(resolve=>requestAnimationFrame(resolve));
    }
  }
  fouling(group,site,cx,cz){
    // Anchor to intact deck beams. Compose with the wreck's transform so
    // rotated offshore instances retain exactly the same attachment points.
    const hull=group.userData.structure.matrix.clone();
    hull.setPosition(chunkSize/2,site.y,chunkSize/2);
    const tint=new Color();
    for(const fan of [false,true]){
      const template=this.templates.get(fan?'Gorgonia_Bonfim':'Coral_Esponja');
      const batch=new InstancedMesh(template.geometry,template.material,fan?5:40);
      batch.userData.scenery=true;
      batch.name=fan?'Gorgônias do casco':'Esponjas do casco';
      const p=new Object3D();
      for(let i=0;i<batch.count;i++){
        const rand=k=>randomAt(cx,cz,69000+i*9+k);
        const z=[-3,-2,-1,0,1,2,4,5][i%8];
        const side=i%2?1:-1;
        const width=(1.28+.34*2.43)*(1-.86*(Math.abs(z)/7.25)**3);
        const u=fan?width-.18:.85+(width-.85)*rand(1);
        p.position.set(side*u,2.49,z);
        p.rotation.set(.29*(rand(2)-.5),rand(3)*2.8,-side*(.09+rand(4)*.48));
        p.scale.setScalar(fan?.63+.45*rand(5):.14+.23*rand(5));
        p.updateMatrix();
        batch.setMatrixAt(i,p.matrix.premultiply(hull));
        batch.setColorAt(i,tint.setHSL(fan?.004+.087*rand(6):.043+.084*rand(6),.78,.5));
      }
      batch.computeBoundingSphere();
      group.add(batch);
    }
  }

  garden(group,site,cx,cz){
    this.combs??=combTemplate(this.uniforms);
    driftingLife(group,site,this.templates.get('agua-viva'),this.combs);
    const model=this.templates.get(site.kind);
    this.polyps??=polypColony();
    const patch=new InstancedMesh(this.polyps,model.material,64);
    const halos=new InstancedMesh(this.haloQuad,this.haloMaterial,64);
    patch.name=site.kind;
    halos.name='Bioluminescent halos';
    halos.renderOrder=2;
    const half=chunkSize/2,tint=new Color();
    for(let i=0;i<64;i++){
      const r=k=>randomAt(cx,cz,51000+i*9+k);
      const side=i%2?1:-1;
      const outer=i%4>=2;
      const spread=outer && site.x===-80 && site.z===112 ? 2.15 : 1;
      const u=(Math.floor(i/4)-7.5)*1.39*spread+r(0)-.5;
      const v=.84*Math.sin(u*.48)+side*(outer?(4.1+4.5*r(1))*spread:1.88+1.22*r(1));
      const y=bedHeight(site.x+u,site.z+v);
      const size=.42+r(2)**2*(outer?1.67:1.19);
      this.pose.position.set(half+u,y-.04,half+v);
      this.pose.rotation.y=r(3)*6.283;
      this.pose.scale.set(size,size*(.93+.55*r(4)),size);
      this.pose.updateMatrix();
      patch.setMatrixAt(i,this.pose.matrix);
      tint.setRGB(...[[.32,1,.86],[1.5,.37,1],[.26,.62,1.4]][Math.floor(3*r(5))]);
      patch.setColorAt(i,tint);
      this.pose.position.y+=.62*this.pose.scale.y;
      this.pose.scale.setScalar(2.7*size);
      this.pose.updateMatrix();
      halos.setMatrixAt(i,this.pose.matrix);
      halos.setColorAt(i,tint);
    }
    for(const batch of [patch,halos]){
      batch.userData.scenery=true;
      batch.computeBoundingSphere();
      group.add(batch);
    }
  }

  forest(group,site,cx,cz){
    const model=this.templates.get(site.kind);
    const rows=12, layers=3;
    const patch=new InstancedMesh(model.geometry,model.material,rows*layers*2);
    patch.name=site.kind;
    patch.userData.scenery=true;
    const c=Math.cos(site.angle),s=Math.sin(site.angle),half=chunkSize/2;
    const tint=new Color();
    let n=0;
    for(let row=0;row<rows;row++)for(const side of [-1,1]){
      const vigor=randomAt(cx,cz,40400+row*2+(side>0?1:0));
      for(let layer=0;layer<layers;layer++){
        const seed=41000+((row*2+(side>0?1:0))*layers+layer)*8;
        const r=k=>randomAt(cx,cz,seed+k);
        const spread=site.x===48 && site.z===48 ? 1+layer*.31 : 1;
        let v=(row-5.5)*2.16*spread+1.54*(r(0)-.5);
        const clearing=Math.exp(-.18*(v-side*3)**2);
        const offset=side*(3.1+layer*2.72*spread+1.25*r(1)+1.48*clearing);
        if(site.x===48 && site.z===48){
          // Follow the bank edge, preserving the central swim lane.
          while(v<18 && bankCover(site.x+kelpAxis(v)+offset,site.z+v)>.6)v+=2.3+r(5);
        }
        const u=kelpAxis(v)+offset;
        const x=c*u+s*v,z=c*v-s*u;
        const floor=bedHeight(site.x+x,site.z+z);
        const height=Math.min(-floor-.85,(7+5*vigor+2*r(2))*(layer===0?.82:1)*(1-.51*clearing));
        if(height<1.6)continue;
        const width=.68+.33*r(3);
        this.pose.position.set(half+x,floor-.11,half+z);
        this.pose.rotation.y=r(4)*Math.PI*2;
        this.pose.scale.set(width,height/model.geometry.boundingBox.max.y,width);
        this.pose.updateMatrix();
        patch.setMatrixAt(n,this.pose.matrix);
        patch.setColorAt(n++,tint.setRGB(.63+.57*r(5),.72+.47*r(6),.55+.54*r(7)));
      }
    }
    patch.count=n;
    patch.computeBoundingSphere();
    patch.boundingSphere.radius+=4;
    group.add(patch);
  }

  mount(group,site,cx,cz){
    const {kind,y,angle}=site;
    const half=chunkSize/2;
    if(this.trees.has(kind)){
      const model=this.templates.get(kind);
      const object=new Mesh(model.geometry,model.material);
      object.name=kind;
      // Occlude the distant terrain before shading it from inside the hold.
      if(kind==='naufragio'||kind==='caverna')object.renderOrder=-1;
      object.userData.scenery=true;
      object.position.set(half,y,half);
      object.rotation.y=angle;
      object.updateMatrix();
      const matrix=object.matrix.clone().setPosition(site.x,y+group.position.y,site.z);
      group.userData.structure={matrix,inverse:matrix.clone().invert(),tree:this.trees.get(kind),
        sphere:model.geometry.boundingSphere.clone().applyMatrix4(matrix)};
      group.add(object);
      if(kind==='naufragio')this.fouling(group,site,cx,cz);
    }
    if(kind==='kelp-gigante')return this.forest(group,site,cx,cz);
    if(kind==='jardim-luminoso')return this.garden(group,site,cx,cz);
    const count=kind==='naufragio'?6:kind==='caverna'?8:10;
    const model=this.templates.get('jardim-luminoso');
    const patch=new InstancedMesh(model.geometry,model.material,count);
    patch.name=model.name;
    patch.userData.scenery=true;
    for(let i=0;i<count;i++){
      const r=k=>randomAt(cx,cz,41000+i*8+k);
      const side=i%2?1:-1;
      const u=side*(kind==='naufragio'?2.6+1.3*r(0):kind==='caverna'?1.28+.42*r(0):1.08+.34*r(0));
      const v=(r(1)-.5)*13;
      const x=u*Math.cos(angle)+v*Math.sin(angle),z=v*Math.cos(angle)-u*Math.sin(angle);
      const floor=bedHeight(site.x+x,site.z+z);
      this.pose.position.set(half+x,floor-.06,half+z);
      this.pose.rotation.y=r(2)*6.283;
      const size=kind==='caverna' ? .16+.19*r(3) : (.48+r(3)*.76)*.55;
      this.pose.scale.setScalar(Math.max(.05,size));
      this.pose.updateMatrix();
      patch.setMatrixAt(i,this.pose.matrix);
    }
    patch.computeBoundingSphere();
    group.add(patch);
  }
}
