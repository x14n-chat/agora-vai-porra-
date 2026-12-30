import * as THREE from 'three';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates a true seamless tangent-space RGB normal map from a grayscale height canvas using a 3x3 Sobel filter.
 */
export function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength = 2.6,
  repeatX = 1,
  repeatY = 1,
  maxAniso = 4,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hctx = heightCanvas.getContext('2d')!;
  const src = hctx.getImageData(0, 0, w, h).data;

  const nc = document.createElement('canvas');
  nc.width = w;
  nc.height = h;
  const nctx = nc.getContext('2d')!;
  const out = nctx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dX;
      const ny = dY;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  nctx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(nc);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * 1024x1024 organic weathered courtyard flagstone/cobblestone PBR set
 * with true Sobel tangent-space normalMap, moss crevices, cracks, and matte roughnessMap.
 */
export function createStoneFloorTexture(
  baseColorHex: number,
  accentHex: number,
  maxAniso = 4,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const [c, ctx] = makeCanvas(size);
  const [bc, bctx] = makeCanvas(size);
  const [rc, rctx] = makeCanvas(size);

  const base = new THREE.Color(baseColorHex);
  const acc = new THREE.Color(accentHex);

  // Damp recessed mortar bed with natural moss hints
  const mortar = base.clone().multiplyScalar(0.42);
  ctx.fillStyle = `#${mortar.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#242424';
  bctx.fillRect(0, 0, size, size);
  // Rough matte mortar (244 -> ~0.96 roughness)
  rctx.fillStyle = '#f4f4f4';
  rctx.fillRect(0, 0, size, size);

  // Soft mossy patches bleeding across mortar seams before laying stones
  const mossBase = new THREE.Color(0x3a4732).lerp(base, 0.3);
  for (let i = 0; i < 120; i++) {
    const mx = hash2(i, 4.7) * size;
    const my = hash2(i, 9.2) * size;
    const mr = 24 + hash2(i, 13.8) * 62;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const gx = mx + ox * size;
        const gy = my + oy * size;
        if (gx < -mr || gx > size + mr || gy < -mr || gy > size + mr) continue;
        const mg = ctx.createRadialGradient(gx, gy, 2, gx, gy, mr);
        mg.addColorStop(0, `rgba(${Math.round(mossBase.r * 255)},${Math.round(mossBase.g * 255)},${Math.round(mossBase.b * 255)},0.48)`);
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(gx, gy, mr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Seamless Voronoi-like rounded flagstones
  const cells = 8;
  const cellW = size / cells;
  const seeds: Array<{ x: number; y: number; r: number; shade: number; moss: number; crackSeed: number }> = [];
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const ox = (hash2(cx + 1, cy + 1) - 0.5) * 0.52;
      const oy = (hash2(cx + 17, cy + 31) - 0.5) * 0.52;
      seeds.push({
        x: (cx + 0.5 + ox) * cellW,
        y: (cy + 0.5 + oy) * cellW,
        r: cellW * (0.45 + hash2(cx * 3, cy * 5) * 0.13),
        shade: 0.78 + hash2(cx + 41, cy + 7) * 0.34,
        moss: hash2(cx + 9, cy + 53),
        crackSeed: hash2(cx * 11, cy * 13),
      });
    }
  }

  for (const s of seeds) {
    const sides = 7 + Math.floor(hash2(s.x, s.y) * 5);
    const verts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const jr = s.r * (0.85 + hash2(i * 13 + s.x, s.y) * 0.25);
      verts.push({ x: Math.cos(a) * jr, y: Math.sin(a) * jr });
    }

    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const px = s.x + ox * size;
        const py = s.y + oy * size;
        if (px < -cellW * 1.2 || px > size + cellW * 1.2 || py < -cellW * 1.2 || py > size + cellW * 1.2) continue;

        const drawPoly = (tctx: CanvasRenderingContext2D, radScale: number) => {
          tctx.beginPath();
          for (let i = 0; i < verts.length; i++) {
            const vx = px + verts[i].x * radScale;
            const vy = py + verts[i].y * radScale;
            if (i === 0) tctx.moveTo(vx, vy);
            else tctx.lineTo(vx, vy);
          }
          tctx.closePath();
        };

        const stoneCol = base.clone().multiplyScalar(s.shade);
        if (s.moss > 0.68) {
          stoneCol.lerp(new THREE.Color(0x47543e), 0.22);
        } else if (s.moss < 0.18) {
          stoneCol.lerp(acc.clone().multiplyScalar(0.58), 0.12);
        }

        // Layered beveled stone face for authentic chipped masonry edge shading
        drawPoly(ctx, 0.94);
        ctx.fillStyle = `#${stoneCol.clone().multiplyScalar(0.76).getHexString()}`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.44)';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Inner raised stone crown
        drawPoly(ctx, 0.87);
        const sg = ctx.createRadialGradient(px - s.r * 0.18, py - s.r * 0.22, 4, px, py, s.r * 0.95);
        sg.addColorStop(0, `#${stoneCol.clone().multiplyScalar(1.06).getHexString()}`);
        sg.addColorStop(1, `#${stoneCol.clone().multiplyScalar(0.88).getHexString()}`);
        ctx.fillStyle = sg;
        ctx.fill();

        // Micro rim bevel highlight (very subtle weathered limestone edge)
        drawPoly(ctx, 0.85);
        ctx.strokeStyle = 'rgba(255,246,232,0.08)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Height map beveled profile for Sobel normalMap
        drawPoly(bctx, 0.94);
        bctx.fillStyle = '#5c5c5c';
        bctx.fill();
        drawPoly(bctx, 0.89);
        const bVal = Math.round(145 + s.shade * 60);
        bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        bctx.fill();
        drawPoly(bctx, 0.8);
        const bTop = Math.min(245, Math.round(170 + s.shade * 60));
        bctx.fillStyle = `rgb(${bTop},${bTop},${bTop})`;
        bctx.fill();

        // Natural matte roughness variation (worn crown slightly smoother ~0.85, edges very rough ~0.96)
        drawPoly(rctx, 0.94);
        rctx.fillStyle = 'rgb(242,242,242)';
        rctx.fill();
        drawPoly(rctx, 0.84);
        const rVal = Math.round(214 + (1 - s.shade * 0.42) * 32);
        rctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
        rctx.fill();

        // Occasional chipped fracture crack bisecting stone
        if (s.crackSeed > 0.62) {
          const ca = s.crackSeed * Math.PI * 2;
          const x1 = px + Math.cos(ca) * s.r * 0.72;
          const y1 = py + Math.sin(ca) * s.r * 0.72;
          const mx = px + (hash2(s.x, 7.3) - 0.5) * s.r * 0.35;
          const my = py + (hash2(s.y, 2.1) - 0.5) * s.r * 0.35;
          const x2 = px - Math.cos(ca + 0.35) * s.r * 0.65;
          const y2 = py - Math.sin(ca + 0.35) * s.r * 0.65;

          [ctx, bctx].forEach((tctx, idx) => {
            tctx.strokeStyle = idx === 0 ? 'rgba(14,12,10,0.42)' : '#1c1c1c';
            tctx.lineWidth = idx === 0 ? 2.6 : 4;
            tctx.beginPath();
            tctx.moveTo(x1, y1);
            tctx.lineTo(mx, my);
            tctx.lineTo(x2, y2);
            tctx.stroke();
          });
        }
      }
    }
  }

  // Fine mineral pitting, quartz flecks & dust mottling across entire 1024px surface
  for (let i = 0; i < 11000; i++) {
    const rx = hash2(i, 3.1) * size;
    const ry = hash2(i, 9.7) * size;
    const r = 0.9 + hash2(i, 17.3) * 3.4;
    const dark = i % 3 !== 0;
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.065)' : 'rgba(255,248,236,0.048)';
    ctx.beginPath();
    ctx.arc(rx, ry, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    bctx.fillStyle = dark ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.08)';
    bctx.fillRect(rx, ry, r * 0.85, r * 0.85);
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  };

  const map = setup(c, true);
  const bumpMap = setup(bc, false);
  const roughnessMap = setup(rc, false);
  const normalMap = heightCanvasToNormalTexture(bc, 2.8, 8, 8, maxAniso);

  return { map, bumpMap, normalMap, roughnessMap };
}

