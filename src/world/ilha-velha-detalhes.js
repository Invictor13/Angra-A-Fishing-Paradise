import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry,
  CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, PointLight, SphereGeometry,
  SRGBColorSpace, TubeGeometry, Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function prepGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv'].includes(attr)) g.deleteAttribute(attr);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const n = g.attributes.position.count;
    const uv = new Float32Array(n * 2);
    g.setAttribute('uv', new g.attributes.position.constructor(uv, 2));
  }
  return g;
}

function pushPart(arr, geo, matrix = null) {
  const g = prepGeo(geo);
  if (matrix) g.applyMatrix4(matrix);
  arr.push(g);
  geo.dispose();
}

// Reusable colonial tapered lantern cage matching the user's wrought-iron reference photo.
function addLanternHeadParts(ironParts, brassParts, glassParts, bulbParts, x, y, z) {
  const base = new Matrix4();
  // Bottom stem collar & tapered base pan
  pushPart(ironParts, new CylinderGeometry(0.036, 0.046, 0.14, 10), base.makeTranslation(x, y - 0.25, z));
  pushPart(ironParts, new CylinderGeometry(0.115, 0.068, 0.032, 4).rotateY(Math.PI / 4), base.makeTranslation(x, y - 0.17, z));
  // 4 slanted wrought-iron corner struts forming the iconic tapered lantern cage
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    const c = Math.cos(a), s = Math.sin(a);
    const p0 = new Vector3(x + c * 0.105, y - 0.16, z + s * 0.105);
    const p1 = new Vector3(x + c * 0.165, y + 0.16, z + s * 0.165);
    const curve = new CatmullRomCurve3([p0, p1]);
    pushPart(ironParts, new TubeGeometry(curve, 2, 0.013, 5, false));
    // Side clip tabs holding the glass panes (visible detail on the reference photo!)
    const mid = p0.clone().lerp(p1, 0.52);
    pushPart(ironParts, new BoxGeometry(0.028, 0.018, 0.028), base.makeTranslation(mid.x, mid.y, mid.z));
  }
  // Eave brim / wide horizontal square flange
  pushPart(ironParts, new BoxGeometry(0.32, 0.016, 0.32), base.makeTranslation(x, y + 0.165, z));
  // Upper sloped roof cap ribs + frame
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    const c = Math.cos(a), s = Math.sin(a);
    const p0 = new Vector3(x + c * 0.165, y + 0.17, z + s * 0.165);
    const p1 = new Vector3(x + c * 0.068, y + 0.31, z + s * 0.068);
    pushPart(ironParts, new TubeGeometry(new CatmullRomCurve3([p0, p1]), 2, 0.011, 5, false));
  }
  // Chimney neck & conical rain cap on top
  pushPart(ironParts, new CylinderGeometry(0.062, 0.068, 0.09, 10), base.makeTranslation(x, y + 0.34, z));
  pushPart(ironParts, new ConeGeometry(0.098, 0.085, 12), base.makeTranslation(x, y + 0.425, z));
  // Porcelain socket & warm filament bulb inside the translucent glass
  pushPart(brassParts, new CylinderGeometry(0.032, 0.038, 0.075, 10), base.makeTranslation(x, y - 0.115, z));
  pushPart(bulbParts, new SphereGeometry(0.052, 10, 8), base.makeTranslation(x, y - 0.035, z));
  // Translucent slightly-tinted beveled glass body (main chamber + upper cap chamber)
  pushPart(glassParts, new CylinderGeometry(0.150, 0.098, 0.31, 4, 1, true).rotateY(Math.PI / 4), base.makeTranslation(x, y + 0.0, z));
  pushPart(glassParts, new CylinderGeometry(0.058, 0.148, 0.135, 4, 1, true).rotateY(Math.PI / 4), base.makeTranslation(x, y + 0.238, z));
}

/**
 * Builds detailed colonial wrought-iron lamp posts (with curved arabesque scroll brackets,
 * tapered glass cages, porcelain sockets, internal bulbs & chimney caps), plus matching
 * pier-head and porch hanging lanterns — merged into just 4 draw calls!
 */
