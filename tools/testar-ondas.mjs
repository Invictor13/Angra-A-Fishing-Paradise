import assert from 'node:assert/strict';
import {Object3D, Vector3} from 'three';
import {Boat} from '../src/navigation/boat.js';
import {waveHeight} from '../src/world/waves.js';
import {coastalLift} from '../src/world/breakers.js';
import {climates} from '../src/world/weather.js';

const port={moor:new Vector3(18,0,24),landing:new Vector3(18,0,23)};
for(const speed of [0,7.2]){
  let previous=0;
  for(const climate of ['Brisa','Chuva','Temporal']){
    const state=climates[climate][2];
    const u={seaState:{value:state},gust:{value:0}};
    const ocean={time:0,uniforms:u,surface(x,z){return waveHeight(x,z,this.time,state,u.gust.value)}};
    const boat=new Boat({boat:new Object3D()},[port],null,ocean);
    boat.speed=speed;
    boat.anchored=!speed;
    let sum=0, tilt=0, error=0;
    for(let i=0;i<7200;i++){
      ocean.time=i/60;
      u.gust.value=climate==='Temporal'?.5+.5*Math.sin(ocean.time):0;
      boat.position.z-=speed/60;
      boat.pose(1/60);
      const {rotation:r,position:p}=boat.model;
      sum+=p.y*p.y;
      error=Math.max(error,Math.abs(p.y-ocean.surface(p.x,p.z)));
      tilt=Math.max(tilt,Math.abs(r.x),Math.abs(r.z));
    }
    assert(sum>previous && tilt<=.35 && error<.4);
    previous=sum;
    console.log(climate,speed,'m/s RMS, inclinação máx, erro vertical máx',Math.sqrt(sum/7200),tilt,error);
    u.coastBounds={value:{x:0,y:2,z:2,w:2}};
    u.coastDistance={value:{image:{width:2,height:2,data:new Uint8Array([0,0,0,0])}}};
    assert.equal(coastalLift(u,4,0,0),0);
    assert(Number.isFinite(coastalLift(u,1,1,1)));
  }
}
