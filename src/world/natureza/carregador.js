import { DoubleSide, Matrix4, MeshDepthMaterial, RGBADepthPacking } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NATUREZA, resolveNatureId } from './registro.js';

const cache = new Map();
const resolved = new Map();
const loader = new GLTFLoader();
const sharedOpaqueDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
const ventoGrama = { value: 0 };

export function atualizarVentoNatureza(tempo) {
  ventoGrama.value = tempo;
}

function normalizeGeometry(source, matrix) {
  const src = source.index ? source.toNonIndexed() : source.clone();
  src.applyMatrix4(matrix);
  if (!src.attributes.normal) src.computeVertexNormals();
  // Keep consistent attribute set across sub-meshes so mergeGeometries never fails.
  for (const name of Object.keys(src.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color') {
      src.deleteAttribute(name);
    }
  }
  return src;
}

function buildDepthMaterial(mat) {
  if (!mat?.map || (!mat.transparent && !(mat.alphaTest > 0))) {
    return sharedOpaqueDepth;
  }
  const depth = new MeshDepthMaterial({
    depthPacking: RGBADepthPacking,
    map: mat.map,
    alphaTest: mat.alphaTest > 0 ? mat.alphaTest : 0.35,
    side: mat.side ?? DoubleSide,
  });
  return depth;
}

function splitSceneIntoParts(scene, meta) {
  scene.updateMatrixWorld(true);
  const buckets = new Map();
  const invRoot = new Matrix4();
  scene.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const groups = obj.geometry.groups?.length ? obj.geometry.groups : null;
    if (groups && mats.length > 1) {
      // Single-material split is sufficient for our GLBs; merge per primary material.
      for (const mat of mats) {
        if (!buckets.has(mat)) buckets.set(mat, []);
      }
      buckets.get(mats[0]).push(normalizeGeometry(obj.geometry, obj.matrixWorld));
      return;
    }
    const mat = mats[0];
    if (!mat) return;
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(normalizeGeometry(obj.geometry, obj.matrixWorld));
  });
  void invRoot;

  const parts = [];
  for (const [material, geos] of buckets) {
    if (!geos.length) continue;
    const geometria = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) for (const g of geos) g.dispose();
    if (!geometria) continue;
    geometria.computeBoundingSphere();
    geometria.computeBoundingBox();
    if (material.map) {
      material.needsUpdate = true;
    }
    if (meta?.id === 'bananeira' && !meta?.materialCompartilhado) {
      material.metalness = 0.0;
      material.roughness = Math.max(material.roughness ?? 0.85, 0.84);
      if (material.name === 'FolhaMat') {
        material.roughness = 0.90;
        material.onBeforeCompile = shader => {
          shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
            #include <begin_vertex>
            float rH = length(transformed.xz);
            float above = smoothstep(1.35, 2.35, transformed.y);
            transformed.y -= pow(smoothstep(0.32, 2.15, rH), 1.6) * 0.64 * above;
          `);
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
            #include <map_fragment>
            // Boost leaf vein contrast and match the deeper olive-forest green of Ilha Velha
            float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            diffuseColor.rgb = clamp(diffuseColor.rgb + (diffuseColor.rgb - lum) * 0.65, 0.0, 1.0);
            float gLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            vec3 desat = mix(vec3(gLum), diffuseColor.rgb, 0.62);
            diffuseColor.rgb = desat * vec3(0.42, 0.50, 0.34);
          `);
        };
        material.customProgramCacheKey = () => 'bananeira-folha-mata-v1';
      }
    }
    if ((meta?.id === 'tufo-grama' || meta?.id === 'tufo-grama-bonfim') && !meta?.materialCompartilhado) {
      const nAttr = geometria.attributes.normal;
      if (nAttr) {
        for (let i = 0; i < nAttr.count; i++) nAttr.setXYZ(i, 0, 1, 0);
        nAttr.needsUpdate = true;
      }
      material.alphaTest = 0.36;
      material.transparent = false;
      material.side = DoubleSide;
      material.roughness = 0.88;
      material.metalness = 0.0;
      material.onBeforeCompile = shader => {
        shader.uniforms.uWindTime = ventoGrama;
        shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float swayH = smoothstep(0.02, 0.22, transformed.y);
          #ifdef USE_INSTANCING
            float windPhase = instanceMatrix[3].x * 0.45 + instanceMatrix[3].z * 0.37;
          #else
            float windPhase = 0.0;
          #endif
          float gust = sin(uWindTime * 1.85 + windPhase) * 0.022 + sin(uWindTime * 3.1 + windPhase * 1.7) * 0.008;
          transformed.x += gust * swayH;
          transformed.z += gust * 0.55 * swayH;`
        );
      };
      material.customProgramCacheKey = () => 'tufo-grama-vento-v2';
    }
    const shared = Boolean(meta?.materialCompartilhado);
    parts.push({
      geometria,
      material: shared ? null : material,
      depthMaterial: shared ? null : buildDepthMaterial(material),
    });
  }
  const alturaReal = meta?.alturaMetros || 1;
  const alturaAlvo = meta?.alturaAlvoNoJogo || alturaReal;
  return {
    parts,
    scaleNorm: alturaAlvo / alturaReal,
    usarTint: meta?.usarTint ?? true,
    meta,
  };
}

/**
 * Carrega e faz cache de uma espécie do catálogo `NATUREZA`.
 * Retorna `null` (sem lançar erro) se o arquivo estiver ausente ou falhar,
 * garantindo fallback automático para a geometria procedural.
 */
export function carregarEspecie(kind) {
  const id = resolveNatureId(kind);
  if (cache.has(id)) return cache.get(id);

  const entry = NATUREZA.get(id);
  if (!entry || !entry.asset || typeof document === 'undefined') {
    if (entry && entry.meta?.arquivo && !entry.asset) {
      console.warn(`[natureza] GLB ausente para "${id}" (${entry.meta.arquivo}); usando fallback procedural.`);
    }
    resolved.set(id, null);
    const p = Promise.resolve(null);
    cache.set(id, p);
    return p;
  }

  const promise = (async () => {
    try {
      const raw = entry.asset;
      const buffer = raw.buffer
        ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
        : raw;
      const gltf = await loader.parseAsync(buffer, '');
      const data = splitSceneIntoParts(gltf.scene, entry.meta);
      if (!data.parts.length) throw new Error('GLB sem geometrias válidas');
      resolved.set(id, data);
      return data;
    } catch (err) {
      console.warn(`[natureza] Falha ao carregar GLB de "${id}"; usando fallback procedural.`, err);
      resolved.set(id, null);
      return null;
    }
  })();

  cache.set(id, promise);
  return promise;
}

/**
 * Acesso síncrono ao cache já carregado (para loops de frame como `IslandForest.update`).
 * Retorna `{ parts, scaleNorm, usarTint, meta }` ou `null`.
 */
export function obterEspecieCarregada(kind) {
  const id = resolveNatureId(kind);
  return resolved.get(id) ?? null;
}

/**
 * Utilitário genérico por LOD: no LOD 0 retorna as partes do GLB carregado quando disponível;
 * nos LODs distantes (1 e 2) ou em fallback, retorna `{ parts: [{ geometria, material: null }], scaleNorm: 1, usarTint: true }`.
 */
export function obterGeometriaPorLod(kind, lod, proceduralFn) {
  if (lod === 0) {
    const loaded = obterEspecieCarregada(kind);
    if (loaded?.parts?.length) return loaded;
  }
  const geometria = proceduralFn(kind, lod);
  return {
    parts: [{ geometria, material: null }],
    scaleNorm: 1,
    usarTint: true,
    procedural: true,
  };
}
