import {Box3} from 'three';
import {Octree} from 'three/addons/math/Octree.js';

// Keep Three's exact contact tests. Each triangle belongs to one leaf,
// even when it crosses many cells (large floors, walls and reef plates).
export class CollisionTree extends Octree {
  build(){
    this.box=this.bounds.clone();
    if(!this.triangles.length)return this;
    const faces=this.triangles;
    function partition(start,end,depth){
      const box=new Box3();
      for(let i=start;i<end;i++){
        const t=faces[i];
        box.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
      }
      if(end-start<=16 || depth>=32)return {box,start,end};
      const dx=box.max.x-box.min.x,dy=box.max.y-box.min.y,dz=box.max.z-box.min.z;
      const axis=dx>=dy && dx>=dz?'x':dy>=dz?'y':'z';
      const split=(box.min[axis]+box.max[axis])*1.5;
      let mid=start;
      for(let i=start;i<end;i++){
        const t=faces[i];
        if(t.a[axis]+t.b[axis]+t.c[axis]<split){
          faces[i]=faces[mid];
          faces[mid++]=t;
        }
      }
      if(mid===start||mid===end)mid=(start+end)>>>1;
      return {box,left:partition(start,mid,depth+1),right:partition(mid,end,depth+1)};
    }
    this.root=partition(0,faces.length,0);
    return this;
  }

  collect(shape,out,node){
    if(!node || !shape.intersectsBox(node.box))return;
    if(node.left){
      this.collect(shape,out,node.left);
      this.collect(shape,out,node.right);
    }else{
      for(let i=node.start;i<node.end;i++)out.push(this.triangles[i]);
    }
  }

  getRayTriangles(ray,out){this.collect(ray,out,this.root);}
  getSphereTriangles(sphere,out){this.collect(sphere,out,this.root);}
  getCapsuleTriangles(capsule,out){this.collect(capsule,out,this.root);}
}
