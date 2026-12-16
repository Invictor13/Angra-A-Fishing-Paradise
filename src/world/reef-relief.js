import { Mesh, Sphere } from 'three';
import {CollisionTree} from './collision-tree.js';
import { bedHeight, chunkSize, gridStep } from './seabed-field.js';

// Reuse one local collision tree per Blender silhouette. Its instances disappear
// with their tile, independently of which visual detail level is being drawn.
export class ReefRelief {
  constructor(chunks) {
    this.chunks=chunks;
    this.trees=new Map();
    this.probe=new Sphere();
  }

  prepare(templates) {
    for(const [name,model] of templates) {
      if(!name.endsWith('_LOD')||name.startsWith('Alga_'))continue;
      const geometry=model.geometry;
      this.trees.set(geometry,new CollisionTree().fromGraphNode(new Mesh(geometry,model.material)));
    }
  }

  add(group, model, transform) {
    const geometry=model.geometry;
    const matrix=transform.matrix.clone();
    matrix.elements[12]+=group.position.x;
    matrix.elements[13]+=group.position.y;
    matrix.elements[14]+=group.position.z;
    const scale=transform.scale.x;
    const rock={
      coral:model.name.startsWith('Coral_'),
      x:matrix.elements[12], z:matrix.elements[14],
      root:transform.position.y, height:geometry.boundingBox.max.y*scale,
      reach:geometry.boundingSphere.radius*scale,
      sphere:geometry.boundingSphere.clone().applyMatrix4(matrix),
      inverse:matrix.clone().invert(), matrix, tree:this.trees.get(geometry),
    };
    group.userData.rocks ??= [];
    group.userData.rocks.push(rock);
  }

  // Interpolate the two existing terrain triangles. At the streaming frontier
  // the analytical field is still available before a tile finishes loading.
  groundAt(x,z){
    const cx=Math.floor(x/chunkSize),cz=Math.floor(z/chunkSize);
    const pos=this.chunks.get(cx+','+cz)?.userData.bedPositions;
    if(!pos)return bedHeight(x,z);
    const u=(x-cx*chunkSize)/gridStep,v=(z-cz*chunkSize)/gridStep;
    const ix=Math.floor(u),iz=Math.floor(v),tx=u-ix,tz=v-iz;
    const stride=chunkSize/gridStep+1;
    const a=iz*stride+ix;
    return pos.getY(a)*(1-Math.max(tx,tz))+pos.getY(a+stride+1)*Math.min(tx,tz)
      +pos.getY(a+(tx>=tz?1:stride))*Math.abs(tx-tz);
  }

  // Ease the shoal up before reaching a crest. Look across tile seams too.
  fishFloor(x,z,bed) {
    let floor=bed;
    for(const group of this.chunks.values()) {
      const dx=x-group.position.x,dz=z-group.position.z;
      if(dx < -5 || dz < -5 || dx>chunkSize+5 || dz>chunkSize+5) continue;
      const rocks=group.userData.rocks;
      if(!rocks)continue;
      for(const rock of rocks) {
        const u=x-rock.x,v=z-rock.z,r=rock.reach+1.35;
        const q=(u*u+v*v)/(r*r);
        if(q>=1)continue;
        const t=Math.min(1,(1-q)*1.48);
        floor=Math.max(floor, bed+(rock.root+rock.height-bed)*t*t*(3-2*t));
      }
    }
    return floor;
  }

  push(rock,eye,radius){
    if(rock.sphere.center.distanceToSquared(eye)>(rock.sphere.radius+radius)**2)return;
    const probe=this.probe.set(eye,radius).applyMatrix4(rock.inverse);
    const hit=rock.tree.sphereIntersect(probe);
    if(hit)eye.copy(probe.center).addScaledVector(hit.normal,hit.depth+.001).applyMatrix4(rock.matrix);
  }

  resolve(eye,radius) {
    for(const group of this.chunks.values()) {
      if(group.userData.structure)this.push(group.userData.structure,eye,radius);
      const rocks=group.userData.rocks;
      if(rocks)for(const rock of rocks)this.push(rock,eye,radius);
    }
  }
}
