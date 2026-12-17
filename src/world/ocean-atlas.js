import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, RGBAFormat } from 'three';

function hash2(ix, iy, period, salt) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function periodicNoise(u, v, period, salt) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(ix, iy, period, salt);
  const n10 = hash2(ix + 1, iy, period, salt);
  const n01 = hash2(ix, iy + 1, period, salt);
  const n11 = hash2(ix + 1, iy + 1, period, salt);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u, v, basePeriod, salt) {
  return (
    periodicNoise(u, v, basePeriod, salt) * 0.52
    + periodicNoise(u, v, basePeriod * 2, salt + 17) * 0.28
    + periodicNoise(u, v, basePeriod * 4, salt + 43) * 0.14
    + periodicNoise(u, v, basePeriod * 8, salt + 89) * 0.06
  );
}

// Fast tileable Voronoi cell edge (f2 - f1) for reticulated ocean foam webs.
function periodicWorleyWeb(u, v, period, salt) {
  const x = u * period;
  const y = v * period;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let d1 = 9;
  let d2 = 9;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = cy + dy;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx;
      const px = nx + 0.12 + 0.76 * hash2(nx, ny, period, salt);
      const py = ny + 0.12 + 0.76 * hash2(nx, ny, period, salt + 37);
      const ddx = px - x;
      const ddy = py - y;
      const d2Cur = ddx * ddx + ddy * ddy;
      if (d2Cur < d1) {
        d2 = d1;
        d1 = d2Cur;
      } else if (d2Cur < d2) {
        d2 = d2Cur;
      }
    }
  }
  const edge = Math.sqrt(d2) - Math.sqrt(d1);
  // Crisp web filaments along cell boundaries (1 at border, 0 inside dark water holes)
  const web = 1.0 - Math.min(1.0, edge / 0.22);
  return web * web;
}

/**
 * Generates a tileable RGBA photographic seafoam & current atlas once at boot:
 * - R: dense aerated foam clusters (breaking wave lips, whitecap cores, prop boil)
 * - G: reticulated Voronoi/Worley webbed seafoam lace (trailing wave backs & swash)
 * - B: high-frequency micro-bubble froth (meniscus & dissolving foam edges)
 * - A: smooth domain-warped organic flow field (current color patches & breakup)
 */
export function createOceanAtlas(size = 512) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const o = (y * size + x) * 4;

      const warpX = periodicFbm(u, v, 5, 101) - 0.5;
      const warpY = periodicFbm(u, v, 5, 149) - 0.5;
      const wu = u + warpX * 0.13;
      const wv = v + warpY * 0.13;

      const webLarge = periodicWorleyWeb(wu, wv, 9, 211);
      const webFine = periodicWorleyWeb(u - warpY * 0.09, v + warpX * 0.09, 20, 277);
      const lacyWeb = Math.min(1.0, webLarge * 0.72 + webFine * 0.52);

      const cluster = periodicFbm(wu, wv, 8, 331);
      const microA = periodicNoise(wu, wv, 36, 389);
      const microB = periodicNoise(u, v, 72, 433);
      const microBubbles = Math.min(1.0, Math.max(0.0, microA * 0.58 + microB * 0.42));

      // Dense foam combines thick aerated patches with cellular web structure and bubble speckle
      const denseRaw = cluster * 0.58 + lacyWeb * 0.34 + microBubbles * 0.22 - 0.12;
      const denseFoam = Math.min(1.0, Math.max(0.0, denseRaw * 1.18));

      const organicField = Math.min(1.0, Math.max(0.0,
        periodicNoise(u + warpX * 0.08, v + warpY * 0.08, 4, 503) * 0.64
        + periodicNoise(u, v, 8, 557) * 0.36
      ));

      data[o] = Math.round(denseFoam * 255);
      data[o + 1] = Math.round(lacyWeb * 255);
      data[o + 2] = Math.round(microBubbles * 255);
      data[o + 3] = Math.round(organicField * 255);
    }
  }

  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Bakes a 256x256 bathymetry depth texture covering [-260, +260] m around Bonfim
 * so shallow sandbanks, coral reefs, and deep offshore basins drive realistic water colors.
 */
export function createBathymetryMap(bedHeightFn, size = 256, span = 520) {
  const data = new Uint8Array(size * size);
  const half = span * 0.5;
  for (let y = 0; y < size; y++) {
    const z = -half + ((y + 0.5) / size) * span;
    for (let x = 0; x < size; x++) {
      const wx = -half + ((x + 0.5) / size) * span;
      const depth = Math.max(0, -bedHeightFn(wx, z));
      data[y * size + x] = Math.min(255, Math.round(Math.min(1, depth / 36) * 255));
    }
  }
  const texture = new DataTexture(data, size, size, RedFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function periodicWorleyBowl(u, v, period, salt) {
  const x = u * period;
  const y = v * period;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let d1 = 9;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = cy + dy;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx;
      const px = nx + 0.18 + 0.64 * hash2(nx, ny, period, salt);
      const py = ny + 0.18 + 0.64 * hash2(nx, ny, period, salt + 41);
      const ddx = px - x;
      const ddy = py - y;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < d1) d1 = d2;
    }
  }
  const f = Math.min(1.0, Math.sqrt(d1) * 1.45);
  return f * f * (3 - 2 * f);
}

/**
 * Generates a tileable 256x256 RGBA dry-sand relief atlas once at boot:
 * - R/G: smooth 3D slope (dH/du, dH/dv) for sculpted dry beach dunes & hollows
 * - B: normalized sand mound/hollow height (0 = valley shadow, 1 = sunlit crest)
 * - A: silky fine quartz sand grain
 */
export function createSandAtlas(size = 256) {
  const heights = new Float32Array(size * size);
  const grains = new Float32Array(size * size);

  let minH = Infinity;
  let maxH = -Infinity;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const wx = periodicNoise(u, v, 3, 19) - 0.5;
      const wy = periodicNoise(u, v, 3, 53) - 0.5;
      const dune = periodicNoise(u + wx * 0.10, v + wy * 0.10, 4, 7) * 0.55
        + periodicNoise(u - wy * 0.06, v + wx * 0.06, 7, 23) * 0.28;
      const bowlA = periodicWorleyBowl(u + wx * 0.05, v + wy * 0.05, 5, 71);
      const bowlB = periodicWorleyBowl(u, v, 9, 109);
      const h = dune * 0.52 + bowlA * 0.34 + bowlB * 0.14;
      heights[i] = h;
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;

      grains[i] = periodicNoise(u, v, 48, 151) * 0.55 + periodicNoise(u, v, 96, 197) * 0.45;
    }
  }

  const span = Math.max(1e-4, maxH - minH);
  const slopes = new Float32Array(size * size * 2);
  let maxSlope = 1e-4;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const i = y * size + x;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * 0.5;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * 0.5;
      slopes[i * 2] = dx;
      slopes[i * 2 + 1] = dy;
      maxSlope = Math.max(maxSlope, Math.abs(dx), Math.abs(dy));
    }
  }
  const slopeGain = 110 / maxSlope;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    data[o] = Math.min(255, Math.max(0, Math.round(128 + slopes[i * 2] * slopeGain)));
    data[o + 1] = Math.min(255, Math.max(0, Math.round(128 + slopes[i * 2 + 1] * slopeGain)));
    data[o + 2] = Math.min(255, Math.max(0, Math.round(((heights[i] - minH) / span) * 255)));
    data[o + 3] = Math.min(255, Math.max(0, Math.round(grains[i] * 255)));
  }

  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
