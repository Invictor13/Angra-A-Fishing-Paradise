import { bedVertex, gridStep } from '../src/world/seabed-field.js';
import { writeFileSync } from 'node:fs';

// Sample the same world-space lattice used by procedural-seabed and Player.
if(gridStep!==1) throw Error('Update the Blender grid spacing');
const heights=[];
for(let j=-20;j<=20;j++){
  const row=[];
  for(let i=-21;i<=31;i++)row.push(bedVertex(38+i,-15+j));
  heights.push(row);
}
writeFileSync('recife-grid.json',JSON.stringify(heights));
