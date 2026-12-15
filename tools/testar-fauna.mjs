import assert from 'node:assert/strict';
import { ArmContact } from '../src/world/arm-contact.js';
import { ReefRelief } from '../src/world/reef-relief.js';
import { bedHeight } from '../src/world/seabed-field.js';
import { Scene, PerspectiveCamera, Group, Mesh, BoxGeometry } from 'three';
import { Underwater } from '../src/world/underwater.js';
import { ProceduralSeabed } from '../src/world/procedural-seabed.js';

function testContact(){
  const group=new Group(),rock=new Mesh(new BoxGeometry(.21,.12,.22));
  const height=bedHeight(-4,64);
  group.position.set(-32,2,64);
  rock.name='Rock_LOD';
  rock.geometry.computeBoundingBox();
  rock.geometry.computeBoundingSphere();
  rock.position.set(28.28,height,.0);
  rock.updateMatrix();
  const relief=new ReefRelief(new Map([[0,group]]));
  relief.prepare(new Map([[rock.name,rock]]));
  relief.add(group,rock,rock);
  const contact=new ArmContact();
  assert.equal(contact.update(0,'a',-4,64,2,0,relief),height);
  assert(contact.grid.image.data[4*9+6]>160);
  assert(Math.abs(contact.update(1,'b',-3.72,64,2,0,relief)-height-.06)<.001);
  assert.equal(contact.grid.image.data[81+40],128);
  const version=contact.grid.version;
  contact.update(1,'b',-3.72,64,2,.04,relief);
  assert.equal(contact.grid.version,version);
}

async function test(){
  testContact();
  const scene=new Scene(),camera=new PerspectiveCamera(75,1.78,.03,500);
  const sea={seaLevel:0,uniforms:{immersed:{value:1}}};
  const bed=new ProceduralSeabed(scene,new Underwater(scene,sea));
  await bed.prepare();
  camera.position.set(-4,-2,65);
  // The initial world-loading probe has no camera metadata.
  bed.update({position:camera.position},true,0);
  const {wildlife}=bed;
  for(const [type,name] of [[5,'agua-viva'],[6,'polvo'],[0,'tartaruga-verde']]){
    camera.userData.fauna={type,depth:-2,yaw:-.4};
    for(let i=0;i<10;i++)bed.update(camera,true,i*.05);
    const batch=wildlife.batches[type];
    assert.equal(batch.name,name);
    assert.equal(batch.count,1);
    assert.equal(wildlife.previous.size,1);
    assert(batch.instanceMatrix.array.every(Number.isFinite));
    for(const a of ['position','color','normal'])assert(batch.geometry.attributes[a].array.every(Number.isFinite));
    assert(batch.geometry.attributes.position.count>3000);
    if(type===0 || type===6){
      const {uv,skinWeight,skinIndex}=batch.geometry.attributes;
      const {skeleton}=bed.templates.get(name);
      assert.equal(skeleton.bones.length,type===6?34:11);
      assert.equal(uv.count,skinWeight.count);
      for(const field of ['pigmentCoord','eyeCoord']){
        const channel=batch.geometry.attributes[field];
        assert.equal(channel.count,uv.count);
        assert(channel.array.every(x=>x>=0 && x<=1));
      }
      assert(uv.array.every(Number.isFinite));
      for(let i=0;i<skinWeight.count;i++){
        assert.equal(skinWeight.getW(i),0);
        assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)-1)<.0001);
      }
      assert(skinIndex.array.every(id=>id<skeleton.bones.length));
      assert.equal(batch.material.bumpMap.image.data.length,512*512*2);
      assert.equal(batch.material.bumpMap,batch.material.roughnessMap);
      if(type===0){
        // Both cheeks must extend from the crown down to the jaw.
        const p=batch.geometry.attributes.position;
        for(const side of [-1,1])for(const height of [.072,-.036]){
          let cheek=false;
          for(let i=0;i<p.count;i++){
            if(Math.abs(p.getZ(i)-.59)<.001 && Math.abs(p.getY(i)-height)<.012 && side*p.getX(i)>.06)cheek=true;
          }
          assert(cheek,'incomplete turtle cross-section');
        }
      }
      const before=skeleton.boneMatrices.slice();
      batch.animateRig(2);
      assert(skeleton.boneMatrices.every(Number.isFinite));
      assert.notDeepEqual(before,skeleton.boneMatrices);
      const triangles=(batch.geometry.index?.count ?? batch.geometry.attributes.position.count)/3;
      assert(triangles <= (type===6 ? 28000 : 12000),name+' exceeds triangle budget');
    }
    if(type===5){
      assert(batch.material.transparent);
      assert(!batch.material.depthWrite);
      assert(batch.renderOrder>2);
    }
  }
  camera.userData.fauna=null;
  camera.position.set(375,-3,-370);
  for(let i=0;i<10;i++)bed.update(camera,true,1+i*.05);
  assert(!wildlife.previous.has('preview'));
  assert(wildlife.batches[0].count>0);
}
test().catch(e=>{console.error(e);process.exitCode=1;});

