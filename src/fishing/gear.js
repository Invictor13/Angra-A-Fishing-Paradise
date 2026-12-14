import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Line, LineBasicMaterial, MathUtils, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from '../../modelos/Itens/equipamentos-bonfim/equipamentos-bonfim.glb';
import rare from '../../modelos/Peixes/DouradoMar/Fauna_DouradoMar.glb';
import legend from '../../modelos/Peixes/Fantasma/Fauna_Fantasma.glb';
import catches from '../../modelos/Peixes/fauna-marinha/fauna-marinha.glb';
import { flightDuration } from './session.js';
import { species } from './species.js';

const linePoints = 25;
const onWater = new Set(['casting', 'waiting', 'bite', 'hooked']);

export async function loadFishingGear(scene, camera) {
  const loader = new GLTFLoader();
  const [{ scene: models }, { scene: fish }] = await Promise.all([
    loader.parseAsync(asset.buffer, ''), loader.parseAsync(catches.buffer, ''),
  ]);
  const trophies=await Promise.all([rare,legend].map(bytes=>loader.parseAsync(bytes.buffer,'')));
  for(const trophy of trophies)fish.add(trophy.scene.children[0]);
  const rod = models.getObjectByName('Vara_Bonfim');
  const bobber = models.getObjectByName('Boia_Bonfim');
  const tip = models.getObjectByName('Ponta_Linha');
  const crank = models.getObjectByName('Manivela_Molinete');
  const forms = {Carapau:'Prata',Sargo:'Listrada',Garoupa:'Costal',Robalo:'Agulha',Parati:'Dourada',DouradoMar:'DouradoMar',Fantasma:'Fantasma'};
  const fishModels = new Map(species.map(({ id }) => [id, fish.getObjectByName('Fauna_'+forms[id])]));
  for (const mesh of fish.children) {
    mesh.position.set(0,0,0);
    mesh.visible = false;
  }
  if (!rod || !bobber || !tip || !crank || [...fishModels.values()].some(model => !model)) {
    throw new Error('Os equipamentos do Blender estão incompletos.');
  }

  scene.add(camera, bobber, fish);
  camera.add(rod);
  return new FishingGear(scene, { rod, tip, bobber, fish, crank, fishModels });
}