export function buildColonialLanterns(lampSpecs, pierLanterns, porchLanterns, heightFn, applyAerialFog) {
  const group = new Group();
  group.name = 'Lampioes coloniais';
  const ironParts = [], brassParts = [], glassParts = [], bulbParts = [];
  const tmp = new Matrix4();

  for (const [u, v, armSide] of lampSpecs) {
    const y0 = heightFn(u, v);
    const z = -v;
    const dir = armSide === 0 ? 1 : armSide;
    // Stepped octagonal wrought-iron pedestal & tapered cylindrical post
    pushPart(ironParts, new CylinderGeometry(0.145, 0.175, 0.24, 8), tmp.makeTranslation(u, y0 + 0.12, z));
    pushPart(ironParts, new CylinderGeometry(0.105, 0.140, 0.38, 8), tmp.makeTranslation(u, y0 + 0.42, z));
    pushPart(ironParts, new CylinderGeometry(0.068, 0.088, 0.10, 10), tmp.makeTranslation(u, y0 + 0.65, z));
    pushPart(ironParts, new CylinderGeometry(0.048, 0.064, 2.38, 10), tmp.makeTranslation(u, y0 + 1.88, z));
    // Decorative brass collar rings on the post
    pushPart(brassParts, new CylinderGeometry(0.072, 0.072, 0.04, 10), tmp.makeTranslation(u, y0 + 0.72, z));
    pushPart(brassParts, new CylinderGeometry(0.062, 0.062, 0.045, 10), tmp.makeTranslation(u, y0 + 3.04, z));
    // Ornate finial tip atop the pole
    pushPart(ironParts, new SphereGeometry(0.062, 8, 6), tmp.makeTranslation(u, y0 + 3.12, z));

    // Curved arabesque S-scroll bracket arm matching the reference photo!
    const armY = y0 + 2.74;
    const lx = u + dir * 0.54;
    const ly = armY + 0.40;
    const mainCurve = new CatmullRomCurve3([
      new Vector3(u, armY, z),
      new Vector3(u + dir * 0.20, armY + 0.02, z),
      new Vector3(u + dir * 0.34, armY - 0.12, z),
      new Vector3(u + dir * 0.52, armY - 0.06, z),
      new Vector3(u + dir * 0.59, armY + 0.10, z),
      new Vector3(lx, armY + 0.16, z),
    ]);
    pushPart(ironParts, new TubeGeometry(mainCurve, 14, 0.017, 6, false));
    // Upper inward spiral curl
    const curlUp = new CatmullRomCurve3([
      new Vector3(u + dir * 0.28, armY - 0.03, z),
      new Vector3(u + dir * 0.26, armY + 0.14, z),
      new Vector3(u + dir * 0.16, armY + 0.19, z),
      new Vector3(u + dir * 0.12, armY + 0.11, z),
    ]);
    pushPart(ironParts, new TubeGeometry(curlUp, 10, 0.013, 5, false));
    // Lower downward scroll curl
    const curlDn = new CatmullRomCurve3([
      new Vector3(u + dir * 0.02, armY - 0.06, z),
      new Vector3(u + dir * 0.18, armY - 0.14, z),
      new Vector3(u + dir * 0.24, armY - 0.28, z),
      new Vector3(u + dir * 0.16, armY - 0.32, z),
    ]);
    pushPart(ironParts, new TubeGeometry(curlDn, 10, 0.013, 5, false));
    // Vertical collar strap connecting the lantern base to the scroll peak
    const scrollLoop = new CatmullRomCurve3([
      new Vector3(lx, armY + 0.16, z),
      new Vector3(u + dir * 0.42, armY + 0.13, z),
      new Vector3(u + dir * 0.38, armY - 0.04, z),
      new Vector3(u + dir * 0.45, armY - 0.09, z),
    ]);
    pushPart(ironParts, new TubeGeometry(scrollLoop, 10, 0.012, 5, false));
    // Bracket collar plate clamped onto the post
    pushPart(ironParts, new BoxGeometry(0.11, 0.16, 0.09), tmp.makeTranslation(u + dir * 0.02, armY - 0.02, z));

    addLanternHeadParts(ironParts, brassParts, glassParts, bulbParts, lx, ly, z);
  }

  // Pier-head lamp posts (same wrought-iron post & detailed lantern head!)
  for (const [pu, py, pv] of pierLanterns) {
    const z = -pv;
    pushPart(ironParts, new CylinderGeometry(0.10, 0.13, 0.24, 8), tmp.makeTranslation(pu, py + 0.12, z));
    pushPart(ironParts, new CylinderGeometry(0.046, 0.062, 1.92, 10), tmp.makeTranslation(pu, py + 1.18, z));
    pushPart(brassParts, new CylinderGeometry(0.060, 0.060, 0.04, 10), tmp.makeTranslation(pu, py + 2.12, z));
    addLanternHeadParts(ironParts, brassParts, glassParts, bulbParts, pu, py + 2.44, z);
  }

  // Porch hanging lanterns (suspended by short wrought-iron chain/rod right beside doorways)
  for (const [hu, hy, hv] of porchLanterns) {
    const z = -hv;
    pushPart(ironParts, new CylinderGeometry(0.012, 0.012, 0.22, 6), tmp.makeTranslation(hu, hy + 0.36, z));
    addLanternHeadParts(ironParts, brassParts, glassParts, bulbParts, hu, hy, z);
  }

  const ironMat = new MeshStandardMaterial({ color: 0x26292e, roughness: 0.44, metalness: 0.78 });
  const brassMat = new MeshStandardMaterial({ color: 0xc9b896, roughness: 0.36, metalness: 0.42 });
  const glassMat = new MeshStandardMaterial({
    color: 0xe6f0ee, emissive: 0xffc970, emissiveIntensity: 0.08,
    roughness: 0.14, metalness: 0.08, transparent: true, opacity: 0.34,
    side: DoubleSide, depthWrite: false,
  });
  const bulbMat = new MeshStandardMaterial({
    color: 0xfff5dd, emissive: 0xffcf78, emissiveIntensity: 0.15,
    roughness: 0.25, metalness: 0.0,
  });
  applyAerialFog(ironMat, 'lantern-iron');
  applyAerialFog(brassMat, 'lantern-brass');
  applyAerialFog(glassMat, 'lantern-glass');
  applyAerialFog(bulbMat, 'lantern-bulb');

  const mkMesh = (parts, mat, name, shadow) => {
    if (!parts.length) return null;
    const g = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    const m = new Mesh(g, mat);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    group.add(m);
    return m;
  };
  mkMesh(ironParts, ironMat, 'Lampioes_ferro', true);
  mkMesh(brassParts, brassMat, 'Lampioes_detalhes', false);
  mkMesh(bulbParts, bulbMat, 'Lampioes_bulbos', false);
  mkMesh(glassParts, glassMat, 'Lampioes_vidros', false);

  return {
    group,
    setNight(night) {
      glassMat.emissiveIntensity = 0.06 + night * 1.45;
      bulbMat.emissiveIntensity = 0.12 + night * 3.8;
    },
    dispose() {
      for (const child of [...group.children]) {
        child.geometry?.dispose();
      }
      ironMat.dispose();
      brassMat.dispose();
      glassMat.dispose();
      bulbMat.dispose();
    },
  };
}

