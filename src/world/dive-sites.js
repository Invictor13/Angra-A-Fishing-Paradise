import { Mesh, Object3D, InstancedMesh } from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import cave from '../../modelos/Ambientes/caverna/caverna.glb';
import canyon from '../../modelos/Ambientes/canion/canion.glb';
import wreck from '../../modelos/Ambientes/naufragio/naufragio.glb';
import kelp from '../../modelos/Ambientes/kelp-gigante/kelp-gigante.glb';
import glow from '../../modelos/Ambientes/jardim-luminoso/jardim-luminoso.glb';
import { bedHeight, randomAt, chunkSize } from './seabed-field.js';

export const discoveries=[cave,canyon,wreck,kelp,glow];

export class DiveSites {
  constructor(templates){
    this.templates=templates;
    this.trees=new Map();
    this.pose=new Object3D();
  }
  async prepare(){
    for(const key of ['caverna','canion','naufragio']){
      const model=this.templates.get(key);
      this.trees.set(key,new Octree().fromGraphNode(new Mesh(model.geometry,model.material)));
      if(typeof requestAnimationFrame==='function')await new Promise(resolve=>requestAnimationFrame(resolve));
    }
  }
  mount(group,site,cx,cz){
    const {kind,y,angle}=site;
    const half=chunkSize/2;
    if(this.trees.has(kind)){
      const model=this.templates.get(kind);
      const object=new Mesh(model.geometry,model.material);
      object.name=kind;
      object.userData.scenery=true;
      object.position.set(half,y,half);
      object.rotation.y=angle;
      object.updateMatrix();
      const matrix=object.matrix.clone().setPosition(site.x,y+group.position.y,site.z);
      group.userData.structure={matrix,inverse:matrix.clone().invert(),tree:this.trees.get(kind),
        sphere:model.geometry.boundingSphere.clone().applyMatrix4(matrix)};
      group.add(object);
    }
    const grove=kind==='kelp-gigante';
    const dark=kind==='jardim-luminoso';
    const count=grove?24:dark?26:kind==='naufragio'?6:10;
    const model=this.templates.get(grove?kind:'jardim-luminoso');
    const patch=new InstancedMesh(model.geometry,model.material,count);
    patch.name=model.name;
    patch.userData.scenery=true;
    for(let i=0;i<count;i++){
      const r=k=>randomAt(cx,cz,41000+i*8+k);
      const side=i%2?1:-1;
      const u=side*(grove||dark?1.6+9*r(0):kind==='naufragio'?2.6+1.3*r(0):1.08+.34*r(0));
      const v=(r(1)-.5)*(grove||dark?22:13);
      const x=u*Math.cos(angle)+v*Math.sin(angle),z=v*Math.cos(angle)-u*Math.sin(angle);
      const floor=bedHeight(site.x+x,site.z+z);
      this.pose.position.set(half+x,floor-.06,half+z);
      this.pose.rotation.y=r(2)*6.283;
      const size=grove?Math.min(.65+r(3)*.78,(-floor-.8)/model.geometry.boundingBox.max.y):(.48+r(3)*.76)*(dark?1.12:.55);
      this.pose.scale.setScalar(Math.max(.05,size));
      this.pose.updateMatrix();
      patch.setMatrixAt(i,this.pose.matrix);
    }
    patch.computeBoundingSphere();
    if(grove)patch.boundingSphere.radius+=3;
    group.add(patch);
  }
}
