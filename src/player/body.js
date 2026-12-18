import {
  AnimationMixer,
  Euler,
  LoopRepeat,
  MathUtils,
  Matrix4,
  Mesh, MeshBasicMaterial, SphereGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from '../../modelos/Personagens/pescador-bonfim/pescador-bonfim.glb';

const CLIP_NAMES = [
  'Idle_Stand',
  'Walk',
  'Run',
  'Swim_Breaststroke',
  'Swim_Tread',
  'Boat_Sit',
];

const _camEuler = new Euler(0, 0, 0, 'YXZ');
const _tmpEuler = new Euler(0, 0, 0, 'YXZ');
const _deltaEuler = new Euler(0, 0, 0, 'XYZ');
const _deltaQuat = new Quaternion();
const _worldQuat = new Quaternion();
const _parentQuat = new Quaternion();
const _rootQuat = new Quaternion();
const _swivelQuat = new Quaternion();
const _rotMat = new Matrix4();
const _rodBasis = new Matrix4();

const _xAx = new Vector3();
const _yAx = new Vector3();
const _zAx = new Vector3();
const _fallbackAx = new Vector3();
const _worldUp = new Vector3(0, 1, 0);

const _shoulderW = new Vector3();
const _toWrist = new Vector3();
const _dir = new Vector3();
const _pole = new Vector3();
const _elbowW = new Vector3();
const _wristW = new Vector3();
const _upperDir = new Vector3();
const _foreDir = new Vector3();
const _bendAxis = new Vector3(), _oldPalm = new Vector3();
const _upperZ = new Vector3();
const _foreZ = new Vector3();

const _rodX = new Vector3();
const _orbit = new Vector3();
const _pinchX = new Vector3(), _pinchZ = new Vector3();
const digits = ['Index','Middle','Ring','Pinky'];
const fingerWeights = {
  rodL:[.92,1,1.03,1.04], rodR:[1.01,.97,.82,.75],
  cameraL:[.82,.94,1,1.05], cameraR:[.56,1.03,1.08,1.09],
  compassR:[.72,.94,1.1,1.22], tillerR:[.9,1,1.04,1.06],
  mapL:[.78,.92,1,1.06], mapR:[.78,.92,1,1.06]
};
const _rodY = new Vector3();
const _rodZ = new Vector3();
const _camRight = new Vector3();
const _camUp = new Vector3();
const _camFwd = new Vector3();
const _boatRight = new Vector3();
const _boatUp = new Vector3();
const _boatFwd = new Vector3();

const _gripWorldL = new Vector3();
const _gripWorldR = new Vector3();
const _wristTargetL = new Vector3();
const _wristTargetR = new Vector3();
const _handDirL = new Vector3();
const _handDirR = new Vector3();
const _dorsumL = new Vector3();
const _dorsumR = new Vector3();
const _poleL = new Vector3();
const _poleR = new Vector3();
const _seatLocal = new Vector3();
const _neckPivot = new Vector3();
const _desiredShoulder = new Vector3();

function shortestTurn(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function dampAngle(current, target, lambda, dt) {
  return current + shortestTurn(target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Aims a glTF rig bone so its world +Y axis points along `yDirWorld` (head -> tail)
 * and its world +Z axis aligns with `zHintWorld` (dorsum / outward reference).
 */
function aimBoneWorld(bone, yDirWorld, zHintWorld) {
  _yAx.copy(yDirWorld).normalize();
  _xAx.crossVectors(_yAx, zHintWorld);
  if (_xAx.lengthSq() < 1e-6) _xAx.crossVectors(_yAx, _fallbackAx.set(1, 0, 0));
  if (_xAx.lengthSq() < 1e-6) _xAx.crossVectors(_yAx, _fallbackAx.set(0, 0, 1));
  _xAx.normalize();
  _zAx.crossVectors(_xAx, _yAx).normalize();

  _rotMat.makeBasis(_xAx, _yAx, _zAx);
  _worldQuat.setFromRotationMatrix(_rotMat);

  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_parentQuat);
  bone.quaternion.copy(_parentQuat).invert().multiply(_worldQuat);
  bone.updateMatrixWorld(false);
}

export async function loadPlayerBody(scene, camera, gear, boat) {
  const gltf = await new GLTFLoader().parseAsync(asset.buffer, '');
  const rig = gltf.scene.getObjectByName('Armature_Pescador');
  const compass = gltf.scene.getObjectByName('Bussola_Mao');
  const compassNeedle = gltf.scene.getObjectByName('Agulha_Bussola');
  const handCamera = gltf.scene.getObjectByName('Camera_Mao');

  if (!rig || !compass || !compassNeedle || !handCamera) {
    throw new Error('O modelo Blender do pescador (pescador-bonfim.glb) está incompleto.');
  }

  return new PlayerBody(scene, camera, gear, boat, {
    rig,
    compass,
    compassNeedle,
    handCamera,
    animations: gltf.animations,
  });
}

export class PlayerBody {
  constructor(scene, camera, gear, boat, { rig, compass, compassNeedle, handCamera, animations }) {
    this.scene = scene;
    this.camera = camera;
    this.gear = gear;
    this.boat = boat;

    this.root = rig;
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.scene.add(this.root);

    this.compass = compass;
    this.compassNeedle = compassNeedle;
    this.compass.position.set(0, 0, 0);
    this.compass.rotation.set(0, 0, 0);
    this.compass.visible = false;
    this.compass.traverse(part => {
      if (part.isMesh) {
        part.castShadow = true;
        part.receiveShadow = true;
      }
    });
    this.scene.add(this.compass);

    this.handCamera = handCamera;
    this.handCamera.position.set(0, 0, 0);
    this.handCamera.rotation.set(0, 0, 0);
    this.handCamera.scale.multiplyScalar(1.27);
    this.handCamera.getObjectByName('Camera_Chassi').scale.multiply(new Vector3(1.63,1.94,1.94));
    this.handCamera.visible = false;
    this.handCamera.traverse(part => {
      if (part.isMesh) {
        part.castShadow = true;
        part.receiveShadow = true;
      }
    });
    this.scene.add(this.handCamera);

    this.bones = new Map();
    this.finsMeshes = [];
    this.skinnedMeshes = [];

    this.root.traverse(obj => {
      if (obj.isBone) {
        obj.userData.restQuat = obj.quaternion.clone();
        obj.userData.restPos = obj.position.clone();
        this.bones.set(obj.name, obj);
      }
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
        this.skinnedMeshes.push(obj);
        if (obj.name.startsWith('Pescador_Nadadeiras')) {
          obj.visible = false;
          this.finsMeshes.push(obj);
        }
      }
    });

    // The first-person asset stops at the collar. Complete its silhouette
    // in the shadow pass without occluding the eye camera or writing depth.
    const shadowOnly = new MeshBasicMaterial({colorWrite:false,depthWrite:false});
    const oval = new SphereGeometry(1,16,12);
    const chest = this.bones.get('Chest');
    for(const [name,y,xRadius,yRadius,zRadius] of [
      ['Neck',.30,.068,.112,.068],['Head',.457,.104,.139,.115]
    ]){
      const part = new Mesh(oval,shadowOnly);
      part.name=name;
      part.scale.set(xRadius,yRadius,zRadius);
      part.position.set(0,y,0);
      part.castShadow=true;
      chest.add(part);
    }

    this.armLengths = {
      L: {
        l1: this.bones.get('Forearm_L')?.position.length() || 0.295,
        l2: this.bones.get('Hand_L')?.position.length() || 0.273,
      },
      R: {
        l1: this.bones.get('Forearm_R')?.position.length() || 0.295,
        l2: this.bones.get('Hand_R')?.position.length() || 0.273,
      },
    };

    this.tillerNode = null;
    this.boat?.model?.traverse(obj => {
      if (!this.tillerNode && /Pega.*tim/i.test(obj.name)) this.tillerNode = obj;
    });

    this.mixer = new AnimationMixer(this.root);
    this.actions = new Map();
    this.weights = new Map();
    for (const name of CLIP_NAMES) {
      const clip = animations.find(c => c.name === name);
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      action.setLoop(LoopRepeat, Infinity);
      const initW = name === 'Idle_Stand' ? 1 : 0;
      action.setEffectiveWeight(initW);
      action.play();
      this.actions.set(name, action);
      this.weights.set(name, initW);
    }

    this.bodyYaw = 0;
    this.seatSwivel = 0;
    this.seatForwardShift = 0;
    this.initializedYaw = false;
    this.tool = '';
    this.equip = 1;
    this.gait = 0;
    this.strafe = 0;
    this.doorReach = null;
    // Three skips writing unchanged animation tracks. Restore the clean
    // mixer pose before each tick so IK never feeds back into the next one.
    this.poseBones = [...this.bones.values()].map(bone=>({
      bone, base:bone.quaternion.clone(), from:bone.quaternion.clone(),
      arm:/^(Clavicle|UpperArm|Forearm|Hand|Thumb|Index|Middle|Ring|Pinky)/.test(bone.name)
    }));
  }

  reachDoor(door,hit){
    if(!hit || this.tool)return;
    this.doorReach={door,local:door.worldToLocal(hit.clone()),elapsed:0};
  }

  blendAnimations(dt, { aboard, swimming, pace, sprinting, backwards }) {
    const targets = {
      Idle_Stand: 0,
      Walk: 0,
      Run: 0,
      Swim_Breaststroke: 0,
      Swim_Tread: 0,
      Boat_Sit: 0,
    };

    if (aboard) {
      targets.Boat_Sit = 1;
    } else if (swimming) {
      const moveT = MathUtils.smoothstep(pace, 0.12, 0.65);
      targets.Swim_Tread = 1 - moveT;
      targets.Swim_Breaststroke = moveT;
      const swimAct = this.actions.get('Swim_Breaststroke');
      if (swimAct) swimAct.setEffectiveTimeScale(MathUtils.clamp(0.82 + (pace / 2.12) * 0.48, 0.80, 1.45));
    } else {
      const walkT = MathUtils.smoothstep(pace, 0.08, 0.55);
      const runT = sprinting ? MathUtils.smoothstep(pace, 2.3, 3.4) : 0;
      targets.Idle_Stand = 1 - walkT;
      targets.Walk = walkT * (1 - runT);
      targets.Run = walkT * runT;
      // Lock walk and run to one distance-driven foot cycle, including
      // the crossfade. Reverse the cycle when backing up.
      const stride=MathUtils.lerp(1.62,2.5,runT);
      this.gait+=dt*pace*(backwards?-1:1)/stride;
      for(const name of ['Walk','Run']){
        const action=this.actions.get(name);
        if(!action)continue;
        action.time=(this.gait-Math.floor(this.gait))*action.getClip().duration;
        action.setEffectiveTimeScale(0);
      }
    }

    const rate = dt > 0 ? 11 : 1000;
    let sum = 0;
    for (const name of CLIP_NAMES) {
      const prev = this.weights.get(name) ?? 0;
      const next = dt > 0 ? MathUtils.damp(prev, targets[name], rate, dt) : targets[name];
      const clamped = next < 0.001 ? 0 : next;
      this.weights.set(name, clamped);
      sum += clamped;
    }
    if (sum > 1e-5) {
      for (const [name, action] of this.actions) {
        const w = (this.weights.get(name) ?? 0) / sum;
        this.weights.set(name, w);
        action.setEffectiveWeight(w);
      }
    }
    this.mixer.update(dt);
  }

  curlFingers(side, curlRad, splayRad = 0, pinchThumb = 0) {
    const s = side === 'R' ? 1 : -1;
    const weights = fingerWeights[this.tool+side];
    const rod = this.tool==='rod';
    const release = rod && side==='L' ? this.fingerRelease : 0;
    for (let idx = 0; idx < 4; idx++) {
      const curl = (weights ? curlRad*weights[idx] : curlRad+idx*.035)
        + (rod ? this.gripForce : 0) - (idx===0 ? .85*release : 0);
      const sp = (1.5 - idx) * (splayRad + .034*Math.max(0,1-curl)) * s;
      const middle = Math.min(1.62,curl*1.16);
      for (let seg=1;seg<=3;seg++) {
        const bone = this.bones.get(`${digits[idx]}${seg}_${side}`);
        if (!bone) continue;
        const bend = seg===1 ? curl*(.78+.026*idx) : seg===2 ? middle : middle*.64;
        _deltaEuler.set(-bend, 0, seg===1 ? sp : 0, 'XYZ');
        _deltaQuat.setFromEuler(_deltaEuler);
        bone.quaternion.copy(bone.userData.restQuat).multiply(_deltaQuat);
        bone.updateMatrixWorld(false);
      }
    }
    const thumbCurl = curlRad + pinchThumb - .12*release;
    for (const [seg, mult] of [['1', 0.48], ['2', 0.72], ['3', 0.65]]) {
      const bone = this.bones.get(`Thumb${seg}_${side}`);
      if (!bone) continue;
      const base = seg==='1';
      const opposition = rod && s===1 ? .64 : weights ? .46 : .18;
      _deltaEuler.set(-thumbCurl*mult*.69, base ? -s*opposition*thumbCurl : 0,
        s*thumbCurl*(base ? -.54 : -.11), 'YXZ');
      if(this.tool==='compass' && s===1){
        if(base)_deltaEuler.set(-.42,-.68,.18,'YXZ');
        else _deltaEuler.set(-.53,0,-.19,'XYZ');
      }
      if(rod && s===1){
        // Oppose the index and middle fingers on the near side of the knob.
        if(base)_deltaEuler.set(-.38,.48,-.17,'YXZ');
        else if(seg==='2')_deltaEuler.set(-.51-this.gripForce,0,-1.33,'YXZ');
        else _deltaEuler.set(-.49,0,-.46,'YXZ');
      }
      _deltaQuat.setFromEuler(_deltaEuler);
      bone.quaternion.copy(bone.userData.restQuat).multiply(_deltaQuat);
      bone.updateMatrixWorld(false);
    }
  }

  solveArmIK(side, wristTargetWorld, poleWorld, handDirWorld, dorsumZWorld, curlRad, splayRad = 0, pinchThumb = 0, pass=0) {
    const upperBone = this.bones.get(`UpperArm_${side}`);
    const foreBone = this.bones.get(`Forearm_${side}`);
    const handBone = this.bones.get(`Hand_${side}`);
    if (!upperBone || !foreBone || !handBone) return;

    const { l1, l2 } = this.armLengths[side];
    upperBone.parent.updateWorldMatrix(true, false);
    upperBone.updateWorldMatrix(false, false);
    upperBone.getWorldPosition(_shoulderW);

    _toWrist.subVectors(wristTargetWorld, _shoulderW);
    const rawDist = _toWrist.length();
    const maxReach = l1 + l2 - 0.004;
    const minReach = Math.abs(l1 - l2) + 0.04;
    const dist = MathUtils.clamp(rawDist, minReach, maxReach);
    _dir.copy(_toWrist).divideScalar(Math.max(1e-5, rawDist));

    const cosA = MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    _pole.copy(poleWorld).addScaledVector(_dir, -poleWorld.dot(_dir));
    if (_pole.lengthSq() < 1e-6) _pole.set(0, -1, 0);
    else _pole.normalize();

    _elbowW.copy(_shoulderW)
      .addScaledVector(_dir, cosA * l1)
      .addScaledVector(_pole, sinA * l1);
    _wristW.copy(_shoulderW).addScaledVector(_dir, dist);

    _upperDir.subVectors(_elbowW, _shoulderW).normalize();
    _foreDir.subVectors(_wristW, _elbowW).normalize();

    // Pivot around the grip and solve the elbow again after limiting wrist flexion.
    const rod=this.tool==='rod';
    if((rod || this.tool==='compass' || this.tool==='camera' || this.tool==='map') && pass<3){
      const excess=handDirWorld.angleTo(_foreDir)-(rod ? .24 : .45);
      if(excess>.005 || (rod && side==='R')){
        _bendAxis.crossVectors(handDirWorld,_foreDir).normalize();
        _oldPalm.copy(handDirWorld);
        if(excess>0)handDirWorld.applyAxisAngle(_bendAxis,excess);
        if(rod && side==='R'){
          // Keep the knob in the same palm-space socket as the wrist rolls.
          _pinchX.crossVectors(handDirWorld,dorsumZWorld).normalize();
          _pinchZ.crossVectors(_pinchX,handDirWorld);
          wristTargetWorld.copy(_gripWorldR).addScaledVector(_pinchX,.017)
            .addScaledVector(handDirWorld,-.085).addScaledVector(_pinchZ,.028);
        }else wristTargetWorld.addScaledVector(_oldPalm.sub(handDirWorld),rod ? .078 : .056);
        return this.solveArmIK(side,wristTargetWorld,poleWorld,handDirWorld,dorsumZWorld,
          curlRad,splayRad,pinchThumb,pass+1);
      }
    }

    // Distribute 65% of hand pronation/supination onto the forearm for twist-free wrists
    _upperZ.copy(_pole).multiplyScalar(0.45).addScaledVector(_worldUp, 0.55).normalize();
    _foreZ.copy(_upperZ).multiplyScalar(0.35).addScaledVector(dorsumZWorld, 0.65).normalize();

    aimBoneWorld(upperBone, _upperDir, _upperZ);
    aimBoneWorld(foreBone, _foreDir, _foreZ);
    aimBoneWorld(handBone, handDirWorld, dorsumZWorld);
    this.curlFingers(side, curlRad, splayRad, pinchThumb);
  }

  rotateBoneWorld(boneName, rightAxis, pitchAngle, yawAngle = 0) {
    const bone = this.bones.get(boneName);
    if (!bone || !bone.parent) return;
    bone.parent.updateWorldMatrix(true, false);
    bone.updateWorldMatrix(false, false);
    bone.getWorldQuaternion(_worldQuat);
    if (Math.abs(yawAngle) > 1e-5) {
      _deltaQuat.setFromAxisAngle(_worldUp, yawAngle);
      _worldQuat.premultiply(_deltaQuat);
    }
    if (Math.abs(pitchAngle) > 1e-5) {
      _deltaQuat.setFromAxisAngle(rightAxis, pitchAngle);
      _worldQuat.premultiply(_deltaQuat);
    }
    bone.parent.getWorldQuaternion(_parentQuat);
    bone.quaternion.copy(_parentQuat).invert().multiply(_worldQuat);
    bone.updateMatrixWorld(false);
  }

  update(dt, { mode, player, boat = this.boat, gear = this.gear, slot, fishing, chart, oceanTime = 0, takingPhoto = false, holdingMap = false, mapRect = null }) {
    const holdingMapActive = Boolean(holdingMap);
    const visible = mode === 'play' || holdingMapActive;
    this.root.visible = visible;
    if (!visible) {
      this.compass.visible = false;
      this.handCamera.visible = false;
      return;
    }

    this.camera.updateMatrixWorld(true);
    const camPos = this.camera.position;
    _camEuler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    const camYaw = _camEuler.y;
    const camPitch = _camEuler.x;
    const lookingDown = MathUtils.smoothstep(-camPitch,.52,1.48);

    if (!this.initializedYaw) {
      this.bodyYaw = camYaw;
      this.initializedYaw = true;
    }

    const activeBoat = boat ?? this.boat;
    const aboard = Boolean(activeBoat?.aboard || player.aboard);
    const swimming = Boolean(player.swimming && !aboard);
    const holdingRod = Boolean(!holdingMapActive && gear?.rod?.visible && (slot === 1 || fishing?.session?.controlsRod || gear.draw>0));
    const holdingCompass = Boolean(!holdingMapActive && !holdingRod && slot === 2);
    const holdingCamera = Boolean(!holdingMapActive && !holdingRod && slot === 3);
    const holdingTool = holdingRod || holdingCompass || holdingCamera || holdingMapActive;
    const tool=holdingRod?'rod':holdingCompass?'compass':holdingCamera?'camera':holdingMapActive?'map':aboard?'tiller':'';
    if(tool!==this.tool){
      this.tool=tool;
      this.equip=0;
      this.doorReach=null;
      for(const p of this.poseBones)if(p.arm)p.from.copy(p.bone.quaternion);
    }
    this.equip=dt>0?Math.min(1,this.equip+dt/.23):1;
    const grip=MathUtils.smoothstep(this.equip,0,1);
    const motion=player.view?.reducedMotion?.matches?0:1;
    const velocity=player.velocity;
    const forward=velocity?-velocity.x*Math.sin(camYaw)-velocity.z*Math.cos(camYaw):0;
    const side=velocity?velocity.x*Math.cos(camYaw)-velocity.z*Math.sin(camYaw):0;
    this.strafe=MathUtils.damp(this.strafe,MathUtils.clamp(side/3,-1,1),10,dt);
    const step=2*Math.PI*this.gait;
    const sway=motion*Math.min(1,(player.pace??0)/2.55);
    const lift=(1-grip)*.23;
    const bob=motion*.004*Math.sin(oceanTime*2.2)+sway*.006*Math.cos(2*step);
    const drift=sway*.008*Math.sin(step)-.012*this.strafe;

    for (const fin of this.finsMeshes) fin.visible = swimming;

    // 1. Advance Blender skeletal animations
    for(const p of this.poseBones)p.bone.quaternion.copy(p.base);
    this.blendAnimations(dt, {
      aboard,
      swimming,
      pace: player.pace ?? 0,
      sprinting: Boolean(player.sprinting),
      backwards:forward<-.15,
    });
    for(const p of this.poseBones)p.base.copy(p.bone.quaternion);

    // 2. Position & orient armature root + torso posture by state
    if (aboard && activeBoat?.model) {
      activeBoat.model.updateMatrixWorld(true);
      const boatYaw = activeBoat.yaw ?? activeBoat.model.rotation.y;
      const relYaw = shortestTurn(camYaw - boatYaw);
      const desiredSwivel = holdingTool ? (relYaw + (holdingRod ? -0.22 : 0)) * 0.72 : 0;
      const desiredShift = holdingTool ? 0.11 : 0;
      this.seatSwivel = dt > 0 ? MathUtils.damp(this.seatSwivel, desiredSwivel, 9, dt) : desiredSwivel;
      this.seatForwardShift = dt > 0 ? MathUtils.damp(this.seatForwardShift, desiredShift, 9, dt) : desiredShift;

      // Stern wooden bench (`Banco de madeira`) anchor in Barco_Bonfim local space
      _seatLocal.set(0.0, -0.46, 1.06 - this.seatForwardShift).applyMatrix4(activeBoat.model.matrixWorld);
      this.root.position.copy(_seatLocal);

      _swivelQuat.setFromAxisAngle(_worldUp, this.seatSwivel);
      this.root.quaternion.copy(activeBoat.model.quaternion).multiply(_swivelQuat);
      this.root.updateMatrixWorld(true);
      this.bodyYaw = boatYaw + this.seatSwivel;

      const remainingYaw = MathUtils.clamp(
        shortestTurn(camYaw + (holdingRod ? -0.22 : 0) - this.bodyYaw),
        -0.85,
        0.85,
      );
      const faceYaw = this.bodyYaw + remainingYaw;
      _boatRight.set(Math.cos(faceYaw), 0, -Math.sin(faceYaw));
      // Negative pitch around rightAxis leans torso forward toward Piloto_Olhos / downward pitch
      const toolPitch = holdingTool ? MathUtils.clamp(-0.18 + camPitch * 0.30, -0.42, 0.25)*(1-lookingDown) : 0;
      this.rotateBoneWorld('Spine', _boatRight, toolPitch * 0.45, remainingYaw * 0.42);
      this.rotateBoneWorld('Chest', _boatRight, toolPitch * 0.55, remainingYaw * 0.58);
    } else if (swimming) {
      this.bodyYaw = dt > 0 ? dampAngle(this.bodyYaw, camYaw, 10, dt) : camYaw;
      const moveT = MathUtils.smoothstep(player.pace ?? 0, 0.12, 0.65);
      const bodyLean = 0.36 * moveT;
      const followPitch = camPitch * 0.72;

      _tmpEuler.set(followPitch - bodyLean, this.bodyYaw, 0, 'YXZ');
      _rootQuat.setFromEuler(_tmpEuler);

      // Keep neck/shoulders locked cleanly below & slightly behind eye camera
      _neckPivot.set(0, 1.385, 0.006).applyQuaternion(_rootQuat);
      _tmpEuler.set(followPitch, this.bodyYaw, 0, 'YXZ');
      _desiredShoulder.set(0, -0.21, 0.09).applyEuler(_tmpEuler).add(camPos);

      this.root.position.subVectors(_desiredShoulder, _neckPivot);
      this.root.quaternion.copy(_rootQuat);
      this.root.updateMatrixWorld(true);

      // Counter-pitch Spine & Chest so breaststroke arms sweep directly into forward view
      // while pelvis, shorts, legs, and diving fins trail behind the swimmer!
      if (bodyLean > 0.001) {
        _camRight.set(Math.cos(this.bodyYaw), 0, -Math.sin(this.bodyYaw));
        this.rotateBoneWorld('Spine', _camRight, bodyLean * 0.48, 0);
        this.rotateBoneWorld('Chest', _camRight, bodyLean * 0.52, 0);
      }
    } else {
      const yawDiff = shortestTurn(camYaw - this.bodyYaw);
      const maxLag = holdingTool ? 0.08 : 0.38;
      if (Math.abs(yawDiff) > maxLag) this.bodyYaw = camYaw - Math.sign(yawDiff) * maxLag;
      this.bodyYaw = dt > 0 ? dampAngle(this.bodyYaw, camYaw, 10, dt) : camYaw;

      const activeYaw = (holdingTool ? camYaw : this.bodyYaw) - (holdingRod ? .24*grip : 0)
        - (holdingTool?0:this.strafe*.38);
      const forwardX = -Math.sin(activeYaw);
      const forwardZ = -Math.cos(activeYaw);
      // Keep the collar behind the sightline even while switching tools.
      const backOffset = MathUtils.lerp(holdingRod ? .025 : holdingTool ? .045 : .09,.215,lookingDown);

      this.root.position.set(
        camPos.x - forwardX * backOffset,
        player.feet.y,
        camPos.z - forwardZ * backOffset,
      );
      this.root.rotation.set(0, activeYaw, 0);
      this.root.updateMatrixWorld(true);

      if (holdingTool) {
        _camRight.set(Math.cos(activeYaw), 0, -Math.sin(activeYaw));
        const chestFollow = MathUtils.clamp(camPitch * 0.34, -0.38, 0.34)*(1-lookingDown);
        this.rotateBoneWorld('Spine', _camRight, chestFollow * 0.38, 0);
        this.rotateBoneWorld('Chest', _camRight, chestFollow * 0.62, 0);
      }
    }

    if (holdingRod) {
      // Protract left clavicle slightly forward in world space when reaching across chest
      this.rotateBoneWorld('Clavicle_L', _worldUp, 0, .22+.08*gear.castFollow-.055*gear.castLoad);
    }

    this.root.updateMatrixWorld(true);

    // Camera & root basis vectors for natural outward-down elbow pole hints
    this.camera.matrixWorld.extractBasis(_camRight, _camUp, _camFwd);
    _camFwd.negate(); // world forward look direction (-Z of camera)
    _poleL.copy(_camRight).multiplyScalar(-0.75).addScaledVector(_camUp, -0.65).addScaledVector(_camFwd, -0.25).normalize();
    _poleR.copy(_camRight).multiplyScalar(0.75).addScaledVector(_camUp, -0.65).addScaledVector(_camFwd, -0.25).normalize();

    this.compass.visible = holdingCompass;
    // Hide the rig only for the captured frame without restarting the draw.
    this.handCamera.visible = holdingCamera && !takingPhoto;
    if(takingPhoto)this.root.visible=false;

    // 3. Post-mixer 2-bone skinned arm IK for interactive tools & boat tiller
    if (holdingRod && gear?.rod) {
      this.fingerRelease=gear.releaseFinger;
      this.gripForce=.06*gear.castLoad+.055*gear.load+.025*gear.winding;
      gear.rod.updateWorldMatrix(true, true);
      _rodBasis.extractRotation(gear.rod.matrixWorld);
      _rodBasis.extractBasis(_rodX, _rodY, _rodZ);

      // Left hand wraps around cork foregrip (`Empunhadura_dianteira` at rod-local Y = 0.125)
      _gripWorldL.set(0.0, 0.125, 0.004).applyMatrix4(gear.rod.matrixWorld);
      _handDirL.copy(_rodX).multiplyScalar(.81)
        .addScaledVector(_rodY, .24+.09*gear.castLoad)
        .addScaledVector(_rodZ, .08)
        .normalize();
      _dorsumL.copy(_rodX).multiplyScalar(-0.46)
        .addScaledVector(_rodZ, -0.88)
        .normalize();
      _wristTargetL.copy(_gripWorldL)
        .addScaledVector(_handDirL, -.078)
        .addScaledVector(_dorsumL, .027);

      // Right hand pinches & orbits directly with spinning reel crank knob (`Pega_da_manivela`)
      const knobNode = gear.crankKnob ?? gear.crank;
      knobNode.updateWorldMatrix(true, false);
      knobNode.getWorldPosition(_gripWorldR);
      gear.crank.getWorldPosition(_orbit);
      _orbit.subVectors(_gripWorldR,_orbit).addScaledVector(_rodX,-_orbit.dot(_rodX)).normalize();
      const forward=_orbit.dot(_rodY), height=_orbit.dot(_rodZ);
      const roll = forward*(.12+.09*gear.winding)-.07*height;
      _poleR.addScaledVector(_orbit,.09+.08*gear.winding);
      _handDirR.copy(_rodX).multiplyScalar(-.45)
        .addScaledVector(_rodY, .78+.12*forward)
        .addScaledVector(_rodZ, .68+.13*height)
        .normalize();
      _dorsumR.copy(_rodX).multiplyScalar(0.84)
        .addScaledVector(_rodZ, .32)
        .applyAxisAngle(_handDirR,roll)
        .normalize();
      _wristTargetR.copy(_gripWorldR)
        .addScaledVector(_handDirR, -.078)
        .addScaledVector(_dorsumR, .022)
        .addScaledVector(_rodX,.012);

      this.solveArmIK('L', _wristTargetL, _poleL, _handDirL, _dorsumL, 1.28, 0.01, 0.15);
      this.solveArmIK('R', _wristTargetR, _poleR, _handDirR, _dorsumR, 1.18, 0.0, 0.28);
    } else if (holdingCamera) {
      this.handCamera.position.set(drift, -.116 + bob - lift + .102*lookingDown, -.355).applyMatrix4(this.camera.matrixWorld);
      this.handCamera.quaternion.copy(this.camera.quaternion);
      this.handCamera.rotateX(0.14);
      this.handCamera.updateMatrixWorld(true);

      _gripWorldL.set(-.069, -.011, .005).applyMatrix4(this.handCamera.matrixWorld);
      _gripWorldR.set(.070, .001, .005).applyMatrix4(this.handCamera.matrixWorld);

      _handDirL.copy(_camFwd).multiplyScalar(0.85).addScaledVector(_camUp, 0.45).addScaledVector(_camRight, 0.22).normalize();
      _dorsumL.copy(_camRight).multiplyScalar(-0.92).addScaledVector(_camUp, 0.25).normalize();
      _wristTargetL.copy(_gripWorldL).addScaledVector(_handDirL, -0.056).addScaledVector(_dorsumL, 0.018);

      _handDirR.copy(_camFwd).multiplyScalar(0.85).addScaledVector(_camUp, 0.45).addScaledVector(_camRight, -0.22).normalize();
      _dorsumR.copy(_camRight).multiplyScalar(0.92).addScaledVector(_camUp, 0.25).normalize();
      _wristTargetR.copy(_gripWorldR).addScaledVector(_handDirR, -0.056).addScaledVector(_dorsumR, 0.018);

      this.solveArmIK('L', _wristTargetL, _poleL, _handDirL, _dorsumL, 0.92, 0.01, 0.18);
      this.solveArmIK('R', _wristTargetR, _poleR, _handDirR, _dorsumR, 0.92, 0.01, 0.18);
    } else if (holdingMapActive) {
      // Anchor both Blender hands directly onto the lower-left and lower-right edges of the chart modal.
      const raise = (1 - grip) * 0.14;
      const dist = 0.36;
      const halfH = dist * Math.tan(MathUtils.degToRad((this.camera.fov || 64) * 0.5));
      const halfW = halfH * (this.camera.aspect || 16 / 9);
      let lx = -0.195, rx = 0.195, ly = -0.095;
      if (mapRect && mapRect.width > 0 && typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
        const vw = window.innerWidth, vh = window.innerHeight;
        const ndcL = ((mapRect.left + 6) / vw) * 2 - 1;
        const ndcR = ((mapRect.right - 6) / vw) * 2 - 1;
        const ndcY = -((mapRect.bottom - 38) / vh) * 2 + 1;
        lx = ndcL * halfW;
        rx = ndcR * halfW;
        ly = ndcY * halfH;
      }
      _gripWorldL.set(lx + drift * 0.4, ly + bob - raise, -dist).applyMatrix4(this.camera.matrixWorld);
      _gripWorldR.set(rx + drift * 0.4, ly + bob - raise, -dist).applyMatrix4(this.camera.matrixWorld);

      _handDirL.copy(_camUp).multiplyScalar(0.72).addScaledVector(_camFwd, 0.55).addScaledVector(_camRight, 0.35).normalize();
      _dorsumL.copy(_camRight).multiplyScalar(-0.65).addScaledVector(_camFwd, -0.70).addScaledVector(_camUp, -0.15).normalize();
      _wristTargetL.copy(_gripWorldL).addScaledVector(_handDirL, -0.056).addScaledVector(_dorsumL, 0.018);

      _handDirR.copy(_camUp).multiplyScalar(0.72).addScaledVector(_camFwd, 0.55).addScaledVector(_camRight, -0.35).normalize();
      _dorsumR.copy(_camRight).multiplyScalar(0.65).addScaledVector(_camFwd, -0.70).addScaledVector(_camUp, -0.15).normalize();
      _wristTargetR.copy(_gripWorldR).addScaledVector(_handDirR, -0.056).addScaledVector(_dorsumR, 0.018);

      this.solveArmIK('L', _wristTargetL, _poleL, _handDirL, _dorsumL, 0.72, 0.02, 0.15);
      this.solveArmIK('R', _wristTargetR, _poleR, _handDirR, _dorsumR, 0.72, 0.02, 0.15);
    } else if (holdingCompass) {
      this.compass.position.set(.142+drift, -.107 + bob - lift + .115*lookingDown, -.345).applyMatrix4(this.camera.matrixWorld);
      this.compass.quaternion.copy(this.camera.quaternion);
      this.compass.rotateX(1.01-.6*(1-grip));
      this.compass.rotateZ(-0.14);
      this.compass.updateMatrixWorld(true);

      const guide = chart?.guidance(this.camera);
      const heading = guide ? guide.yaw : (chart?.heading(this.camera) ?? 0);
      this.compassNeedle.rotation.y = guide
        ? (guide.arrived ? 0 : -guide.turn)
        : heading;

      // Right palm cradles underside of brass compass casing so dial stays unobstructed
      _gripWorldR.set(0.006, -0.012, 0.008).applyMatrix4(this.compass.matrixWorld);
      _poleR.addScaledVector(_camFwd,-.92*lookingDown);
      _handDirR.copy(_camFwd).multiplyScalar(.82-.32*lookingDown).addScaledVector(_camRight, -.45-.19*lookingDown).addScaledVector(_camUp, .26+.29*lookingDown).normalize();
      _dorsumR.copy(_camUp).multiplyScalar(-0.82).addScaledVector(_camRight, 0.52).normalize();
      _wristTargetR.copy(_gripWorldR).addScaledVector(_handDirR, -0.056).addScaledVector(_dorsumR, 0.018);

      this.solveArmIK('R', _wristTargetR, _poleR, _handDirR, _dorsumR, 0.64, 0.015, 0.12);
    } else if (aboard && activeBoat?.model) {
      // Seated pilot: left hand rests on left knee (`Boat_Sit` clip), right hand grips outboard tiller
      activeBoat.model.matrixWorld.extractBasis(_boatRight, _boatUp, _boatFwd);
      _boatFwd.negate(); // bow forward (-Z of Barco_Bonfim)

      if (this.tillerNode) {
        this.tillerNode.updateWorldMatrix(true, false);
        this.tillerNode.getWorldPosition(_gripWorldR);
      } else {
        _gripWorldR.set(0.218, 0.535, 1.18).applyMatrix4(activeBoat.model.matrixWorld);
      }

      _handDirR.copy(_boatFwd).multiplyScalar(-0.35)
        .addScaledVector(_boatUp, -0.78)
        .addScaledVector(_boatRight, 0.25)
        .normalize();
      _dorsumR.copy(_boatRight).multiplyScalar(0.68)
        .addScaledVector(_boatUp, 0.68)
        .normalize();
      _wristTargetR.copy(_gripWorldR)
        .addScaledVector(_handDirR, -0.055)
        .addScaledVector(_dorsumR, 0.018);
      _poleR.copy(_boatRight).multiplyScalar(0.82).addScaledVector(_boatUp, -0.45).addScaledVector(_boatFwd, -0.30).normalize();

      this.solveArmIK('R', _wristTargetR, _poleR, _handDirR, _dorsumR, 1.05, 0.0, 0.22);
    } else if(this.doorReach && !swimming){
      const reach=this.doorReach;
      reach.elapsed+=dt;
      const t=reach.elapsed;
      const weight=MathUtils.smoothstep(t,0,.15)*(1-MathUtils.smoothstep(t,.26,.53));
      reach.door.localToWorld(_gripWorldR.copy(reach.local));
      _handDirR.subVectors(_gripWorldR,camPos).normalize();
      _wristTargetR.copy(_gripWorldR).addScaledVector(_handDirR,-.15);
      this.solveArmIK('R',_wristTargetR,_poleR,_handDirR,_camUp,.22,.045,.1);
      for(const p of this.poseBones)if(p.arm && p.bone.name.endsWith('_R'))
        p.bone.quaternion.slerp(p.base,1-weight);
      if(t>=.53)this.doorReach=null;
    }
    if(grip<1)for(const p of this.poseBones)if(p.arm)p.bone.quaternion.slerp(p.from,1-grip);
    this.root.updateMatrixWorld(true);
  }
}
