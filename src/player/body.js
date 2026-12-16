import {
  AnimationMixer,
  Euler,
  LoopRepeat,
  MathUtils,
  Matrix4,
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
const _upperZ = new Vector3();
const _foreZ = new Vector3();

const _rodX = new Vector3();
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
  }

  blendAnimations(dt, { aboard, swimming, pace, sprinting }) {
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
      const walkAct = this.actions.get('Walk');
      if (walkAct) walkAct.setEffectiveTimeScale(MathUtils.clamp(pace / 2.35, 0.60, 1.40));
      const runAct = this.actions.get('Run');
      if (runAct) runAct.setEffectiveTimeScale(MathUtils.clamp(pace / 4.25, 0.75, 1.35));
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
    const names = ['Index', 'Middle', 'Ring', 'Pinky'];
    for (let idx = 0; idx < 4; idx++) {
      const sp = (1.5 - idx) * splayRad * s;
      const stagger = idx * 0.035;
      for (const [seg, mult] of [['1', 0.85], ['2', 1.05], ['3', 0.82]]) {
        const bone = this.bones.get(`${names[idx]}${seg}_${side}`);
        if (!bone) continue;
        _deltaEuler.set(-(curlRad + stagger) * mult, 0, seg === '1' ? sp : 0, 'XYZ');
        _deltaQuat.setFromEuler(_deltaEuler);
        bone.quaternion.copy(bone.userData.restQuat).multiply(_deltaQuat);
        bone.updateMatrixWorld(false);
      }
    }
    const thumbCurl = curlRad + pinchThumb;
    for (const [seg, mult] of [['1', 0.48], ['2', 0.72], ['3', 0.65]]) {
      const bone = this.bones.get(`Thumb${seg}_${side}`);
      if (!bone) continue;
      _deltaEuler.set(-thumbCurl * mult * 0.68, 0, s * thumbCurl * mult * 0.46, 'XYZ');
      _deltaQuat.setFromEuler(_deltaEuler);
      bone.quaternion.copy(bone.userData.restQuat).multiply(_deltaQuat);
      bone.updateMatrixWorld(false);
    }
  }

  solveArmIK(side, wristTargetWorld, poleWorld, handDirWorld, dorsumZWorld, curlRad, splayRad = 0, pinchThumb = 0) {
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

  update(dt, { mode, player, boat = this.boat, gear = this.gear, slot, fishing, chart, oceanTime = 0, takingPhoto = false }) {
    const visible = mode === 'play';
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

    if (!this.initializedYaw) {
      this.bodyYaw = camYaw;
      this.initializedYaw = true;
    }

    const activeBoat = boat ?? this.boat;
    const aboard = Boolean(activeBoat?.aboard || player.aboard);
    const swimming = Boolean(player.swimming && !aboard);
    const holdingRod = Boolean(gear?.rod?.visible && (slot === 1 || fishing?.session?.controlsRod));
    const holdingCompass = Boolean(!holdingRod && slot === 2);
    const holdingCamera = Boolean(!holdingRod && slot === 3 && !takingPhoto);
    const holdingTool = holdingRod || holdingCompass || holdingCamera;

    for (const fin of this.finsMeshes) fin.visible = swimming;

    // 1. Advance Blender skeletal animations
    this.blendAnimations(dt, {
      aboard,
      swimming,
      pace: player.pace ?? 0,
      sprinting: Boolean(player.sprinting),
    });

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
      const toolPitch = holdingTool ? MathUtils.clamp(-0.18 + camPitch * 0.30, -0.42, 0.25) : 0;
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

      const activeYaw = (holdingTool ? camYaw : this.bodyYaw) + (holdingRod ? -0.24 : 0);
      const forwardX = -Math.sin(activeYaw);
      const forwardZ = -Math.cos(activeYaw);
      const backOffset = holdingRod ? 0.025 : holdingTool ? 0.045 : 0.09;

      this.root.position.set(
        camPos.x - forwardX * backOffset,
        player.feet.y,
        camPos.z - forwardZ * backOffset,
      );
      this.root.rotation.set(0, activeYaw, 0);
      this.root.updateMatrixWorld(true);

      if (holdingTool) {
        _camRight.set(Math.cos(activeYaw), 0, -Math.sin(activeYaw));
        const chestFollow = MathUtils.clamp(camPitch * 0.34, -0.38, 0.34);
        this.rotateBoneWorld('Spine', _camRight, chestFollow * 0.38, 0);
        this.rotateBoneWorld('Chest', _camRight, chestFollow * 0.62, 0);
      }
    }

    if (holdingRod) {
      // Protract left clavicle slightly forward in world space when reaching across chest
      this.rotateBoneWorld('Clavicle_L', _worldUp, 0, 0.22);
    }

    this.root.updateMatrixWorld(true);

    // Camera & root basis vectors for natural outward-down elbow pole hints
    this.camera.matrixWorld.extractBasis(_camRight, _camUp, _camFwd);
    _camFwd.negate(); // world forward look direction (-Z of camera)
    _poleL.copy(_camRight).multiplyScalar(-0.75).addScaledVector(_camUp, -0.65).addScaledVector(_camFwd, -0.25).normalize();
    _poleR.copy(_camRight).multiplyScalar(0.75).addScaledVector(_camUp, -0.65).addScaledVector(_camFwd, -0.25).normalize();

    this.compass.visible = holdingCompass;
    this.handCamera.visible = holdingCamera;

    // 3. Post-mixer 2-bone skinned arm IK for interactive tools & boat tiller
    if (holdingRod && gear?.rod) {
      gear.rod.updateWorldMatrix(true, true);
      _rodBasis.extractRotation(gear.rod.matrixWorld);
      _rodBasis.extractBasis(_rodX, _rodY, _rodZ);

      // Left hand wraps around cork foregrip (`Empunhadura_dianteira` at rod-local Y = 0.125)
      _gripWorldL.set(0.0, 0.125, 0.004).applyMatrix4(gear.rod.matrixWorld);
      _handDirL.copy(_rodX).multiplyScalar(0.56)
        .addScaledVector(_rodY, 0.76)
        .addScaledVector(_rodZ, -0.14)
        .normalize();
      _dorsumL.copy(_rodX).multiplyScalar(-0.46)
        .addScaledVector(_rodZ, -0.88)
        .normalize();
      _wristTargetL.copy(_gripWorldL)
        .addScaledVector(_handDirL, -0.056)
        .addScaledVector(_dorsumL, 0.022);

      // Right hand pinches & orbits directly with spinning reel crank knob (`Pega_da_manivela`)
      const knobNode = gear.crankKnob ?? gear.crank;
      knobNode.updateWorldMatrix(true, false);
      knobNode.getWorldPosition(_gripWorldR);
      _handDirR.copy(_rodX).multiplyScalar(-0.30)
        .addScaledVector(_rodY, 0.80)
        .addScaledVector(_rodZ, 0.46)
        .normalize();
      _dorsumR.copy(_rodX).multiplyScalar(0.84)
        .addScaledVector(_rodZ, 0.50)
        .normalize();
      _wristTargetR.copy(_gripWorldR)
        .addScaledVector(_handDirR, -0.066)
        .addScaledVector(_dorsumR, 0.018);

      this.solveArmIK('L', _wristTargetL, _poleL, _handDirL, _dorsumL, 1.28, 0.01, 0.15);
      this.solveArmIK('R', _wristTargetR, _poleR, _handDirR, _dorsumR, 1.18, 0.0, 0.28);
    } else if (holdingCamera) {
      const bob = Math.sin(oceanTime * 2.0) * 0.004;
      this.handCamera.position.set(0.0, -0.23 + bob, -0.34).applyMatrix4(this.camera.matrixWorld);
      this.handCamera.quaternion.copy(this.camera.quaternion);
      this.handCamera.rotateX(0.14);
      this.handCamera.updateMatrixWorld(true);

      _gripWorldL.set(-0.072, -0.010, 0.010).applyMatrix4(this.handCamera.matrixWorld);
      _gripWorldR.set(0.072, -0.010, 0.010).applyMatrix4(this.handCamera.matrixWorld);

      _handDirL.copy(_camFwd).multiplyScalar(0.85).addScaledVector(_camUp, 0.45).addScaledVector(_camRight, 0.22).normalize();
      _dorsumL.copy(_camRight).multiplyScalar(-0.92).addScaledVector(_camUp, 0.25).normalize();
      _wristTargetL.copy(_gripWorldL).addScaledVector(_handDirL, -0.056).addScaledVector(_dorsumL, 0.018);

      _handDirR.copy(_camFwd).multiplyScalar(0.85).addScaledVector(_camUp, 0.45).addScaledVector(_camRight, -0.22).normalize();
      _dorsumR.copy(_camRight).multiplyScalar(0.92).addScaledVector(_camUp, 0.25).normalize();
      _wristTargetR.copy(_gripWorldR).addScaledVector(_handDirR, -0.056).addScaledVector(_dorsumR, 0.018);

      this.solveArmIK('L', _wristTargetL, _poleL, _handDirL, _dorsumL, 0.92, 0.01, 0.18);
      this.solveArmIK('R', _wristTargetR, _poleR, _handDirR, _dorsumR, 0.92, 0.01, 0.18);
    } else if (holdingCompass) {
      const bob = Math.sin(oceanTime * 2.2) * 0.005;
      this.compass.position.set(0.17, -0.19 + bob, -0.34).applyMatrix4(this.camera.matrixWorld);
      this.compass.quaternion.copy(this.camera.quaternion);
      this.compass.rotateX(0.68);
      this.compass.rotateZ(-0.14);
      this.compass.updateMatrixWorld(true);

      const guide = chart?.guidance(this.camera);
      const heading = guide ? guide.yaw : (chart?.heading(this.camera) ?? 0);
      this.compassNeedle.rotation.y = guide
        ? (guide.arrived ? 0 : -guide.turn)
        : heading;

      // Right palm cradles underside of brass compass casing so dial stays unobstructed
      _gripWorldR.set(0.006, -0.012, 0.008).applyMatrix4(this.compass.matrixWorld);
      _handDirR.copy(_camFwd).multiplyScalar(0.82).addScaledVector(_camRight, -0.45).addScaledVector(_camUp, 0.26).normalize();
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
    }
  }
}
