import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { model } from '../src/world/ilha-velha-mata.js';
import { granite } from '../src/world/ilha-velha-rio.js';
import { createCoconutFrond3DGeometry, createCrossCardGeometry, createGrassTuftGeometry } from '../src/world/bonfim-pbr.js';

const root = process.cwd();

function writeGlb(geometry, filePath, name) {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  const col = geometry.attributes.color;
  const idx = geometry.index;

  const chunks = [];
  const bufferViews = [];
  const accessors = [];
  let byteOffset = 0;

  function appendBuffer(typedArray, target) {
    const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const pad = (4 - (raw.length % 4)) % 4;
    chunks.push(raw);
    if (pad) chunks.push(Buffer.alloc(pad));
    const viewIndex = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: raw.length, ...(target ? { target } : {}) });
    byteOffset += raw.length + pad;
    return viewIndex;
  }

  const posArr = new Float32Array(pos.count * 3);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    posArr[i * 3] = x; posArr[i * 3 + 1] = y; posArr[i * 3 + 2] = z;
    if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z;
  }
  const attributes = {};
  attributes.POSITION = accessors.length;
  accessors.push({ bufferView: appendBuffer(posArr, 34962), componentType: 5126, count: pos.count, type: 'VEC3', min, max });

  if (norm) {
    const arr = new Float32Array(norm.count * 3);
    for (let i = 0; i < norm.count; i++) { arr[i * 3] = norm.getX(i); arr[i * 3 + 1] = norm.getY(i); arr[i * 3 + 2] = norm.getZ(i); }
    attributes.NORMAL = accessors.length;
    accessors.push({ bufferView: appendBuffer(arr, 34962), componentType: 5126, count: norm.count, type: 'VEC3' });
  }
  if (uv) {
    const arr = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) { arr[i * 2] = uv.getX(i); arr[i * 2 + 1] = uv.getY(i); }
    attributes.TEXCOORD_0 = accessors.length;
    accessors.push({ bufferView: appendBuffer(arr, 34962), componentType: 5126, count: uv.count, type: 'VEC2' });
  }
  if (col) {
    const arr = new Float32Array(col.count * 3);
    for (let i = 0; i < col.count; i++) { arr[i * 3] = col.getX(i); arr[i * 3 + 1] = col.getY(i); arr[i * 3 + 2] = col.getZ(i); }
    attributes.COLOR_0 = accessors.length;
    accessors.push({ bufferView: appendBuffer(arr, 34962), componentType: 5126, count: col.count, type: 'VEC3' });
  }

  let indicesAccessor;
  let triangles;
  if (idx) {
    const use32 = pos.count > 65535;
    const arr = use32 ? new Uint32Array(idx.count) : new Uint16Array(idx.count);
    for (let i = 0; i < idx.count; i++) arr[i] = idx.getX(i);
    indicesAccessor = accessors.length;
    accessors.push({ bufferView: appendBuffer(arr, 34963), componentType: use32 ? 5125 : 5123, count: idx.count, type: 'SCALAR' });
    triangles = idx.count / 3;
  } else {
    triangles = pos.count / 3;
  }

  const gltf = {
    asset: { version: '2.0', generator: 'angra-exportar-natureza' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    materials: [{ name: name + '_mat', doubleSided: true }],
    meshes: [{ name, primitives: [{ attributes, material: 0, ...(indicesAccessor !== undefined ? { indices: indicesAccessor } : {}) }] }],
    buffers: [{ byteLength: byteOffset }],
    bufferViews,
    accessors,
  };

  const jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  const jsonChunkLen = jsonBuf.length + jsonPad;
  const binBuf = Buffer.concat(chunks);
  const totalLen = 12 + 8 + jsonChunkLen + 8 + binBuf.length;

  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(0x46546C67, 0); // 'glTF'
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(jsonChunkLen, 12);
  out.writeUInt32LE(0x4E4F534A, 16); // 'JSON'
  jsonBuf.copy(out, 20);
  out.fill(0x20, 20 + jsonBuf.length, 20 + jsonChunkLen);
  const binHdr = 20 + jsonChunkLen;
  out.writeUInt32LE(binBuf.length, binHdr);
  out.writeUInt32LE(0x004E4942, binHdr + 4); // 'BIN\0'
  binBuf.copy(out, binHdr + 8);

  writeFileSync(filePath, out);
  return {
    bytes: out.length,
    triangles: Math.round(triangles),
    alturaMetros: Number((max[1] - min[1]).toFixed(3)),
    minY: Number(min[1].toFixed(3)),
    maxY: Number(max[1].toFixed(3)),
  };
}

const specs = [
  { folder: 'arvores/palmeira', arquivo: 'palmeira.glb', build: () => model('palm', 0) },
  { folder: 'arvores/arvore-copa', arquivo: 'arvore-copa.glb', build: () => model('tree', 0) },
  { folder: 'arbustos/heliconia', arquivo: 'heliconia.glb', build: () => model('scrub', 0) },
  { folder: 'arbustos/restinga', arquivo: 'restinga.glb', build: () => model('restinga', 0) },
  { folder: 'gramas/tufo-grama', arquivo: 'tufo-grama.glb', build: () => model('grass', 0) },
  { folder: 'pedras/pedra-praia', arquivo: 'pedra-praia.glb', build: () => granite({}, true).geo },
  { folder: 'pedras/pedra-granito', arquivo: 'pedra-granito.glb', build: () => granite({}, false).geo },
  { folder: 'arvores/amendoeira', arquivo: 'amendoeira.glb', build: () => createCrossCardGeometry(1.12, 1.04) },
  { folder: 'arvores/manaca', arquivo: 'manaca.glb', build: () => createCrossCardGeometry(0.68, 0.66) },
  { folder: 'gramas/tufo-grama', arquivo: 'tufo-grama-bonfim.glb', noMeta: true, build: () => createGrassTuftGeometry() },
  { folder: 'arvores/palmeira', arquivo: 'coqueiro-fronde.glb', noMeta: true, build: () => createCoconutFrond3DGeometry() },
];

const report = [];
for (const spec of specs) {
  const geo = spec.build();
  const dir = resolve(root, 'modelos/Natureza', spec.folder);
  const outPath = resolve(dir, spec.arquivo);
  const stats = writeGlb(geo, outPath, spec.arquivo.replace('.glb', ''));
  geo.dispose();
  if (!spec.noMeta) {
    const metaPath = resolve(dir, 'modelo.json');
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
    meta.arquivo = spec.arquivo;
    meta.alturaMetros = stats.alturaMetros;
    meta.alturaAlvoNoJogo = stats.alturaMetros;
    meta.triangulos = stats.triangles;
    writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');
  }
  report.push({ ...spec, ...stats });
}

// Keep Bonfim grass geometry exported as reference check too
const bonfimGrass = createGrassTuftGeometry();
const bonfimGrassTris = (bonfimGrass.index ? bonfimGrass.index.count : bonfimGrass.attributes.position.count) / 3;
bonfimGrass.dispose();

console.table(report.map(r => ({ id: r.arquivo, bytes: r.bytes, tris: r.triangles, altura: r.alturaMetros, minY: r.minY, maxY: r.maxY })));
console.log('Bonfim grass tuft tris:', bonfimGrassTris);
