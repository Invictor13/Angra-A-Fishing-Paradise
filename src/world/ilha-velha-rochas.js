import {
  Color, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute,
  InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Vector3
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { riverRows } from './ilha-velha-aguas.js';
import { randomAt } from './seabed-field.js';

const { sin, cos, abs, pow, max, min, sqrt } = Math;

function fracturePlanes(seed, count, minD = 0.56, spanD = 0.36) {
  const planes = [];
  for (let i = 0; i < count; i++) {
    const a = randomAt(seed, i * 3 + 1, 711) * Math.PI * 2;
    const z = randomAt(seed, i * 3 + 2, 712) * 1.72 - 0.86;
    const r = sqrt(max(0, 1 - z * z));
    const d = minD + spanD * randomAt(seed, i * 3 + 3, 713);
    planes.push([cos(a) * r, z, sin(a) * r, d]);
  }
  return planes;
}

function sculptBlock(opts) {
  const {
    detail = 1, rx = 1, ry = 1, rz = 1, seed = 1,
    strataFreq = 4.5, strataAmp = 0.09,
    fluteAmp = 0.0, planeCount = 8, baseFlare = 0.18,
    topFlatten = 0.25, exponent = 3.4, bottomFlat = true,
    biasX = 0, biasZ = 0, originDrop = 0.42,
  } = opts;
  const raw = new IcosahedronGeometry(1, detail);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const geo = mergeVertices(raw);
  const pos = geo.attributes.position;
  const planes = fracturePlanes(seed, planeCount);
  const p = new Vector3();
  const q = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const r = pow(pow(abs(p.x), exponent) + pow(abs(p.y), exponent) + pow(abs(p.z), exponent), -1 / exponent);
    p.multiplyScalar(r);
    for (let k = 0; k < planes.length; k++) {
      const [nx, ny, nz, d] = planes[k];
      const dot = p.x * nx + p.y * ny + p.z * nz;
      if (dot > d) {
        const push = (dot - d) * 0.86;
        p.x -= nx * push;
        p.y -= ny * push;
        p.z -= nz * push;
      }
    }
    p.x += biasX * p.y;
    p.z += biasZ * p.y;
    const strataWave = p.y * strataFreq + p.x * 0.48 + p.z * 0.29 + 0.42 * sin(p.x * 2.6 + seed);
    const step = sin(strataWave * Math.PI) * 0.52 + sin(strataWave * Math.PI * 2) * 0.24;
    const ledgeCut = Math.exp(-abs(sin(strataWave * 1.45)) * 14) * strataAmp * 0.95;
    const micro = 0.058 * sin(p.x * 5.7 + p.z * 4.9 + seed) * cos(p.y * 4.3 - seed)
                + 0.032 * cos(p.z * 10.3 + p.y * 8.1 + seed * 1.7);
    const flute = fluteAmp * sin(Math.atan2(p.z, p.x) * 8.0 + seed * 2.1 + p.y * 0.35) * (1 - abs(p.y));
    const scale = 1 + step * strataAmp * 0.62 - ledgeCut + micro + flute;
    q.copy(p).multiplyScalar(scale);
    if (baseFlare > 0 && q.y < 0.15) {
      const fl = 1 + baseFlare * pow(max(0, 0.15 - q.y), 1.35);
      q.x *= fl;
      q.z *= fl;
    }
    if (topFlatten > 0 && q.y > 0.32) {
      q.y = 0.32 + (q.y - 0.32) * (1 - topFlatten);
    }
    if (bottomFlat && q.y < -0.52) {
      q.y = -0.52 + (q.y + 0.52) * 0.22;
    }
    pos.setXYZ(i, q.x * rx, q.y * ry, q.z * rz);
  }
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const shiftY = -bb.min.y * originDrop;
  geo.translate(0, shiftY, 0);
  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  const colors = [];
  const ySpan = max(0.01, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i) - shiftY;
    const ny = norm.getY(i);
    const px = pos.getX(i), pz = pos.getZ(i);
    const strataShade = 0.94 + 0.08 * sin((py / max(0.1, ry)) * strataFreq * Math.PI + px * 0.45);
    const upAO = 0.82 + 0.20 * max(0, ny * 0.72 + 0.28);
    const baseAO = 0.82 + 0.18 * min(1, max(0, (py - bb.min.y) / (ySpan * 0.40)));
    const corner = 0.95 + 0.07 * cos(px * 2.1 + pz * 1.8 + seed);
    const ao = min(1.06, max(0.72, strataShade * upAO * baseAO * corner));
    colors.push(ao, ao * 0.995, ao * 0.985);
  }
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geo;
}

// === NEW MONUMENTAL MOUNTAIN-ONLY ARCHETYPES (Serra do Mar / Pão de Açúcar style!) ===

