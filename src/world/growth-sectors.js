import { Sphere } from 'three';

// Positions, bounds and camera must all use the same habitat-local frame.
// Keep the original root IDs stable for fish shelters and instancing.
export class GrowthSectors {
  constructor(roots,bounds,size=4){
    this.size=size;
    this.rows=new Map();
    this.active=[];
    for(let i=0;i<roots.length;i++){
      const m=roots[i][0].elements;
      const x=Math.floor(m[12]/size),z=Math.floor(m[14]/size);
      let row=this.rows.get(z);
      if(!row)this.rows.set(z,row=new Map());
      let cell=row.get(x);
      if(!cell)row.set(x,cell={ids:[],bound:new Sphere()});
      cell.ids.push(i);
      cell.bound.union(bounds[i]);
    }
  }

  query(eye,range,frustum){
    const {size,rows,active}=this;
    active.length=0;
    const right=Math.floor((eye.x+range)/size),bottom=Math.floor((eye.z+range)/size);
    for(let z=Math.floor((eye.z-range)/size);z<=bottom;z++){
      const row=rows.get(z);
      if(!row)continue;
      for(let x=Math.floor((eye.x-range)/size);x<=right;x++){
        const cell=row.get(x);
        if(!cell || !frustum.intersectsSphere(cell.bound))continue;
        for(const id of cell.ids)active.push(id);
      }
    }
    return active;
  }
}
