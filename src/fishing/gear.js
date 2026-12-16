import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Line, LineBasicMaterial, MathUtils, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from '../../modelos/Itens/equipamentos-bonfim/equipamentos-bonfim.glb';
import rare from '../../modelos/Peixes/DouradoMar/Fauna_DouradoMar.glb';
import legend from '../../modelos/Peixes/Fantasma/Fauna_Fantasma.glb';
import { flightDuration } from './session.js';
import { bedHeight } from '../world/seabed-field.js';
import { reefFish, speciesReefIndex, studioFishMaterial } from '../world/reef-fish.js';

const linePoints = 25;
const releaseTime=.205;
const onWater = new Set(['casting', 'waiting', 'bite', 'hooked']);
const photoScales = {
  Carapau: [1.25, 1.25, 1.25],
  Sargo: [1.25, 1.25, 1.25],
  Parati: [1.25, 1.25, 1.25],
  Garoupa: [1.7, 1.7, 1.7],
  Robalo: [0.95, 0.95, 1.45],
};

export async function loadFishingGear(scene, camera) {
  const loader = new GLTFLoader();
  const [{ scene: models }, ...trophies] = await Promise.all([
    loader.parseAsync(asset.buffer, ''),
    ...[rare, legend].map(bytes => loader.parseAsync(bytes.buffer, '')),
  ]);
  const fish = trophies[0].scene;
  for (const trophy of trophies.slice(1)) fish.add(trophy.scene.children[0]);
  const rod = models.getObjectByName('Vara_Bonfim');
  const bobber = models.getObjectByName('Boia_Bonfim');
  const tip = models.getObjectByName('Ponta_Linha');
  const crank = models.getObjectByName('Manivela_Molinete');
  const crankKnob = models.getObjectByName('Pega_da_manivela') ?? crank;
  const fishModels = new Map([
    ['DouradoMar', fish.getObjectByName('Fauna_DouradoMar')],
    ['Fantasma', fish.getObjectByName('Fauna_Fantasma')],
  ]);
  for (const [id, index] of Object.entries(speciesReefIndex)) {
    const geometry = reefFish(index, false);
    geometry.scale(...photoScales[id]);
    const material = studioFishMaterial(index, null, 'Fauna_' + id);
    const mesh = new Mesh(geometry, material);
    mesh.userData.reefSpecies = index;
    mesh.visible = false;
    fish.add(mesh);
    fishModels.set(id, mesh);
  }
  for (const mesh of fish.children) {
    mesh.position.set(0, 0, 0);
    mesh.visible = false;
  }
  if (!rod || !bobber || !tip || !crank || [...fishModels.values()].some(model => !model)) {
    throw new Error('Os equipamentos do Blender estão incompletos.');
  }
  rod.traverse(part => {
    if (part.isMesh) part.castShadow = true;
  });

  scene.add(camera, bobber, fish);
  camera.add(rod);
  return new FishingGear(scene, { rod, tip, bobber, fish, crank, crankKnob, fishModels });
}

class FishingGear {
  constructor(scene, { rod, tip, bobber, fish, crank, crankKnob, fishModels }) {
    this.rod = rod;
    this.tip = tip;
    this.bobber = bobber;
    this.fish = fish;
    this.crank = crank;
    this.crankKnob = crankKnob ?? crank;
    this.fishModels = fishModels;
    this.guides = rod.children.filter(part => /^(Passador|Suporte|Ponta_Linha)/.test(part.name))
      .map(part => ({ part, rest: part.position.clone() }));
    // The binding wraps were exported as separate meshes in rod coordinates.
    this.bendMeshes = rod.children.filter(part => /^(Blank|Amarra|Anel de cobre blank)/.test(part.name))
      .map(part => {
        const position = part.geometry.getAttribute('position');
        position.setUsage(DynamicDrawUsage);
        return { position, rest: position.array.slice() };
      });
    this.flex = 0;
    this.bendSide = 0;
    this.target = new Vector3();
    this.tipWorld = new Vector3();
    this.release = new Vector3();
    this.cast = null;
    const geometry = new BufferGeometry();
    this.vertices = new BufferAttribute(new Float32Array(linePoints * 3), 3);
    this.vertices.setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', this.vertices);
    this.line = new Line(geometry, new LineBasicMaterial({
      color: '#e6f1e7', transparent: true, opacity: 0.88, depthWrite: false,
    }));
    this.line.frustumCulled = false;
    this.line.renderOrder = 3;
    this.bobber.scale.setScalar(1.20);
    scene.add(this.line);
    this.hide();
  }

