import assert from 'node:assert/strict';
import {Object3D,PerspectiveCamera,Scene,Vector3} from 'three';
import {loadPlayerBody} from '../src/player/body.js';
import {loadFishingGear} from '../src/fishing/gear.js';
import {flightDuration} from '../src/fishing/session.js';

async function test(){
  // Headless rig test. Image decoding is covered by the browser check.
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
  const scene=new Scene(),camera=new PerspectiveCamera(64,16/9,.045,1600);
  camera.position.y=1.65;
  const gear=await loadFishingGear(scene,camera);
  const body=await loadPlayerBody(scene,camera,gear,null);
  const player={feet:new Vector3(),velocity:new Vector3(),pace:0};
  const input={mode:'play',player,gear,slot:0,oceanTime:0};
  function advance(frames){
    for(let i=0;i<frames;i++){
      input.oceanTime+=1/60;
      body.update(1/60,input);
      for(const bone of body.bones.values())assert(Math.abs(bone.quaternion.length()-1)<.0001);
    }
  }
  advance(30);
  for(const [slot,tool] of [[2,body.compass],[3,body.handCamera]]){
    input.slot=slot;
    advance(30);
    const p=tool.getWorldPosition(new Vector3()).project(camera);
    assert(tool.visible && Math.abs(p.x)<.8 && p.y>-.7 && p.y<0);
  }
  input.slot=1;
  gear.update(.3,{state:'idle',rod:{lift:0,side:0}}, {time:0,uniforms:{}},true);
  assert.notEqual(gear.crankKnob,gear.crank);
  advance(30);
  const wrist=side=>body.bones.get('Hand_'+side).getWorldPosition(new Vector3());
  function checkWrists(){
    for(const side of ['L','R']){
      const axis=name=>new Vector3(0,1,0).transformDirection(body.bones.get(name+'_'+side).matrixWorld);
      const angle=axis('Forearm').angleTo(axis('Hand'));
      assert(angle<.5,`wrist ${side}: ${angle} rad`);
    }
  }
  const right=wrist('R');
  gear.crank.rotateX(Math.PI);
  advance(1);
  assert(right.distanceTo(wrist('R'))>.025);
  const grip=new Vector3(0,.125,.004).applyMatrix4(gear.rod.matrixWorld);
  assert(gear.crankKnob.getWorldPosition(new Vector3()).distanceTo(wrist('R'))<.095);
  assert(grip.distanceTo(wrist('L'))<.095);
  const session={state:'casting',direction:0,tension:0,rod:{lift:0,side:0},
    cast:{origin:new Vector3(),direction:new Vector3(0,0,-1),reach:2},
    distance:10,rig:{line:{color:0xffffff}}};
  const index=body.bones.get('Index2_L').quaternion.clone();
  for(let frame=0;frame<=56;frame++){
    session.elapsed=Math.min(frame/60,flightDuration);
    gear.update(1/60,session,{time:session.elapsed,surface:()=>0},true);
    advance(1);
    if(frame<12)assert(gear.target.distanceTo(gear.tipWorld)<1e-5);
    checkWrists();
    if(frame===14)assert(index.angleTo(body.bones.get('Index2_L').quaternion)>.65);
    assert(gear.crankKnob.getWorldPosition(new Vector3()).distanceTo(wrist('R'))<.095);
  }
  assert(gear.target.distanceTo(new Vector3(0,0,-10))<1e-5);
  session.state='idle';
  const hand=body.bones.get('Hand_R');
  const socket=new Vector3(-.017,.085,-.028);
  const previousGrip=hand.quaternion.clone();
  for(let i=0;i<100;i++){
    session.reeling=i<75;
    gear.update(1/60,session,{time:i/60},true);
    advance(1);
    if(!i)assert(gear.crankRate>0 && gear.crankRate<3);
    if(i===70)assert(gear.crankRate>5);
    checkWrists();
    const knob=hand.worldToLocal(gear.crankKnob.getWorldPosition(new Vector3()));
    assert(knob.distanceTo(socket)<.003,'crank slipped in palm');
    const joint=name=>hand.worldToLocal(body.bones.get(name+'_R').getWorldPosition(new Vector3()));
    assert(joint('Index3').x<knob.x && joint('Middle3').x>knob.x);
    assert(joint('Thumb3').y<knob.y && joint('Thumb3').z<knob.z);
    assert(previousGrip.angleTo(hand.quaternion)<.12,'wrist snapped');
    previousGrip.copy(hand.quaternion);
    assert(gear.crankKnob.getWorldPosition(new Vector3()).distanceTo(wrist('R'))<.095);
  }
  assert(gear.crankRate<.01);
  gear.hide();
  input.slot=2;
  advance(30);
  for(let i=0;i<=10;i++){
    camera.rotation.x=-1.48*i/10;
    camera.updateMatrixWorld(true);
    advance(2);
    const axis=name=>new Vector3(0,1,0).transformDirection(body.bones.get(name+'_R').matrixWorld);
    assert(axis('Forearm').angleTo(axis('Hand'))<.5,'compass wrist bent too far');
  }
  for(const slot of [2,3]){
    input.slot=slot;
    advance(30);
    const chest=body.bones.get('Chest').getWorldPosition(new Vector3()).project(camera);
    assert(chest.y<-.65,'chest obstructs downward view');
  }
  camera.rotation.x=0;
  camera.updateMatrixWorld(true);
  input.slot=0;
  advance(30);
  const door=new Object3D();
  const hit=new Vector3(.15,1.46,-.52);
  const before=wrist('R').distanceTo(hit);
  body.reachDoor(door,hit);
  advance(12);
  assert(wrist('R').distanceTo(hit)<before);
  advance(30);
  assert.equal(body.doorReach,null);
  player.swimming=true;
  player.pace=2;
  advance(60);
  assert(body.finsMeshes.every(m=>m.visible));
}
test().catch(error=>{console.error(error);process.exitCode=1;});
