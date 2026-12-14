import {
  Box3, DataTexture, DepthTexture, DoubleSide, LinearFilter, Mesh, NearestFilter,
  OrthographicCamera, RedFormat, Scene, ShaderMaterial, UnsignedByteType, UnsignedIntType,
  Vector2, Vector4, WebGLRenderTarget,
} from 'three';

const terrainPrefixes = ['Ilha_Costao_Continuo', 'Prainha e fundo raso', 'Ilha | Terra, praia e fundo'];

function shorelineDistance(heightData, width, height, threshold, metresPerPixel) {
  const distances = new Float32Array(width * height);
  const diagonal = Math.SQRT2;
  const limit = 8 / metresPerPixel;
  distances.fill(limit);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const i = row * width + column;
      if (heightData[i * 4 + 3] > 0 && heightData[i * 4] >= threshold) {
        distances[i] = 0;
        continue;
      }
      let closest = limit;
      if (column > 0) closest = Math.min(closest, distances[i - 1] + 1);
      if (row > 0) {
        closest = Math.min(closest, distances[i - width] + 1);
        if (column > 0) closest = Math.min(closest, distances[i - width - 1] + diagonal);
        if (column + 1 < width) closest = Math.min(closest, distances[i - width + 1] + diagonal);
      }
      distances[i] = closest;
    }
  }
  for (let row = height - 1; row >= 0; row--) {
    for (let column = width - 1; column >= 0; column--) {
      const i = row * width + column;
      let closest = distances[i];
      if (column + 1 < width) closest = Math.min(closest, distances[i + 1] + 1);
      if (row + 1 < height) {
        closest = Math.min(closest, distances[i + width] + 1);
        if (column > 0) closest = Math.min(closest, distances[i + width - 1] + diagonal);
        if (column + 1 < width) closest = Math.min(closest, distances[i + width + 1] + diagonal);
      }
      distances[i] = closest;
    }
  }
  const pixels = Uint8Array.from(distances, distance => Math.round(255 * distance / limit));
  const texture = new DataTexture(pixels, width, height, RedFormat, UnsignedByteType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function bakeCoastMap(renderer, scene, seaLevel) {
  const terrainScene = new Scene();
  const bounds = new Box3();
  const material = new ShaderMaterial({
    uniforms: { heightRange: { value: new Vector2() } },
    side: DoubleSide,
    vertexShader: `
      varying float height;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        height = world.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec2 heightRange;
      varying float height;
      void main() {
        gl_FragColor = vec4(clamp((height - heightRange.x) / heightRange.y, 0.0, 1.0), 0.0, 0.0, 1.0);
      }
    `,
  });
  const terrain = new Set();
  scene.updateMatrixWorld(true);
  scene.traverse(object => {
    const name = object.userData.name ?? object.name;
    if (!terrainPrefixes.some(prefix => name.startsWith(prefix))) return;
    object.traverse(child => { if (child.isMesh) terrain.add(child); });
  });
  for (const object of terrain) {
    const patch = new Mesh(object.geometry, material);
    patch.matrixAutoUpdate = false;
    patch.matrix.copy(object.matrixWorld);
    terrainScene.add(patch);
    bounds.expandByObject(object);
  }
  if (bounds.isEmpty()) throw new Error('Nenhum terreno costeiro encontrado para renderizar o mar.');

  bounds.expandByScalar(5);
  const width = bounds.max.x - bounds.min.x;
  const length = bounds.max.z - bounds.min.z;
  const resolution = 512 / Math.max(width, length);
  const w = Math.ceil(width * resolution);
  const h = Math.ceil(length * resolution);
  const heightRange = bounds.max.y - bounds.min.y;
  material.uniforms.heightRange.value.set(bounds.min.y, heightRange);
  const target = new WebGLRenderTarget(w, h, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthTexture: new DepthTexture(w, h, UnsignedIntType),
  });

  const camera = new OrthographicCamera(-width / 2, width / 2, length / 2, -length / 2, 0.1, heightRange);
  camera.position.set(bounds.min.x + width / 2, bounds.max.y, bounds.min.z + length / 2);
  camera.up.set(0, 0, -1);
  camera.lookAt(camera.position.x, bounds.min.y, camera.position.z);
  const previous = renderer.getRenderTarget();
  const previousAlpha = renderer.getClearAlpha();
  const heightData = new Uint8Array(w * h * 4);
  try {
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    renderer.render(terrainScene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, heightData);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.setClearAlpha(previousAlpha);
    material.dispose();
  }
  const waterline = Math.round(255 * (seaLevel - bounds.min.y) / heightRange);
  return {
    coastDepth: { value: target.depthTexture },
    coastDistance: { value: shorelineDistance(heightData, w, h, waterline, 1 / resolution) },
    coastBounds: { value: new Vector4(bounds.min.x, bounds.max.z, width, length) },
    coastRange: { value: new Vector2(bounds.max.y - camera.near, camera.far - camera.near) },
  };
}