  usePhotoFish(underwater) {
    for (const id of Object.keys(speciesReefIndex)) {
      const mesh = this.fishModels.get(id);
      if (!mesh) continue;
      for (const mat of mesh.material) {
        mat.userData.reefSpecies = mesh.userData.reefSpecies;
        underwater.shade(mat);
      }
    }
  }

  hide() {
    this.draw = 0;
    this.crankRate=this.winding=this.castLoad=this.castFollow=this.releaseFinger=0;
    this.load=0;
    this.rod.visible = false;
    this.bobber.visible = false;
    this.line.visible = false;
    this.fish.visible = false;
    this.cast = null;
    if (this.flex) this.bend(0, 0);
    this.flex = 0;
  }

  bend(force, side) {
    const displacement = y => MathUtils.clamp((y - .34) / 1.76, 0, 1) ** 2 * force;
    for (const { part, rest } of this.guides) {
      const deflection = displacement(rest.y);
      part.position.set(rest.x + deflection * side * .34, rest.y, rest.z - deflection);
    }
    for (const { position, rest } of this.bendMeshes) {
      for (let i = 0; i < position.count; i++) {
        const k = i * 3;
        const deflection = displacement(rest[k + 1]);
        position.setXYZ(i, rest[k] + deflection * side * .34, rest[k + 1], rest[k + 2] - deflection);
      }
      position.needsUpdate = true;
    }
  }