/**
 * Adds the village bakery (PADARIA DA VILA), rustic chicken coop (Galinheiro with chickens),
 * and 3 animated beach campfires (stones, crossed logs, embers, glowing flickering flames & seating logs).
 * All meshes sit inside `lightsGroup` / existing batches so `village.root.children.length` remains 14!
 */
export function addVillageLife(box, heightFn, lightsGroup, nightLights, applyAerialFog) {
  const timber = 0xd5a373, darkWood = 0x7d5638, white = 0xfff6da;
  const disposables = [];

  // 1) PADARIA DA VILA (open colonial bakery between houses 465 and 487 — totally clear 14.6m gap!).
  {
    const bu = 476, bv = 144.8, bw = 5.6, bd = 4.6, bh = 2.85;
    const base = Math.max(heightFn(bu, bv), heightFn(bu - 2, bv - 2), heightFn(bu + 2, bv + 2)) + 0.12;
    const foot = Math.min(heightFn(bu - 2, bv - 2.3), heightFn(bu + 2, bv - 2.3)) - 0.55;
    // Stone plinth & front entry step
    box('rock', bu, (base + foot) * 0.5, bv, bw + 0.3, base - foot, bd + 0.3, 0xd8cdb8);
    box('solid', bu, (base + foot) * 0.5, bv, bw + 0.3, base - foot, bd + 0.3, white);
    box('rock', bu, base - 0.12, bv - bd / 2 - 0.42, 2.2, 0.26, 0.72, 0xded3be);
    box('solid', bu, base - 0.12, bv - bd / 2 - 0.42, 2.2, 0.26, 0.72, white);
    // Warm cream plaster back & side walls (open inviting front counter!)
    box('plaster', bu, base + bh * 0.5, bv + bd / 2 - 0.12, bw, bh, 0.22, 0xf6ebd4);
    box('solid', bu, base + bh * 0.5, bv + bd / 2 - 0.12, bw, bh, 0.22, white);
    for (const side of [-1, 1]) {
      box('plaster', bu + side * (bw / 2 - 0.12), base + bh * 0.5, bv + 0.45, 0.22, bh, bd - 0.9, 0xf6ebd4);
      box('solid', bu + side * (bw / 2 - 0.12), base + bh * 0.5, bv + 0.45, 0.22, bh, bd - 0.9, white);
      box('wood', bu + side * (bw / 2 - 0.12), base + bh * 0.5, bv - bd / 2 + 0.12, 0.18, bh, 0.18, darkWood);
    }
    // Gable roof with clay tiles
    const pitch = 0.38, rise = (bw / 2) * Math.tan(pitch), half = bw / 2 + 0.52;
    for (const s of [-1, 1]) {
      box('tile', bu + s * half / 2, base + bh + rise + 0.08 - half / 2 * Math.tan(pitch), bv,
        half / Math.cos(pitch) + 0.08, 0.18, bd + 1.0, white, -s * pitch);
    }
    box('tile', bu, base + bh + rise + 0.18, bv, 0.22, 0.22, bd + 1.06, white);
    // Striped red & cream colonial awning over the front counter
    for (let i = 0; i < 9; i++) {
      box('paint', bu - 2.4 + i * 0.6, base + 2.38, bv - bd / 2 - 0.52,
        0.59, 0.07, 1.38, i % 2 ? 0xf7eed8 : 0xc04b36, 0, 0.28);
    }
    // Wooden bread counter with golden loaves & baguettes
    box('wood', bu + 0.55, base + 0.52, bv - bd / 2 + 0.42, 3.3, 0.98, 0.72, timber);
    box('solid', bu + 0.55, base + 0.52, bv - bd / 2 + 0.42, 3.3, 0.98, 0.72, white);
    box('wood', bu + 0.55, base + 1.04, bv - bd / 2 + 0.42, 3.46, 0.09, 0.86, 0xb88652);
    // Wicker baskets & golden loaves
    for (let i = 0; i < 4; i++) {
      const lx = bu - 0.55 + i * 0.72;
      box('wood', lx, base + 1.13, bv - bd / 2 + 0.42, 0.50, 0.10, 0.46, 0x9b6e3f);
      box('paint', lx - 0.10, base + 1.21, bv - bd / 2 + 0.40, 0.22, 0.13, 0.20, 0xd8923e);
      box('paint', lx + 0.11, base + 1.21, bv - bd / 2 + 0.44, 0.20, 0.12, 0.22, 0xc77d2c);
    }
    // Back shelf packed with golden breads
    for (const sy of [1.15, 1.85]) {
      box('wood', bu + 0.6, base + sy, bv + bd / 2 - 0.48, 3.2, 0.08, 0.46, timber);
      for (let j = 0; j < 7; j++) {
        box('paint', bu - 0.72 + j * 0.44, base + sy + 0.12, bv + bd / 2 - 0.48, 0.26, 0.15, 0.26, j % 2 ? 0xd9923d : 0xc07628);
      }
    }
    // Wood-fired clay brick dome oven on the left side with glowing embers & chimney!
    const ox = bu - 1.65, oz = bv + 0.55;
    box('rock', ox, base + 0.46, oz, 1.65, 0.92, 1.65, 0xb8a388);
    box('solid', ox, base + 0.46, oz, 1.65, 0.92, 1.65, white);
    box('plaster', ox, base + 1.32, oz, 1.55, 0.95, 1.55, 0xb95f42);
    box('plaster', ox, base + 1.86, oz, 1.15, 0.34, 1.15, 0xc97352);
    // Glowing oven mouth facing front!
    box('lamp', ox, base + 1.18, oz - 0.78, 0.62, 0.44, 0.10, 0xff8c32);
    // Oven brick chimney rising through the roof
    box('plaster', ox - 0.15, base + 3.05, oz + 0.25, 0.52, 2.5, 0.52, 0xad583c);
    box('rock', ox - 0.15, base + 4.35, oz + 0.25, 0.66, 0.12, 0.66, 0xe4d7c0);
    // Firewood stack tucked right beside the oven
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4 - r; c++) {
      box('wood', ox + (c - (3 - r) * 0.5) * 0.22, base + 0.11 + r * 0.17, oz - 0.55, 0.18, 0.16, 0.65, r % 2 ? 0x734f32 : 0x8f6642);
    }
    // Painted bakery sign inside lightsGroup
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 768; c.height = 104;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#5c2618'; ctx.fillRect(0, 0, 768, 104);
      ctx.strokeStyle = '#f5d996'; ctx.lineWidth = 4; ctx.strokeRect(6, 6, 756, 92);
      ctx.fillStyle = '#fff0c8'; ctx.font = 'bold 56px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('PADARIA DA VILA', 384, 72);
      const map = new CanvasTexture(c);
      map.colorSpace = SRGBColorSpace;
      const mat = new MeshBasicMaterial({ map });
      const sign = new Mesh(new PlaneGeometry(3.2, 0.44), mat);
      sign.position.set(bu, base + 2.86, -(bv - bd / 2 - 0.10));
      lightsGroup.add(sign);
      disposables.push(map, mat, sign.geometry);
    }
    // Warm light inside the bakery & oven at night
    const ovenLight = new PointLight(0xffa44a, 0, 14, 1.8);
    ovenLight.position.set(bu - 0.4, base + 1.9, -(bv - 0.3));
    ovenLight.visible = false;
    lightsGroup.add(ovenLight);
    nightLights.push(ovenLight);
  }

  // 2) GALINHEIRO CAIÇARA (rustic fenced chicken coop + raised roost house + 7 chickens!)
  {
    const cu = 498.5, cv = 144.2, cw = 4.6, cd = 3.8;
    const cy = heightFn(cu, cv);
    // Dirt base pad slightly raised & framed by wooden fence posts
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
      const pu = cu + sx * cw * 0.5, pv = cv + sz * cd * 0.5;
      const py = heightFn(pu, pv);
      box('wood', pu, py + 0.58, pv, 0.13, 1.25, 0.13, darkWood);
    }
    for (const sz of [-0.33, 0.33]) {
      for (const sx of [-1, 1]) {
        const pu = cu + sx * cw * 0.5, pv = cv + sz * cd * 0.5;
        const py = heightFn(pu, pv);
        box('wood', pu, py + 0.58, pv, 0.11, 1.20, 0.11, darkWood);
      }
    }
    // Horizontal rustic fence rails (bottom, mid, top) + light wire crossbars
    for (const rh of [0.22, 0.62, 1.05]) {
      for (const sz of [-1, 1]) box('wood', cu, cy + rh, cv + sz * cd * 0.5, cw, 0.06, 0.06, timber);
      for (const sx of [-1, 1]) box('wood', cu + sx * cw * 0.5, cy + rh, cv, 0.06, 0.06, cd, timber);
    }
    // Thin vertical chicken-wire slats for visual fence texture
    for (let i = -8; i <= 8; i++) {
      box('paint', cu + i * 0.26, cy + 0.62, cv - cd * 0.5, 0.018, 0.92, 0.018, 0x5c5548);
      box('paint', cu + i * 0.26, cy + 0.62, cv + cd * 0.5, 0.018, 0.92, 0.018, 0x5c5548);
    }
    // Raised wooden roost coop house inside the back-left corner
    const hu = cu - 1.15, hv = cv + 0.92, hb = heightFn(hu, hv) + 0.52;
    for (const sx of [-0.72, 0.72]) for (const sz of [-0.58, 0.58]) {
      box('wood', hu + sx, hb - 0.28, hv + sz, 0.12, 0.66, 0.12, darkWood);
    }
    box('wood', hu, hb + 0.58, hv, 1.65, 1.15, 1.38, 0xc99c6d);
    box('solid', hu, hb + 0.58, hv, 1.65, 1.15, 1.38, white);
    box('paint', hu, hb + 0.42, hv - 0.71, 0.52, 0.56, 0.06, 0x3b281c); // dark doorway
    // Sloped clay-tile roof on the roost house
    box('tile', hu, hb + 1.24, hv, 1.98, 0.12, 1.72, white, 0, 0.22);
    // Wooden ramp with cleats descending cleanly to the yard
    box('wood', hu, hb - 0.24, hv - 1.12, 0.42, 0.06, 1.05, timber, 0, -0.52);
    for (let c = 0; c < 4; c++) {
      box('wood', hu, hb - 0.06 - c * 0.12, hv - 0.85 - c * 0.22, 0.44, 0.03, 0.04, darkWood);
    }
    // Feed trough with yellow corn + round water pan
    box('wood', cu + 1.05, cy + 0.12, cv - 0.65, 0.95, 0.14, 0.34, darkWood);
    box('paint', cu + 1.05, cy + 0.19, cv - 0.65, 0.86, 0.05, 0.26, 0xe8b93a);
    box('paint', cu + 1.25, cy + 0.08, cv + 0.55, 0.46, 0.12, 0.46, 0x8d9aa0);
    // 7 cute 3D chickens pecking around the coop yard!
    const chickSpecs = [
      [cu + 0.35, cv - 0.55, 0.4, 0xf7f2e6],
      [cu + 1.15, cv - 0.15, -1.2, 0xb66034],
      [cu + 0.75, cv + 0.75, 2.1, 0xf2ece0],
      [cu - 0.35, cv - 0.95, 0.9, 0x8f6b47],
      [cu + 1.65, cv - 0.95, -2.5, 0xf7f2e6],
      [cu + 0.15, cv + 0.25, 1.6, 0xc97342],
      [hu + 0.1,  hv - 0.95, 3.1, 0xf7f2e6], // walking down the ramp!
    ];
    for (let i = 0; i < chickSpecs.length; i++) {
      const [x, z, yaw, bodyHex] = chickSpecs[i];
      const y = i === 6 ? hb - 0.14 : heightFn(x, z);
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      box('paint', x, y + 0.20, z, 0.22, 0.20, 0.32, bodyHex, 0, 0, yaw); // plump body
      box('paint', x + fx * 0.14, y + 0.32, z + fz * 0.14, 0.12, 0.14, 0.13, bodyHex, 0, 0, yaw); // head
      box('paint', x + fx * 0.23, y + 0.31, z + fz * 0.23, 0.05, 0.04, 0.08, 0xf0a828, 0, 0, yaw); // beak
      box('paint', x + fx * 0.14, y + 0.42, z + fz * 0.14, 0.04, 0.07, 0.10, 0xd43528, 0, 0, yaw); // red comb
      box('paint', x - fx * 0.17, y + 0.27, z - fz * 0.17, 0.09, 0.13, 0.08, bodyHex, 0, -0.4, yaw); // tail
      box('paint', x, y + 0.07, z, 0.10, 0.14, 0.04, 0xd48e22, 0, 0, yaw); // legs
    }
  }

  // 3) 3 animated beach campfires on dry flat sand near the canoes & docks!
  const campfireSites = [
    [397, 79],
    [462, 112],
    [524, 131],
  ];
  const flames = [];
  const fireLights = [];
  const flameOuterMat = new MeshBasicMaterial({ color: 0xff7b22, transparent: true, opacity: 0.90, side: DoubleSide });
  const flameInnerMat = new MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: 0.95, side: DoubleSide });
  disposables.push(flameOuterMat, flameInnerMat);

  for (const [fu, fv] of campfireSites) {
    const fy = Math.max(0.32, heightFn(fu, fv));
    // Circle of 10 charred granite stones
    for (let k = 0; k < 10; k++) {
      const a = k * (Math.PI * 2 / 10);
      const sx = fu + Math.cos(a) * 0.56, sz = fv + Math.sin(a) * 0.56;
      const sy = heightFn(sx, sz);
      box('rock', sx, sy + 0.09, sz, 0.24, 0.20, 0.22, k % 2 ? 0x5c5750 : 0x48443e, 0, 0, a);
    }
    // Dark ash bed + glowing hot ember mound
    box('paint', fu, fy + 0.03, fv, 0.82, 0.06, 0.82, 0x262320);
    box('lamp', fu, fy + 0.07, fv, 0.50, 0.08, 0.50, 0xff5a18);
    // 5 crossed driftwood logs stacked in a teepee cone
    for (let k = 0; k < 5; k++) {
      const a = k * (Math.PI * 2 / 5) + 0.3;
      box('wood', fu + Math.cos(a) * 0.19, fy + 0.24, fv + Math.sin(a) * 0.19, 0.11, 0.62, 0.11, k % 2 ? 0x5b3b24 : 0x442d1c, 0.52 * Math.sin(a), -0.52 * Math.cos(a));
    }
    // 2 rustic log seats around each beach fire
    for (const [ang, len] of [[0.6, 1.45], [3.5, 1.25]]) {
      const lx = fu + Math.cos(ang) * 1.55, lz = fv + Math.sin(ang) * 1.55;
      const ly = heightFn(lx, lz);
      box('wood', lx, ly + 0.18, lz, len, 0.34, 0.34, 0x7d5738, 0, 0, -ang + Math.PI / 2);
      box('solid', lx, ly + 0.18, lz, len, 0.34, 0.34, white, 0, 0, -ang + Math.PI / 2);
    }
    // Animated flame tongues (outside & inner yellow core) inside lightsGroup
    const fg = new Group();
    fg.position.set(fu, fy + 0.16, -fv);
    for (let t = 0; t < 3; t++) {
      const outer = new Mesh(new ConeGeometry(0.24 - t * 0.04, 0.72 + t * 0.14, 6), flameOuterMat);
      outer.position.set((t - 1) * 0.10, 0.34 + t * 0.05, (t % 2 - 0.5) * 0.09);
      outer.rotation.z = (t - 1) * 0.14;
      fg.add(outer);
      disposables.push(outer.geometry);
    }
    const inner = new Mesh(new ConeGeometry(0.14, 0.48, 6), flameInnerMat);
    inner.position.y = 0.24;
    fg.add(inner);
    disposables.push(inner.geometry);
    lightsGroup.add(fg);
    flames.push({ fg, phase: fu * 0.37 });

    const fireLight = new PointLight(0xff8a30, 0, 16, 1.6);
    fireLight.position.set(fu, fy + 0.95, -fv);
    fireLight.visible = false;
    lightsGroup.add(fireLight);
    fireLights.push({ light: fireLight, phase: fu * 0.53 });
  }

  return {
    update(time, visible, night, range) {
      const showFlame = visible && range < 220;
      for (const { fg, phase } of flames) {
        fg.visible = showFlame;
        if (!showFlame) continue;
        const flick = 0.88 + 0.18 * Math.sin(time * 9.5 + phase) + 0.10 * Math.sin(time * 17.3 + phase * 1.9);
        fg.scale.set(0.94 + 0.08 * Math.sin(time * 11.1 + phase), flick, 0.94 + 0.08 * Math.cos(time * 8.7 + phase));
        fg.rotation.y = Math.sin(time * 4.2 + phase) * 0.22;
      }
      const showLight = visible && range < 210;
      for (const { light, phase } of fireLights) {
        light.visible = showLight;
        if (showLight) {
          const base = 4.5 + night * 24.0;
          light.intensity = base * (0.86 + 0.18 * Math.sin(time * 10.4 + phase) + 0.08 * Math.cos(time * 18.2 + phase));
        }
      }
    },
    dispose() {
      for (const d of disposables) d.dispose?.();
    },
  };
}
