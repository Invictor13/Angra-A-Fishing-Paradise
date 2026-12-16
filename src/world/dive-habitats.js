import { photoFish } from './reef-fish.js';
import { Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from '../../modelos/Ambientes/recifes-bonfim/recifes-bonfim.glb';
import previousReef from '../../modelos/Ambientes/recife-referencia/3-Fases no Blender/recife-fase-luz.glb';
import { reefChannel } from './reef-channel.js';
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
  }

  async load() {
    const { scene } = await new GLTFLoader().parseAsync(asset.buffer, '');
    const shelter = scene.getObjectByName('Habitat_Costao');
    shelter.position.set(4.9, .35, -3.8);
    scene.getObjectByName('Habitat_Prainha').position.y = .38;
    const spotted=photoFish(this.underwater,6,'Fauna_GaroupaPintada',true);
    const grouper=new Mesh(spotted.geometry,spotted.material);
    grouper.geometry.scale(1.7,1.7,1.7);
    for (const site of sites) {
      const group = scene.getObjectByName('Habitat_' + site.id);
      // The shallow plantings are now rooted on the live beach grid.
      // Keep the authored rocky shelter and its encrusting life.
      if(site.id!=='Costao')group.clear();
      group.position.multiplyScalar(islandScale);
      group.scale.multiplyScalar(islandScale);
      const fish = [];
      if (site.id !== 'Estacas') {
        for (let i = 0; i < (site.id === 'Costao' ? 2 : 5); i++) {
          const mesh = (site.id==='Costao'?grouper:this.fishModels.get(site.fish)).clone();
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
    const scene=reefChannel(38,referenceReef.z,this.underwater.reef.reefAtlas.value);
    if(this.underwater.reefMaps){
      const {albedo,normal,arm}=this.underwater.reefMaps;
      const stone=scene.children[0].material;
      stone.map=albedo;
      stone.normalMap=normal;
      stone.normalScale.setScalar(.72);
      stone.roughnessMap=stone.aoMap=arm;
      stone.aoMapIntensity=.78;
      stone.color.setScalar(2.9);
    }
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

  update(camera, time, rainy, daylight) {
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
    if (this.model) this.model.visible = underwater && nearBonfim;
    if (this.rockCollision) this.rockCollision.enabled = underwater && nearBonfim;
    if (!underwater) return;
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
