import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';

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

/**
 * Generates a tileable 256x256 RGBA ocean atlas once at boot:
 * - R/G: isotropic domain-warped water micro-normals (zero periodic stripes)
 * - B: domain-warped organic seafoam threads & aerated fBm froth (zero spots)
 * - A: soft wind/froth fBm density
 */
export function createOceanAtlas(size = 256) {
  const heights = new Float32Array(size * size);
  const foam = new Float32Array(size * size);
  const wind = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;

      // Isotropic multi-octave water heightfield warped organically -> natural ocean chop with zero tiling stripes
      const wx = periodicFbm(u, v, 4, 11) - 0.5;
      const wy = periodicFbm(u, v, 4, 29) - 0.5;
      const h = (
        periodicNoise(u + wx * 0.08, v + wy * 0.08, 8, 5) * 0.48
        + periodicNoise(u - wy * 0.05, v + wx * 0.05, 16, 13) * 0.30
        + periodicNoise(u + wx * 0.03, v - wy * 0.03, 32, 37) * 0.15
        + periodicNoise(u, v, 64, 61) * 0.07
      );
      heights[i] = h;

      // Domain-warped organic filamentary foam web (wispy threads & aerated clouds, never polygonal tiles)
      const warpA = periodicFbm(u, v, 6, 101) - 0.5;
      const warpB = periodicFbm(u, v, 6, 137) - 0.5;
      const fBase = periodicFbm(u + warpA * 0.12, v + warpB * 0.12, 8, 173);
      const threadA = 1.0 - Math.min(1.0, Math.abs(fBase - 0.5) * 4.2);
      const threadB = 1.0 - Math.min(1.0, Math.abs(periodicFbm(u - warpB * 0.09, v + warpA * 0.09, 16, 211) - 0.48) * 4.8);
      const microBubbles = periodicNoise(u, v, 64, 251);
      foam[i] = Math.min(1.0, Math.max(0.0, threadA * 0.56 + threadB * 0.38 + fBase * 0.24 * microBubbles));

      wind[i] = Math.min(1.0, Math.max(0.0,
        periodicFbm(u + warpA * 0.06, v + warpB * 0.06, 4, 307) * 0.72 + microBubbles * 0.28));
    }
  }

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
  const slopeGain = 108 / maxSlope;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    data[o] = Math.min(255, Math.max(0, Math.round(128 + slopes[i * 2] * slopeGain)));
    data[o + 1] = Math.min(255, Math.max(0, Math.round(128 + slopes[i * 2 + 1] * slopeGain)));
    data[o + 2] = Math.min(255, Math.max(0, Math.round(foam[i] * 255)));
    data[o + 3] = Math.min(255, Math.max(0, Math.round(wind[i] * 255)));
  }

  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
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
  // Smooth concave sand basin / footprint-like soft scoop (0 at bottom, 1 at rim)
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
