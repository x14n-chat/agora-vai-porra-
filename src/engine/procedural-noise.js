import * as THREE from 'three';

// Ruído procedural determinístico (hash + value-noise tileável + fbm).
// Usado para gerar normal maps e para o chunk GLSL (água, grão de filme, partículas).

export function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smoothStep(t) {
  return t * t * (3 - 2 * t);
}

// Value noise periódico: period células inteiras cobrem [0,1) e emendam no tile.
export function valueNoise(x, y, period, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const u = smoothStep(xf);
  const v = smoothStep(yf);
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, { octaves = 4, period = 8, seed = 0, gain = 0.5 } = {}) {
  let amp = 1;
  let sum = 0;
  let norm = 0;
  let p = period;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * p, y * p, p, seed + i * 17) * amp;
    norm += amp;
    amp *= gain;
    p *= 2;
  }
  return sum / norm;
}

// Normal map tileável em espaço tangente (DataTexture RGBA).
// cells = número de células do ruído ao longo do tile; scaleX/scaleY (inteiros) esticam o padrão.
export function createNoiseNormalMap({
  size = 256,
  cells = 8,
  strength = 2,
  octaves = 4,
  seed = 0,
  gain = 0.5,
  scaleX = 1,
  scaleY = 1,
  anisotropy = 4
} = {}) {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * scaleY;
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = fbm((x / size) * scaleX, v, { octaves, period: cells, seed, gain });
    }
  }
  const at = (x, y) => heights[(((y % size) + size) % size) * size + (((x % size) + size) % size)];

  const data = new Uint8Array(size * size * 4);
  const slope = strength * (size / 128);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 0.5;
      let nx = -dx * slope;
      let ny = -dy * slope;
      const inv = 1 / Math.hypot(nx, ny, 1);
      nx *= inv;
      ny *= inv;
      const nz = inv;
      const i = (y * size + x) * 4;
      data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Chunk GLSL reutilizável (hash, value-noise e fbm 2D).
export const GLSL_NOISE = /* glsl */ `
float pnHash(vec2 p) {
  // Hash sem sin(): o hash clássico fract(sin(dot))*43758 perde precisão em
  // coordenadas grandes e cria faixas/linhas em GPUs D3D/ANGLE.
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float pnNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(pnHash(i), pnHash(i + vec2(1.0, 0.0)), f.x),
    mix(pnHash(i + vec2(0.0, 1.0)), pnHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float pnFbm(vec2 p) {
  float v = pnNoise(p) * 0.5;
  v += pnNoise(p * 2.03 + vec2(11.3, 7.1)) * 0.25;
  v += pnNoise(p * 4.11 + vec2(-3.7, 5.9)) * 0.15;
  v += pnNoise(p * 8.07 + vec2(2.2, -4.4)) * 0.10;
  return v;
}
`;