// Broad exfoliated granite shield / dome face (wide, monumental, fluted — NOT rounded gravel balls!).
function makeMountainSlabGeometry() {
  const parts = [
    sculptBlock({
      detail: 2, rx: 9.2, ry: 8.6, rz: 4.8, seed: 307,
      strataFreq: 3.4, strataAmp: 0.12, fluteAmp: 0.12, planeCount: 10,
      baseFlare: 0.42, topFlatten: 0.46, exponent: 4.2, biasX: 0.18, originDrop: 0.22,
    }),
    sculptBlock({
      detail: 1, rx: 6.4, ry: 5.8, rz: 3.8, seed: 311,
      strataFreq: 3.8, strataAmp: 0.11, fluteAmp: 0.08, planeCount: 8,
      baseFlare: 0.34, topFlatten: 0.50, exponent: 3.9, originDrop: 0.22,
    }).rotateY(-0.35).rotateZ(0.18).translate(5.8, -1.6, -1.1),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

// Tall sharp fractured ridge crag / cliff spire (angular layered peak silhouette, ref. crista-rochosa-cume!).
function makeMountainSpireGeometry() {
  const parts = [
    sculptBlock({
      detail: 2, rx: 5.8, ry: 9.4, rz: 4.2, seed: 331,
      strataFreq: 4.6, strataAmp: 0.16, fluteAmp: 0.14, planeCount: 12,
      baseFlare: 0.48, topFlatten: 0.18, exponent: 3.0, biasX: -0.22, originDrop: 0.22,
    }),
    sculptBlock({
      detail: 1, rx: 4.4, ry: 6.2, rz: 3.6, seed: 337,
      strataFreq: 5.0, strataAmp: 0.15, planeCount: 10,
      baseFlare: 0.38, topFlatten: 0.28, exponent: 3.4, originDrop: 0.22,
    }).rotateZ(-0.26).rotateY(0.45).translate(-4.1, -1.4, 0.9),
    sculptBlock({
      detail: 1, rx: 5.2, ry: 3.8, rz: 3.5, seed: 347,
      strataFreq: 4.8, strataAmp: 0.14, planeCount: 8,
      baseFlare: 0.32, topFlatten: 0.44, exponent: 3.8, originDrop: 0.22,
    }).rotateY(0.6).translate(3.4, -2.5, 1.3),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

// === COASTAL MEGA-SCALE & MEDIUM ARCHETYPES (kept lush on coast & village sea-wall!) ===

function makeMegaButtressGeometry() {
  const parts = [
    sculptBlock({
      detail: 2, rx: 4.8, ry: 5.6, rz: 3.8, seed: 211,
      strataFreq: 5.0, strataAmp: 0.16, fluteAmp: 0.09, planeCount: 11,
      baseFlare: 0.36, topFlatten: 0.38, exponent: 3.8, biasX: 0.14, originDrop: 0.25,
    }).translate(0, 0.2, 0),
    sculptBlock({
      detail: 1, rx: 3.9, ry: 4.2, rz: 3.2, seed: 223,
      strataFreq: 5.4, strataAmp: 0.15, fluteAmp: 0.07, planeCount: 9,
      baseFlare: 0.30, topFlatten: 0.44, exponent: 3.6, originDrop: 0.25,
    }).rotateZ(-0.18).rotateY(0.35).translate(-3.4, -0.6, 0.8),
    sculptBlock({
      detail: 1, rx: 3.6, ry: 3.8, rz: 3.0, seed: 229,
      strataFreq: 4.8, strataAmp: 0.14, planeCount: 9,
      baseFlare: 0.32, topFlatten: 0.48, exponent: 3.7, originDrop: 0.25,
    }).rotateZ(0.22).rotateY(-0.28).translate(3.2, -0.8, -0.6),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

function makeMegaBoulderGeometry() {
  const main = sculptBlock({
    detail: 2, rx: 3.9, ry: 2.8, rz: 3.3, seed: 239,
    strataFreq: 3.8, strataAmp: 0.12, planeCount: 11,
    baseFlare: 0.30, topFlatten: 0.32, exponent: 3.2, originDrop: 0.22,
  });
  const shoulder = sculptBlock({
    detail: 1, rx: 2.6, ry: 1.9, rz: 2.4, seed: 241,
    strataFreq: 4.2, strataAmp: 0.12, planeCount: 9,
    baseFlare: 0.26, topFlatten: 0.42, exponent: 3.5, originDrop: 0.22,
  }).rotateY(0.95).rotateZ(-0.20).translate(2.5, -0.5, 1.1);
  const m = mergeGeometries([main, shoulder]);
  main.dispose(); shoulder.dispose();
  return m;
}

function makeMegaShelfGeometry() {
  const parts = [
    sculptBlock({
      detail: 1, rx: 4.6, ry: 1.05, rz: 3.4, seed: 251,
      strataFreq: 6.0, strataAmp: 0.16, planeCount: 8,
      baseFlare: 0.32, topFlatten: 0.72, exponent: 4.3, originDrop: 0.25,
    }),
    sculptBlock({
      detail: 1, rx: 3.2, ry: 0.88, rz: 2.5, seed: 257,
      strataFreq: 5.4, strataAmp: 0.14, planeCount: 7,
      baseFlare: 0.28, topFlatten: 0.70, exponent: 4.0, originDrop: 0.25,
    }).rotateY(0.65).translate(2.6, -0.35, 1.1),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

function makeShelfGeometry() {
  const a = sculptBlock({
    detail: 1, rx: 2.55, ry: 0.56, rz: 1.85, seed: 13,
    strataFreq: 6.2, strataAmp: 0.15, planeCount: 7,
    baseFlare: 0.28, topFlatten: 0.74, exponent: 4.4, originDrop: 0.25,
  });
  const b = sculptBlock({
    detail: 1, rx: 1.75, ry: 0.48, rz: 1.35, seed: 19,
    strataFreq: 5.5, strataAmp: 0.13, planeCount: 6,
    baseFlare: 0.22, topFlatten: 0.70, exponent: 3.9, originDrop: 0.25,
  }).rotateY(0.55).translate(1.45, -0.16, 0.55);
  const m = mergeGeometries([a, b]);
  a.dispose(); b.dispose();
  return m;
}

function makeSlabGeometry() {
  return sculptBlock({
    detail: 1, rx: 1.95, ry: 0.54, rz: 1.48, seed: 27,
    strataFreq: 5.8, strataAmp: 0.14, planeCount: 8,
    baseFlare: 0.26, topFlatten: 0.68, exponent: 4.2, originDrop: 0.24,
  });
}

function makeWedgeGeometry() {
  const main = sculptBlock({
    detail: 1, rx: 2.65, ry: 1.25, rz: 1.95, seed: 39,
    strataFreq: 5.0, strataAmp: 0.15, planeCount: 9,
    baseFlare: 0.36, topFlatten: 0.44, exponent: 3.8, biasX: 0.22, originDrop: 0.24,
  });
  const lip = sculptBlock({
    detail: 1, rx: 1.8, ry: 0.88, rz: 1.35, seed: 43,
    strataFreq: 5.4, strataAmp: 0.13, planeCount: 7,
    baseFlare: 0.24, topFlatten: 0.50, exponent: 4.0, originDrop: 0.24,
  }).rotateZ(0.28).translate(-1.2, 0.22, 0.35);
  const m = mergeGeometries([main, lip]);
  main.dispose(); lip.dispose();
  return m;
}

function makeWallGeometry() {
  const parts = [
    sculptBlock({
      detail: 1, rx: 2.35, ry: 1.75, rz: 1.35, seed: 53,
      strataFreq: 5.6, strataAmp: 0.16, fluteAmp: 0.06, planeCount: 10,
      baseFlare: 0.34, topFlatten: 0.40, exponent: 4.0, originDrop: 0.24,
    }).translate(0, 0.1, 0),
    sculptBlock({
      detail: 1, rx: 2.05, ry: 1.45, rz: 1.25, seed: 59,
      strataFreq: 5.2, strataAmp: 0.14, planeCount: 8,
      baseFlare: 0.30, topFlatten: 0.46, exponent: 3.8, originDrop: 0.24,
    }).rotateZ(-0.18).translate(-1.75, -0.2, 0.32),
    sculptBlock({
      detail: 1, rx: 1.95, ry: 1.55, rz: 1.28, seed: 67,
      strataFreq: 5.4, strataAmp: 0.14, planeCount: 8,
      baseFlare: 0.32, topFlatten: 0.44, exponent: 3.7, originDrop: 0.24,
    }).rotateZ(0.22).translate(1.68, -0.15, -0.24),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

function makeBoulderAGeometry() {
  return sculptBlock({
    detail: 1, rx: 1.55, ry: 0.92, rz: 1.32, seed: 73,
    strataFreq: 3.6, strataAmp: 0.10, planeCount: 10,
    baseFlare: 0.28, topFlatten: 0.32, exponent: 3.1, bottomFlat: true, originDrop: 0.24,
  });
}

function makeBoulderBGeometry() {
  const a = sculptBlock({
    detail: 1, rx: 1.35, ry: 0.96, rz: 1.22, seed: 89,
    strataFreq: 4.0, strataAmp: 0.11, planeCount: 9,
    baseFlare: 0.28, topFlatten: 0.34, exponent: 3.3, originDrop: 0.24,
  });
  const b = sculptBlock({
    detail: 1, rx: 1.05, ry: 0.72, rz: 0.95, seed: 97,
    strataFreq: 4.4, strataAmp: 0.12, planeCount: 8,
    baseFlare: 0.24, topFlatten: 0.40, exponent: 3.5, originDrop: 0.24,
  }).rotateY(1.1).rotateZ(-0.22).translate(1.0, -0.12, 0.38);
  const m = mergeGeometries([a, b]);
  a.dispose(); b.dispose();
  return m;
}

function makePinnacleGeometry() {
  const parts = [
    sculptBlock({
      detail: 2, rx: 1.65, ry: 2.65, rz: 1.32, seed: 103,
      strataFreq: 5.5, strataAmp: 0.16, fluteAmp: 0.10, planeCount: 11,
      baseFlare: 0.66, topFlatten: 0.24, exponent: 3.2, biasX: -0.18, originDrop: 0.24,
    }),
    sculptBlock({
      detail: 1, rx: 1.15, ry: 1.68, rz: 0.98, seed: 109,
      strataFreq: 5.0, strataAmp: 0.14, planeCount: 9,
      baseFlare: 0.50, topFlatten: 0.32, exponent: 3.5, originDrop: 0.24,
    }).rotateZ(-0.24).translate(1.25, -0.25, 0.32),
    sculptBlock({
      detail: 1, rx: 2.45, ry: 0.68, rz: 1.98, seed: 113,
      strataFreq: 5.2, strataAmp: 0.14, planeCount: 7,
      baseFlare: 0.38, topFlatten: 0.68, exponent: 4.2, originDrop: 0.24,
    }).translate(-0.25, -0.35, -0.16),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

function makeCragGeometry() {
  const a = sculptBlock({
    detail: 1, rx: 1.55, ry: 0.82, rz: 1.24, seed: 127,
    strataFreq: 4.4, strataAmp: 0.17, planeCount: 11,
    baseFlare: 0.32, topFlatten: 0.24, exponent: 2.8, biasZ: 0.16, originDrop: 0.24,
  });
  const b = sculptBlock({
    detail: 1, rx: 1.08, ry: 0.64, rz: 0.96, seed: 131,
    strataFreq: 4.8, strataAmp: 0.15, planeCount: 9,
    baseFlare: 0.24, topFlatten: 0.28, exponent: 2.9, originDrop: 0.24,
  }).rotateY(0.85).rotateX(0.18).translate(-0.92, -0.1, 0.45);
  const m = mergeGeometries([a, b]);
  a.dispose(); b.dispose();
  return m;
}

// Monumental, rock-solid hero coastal sea arch (~28m wide x ~16m tall, pillars plunged down to y=-7.0!).
// Uses originDrop=0 so every block coordinate is exact and the vaulted span locks SOLIDLY inside both pillars.
function makeArchGeometry() {
  const parts = [];
  // Left massive pillar (y: -7.0 -> +11.8)
  parts.push(sculptBlock({
    detail: 2, rx: 4.8, ry: 9.6, rz: 4.4, seed: 141,
    strataFreq: 3.6, strataAmp: 0.14, fluteAmp: 0.08, planeCount: 10,
    baseFlare: 0.48, topFlatten: 0.25, exponent: 3.6, bottomFlat: false, originDrop: 0,
  }).rotateZ(-0.08).translate(-10.5, 2.2, 0));
  // Right massive pillar (y: -7.0 -> +11.4)
  parts.push(sculptBlock({
    detail: 2, rx: 4.5, ry: 9.4, rz: 4.2, seed: 149,
    strataFreq: 3.8, strataAmp: 0.14, fluteAmp: 0.08, planeCount: 10,
    baseFlare: 0.50, topFlatten: 0.28, exponent: 3.5, bottomFlat: false, originDrop: 0,
  }).rotateZ(0.09).translate(10.5, 2.0, 0.4));
  // Continuous parabolic vaulted arch bridge (7 tightly overlapping slabs starting & ending INSIDE both pillars!)
  const archSpan = [
    [-9.2, 9.8, 0.05, 0.28, 3.8, 2.8, 3.4, 151],
    [-6.6, 11.4, 0.15, 0.22, 3.9, 2.6, 3.2, 157],
    [-3.4, 12.6, 0.22, 0.12, 4.0, 2.4, 3.1, 163],
    [0.0,  13.1, 0.25, 0.00, 4.2, 2.4, 3.2, 167],
    [3.4,  12.5, 0.22, -0.12, 4.0, 2.4, 3.1, 173],
    [6.6,  11.3, 0.15, -0.22, 3.9, 2.6, 3.2, 179],
    [9.2,  9.6, 0.05, -0.28, 3.8, 2.8, 3.4, 181],
  ];
  for (const [ax, ay, az, tilt, rx, ry, rz, seed] of archSpan) {
    parts.push(sculptBlock({
      detail: 1, rx, ry, rz, seed,
      strataFreq: 4.4, strataAmp: 0.15, planeCount: 9,
      topFlatten: 0.42, exponent: 3.8, bottomFlat: false, originDrop: 0,
    }).rotateZ(tilt).translate(ax, ay, az));
  }
  // Wide reef plinths & heavy coastal flank boulders solidly anchoring both pillars into the seabed
  const bases = [
    [-12.8, -1.8, 1.4, 4.6, 4.8, 4.0, 191],
    [-9.2,  -2.2, 3.2, 3.8, 3.8, 3.4, 193],
    [12.6,  -1.9, -1.1, 4.4, 4.6, 3.9, 197],
    [9.0,   -2.4, 3.1, 3.7, 3.6, 3.3, 199],
  ];
  for (const [bx, by, bz, rx, ry, rz, seed] of bases) {
    parts.push(sculptBlock({
      detail: 1, rx, ry, rz, seed,
      strataFreq: 4.8, strataAmp: 0.13, planeCount: 8,
      baseFlare: 0.42, topFlatten: 0.52, exponent: 4.0, bottomFlat: false, originDrop: 0,
    }).translate(bx, by, bz));
  }
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

export const islandAerialFogGLSL = `
  float dFog=max(0.,vFogDepth-45.);
  float baseHaze=.00054+.048*max(0.,fogDensity-.0022);
  float altClear=1.-.24*smoothstep(25.,130.,vAerialWorld.y-uAerialLevel);
  float ridgeMist=1.-smoothstep(0.,36.,abs(vAerialWorld.y-uAerialLevel-48.-10.*sin(vAerialWorld.z*.031)));
  float effHaze=baseHaze*altClear+.00014*ridgeMist*smoothstep(360.,1050.,vFogDepth);
  float fogAmt=clamp(1.-exp(-effHaze*effHaze*dFog*dFog),0.,.94);
  float isDayBlue=smoothstep(.05,.22,fogColor.b-fogColor.r)*(1.-smoothstep(.0022,.0036,fogDensity));
  vec3 aerialTint=mix(fogColor,clamp(fogColor*vec3(.84,.96,1.15),0.,1.),.55*isDayBlue*(1.-fogAmt*.45));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,aerialTint,fogAmt);
`;

// Multi-biome Angra granite PBR shader:
//   zone 0 = Sea / Coast (wet dark base, algae band, barnacle crust, salt-bleached warm granite)
//   zone 1 = Beach / Village Wall (dry warm sandy-beige granite with quartz sand dust in crevices & tops)
//   zone 2 = High Mountain (cool dramatic Serra granite, bold vertical rainwater flutes, rusty lichen & lush moss)
// Plus anti-aliased organic FBM veins & ZERO dashed/dotted strata aliasing lines!
function createRockMaterial(photos, seaLevel) {
  const [rockDiff, rockNorm, rockArm] = photos?.rock ?? [null, null, null];
  const mat = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.01,
  });
  mat.customProgramCacheKey = () => 'ilha-velha-granite-v4-' + (rockDiff ? 't' : 'n') + (rockNorm ? 'r' : 'n') + (rockArm ? 'a' : 'n');
  mat.onBeforeCompile = shader => {
    shader.uniforms.uAerialLevel = { value: seaLevel };
    if (rockDiff) shader.uniforms.rockTex = { value: rockDiff };
    if (rockNorm) shader.uniforms.rockNorm = { value: rockNorm };
    if (rockArm) shader.uniforms.rockArm = { value: rockArm };
    const defs =
      (rockDiff ? '#define RK_TEX\n' : '') +
      (rockNorm ? '#define RK_NORM\n' : '') +
      (rockArm ? '#define RK_ARM\n' : '');
    shader.vertexShader = 'varying vec3 vAerialWorld; varying vec3 vRockWNorm; varying float vRockZone;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        mat4 rkM = modelMatrix * instanceMatrix;
        vRockZone = aRockZone;
      #else
        mat4 rkM = modelMatrix;
        vRockZone = 0.0;
      #endif
      vAerialWorld = (rkM * vec4(transformed, 1.0)).xyz;
      vRockWNorm = normalize(mat3(rkM) * objectNormal);`
    );
    shader.vertexShader = '#ifdef USE_INSTANCING\nattribute float aRockZone;\n#endif\n' + shader.vertexShader;
    shader.fragmentShader = defs + `
      varying vec3 vAerialWorld;
      varying vec3 vRockWNorm;
      varying float vRockZone;
      uniform float uAerialLevel;
      #ifdef RK_TEX
        uniform sampler2D rockTex;
      #endif
      #ifdef RK_NORM
        uniform sampler2D rockNorm;
      #endif
      #ifdef RK_ARM
        uniform sampler2D rockArm;
      #endif
      float rkHash(vec2 p){vec3 n=fract(vec3(p.xyx)*vec3(.1031,.1077,.0973));n+=dot(n,n.yzx+33.33);return fract((n.x+n.y)*n.z);}
      float rkNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rkHash(i),rkHash(i+vec2(1.,0.)),f.x),mix(rkHash(i+vec2(0.,1.)),rkHash(i+vec2(1.,1.)),f.x),f.y);}
      float rkFbm(vec2 p){return rkNoise(p)*.52+rkNoise(p*2.13+6.7)*.28+rkNoise(p*4.71-3.1)*.14+rkNoise(p*9.6+1.3)*.06;}
      vec3 rkTriplanar(sampler2D tex, vec3 p, vec3 n, float scale){
        vec3 w=pow(abs(normalize(n)),vec3(4.));
        w/=max(.0001,w.x+w.y+w.z);
        vec3 sp=p*scale;
        return texture2D(tex,sp.yz).rgb*w.x+texture2D(tex,sp.xz).rgb*w.y+texture2D(tex,sp.xy).rgb*w.z;
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 rN = normalize(vRockWNorm);
      vec3 rP = vAerialWorld;
      float hSea = rP.y - uAerialLevel;
      float isBeach = smoothstep(.3, .7, vRockZone) * (1. - smoothstep(1.3, 1.7, vRockZone));
      float isMtn   = smoothstep(1.3, 1.7, vRockZone);
      float isCoast = 1. - isBeach - isMtn;

      // Multi-scale domain-warped FBM (smooth geological variation — NO dotted aliasing lines!).
      vec2 warp = vec2(rkFbm(rP.xz * .11 + rP.y * .07), rkFbm(rP.xz * .13 - rP.y * .09));
      float rkMac  = rkFbm(rP.xz * .14 + rP.y * .09 + warp * .55);
      float rkMed  = rkFbm(rP.xz * .62 + rP.y * .46 + warp * .30);
      float rkFine = rkNoise(rP.xz * 4.2 + rP.y * 3.6);
      float rkGrit = rkNoise(rP.xz * 15.5 + rP.y * 13.5);
      float texLuma = .52;
      #ifdef RK_TEX
        vec3 tA = rkTriplanar(rockTex, rP, rN, .17);
        vec3 tB = rkTriplanar(rockTex, rP + vec3(2.9, 1.3, 4.7), rN, .64);
        texLuma = dot(tA * .60 + tB * .40, vec3(.30, .58, .12));
      #endif
      float tone = clamp(rkMac * .42 + rkMed * .26 + texLuma * .50 - .09, 0., 1.);
      float steepWall = 1. - abs(rN.y);

      // Smooth organic fracture veins (anti-aliased via fwidth — zero dotted artifacts!).
      float veinField = rkFbm(rP.xz * .52 + vec2(rP.y * .41, -rP.y * .28) + warp * 1.4);
      float veinW = abs(veinField - .50);
      float vAA = max(.012, fwidth(veinW) * 1.5);
      float vein = (1. - smoothstep(.008, .028 + vAA, veinW)) * smoothstep(.28, .75, rkMed);

      // Subtle anti-aliased bedding band (broad organic layers, never crisp dashed lines).
      float strataS = sin(rP.y * 1.35 + (rkMac - .5) * 4.8 + warp.x * 2.2);
      float strataShading = smoothstep(-.45, .85, strataS) * .12 * steepWall;

      // === BIOME 0: COAST / SEA ROCK (igrejinha-inspired darker warm brown granite!) ===
      vec3 cShadow = vec3(.095, .078, .060);
      vec3 cMid    = vec3(.255, .212, .165);
      vec3 cLit    = vec3(.445, .382, .308);
      vec3 coastCol = mix(cShadow, mix(cMid, cLit, smoothstep(.42, .92, tone)), smoothstep(.08, .50, tone));
      // Warm rust/amber coastal lichen flecks on dry sunlit rock faces (matches bonfim-pbr.js shore!)
      float coastLichen = smoothstep(.56, .78, rkMed * .45 + rkFine * .35 + rkMac * .20)
                        * smoothstep(.85, 2.2, hSea) * isCoast;
      vec3 rustLichen = mix(vec3(.16, .12, .052), vec3(.42, .24, .068), rkFine);
      coastCol = mix(coastCol, rustLichen, coastLichen * .58);
      // Slight sunlit salt-bleached top crown above splash zone
      float topBleach = smoothstep(2.2, 5.2, hSea) * smoothstep(.45, .86, rN.y);
      coastCol = mix(coastCol, coastCol * vec3(1.16, 1.13, 1.07), topBleach * .42);

      // === BIOME 1: BEACH & VILLAGE SEA-WALL ROCK (warmer, sun-baked sandy granite) ===
      vec3 bShadow = vec3(.225, .195, .160);
      vec3 bMid    = vec3(.455, .398, .332);
      vec3 bLit    = vec3(.665, .592, .498);
      vec3 beachCol = mix(bShadow, mix(bMid, bLit, smoothstep(.42, .90, tone)), smoothstep(.06, .48, tone));
      float sandDust = smoothstep(.42, .78, rN.y + (rkMed - .5) * .25) * smoothstep(.25, .72, rkMac * .5 + rkFine * .5);
      beachCol = mix(beachCol, vec3(.69, .62, .47), sandDust * .52);

      // === BIOME 2: HIGH MOUNTAIN GRANITE (cool dramatic Serra granite with strong vertical flutes & rusty lichen) ===
      vec3 mShadow = vec3(.115, .118, .122);
      vec3 mMid    = vec3(.315, .308, .295);
      vec3 mLit    = vec3(.565, .545, .512);
      vec3 mtnCol = mix(mShadow, mix(mMid, mLit, smoothstep(.46, .92, tone)), smoothstep(.08, .50, tone));
      // Bold dark vertical rainwater drainage flutes (ref. macico-granito-pico!).
      float fluteUV = (rP.x * .72 - rP.z * .72) * .30 + (rP.x * .18 + rP.z * .26) * .12 + warp.x * .55;
      float flute = smoothstep(.48, .84, rkFbm(vec2(fluteUV, rP.y * .038)));
      mtnCol *= 1. - .38 * flute * steepWall;
      // Warm iron/ochre mountain lichen patches.
      float ironLichen = smoothstep(.64, .88, rkMed * .6 + rkFine * .4) * smoothstep(.2, .65, rkMac);
      mtnCol = mix(mtnCol, vec3(.38, .26, .14), ironLichen * .26);

      vec3 granite = coastCol * isCoast + beachCol * isBeach + mtnCol * isMtn;

      // Apply organic fractures, strata shading & ARM cavity AO.
      granite *= 1. - .30 * vein - strataShading;
      #ifdef RK_ARM
        vec2 rArm = rkTriplanar(rockArm, rP, rN, .24).rg;
        granite *= mix(.78, 1.06, rArm.r);
      #else
        vec2 rArm = vec2(.88, .86);
      #endif
      granite *= .88 + .24 * rkFine + .10 * (rkGrit - .5);

      // Rich intertidal marine encrustation matching the IGREJINHA (bonfim-pbr.js):
      // thick brown oyster beds with pale calcareous shell rims, dark olive algae & wet glossy splash line!
      float rkShell = rkNoise(rP.xz * 26.0 + rP.y * 22.0);
      float tideJitter = (rkMed - .5) * .42 + (rkMac - .5) * .28;
      float splashWet = (1. - smoothstep(.32, 1.48 + tideJitter * .5, hSea)) * isCoast;
      // Abundant oyster colony band from -0.65m up to +1.60m around sea level
      float oysterZone = smoothstep(-.68, -.06, hSea + tideJitter * .35)
                       * (1. - smoothstep(.85, 1.65 + tideJitter, hSea)) * isCoast;
      float shelfPocket = smoothstep(.20, .68, rkMed * .55 + rkFine * .45 + .22 * (1. - abs(rN.y)));
      float oysterMask = clamp(oysterZone * shelfPocket, 0., 1.);
      float shellRim = smoothstep(.66, .90, rkShell * .68 + rkGrit * .32) * oysterMask;
      vec3 oysterBrown = mix(vec3(.17, .098, .054), vec3(.38, .225, .122), rkFine);
      oysterBrown = mix(oysterBrown, vec3(.72, .65, .53), shellRim * .68);
      granite = mix(granite, oysterBrown, oysterMask * .92);
      // Dark olive-green algae band right at the waterline
      float algaeBand = smoothstep(-.58, -.04, hSea) * (1. - smoothstep(.08, .48 + rkMed * .22, hSea)) * isCoast;
      granite = mix(granite, vec3(.062, .088, .028) * (.68 + .62 * rkFine), algaeBand * .78);
      // Crisp pale barnacle specks just above the algae band
      float barnacle = smoothstep(.70, .90, rkShell * .55 + rkGrit * .45)
                     * smoothstep(-.18, .14, hSea) * (1. - smoothstep(.75, 1.55, hSea)) * isCoast;
      granite = mix(granite, vec3(.69, .64, .54), barnacle * .68);
      // Subtle whitish dried salt line right along the top of the splash zone
      float saltLine = exp(-pow((hSea - 1.38 - tideJitter * .35) / .24, 2.)) * isCoast * smoothstep(.35, .78, rkFine);
      granite = mix(granite, vec3(.58, .56, .51), saltLine * .36);
      granite *= 1. - .34 * splashWet;

      // Moss & lichen caps (subtle on coast, dry-free on sand, LUSH emerald-olive on mountains!).
      float mossBase = smoothstep(.38, .78, rN.y + (rkMed - .5) * .30) * smoothstep(.24, .64, rkMac * .55 + rkMed * .45);
      float mossMask = mossBase * (isCoast * smoothstep(2.0, 6.0, hSea) * .58
                                 + isBeach * .12
                                 + isMtn * .92);
      vec3 mossCol = mix(vec3(.095, .165, .038), vec3(.235, .285, .072), rkFine);
      granite = mix(granite, mossCol, mossMask);

      diffuseColor.rgb = granite * diffuseColor.rgb;
      float rkBump = .038 * (texLuma - .46) - .030 * vein + .018 * (rkFine - .5) + .010 * (rkGrit - .5)
                   + .028 * oysterMask * (.55 + rkShell * .65) + .014 * barnacle + .012 * mossMask;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(rArm.g, .56, .95);
      roughnessFactor = mix(roughnessFactor, .16, splashWet * .88);
      roughnessFactor = mix(roughnessFactor, .88, oysterMask * .75);
      roughnessFactor = mix(roughnessFactor, .94, isBeach * .55);
      roughnessFactor = mix(roughnessFactor, .95, mossMask * .65);
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      #ifdef RK_NORM
        vec3 rw = pow(abs(rN), vec3(4.));
        rw /= max(.0001, rw.x + rw.y + rw.z);
        vec3 rsp = rP * .34;
        vec2 nx = texture2D(rockNorm, rsp.yz).xy * 2. - 1.;
        vec2 ny = texture2D(rockNorm, rsp.xz).xy * 2. - 1.;
        vec2 nz = texture2D(rockNorm, rsp.xy).xy * 2. - 1.;
        vec3 dN = rw.x * vec3(0., nx) + rw.y * vec3(ny.x, 0., ny.y) + rw.z * vec3(nz, 0.);
        dN -= rN * dot(rN, dN);
        float rnFade = 1. - smoothstep(130., 340., distance(cameraPosition, rP));
        normal = normalize(normal + mat3(viewMatrix) * dN * .82 * rnFade);
      #endif
      vec3 rDpX = dFdx(rP), rDpY = dFdy(rP);
      vec2 rDh = vec2(dFdx(rkBump), dFdy(rkBump));
      vec3 rRx = cross(mat3(viewMatrix) * rDpY, normal);
      vec3 rRy = cross(normal, mat3(viewMatrix) * rDpX);
      float rDet = dot(mat3(viewMatrix) * rDpX, rRx);
      vec3 rGrad = sign(rDet) * (rDh.x * rRx + rDh.y * rRy) / max(1e-8, abs(rDet));
      float rFade = 1. - smoothstep(105., 310., distance(cameraPosition, rP));
      normal = normalize(normal - rFade * rGrad / (1. + length(rGrad)));
    `).replace('#include <fog_fragment>', islandAerialFogGLSL);
  };
  return mat;
}

const seaWalls = [
  [385, 401, 103.95, 7 / 19],
  [401, 404.3, 109.84, 12 / 19],
  [407.7, 420, 114.07, 12 / 19],
  [420, 434, 121.65, 10 / 14],
  [434, 436.3, 131.65, 3 / 15],
  [439.7, 449, 132.79, 3 / 15],
  [449, 470, 134.65, -4 / 21],
  [470, 476.3, 130.84, 2 / 23],
  [479.7, 493, 131.68, 2 / 23],
  [493, 516.4, 132.84, 3 / 21],
  [519.4, 534.0, 135.42, -2 / 22],
];

const dockClearU = [406, 438, 478, 518, 536];
const walkClearU = [388, 390, 404, 418, 432, 465, 487];

export function buildIslandRocks(forest, photos, seaLevel = 0) {
  const { origin, forward: F, survey } = forest;
  const root = new Group();
  root.name = 'Ilha Velha · Rochas e Costões';

  const toWorld = (u, v) => [
    origin.x + (v - 46) * F.x - (u - 429) * F.z,
    origin.z + (v - 46) * F.z + (u - 429) * F.x,
  ];
  const gradAt = (x, z, d = 2.0) => {
    const dx = (survey(x + d, z) - survey(x - d, z)) / (2 * d);
    const dz = (survey(x, z + d) - survey(x, z - d)) / (2 * d);
    return [dx, dz, Math.hypot(dx, dz)];
  };
  const distToRiver = (u, v) => {
    let best = Infinity;
    for (let i = 0; i < riverRows.length; i++) {
      const [ru, rv, , , , rr] = riverRows[i];
      const d = Math.hypot(u - ru, v - rv) - rr;
      if (d < best) best = d;
    }
    return best;
  };

  const lists = {
    mountainSlab: [], mountainSpire: [],
    megaButtress: [], megaBoulder: [], megaShelf: [],
    shelf: [], slab: [], wedge: [], wall: [],
    boulderA: [], boulderB: [], pinnacle: [], crag: [],
  };
  // zone: 0 = coast/sea, 1 = beach/village wall, 2 = high mountain
  const push = (kind, x, y, z, sx, sy, sz, yaw, pitch, roll, hexTint, zone = 0) => {
    lists[kind].push({ x, y, z, sx, sy, sz, yaw, pitch, roll, hexTint, zone });
  };
  const palette = [0xf2eee6, 0xe8e2d8, 0xf7f4ee, 0xdad4c8, 0xede7dc, 0xe0dad0, 0xf5efe4];
  const pickTint = s => palette[Math.floor(s * palette.length) % palette.length];

  const placeProudOnSlope = (kind, x, z, sx, sy, sz, outwardPush, sinkY, maxTilt, tintHex, yawJitter = 0, zone = 0) => {
    const [dx, dz, sl] = gradAt(x, z, 2.5);
    const len = max(0.001, sl);
    const ox = -dx / len, oz = -dz / len;
    const px = x + ox * outwardPush;
    const pz = z + oz * outwardPush;
    const centerY = survey(x, z);
    const faceYaw = Math.atan2(ox, oz) + yawJitter;
    const tilt = Math.min(maxTilt, Math.atan(sl) * 0.58);
    push(kind, px, seaLevel + centerY - sinkY, pz, sx, sy, sz, faceYaw, tilt, yawJitter * 0.2, tintHex, zone);
  };

  // 1) Village sea-wall retaining bank (zone = 1: warm sun-baked sandy granite — KEPT EXACTLY AS LOVED!).
  let wallSeed = 0;
  for (const [uStart, uEnd, v0, slope] of seaWalls) {
    for (let u = uStart + 0.5; u < uEnd - 0.4; u += 1.35) {
      wallSeed++;
      if (dockClearU.some(du => abs(u - du) < 3.4)) continue;
      if (walkClearU.some(wu => abs(u - wu) < 2.5)) continue;
      const r1 = randomAt(wallSeed, 1, 501);
      const r2 = randomAt(wallSeed, 2, 502);
      const r3 = randomAt(wallSeed, 3, 503);
      const r4 = randomAt(wallSeed, 4, 504);
      const vWall = v0 + (u - uStart) * slope;

      const [sx0, sz0] = toWorld(u + (r2 - 0.5) * 0.45, vWall - (2.7 + 0.7 * r1));
      if (survey(sx0, sz0) > -0.3) {
        const sc = 0.85 + 0.65 * r1;
        placeProudOnSlope('slab', sx0, sz0, sc * 1.15, sc * 1.05, sc * 0.95, 0.25, sc * 0.28, 0.52, pickTint(r2), (r3 - 0.5) * 0.5, 1);
      }
      const [mx, mz] = toWorld(u + (r1 - 0.5) * 0.45, vWall - (1.45 + 0.55 * r2));
      if (survey(mx, mz) > 0.2) {
        const sc = 1.05 + 0.85 * r3;
        const kind = r4 > 0.45 ? 'boulderB' : r4 > 0.2 ? 'wedge' : 'boulderA';
        placeProudOnSlope(kind, mx, mz, sc * 1.12, sc * (1.05 + 0.35 * r2), sc * 0.95, 0.48, sc * 0.62, 0.42, pickTint(r3), (r1 - 0.5) * 0.85, 1);
      }
      const [ux, uz] = toWorld(u + (r3 - 0.5) * 0.55, vWall - (0.72 + 0.35 * r1));
      if (survey(ux, uz) > 0.55) {
        const sc = 0.72 + 0.58 * r2;
        placeProudOnSlope(r1 > 0.5 ? 'crag' : 'boulderA', ux, uz, sc * 1.15, sc * 0.92, sc * 0.92, 0.38, sc * 0.48, 0.35, pickTint(r1), (r2 - 0.5) * 1.1, 1);
      }
    }
  }

  // 2) Lush dense COASTAL rocks (zone = 0: KEPT AT FULL DENSITY — loved by the user!).
  const pinnacleSites = [];
  for (let v = 16; v <= 464; v += 7) {
    for (let u = -10; u <= 818; u += 7) {
      const r1 = randomAt(u, v, 511);
      const r2 = randomAt(u, v, 512);
      const r3 = randomAt(u, v, 513);
      const r4 = randomAt(u, v, 514);
      const su = u + (r1 - 0.5) * 4.8;
      const sv = v + (r2 - 0.5) * 4.8;
      if (su > 382 && su < 544 && sv > 52 && sv < 149) continue;
      if (su < 168 && abs(sv - 185) < 22) continue;
      if (distToRiver(su, sv) < 2.6) continue;

      const [x, z] = toWorld(su, sv);
      const h = survey(x, z);
      const sand = survey(x, z, null, true);
      const [, , sl] = gradAt(x, z, 2.5);

      if (h > -1.8 && h < 19.0 && sand < 0.24 && sl > 0.20) {
        if (h < 3.8) {
          const sc = 1.15 + 1.15 * r1;
          placeProudOnSlope(r4 > 0.42 ? 'megaShelf' : 'shelf', x, z,
            sc * (1.05 + 0.35 * r2), sc * (1.0 + 0.45 * r3), sc * (0.95 + 0.3 * r1),
            0.35, sc * 0.55, 0.28, pickTint(r1), (r2 - 0.5) * 1.1, 0);
        }
        if (sl > 0.42 && r2 > 0.16) {
          const sc = 1.05 + 1.05 * r3;
          placeProudOnSlope(r4 > 0.38 ? 'megaButtress' : 'wall', x, z,
            sc * (1.0 + 0.38 * r1), sc * (1.05 + 0.52 * r2), sc * (0.9 + 0.28 * r3),
            0.85, sc * 1.85, 0.36, pickTint(r3), (r1 - 0.5) * 0.65, 0);
        } else if (r3 > 0.18) {
          const sc = 1.0 + 1.15 * r2;
          placeProudOnSlope(r4 > 0.42 ? 'megaBoulder' : 'boulderB', x, z,
            sc * (1.0 + 0.35 * r1), sc * (0.95 + 0.45 * r3), sc * (0.95 + 0.3 * r2),
            0.55, sc * 1.05, 0.30, pickTint(r2), (r3 - 0.5) * 1.4, 0);
        }
        if (r1 > 0.35 && h > -0.6) {
          const sc2 = 1.1 + 1.2 * r4;
          const ox = x + (r2 - 0.5) * 4.5, oz = z + (r3 - 0.5) * 4.5;
          placeProudOnSlope(r3 > 0.5 ? 'wedge' : 'boulderA', ox, oz,
            sc2 * 1.25, sc2 * 1.0, sc2 * 1.1, 0.42, sc2 * 0.62, 0.38, pickTint(r4), (r1 - 0.5) * 1.2, 0);
        }
      }

      if (h < -0.5 && h > -4.8 && sand < 0.12 && r1 > 0.72 && su > 200 && su < 760) {
        if (dockClearU.every(du => abs(su - du) > 22) && (su < 378 || su > 515 || sv < 56)) {
          let nearLand = false;
          for (const [du, dv] of [[18, 0], [-18, 0], [0, 18], [0, -18], [14, 14], [-14, 14]]) {
            const [nx, nz] = toWorld(su + du, sv + dv);
            if (survey(nx, nz) > 1.2) { nearLand = true; break; }
          }
          if (nearLand) pinnacleSites.push({ x, z, h, r1, r2, r3, su, sv });
        }
      }
    }
  }

  // 3) SPARSE, MONUMENTAL MOUNTAIN OUTCROPS (zone = 2: huge varied Serra faces, plenty of room for lush forest!).
  const mtnPlaced = [];
  for (let v = 180; v <= 460; v += 18) {
    for (let u = 40; u <= 760; u += 18) {
      const r1 = randomAt(u, v, 601);
      const r2 = randomAt(u, v, 602);
      const r3 = randomAt(u, v, 603);
      const r4 = randomAt(u, v, 604);
      const su = u + (r1 - 0.5) * 14;
      const sv = v + (r2 - 0.5) * 14;
      if (distToRiver(su, sv) < 7.0) continue;
      const [x, z] = toWorld(su, sv);
      const h = survey(x, z);
      const [, , sl] = gradAt(x, z, 3.0);
      // Only place monumental outcrops on dramatic steep slopes or high peaks — leave forest slopes GREEN!
      const steepFace = h > 26 && sl > 0.48 && r1 > 0.42;
      const highRidge = h > 72 && sl > 0.24 && r2 > 0.46;
      if (!steepFace && !highRidge) continue;
      // Enforce generous spacing so lush Atlantic Forest dominates between grand granite shields!
      const minGap = highRidge ? 30 : 38;
      if (mtnPlaced.some(p => Math.hypot(p.x - x, p.z - z) < minGap)) continue;
      mtnPlaced.push({ x, z });
      if (highRidge && r4 > 0.45) {
        const sc = 1.05 + 0.85 * r3;
        placeProudOnSlope('mountainSpire', x, z, sc * (0.95 + 0.45 * r1), sc * (1.0 + 0.5 * r2), sc * (0.85 + 0.3 * r3),
          1.2, sc * 3.2, 0.34, pickTint(r3), (r1 - 0.5) * 0.75, 2);
      } else {
        const sc = 1.15 + 1.05 * r2;
        placeProudOnSlope('mountainSlab', x, z, sc * (1.0 + 0.5 * r3), sc * (0.95 + 0.48 * r1), sc * (0.85 + 0.35 * r2),
          1.6, sc * 3.6, 0.42, pickTint(r2), (r3 - 0.5) * 0.65, 2);
      }
      // One subtle companion ridge crag nestled beside the monolith (not a pile of balls!).
      if (r3 > 0.48) {
        const sc2 = 1.6 + 1.5 * r4;
        const ox = x + (r1 - 0.5) * 14, oz = z + (r2 - 0.5) * 14;
        placeProudOnSlope('crag', ox, oz, sc2 * 1.2, sc2 * 0.9, sc2 * 1.05, 0.6, sc2 * 0.85, 0.32, pickTint(r4), (r2 - 0.5) * 1.2, 2);
      }
    }
  }

  // Up to 7 well-spaced coastal sea stacks / pinnacles.
  const chosenPinnacles = [];
  for (const s of pinnacleSites) {
    if (chosenPinnacles.length >= 7) break;
    if (chosenPinnacles.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 28)) continue;
    chosenPinnacles.push(s);
    const sc = 2.6 + 2.2 * s.r2;
    push('pinnacle', s.x, seaLevel - 1.8, s.z,
      sc, sc * (0.95 + 0.42 * s.r3), sc * (0.95 + 0.25 * s.r1),
      s.r1 * 6.283, (s.r2 - 0.5) * 0.08, (s.r3 - 0.5) * 0.08, pickTint(s.r1), 0);
    const ang = s.r2 * 6.283;
    const dist = sc * 2.2 + 2.8;
    const sc2 = 1.05 + 0.75 * s.r1;
    push('megaShelf', s.x + cos(ang) * dist, seaLevel - 0.85, s.z + sin(ang) * dist,
      sc2 * 1.15, sc2 * 1.05, sc2 * 1.1, ang + 0.8, 0.04, -0.05, pickTint(s.r2), 0);
  }

  // 4) Clean, monumental waterfall side cliffs (zone = 2, spaced wide so the cascade breathes!).
  for (let i = 4; i < riverRows.length - 4; i += 6) {
    const [u, v, nx, nz, h, r] = riverRows[i];
    const drop = riverRows[i - 3][4] - riverRows[i + 3][4];
    const steepFall = drop > 0.75;
    if (!steepFall) continue;
    const r1 = randomAt(i, 1, 531);
    const r2 = randomAt(i, 2, 532);
    for (const side of [-1, 1]) {
      const dist = r + 5.8 + 2.5 * r1;
      const bu = u + nx * side * dist;
      const bv = v + nz * side * dist;
      if (distToRiver(bu, bv) < 3.0) continue;
      const [wx, wz] = toWorld(bu, bv);
      const sc = 0.85 + 0.55 * r1;
      placeProudOnSlope(side > 0 ? 'mountainSlab' : 'mountainSpire', wx, wz,
        sc * 0.95, sc * 1.05, sc * 0.85, 1.0, sc * 2.8, 0.38, pickTint(r2), (r1 - 0.5) * 0.5, 2);
    }
  }

  const material = createRockMaterial(photos, seaLevel);
  const geometries = {
    mountainSlab: makeMountainSlabGeometry(),
    mountainSpire: makeMountainSpireGeometry(),
    megaButtress: makeMegaButtressGeometry(),
    megaBoulder: makeMegaBoulderGeometry(),
    megaShelf: makeMegaShelfGeometry(),
    shelf: makeShelfGeometry(),
    slab: makeSlabGeometry(),
    wedge: makeWedgeGeometry(),
    wall: makeWallGeometry(),
    boulderA: makeBoulderAGeometry(),
    boulderB: makeBoulderBGeometry(),
    pinnacle: makePinnacleGeometry(),
    crag: makeCragGeometry(),
  };

  const obj = new Object3D();
  const col = new Color();
  for (const [kind, items] of Object.entries(lists)) {
    if (!items.length) {
      geometries[kind].dispose();
      continue;
    }
    const geo = geometries[kind];
    const zones = new Float32Array(items.length);
    const mesh = new InstancedMesh(geo, material, items.length);
    mesh.name = 'Rochas_' + kind;
    mesh.castShadow = kind === 'pinnacle';
    mesh.receiveShadow = true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      obj.position.set(it.x, it.y, it.z);
      obj.rotation.set(it.pitch, it.yaw, it.roll, 'YXZ');
      obj.scale.set(it.sx, it.sy, it.sz);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, col.setHex(it.hexTint));
      zones[i] = it.zone;
    }
    geo.setAttribute('aRockZone', new InstancedBufferAttribute(zones, 1));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }

  let archSite = null;
  for (let v = 24; v <= 84; v += 4) {
    for (let u = 248; u <= 304; u += 4) {
      const [ax, az] = toWorld(u, v);
      const ah = survey(ax, az);
      if (ah < -0.8 && ah > -3.8) {
        const [landX, landZ] = toWorld(u + 16, v + 14);
        if (survey(landX, landZ) > 1.2) {
          archSite = { x: ax, z: az, u, v };
          break;
        }
      }
    }
    if (archSite) break;
  }
  if (archSite) {
    const archGeo = makeArchGeometry();
    const archMesh = new Mesh(archGeo, material);
    archMesh.name = 'Arco_Rochoso_Costeiro';
    // Pillars extend deeply down to y = -7.0, so seating at seaLevel anchors BOTH feet solidly into the seabed!
    archMesh.position.set(archSite.x, seaLevel, archSite.z);
    archMesh.rotation.y = Math.atan2(-F.x, -F.z) + 0.42;
    archMesh.scale.setScalar(1.0);
    archMesh.castShadow = true;
    archMesh.receiveShadow = true;
    root.add(archMesh);
  }

  root.dispose = () => {
    root.removeFromParent();
    for (const child of [...root.children]) {
      child.dispose?.();
      child.geometry?.dispose();
    }
    material.dispose();
  };
  return root;
}
