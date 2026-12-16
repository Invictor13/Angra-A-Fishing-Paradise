import assert from 'node:assert/strict';
import {waterColumn} from '../src/world/water-column.js';
import {reefLibrary} from '../src/world/reef-light.js';
import {DiveOptics} from '../src/world/dive-optics.js';
import {Vector3} from 'three';

// Compare the view coefficients against the original per-pixel equation.
const optics=new DiveOptics();
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
for(const [x,z] of [[44,-15],[55,-15],[-144,16],[144,16],[-36,54]]){
  for(const depth of [0,8,23,40])for(const density of [.82,1,1.9,3]){
    const day=.78,rain=.31;
    optics.update({x,z},depth,{daylight:{value:day},rain:{value:rain},opticalDensity:{value:density}});
    const {fogBase,fogUp,fogCurve,fogSun,fogRegion}=optics.uniforms;
    const zone=(u,v,a,b)=>1-smooth(a,b,Math.hypot(x-u,z-v));
    for(const up of [0,.3,.8,1]){
      const zenith=up**9;
      const actual=fogBase.value.clone().addScaledVector(fogUp.value,up)
        .addScaledVector(fogCurve.value,up*up).addScaledVector(fogSun.value,zenith);
      const dark=new Vector3(.003,.035,.17).addScaledVector(new Vector3(.006,.39,.68),up**2.1);
      const slope=new Vector3(.015,.194,.68).multiplyScalar(.11+2.25*up**1.72);
      actual.addScaledVector(dark,fogRegion.value.x).addScaledVector(slope,fogRegion.value.y);
      const expected=new Vector3(.003,.044,.156).lerp(new Vector3(.002,.225,.144),Math.exp(-depth*.129))
        .multiplyScalar(.32+up*1.16).addScaledVector(new Vector3(.012,.28,.265),up*up)
        .addScaledVector(new Vector3(.08,.39,.34),zenith*day)
        .lerp(new Vector3(.127,.24,.118).multiplyScalar(.65+up),smooth(1,3,density)*.8);
      expected.z*=1+.37*(1-smooth(.8,1,density));
      expected.lerp(dark,zone(-144,16,13,29)).lerp(slope,smooth(16,31,depth)*zone(144,16,16,36))
        .multiplyScalar(Math.exp(-depth*.071*density)*(.22+.78*day)*(1-.4*rain))
        .add(new Vector3(.001,.006,.021)).addScaledVector(new Vector3(.002,.101,.061),zone(44,-15,8,18)*day*(1-rain));
      assert(actual.distanceTo(expected)<1e-12);
    }
  }
}

const taps=[...reefLibrary.matchAll(/shadowTap\(start,stepRay,([.\d]+)\)/g)]
  .map(m=>Number(m[1]));
assert.equal(taps.length,6);
taps.forEach((t,i)=>assert(Math.abs(t-(.08+.062*i*i))<1e-12));
for(let i=0;i<64;i++){
  const samples=taps.map((t,j)=>(1-.32*t)*((i>>j)&1));
  const near=Math.max(...samples.slice(0,3));
  if(near>=1-.32*taps[3])assert.equal(near,Math.max(...samples));
}

// Compare the constants embedded in the shader with the original nine
// animated cells, including phases close to cell boundaries.
const pairs=[...waterColumn.matchAll(/mid=base\+s\*vec2\(([^)]+)\);\s*vec2 offset=vec2\(([^)]+)\)\+c\*vec2\(([^)]+)\)/g)]
  .map(match=>match.slice(1).map(pair=>pair.split(',').map(Number)));
assert.equal(pairs.length,4);
for(let k=0;k<4096;k++){
  const x=k*.113,y=-k*.043;
  const u=.5-(k%64)/63,v=.5-Math.floor(k/64)/63;
  const distance=(a,b)=>a*a+b*b;
  const reference=[];
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    reference.push(distance(u+i+.36*Math.sin(x+i*13.17+j*5.72),
      v+j+.36*Math.sin(y+i*4.38+j*9.91)));
  }
  reference.sort((a,b)=>a-b);
  let first=distance(u+.36*Math.sin(x),v+.36*Math.sin(y)),second=5;
  for(const [[a,b],[i,j],[c,d]] of pairs){
    const mx=u+a*Math.sin(x),my=v+b*Math.sin(y);
    const dx=i+c*Math.cos(x),dy=j+d*Math.cos(y);
    const p=distance(mx+dx,my+dy),q=distance(mx-dx,my-dy);
    const nearest=Math.min(p,q);
    second=Math.min(second,Math.max(first,nearest),Math.max(p,q));
    first=Math.min(first,nearest);
  }
  assert(Math.abs(first-reference[0])<1e-8);
  assert(Math.abs(second-reference[1])<1e-8);
}