  update(dt, session, ocean, drawn) {
    ocean.uniforms?.practiceLure?.value.set(0,-10000,0);
    this.draw = MathUtils.clamp(this.draw + dt * (drawn ? 1 / 0.24 : -1 / 0.19), 0, 1);
    if (this.draw <= 0) {
      this.hide();
      return;
    }

    const { state, elapsed, cast, tension } = session;
    const freeLure = state === 'waiting' || state === 'bite';
    const stowed = 1 - MathUtils.smoothstep(this.draw, 0, 1);
    const sway = Math.sin(ocean.time * 2.5) * 0.013;
    let pitch = -1.25 + sway;
    // Load, accelerate through the release, then settle at the original
    // landing time. The fishing session retains control of range and timing.
    const t=state==='casting'?elapsed:0;
    const ramp=(a,b)=>MathUtils.smoothstep(t,a,b);
    const load=this.castLoad=ramp(0,.115)*(1-ramp(.115,.235));
    const follow=this.castFollow=ramp(.16,.32)*(1-ramp(.32,.84));
    this.releaseFinger=ramp(.115,releaseTime)*(1-ramp(.28,.53));
    pitch+=.43*load-.19*follow;
    if (state === 'bite') pitch -= 0.05 * Math.abs(Math.sin(elapsed * 21));
    if (state === 'hooked') pitch += 0.14 - tension * 0.23 + Math.sin(elapsed * 5.1) * 0.035;
    if (state === 'landed') pitch += 0.08;

    this.rod.visible = true;
    // Keep the cork within the left arm's reach and the crank above the belt.
    const pull=this.load=MathUtils.damp(this.load,state==='hooked'?tension:0,12,dt);
    const speed=session.reeling&&state!=='casting'?(state==='hooked'?12-4*pull:5.5):0;
    const previous=this.crankRate;
    this.crankRate=MathUtils.damp(previous,speed,speed?16:23,dt);
    this.winding=this.crankRate/12;
    this.crank.rotateX(-.5*dt*(previous+this.crankRate));
    this.rod.position.set(.096 + stowed*.09+.037*load-.022*follow,
      -.166 - stowed*.53 + pull*.021+.049*load-.021*follow,
      -.345 + stowed*.10 + pull*.038+.058*load-.031*follow);
    this.rod.rotation.set(pitch - stowed * 0.54 + session.rod.lift * .24,
      -0.09 - session.rod.side * .31-.09*load, -0.12 + sway - stowed * 0.20 - session.rod.side * .13-.1*load+.04*follow);
    const flex = MathUtils.damp(this.flex, state === 'hooked' ? tension * (.29 + session.surge * .14) : freeLure ? tension * .34 : .18*load, 12, dt);
    const bendSide = freeLure ? session.rod.side : (session.direction ?? 0);
    if (Math.abs(flex - this.flex) > .00015 || Math.abs(bendSide - this.bendSide) > .004) {
      this.flex = flex;
      this.bendSide = bendSide;
      this.bend(flex, bendSide);
    }
    this.tip.getWorldPosition(this.tipWorld);
    this.bobber.visible = drawn && onWater.has(state);
    const landed=drawn && state==='landed';
    const investigating=drawn && (state==='bite' || state==='hooked');
    this.fish.visible = landed || investigating;
    if(this.fish.visible && this.individual!==session.fish){
      this.individual=session.fish;
      this.tracking=false;
      for(const [id,mesh] of this.fishModels)mesh.visible=id===session.fish.id;
      this.fish.scale.setScalar(.79+.41*session.fish.kilograms/session.fish.mass[1]);
    }
    this.line.visible = this.bobber.visible || this.fish.visible;
    if (!this.line.visible) return;

    if (cast !== this.cast) {
      this.cast = cast;
      this.line.material.color.set(session.rig.line.color);
      this.release.copy(this.tipWorld);
    }

    this.bobber.scale.set(.8,.44,.8);
    if (freeLure) {
      const lure = session.lure;
      const sideLimit = (session.distance-cast.reach)*.48;
      const side = MathUtils.clamp(lure.side,-sideLimit,sideLimit);
      this.target.copy(cast.origin).addScaledVector(cast.direction, Math.max(cast.reach,session.distance-lure.pull));
      this.target.x -= cast.direction.z * side;
      this.target.z += cast.direction.x * side;
      const surface = ocean.surface(this.target.x,this.target.z);
      const bottom = cast.origin.y + bedHeight(this.target.x,this.target.z);
      const dip = state === 'bite' ? .105 * Math.sin(Math.PI*Math.min(1,elapsed/.27)) : 0;
      this.target.y = Math.min(surface-.023,Math.max(surface-lure.depth-dip,bottom+.06));
      this.bobber.position.copy(this.target);
      ocean.uniforms?.practiceLure?.value.copy(this.target);
      this.bobber.rotation.z = -session.rod.side*tension*.45;
      if (surface-this.target.y < .22 && (lure.speed > .18 || elapsed < .12)) {
        ocean.wake.emit('lure',this.target,ocean.time,elapsed < .12 ? .21 : Math.min(.19,lure.speed*.11),.18);
      }
    } else if (landed) {
      this.target.copy(this.tipWorld);
      this.target.y -= 0.35;
      this.fish.position.copy(this.target);
      this.fish.rotation.set(-1.39 + Math.sin(ocean.time * 5) * .12, ocean.time * 1.35, 0, 'YXZ');
    } else {
      const carry = state === 'hooked' ? Math.exp(-elapsed*3.4) : 0;
      const drift = state === 'hooked'
        ? carry*session.lure.side+(1-carry)*(session.drift*1.45+session.rod.side*.28)*Math.min(1,session.distance*.22)
        : 0;
      this.target.copy(cast.origin).addScaledVector(cast.direction,
        Math.max(cast.reach,session.distance-(session.lure?.pull ?? 0)*carry));
      this.target.x -= cast.direction.z * drift;
      this.target.z += cast.direction.x * drift;
      this.target.y = ocean.surface(this.target.x, this.target.z);
      if (state === 'casting') {
        if(elapsed<=releaseTime || elapsed-dt<releaseTime)this.release.copy(this.tipWorld);
        const progress = MathUtils.clamp((elapsed-releaseTime)/(flightDuration-releaseTime),0,1);
        this.target.lerpVectors(this.release, this.target, progress);
        this.target.y += Math.sin(Math.PI * progress) * 1.95;
      }
      if (state === 'bite') this.target.y -= 0.073 * Math.abs(Math.sin(elapsed * 18));
      if (state === 'waiting' && session.hasInterest && session.waitForBite - elapsed < .75) {
        this.target.y -= .044 * Math.abs(Math.sin(elapsed * 16));
      }
      if (state === 'hooked') this.target.y += session.jump - carry*session.lure.depth - .032 - .04*Math.abs(Math.sin(elapsed*7.2));
      this.bobber.position.copy(this.target);
    }
    if(investigating){
        const waiting=state==='waiting';
        const t=waiting?session.inspection:1;
        const retreat=waiting && !session.hasInterest?MathUtils.smoothstep(t,.73,1):0;
        const sniff=Math.sin(t*Math.PI*4)**2;
        const radius=state==='hooked' ? .08 : .18+(1-t)**2*2.9+retreat*2.3+(waiting ? .34*sniff:0);
        const angle=waiting?1.7+t*4.5:state==='hooked'?6.2+session.drift*1.8:6.2;
        const dx=Math.cos(angle),dz=Math.sin(angle);
        const oldX=this.fish.position.x,oldZ=this.fish.position.z;
        this.fish.position.copy(this.target);
        this.fish.position.x+=dx*radius;
        this.fish.position.z+=dz*radius;
        this.fish.position.y-=.17+(1-t)*.36+retreat*.43+(waiting ? .08*sniff:0);
        const vx=this.fish.position.x-oldX,vz=this.fish.position.z-oldZ;
        const moving=this.tracking && Math.hypot(vx,vz)>.0001;
        const yaw=moving && waiting && (t<.86 || retreat>.05)?Math.atan2(vx,vz):Math.atan2(-dx,-dz);
        const airborne = state === 'hooked' && session.jump > .02;
        this.fish.rotation.set(airborne ? (session.jumpPhase - .5) * 1.65 : -.19,
          (state === 'hooked' && moving ? Math.atan2(vx,vz) : yaw) + .13*Math.sin(ocean.time*10),
          airborne ? Math.sin(session.jumpPhase * Math.PI * 2) * .52 : Math.sin(ocean.time * 8) * .12, 'YXZ');
        this.tracking=true;
        if(waiting && t>.48 && t<.94 && sniff<.08 && this.lastRipple!==Math.round(t*4)){
          this.lastRipple=Math.round(t*4);
          ocean.wake.emit('lure',this.fish.position,ocean.time,.058,.32);
        }
      }else this.lastRipple=0;
      if ((state === 'hooked' && session.jump < .08) || state === 'bite') {
        ocean.wake.emit('lure', this.target, ocean.time, state === 'bite' ? .16 : .09 + session.surge*.24, .42);
      }
    if (state === 'hooked') this.bobber.rotation.z = Math.sin(elapsed*9)*.32;

    const sag = state==='casting' ? .275*ramp(releaseTime,releaseTime+.15)
      : freeLure ? .035 + (1-tension)**2 * .82 : landed ? 0 : 0.095 + (1 - Math.min(1, tension)) * 0.18;
    for (let i = 0; i < linePoints; i++) {
      const t = i / (linePoints - 1);
      this.vertices.setXYZ(i,
        this.tipWorld.x + (this.target.x - this.tipWorld.x) * t,
        this.tipWorld.y + (this.target.y - this.tipWorld.y) * t - 4 * t * (1 - t) * sag,
        this.tipWorld.z + (this.target.z - this.tipWorld.z) * t);
    }
    this.vertices.needsUpdate = true;
  }
}