/**
 * Weathered carved limestone / granite PBR set for columns, arches, statues, and curved walls
 * with Sobel tangent-space normalMap and damp-base matte roughnessMap.
 */
export function createOrganicStoneTexture(
  baseColorHex: number,
  maxAniso = 4,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const [bc, bctx] = makeCanvas(size);
  const [rc, rctx] = makeCanvas(size);
  const base = new THREE.Color(baseColorHex);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#ebebeb';
  rctx.fillRect(0, 0, size, size);

  // Horizontal dressed stone ashlar courses & sedimentary bands
  for (let y = 0; y < size; y += 3) {
    const n = Math.sin(y * 0.048) * 0.5 + Math.sin(y * 0.14) * 0.3 + hash2(y, 1.3) * 0.2;
    const col = base.clone().multiplyScalar(0.82 + n * 0.24);
    ctx.fillStyle = `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},0.48)`;
    ctx.fillRect(0, y, size, 4);
    const bv = Math.round(112 + n * 52);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, size, 3);
  }

  // Subtle carved ashlar seam lines (staggered masonry courses)
  const rows = 6;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = Math.round(r * rowH);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, size, 2);
    bctx.fillStyle = '#383838';
    bctx.fillRect(0, y, size, 4);
    const cols = 3;
    const colW = size / cols;
    const xOff = (r % 2) * (colW * 0.5);
    for (let cl = 0; cl < cols; cl++) {
      const x = Math.round((cl * colW + xOff) % size);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, y, 2, rowH);
      bctx.fillStyle = '#404040';
      bctx.fillRect(x, y, 3, rowH);
    }
  }

  // Vertical rain streaks & damp moss staining rising from ground contact
  for (let i = 0; i < 48; i++) {
    const x = hash2(i, 7.7) * size;
    const w = 6 + hash2(i, 2.3) * 22;
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, 'rgba(0,0,0,0.2)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.03)');
    g.addColorStop(1, 'rgba(48,62,42,0.3)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, size);

    const rg = rctx.createLinearGradient(0, 0, 0, size);
    rg.addColorStop(0, 'rgba(240,240,240,0.6)');
    rg.addColorStop(1, 'rgba(218,218,218,0.8)');
    rctx.fillStyle = rg;
    rctx.fillRect(x, 0, w, size);
  }

  // Chisel pitting & porous mineral noise
  for (let i = 0; i < 4800; i++) {
    const x = hash2(i, 5.1) * size;
    const y = hash2(i, 12.9) * size;
    const r = 1 + hash2(i, 29.7) * 2.6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,248,236,0.055)';
    ctx.fillRect(x, y, r, r);
    bctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.12)';
    bctx.fillRect(x, y, r, r);
  }

  const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };

  const map = wrap(c, true);
  const bumpMap = wrap(bc, false);
  const roughnessMap = wrap(rc, false);
  const normalMap = heightCanvasToNormalTexture(bc, 2.2, 2, 2, maxAniso);

  return { map, bumpMap, normalMap, roughnessMap };
}

