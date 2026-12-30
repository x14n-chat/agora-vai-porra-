import * as THREE from 'three';
import { GROUND_Y } from './terrain.js';
import {
  ANIME_ARCHES, ANIME_BRIDGES, ANIME_HOUSES, ANIME_MESAS, ANIME_OUTER_MOUNTAINS,
  ANIME_ROADS, ANIME_WATERFALL, ANIME_WATER_POOLS, MESA_PLATEAUS, MOUNTAIN_BASE_SCALE,
  distToSegment, isBlockedBySolid, isClearZone, isInWaterPool, seededRng
} from './anime-layout.js';
import { GLSL_NOISE, createNoiseNormalMap } from '../engine/procedural-noise.js';
import { createPlanarReflection } from '../engine/planar-reflection.js';

// Cenário 3D estilo anime cel-shading inspirado em Dragon Ball Z: Kakarot.
// Totalmente procedural (sem assets externos), otimizado com InstancedMesh e shaders GLSL leves.
// Mantém plana a área central da Guilda, estradas e acampamentos de missão em GROUND_Y.

function createToonGradientMap() {
  // Rampa de 3 bandas nítidas para visual cel-shading de anime
  const data = new Uint8Array([92, 184, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function makeBiomePalette(valleyId) {
  switch (valleyId) {
    case 'agua':
      return {
        grassBase: 0x45b864, grassLight: 0x76de72, dirt: 0xc9b48a,
        cliff: 0x5c7c96, cliffDark: 0x3b5369, cap: 0x43b574,
        leafA: 0x24a35c, leafB: 0x3fc270, leafC: 0x62dc82,
        waterShallow: 0x2be3f0, waterDeep: 0x0f75bd,
        roofA: 0x1e66cc, roofB: 0x1fa2b8, roofC: 0xe68a3e,
        fogTint: 0x7fd4f7, fogMix: 0.22
      };
    case 'rocha':
      return {
        grassBase: 0x6da64a, grassLight: 0x99cc5c, dirt: 0xb89668,
        cliff: 0x85786c, cliffDark: 0x584f47, cap: 0x7ea652,
        leafA: 0x3c8f3d, leafB: 0x59ad49, leafC: 0x80c756,
        waterShallow: 0x43c8d4, waterDeep: 0x1a6e91,
        roofA: 0xb8862f, roofB: 0x5a6573, roofC: 0xc45d3b,
        fogTint: 0xc7bba8, fogMix: 0.25
      };
    case 'areia':
      return {
        grassBase: 0xd9a864, grassLight: 0xedbe7a, dirt: 0xc48a4b,
        cliff: 0xb86843, cliffDark: 0x7c3e26, cap: 0xd18a54,
        leafA: 0x4c9e3e, leafB: 0x67b848, leafC: 0x8ad158,
        waterShallow: 0x33d9d9, waterDeep: 0x138099,
        roofA: 0xcc6b2e, roofB: 0x2e829e, roofC: 0xd9a238,
        fogTint: 0xebb98a, fogMix: 0.34
      };
    case 'fogo':
      return {
        grassBase: 0x806a4d, grassLight: 0xa68356, dirt: 0x6e4f38,
        cliff: 0x59423d, cliffDark: 0x382522, cap: 0x755240,
        leafA: 0x5e7d34, leafB: 0x8c7032, leafC: 0xb85828,
        waterShallow: 0xff8f3d, waterDeep: 0xc93514,
        roofA: 0xb83227, roofB: 0x593a36, roofC: 0xe0892b,
        fogTint: 0xbd7c66, fogMix: 0.34
      };
    case 'animal':
      return {
        grassBase: 0x32ab47, grassLight: 0x62d952, dirt: 0x9e7d52,
        cliff: 0x6e6858, cliffDark: 0x47453a, cap: 0x2fa346,
        leafA: 0x1f8f38, leafB: 0x3bb546, leafC: 0x6fd950,
        waterShallow: 0x3de0c5, waterDeep: 0x12877d,
        roofA: 0x2d8a4e, roofB: 0xc47932, roofC: 0x2d749c,
        fogTint: 0x98deb8, fogMix: 0.24
      };
    case 'vento':
    default:
      return {
        grassBase: 0x46b849, grassLight: 0x87e04f, dirt: 0xd1ad73,
        cliff: 0x80725f, cliffDark: 0x52483b, cap: 0x55c44d,
        leafA: 0x269938, leafB: 0x44bf42, leafC: 0x7de04c,
        waterShallow: 0x38e5f2, waterDeep: 0x1182c9,
        roofA: 0x1e6be0, roofB: 0x22a39e, roofC: 0xe0603a,
        fogTint: 0x9ad8f7, fogMix: 0.14
      };
  }
}

function makeMeadowTexture() {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#d6f5d0';
  ctx.fillRect(0, 0, size, size);

  const rng = seededRng(8812);
  // Manchas amplas pintadas estilo anime
  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 24 + rng() * 58;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(95,155,85,0.18)';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Pinceladas curtas de grama estilizada
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 8 + rng() * 14;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,230,0.34)' : 'rgba(70,130,65,0.26)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 8, y - len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 34);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeRoadTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(218, 178, 114, 0)');
  grad.addColorStop(0.14, 'rgba(218, 178, 114, 0.92)');
  grad.addColorStop(0.5, 'rgba(235, 198, 134, 1)');
  grad.addColorStop(0.86, 'rgba(218, 178, 114, 0.92)');
  grad.addColorStop(1, 'rgba(218, 178, 114, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const rng = seededRng(1357);
  for (let i = 0; i < 80; i++) {
    const x = 36 + rng() * 184;
    const y = rng() * 256;
    const r = 3 + rng() * 9;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,214,0.22)' : 'rgba(130,86,44,0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeRockTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#e8e0d8';
  ctx.fillRect(0, 0, 256, 256);
  // Estratos geológicos suaves típicos de cânions de anime (DBZ)
  const rng = seededRng(4441);
  for (let y = 0; y < 256; y += 16) {
    const shade = 0.78 + rng() * 0.24;
    const v = Math.round(shade * 235);
    ctx.fillStyle = `rgb(${v},${Math.round(v * 0.94)},${Math.round(v * 0.88)})`;
    ctx.fillRect(0, y, 256, 16);
    ctx.fillStyle = 'rgba(55,36,24,0.16)';
    ctx.fillRect(0, y + 14, 256, 2);
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(40,26,18,0.14)';
    ctx.fillRect(rng() * 256, rng() * 256, 8 + rng() * 26, 2 + rng() * 8);
  }
  // Fissuras leves em traço anime para dar nitidez sem pesar no shader
  ctx.strokeStyle = 'rgba(44,30,20,0.22)';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 24; i++) {
    const sx = rng() * 256;
    const sy = rng() * 256;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rng() - 0.5) * 28, sy + 12 + rng() * 22);
    ctx.lineTo(sx + (rng() - 0.5) * 34, sy + 26 + rng() * 24);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeRoadRibbon(points, width, material, yOffset = 0.018) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, yOffset, z)));
  const segs = Math.max(18, Math.round(curve.getLength() / 2.2));
  const pos = [];
  const uvs = [];
  const idx = [];
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const totalLen = curve.getLength();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    side.crossVectors(tan, up).normalize();
    const hw = width * 0.5;
    pos.push(p.x - side.x * hw, p.y, p.z - side.z * hw);
    pos.push(p.x + side.x * hw, p.y, p.z + side.z * hw);
    uvs.push(0, (t * totalLen) / 7.5);
    uvs.push(1, (t * totalLen) / 7.5);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return { mesh, curve };
}

function createOutlineShell(geo, mat, scale = 1.028) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.setScalar(scale);
  return m;
}