class FishingGear {
  constructor(scene, { rod, tip, bobber, fish, crank, fishModels }) {
    this.rod = rod;
    this.tip = tip;
    this.bobber = bobber;
    this.fish = fish;
    this.crank = crank;
    this.fishModels = fishModels;
    this.guides = rod.children.filter(part => /^(Passador|Suporte|Ponta_Linha)/.test(part.name))
      .map(part => ({ part, rest: part.position.clone() }));
    const blank = rod.children.find(part => part.name.startsWith('Blank'));
    this.blank = blank?.geometry?.attributes.position;
    this.restBlank = this.blank?.array.slice();
    this.flex = 0;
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

  hide() {
    this.draw = 0;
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
    if (!this.blank) return;
    for (let i = 0; i < this.blank.count; i++) {
      const k = i * 3;
      const deflection = displacement(this.restBlank[k + 1]);
      this.blank.setXYZ(i, this.restBlank[k] + deflection * side * .34,
        this.restBlank[k + 1], this.restBlank[k + 2] - deflection);
    }
    this.blank.needsUpdate = true;
  }

  update(dt, session, ocean, drawn) {
    this.draw = MathUtils.clamp(this.draw + dt * (drawn ? 1 / 0.24 : -1 / 0.19), 0, 1);
    if (this.draw <= 0) {
      this.hide();
      return;
    }

    const { state, elapsed, cast, tension } = session;
    const stowed = 1 - MathUtils.smoothstep(this.draw, 0, 1);
    const sway = Math.sin(ocean.time * 2.5) * 0.013;
    let pitch = -1.25 + sway;
    if (state === 'casting') pitch += 0.32 * Math.exp(-elapsed * 7) - 0.22 * Math.sin(elapsed * Math.PI / flightDuration);
    if (state === 'bite') pitch -= 0.05 * Math.abs(Math.sin(elapsed * 21));
    if (state === 'hooked') pitch += 0.14 - tension * 0.23 + Math.sin(elapsed * 5.1) * 0.035;
    if (state === 'landed') pitch += 0.08;

    this.rod.visible = true;
    this.rod.position.set(0.33 + stowed * 0.09, -0.29 - stowed * 0.88, -0.53 + stowed * 0.14);
    this.rod.rotation.set(pitch - stowed * 0.54 + session.rod.lift * .24,
      -0.09 - session.rod.side * .31, -0.12 + sway - stowed * 0.20 - session.rod.side * .13);
    const flex = MathUtils.damp(this.flex, state === 'hooked' ? tension * (.29 + session.surge * .14) : 0, 12, dt);
    if (Math.abs(flex - this.flex) > .00015 || state === 'hooked') {
      this.flex = flex;
      this.bend(flex, session.direction);
    }
    if (session.reeling) this.crank.rotateX(-dt * 15);
    this.tip.getWorldPosition(this.tipWorld);
    this.bobber.visible = drawn && onWater.has(state);
    const landed=drawn && state==='landed';
    const investigating=drawn && (state==='waiting'||state==='bite'||state==='hooked');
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

    if (landed) {
      this.target.copy(this.tipWorld);
      this.target.y -= 0.35;
      this.fish.position.copy(this.target);
      this.fish.rotation.set(-1.39 + Math.sin(ocean.time * 5) * .12, ocean.time * 1.35, 0, 'YXZ');
    } else {
      const drift = state === 'hooked' ? session.drift * Math.min(1,session.distance*.22)
        : Math.sin(ocean.time * 1.8) * .067 + session.rod.side * .46;
      this.target.copy(cast.origin).addScaledVector(cast.direction, session.distance);
      this.target.x -= cast.direction.z * drift;
      this.target.z += cast.direction.x * drift;
      this.target.y = ocean.surface(this.target.x, this.target.z);
      if (state === 'casting') {
        const progress = Math.min(1, elapsed / flightDuration);
        this.target.lerpVectors(this.release, this.target, progress);
        this.target.y += Math.sin(Math.PI * progress) * 1.95;
      }
      if (state === 'bite') this.target.y -= 0.073 * Math.abs(Math.sin(elapsed * 18));
      if (state === 'waiting' && session.hasInterest && session.waitForBite - elapsed < .75) {
        this.target.y -= .044 * Math.abs(Math.sin(elapsed * 16));
      }
      if (state === 'hooked') this.target.y -= 0.032 + 0.04 * Math.abs(Math.sin(elapsed * 7.2));
      this.bobber.position.copy(this.target);
      if(investigating){
        const waiting=state==='waiting';
        const t=waiting?session.inspection:1;
        const retreat=waiting && !session.hasInterest?MathUtils.smoothstep(t,.73,1):0;
        const sniff=Math.sin(t*Math.PI*4)**2;
        const radius=.18+(1-t)**2*2.9+retreat*2.3+(waiting ? .34*sniff:0);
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
        this.fish.rotation.set(-.19,yaw+.09*Math.sin(ocean.time*8),0,'YXZ');
        this.tracking=true;
        if(waiting && t>.48 && t<.94 && sniff<.08 && this.lastRipple!==Math.round(t*4)){
          this.lastRipple=Math.round(t*4);
          ocean.wake.emit('lure',this.fish.position,ocean.time,.058,.32);
        }
      }else this.lastRipple=0;
      if (state === 'hooked' || state === 'bite') {
        ocean.wake.emit('lure', this.target, ocean.time, state === 'bite' ? .16 : .09 + session.surge*.24, .42);
      } else if (state === 'waiting' && (elapsed < .09 || session.lastStroke === elapsed)) {
        ocean.wake.emit('lure', this.target, ocean.time, elapsed < .09 ? .18 : .065, .28);
      }
      this.bobber.rotation.z = state === 'hooked' ? Math.sin(elapsed * 9) * 0.32 : sway * 3;
      this.target.y += 0.089;
    }

    const sag = landed ? 0 : 0.095 + (1 - Math.min(1, tension)) * 0.18;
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