/**
 * Matte earthen moss/ash terrain texture for rolling hills outside the arena wall.
 */
export function createSoilTexture(
  baseColorHex: number,
  maxAniso = 4,
): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const base = new THREE.Color(baseColorHex).multiplyScalar(0.84);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2800; i++) {
    const x = hash2(i, 4.4) * size;
    const y = hash2(i, 8.8) * size;
    const r = 2 + hash2(i, 11.1) * 7.5;
    const m =
      i % 4 === 0
        ? base.clone().lerp(new THREE.Color(0x43513a), 0.36)
        : base.clone().multiplyScalar(0.84 + hash2(i, 1.9) * 0.3);
    ctx.fillStyle = `rgba(${Math.round(m.r * 255)},${Math.round(m.g * 255)},${Math.round(m.b * 255)},0.38)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Subtle matte chiseled stone compass medallion for courtyard center (NOT glowing neon!).
 */
export function createRuneCircleTexture(accentHex: number, maxAniso = 4): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const stoneLight = new THREE.Color(accentHex).lerp(new THREE.Color(0xc4b8a6), 0.72);
  const rgb = `${Math.round(stoneLight.r * 255)},${Math.round(stoneLight.g * 255)},${Math.round(stoneLight.b * 255)}`;

  ctx.clearRect(0, 0, size, size);

  [236, 214, 152, 74].forEach((r, idx) => {
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = idx === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(${rgb},${idx % 2 === 0 ? 0.36 : 0.22})`;
    ctx.lineWidth = idx === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
    ctx.stroke();
  });

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.24)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74);
    ctx.lineTo(cx + Math.cos(a) * 236, cy + Math.sin(a) * 236);
    ctx.stroke();
  }

  ctx.strokeStyle = `rgba(${rgb},0.28)`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a1 = (i / 8) * Math.PI * 2;
    const a2 = ((i + 3) / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a1) * 152, cy + Math.sin(a1) * 152);
    ctx.lineTo(cx + Math.cos(a2) * 152, cy + Math.sin(a2) * 152);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.58)');
  g.addColorStop(0.58, 'rgba(0,0,0,0.24)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const [c, ctx] = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(235,226,210,0.85)');
  g.addColorStop(0.45, 'rgba(200,190,175,0.32)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMetalTexture(baseHex: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const col = new THREE.Color(baseHex);
  ctx.fillStyle = `#${col.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    const a = 0.03 + Math.random() * 0.05;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.4})`;
    ctx.fillRect(0, y, size, 1 + Math.random());
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyGradientTexture(topHex: number, horizonHex: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512);
  const top = new THREE.Color(topHex);
  const hor = new THREE.Color(horizonHex);
  const mid = top.clone().lerp(hor, 0.52);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, `#${top.getHexString()}`);
  g.addColorStop(0.32, `#${mid.getHexString()}`);
  g.addColorStop(0.54, `#${hor.getHexString()}`);
  g.addColorStop(0.68, `#${hor.clone().multiplyScalar(0.72).getHexString()}`);
  g.addColorStop(1, `#${top.clone().multiplyScalar(0.45).getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Radial battle-worn ash/grime vignette + mossy outer edge tint laid subtly over the courtyard floor.
 */
export function createArenaGrimeTexture(accentHex: number, maxAniso = 4): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  const innerGrad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.36);
  innerGrad.addColorStop(0, 'rgba(24,20,18,0.36)');
  innerGrad.addColorStop(0.55, 'rgba(34,29,25,0.18)');
  innerGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = innerGrad;
  ctx.fillRect(0, 0, size, size);

  const mossTint = new THREE.Color(0x3a4a33).lerp(new THREE.Color(accentHex), 0.14);
  const mr = Math.round(mossTint.r * 255);
  const mg = Math.round(mossTint.g * 255);
  const mb = Math.round(mossTint.b * 255);
  const edgeGrad = ctx.createRadialGradient(cx, cy, size * 0.33, cx, cy, size * 0.5);
  edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(0.58, `rgba(${mr},${mg},${mb},0.26)`);
  edgeGrad.addColorStop(1, `rgba(${Math.round(mr * 0.52)},${Math.round(mg * 0.52)},${Math.round(mb * 0.52)},0.52)`);
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 48; i++) {
    const a = hash2(i, 3.7) * Math.PI * 2;
    const dist = 28 + hash2(i, 8.2) * 148;
    const len = 10 + hash2(i, 14.5) * 32;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(210,198,182,0.08)' : 'rgba(12,10,9,0.24)';
    ctx.lineWidth = 1.2 + hash2(i, 19.1) * 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, dist, a, a + len / dist);
    ctx.stroke();
  }
  for (let i = 0; i < 110; i++) {
    const a = hash2(i, 21.4) * Math.PI * 2;
    const dist = hash2(i, 5.9) * 240;
    const rx = Math.cos(a) * dist;
    const ry = Math.sin(a) * dist;
    const rad = 5 + hash2(i, 12.1) * 20;
    const bg = ctx.createRadialGradient(rx, ry, 1, rx, ry, rad);
    bg.addColorStop(0, i % 4 === 0 ? `rgba(${mr},${mg},${mb},0.2)` : 'rgba(20,17,15,0.18)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Tattered weathered heraldic battle banner cloth (matte woven linen + frayed bottom alpha).
 */
export function createBannerTexture(accentHex: number, maxAniso = 4): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const base = new THREE.Color(accentHex).lerp(new THREE.Color(0x4b332d), 0.52);
  const trim = new THREE.Color(0xb8a382).lerp(base, 0.35);

  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h * 0.78);
  const notches = 9;
  for (let i = notches; i >= 0; i--) {
    const nx = (i / notches) * w;
    const tear = i % 2 === 0 ? h * (0.94 + hash2(i, 4.1) * 0.05) : h * (0.72 + hash2(i, 9.3) * 0.12);
    ctx.lineTo(nx, tear);
  }
  ctx.closePath();
  ctx.clip();

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `#${base.clone().multiplyScalar(1.08).getHexString()}`);
  g.addColorStop(0.65, `#${base.getHexString()}`);
  g.addColorStop(1, `#${base.clone().multiplyScalar(0.46).getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,245,230,0.04)';
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 3) {
    ctx.fillStyle = x % 6 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,245,230,0.03)';
    ctx.fillRect(x, 0, 1, h);
  }

  ctx.fillStyle = `rgba(${Math.round(trim.r * 255)},${Math.round(trim.g * 255)},${Math.round(trim.b * 255)},0.58)`;
  ctx.fillRect(16, 0, 9, h);
  ctx.fillRect(w - 25, 0, 9, h);
  ctx.fillRect(0, 22, w, 8);

  ctx.strokeStyle = `rgba(${Math.round(trim.r * 255)},${Math.round(trim.g * 255)},${Math.round(trim.b * 255)},0.72)`;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(w / 2, 118);
  ctx.lineTo(w / 2 + 48, 210);
  ctx.lineTo(w / 2, 302);
  ctx.lineTo(w / 2 - 48, 210);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = `rgba(${Math.round(trim.r * 255)},${Math.round(trim.g * 255)},${Math.round(trim.b * 255)},0.48)`;
  ctx.beginPath();
  ctx.moveTo(w / 2, 134);
  ctx.lineTo(w / 2 + 10, 210);
  ctx.lineTo(w / 2, 318);
  ctx.lineTo(w / 2 - 10, 210);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 45; i++) {
    const sx = hash2(i, 11.3) * w;
    const sy = hash2(i, 17.8) * h;
    const sr = 12 + hash2(i, 2.2) * 32;
    const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
    sg.addColorStop(0, 'rgba(15,12,10,0.22)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Soft organic smoke/fog puff texture for rising brazier smoke, drifting mist, and combat dust rings.
 */
export function createSmokePuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  const blobs = [
    { x: 0, y: 0, r: 46, a: 0.42 },
    { x: -16, y: 6, r: 34, a: 0.28 },
    { x: 18, y: -5, r: 32, a: 0.26 },
    { x: 4, y: -16, r: 30, a: 0.24 },
    { x: -6, y: 15, r: 28, a: 0.22 },
  ];
  for (const b of blobs) {
    const g = ctx.createRadialGradient(cx + b.x, cy + b.y, 2, cx + b.x, cy + b.y, b.r);
    g.addColorStop(0, `rgba(218,212,204,${b.a})`);
    g.addColorStop(0.55, `rgba(182,175,168,${b.a * 0.45})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx + b.x, cy + b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Battered matte wood-and-iron round shield face for sunken battlefield props.
 */
export function createShieldTexture(accentHex: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const wood = new THREE.Color(0x524034);
  const paint = new THREE.Color(accentHex).lerp(wood, 0.56);

  ctx.fillStyle = `#${wood.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 28) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, 0, 2, size);
  }
  ctx.fillStyle = `rgba(${Math.round(paint.r * 255)},${Math.round(paint.g * 255)},${Math.round(paint.b * 255)},0.72)`;
  ctx.fillRect(0, 0, cx, size);

  ctx.strokeStyle = 'rgba(20,16,14,0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 10; i++) {
    const sx = 36 + hash2(i, 6.2) * 180;
    const sy = 36 + hash2(i, 13.7) * 180;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (hash2(i, 1.4) - 0.5) * 44, sy + (hash2(i, 8.9) - 0.5) * 44);
    ctx.stroke();
  }

  const rg = ctx.createRadialGradient(cx, cy, size * 0.36, cx, cy, size * 0.5);
  rg.addColorStop(0, 'rgba(0,0,0,0)');
  rg.addColorStop(1, 'rgba(26,24,24,0.75)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Persistent matte cracked-stone crater & ash scorch decal stamped under heavy combat impacts.
 */
export function createImpactCraterTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  // Outer ash dust smear fading softly into stone
  const scorch = ctx.createRadialGradient(cx, cy, 8, cx, cy, 118);
  scorch.addColorStop(0, 'rgba(18,14,12,0.72)');
  scorch.addColorStop(0.45, 'rgba(28,23,20,0.42)');
  scorch.addColorStop(0.8, 'rgba(42,36,32,0.16)');
  scorch.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = scorch;
  ctx.fillRect(0, 0, size, size);

  // Radial jagged fracture lines radiating from impact epicenter
  const rays = 11;
  for (let i = 0; i < rays; i++) {
    const baseA = (i / rays) * Math.PI * 2 + (hash2(i, 3.1) - 0.5) * 0.35;
    const maxLen = 52 + hash2(i, 9.7) * 58;
    ctx.strokeStyle = 'rgba(10,8,7,0.72)';
    ctx.lineWidth = 2.2 + hash2(i, 5.2) * 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    let px = cx;
    let py = cy;
    const segs = 4;
    for (let s = 1; s <= segs; s++) {
      const a = baseA + (hash2(i * 7 + s, 1.9) - 0.5) * 0.32;
      const dist = (s / segs) * maxLen;
      px = cx + Math.cos(a) * dist;
      py = cy + Math.sin(a) * dist;
      ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Subtle crushed limestone dust rim beside fracture
    ctx.strokeStyle = 'rgba(195,184,168,0.18)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
