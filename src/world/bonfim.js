import { connectBeach } from './beach.js';
import { sculptShore } from './bonfim-shore.js';
import { islandScale } from './seabed-field.js';
import { AnimationMixer, Box3, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { IslandCollision } from './collision.js';
import asset from '../../modelos/Ambientes/igreja-bonfim/igreja-bonfim-modulo.glb';

const markerNames = {
  spawn: 'Spawn_Patio',
  spawnView: 'Spawn_Vista',
  fishing: 'Pesca_Ponta_Pier',
  datum: 'Nivel_Mar_Z0',
};

export async function loadBonfim(scene, anisotropy = 1) {
  const gltf = await new GLTFLoader().parseAsync(asset.buffer, '');
  const model = gltf.scene;
  model.scale.setScalar(islandScale);
  scene.add(model);
  model.updateMatrixWorld(true);

  const markers = {};
  for (const [key, name] of Object.entries(markerNames)) {
    const object = model.getObjectByName(name);
    if (!object) throw new Error(`Marcador ausente no módulo Bonfim: ${name}`);
    markers[key] = object.getWorldPosition(new Vector3());
  }

  const mixer = new AnimationMixer(model);
  for (const clip of gltf.animations) mixer.clipAction(clip).play();

  model.traverse(object => {
    if (!object.isMesh) return;
    if (object.parent?.name.startsWith('Veg_Gramado') || object.name.startsWith('Veg_Gramado')) {
      object.material = object.material.clone();
      object.material.name = 'BonfimGrass';
    }
    object.castShadow = true;
    object.receiveShadow = true;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      for (const texture of [material.map, material.normalMap]) {
        if (texture) texture.anisotropy = Math.min(8, anisotropy);
      }
    }
  });

  connectBeach(model);
  sculptShore(model);
  assembleGreenDoor(model);
  return { model, markers, collision: new IslandCollision(model), mixer };
}

function assembleGreenDoor(model) {
  const leaf = model.getObjectByName('Segunda_porta_|_folha_verde');
  if (!leaf || !leaf.parent) return;
  const partNames = [
    'Segunda_porta_|_folha_verde',
    'Segunda_porta_|_junta_vertical',
    'Segunda_porta_|_junta_vertical001',
    'Segunda_porta_|_junta_vertical002',
    'Segunda_porta_|_junta_vertical003',
    'Segunda_porta_|_puxador',
  ];
  const parts = partNames.map(n => model.getObjectByName(n)).filter(Boolean);
  leaf.geometry.computeBoundingBox();
  const bb = leaf.geometry.boundingBox;
  const hingeLocal = new Vector3(bb.min.x, bb.min.y, (bb.min.z + bb.max.z) * 0.5);
  const hingeWorld = hingeLocal.clone().applyMatrix4(leaf.matrixWorld);

  const parent = leaf.parent;
  const invParent = parent.matrixWorld.clone().invert();
  const hinge = new Group();
  hinge.name = 'Porta_Verde';
  hinge.position.copy(hingeWorld.applyMatrix4(invParent));
  hinge.quaternion.copy(leaf.quaternion);
  parent.add(hinge);
  model.updateMatrixWorld(true);
  for (const part of parts) hinge.attach(part);

  const worldBox = new Box3().setFromObject(leaf);
  const scale = model.scale.x || 1;
  hinge.userData.width = Math.hypot(worldBox.max.x - worldBox.min.x, worldBox.max.z - worldBox.min.z) / scale;
  hinge.userData.height = (worldBox.max.y - worldBox.min.y) / scale;
}