function mountainRadialScale(t, ang, seed = 1) {
  const u = Math.max(0, Math.min(1, (t - 0.02) / 0.26));
  const upperBlend = u * u * (3 - 2 * u);
  const swell = 1.0 + Math.sin(t * Math.PI) * 0.11 * upperBlend;
  const ridgeAmp = (Math.sin(ang * 3 + seed) * 0.055 + Math.cos(ang * 5 - seed * 1.7) * 0.032) * upperBlend;
  const baseMicro = (Math.sin(ang * 3 + seed) * 0.012 + Math.cos(ang * 5 - seed * 1.7) * 0.008) * (1 - upperBlend);
  return Math.min(t < 0.25 ? 1.02 : 1.18, swell * (1 + ridgeAmp + baseMicro));
}

// Geometria de montanha arredondada estilo Dragon Ball Z (base justa ao colisor elíptico + topo plano verde!)
function makeRoundedMountainGeometry(radius, height, plateau = 0.25, seed = 1) {
  const geo = new THREE.CylinderGeometry(radius * plateau, radius, height, 24, 7, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (y + height * 0.5) / height));
    const ang = Math.atan2(z, x);
    // Suaviza saliências perto do nível do jogador (t < 0.25) para a rocha casar no centímetro com a colisão!
    const u = Math.max(0, Math.min(1, (t - 0.02) / 0.26));
    const upperBlend = u * u * (3 - 2 * u);
    const radial = mountainRadialScale(t, ang, seed);
    pos.setX(i, x * radial);
    pos.setZ(i, z * radial);
    // Topo nivelado exatamente em y = height/2 para a camada verde sempre aparecer cobrindo toda a crista!
    if (t < 0.94) {
      pos.setY(i, y + Math.sin(ang * 4 + seed) * height * 0.018 * upperBlend);
    }
  }
  // Base assentada exatamente em y = 0 e topo exatamente em y = height!
  geo.translate(0, height * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

export function createAnimeWorld(scene, world = null, opts = {}) {
  const rendererRef = opts?.renderer || null;
  const cameraRef = opts?.camera || null;
  const root = new THREE.Group();
  root.name = 'AnimeWorldRoot';
  root.position.y = GROUND_Y;
  scene.add(root);

  const ownedCircles = [];
  function addWorldCircle(x, z, radius, height = 3) {
    if (!world?.groundCircles) return;
    const c = { x, z, radius, height };
    world.groundCircles.push(c);
    ownedCircles.push(c);
  }

  const ownedEllipses = [];
  function addWorldEllipse(x, z, rx, rz, rot = 0, height = 3) {
    if (!world?.groundEllipses) return;
    const e = { x, z, rx, rz, rot, height };
    world.groundEllipses.push(e);
    ownedEllipses.push(e);
  }

  const toonGrad = createToonGradientMap();
  const meadowTex = makeMeadowTexture();
  const roadTex = makeRoadTexture();
  const rockTex = makeRockTexture();

  // Normal maps procedurais (ruído tileável) para dar relevo ao cel-shading.
  const groundNormal = createNoiseNormalMap({ size: 256, cells: 8, strength: 2.2, seed: 11 });
  groundNormal.repeat.set(34, 34);
  const roadNormal = createNoiseNormalMap({ size: 256, cells: 6, strength: 1.6, seed: 23 });
  roadNormal.repeat.set(1, 1);
  const rockNormal = createNoiseNormalMap({ size: 256, cells: 6, strength: 3.0, seed: 37, scaleY: 3 });
  rockNormal.repeat.set(3, 2);
  const capNormal = createNoiseNormalMap({ size: 256, cells: 8, strength: 1.4, seed: 41 });
  capNormal.repeat.set(8, 8);

  // --- Materiais compartilhados em cel-shading ---
  const outlineMat = new THREE.MeshBasicMaterial({
    color: 0x26201a,
    side: THREE.BackSide
  });

  const groundMat = new THREE.MeshToonMaterial({
    color: 0x46b849,
    map: meadowTex,
    gradientMap: toonGrad,
    normalMap: groundNormal,
    normalScale: new THREE.Vector2(0.85, 0.85)
  });

  const roadMat = new THREE.MeshToonMaterial({
    color: 0xd1ad73,
    map: roadTex,
    gradientMap: toonGrad,
    normalMap: roadNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  const cliffMat = new THREE.MeshToonMaterial({
    color: 0x80725f,
    map: rockTex,
    gradientMap: toonGrad,
    normalMap: rockNormal,
    normalScale: new THREE.Vector2(1.1, 1.1)
  });
  const cliffDarkMat = new THREE.MeshToonMaterial({
    color: 0x52483b,
    map: rockTex,
    gradientMap: toonGrad,
    normalMap: rockNormal,
    normalScale: new THREE.Vector2(1.1, 1.1)
  });
  const capMat = new THREE.MeshToonMaterial({
    color: 0x55c44d,
    map: meadowTex,
    gradientMap: toonGrad,
    normalMap: capNormal,
    normalScale: new THREE.Vector2(0.6, 0.6)
  });
  const trunkMat = new THREE.MeshToonMaterial({
    color: 0x6b4426,
    gradientMap: toonGrad
  });
  const leafMat = new THREE.MeshToonMaterial({
    color: 0xffffff, // Tinta controlada por instância (setColorAt)
    gradientMap: toonGrad
  });
  const plasterMat = new THREE.MeshToonMaterial({
    color: 0xc2b39c,
    gradientMap: toonGrad
  });
  const roofMats = [
    new THREE.MeshToonMaterial({ color: 0x1b57b5, gradientMap: toonGrad }),
    new THREE.MeshToonMaterial({ color: 0x1d8784, gradientMap: toonGrad }),
    new THREE.MeshToonMaterial({ color: 0xc24f30, gradientMap: toonGrad })
  ];
  const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xdcebf7 });
  const stoneBridgeMat = new THREE.MeshToonMaterial({
    color: 0xa8a397,
    map: rockTex,
    gradientMap: toonGrad,
    normalMap: rockNormal,
    normalScale: new THREE.Vector2(0.9, 0.9)
  });
  const woodRailMat = new THREE.MeshToonMaterial({
    color: 0x5c3a1f,
    gradientMap: toonGrad
  });

  // --- 1. Terreno de prado vibrante (substitui o concreto cinza!) ---
  const groundGeo = new THREE.PlaneGeometry(760, 760, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  root.add(ground);

  // --- 2. Estradas curvas de terra ligando Guilda, acampamentos e casinhas ---
  for (const pts of ANIME_ROADS) {
    const { mesh } = makeRoadRibbon(pts, 4.6, roadMat, 0.014);
    root.add(mesh);
  }

  // --- 3. Água estilizada anime (GLSL com reflexo planar, ondas procedurais e espuma na margem!) ---
  const waterUniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color(0x38e5f2) },
    uDeep: { value: new THREE.Color(0x1182c9) },
    uNight: { value: 0 },
    uReflectionMap: { value: null },
    uReflectionMatrix: { value: new THREE.Matrix4() },
    uReflect: { value: 0 }
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 pos = position;
        // Ondulação suave que nunca deixa a água afundar abaixo da areia/chão!
        pos.z += sin(pos.x * 3.2 + uTime * 2.1) * 0.018 + cos(pos.y * 2.8 - uTime * 1.6) * 0.014;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform float uNight;
      uniform sampler2D uReflectionMap;
      uniform mat4 uReflectionMatrix;
      uniform float uReflect;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      ${GLSL_NOISE}
      float wave(vec2 p) {
        return sin(p.x * 1.1 + uTime * 1.8) * cos(p.y * 1.3 - uTime * 1.4);
      }

      vec2 rippleGrad(vec2 p) {
        float e = 0.18;
        vec2 drift = vec2(uTime * 0.23, -uTime * 0.16);
        float h0 = pnFbm(p * 0.85 + drift);
        float hx = pnFbm((p + vec2(e, 0.0)) * 0.85 + drift);
        float hy = pnFbm((p + vec2(0.0, e)) * 0.85 + drift);
        return vec2(hx - h0, hy - h0) / e;
      }

      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float dist = length(c);
        if (dist > 1.0) discard;

        float shore = smoothstep(0.66, 0.99, dist);
        float ripple = wave(vWorldPos.xz * 0.38) * 0.5 + wave(vWorldPos.xz * 0.85 + vec2(3.1, -2.4)) * 0.5;
        float caustic = smoothstep(0.55, 0.9, ripple);

        vec3 col = mix(uDeep, uShallow, smoothstep(0.0, 0.82, dist) + caustic * 0.14);

        // Ondas procedurais: distorcem o reflexo e criam um brilho especular sutil.
        vec2 grad = rippleGrad(vWorldPos.xz * 0.55);
        float glint = smoothstep(0.35, 0.95, pnNoise(vWorldPos.xz * 1.7 + vec2(uTime * 0.6, -uTime * 0.4)));

        if (uReflect > 0.001) {
          vec4 rp = uReflectionMatrix * vec4(vWorldPos.x + grad.x * 0.55, vWorldPos.y, vWorldPos.z + grad.y * 0.55, 1.0);
          if (rp.w > 0.0) {
            vec2 ruv = rp.xy / max(rp.w, 0.0001);
            vec3 refl = texture2D(uReflectionMap, clamp(ruv, vec2(0.003), vec2(0.997))).rgb;
            vec3 viewDir = normalize(cameraPosition - vWorldPos);
            float fres = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.4);
            float weight = (0.18 + fres * 0.62) * uReflect;
            col = mix(col, refl, clamp(weight, 0.0, 0.72));
          }
        }
        col += vec3(1.0, 0.98, 0.92) * glint * 0.07 * (1.0 - uNight * 0.6);

        // Reflexo suave e espuma animada na borda
        float foam = smoothstep(0.84, 0.96, dist + sin(uTime * 2.6 + atan(c.y, c.x) * 9.0) * 0.04);
        col = mix(col, vec3(0.84, 0.94, 0.98), foam * 0.72 + caustic * 0.15);
        col = mix(col, col * vec3(0.52, 0.62, 0.88), uNight * 0.72);
        float alpha = (1.0 - smoothstep(0.93, 1.0, dist)) * mix(0.88, 0.96, shore);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  // Borda de areia / margem clara sob cada lagoa (abaixo da água com folga!)
  const bankMat = new THREE.MeshToonMaterial({ color: 0xbca372, gradientMap: toonGrad, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const waterMeshes = [];
  for (const w of ANIME_WATER_POOLS) {
    const bankGeo = new THREE.CircleGeometry(1, 32);
    bankGeo.rotateX(-Math.PI / 2);
    const bank = new THREE.Mesh(bankGeo, bankMat);
    bank.position.set(w.x, 0.008, w.z);
    bank.scale.set(w.rx + 2.4, 1, w.rz + 2.4);
    bank.receiveShadow = true;
    root.add(bank);

    const wGeo = new THREE.CircleGeometry(1, 32);
    const wMesh = new THREE.Mesh(wGeo, waterMat);
    wMesh.rotation.x = -Math.PI / 2;
    wMesh.position.set(w.x, 0.13, w.z);
    wMesh.scale.set(w.rx, w.rz, 1);
    wMesh.renderOrder = 1;
    wMesh.frustumCulled = false;
    root.add(wMesh);
    waterMeshes.push(wMesh);
  }
  // Esferas de visão das lagoas: o reflexo planar só é renderizado se alguma estiver no frustum.
  const waterSpheres = ANIME_WATER_POOLS.map((w) => new THREE.Sphere(
    new THREE.Vector3(w.x, 0.13, w.z),
    Math.max(w.rx, w.rz) * 1.03
  ));

  // Cachoeira animada na falésia norte-oeste desaguando na lagoa
  const wfUniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color(0x4cf0ff) },
    uDeep: { value: new THREE.Color(0x1692d6) },
    uNight: { value: 0 }
  };
  const waterfallMat = new THREE.ShaderMaterial({
    uniforms: wfUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform float uNight;
      varying vec2 vUv;
      void main() {
        float sideFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
        float streak1 = sin(vUv.x * 28.0 + sin(vUv.y * 10.0 - uTime * 5.2)) * 0.5 + 0.5;
        float streak2 = sin(vUv.x * 16.0 - cos(vUv.y * 7.0 - uTime * 3.8)) * 0.5 + 0.5;
        float flow = sin((vUv.y * 18.0) + uTime * 8.2 + streak1 * 2.0) * 0.5 + 0.5;
        float foamTop = smoothstep(0.84, 0.98, vUv.y);
        float foamBot = smoothstep(0.16, 0.0, vUv.y);
        vec3 col = mix(uDeep, uShallow, clamp(flow * 0.52 + streak1 * 0.34 + streak2 * 0.2, 0.0, 1.0));
        float crest = smoothstep(0.66, 0.92, flow * streak1) * 0.85;
        col = mix(col, vec3(0.95, 1.0, 1.0), clamp(foamTop * 0.85 + foamBot * 0.92 + crest, 0.0, 1.0));
        col = mix(col, col * vec3(0.55, 0.66, 0.92), uNight * 0.68);
        float alpha = sideFade * mix(0.84, 0.96, max(foamBot, foamTop));
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const wfGroup = new THREE.Group();
  wfGroup.position.set(ANIME_WATERFALL.x, 0, ANIME_WATERFALL.z);
  const wfSeed = 2.3;
  const wfCliffGeo = makeRoundedMountainGeometry(ANIME_WATERFALL.radius, ANIME_WATERFALL.height, ANIME_WATERFALL.plateau, wfSeed);
  const wfCliff = new THREE.Mesh(wfCliffGeo, cliffMat);
  wfCliff.position.set(0, 0, -12);
  wfCliff.receiveShadow = true;
  wfGroup.add(wfCliff);
  addWorldEllipse(ANIME_WATERFALL.cliffX, ANIME_WATERFALL.cliffZ, ANIME_WATERFALL.radius * MOUNTAIN_BASE_SCALE, ANIME_WATERFALL.radius * MOUNTAIN_BASE_SCALE, 0, ANIME_WATERFALL.height);
  const wfCapGeo = new THREE.SphereGeometry(1, 18, 12);
  const wfCap = new THREE.Mesh(wfCapGeo, capMat);
  const wfCapR = ANIME_WATERFALL.radius * ANIME_WATERFALL.plateau * 1.28;
  wfCap.position.set(0, ANIME_WATERFALL.height - 0.8, -12);
  wfCap.scale.set(wfCapR, ANIME_WATERFALL.height * 0.14, wfCapR);
  wfGroup.add(wfCap);

  // Queda d'água curva que acompanha o lado DE FORA do perfil exato da falésia (nunca entra na pedra!)
  function makeWaterfallChuteGeometry(radius, height, plateau, seed, width = 9.6, zOffset = -12) {
    const cols = 12;
    const rows = 20;
    const pos = [];
    const uvs = [];
    const idx = [];
    for (let r = 0; r <= rows; r++) {
      const v = r / rows; // 0 = base na lagoa, 1 = lábio superior da falésia
      let y, outExtra, lipPull;
      if (v <= 0.88) {
        const t = v / 0.88;
        y = 0.08 + t * (height - 0.18);
        // Arco natural de água caindo sempre por fora da falésia e da borda verde superior
        outExtra = 2.6 + Math.sin(t * Math.PI) * 1.15 + t * 1.2;
        lipPull = 0;
      } else {
        // Crista superior contornando por cima da grama verde no topo da falésia
        const lt = (v - 0.88) / 0.12;
        y = height - 0.1 + Math.sin(lt * Math.PI * 0.5) * 1.85;
        outExtra = 3.8 * (1 - lt) - lt * 1.4;
        lipPull = lt;
      }
      const tCliff = Math.max(0, Math.min(1, y / height));
      const baseR = radius * (1 - tCliff + plateau * tCliff);
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const x = (u - 0.5) * width * (1 - lipPull * 0.12 + (1 - Math.min(1, v / 0.9)) * 0.22);
        // Ângulo real no plano XZ da falésia (x, z > 0)
        const zApprox = Math.sqrt(Math.max(1, baseR * baseR - x * x));
        const ang = Math.atan2(zApprox, x);
        const surfR = baseR * mountainRadialScale(tCliff, ang, seed);
        const surfZ = Math.sqrt(Math.max(0, surfR * surfR - x * x));
        const z = zOffset + surfZ + outExtra;
        pos.push(x, y, z);
        uvs.push(u, v);
      }
    }
    const stride = cols + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * stride + c;
        idx.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  const wfSheet = new THREE.Mesh(
    makeWaterfallChuteGeometry(ANIME_WATERFALL.radius, ANIME_WATERFALL.height, ANIME_WATERFALL.plateau, wfSeed, 9.8, -12),
    waterfallMat
  );
  wfSheet.renderOrder = 2;
  wfGroup.add(wfSheet);

  // Anel de espuma plano na superfície da lagoa exatamente onde a cachoeira deságua
  const splashGeo = new THREE.CircleGeometry(7.6, 24);
  splashGeo.rotateX(-Math.PI / 2);
  const splashMat = new THREE.MeshBasicMaterial({
    color: 0xe6fbff,
    transparent: true,
    opacity: 0.56,
    depthWrite: false
  });
  const splashRing = new THREE.Mesh(splashGeo, splashMat);
  splashRing.position.set(0, 0.16, 12.2);
  splashRing.scale.set(1.2, 1, 0.65);
  splashRing.renderOrder = 2;
  wfGroup.add(splashRing);

  // Espuma/névoa translúcida e suave na base da cachoeira
  const mistMat = new THREE.MeshBasicMaterial({ color: 0xe8f9ff, transparent: true, opacity: 0.34, depthWrite: false });
  const mistPuffs = [];
  for (let i = 0; i < 6; i++) {
    const mp = new THREE.Mesh(new THREE.SphereGeometry(1.75 + (i % 2) * 0.65, 10, 8), mistMat);
    mp.position.set(-4.6 + i * 1.85, 0.85 + (i % 2) * 0.55, 12.4 + Math.sin(i * 1.4) * 1.0);
    mp.scale.set(1.35, 0.58, 0.9);
    mp.renderOrder = 3;
    wfGroup.add(mp);
    mistPuffs.push({ mesh: mp, baseY: mp.position.y, phase: i * 1.1 });
  }

  // Spray de gotículas na base da cachoeira (animado no vertex shader).
  const SPRAY_COUNT = 56;
  const sprayRng = seededRng(9042);
  const sprayPos = new Float32Array(SPRAY_COUNT * 3);
  const spraySeeds = new Float32Array(SPRAY_COUNT * 2);
  for (let i = 0; i < SPRAY_COUNT; i++) {
    sprayPos[i * 3] = (sprayRng() - 0.5) * 7.4;
    sprayPos[i * 3 + 1] = 0.15 + sprayRng() * 0.5;
    sprayPos[i * 3 + 2] = 11.6 + (sprayRng() - 0.5) * 2.4;
    spraySeeds[i * 2] = sprayRng();
    spraySeeds[i * 2 + 1] = sprayRng();
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  sprayGeo.setAttribute('aSeed', new THREE.BufferAttribute(spraySeeds, 2));
  const sprayUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
    uSize: { value: 0.3 },
    uOpacity: { value: 0.5 }
  };
  const sprayMat = new THREE.ShaderMaterial({
    uniforms: sprayUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec2 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uSize;
      varying float vFade;
      void main() {
        float life = fract(uTime * (0.5 + aSeed.y * 0.55) + aSeed.x * 3.7);
        vec3 p = position;
        p.y += life * (1.1 + aSeed.x * 1.3);
        p.x += sin(aSeed.x * 21.0 + uTime * 1.3) * 0.55 * life;
        p.z += cos(aSeed.x * 17.0 + uTime) * 0.45 * life;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFade = smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.6, 1.0, life));
        gl_PointSize = clamp(uSize * uPixelRatio * 520.0 / max(1.0, -mv.z) * (0.7 + aSeed.y * 0.8), 1.2, 40.0 * uPixelRatio);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vFade;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.08, d) * uOpacity * vFade;
        if (a < 0.004) discard;
        gl_FragColor = vec4(0.92, 0.98, 1.0, a);
      }
    `
  });
  const spray = new THREE.Points(sprayGeo, sprayMat);
  spray.frustumCulled = false;
  spray.renderOrder = 3;
  wfGroup.add(spray);
  root.add(wfGroup);

  // Reflexo planar das lagoas (renderizado em update() antes do frame principal).
  const reflection = rendererRef && cameraRef ? createPlanarReflection({ planeY: GROUND_Y + 0.13, scale: 0.5 }) : null;
  if (reflection) {
    waterUniforms.uReflectionMap.value = reflection.texture;
    waterUniforms.uReflectionMatrix.value = reflection.textureMatrix;
    for (const m of waterMeshes) reflection.hide(m);
  }
  const _bufSize = new THREE.Vector2();
  const _lastCamMatrix = new THREE.Matrix4();

  function syncReflection() {
    if (!reflection) return;
    const prof = opts?.graphics?.current;
    const on = prof ? (prof.reflections !== false && prof.reflectionScale > 0) : true;
    reflection.setEnabled(on);
    if (!on) {
      waterUniforms.uReflect.value = 0;
      return;
    }
    reflection.setScale(prof?.reflectionScale || 0.5);
    rendererRef.getDrawingBufferSize(_bufSize);
    reflection.setViewportSize(_bufSize.x, _bufSize.y);
    waterUniforms.uReflect.value = 1;
  }

  // --- 4. Montanhas gigantes arredondadas & mesas rochosas (anel de horizonte 360° com colisão!) ---
  const rng = seededRng(5190);
  const mtnSharedGeos = [
    makeRoundedMountainGeometry(1, 1, MESA_PLATEAUS[0], 1.1),
    makeRoundedMountainGeometry(1, 1, MESA_PLATEAUS[1], 2.7),
    makeRoundedMountainGeometry(1, 1, MESA_PLATEAUS[2], 4.2)
  ];
  const mtnCapGeo = new THREE.SphereGeometry(1, 18, 12);
  const mtnGroup = new THREE.Group();
  root.add(mtnGroup);

  for (const m of ANIME_OUTER_MOUNTAINS) {
    const body = new THREE.Mesh(mtnSharedGeos[m.gi], m.dark ? cliffDarkMat : cliffMat);
    body.position.set(m.x, -1, m.z);
    body.scale.set(m.r, m.h, m.r * m.depthRatio);
    body.rotation.y = m.rot;
    body.castShadow = false;
    body.receiveShadow = true;
    mtnGroup.add(body);

    // Topo verde amplo e saliente sobre a borda reta da montanha (bem visível de baixo!)
    const cap = new THREE.Mesh(mtnCapGeo, capMat);
    const pScale = MESA_PLATEAUS[m.gi] * 1.3;
    cap.position.set(m.x, m.h - 1 - m.h * 0.01, m.z);
    cap.scale.set(m.r * pScale, m.h * 0.14, m.r * m.depthRatio * pScale);
    cap.rotation.y = m.rot;
    mtnGroup.add(cap);
    addWorldEllipse(m.x, m.z, m.r * MOUNTAIN_BASE_SCALE, m.r * m.depthRatio * MOUNTAIN_BASE_SCALE, m.rot, m.h);
  }

  // Formações de mesa / pilares rochosos mais próximos para enquadrar o vale (colisão elíptica exata na base!)
  for (const m of ANIME_MESAS) {
    const mesa = new THREE.Mesh(mtnSharedGeos[m.gi], cliffMat);
    mesa.position.set(m.x, -1, m.z);
    mesa.scale.set(m.r, m.h, m.r * 0.9);
    mesa.rotation.y = m.rot;
    mesa.castShadow = true; mesa.receiveShadow = true;
    mtnGroup.add(mesa);
    const cap = new THREE.Mesh(mtnCapGeo, capMat);
    const pScale = MESA_PLATEAUS[m.gi] * 1.3;
    cap.position.set(m.x, m.h - 1 - m.h * 0.01, m.z);
    cap.scale.set(m.r * pScale, m.h * 0.14, m.r * 0.9 * pScale);
    cap.rotation.y = m.rot;
    mtnGroup.add(cap);
    addWorldEllipse(m.x, m.z, m.r * MOUNTAIN_BASE_SCALE, m.r * 0.9 * MOUNTAIN_BASE_SCALE, m.rot, m.h);
  }

  // Arcos naturais de arenito/pedra (elipse justa nas duas pernas para permitir passar livremente por baixo!)
  const archGroup = new THREE.Group();
  for (const a of ANIME_ARCHES) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(11, 2.7, 8, 18, Math.PI), cliffMat);
    arch.position.set(a.x, -0.5, a.z);
    arch.rotation.y = a.rot;
    arch.scale.set(a.sc, a.sc * 0.92, a.sc * 1.1);
    arch.castShadow = true; arch.receiveShadow = true;
    archGroup.add(arch);
    for (const s of [-1, 1]) {
      const lx = a.x + Math.cos(a.rot) * s * 11 * a.sc;
      const lz = a.z - Math.sin(a.rot) * s * 11 * a.sc;
      addWorldEllipse(lx, lz, 2.65 * a.sc, 2.95 * a.sc, a.rot, 9 * a.sc);
    }
  }
  root.add(archGroup);

  // --- 5. Árvores volumosas estilo anime (SEM cones triangulares e fora das rochas/montanhas!) ---
  const treePositions = [];
  const tryPlaceTree = (tx, tz, sc) => {
    if (isClearZone(tx, tz, 3.2)) return false;
    if (isInWaterPool(tx, tz, 2.4)) return false;
    if (isBlockedBySolid(tx, tz, 3.2 * sc)) return false;
    for (const prev of treePositions) {
      if (Math.hypot(tx - prev.x, tz - prev.z) < (sc + prev.sc) * 2.25) return false;
    }
    treePositions.push({ x: tx, z: tz, sc });
    return true;
  };

  // Bosques densos enquadrando o vale e o Bosque Oeste
  for (let i = 0; i < 420 && treePositions.length < 130; i++) {
    const a = rng() * Math.PI * 2;
    const dist = 24 + Math.pow(rng(), 0.78) * 98;
    const tx = Math.cos(a) * dist;
    const tz = Math.sin(a) * dist - 14;
    tryPlaceTree(tx, tz, 0.85 + rng() * 0.65);
  }
  // Árvores extras cercando o Bosque Oeste (missão difícil)
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const dist = 20 + rng() * 14;
    tryPlaceTree(-38 + Math.cos(a) * dist, -50 + Math.sin(a) * dist, 1.0 + rng() * 0.55);
  }

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.52, 3.6, 8);
  trunkGeo.translate(0, 1.8, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  trunkInst.castShadow = true; trunkInst.receiveShadow = true;

  // Cada árvore tem 5 esferas/lobos fofinhos de folhagem em alturas e cores variadas!
  const lobeGeo = new THREE.IcosahedronGeometry(1.45, 1);
  const totalLobes = treePositions.length * 5;
  const canopyInst = new THREE.InstancedMesh(lobeGeo, leafMat, totalLobes);
  canopyInst.castShadow = true; canopyInst.receiveShadow = true;

  const _dummy = new THREE.Object3D();
  const _col = new THREE.Color();
  const lobeOffsets = [
    [0, 4.5, 0, 1.12, 0.86, 1.12],
    [1.05, 3.7, 0.45, 0.86, 0.74, 0.84],
    [-1.02, 3.85, 0.35, 0.88, 0.72, 0.85],
    [0.18, 3.8, -1.02, 0.9, 0.76, 0.86],
    [-0.1, 5.45, 0.08, 0.78, 0.68, 0.78]
  ];
  const leafSeeds = [];

  for (let i = 0; i < treePositions.length; i++) {
    const t = treePositions[i];
    const yaw = rng() * Math.PI * 2;
    _dummy.position.set(t.x, 0, t.z);
    _dummy.rotation.set((rng() - 0.5) * 0.08, yaw, (rng() - 0.5) * 0.08);
    _dummy.scale.set(t.sc, t.sc * (0.94 + rng() * 0.24), t.sc);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(i, _dummy.matrix);
    addWorldCircle(t.x, t.z, 0.50 * t.sc, 4.5 * t.sc);

    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    for (let l = 0; l < 5; l++) {
      const [ox, oy, oz, sx, sy, sz] = lobeOffsets[l];
      const rx = (ox * cosY - oz * sinY) * t.sc;
      const rz = (ox * sinY + oz * cosY) * t.sc;
      _dummy.position.set(t.x + rx, oy * t.sc, t.z + rz);
      _dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
      _dummy.scale.set(sx * t.sc, sy * t.sc, sz * t.sc);
      _dummy.updateMatrix();
      const idx = i * 5 + l;
      canopyInst.setMatrixAt(idx, _dummy.matrix);
      leafSeeds.push(l === 4 ? 2 : l === 0 ? 1 : (i + l) % 3);
    }
  }
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  root.add(trunkInst, canopyInst);

  // Pedras arredondadas estilizadas ao redor de estradas, lagos e campos (sem entrar em árvores/montanhas!)
  const rockGeo = new THREE.DodecahedronGeometry(0.9, 1);
  const rockSpots = [];
  for (let i = 0; i < 380 && rockSpots.length < 72; i++) {
    const a = rng() * Math.PI * 2;
    const dist = 20 + rng() * 82;
    const rx = Math.cos(a) * dist;
    const rz = Math.sin(a) * dist - 14;
    const sc = 0.65 + rng() * 1.35;
    if (isClearZone(rx, rz, 2.0)) continue;
    if (isInWaterPool(rx, rz, 1.8)) continue;
    if (isBlockedBySolid(rx, rz, sc * 1.6)) continue;
    let overlaps = false;
    for (const t of treePositions) {
      if (Math.hypot(rx - t.x, rz - t.z) < sc * 1.45 + t.sc * 2.2) { overlaps = true; break; }
    }
    if (overlaps) continue;
    for (const prev of rockSpots) {
      if (Math.hypot(rx - prev.x, rz - prev.z) < (sc + prev.sc) * 1.45) { overlaps = true; break; }
    }
    if (overlaps) continue;
    rockSpots.push({ x: rx, z: rz, sc, ry: rng() * Math.PI * 2 });
  }
  const rockInst = new THREE.InstancedMesh(rockGeo, cliffMat, rockSpots.length);
  rockInst.castShadow = true; rockInst.receiveShadow = true;
  for (let i = 0; i < rockSpots.length; i++) {
    const r = rockSpots[i];
    _dummy.position.set(r.x, r.sc * 0.2, r.z);
    _dummy.rotation.set(rng() * 0.25, r.ry, rng() * 0.25);
    _dummy.scale.set(r.sc * 1.2, r.sc * 0.65, r.sc);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(i, _dummy.matrix);
    addWorldEllipse(r.x, r.z, r.sc * 1.06, r.sc * 0.88, r.ry, r.sc * 1.1);
  }
  rockInst.computeBoundingSphere();
  root.add(rockInst);

  // --- 6. Gramado alto suave em movimento com o vento + flores com haste no chão ---
  const grassUniforms = {
    uTime: { value: 0 },
    uBaseColor: { value: new THREE.Color(0x288732) },
    uTipColor: { value: new THREE.Color(0x74cc46) },
    uNight: { value: 0 }
  };
  // Tufos finos e orgânicos (sem aparência de cones pontudos!)
  const bladeGeo = new THREE.PlaneGeometry(0.18, 0.56, 1, 2);
  bladeGeo.translate(0, 0.28, 0);
  const bPos = bladeGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const y = bPos.getY(i);
    if (y > 0.5) bPos.setX(i, 0);
    else if (y > 0.2) bPos.setX(i, bPos.getX(i) * 0.62);
  }
  bladeGeo.computeVertexNormals();
  const grassBladeMat = new THREE.ShaderMaterial({
    uniforms: grassUniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime;
      varying float vH;
      void main() {
        vH = clamp(position.y / 0.56, 0.0, 1.0);
        vec3 p = position;
        vec4 worldPos = instanceMatrix * vec4(p, 1.0);
        float sway = sin(uTime * 2.25 + worldPos.x * 0.18 + worldPos.z * 0.14) * 0.12 * vH * vH;
        p.x += sway;
        p.z += sway * 0.4;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uTipColor;
      uniform float uNight;
      varying float vH;
      void main() {
        vec3 col = mix(uBaseColor, uTipColor, smoothstep(0.0, 0.92, vH));
        col = mix(col, col * vec3(0.45, 0.56, 0.85), uNight * 0.72);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const GRASS_COUNT = 1400;
  const grassInst = new THREE.InstancedMesh(bladeGeo, grassBladeMat, GRASS_COUNT);
  let placedGrass = 0;
  for (let i = 0; i < 4200 && placedGrass < GRASS_COUNT; i++) {
    const a = rng() * Math.PI * 2;
    const dist = 12 + Math.pow(rng(), 0.72) * 76;
    const gx = Math.cos(a) * dist;
    const gz = Math.sin(a) * dist - 12;
    // Deixa a praça da Guilda e estradas limpas
    if (Math.abs(gx) < 18 && gz > -29 && gz < 20) continue;
    if (isInWaterPool(gx, gz, 0.5)) continue;
    if (isBlockedBySolid(gx, gz, 0.8)) continue;
    if (rockSpots.some((r) => Math.hypot(gx - r.x, gz - r.z) < r.sc * 1.25)) continue;
    if (distToSegment(gx, gz, 0, -64, 0, 44) < 3.1) continue;
    if (distToSegment(gx, gz, 4, -14, 34, -42) < 2.9) continue;
    if (distToSegment(gx, gz, -4, -14, -38, -50) < 2.9) continue;
    const sc = 0.65 + rng() * 0.85;
    _dummy.position.set(gx, 0, gz);
    _dummy.rotation.set(0, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
    _dummy.scale.set(sc, sc * (0.75 + rng() * 0.65), sc);
    _dummy.updateMatrix();
    grassInst.setMatrixAt(placedGrass++, _dummy.matrix);
  }
  grassInst.count = placedGrass;
  grassInst.computeBoundingSphere();
  root.add(grassInst);

  // Flores coloridas presas no chão com hastes verdes (zero confete flutuando!)
  const FLOWER_COUNT = 420;
  const stemGeo = new THREE.CylinderGeometry(0.025, 0.032, 0.34, 4);
  stemGeo.translate(0, 0.17, 0);
  const stemMat = new THREE.MeshBasicMaterial({ color: 0x358c38 });
  const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, FLOWER_COUNT);
  const flowerGeo = new THREE.CylinderGeometry(0.14, 0.06, 0.08, 6);
  const flowerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, FLOWER_COUNT);
  const flowerColors = [0xd9be38, 0xd46f98, 0xd6d9de, 0xd49d2e, 0x87bcd6];
  let placedFlowers = 0;
  for (let i = 0; i < 1600 && placedFlowers < FLOWER_COUNT; i++) {
    const a = rng() * Math.PI * 2;
    const dist = 14 + Math.pow(rng(), 0.78) * 66;
    const fx = Math.cos(a) * dist;
    const fz = Math.sin(a) * dist - 10;
    if (Math.abs(fx) < 19 && fz > -30 && fz < 21) continue;
    if (isInWaterPool(fx, fz, 1.4)) continue;
    if (isBlockedBySolid(fx, fz, 0.9)) continue;
    if (rockSpots.some((r) => Math.hypot(fx - r.x, fz - r.z) < r.sc * 1.25)) continue;
    if (distToSegment(fx, fz, 0, -64, 0, 44) < 3.4) continue;
    const sc = 0.7 + rng() * 0.65;
    _dummy.position.set(fx, 0, fz);
    _dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    _dummy.scale.setScalar(sc);
    _dummy.updateMatrix();
    stemInst.setMatrixAt(placedFlowers, _dummy.matrix);
    _dummy.position.set(fx, 0.33 * sc, fz);
    _dummy.rotation.set(rng() * 0.18, rng() * Math.PI * 2, rng() * 0.18);
    _dummy.scale.setScalar(sc);
    _dummy.updateMatrix();
    flowerInst.setMatrixAt(placedFlowers, _dummy.matrix);
    _col.setHex(flowerColors[i % flowerColors.length]);
    flowerInst.setColorAt(placedFlowers, _col);
    placedFlowers++;
  }
  stemInst.count = placedFlowers;
  flowerInst.count = placedFlowers;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  stemInst.computeBoundingSphere();
  flowerInst.computeBoundingSphere();
  root.add(stemInst, flowerInst);

  // --- 7. Casinhas estilizadas em cúpula (inspiradas nas referências #1 e #3!) ---
  const villageGroup = new THREE.Group();
  for (const { x: hx, z: hz, rot, sc, roofIdx } of ANIME_HOUSES) {
    const h = new THREE.Group();
    h.position.set(hx, 0, hz);
    h.rotation.y = rot;
    h.scale.setScalar(sc);

    // Base arredondada em estilo Capsule/anime com contorno mais fino
    const baseGeo = new THREE.CylinderGeometry(3.2, 3.6, 2.6, 16);
    const base = new THREE.Mesh(baseGeo, plasterMat);
    base.position.y = 1.3;
    base.castShadow = true; base.receiveShadow = true;
    h.add(base);
    base.add(createOutlineShell(baseGeo, outlineMat, 1.022));

    // Cúpula colorida com contorno suave
    const domeGeo = new THREE.SphereGeometry(3.55, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const dome = new THREE.Mesh(domeGeo, roofMats[roofIdx]);
    dome.position.y = 2.4;
    dome.castShadow = true;
    h.add(dome);
    dome.add(createOutlineShell(domeGeo, outlineMat, 1.022));

    // Anel decorativo na junção do telhado
    const rim = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.18, 8, 22), plasterMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 2.55;
    h.add(rim);

    // Pináculo/chaminé no topo
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.3, 10), roofMats[(roofIdx + 1) % 3]);
    spire.position.set(0, 5.9, 0);
    h.add(spire);

    // Degrau de pedra na entrada + porta recuada com batente e maçaneta
    const stepPad = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.18, 1.05), stoneBridgeMat);
    stepPad.position.set(0, 0.09, 3.85);
    stepPad.receiveShadow = true;
    h.add(stepPad);
    const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.16, 0.36), outlineMat);
    doorRecess.position.set(0, 1.08, 3.34);
    h.add(doorRecess);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.04, 0.32), woodRailMat);
    door.position.set(0, 1.04, 3.44);
    h.add(door);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: 0xe3be66 }));
    knob.position.set(0.45, 1.02, 3.62);
    h.add(knob);
    const doorFrame = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.14, 7, 12, Math.PI), roofMats[roofIdx]);
    doorFrame.position.set(0, 2.0, 3.44);
    h.add(doorFrame);

    for (const wx of [-1.75, 1.75]) {
      const win = new THREE.Mesh(new THREE.CircleGeometry(0.55, 10), windowGlowMat);
      win.position.set(wx, 1.55, 3.22);
      win.rotation.y = wx > 0 ? 0.52 : -0.52;
      h.add(win);
    }
    villageGroup.add(h);
    addWorldCircle(hx, hz, 3.58 * sc, 5.5 * sc);
  }
  root.add(villageGroup);

  // --- 8. Pontes de pedra/madeira arqueadas nas lagoas + postes iluminados ---
  const lampGlows = [];
  function addBridge(bx, bz, rotY, len = 13) {
    const bg = new THREE.Group();
    bg.position.set(bx, 0.05, bz);
    bg.rotation.y = rotY;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.45, 3.6), stoneBridgeMat);
    deck.position.y = 0.72;
    deck.castShadow = true; deck.receiveShadow = true;
    bg.add(deck);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(len * 0.46, 0.38, 7, 18, Math.PI), stoneBridgeMat);
    arch.position.y = 0.15;
    arch.scale.set(1, 0.38, 1);
    bg.add(arch);
    for (const sz of [-1.65, 1.65]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.16), woodRailMat);
      rail.position.set(0, 1.62, sz);
      bg.add(rail);
      for (const px of [-len * 0.45, 0, len * 0.45]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.05, 7), woodRailMat);
        post.position.set(px, 1.28, sz);
        bg.add(post);
      }
      // Colisores justos nos corrimões laterais (mantém o vão central livre para atravessar!)
      const cosB = Math.cos(rotY);
      const sinB = Math.sin(rotY);
      const steps = Math.max(4, Math.ceil(len / 1.15));
      for (let i = 0; i <= steps; i++) {
        const lx = -len * 0.48 + (i / steps) * (len * 0.96);
        const wx = bx + lx * cosB + sz * sinB;
        const wz = bz - lx * sinB + sz * cosB;
        addWorldCircle(wx, wz, 0.22, 1.9);
      }
    }
    // Lanternas nas extremidades da ponte
    for (const lx of [-len * 0.45, len * 0.45]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), windowGlowMat);
      bulb.position.set(lx, 1.98, 1.65);
      bg.add(bulb);
      lampGlows.push(bulb);
    }
    root.add(bg);
  }
  for (const b of ANIME_BRIDGES) addBridge(b.x, b.z, b.rotY, b.len);

  // --- 9. Detalhes leves de margem (pedrinhas e juncos ao redor das lagoas) ---
  const shoreStoneSpots = [];
  const reedSpots = [];
  for (const w of ANIME_WATER_POOLS) {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const rr = 0.99 + rng() * 0.14;
      const sx = w.x + Math.cos(ang) * w.rx * rr;
      const sz = w.z + Math.sin(ang) * w.rz * rr;
      const nearBridge = ANIME_BRIDGES.some((b) => Math.hypot(sx - b.x, sz - b.z) < b.len * 0.58);
      if (nearBridge) continue;
      if (i % 2 === 0) shoreStoneSpots.push({ x: sx, z: sz, sc: 0.26 + rng() * 0.28, ry: rng() * Math.PI * 2 });
      else reedSpots.push({ x: sx, z: sz, sc: 0.72 + rng() * 0.65, ry: rng() * Math.PI * 2 });
    }
  }
  if (shoreStoneSpots.length) {
    const pebbleInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.8, 0), stoneBridgeMat, shoreStoneSpots.length);
    pebbleInst.receiveShadow = true;
    for (let i = 0; i < shoreStoneSpots.length; i++) {
      const p = shoreStoneSpots[i];
      _dummy.position.set(p.x, p.sc * 0.12, p.z);
      _dummy.rotation.set(rng() * 0.2, p.ry, rng() * 0.2);
      _dummy.scale.set(p.sc * 1.35, p.sc * 0.55, p.sc);
      _dummy.updateMatrix();
      pebbleInst.setMatrixAt(i, _dummy.matrix);
    }
    pebbleInst.computeBoundingSphere();
    root.add(pebbleInst);
  }
  if (reedSpots.length) {
    const reedGeo = new THREE.CylinderGeometry(0.025, 0.05, 1.35, 5);
    reedGeo.translate(0, 0.65, 0);
    const reedMat = new THREE.MeshToonMaterial({ color: 0x3f8f47, gradientMap: toonGrad });
    const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedSpots.length * 3);
    let ri = 0;
    for (const r of reedSpots) {
      for (let k = 0; k < 3; k++) {
        _dummy.position.set(r.x + (k - 1) * 0.16, 0, r.z + (k % 2 ? 0.1 : -0.1));
        _dummy.rotation.set((rng() - 0.5) * 0.18, r.ry + k, (rng() - 0.5) * 0.22);
        _dummy.scale.set(1, r.sc * (0.8 + k * 0.14), 1);
        _dummy.updateMatrix();
        reedInst.setMatrixAt(ri++, _dummy.matrix);
      }
    }
    reedInst.computeBoundingSphere();
    root.add(reedInst);
  }

  // --- 10. Partículas sutis de pólen/poeira iluminada ao sol (120 pontos super leves) ---
  const MOTES_COUNT = 120;
  const motePos = new Float32Array(MOTES_COUNT * 3);
  const moteSeeds = new Float32Array(MOTES_COUNT * 2);
  for (let i = 0; i < MOTES_COUNT; i++) {
    motePos[i * 3] = (rng() - 0.5) * 96;
    motePos[i * 3 + 1] = 0.8 + rng() * 6.5;
    motePos[i * 3 + 2] = (rng() - 0.5) * 96 - 12;
    moteSeeds[i * 2] = rng() * Math.PI * 2;
    moteSeeds[i * 2 + 1] = 0.22 + rng() * 0.35;
  }
  const moteGeo = new THREE.BufferGeometry();
  const moteAttr = new THREE.BufferAttribute(motePos, 3);
  moteGeo.setAttribute('position', moteAttr);
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 2));
  const moteUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
    uSize: { value: 0.32 },
    uColor: { value: new THREE.Color(0xffefb8) },
    uOpacity: { value: 0.42 }
  };
  const moteMat = new THREE.ShaderMaterial({
    uniforms: moteUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec2 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uSize;
      varying float vTwinkle;
      varying float vFade;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * (0.4 + aSeed.y * 0.5) + aSeed.x) * 0.35;
        p.y += sin(uTime * (0.55 + aSeed.y) + aSeed.x * 1.7) * 0.22;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vTwinkle = 0.62 + 0.38 * sin(uTime * (1.3 + aSeed.y * 2.4) + aSeed.x * 7.0);
        vFade = 1.0 - smoothstep(52.0, 72.0, -mv.z);
        float size = uSize * (0.7 + aSeed.y * 1.1);
        gl_PointSize = clamp(size * uPixelRatio * 620.0 / max(1.0, -mv.z), 1.5, 56.0 * uPixelRatio);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vTwinkle;
      varying float vFade;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float core = smoothstep(0.34, 0.02, d);
        float glow = smoothstep(0.5, 0.16, d);
        float alpha = (core * 0.75 + glow * 0.4) * uOpacity * vTwinkle * vFade;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor * (0.75 + 0.55 * vTwinkle), alpha);
      }
    `
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  root.add(motes);

  // O reflexo planar não precisa de detalhes minúsculos/partículas: esconde para poupar preenchimento.
  if (reflection) {
    const hiddenInReflection = [grassInst, stemInst, flowerInst, motes, spray];
    for (const mp of mistPuffs) hiddenInReflection.push(mp.mesh);
    for (const o of hiddenInReflection) reflection.hide(o);
  }

  // --- Aplica paleta do vale escolhido ---
  const _moteDayColor = new THREE.Color(0xffefb8);
  const _moteNightColor = new THREE.Color(0xd9ff8e);
  let currentPalette = makeBiomePalette('vento');
  let nightFactor = 0;

  function applyPalette() {
    const p = currentPalette;
    const nightMul = 1 - nightFactor * 0.42;
    // Escala levemente abaixo de 1.0 sob o sol forte para cores anime nítidas sem estourar bloom!
    const dayCal = 0.84 * nightMul;

    groundMat.color.setHex(p.grassBase).multiplyScalar(dayCal);
    roadMat.color.setHex(p.dirt).multiplyScalar(dayCal);
    cliffMat.color.setHex(p.cliff).multiplyScalar(dayCal);
    cliffDarkMat.color.setHex(p.cliffDark).multiplyScalar(dayCal);
    capMat.color.setHex(p.cap).multiplyScalar(dayCal);
    trunkMat.color.setHex(0x6b4426).multiplyScalar(dayCal);
    plasterMat.color.setHex(0xc2b39c).multiplyScalar(1 - nightFactor * 0.34);
    roofMats[0].color.setHex(p.roofA).multiplyScalar(dayCal);
    roofMats[1].color.setHex(p.roofB).multiplyScalar(dayCal);
    roofMats[2].color.setHex(p.roofC).multiplyScalar(dayCal);
    stoneBridgeMat.color.setHex(0xa8a397).multiplyScalar(dayCal);

    waterUniforms.uShallow.value.setHex(p.waterShallow);
    waterUniforms.uDeep.value.setHex(p.waterDeep);
    waterUniforms.uNight.value = nightFactor;
    wfUniforms.uShallow.value.setHex(p.waterShallow);
    wfUniforms.uDeep.value.setHex(p.waterDeep);
    wfUniforms.uNight.value = nightFactor;

    grassUniforms.uBaseColor.value.setHex(p.grassBase).multiplyScalar(0.88);
    grassUniforms.uTipColor.value.setHex(p.grassLight).multiplyScalar(0.84);
    grassUniforms.uNight.value = nightFactor;

    // Atualiza tintas das folhas volumosas
    const leafColors = [p.leafA, p.leafB, p.leafC];
    for (let i = 0; i < totalLobes; i++) {
      _col.setHex(leafColors[leafSeeds[i]]).multiplyScalar(dayCal);
      canopyInst.setColorAt(i, _col);
    }
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;

    // Janelas/lanternas brilham mais forte à noite
    windowGlowMat.color.setHex(nightFactor > 0.35 ? 0xf2cb72 : 0xdcebf7);
    mistMat.opacity = 0.34 * (1 - nightFactor * 0.45);
    splashMat.opacity = 0.56 * (1 - nightFactor * 0.35);

    // Partículas: pólen dourado de dia, vagalumes verdes à noite.
    moteUniforms.uColor.value.copy(_moteDayColor).lerp(_moteNightColor, nightFactor);
    moteUniforms.uOpacity.value = 0.42 + nightFactor * 0.34;
    moteUniforms.uSize.value = 0.32 + nightFactor * 0.12;
    sprayUniforms.uOpacity.value = 0.5 * (1 - nightFactor * 0.4);
  }

  function setValley(valleyId) {
    currentPalette = makeBiomePalette(valleyId);
    applyPalette();
    return { fogTint: currentPalette.fogTint, fogMix: currentPalette.fogMix };
  }

  function setNight(v) {
    const next = Math.max(0, Math.min(1, Number(v) || 0));
    if (Math.abs(next - nightFactor) < 0.002) return;
    nightFactor = next;
    applyPalette();
  }

  function setPerf({ low = false } = {}) {
    grassInst.count = low ? Math.floor(placedGrass * 0.48) : placedGrass;
    stemInst.count = low ? Math.floor(placedFlowers * 0.55) : placedFlowers;
    flowerInst.count = low ? Math.floor(placedFlowers * 0.55) : placedFlowers;
    syncReflection();
  }

  function setDebugVisible({ water = true, details = true } = {}) {
    for (const m of waterMeshes) m.visible = water;
    wfGroup.visible = water;
    for (const o of [grassInst, stemInst, flowerInst, motes]) o.visible = details;
  }

  let clock = 0;
  const _reflFrustum = new THREE.Frustum();
  const _reflViewProj = new THREE.Matrix4();
  function update(dt) {
    const step = Math.min(0.1, Math.max(0, dt));
    clock += step;
    waterUniforms.uTime.value = clock;
    wfUniforms.uTime.value = clock;
    grassUniforms.uTime.value = clock;
    const dpr = rendererRef ? rendererRef.getPixelRatio() : 1;
    moteUniforms.uTime.value = clock;
    moteUniforms.uPixelRatio.value = dpr;
    sprayUniforms.uTime.value = clock;
    sprayUniforms.uPixelRatio.value = dpr;
    if (reflection) {
      syncReflection();
      if (reflection.enabled) {
        cameraRef.updateMatrixWorld();
        const camMoved = !_lastCamMatrix.equals(cameraRef.matrixWorld);
        if (step > 0 || camMoved) {
          let waterVisible = false;
          _reflViewProj.multiplyMatrices(cameraRef.projectionMatrix, cameraRef.matrixWorldInverse);
          _reflFrustum.setFromProjectionMatrix(_reflViewProj);
          for (const s of waterSpheres) {
            if (_reflFrustum.intersectsSphere(s)) { waterVisible = true; break; }
          }
          if (waterVisible && reflection.render(rendererRef, scene, cameraRef)) _lastCamMatrix.copy(cameraRef.matrixWorld);
        }
      }
    }
    for (const mp of mistPuffs) {
      mp.mesh.position.y = mp.baseY + Math.sin(clock * 2.1 + mp.phase) * 0.3;
      const s = 1 + Math.sin(clock * 1.8 + mp.phase) * 0.14;
      mp.mesh.scale.set(1.35 * s, 0.58 * s, 0.9 * s);
    }
    const spPulse = 1 + Math.sin(clock * 2.6) * 0.06;
    splashRing.scale.set(1.2 * spPulse, 1, 0.65 * spPulse);
    for (let i = 0; i < MOTES_COUNT; i++) {
      const ph = moteSeeds[i * 2];
      const sp = moteSeeds[i * 2 + 1];
      const idx = i * 3;
      motePos[idx] += Math.sin(clock * 0.55 + ph) * sp * step;
      motePos[idx + 1] += Math.cos(clock * 0.72 + ph * 1.3) * 0.16 * step;
      motePos[idx + 2] += Math.cos(clock * 0.48 + ph) * sp * 0.7 * step;
      if (motePos[idx + 1] > 7.6) motePos[idx + 1] = 0.8;
      if (motePos[idx + 1] < 0.6) motePos[idx + 1] = 7.2;
    }
    moteAttr.needsUpdate = true;
  }

  applyPalette();

  return {
    root,
    setValley,
    setNight,
    setPerf,
    setDebugVisible,
    update,
    dispose() {
      if (world?.groundCircles && ownedCircles.length) {
        world.groundCircles = world.groundCircles.filter((c) => !ownedCircles.includes(c));
        ownedCircles.length = 0;
      }
      if (world?.groundEllipses && ownedEllipses.length) {
        world.groundEllipses = world.groundEllipses.filter((e) => !ownedEllipses.includes(e));
        ownedEllipses.length = 0;
      }
      meadowTex?.dispose();
      roadTex?.dispose();
      rockTex?.dispose();
      groundNormal.dispose();
      roadNormal.dispose();
      rockNormal.dispose();
      capNormal.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      sprayGeo.dispose();
      sprayMat.dispose();
      reflection?.dispose();
      toonGrad.dispose();
      scene.remove(root);
    }
  };
}
