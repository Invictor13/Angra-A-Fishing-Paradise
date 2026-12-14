import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from '../../modelos/Ambientes/recifes-bonfim/recifes-bonfim.glb';
import previousReef from '../../modelos/Ambientes/recife-referencia/3-Fases no Blender/recife-fase-luz.glb';
import reference from '../../modelos/Ambientes/recife-referencia/recife-referencia.glb';
import { IslandCollision } from './collision.js';
import { islandScale, offshoreSite } from './seabed-field.js';

export const sites = [
  { id: 'Prainha', name: 'Prainha da Bonfim', x: 7.2, z: -6.2, radius: 7.5, fish: 'Parati' },
  { id: 'Estacas', name: 'Estacas do píer', x: 12.5, z: 7.8, radius: 6.0, fish: 'Carapau' },
  { id: 'Costao', name: 'Abrigo do costão', x: 8, z: -19, radius: 8.2, fish: 'Garoupa' },
].map(s => ({ ...s, x:s.x*islandScale, z:s.z*islandScale, radius:s.radius*islandScale }));

export const referenceReef = { id: 'Recife', name: 'Recife de referência', x: 44, z: -15, radius: 16, fish: 'Sargo' };

export function fishingSite(point) {
  return [...sites, referenceReef].find(site => Math.hypot(point.x - site.x, point.z - site.z) < site.radius)
    ?? offshoreSite(point.x, point.z) ?? { name: 'Águas da Bonfim', fish: null };
}

