import * as THREE from 'three';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createStoneFloorTexture(
  baseColorHex: number,
  accentHex: number,
  maxAniso = 4,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const [bc, bctx] = makeCanvas(size);

  const base = new THREE.Color(baseColorHex);
  const acc = new THREE.Color(accentHex);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Carved flagstone grid
  const rows = 8;
  const step = size / rows;
  for (let y = 0; y < rows; y++) {
    const offset = (y % 2) * (step * 0.5);
    for (let x = -1; x <= rows; x++) {
      const px = x * step + offset;
      const py = y * step;
      const shade = 0.85 + Math.sin(x * 12.9 + y * 7.3) * 0.14;
      const col = base.clone().multiplyScalar(shade);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(px + 2, py + 2, step - 4, step - 4);

      const bv = Math.round(130 + Math.sin(x * 5.2 + y * 11.7) * 35);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(px + 2, py + 2, step - 4, step - 4);

      // Mortar seams
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 1.5, py + 1.5, step - 3, step - 3);
      bctx.strokeStyle = '#181818';
      bctx.lineWidth = 4;
      bctx.strokeRect(px + 1.5, py + 1.5, step - 3, step - 3);
    }
  }

  // Subtle surface grain & ember cracks
  for (let i = 0; i < 1600; i++) {
    const rx = Math.random() * size;
    const ry = Math.random() * size;
    const r = Math.random() * 2.2;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(rx, ry, r, r);
  }
  ctx.strokeStyle = `rgba(${Math.round(acc.r * 255)},${Math.round(acc.g * 255)},${Math.round(acc.b * 255)},0.16)`;
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * 90;
      y += (Math.random() - 0.5) * 90;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 8);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 8);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

export function createRuneCircleTexture(accentHex: number, maxAniso = 4): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const acc = new THREE.Color(accentHex);
  const rgb = `${Math.round(acc.r * 255)},${Math.round(acc.g * 255)},${Math.round(acc.b * 255)}`;

  ctx.clearRect(0, 0, size, size);

  // Subtle floor medallion glow
  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 240);
  grad.addColorStop(0, `rgba(${rgb},0.16)`);
  grad.addColorStop(0.75, `rgba(${rgb},0.06)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.fill();

  // Concentric engraved rings
  [234, 212, 168, 92].forEach((r, idx) => {
    ctx.strokeStyle = `rgba(${rgb},${idx % 2 === 0 ? 0.65 : 0.35})`;
    ctx.lineWidth = idx === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Geometric sacred star & radial notches
  ctx.strokeStyle = `rgba(${rgb},0.48)`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a1 = (i / 8) * Math.PI * 2;
    const a2 = ((i + 3) / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a1) * 212, cy + Math.sin(a1) * 212);
    ctx.lineTo(cx + Math.cos(a2) * 212, cy + Math.sin(a2) * 212);
    ctx.stroke();
  }

  // Carved radial ticks
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const inner = i % 3 === 0 ? 196 : 204;
    ctx.strokeStyle = `rgba(${rgb},${i % 3 === 0 ? 0.85 : 0.4})`;
    ctx.lineWidth = i % 3 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * 212, cy + Math.sin(a) * 212);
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
  g.addColorStop(0, 'rgba(0,0,0,0.68)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const [c, ctx] = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,245,210,0.65)');
  g.addColorStop(0.75, 'rgba(255,210,140,0.16)');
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
    const a = 0.04 + Math.random() * 0.06;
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
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, `#${top.getHexString()}`);
  g.addColorStop(0.55, `#${top.clone().lerp(hor, 0.55).getHexString()}`);
  g.addColorStop(0.8, `#${hor.getHexString()}`);
  g.addColorStop(1, `#${top.clone().multiplyScalar(0.5).getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Faint stars in upper sky
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 220;
    const a = 0.15 + Math.random() * 0.45;
    ctx.fillStyle = `rgba(255,244,220,${a})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