export class DiveHabitats {
  constructor(scene, underwater, fishModels, collision) {
    this.scene = scene;
    this.underwater = underwater;
    this.fishModels = fishModels;
    this.collision = collision;
    this.groups = [];
    this.probe = new Vector3();
    this.bubbles = Array.from({ length: 15 }, () => new Vector3());
    this.geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(45), 3));
    this.spray = new Points(this.geometry, new ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`
        void main(){
          vec4 pos=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*pos;
          gl_PointSize=clamp((6.+4.*sin(float(gl_VertexID)*7.))/max(.2,-pos.z),1.,26.);
        }`,
      fragmentShader:`
        void main(){
          vec2 q=gl_PointCoord*2.-1.;
          float rim=smoothstep(.42,.83,length(q))*(1.-smoothstep(.83,1.,length(q)));
          float shine=1.-smoothstep(.04,.32,length(q+vec2(.34,.44)));
          gl_FragColor=vec4(.71,.94,1.,.39*rim+.76*shine);
        }`,
    }));
    this.spray.frustumCulled = false;
    this.spray.visible = false;
    scene.add(this.spray);
  }

  async load() {
    const { scene } = await new GLTFLoader().parseAsync(asset.buffer, '');
    const shelter = scene.getObjectByName('Habitat_Costao');
    shelter.position.set(4.9, .35, -3.8);
    scene.getObjectByName('Habitat_Prainha').position.y = .38;
    for (const site of sites) {
      const group = scene.getObjectByName('Habitat_' + site.id);
      group.position.multiplyScalar(islandScale);
      group.scale.multiplyScalar(islandScale);
      const fish = [];
      if (site.id !== 'Estacas') {
        for (let i = 0; i < (site.id === 'Costao' ? 2 : 5); i++) {
          const mesh = this.fishModels.get(site.fish).clone();
          mesh.visible = true;
          mesh.scale.setScalar(.60 + (i % 3) * .11);
          scene.add(mesh);
          fish.push(mesh);
        }
      }
      this.groups.push({ site, group, fish });
    }
    scene.visible = false;
    this.scene.add(scene);
    scene.updateMatrixWorld(true);
    const rock = shelter.children.find(object => object.name.startsWith('Abrigo'));
    if (rock) {
      this.rockCollision = new IslandCollision(rock);
      this.rockCollision.enabled = false;
      this.collision.islands.push(this.rockCollision);
    }
    this.model = scene;
    this.underwater.shadeScene(scene);
  }

  // The old geometry is only decoded on first comparison. Never register
  // its rocks with the physics world or include it in normal gameplay.
  async prepareComparison() {
    if (this.original) return;
    const {scene} = await new GLTFLoader().parseAsync(previousReef.buffer, '');
    scene.position.copy(this.reference.position);
    scene.visible = false;
    this.underwater.shadeScene(scene);
    this.scene.add(scene);
    this.original = scene;
  }

  async loadReference() {
    const { scene } = await new GLTFLoader().parseAsync(reference.buffer, '');
    scene.position.set(38, this.underwater.ocean.seaLevel, referenceReef.z);
    scene.visible = false;
    this.scene.add(scene);
    scene.updateMatrixWorld(true);
    this.underwater.shadeScene(scene);
    this.reference = scene;
    this.referenceCollisions = scene.children
      .filter(object => object.name.startsWith('Colisao_Recife'))
      .map(object => {
        const collider = new IslandCollision(object);
        collider.enabled = false;
        this.collision.islands.push(collider);
        return collider;
      });
  }

  update(camera, time, rainy, daylight, exhale=false) {
    const underwater = this.underwater.ocean.uniforms.immersed.value > .42;
    const referenceDistance = Math.hypot(camera.position.x - referenceReef.x, camera.position.z - referenceReef.z);
    const nearReference = referenceDistance < 47;
    if (underwater && nearReference && !this.reference && !this.loadingReference) {
      this.loadingReference = true;
      this.loadReference().catch(error => console.warn('Não foi possível carregar o recife de referência.', error));
    }
    if (this.reference) {
      const showOriginal = !!this.original && this.underwater.reef.reefStrength.value === 0;
      this.reference.visible = underwater && nearReference && !showOriginal;
      if (this.original) this.original.visible = underwater && nearReference && showOriginal;
      for (const collider of this.referenceCollisions) collider.enabled = this.reference.visible;
    }
    const nearBonfim = Math.hypot(camera.position.x - 8, camera.position.z + 5) < 49;
    if (underwater && nearBonfim && !this.model && !this.loading) {
      this.loading = true;
      this.load().catch(error => console.warn('Não foi possível carregar os recifes da Bonfim.', error));
    }
    this.spray.visible = underwater;
    if (this.model) this.model.visible = underwater && nearBonfim;
    if (this.rockCollision) this.rockCollision.enabled = underwater && nearBonfim;
    if (!underwater) { this.breath=undefined; return; }
    if(exhale) {
      this.breath=time;
      for(const [i,p] of this.bubbles.entries()){
        p.set((i%2?1:-1)*(.13+.025*(i%5)),-.21,-.39-.026*i)
          .applyQuaternion(camera.quaternion).add(camera.position);
      }
    }
    const age=time-this.breath;
    this.spray.visible=age>=0 && age<2.05;
    if(this.spray.visible){
      const attr=this.geometry.attributes.position;
      for(let i=0;i<this.bubbles.length;i++){
        const p=this.bubbles[i], t=age-i*.042;
        const y=p.y+t*(.62+(i%4)*.126);
        attr.setXYZ(i,p.x+Math.sin(i+t*5)*.058*t+.085*t,t<0 || y>this.underwater.ocean.seaLevel-.015?1000:y,
          p.z+.08*t*Math.cos(i+t*3));
      }
      attr.needsUpdate=true;
    }
    for (const { site, group, fish } of this.groups) {
      const distance = Math.hypot(camera.position.x - site.x, camera.position.z - site.z);
      group.visible = distance < 23;
      for (const [i, mesh] of fish.entries()) {
        mesh.visible = group.visible && distance < 17;
        if (!mesh.visible) continue;
        const phase = time * (.58 - rainy * .19) + i * 1.43;
        const radius = site.id === 'Costao' ? .85 : 1.25 + daylight * .52;
        const x = site.x + Math.cos(phase) * radius;
        const z = site.z + Math.sin(phase) * radius * .83;
        this.probe.set(x, -.65, z);
        const ground = this.collision.ground(this.probe, 0, 5) ?? -2.3;
        mesh.position.set(x, Math.min(-.39, ground + .43 + Math.sin(phase * 2) * .12), z);
        mesh.rotation.y = Math.atan2(-Math.sin(phase), Math.cos(phase) * .83);
      }
    }
    if (this.reference?.visible && referenceDistance < 8) return referenceReef;
    return this.groups.find(({ site }) => Math.hypot(camera.position.x - site.x, camera.position.z - site.z) < 3.8)?.site;
  }
}
