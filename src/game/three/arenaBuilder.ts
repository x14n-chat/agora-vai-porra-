import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BiomeDef } from '../data/bosses';
import {
  createArenaGrimeTexture,
  createBannerTexture,
  createGlowSpriteTexture,
  createOrganicStoneTexture,
  createRuneCircleTexture,
  createShieldTexture,
  createSmokePuffTexture,
  createSoilTexture,
  createStoneFloorTexture,
} from './textures';

export interface ArenaCollider {
  x: number;
  z: number;
  r: number;
}

export interface BuiltArenaCore {
  group: THREE.Group;
  particles: THREE.Points;
  colliders: ArenaCollider[];
  arenaRadius: number;
  disposables: Array<{ dispose: () => void }>;
  fogColor: number;
  skyTop: number;
  skyHorizon: number;
  keyColor: number;
  hemiSky: number;
  hemiGround: number;
  markDisposed: () => void;
  setGateOpen: (open: boolean) => void;
  update: (dt: number, elapsed: number) => void;
}

const natureLoader = new GLTFLoader();
const natureCache = new Map<string, Promise<THREE.Group>>();

function loadNatureModel(filename: string): Promise<THREE.Group> {
  let p = natureCache.get(filename);
  if (!p) {
    p = natureLoader
      .loadAsync(`/models/nature/${filename}`)
      .then((gltf) => gltf.scene)
      .catch((err) => {
        natureCache.delete(filename);
        throw err;
      });
    natureCache.set(filename, p);
  }
  return p;
}

function detRand(seed: number): number {
  const s = Math.sin(seed * 91.345 + 47.21) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Forces every imported nature material to be rich, natural, and matte (zero plastic shine).
 */
function makeMatteNatureClone(
  proto: THREE.Group,
  tintHex?: number,
  tintAmt = 0,
  castShadow = true,
): THREE.Group {
  const clone = proto.clone(true);
  const tint = tintHex !== undefined ? new THREE.Color(tintHex) : null;
  clone.traverse((o: any) => {
    if (!o.isMesh) return;
    o.castShadow = castShadow;
    o.receiveShadow = true;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const mapped = list.map((m: any) => {
      if (!m) return m;
      const cm = m.clone();
      if ('roughness' in cm) cm.roughness = Math.max(0.88, cm.roughness ?? 0.92);
      if ('metalness' in cm) cm.metalness = Math.min(0.03, cm.metalness ?? 0);
      if ('envMapIntensity' in cm) cm.envMapIntensity = 0.18;
      if (tint && tintAmt > 0 && cm.color) {
        cm.color.lerp(tint, tintAmt);
      }
      if (cm.transparent || /leaf|leaves|grass|fern|bush|flower|petal|clover|plant/i.test(cm.name || o.name || '')) {
        cm.alphaTest = 0.35;
        cm.side = THREE.DoubleSide;
      }
      return cm;
    });
    o.material = Array.isArray(o.material) ? mapped : mapped[0];
  });
  return clone;
}

/**
 * Smooth organic displaced rock boulder or craggy stratified cliff outcrop.
 */
function buildOrganicBoulder(
  radius: number,
  seed: number,
  mat: THREE.Material,
  flattenY = 0.72,
  detail = 2,
): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const strata = 0.06 * Math.sin(y * 5.2 + seed);
    const n =
      0.86 +
      strata +
      0.16 * Math.sin(x * 2.1 + seed) * Math.cos(z * 1.9 - seed * 0.7) +
      0.1 * Math.cos(y * 2.6 + x * 1.4 + seed * 1.3);
    pos.setXYZ(i, x * n, y * n * flattenY, z * n);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Sculpted LatheGeometry classical stone column (rounded plinth, entasis shaft, torus necking, carved capital).
 */
function buildSculptedColumn(height: number, radius: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const h = Math.max(2.6, height);
  const r = radius;
  const pts = [
    new THREE.Vector2(r * 1.56, 0),
    new THREE.Vector2(r * 1.56, 0.24),
    new THREE.Vector2(r * 1.34, 0.34),
    new THREE.Vector2(r * 1.42, 0.48),
    new THREE.Vector2(r * 1.22, 0.62),
    new THREE.Vector2(r * 1.06, 0.78),
    new THREE.Vector2(r * 1.02, h * 0.42),
    new THREE.Vector2(r * 0.88, h * 0.88),
    new THREE.Vector2(r * 0.96, h * 0.92),
    new THREE.Vector2(r * 1.24, h * 0.98),
    new THREE.Vector2(r * 1.42, h + 0.14),
    new THREE.Vector2(r * 1.34, h + 0.3),
    new THREE.Vector2(0.01, h + 0.32),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.04, 0.055, 8, 20), mat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = h * 0.56;
  const neck = new THREE.Mesh(new THREE.TorusGeometry(r * 0.94, 0.048, 8, 20), mat);
  neck.rotation.x = Math.PI / 2;
  neck.position.y = h * 0.88;
  g.add(ring, neck);
  return g;
}

/**
 * Weathered broken stone column stump for organic ruin asymmetry.
 */
function buildBrokenColumn(height: number, radius: number, seed: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const r = radius;
  const pts = [
    new THREE.Vector2(r * 1.5, 0),
    new THREE.Vector2(r * 1.5, 0.22),
    new THREE.Vector2(r * 1.28, 0.34),
    new THREE.Vector2(r * 1.36, 0.46),
    new THREE.Vector2(r * 1.08, 0.64),
    new THREE.Vector2(r * 0.98, height),
    new THREE.Vector2(0.01, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > height - 0.12) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const jag = Math.sin(Math.atan2(z, x) * 3 + seed) * 0.26 + Math.cos(Math.atan2(z, x) * 5 - seed) * 0.14;
      pos.setY(i, y + jag);
    }
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return g;
}

/**
 * Fallen weathered fluted column drum lying half-buried outside the curb.
 */
function buildFallenDrum(length: number, radius: number, mat: THREE.Material): THREE.Mesh {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(radius * 0.96, 0.03),
    new THREE.Vector2(radius * 1.02, length * 0.12),
    new THREE.Vector2(radius * 0.98, length * 0.88),
    new THREE.Vector2(radius * 0.92, length * 0.97),
    new THREE.Vector2(0.01, length),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.rotateZ(Math.PI / 2);
  geo.translate(-length * 0.5, 0, 0);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Sculpted hooded stone guardian warrior sentinel statue (zero blocky boxes, composite carved granite!).
 */
function buildGuardianStatue(stoneMat: THREE.Material, trimMat: THREE.Material, scale = 1.0): THREE.Group {
  const g = new THREE.Group();

  // Octagonal beveled plinth pedestal
  const plinth = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(1.08, 0),
        new THREE.Vector2(1.04, 0.28),
        new THREE.Vector2(0.84, 0.42),
        new THREE.Vector2(0.76, 1.05),
        new THREE.Vector2(0.92, 1.24),
        new THREE.Vector2(0.01, 1.28),
      ],
      8,
    ),
    trimMat,
  );
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Flowing carved robe torso & armored chest
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.68, 1.24),
        new THREE.Vector2(0.56, 1.72),
        new THREE.Vector2(0.46, 2.38),
        new THREE.Vector2(0.58, 3.05),
        new THREE.Vector2(0.48, 3.38),
        new THREE.Vector2(0.24, 3.55),
        new THREE.Vector2(0.01, 3.58),
      ],
      14,
    ),
    stoneMat,
  );
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Carved stone pauldrons framing the broad shoulders
  [-0.54, 0.54].forEach((ox) => {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), trimMat);
    pauldron.scale.set(1.05, 0.85, 0.92);
    pauldron.position.set(ox, 3.12, 0.04);
    pauldron.castShadow = true;
    g.add(pauldron);
  });

  // Bowed hooded cowl & shadowed carved helm (pivoted at neck base so tilt stays flush on shoulders!)
  const hoodGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.36, 0),
      new THREE.Vector2(0.34, 0.3),
      new THREE.Vector2(0.24, 0.54),
      new THREE.Vector2(0.08, 0.68),
      new THREE.Vector2(0.01, 0.7),
    ],
    12,
  );
  const hood = new THREE.Mesh(hoodGeo, stoneMat);
  hood.position.set(0, 3.42, 0.02);
  hood.rotation.x = 0.16;
  hood.castShadow = true;
  g.add(hood);

  // Resting carved greatsword planted vertically directly in front of the statue
  const swordBlade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.95, 4), trimMat);
  swordBlade.scale.set(1.15, 1, 0.35);
  swordBlade.rotation.z = Math.PI;
  swordBlade.position.set(0, 2.2, 0.56);
  swordBlade.castShadow = true;
  g.add(swordBlade);

  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 12, Math.PI), trimMat);
  guard.rotation.z = Math.PI;
  guard.position.set(0, 3.18, 0.56);
  g.add(guard);

  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.45, 8), stoneMat);
  hilt.position.set(0, 3.36, 0.56);
  g.add(hilt);

  // Folded carved stone forearms resting on pommel
  [-0.36, 0.36].forEach((ox) => {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox * 1.45, 3.04, 0.06),
      new THREE.Vector3(ox * 1.15, 2.86, 0.34),
      new THREE.Vector3(ox * 0.22, 3.14, 0.56),
    ]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 8, 0.13, 8, false), stoneMat);
    arm.castShadow = true;
    g.add(arm);
  });

  g.scale.setScalar(scale);
  return g;
}

/**
 * Weathered carved stone sarcophagus / memorial stele tucked outside the curb among trees.
 */
function buildMemorialSarcophagus(stoneMat: THREE.Material, trimMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const baseShape = new THREE.Shape();
  baseShape.moveTo(-0.56, -1.08);
  baseShape.lineTo(0.56, -1.08);
  baseShape.lineTo(0.68, 0);
  baseShape.lineTo(0.52, 1.08);
  baseShape.lineTo(-0.52, 1.08);
  baseShape.lineTo(-0.68, 0);
  baseShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.54,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  bodyGeo.rotateX(Math.PI / 2);
  bodyGeo.translate(0, 0.62, 0);
  const body = new THREE.Mesh(bodyGeo, stoneMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Slightly shifted gabled lid for natural ancient weathering
  const lidGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  lidGeo.rotateX(Math.PI / 2);
  lidGeo.translate(0.06, 0.86, 0.04);
  const lid = new THREE.Mesh(lidGeo, trimMat);
  lid.rotation.y = 0.09;
  lid.castShadow = true;
  lid.receiveShadow = true;
  g.add(lid);

  return g;
}

/**
 * Swaying forged-iron hanging cage lantern on curved scroll bracket.
 */
function buildHangingLantern(
  ironMat: THREE.Material,
  glowColor: number,
): { group: THREE.Group; swayPivot: THREE.Group; glowMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const bracketCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.25, 0.58),
    new THREE.Vector3(0, 0.16, 0.92),
  ]);
  const bracket = new THREE.Mesh(new THREE.TubeGeometry(bracketCurve, 10, 0.042, 7, false), ironMat);
  bracket.castShadow = true;
  g.add(bracket);

  const swayPivot = new THREE.Group();
  swayPivot.position.set(0, 0.16, 0.9);
  g.add(swayPivot);

  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.45, 6), ironMat);
  chain.position.y = -0.22;
  swayPivot.add(chain);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 6), ironMat);
  cap.position.y = -0.5;
  swayPivot.add(cap);

  const glowMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 0.72,
    roughness: 0.65,
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.3, 8), glowMat);
  core.position.y = -0.74;
  swayPivot.add(core);

  const bottom = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 6), ironMat);
  bottom.rotation.z = Math.PI;
  bottom.position.y = -0.94;
  swayPivot.add(bottom);

  return { group: g, swayPivot, glowMat };
}

/**
 * Draped woody ivy tendril vine + instanced matte leaf cluster cards hugging ruined stone arches/columns.
 */
function addIvyCluster(
  parent: THREE.Group,
  points: THREE.Vector3[],
  vineMat: THREE.Material,
  leafGeo: THREE.BufferGeometry,
  leafMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  seed: number,
): void {
  const curve = new THREE.CatmullRomCurve3(points);
  const vineGeo = new THREE.TubeGeometry(curve, 14, 0.045, 6, false);
  const vine = new THREE.Mesh(vineGeo, vineMat);
  vine.castShadow = true;
  parent.add(vine);
  disposables.push(vineGeo);

  const leafCount = 26;
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < leafCount; i++) {
    const t = i / (leafCount - 1);
    const p = curve.getPoint(t);
    const ox = (detRand(seed + i * 3.1) - 0.5) * 0.42;
    const oy = (detRand(seed + i * 5.7) - 0.5) * 0.32;
    const oz = (detRand(seed + i * 8.2) - 0.5) * 0.42;
    dummy.position.set(p.x + ox, p.y + oy, p.z + oz);
    dummy.rotation.set(
      detRand(seed + i * 1.3) * Math.PI,
      detRand(seed + i * 4.4) * Math.PI * 2,
      detRand(seed + i * 7.1) * Math.PI,
    );
    const s = 0.72 + detRand(seed + i * 2.9) * 0.65;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
  }
  leaves.instanceMatrix.needsUpdate = true;
  parent.add(leaves);
  disposables.push(leaves);
}

/**
 * Soft slanted atmospheric dusk god-ray beam shader (pure volumetric scatter, zero neon!).
 */
function createGodRayMaterial(tintHex: number): THREE.ShaderMaterial {
  const col = new THREE.Color(tintHex).lerp(new THREE.Color(0xf6e6cc), 0.45);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uColor: { value: col },
      uOpacity: { value: 0.085 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float edge = pow(abs(dot(vNormal, vViewDir)), 1.75);
        float verticalFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float shimmer = 0.85 + 0.15 * sin(uTime * 0.45 + vUv.x * 6.28);
        float alpha = edge * verticalFade * uOpacity * shimmer;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

interface AnimatedBrazier {
  flames: THREE.Mesh[];
  light?: THREE.PointLight;
  baseLightIntensity: number;
  smokeOrigin: THREE.Vector3;
  phase: number;
}

/**
 * Forged dark-iron standing brazier with matte charcoal bed, animated flame tongues & optional subtle warm light.
 */
function buildIronBrazier(
  ironMat: THREE.Material,
  coalMat: THREE.Material,
  flameMat: THREE.Material,
  flameColor: number,
  worldPos: THREE.Vector3,
  addLight: boolean,
  phase: number,
): { group: THREE.Group; anim: AnimatedBrazier } {
  const g = new THREE.Group();
  g.position.copy(worldPos);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.58, 0, Math.sin(a) * 0.58),
      new THREE.Vector3(Math.cos(a) * 0.42, 0.55, Math.sin(a) * 0.42),
      new THREE.Vector3(Math.cos(a) * 0.24, 1.08, Math.sin(a) * 0.24),
    ]);
    const leg = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.048, 7, false), ironMat);
    leg.castShadow = true;
    g.add(leg);
  }
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.032, 6, 18), ironMat);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = 0.56;
  g.add(hoop);

  const bowlPts = [
    new THREE.Vector2(0.01, 0.96),
    new THREE.Vector2(0.28, 1.0),
    new THREE.Vector2(0.52, 1.18),
    new THREE.Vector2(0.6, 1.4),
    new THREE.Vector2(0.52, 1.42),
    new THREE.Vector2(0.43, 1.24),
    new THREE.Vector2(0.01, 1.16),
  ];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 16), ironMat);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  g.add(bowl);

  const embers = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), coalMat);
  embers.scale.set(1, 0.42, 1);
  embers.position.y = 1.27;
  g.add(embers);

  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(
      new THREE.ConeGeometry(0.085 + (i % 2) * 0.028, 0.34 + (i === 0 ? 0.14 : i * 0.04), 7),
      flameMat,
    );
    const ox = i === 0 ? 0 : Math.cos((i / 3) * Math.PI * 2) * 0.12;
    const oz = i === 0 ? 0 : Math.sin((i / 3) * Math.PI * 2) * 0.12;
    f.position.set(ox, 1.44, oz);
    f.userData = { baseScaleY: 0.9 + (i === 0 ? 0.25 : 0.05), baseRotZ: (i - 1.5) * 0.12, offset: i * 1.6 };
    g.add(f);
    flames.push(f);
  }

  let light: THREE.PointLight | undefined;
  const baseLightIntensity = 1.45;
  if (addLight) {
    light = new THREE.PointLight(flameColor, baseLightIntensity, 11.5, 2.0);
    light.position.set(0, 1.85, 0);
    g.add(light);
  }

  return {
    group: g,
    anim: {
      flames,
      light,
      baseLightIntensity,
      smokeOrigin: new THREE.Vector3(worldPos.x, 1.72, worldPos.z),
      phase,
    },
  };
}

/**
 * Curved low stone retaining wall segment using ExtrudeGeometry along a circular arc.
 */
function buildCurvedWallArc(
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
  height: number,
  mat: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape();
  const segs = Math.max(8, Math.round((endAngle - startAngle) * 16));
  for (let i = 0; i <= segs; i++) {
    const a = startAngle + (i / segs) * (endAngle - startAngle);
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = startAngle + (i / segs) * (endAngle - startAngle);
    shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, height, 0);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Individual sculpted beveled irregular flagstone relief resting subtly near perimeter seams.
 */
function buildReliefFlagstone(radius: number, seed: number, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  const sides = 6 + Math.floor(detRand(seed) * 3);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const r = radius * (0.76 + detRand(seed + i * 3.7) * 0.34);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.03, 0);
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  m.castShadow = true;
  return m;
}

/**
 * Embedded battered sword for battlefield graveyard outside the inner duel lane.
 */
function buildEmbeddedSword(
  steelMat: THREE.Material,
  ironMat: THREE.Material,
  leatherMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.075, 0);
  bladeShape.lineTo(0.075, 0);
  bladeShape.lineTo(0.052, 1.45);
  bladeShape.lineTo(0, 1.66);
  bladeShape.lineTo(-0.052, 1.45);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.01,
    bevelSegments: 1,
  });
  bladeGeo.translate(0, 0, -0.011);
  const blade = new THREE.Mesh(bladeGeo, steelMat);
  blade.castShadow = true;
  g.add(blade);

  const guardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 1.56, 0),
    new THREE.Vector3(-0.14, 1.46, 0),
    new THREE.Vector3(0.14, 1.46, 0),
    new THREE.Vector3(0.34, 1.56, 0),
  ]);
  const guard = new THREE.Mesh(new THREE.TubeGeometry(guardCurve, 10, 0.036, 7, false), ironMat);
  guard.castShadow = true;
  g.add(guard);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.42, 8), leatherMat);
  grip.position.y = 1.68;
  g.add(grip);

  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), ironMat);
  pommel.position.y = 1.92;
  g.add(pommel);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Embedded weathered iron-tipped war spear.
 */
function buildEmbeddedSpear(woodMat: THREE.Material, steelMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 2.75, 7), woodMat);
  shaft.position.y = 1.37;
  shaft.castShadow = true;
  g.add(shaft);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.46, 4), steelMat);
  tip.scale.set(0.65, 1, 1.25);
  tip.position.y = 2.86;
  tip.castShadow = true;
  g.add(tip);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Curved forged-iron linked chain using a single InstancedMesh along a catenary curve.
 */
function addCatenaryChain(
  parent: THREE.Group,
  pA: THREE.Vector3,
  pB: THREE.Vector3,
  sag: number,
  linkGeo: THREE.BufferGeometry,
  ironMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): void {
  const mid = pA.clone().lerp(pB, 0.5);
  mid.y -= sag;
  const curve = new THREE.CatmullRomCurve3([pA, mid, pB]);
  const length = curve.getLength();
  const linkSpacing = 0.21;
  const count = Math.max(6, Math.floor(length / linkSpacing));
  const inst = new THREE.InstancedMesh(linkGeo, ironMat, count);
  inst.castShadow = true;

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const quatAlign = new THREE.Quaternion();
  const quatTwist = new THREE.Quaternion();
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    dummy.position.copy(pt);
    quatAlign.setFromUnitVectors(up, tan);
    quatTwist.setFromAxisAngle(xAxis, (i % 2) * (Math.PI / 2));
    dummy.quaternion.copy(quatAlign).multiply(quatTwist);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
  disposables.push(inst);
}

/**
 * Articulated silhouette raven/crow circling high above the distant ruined citadel.
 */
interface AnimatedBird {
  root: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  orbitR: number;
  baseY: number;
  speed: number;
  phase: number;
}

function buildSilhouetteBird(
  bodyGeo: THREE.BufferGeometry,
  wingGeo: THREE.BufferGeometry,
  mat: THREE.Material,
): { root: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh } {
  const root = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, mat);
  body.rotation.x = Math.PI / 2;
  root.add(body);

  const wingL = new THREE.Mesh(wingGeo, mat);
  const wingR = new THREE.Mesh(wingGeo, mat);
  wingR.scale.x = -1;
  root.add(wingL, wingR);

  return { root, wingL, wingR };
}

/**
 * Custom Rayleigh-inspired atmospheric sky dome shader with soft dusk clouds and diffused horizon halo.
 */
function createAtmosphericSkyMaterial(topHex: number, horizonHex: number): THREE.ShaderMaterial {
  const topCol = new THREE.Color(topHex);
  const horCol = new THREE.Color(horizonHex);
  const nadirCol = topCol.clone().multiplyScalar(0.32);
  const sunTint = horCol.clone().lerp(new THREE.Color(0xf6e6cf), 0.45);
  const cloudTint = horCol.clone().lerp(new THREE.Color(0xe6d8cb), 0.28);

  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: topCol },
      uHorizonColor: { value: horCol },
      uNadirColor: { value: nadirCol },
      uSunColor: { value: sunTint },
      uCloudColor: { value: cloudTint },
      uSunDir: { value: new THREE.Vector3(0.24, 0.26, -0.94).normalize() },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uNadirColor;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        float skyFactor = pow(max(h, 0.0), 0.54);
        vec3 col = mix(uHorizonColor, uTopColor, skyFactor);
        if (h < 0.0) {
          col = mix(uHorizonColor, uNadirColor, pow(min(-h * 2.2, 1.0), 0.7));
        }

        float sunAmt = max(dot(dir, uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 9.0) * 0.28;
        col += uSunColor * pow(sunAmt, 60.0) * 0.16;

        if (h > 0.01) {
          vec2 cloudUv = dir.xz / (h + 0.28) * 1.15 + vec2(uTime * 0.008, uTime * 0.003);
          float c1 = fbm(cloudUv);
          float c2 = fbm(cloudUv * 2.1 - vec2(uTime * 0.012, 0.0));
          float cloudMask = smoothstep(0.45, 0.78, c1 * 0.65 + c2 * 0.35);
          cloudMask *= smoothstep(0.01, 0.18, h) * (1.0 - smoothstep(0.55, 0.92, h));
          col = mix(col, uCloudColor, cloudMask * 0.38);
        }

        float mist = exp(-abs(h) * 8.0) * 0.22;
        col = mix(col, uHorizonColor, mist);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Continuous rolling hillside terrain ring around the stone courtyard fading into atmospheric fog.
 */
function buildHorizonHills(
  innerR: number,
  outerR: number,
  mat: THREE.Material,
  biomeIdx: number,
): THREE.Mesh {
  const radialSegs = 30;
  const thetaSegs = 96;
  const geo = new THREE.RingGeometry(innerR, outerR, thetaSegs, radialSegs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const seed = biomeIdx * 13.7;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    const t = Math.max(0, (r - innerR) / (outerR - innerR));
    const ridge =
      Math.pow(t, 1.42) * 22.0 +
      Math.sin(a * 5 + seed) * 4.4 * t +
      Math.cos(a * 9 - seed * 0.6) * 2.5 * t +
      Math.sin(r * 0.09 + a * 3) * 2.1 * Math.min(1, t * 2);
    const northDip = z < -14 ? Math.max(0.32, 1 - Math.exp(-Math.pow(x / 22, 2)) * 0.48) : 1;
    const h = t < 0.03 ? -0.18 : -0.15 + ridge * northDip;
    pos.setY(i, h);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

/**
 * Distant mountain silhouettes, ruined aqueduct arches & flickering watchtower signal fires.
 */
function buildDistantHorizonSilhouettes(
  arenaRadius: number,
  stoneMat: THREE.Material,
  mountainMat: THREE.Material,
  flameMat: THREE.Material,
  biomeIdx: number,
): { group: THREE.Group; distantFlames: THREE.Mesh[] } {
  const g = new THREE.Group();
  const distantFlames: THREE.Mesh[] = [];
  const seed = biomeIdx * 7.3;

  const peaks = 30;
  for (let i = 0; i < peaks; i++) {
    const a = (i / peaks) * Math.PI * 2 + detRand(i * 3.1) * 0.1;
    if (Math.sin(a) < -0.92 && Math.abs(Math.cos(a)) < 0.25) continue;
    const dist = 76 + detRand(i * 5.7) * 26;
    const h = 18 + detRand(i * 9.3) * 28;
    const rad = 11 + detRand(i * 4.2) * 14;
    const mGeo = new THREE.ConeGeometry(rad, h, 7);
    const pos = mGeo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const py = pos.getY(k);
      if (py < h * 0.45) {
        const px = pos.getX(k);
        const pz = pos.getZ(k);
        const j = 0.8 + 0.35 * detRand(k * 1.7 + i * 11 + seed);
        pos.setXYZ(k, px * j, py, pz * j);
      }
    }
    mGeo.computeVertexNormals();
    const peak = new THREE.Mesh(mGeo, mountainMat);
    peak.position.set(Math.cos(a) * dist, h * 0.35 - 3, Math.sin(a) * dist);
    peak.rotation.y = detRand(i * 2.9) * Math.PI * 2;
    g.add(peak);
  }

  const spanConfigs = [
    { startAngle: Math.PI * 1.08, count: 5, dist: arenaRadius + 30, scale: 1.0 },
    { startAngle: Math.PI * 1.72, count: 4, dist: arenaRadius + 32, scale: 0.92 },
  ];
  for (const cfg of spanConfigs) {
    for (let s = 0; s < cfg.count; s++) {
      const a = cfg.startAngle + s * 0.11;
      const x = Math.cos(a) * cfg.dist;
      const z = Math.sin(a) * cfg.dist;
      const pier = new THREE.Group();
      pier.position.set(x, -0.5, z);
      pier.lookAt(0, -0.5, 0);
      pier.scale.setScalar(cfg.scale);

      const pH = s === cfg.count - 1 ? 8.5 : 13.5;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, pH, 10), stoneMat);
      col.position.y = pH * 0.5;
      pier.add(col);

      if (s < cfg.count - 1) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.55, 8, 18, Math.PI), stoneMat);
        arch.position.set(2.55, 11.2, 0);
        pier.add(arch);
      }

      // Item 16: Distant flickering watchtower signal beacon atop first pier of each ruin span
      if (s === 0) {
        const beacon = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.65, 6), flameMat);
        beacon.position.y = pH + 0.95;
        beacon.userData = { offset: x * 0.15 };
        pier.add(beacon);
        distantFlames.push(beacon);
      }

      g.add(pier);
    }
  }

  return { group: g, distantFlames };
}

/**
 * Computes the walkable elevation of the full north sanctuary staircase & landing.
 */
export function getNorthStairHeight(x: number, z: number, arenaRadius: number): number {
  if (Math.abs(x) > 3.7) return 0;
  const stairStartZ = -(arenaRadius - 0.3);
  const stairEndZ = -(arenaRadius + 3.45);
  if (z >= stairStartZ) return 0;
  if (z <= stairEndZ) return 1.2;
  const t = (stairStartZ - z) / (stairStartZ - stairEndZ);
  return Math.max(0, Math.min(1.2, t * 1.2));
}

/**
 * Resolves solid circular collision against both the arena perimeter curb and every solid prop.
 * When allowNorthGate is true (after defeating the boss), the wide north stair corridor opens.
 */
export function resolveArenaCollision(
  pos: THREE.Vector3,
  entityRadius: number,
  arenaRadius: number,
  colliders: ArenaCollider[],
  allowNorthGate = false,
): void {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const minDist = c.r + entityRadius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const nz = dz / dist;
      pos.x = c.x + nx * minDist;
      pos.z = c.z + nz * minDist;
    }
  }
  const inNorthCorridor = allowNorthGate && Math.abs(pos.x) < 3.05 && pos.z < -(arenaRadius - 2.2);
  if (inNorthCorridor) {
    pos.x = Math.max(-2.95, Math.min(2.95, pos.x));
    pos.z = Math.max(-(arenaRadius + 4.4), pos.z);
    return;
  }
  const maxR = Math.max(1, arenaRadius - entityRadius);
  const r = Math.hypot(pos.x, pos.z);
  if (r > maxR) {
    pos.x *= maxR / r;
    pos.z *= maxR / r;
  }
}

function getBiomeNaturePack(biomeIndex: number): {
  trees: string[];
  accentTint: number;
  tintAmt: number;
  monolithStyle: 'ash' | 'glacial' | 'storm' | 'basalt';
} {
  if (biomeIndex === 2) {
    return {
      trees: ['Pine_1.gltf', 'Pine_2.gltf', 'DeadTree_3.gltf'],
      accentTint: 0xc8d8e6,
      tintAmt: 0.42,
      monolithStyle: 'glacial',
    };
  }
  if (biomeIndex === 1 || biomeIndex === 5) {
    return {
      trees: ['Pine_1.gltf', 'TwistedTree_4.gltf', 'CommonTree_2.gltf'],
      accentTint: 0x6b8580,
      tintAmt: 0.22,
      monolithStyle: 'storm',
    };
  }
  if (biomeIndex === 0 || biomeIndex === 7 || biomeIndex === 8) {
    return {
      trees: ['TwistedTree_1.gltf', 'TwistedTree_2.gltf', 'DeadTree_1.gltf'],
      accentTint: 0x5c534c,
      tintAmt: 0.3,
      monolithStyle: biomeIndex === 8 ? 'basalt' : 'ash',
    };
  }
  return {
    trees: ['CommonTree_1.gltf', 'TwistedTree_2.gltf', 'CommonTree_3.gltf'],
    accentTint: 0x7c7868,
    tintAmt: 0.16,
    monolithStyle: biomeIndex === 4 ? 'storm' : 'basalt',
  };
}

interface AnimatedBanner {
  geo: THREE.PlaneGeometry;
  basePos: Float32Array;
  phase: number;
}

interface SmokePuff {
  sprite: THREE.Sprite;
  origin: THREE.Vector3;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
  riseSpeed: number;
}

/**
 * Builds the ultra-detailed, grounded, matte, organic, collision-solid 3D courtyard arena
 * with true tangent-space normal maps, carved statues, hanging ivy, god-rays, circling birds & ember drafts.
 */
export function buildOrganicArena(
  kind: 'arena' | 'hub' | 'trial',
  biome: BiomeDef,
  maxAniso = 4,
): BuiltArenaCore {
  const group = new THREE.Group();
  const colliders: ArenaCollider[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const arenaRadius = kind === 'hub' ? 15.8 : 14.8;
  let disposed = false;

  const animatedBanners: AnimatedBanner[] = [];
  const animatedBraziers: AnimatedBrazier[] = [];
  const smokePuffs: SmokePuff[] = [];
  const fogRibbons: THREE.Mesh[] = [];
  const swayLanterns: Array<{ pivot: THREE.Group; glowMat: THREE.MeshStandardMaterial; phase: number }> = [];
  const birds: AnimatedBird[] = [];
  const godRayMats: THREE.ShaderMaterial[] = [];

  // Post-boss sanctuary gate portal animation refs
  let gateOpen = false;
  let gateBlend = 0;
  let gatePortalMat: THREE.ShaderMaterial | null = null;
  let gatePortalMesh: THREE.Mesh | null = null;
  let gateLight: THREE.PointLight | null = null;
  let gateBeaconGroup: THREE.Group | null = null;
  const guideChevrons: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];

  // Atmospheric Sky Dome Shader
  const skyMat = createAtmosphericSkyMaterial(biome.skyTop, biome.skyHorizon);
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(132, 32, 20), skyMat);
  group.add(skyDome);
  disposables.push(skyMat, skyDome.geometry);

  // ------------------------------------------------------------------
  // Round 2 #1 & #3: 1024x1024 Stone Floor PBR Set with TRUE Tangent-Space normalMap & moss seams
  // ------------------------------------------------------------------
  const floorTex = createStoneFloorTexture(biome.groundColor, biome.groundAccent, maxAniso);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    normalMap: floorTex.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  const floorMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaRadius + 1.85, arenaRadius + 2.35, 0.52, 64),
    floorMat,
  );
  floorMesh.position.y = -0.26;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);
  disposables.push(
    floorTex.map,
    floorTex.bumpMap,
    floorTex.normalMap,
    floorTex.roughnessMap,
    floorMat,
    floorMesh.geometry,
  );

  // ------------------------------------------------------------------
  // Round 2 #2: Carved Masonry Stone PBR Set with TRUE Tangent-Space normalMap & roughnessMap
  // ------------------------------------------------------------------
  const stoneTex = createOrganicStoneTexture(biome.pillarColor, maxAniso);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: stoneTex.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });
  const trimStoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: stoneTex.roughnessMap,
    color: new THREE.Color(biome.pillarColor).lerp(new THREE.Color(0xcabfae), 0.24),
    roughness: 0.91,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: stoneTex.roughnessMap,
    color: new THREE.Color(biome.pillarColor).multiplyScalar(0.68),
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const terraceMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaRadius + 2.7, arenaRadius + 3.8, 0.68, 64),
    darkStoneMat,
  );
  terraceMesh.position.y = -0.58;
  terraceMesh.receiveShadow = true;
  group.add(terraceMesh);
  disposables.push(
    stoneTex.map,
    stoneTex.bumpMap,
    stoneTex.normalMap,
    stoneTex.roughnessMap,
    stoneMat,
    trimStoneMat,
    darkStoneMat,
    terraceMesh.geometry,
  );

  // Grime overlay + chiseled matte compass medallion
  const grimeTex = createArenaGrimeTexture(biome.groundAccent, maxAniso);
  const grimeMat = new THREE.MeshStandardMaterial({
    map: grimeTex,
    transparent: true,
    opacity: 0.92,
    roughness: 0.97,
    metalness: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const grimePlane = new THREE.Mesh(new THREE.CircleGeometry(arenaRadius + 0.35, 64), grimeMat);
  grimePlane.rotation.x = -Math.PI / 2;
  grimePlane.position.y = 0.008;
  grimePlane.receiveShadow = true;
  group.add(grimePlane);
  disposables.push(grimeTex, grimeMat, grimePlane.geometry);

  const runeTex = createRuneCircleTexture(biome.groundAccent, maxAniso);
  const runeMat = new THREE.MeshStandardMaterial({
    map: runeTex,
    transparent: true,
    opacity: kind === 'hub' ? 0.56 : 0.46,
    roughness: 0.95,
    metalness: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const runePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(kind === 'hub' ? 19 : 14.5, kind === 'hub' ? 19 : 14.5),
    runeMat,
  );
  runePlane.rotation.x = -Math.PI / 2;
  runePlane.position.y = 0.015;
  runePlane.receiveShadow = true;
  group.add(runePlane);
  disposables.push(runeTex, runeMat, runePlane.geometry);

  // Chiseled circular inner duel drainage groove marking dodge range visually
  const grooveR = kind === 'hub' ? 11.4 : 10.6;
  const grooveMesh = new THREE.Mesh(new THREE.RingGeometry(grooveR - 0.16, grooveR + 0.16, 72), darkStoneMat);
  grooveMesh.rotation.x = -Math.PI / 2;
  grooveMesh.position.y = 0.011;
  grooveMesh.receiveShadow = true;
  const grooveRim = new THREE.Mesh(new THREE.RingGeometry(grooveR + 0.16, grooveR + 0.34, 72), trimStoneMat);
  grooveRim.rotation.x = -Math.PI / 2;
  grooveRim.position.y = 0.012;
  grooveRim.receiveShadow = true;
  group.add(grooveMesh, grooveRim);
  disposables.push(grooveMesh.geometry, grooveRim.geometry);

  // Shared matte metals, woods, foliage & horizon materials
  const soilTex = createSoilTexture(
    new THREE.Color(biome.groundColor).lerp(new THREE.Color(0x3a4035), 0.42).getHex(),
    maxAniso,
  );
  const hillMat = new THREE.MeshStandardMaterial({
    map: soilTex,
    roughness: 0.98,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2a2729,
    roughness: 0.78,
    metalness: 0.48,
    envMapIntensity: 0.25,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x6f5d44,
    roughness: 0.74,
    metalness: 0.42,
    envMapIntensity: 0.26,
  });
  const rustedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x524c48,
    roughness: 0.82,
    metalness: 0.38,
    envMapIntensity: 0.22,
  });
  const agedWoodMat = new THREE.MeshStandardMaterial({
    color: 0x4b3b2f,
    roughness: 0.93,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3b2820,
    roughness: 0.92,
    metalness: 0.0,
  });
  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x3d382d,
    roughness: 0.95,
    metalness: 0.0,
  });
  const ivyLeafMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x415238).lerp(new THREE.Color(biome.groundAccent), 0.1),
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.14,
  });
  const birdMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(biome.fogColor).multiplyScalar(0.32),
    side: THREE.DoubleSide,
  });
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0x2b1d18,
    emissive: biome.index === 2 || biome.index === 1 ? 0x1d4ed8 : 0x9a3412,
    emissiveIntensity: 0.62,
    roughness: 0.95,
  });
  const warmFlameColor = biome.index === 2 || biome.index === 1 ? 0x7dd3fc : 0xf59e0b;
  const flameMat = new THREE.MeshBasicMaterial({
    color: warmFlameColor,
    transparent: true,
    opacity: 0.78,
  });
  const mountainMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(biome.fogColor).lerp(new THREE.Color(biome.pillarColor), 0.38),
    roughness: 0.98,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const ivyLeafGeo = new THREE.PlaneGeometry(0.34, 0.24);
  disposables.push(
    soilTex,
    hillMat,
    ironMat,
    bronzeMat,
    rustedSteelMat,
    agedWoodMat,
    leatherMat,
    vineMat,
    ivyLeafMat,
    birdMat,
    coalMat,
    flameMat,
    mountainMat,
    ivyLeafGeo,
  );

  // Rolling horizon hills + distant mountain silhouettes + watchtower beacons
  const hills = buildHorizonHills(arenaRadius + 1.2, 126, hillMat, biome.index);
  group.add(hills);
  disposables.push(hills.geometry);

  const horizon = buildDistantHorizonSilhouettes(arenaRadius, darkStoneMat, mountainMat, flameMat, biome.index);
  group.add(horizon.group);
  const distantFlames = horizon.distantFlames;

  // Individual radial wedge perimeter curb flagstones
  const curbCount = 44;
  const curbArc = (Math.PI * 2) / curbCount;
  for (let i = 0; i < curbCount; i++) {
    const a0 = i * curbArc + 0.008;
    const a1 = (i + 1) * curbArc - 0.008;
    const midA = (a0 + a1) * 0.5;
    if (Math.sin(midA) < -0.96 && Math.abs(Math.cos(midA)) < 0.25) continue;
    const h = 0.24 + detRand(i * 5.1) * 0.07;
    const wedge = buildCurvedWallArc(
      arenaRadius - 0.15,
      arenaRadius + 0.36,
      a0,
      a1,
      h,
      i % 3 === 0 ? trimStoneMat : stoneMat,
    );
    group.add(wedge);
    disposables.push(wedge.geometry);
  }

  // Round 2 #4: 3D individually sculpted beveled broken flagstones nestled flush near perimeter seams
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + detRand(i * 2.1) * 0.12;
    const r = arenaRadius - 0.65 - detRand(i * 4.3) * 1.1;
    const stone = buildReliefFlagstone(0.45 + detRand(i * 6.7) * 0.38, i * 11.2, i % 2 === 0 ? trimStoneMat : stoneMat);
    stone.position.set(Math.cos(a) * r, -0.006, Math.sin(a) * r);
    stone.rotation.set(
      (detRand(i * 3.1) - 0.5) * 0.03,
      detRand(i * 9.7) * Math.PI * 2,
      (detRand(i * 5.2) - 0.5) * 0.03,
    );
    group.add(stone);
    disposables.push(stone.geometry);
  }

  // Continuous curved low stone retaining wall
  const wallInner = arenaRadius + 0.24;
  const wallOuter = arenaRadius + 1.48;
  const wallSegments: Array<[number, number, number]> = [
    [-Math.PI * 0.34, Math.PI * 0.38, 1.08],
    [Math.PI * 0.44, Math.PI * 1.34, 1.18],
    [Math.PI * 1.36, Math.PI * 1.5 - 0.24, 1.26],
    [Math.PI * 1.5 + 0.24, Math.PI * 1.66, 1.26],
  ];
  wallSegments.forEach(([a0, a1, h]) => {
    const baseWall = buildCurvedWallArc(wallInner, wallOuter, a0, a1, h, stoneMat);
    const lip = buildCurvedWallArc(wallInner - 0.1, wallOuter + 0.14, a0, a1, 0.18, trimStoneMat);
    lip.position.y = h;
    group.add(baseWall, lip);
    disposables.push(baseWall.geometry, lip.geometry);
  });

  // Round 2 #9: Carved stone gargoyle / lion-head drainage spouts projecting outward from retaining wall lip
  const spoutCount = 8;
  for (let i = 0; i < spoutCount; i++) {
    const a = (i / spoutCount) * Math.PI * 2 + 0.35;
    if (Math.sin(a) < -0.82 && Math.abs(Math.cos(a)) < 0.35) continue;
    const spoutGroup = new THREE.Group();
    const r = wallOuter + 0.02;
    spoutGroup.position.set(Math.cos(a) * r, 0.94, Math.sin(a) * r);
    spoutGroup.lookAt(Math.cos(a) * (r + 5), 0.94, Math.sin(a) * (r + 5));

    const head = new THREE.Mesh(new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.18, 0.04),
        new THREE.Vector2(0.24, 0.22),
        new THREE.Vector2(0.16, 0.56),
        new THREE.Vector2(0.12, 0.72),
        new THREE.Vector2(0.08, 0.74),
      ],
      10,
    ), trimStoneMat);
    head.rotation.x = Math.PI / 2;
    head.castShadow = true;
    spoutGroup.add(head);
    group.add(spoutGroup);
    disposables.push(head.geometry);
  }

  // Natural mossy boulder mounds + Round 2 #10: Multi-layered craggy granite cliff outcrops on east/west flanks
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.12;
    if (Math.sin(a) < -0.78 && Math.abs(Math.cos(a)) < 0.42) continue;
    const dist = arenaRadius + 1.55 + detRand(i * 3.1) * 1.8;
    const bRad = 0.72 + detRand(i * 7.4) * 0.98;
    const boulder = buildOrganicBoulder(
      bRad,
      i * 4.2,
      i % 3 === 0 ? trimStoneMat : stoneMat,
      0.56 + detRand(i) * 0.24,
    );
    boulder.position.set(Math.cos(a) * dist, bRad * 0.25, Math.sin(a) * dist);
    boulder.rotation.set(detRand(i + 2) * 0.38, detRand(i + 5) * Math.PI * 2, detRand(i + 9) * 0.38);
    group.add(boulder);
  }

  const cliffAngles = [-0.42, -0.1, 0.24, Math.PI + 0.42, Math.PI + 0.1, Math.PI - 0.24];
  cliffAngles.forEach((a, i) => {
    const dist = arenaRadius + 9.2 + detRand(i * 4.7) * 5.8;
    const cRad = 3.2 + detRand(i * 2.3) * 2.2;
    const cliff = buildOrganicBoulder(cRad, i * 11.4 + 2, darkStoneMat, 1.25 + detRand(i) * 0.45, 2);
    cliff.position.set(Math.cos(a) * dist, cRad * 0.42 - 0.8, Math.sin(a) * dist);
    cliff.rotation.set(0.12, detRand(i * 7.1) * Math.PI * 2, -0.1);
    group.add(cliff);
    disposables.push(cliff.geometry);
  });

  // Sculpted colonnade columns + flying buttress arches
  const colPositions: Array<{ angle: number; h: number; broken?: boolean; lantern?: boolean }> =
    kind === 'hub'
      ? [
          { angle: 0.25, h: 5.0, lantern: true },
          { angle: 0.95, h: 3.6, broken: true },
          { angle: 1.65, h: 5.4 },
          { angle: 2.35, h: 4.5, lantern: true },
          { angle: 3.05, h: 5.1 },
          { angle: 3.75, h: 3.2, broken: true },
          { angle: 4.35, h: 5.6, lantern: true },
          { angle: 5.15, h: 4.6 },
          { angle: 5.85, h: 5.2, lantern: true },
        ]
      : [
          { angle: -Math.PI * 0.5 - 0.56, h: 6.5, lantern: true },
          { angle: -Math.PI * 0.5 + 0.56, h: 6.4, lantern: true },
          { angle: -Math.PI * 0.5 - 1.02, h: 4.2, broken: true },
          { angle: -Math.PI * 0.5 + 1.02, h: 5.8 },
          { angle: 0.14, h: 5.8, lantern: true },
          { angle: Math.PI - 0.14, h: 5.6, lantern: true },
          { angle: 0.68, h: 3.4, broken: true },
          { angle: Math.PI - 0.68, h: 3.5, broken: true },
        ];

  const colAnchors: THREE.Vector3[] = [];
  colPositions.forEach((cp, idx) => {
    const r = arenaRadius + 0.9;
    const x = Math.cos(cp.angle) * r;
    const z = Math.sin(cp.angle) * r;
    const col = cp.broken
      ? buildBrokenColumn(cp.h, 0.58, idx * 2.3, stoneMat)
      : buildSculptedColumn(cp.h, 0.58, idx % 2 === 0 ? stoneMat : trimStoneMat);
    col.position.set(x, 0, z);
    group.add(col);
    colliders.push({ x, z, r: 0.95 });
    colAnchors.push(new THREE.Vector3(x, cp.h, z));

    // Round 2 #11: Swaying forged-iron hanging cage lanterns
    if (cp.lantern) {
      const lan = buildHangingLantern(ironMat, warmFlameColor);
      lan.group.position.set(x, cp.h * 0.66, z);
      lan.group.lookAt(0, cp.h * 0.66, 0);
      group.add(lan.group);
      swayLanterns.push({ pivot: lan.swayPivot, glowMat: lan.glowMat, phase: idx * 1.9 });
      disposables.push(lan.glowMat);
    }

    // Round 2 #7: Living ivy tendrils climbing select columns
    if (idx === 0 || idx === 1 || idx === 2 || idx === 5) {
      addIvyCluster(
        group,
        [
          new THREE.Vector3(x * 0.96, 0.25, z * 0.96),
          new THREE.Vector3(x * 0.955 + 0.36, cp.h * 0.38, z * 0.955 - 0.22),
          new THREE.Vector3(x * 0.95 - 0.28, cp.h * 0.72, z * 0.95 + 0.3),
        ],
        vineMat,
        ivyLeafGeo,
        ivyLeafMat,
        disposables,
        idx * 23.1,
      );
    }
  });

  // Curved flying stone buttresses extending outward behind tall columns
  colPositions.forEach((cp, idx) => {
    if (cp.broken) return;
    const r = arenaRadius + 0.9;
    const xDir = Math.cos(cp.angle);
    const zDir = Math.sin(cp.angle);
    const buttressCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xDir * r, cp.h * 0.78, zDir * r),
      new THREE.Vector3(xDir * (r + 1.65), cp.h * 0.62, zDir * (r + 1.65)),
      new THREE.Vector3(xDir * (r + 3.2), 0.1, zDir * (r + 3.2)),
    ]);
    const buttress = new THREE.Mesh(new THREE.TubeGeometry(buttressCurve, 12, 0.34, 8, false), darkStoneMat);
    buttress.castShadow = true;
    buttress.receiveShadow = true;
    group.add(buttress);
    disposables.push(buttress.geometry);

    if (idx === 0 || idx === 1 || idx === 3) {
      const sideA = cp.angle + (idx === 1 ? 0.16 : -0.16);
      const stubCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xDir * r, cp.h - 0.1, zDir * r),
        new THREE.Vector3(Math.cos(sideA) * (r + 0.15), cp.h + 1.1, Math.sin(sideA) * (r + 0.15)),
        new THREE.Vector3(
          Math.cos(sideA + (idx === 1 ? 0.1 : -0.1)) * r,
          cp.h + 1.35,
          Math.sin(sideA + (idx === 1 ? 0.1 : -0.1)) * r,
        ),
      ]);
      const stub = new THREE.Mesh(new THREE.TubeGeometry(stubCurve, 10, 0.36, 8, false), trimStoneMat);
      stub.castShadow = true;
      group.add(stub);
      disposables.push(stub.geometry);
    }
  });

  // Wind-rippling weathered cloth war banners
  const bannerTex = createBannerTexture(biome.groundAccent, maxAniso);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  disposables.push(bannerTex, bannerMat);

  colPositions.forEach((cp, idx) => {
    if (cp.broken) return;
    if (kind === 'arena' && idx > 5) return;
    const r = arenaRadius + 0.85;
    const x = Math.cos(cp.angle) * r;
    const z = Math.sin(cp.angle) * r;
    const inward = new THREE.Vector3(-Math.cos(cp.angle), 0, -Math.sin(cp.angle));

    const bannerMount = new THREE.Group();
    bannerMount.position.set(x + inward.x * 0.65, cp.h * 0.78, z + inward.z * 0.65);
    bannerMount.lookAt(0, cp.h * 0.78, 0);

    const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.92, 7), ironMat);
    bracket.rotation.x = Math.PI / 2;
    bracket.position.z = -0.32;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.38, 7), ironMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.z = 0.14;
    bannerMount.add(bracket, bar);

    const clothGeo = new THREE.PlaneGeometry(1.18, 2.85, 6, 12);
    clothGeo.translate(0, -1.425, 0);
    const cloth = new THREE.Mesh(clothGeo, bannerMat);
    cloth.position.z = 0.14;
    cloth.castShadow = true;
    bannerMount.add(cloth);
    group.add(bannerMount);

    const posAttr = clothGeo.attributes.position as THREE.BufferAttribute;
    animatedBanners.push({
      geo: clothGeo,
      basePos: new Float32Array(posAttr.array as Float32Array),
      phase: idx * 1.47,
    });
    disposables.push(clothGeo, bracket.geometry, bar.geometry);
  });

  // Hanging forged-iron catenary chains
  const linkGeo = new THREE.TorusGeometry(0.095, 0.024, 5, 10);
  disposables.push(linkGeo);
  if (kind === 'arena' || kind === 'trial') {
    if (colAnchors[0] && colAnchors[2]) {
      addCatenaryChain(group, colAnchors[0].clone().setY(4.9), colAnchors[2].clone().setY(3.3), 1.35, linkGeo, ironMat, disposables);
    }
    if (colAnchors[1] && colAnchors[3]) {
      addCatenaryChain(group, colAnchors[1].clone().setY(4.8), colAnchors[3].clone().setY(4.3), 1.25, linkGeo, ironMat, disposables);
    }
    if (colAnchors[4] && colAnchors[6]) {
      addCatenaryChain(group, colAnchors[4].clone().setY(4.5), colAnchors[6].clone().setY(2.6), 1.05, linkGeo, ironMat, disposables);
    }
    if (colAnchors[5] && colAnchors[7]) {
      addCatenaryChain(group, colAnchors[5].clone().setY(4.4), colAnchors[7].clone().setY(2.7), 1.1, linkGeo, ironMat, disposables);
    }
    if (colAnchors[0]) {
      addCatenaryChain(group, new THREE.Vector3(-5.8, 6.2, -(arenaRadius + 3.4)), colAnchors[0].clone().setY(5.0), 1.1, linkGeo, ironMat, disposables);
    }
    if (colAnchors[1]) {
      addCatenaryChain(group, new THREE.Vector3(5.8, 6.2, -(arenaRadius + 3.4)), colAnchors[1].clone().setY(5.0), 1.1, linkGeo, ironMat, disposables);
    }
  } else if (colAnchors.length >= 6) {
    addCatenaryChain(group, colAnchors[0].clone().setY(3.9), colAnchors[1].clone().setY(2.9), 1.0, linkGeo, ironMat, disposables);
    addCatenaryChain(group, colAnchors[4].clone().setY(4.1), colAnchors[5].clone().setY(2.5), 1.15, linkGeo, ironMat, disposables);
  }

  // Sunken battlefield weapon & shield graveyard outside curb
  const shieldTex = createShieldTexture(biome.groundAccent);
  const shieldMat = new THREE.MeshStandardMaterial({
    map: shieldTex,
    roughness: 0.9,
    metalness: 0.08,
    envMapIntensity: 0.18,
  });
  disposables.push(shieldTex, shieldMat);

  const weaponAngles = [
    -Math.PI * 0.5 - 0.78,
    -Math.PI * 0.5 + 0.76,
    -Math.PI * 0.5 - 1.24,
    -Math.PI * 0.5 + 1.22,
    -0.28,
    0.34,
    0.88,
    Math.PI - 0.34,
    Math.PI - 0.88,
    Math.PI + 0.28,
    Math.PI * 0.5 - 0.48,
    Math.PI * 0.5 + 0.48,
  ];
  weaponAngles.forEach((a, i) => {
    const r = arenaRadius + 1.68 + detRand(i * 6.4) * 1.3;
    const wx = Math.cos(a) * r;
    const wz = Math.sin(a) * r;
    if (i % 3 === 0) {
      const sword = buildEmbeddedSword(rustedSteelMat, ironMat, leatherMat, 0.92 + detRand(i * 2.1) * 0.34);
      sword.position.set(wx, -0.34, wz);
      sword.rotation.set(
        (detRand(i * 3.3) - 0.5) * 0.42,
        detRand(i * 8.2) * Math.PI * 2,
        (detRand(i * 4.7) - 0.5) * 0.38,
      );
      group.add(sword);
    } else if (i % 3 === 1) {
      const spear = buildEmbeddedSpear(agedWoodMat, rustedSteelMat, 0.95 + detRand(i * 4.1) * 0.28);
      spear.position.set(wx, -0.25, wz);
      spear.rotation.set(
        (detRand(i * 5.2) - 0.5) * 0.48,
        detRand(i * 7.7) * Math.PI * 2,
        (detRand(i * 2.9) - 0.5) * 0.44,
      );
      group.add(spear);
    } else {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.08, 18), shieldMat);
      shield.position.set(wx, 0.34, wz);
      shield.rotation.set(Math.PI * 0.42, detRand(i * 3.7) * Math.PI * 2, (detRand(i) - 0.5) * 0.3);
      shield.castShadow = true;
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), ironMat);
      boss.scale.set(1, 0.55, 1);
      boss.position.y = 0.04;
      shield.add(boss);
      group.add(shield);
      disposables.push(shield.geometry, boss.geometry);
    }
  });

  // Fallen column drums + rubble piles
  [-Math.PI * 0.5 - 1.12, -Math.PI * 0.5 + 1.16, 0.55, Math.PI - 0.55, Math.PI * 0.5 + 0.62].forEach((a, i) => {
    const r = arenaRadius + 2.0 + detRand(i * 4.4) * 0.9;
    const drum = buildFallenDrum(1.75 + detRand(i * 2.2) * 1.1, 0.52, i % 2 === 0 ? stoneMat : trimStoneMat);
    drum.position.set(Math.cos(a) * r, 0.24, Math.sin(a) * r);
    drum.rotation.set(0.08, a + 0.8 + detRand(i) * 0.7, (detRand(i + 4) - 0.5) * 0.14);
    group.add(drum);
    disposables.push(drum.geometry);

    for (let k = 0; k < 4; k++) {
      const chip = buildOrganicBoulder(0.18 + detRand(i * 11 + k) * 0.22, i * 17 + k, darkStoneMat, 0.65);
      chip.position.set(
        Math.cos(a) * r + (detRand(i * 3 + k) - 0.5) * 2.2,
        0.08,
        Math.sin(a) * r + (detRand(i * 7 + k) - 0.5) * 2.2,
      );
      group.add(chip);
    }
  });

  // Round 2 #12: Sculpted ancient broken stone sarcophagi tucked among outer trees
  [Math.PI * 1.24, Math.PI * 1.76, 0.88, Math.PI - 0.88].forEach((a, i) => {
    const r = arenaRadius + 4.4 + detRand(i * 5.2) * 2.0;
    const tomb = buildMemorialSarcophagus(stoneMat, trimStoneMat);
    tomb.position.set(Math.cos(a) * r, -0.05, Math.sin(a) * r);
    tomb.rotation.y = a + Math.PI * 0.5 + (detRand(i) - 0.5) * 0.4;
    group.add(tomb);
  });

  // Living braziers + rising smoke plumes + Round 2 #15: subtle rising amber ember sparks
  const brazierAngles =
    kind === 'hub'
      ? [-Math.PI * 0.5 - 0.4, -Math.PI * 0.5 + 0.4, 0.5, Math.PI - 0.5]
      : [-Math.PI * 0.5 - 0.28, -Math.PI * 0.5 + 0.28, -0.18, Math.PI + 0.18];

  brazierAngles.forEach((a, idx) => {
    const r = arenaRadius - 0.88;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const isNorthPair = idx < 2;

    if (isNorthPair && kind !== 'hub') {
      const plinth = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.76, 0),
            new THREE.Vector2(0.72, 0.18),
            new THREE.Vector2(0.56, 0.3),
            new THREE.Vector2(0.5, 0.56),
            new THREE.Vector2(0.64, 0.68),
            new THREE.Vector2(0.01, 0.7),
          ],
          14,
        ),
        trimStoneMat,
      );
      plinth.position.set(x, 0, z);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);
      disposables.push(plinth.geometry);
    }

    const elevY = isNorthPair && kind !== 'hub' ? 0.68 : 0;
    const bBuilt = buildIronBrazier(
      isNorthPair ? bronzeMat : ironMat,
      coalMat,
      flameMat,
      warmFlameColor,
      new THREE.Vector3(x, elevY, z),
      isNorthPair,
      idx * 1.9,
    );
    group.add(bBuilt.group);
    animatedBraziers.push({
      ...bBuilt.anim,
      smokeOrigin: new THREE.Vector3(x, elevY + 1.72, z),
    });
    colliders.push({ x, z, r: isNorthPair && kind !== 'hub' ? 0.86 : 0.74 });
  });

  const smokeTex = createSmokePuffTexture();
  disposables.push(smokeTex);
  const smokeTint = new THREE.Color(biome.fogColor).lerp(new THREE.Color(0xc2bbb2), 0.35);
  animatedBraziers.forEach((b, bIdx) => {
    for (let k = 0; k < 4; k++) {
      const sMat = new THREE.SpriteMaterial({
        map: smokeTex,
        color: smokeTint,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
      const sp = new THREE.Sprite(sMat);
      sp.position.copy(b.smokeOrigin);
      group.add(sp);
      disposables.push(sMat);
      smokePuffs.push({
        sprite: sp,
        origin: b.smokeOrigin.clone(),
        age: (k / 4) * 3.2 + bIdx * 0.3,
        life: 3.2 + detRand(bIdx * 9 + k) * 1.0,
        driftX: (detRand(bIdx * 5 + k) - 0.35) * 0.42,
        driftZ: (detRand(bIdx * 3 + k) - 0.5) * 0.36,
        riseSpeed: 0.62 + detRand(bIdx * 7 + k) * 0.26,
      });
    }
  });

  // Subtle hot ember sparks drifting up from braziers
  const emberCount = animatedBraziers.length * 8;
  const emberGeo = new THREE.OctahedronGeometry(0.032, 0);
  const emberMat = new THREE.MeshBasicMaterial({ color: warmFlameColor });
  const embersMesh = new THREE.InstancedMesh(emberGeo, emberMat, emberCount);
  const emberData = Array.from({ length: emberCount }, (_, i) => {
    const bIdx = i % animatedBraziers.length;
    return {
      bIdx,
      age: detRand(i * 4.1) * 2.4,
      life: 1.8 + detRand(i * 7.3) * 1.2,
      swirlR: 0.16 + detRand(i * 2.8) * 0.28,
      phase: detRand(i * 9.5) * Math.PI * 2,
      speed: 1.1 + detRand(i * 3.7) * 0.7,
    };
  });
  const emberDummy = new THREE.Object3D();
  group.add(embersMesh);
  disposables.push(emberGeo, emberMat, embersMesh);

  // ------------------------------------------------------------------
  // Round 2 #5, #6, #7, #8: Monumental Sanctuary Arch + Keystone + Guardian Statues + Ivy + God-Rays
  // ------------------------------------------------------------------
  if (kind === 'arena' || kind === 'trial') {
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, -(arenaRadius + 3.8));

    const outerArch = new THREE.Mesh(new THREE.TorusGeometry(6.75, 0.96, 16, 48), stoneMat);
    outerArch.position.y = 5.6;
    outerArch.castShadow = true;
    outerArch.receiveShadow = true;
    archGroup.add(outerArch);

    const innerMould = new THREE.Mesh(new THREE.TorusGeometry(5.72, 0.24, 12, 48), trimStoneMat);
    innerMould.position.y = 5.6;
    archGroup.add(innerMould);

    // Sculpted inner gothic tracery ribs & carved keystone crown at arch apex
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * 0.08 + (i / 12) * Math.PI * 0.84;
      const isKeystone = i === 6;
      const rib = new THREE.Mesh(
        new THREE.CylinderGeometry(isKeystone ? 0.42 : 0.24, isKeystone ? 0.34 : 0.28, isKeystone ? 2.65 : 2.2, 10),
        trimStoneMat,
      );
      rib.position.set(Math.cos(a) * 6.65, 5.6 + Math.sin(a) * 6.65, isKeystone ? 0.12 : 0);
      rib.rotation.z = a - Math.PI / 2;
      rib.castShadow = true;
      archGroup.add(rib);
    }

    // FULL-WIDTH symmetrical grand carved stone staircase spanning seamlessly from courtyard curb (world z = -14.5)
    // right UP into the sanctuary gate landing (world z = -18.6) with flanking stone cheek balustrades!
    const buildBeveledSlab = (w: number, d: number, h: number, frontBulge = 0): THREE.ExtrudeGeometry => {
      const hw = w * 0.5;
      const hd = d * 0.5;
      const sh = new THREE.Shape();
      sh.moveTo(-hw, -hd);
      sh.lineTo(hw, -hd);
      sh.lineTo(hw, hd);
      if (frontBulge > 0) {
        sh.quadraticCurveTo(0, hd + frontBulge, -hw, hd);
      } else {
        sh.lineTo(-hw, hd);
      }
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, {
        depth: h,
        bevelEnabled: true,
        bevelSize: 0.04,
        bevelThickness: 0.04,
        bevelSegments: 2,
      });
      g.rotateX(Math.PI / 2);
      g.translate(0, h, 0);
      return g;
    };

    const stepCount = 6;
    const stairStartLocalZ = 4.1; // world z = -(arenaRadius - 0.3) -> flush on courtyard edge!
    const stepDepth = 0.68;
    const stepRise = 0.2;
    for (let s = 0; s < stepCount; s++) {
      const stepTopY = (s + 1) * stepRise;
      const slabH = stepTopY + 0.45; // grounded firmly below y=0 so zero floating from any angle
      const stepW = 7.4 + (stepCount - 1 - s) * 0.22;
      const zCenter = stairStartLocalZ - s * stepDepth - stepDepth * 0.5;
      const slabGeo = buildBeveledSlab(stepW, stepDepth + 0.16, slabH, s === 0 ? 0.38 : 0.12);
      const step = new THREE.Mesh(slabGeo, s % 2 === 0 ? stoneMat : trimStoneMat);
      step.position.set(0, -0.45, zCenter);
      step.receiveShadow = true;
      step.castShadow = true;
      archGroup.add(step);
      disposables.push(slabGeo);
    }

    // Broad upper stone landing slab inside & slightly behind the grand sanctuary arch
    const landingGeo = buildBeveledSlab(9.2, 3.6, 1.65, 0);
    const landing = new THREE.Mesh(landingGeo, stoneMat);
    landing.position.set(0, -0.45, -1.65);
    landing.receiveShadow = true;
    landing.castShadow = true;
    archGroup.add(landing);
    disposables.push(landingGeo);

    // Symmetrical sloped stone cheek walls / balustrades flanking both sides of the staircase
    [-3.95, 3.95].forEach((sideX) => {
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(0, -0.45);
      cheekShape.lineTo(4.6, -0.45);
      cheekShape.lineTo(4.6, 0.52);
      cheekShape.quadraticCurveTo(3.2, 0.95, 0.8, 1.75);
      cheekShape.lineTo(0, 1.75);
      cheekShape.closePath();
      const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
        depth: 0.62,
        bevelEnabled: true,
        bevelSize: 0.05,
        bevelThickness: 0.05,
        bevelSegments: 2,
      });
      cheekGeo.rotateY(-Math.PI / 2);
      cheekGeo.translate(sideX + 0.31, 0, -0.2);
      const cheek = new THREE.Mesh(cheekGeo, trimStoneMat);
      cheek.castShadow = true;
      cheek.receiveShadow = true;
      archGroup.add(cheek);
      disposables.push(cheekGeo);

      // Rounded carved stone finial cap at the bottom entry of each balustrade
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), stoneMat);
      cap.scale.set(1, 0.72, 1);
      cap.position.set(sideX, 0.62, 4.2);
      cap.castShadow = true;
      archGroup.add(cap);
      disposables.push(cap.geometry);
    });

    // Post-boss Sanctuary Gate Portal vortex (hidden/sealed during combat, brightly opens when boss falls!)
    gatePortalMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 0 },
        uColorA: { value: new THREE.Color(0xf59e0b) },
        uColorB: { value: new THREE.Color(0xfef3c7) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpen;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float swirl = 0.5 + 0.5 * sin(ang * 4.0 - uTime * 2.2 + r * 7.5);
          float core = smoothstep(0.95, 0.15, r);
          float ring = smoothstep(0.65, 0.85, r) * smoothstep(1.0, 0.86, r);
          vec3 col = mix(uColorA, uColorB, core * 0.65 + swirl * 0.25 + ring * 0.4);
          float alpha = (core * 0.58 + ring * 0.72 + swirl * core * 0.2) * uOpen;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const portalGeo = new THREE.CircleGeometry(5.45, 42);
    gatePortalMesh = new THREE.Mesh(portalGeo, gatePortalMat);
    gatePortalMesh.position.set(0, 5.6, -0.12);
    gatePortalMesh.visible = false;
    archGroup.add(gatePortalMesh);

    gateLight = new THREE.PointLight(0xfbbf24, 0, 22, 1.6);
    gateLight.position.set(0, 4.4, 2.2);
    archGroup.add(gateLight);

    // Floating pulsing golden chevron beacon high above the staircase entry guiding player straight through
    gateBeaconGroup = new THREE.Group();
    gateBeaconGroup.position.set(0, 4.6, 3.8);
    gateBeaconGroup.visible = false;
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const chevShape = new THREE.Shape();
    chevShape.moveTo(0, -0.7);
    chevShape.lineTo(0.85, 0.25);
    chevShape.lineTo(0.55, 0.52);
    chevShape.lineTo(0, -0.1);
    chevShape.lineTo(-0.55, 0.52);
    chevShape.lineTo(-0.85, 0.25);
    chevShape.closePath();
    const chevGeo = new THREE.ExtrudeGeometry(chevShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelSize: 0.04,
      bevelThickness: 0.04,
      bevelSegments: 1,
    });
    chevGeo.translate(0, 0, -0.07);
    const beaconArrow = new THREE.Mesh(chevGeo, beaconMat);
    const beaconArrowTop = new THREE.Mesh(chevGeo, beaconMat);
    beaconArrowTop.position.y = 1.05;
    beaconArrowTop.scale.setScalar(0.8);
    gateBeaconGroup.add(beaconArrow, beaconArrowTop);
    archGroup.add(gateBeaconGroup);
    disposables.push(portalGeo, gatePortalMat, beaconMat, chevGeo);

    // Guiding floor chevron trail running straight from the courtyard center up the full staircase into the gate
    const floorChevShape = new THREE.Shape();
    floorChevShape.moveTo(0, 0.65);
    floorChevShape.lineTo(1.25, -0.35);
    floorChevShape.lineTo(0.92, -0.68);
    floorChevShape.lineTo(0, 0.1);
    floorChevShape.lineTo(-0.92, -0.68);
    floorChevShape.lineTo(-1.25, -0.35);
    floorChevShape.closePath();
    const floorChevGeo = new THREE.ShapeGeometry(floorChevShape);
    floorChevGeo.rotateX(-Math.PI / 2);
    disposables.push(floorChevGeo);

    const trailLocalZ = [14.2, 11.4, 8.6, 5.8, 3.2, 1.1];
    trailLocalZ.forEach((lz, i) => {
      const worldZ = -(arenaRadius + 3.8) + lz;
      const yBase = getNorthStairHeight(0, worldZ, arenaRadius) + 0.045;
      const cMat = new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const cm = new THREE.Mesh(floorChevGeo, cMat);
      cm.position.set(0, yBase, lz);
      cm.visible = false;
      archGroup.add(cm);
      guideChevrons.push({ mesh: cm, mat: cMat, phase: i * 0.55 });
      disposables.push(cMat);
    });

    [-6.7, 6.7].forEach((ox, idx) => {
      const mound = buildOrganicBoulder(2.45, idx * 7.1 + 1, stoneMat, 0.82);
      mound.position.set(ox, 0.82, 0.2);
      archGroup.add(mound);

      // Draped living ivy climbing over both sanctuary arch shoulders
      addIvyCluster(
        archGroup,
        [
          new THREE.Vector3(ox * 0.94, 1.4, 0.72),
          new THREE.Vector3(ox * 0.92, 4.4, 0.82),
          new THREE.Vector3(ox * 0.78, 7.6, 0.68),
          new THREE.Vector3(ox * 0.55, 10.2, 0.55),
        ],
        vineMat,
        ivyLeafGeo,
        ivyLeafMat,
        disposables,
        40 + idx * 19,
      );
    });

    // Hanging weathered iron sanctuary halo suspended inside upper arch
    const chainDrop = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 11.4, 0), new THREE.Vector3(0, 9.6, 0)]);
    const dropRod = new THREE.Mesh(new THREE.TubeGeometry(chainDrop, 6, 0.05, 6, false), ironMat);
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 20), bronzeMat);
    haloRing.position.set(0, 8.95, 0);
    haloRing.rotation.x = Math.PI / 2;
    archGroup.add(dropRod, haloRing);

    // Round 2 #6: Twin sculpted hooded warrior guardian sentinel statues flanking the arch threshold!
    [-5.85, 5.85].forEach((sx, idx) => {
      const statue = buildGuardianStatue(stoneMat, trimStoneMat, 1.18);
      statue.position.set(sx, 0, 1.85);
      statue.rotation.y = idx === 0 ? 0.34 : -0.34;
      archGroup.add(statue);
    });

    // Round 2 #8: Soft slanted atmospheric dusk god-ray light shafts piercing the sanctuary arch
    const rayPositions = [
      { x: -1.8, y: 8.8, z: -0.6, rotZ: -0.34, radTop: 1.4, radBot: 4.8 },
      { x: 1.6, y: 9.2, z: -0.4, rotZ: -0.32, radTop: 1.2, radBot: 4.2 },
    ];
    rayPositions.forEach((rp) => {
      const rMat = createGodRayMaterial(biome.keyLightColor);
      const rGeo = new THREE.CylinderGeometry(rp.radTop, rp.radBot, 22, 18, 1, true);
      const rayMesh = new THREE.Mesh(rGeo, rMat);
      rayMesh.position.set(rp.x, rp.y, rp.z + 3.2);
      rayMesh.rotation.z = rp.rotZ;
      rayMesh.rotation.x = 0.28;
      archGroup.add(rayMesh);
      godRayMats.push(rMat);
      disposables.push(rGeo, rMat);
    });

    group.add(archGroup);
    disposables.push(outerArch.geometry, innerMould.geometry, dropRod.geometry, haloRing.geometry);
  }

  // Round 2 #13: Distant circling silhouette ravens/crows gliding high over the ruined arches
  const birdBodyGeo = new THREE.ConeGeometry(0.11, 0.52, 5);
  const birdWingShape = new THREE.Shape();
  birdWingShape.moveTo(0, 0);
  birdWingShape.quadraticCurveTo(0.45, 0.22, 0.92, 0.04);
  birdWingShape.quadraticCurveTo(0.48, -0.14, 0, -0.18);
  birdWingShape.closePath();
  const birdWingGeo = new THREE.ShapeGeometry(birdWingShape, 4);
  birdWingGeo.rotateX(-Math.PI / 2);
  disposables.push(birdBodyGeo, birdWingGeo);

  for (let i = 0; i < 6; i++) {
    const b = buildSilhouetteBird(birdBodyGeo, birdWingGeo, birdMat);
    const orbitR = 24 + detRand(i * 3.7) * 14;
    const baseY = 14.5 + detRand(i * 6.1) * 7.5;
    b.root.scale.setScalar(0.95 + detRand(i * 2.2) * 0.45);
    group.add(b.root);
    birds.push({
      root: b.root,
      wingL: b.wingL,
      wingR: b.wingR,
      orbitR,
      baseY,
      speed: 0.14 + detRand(i * 4.9) * 0.08,
      phase: (i / 6) * Math.PI * 2,
    });
  }

  // Biome-specific sculptural silhouette monuments
  const pack = getBiomeNaturePack(biome.index);
  const monolithMat =
    pack.monolithStyle === 'glacial'
      ? new THREE.MeshStandardMaterial({ color: 0x9ab0c4, roughness: 0.78, metalness: 0.06, envMapIntensity: 0.22 })
      : pack.monolithStyle === 'storm'
        ? bronzeMat
        : darkStoneMat;
  if (monolithMat !== bronzeMat && monolithMat !== darkStoneMat) disposables.push(monolithMat);

  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * 0.5 + (i % 2 === 0 ? -1 : 1) * (0.48 + Math.floor(i / 2) * 0.42);
    const dist = arenaRadius + 8.5 + detRand(i * 6.3) * 7.5;
    const h = 4.5 + detRand(i * 4.8) * 4.2;
    const shardGeo = new THREE.ConeGeometry(1.15 + detRand(i) * 0.55, h, pack.monolithStyle === 'glacial' ? 5 : 6);
    const pos = shardGeo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k);
      if (y < h * 0.42) {
        pos.setX(k, pos.getX(k) * (0.86 + detRand(k + i * 7) * 0.3));
        pos.setZ(k, pos.getZ(k) * (0.86 + detRand(k * 2 + i * 3) * 0.3));
      }
    }
    shardGeo.computeVertexNormals();
    const shard = new THREE.Mesh(shardGeo, monolithMat);
    shard.position.set(Math.cos(a) * dist, h * 0.38 - 0.5, Math.sin(a) * dist);
    shard.rotation.set(
      (detRand(i * 3.1) - 0.5) * 0.28,
      detRand(i * 9.1) * Math.PI * 2,
      (detRand(i * 5.4) - 0.5) * 0.32,
    );
    shard.castShadow = true;
    shard.receiveShadow = true;
    group.add(shard);
    disposables.push(shardGeo);
  }

  // Slow-drifting low matte ground fog ribbon rings
  const fogRingTint = new THREE.Color(biome.fogColor).lerp(new THREE.Color(0xcfc8be), 0.22);
  for (let i = 0; i < 3; i++) {
    const fMat = new THREE.MeshBasicMaterial({
      map: smokeTex,
      color: fogRingTint,
      transparent: true,
      opacity: 0.14 - i * 0.025,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const inner = arenaRadius + 2.2 + i * 7.5;
    const fogMesh = new THREE.Mesh(new THREE.RingGeometry(inner, inner + 11.5, 48), fMat);
    fogMesh.rotation.x = -Math.PI / 2;
    fogMesh.position.y = 0.35 + i * 0.55;
    group.add(fogMesh);
    fogRibbons.push(fogMesh);
    disposables.push(fogMesh.geometry, fMat);
  }

  // Round 2 #14: Expanded REAL textured GLTF forest floor undergrowth, flowers, mushrooms & shrubs
  const propFiles = [
    ...pack.trees,
    'Rock_Medium_1.gltf',
    'Rock_Medium_2.gltf',
    'Bush_Common.gltf',
    'Bush_Common_Flowers.gltf',
    'Fern_1.gltf',
    'Grass_Common_Tall.gltf',
    'Grass_Common_Short.gltf',
    'Grass_Wispy_Tall.gltf',
    'Grass_Wispy_Short.gltf',
    'Pebble_Round_1.gltf',
    'Pebble_Round_2.gltf',
    'Pebble_Round_3.gltf',
    'RockPath_Round_Small_1.gltf',
    'RockPath_Round_Small_2.gltf',
    'Clover_1.gltf',
    'Clover_2.gltf',
    'Plant_1.gltf',
    'Plant_1_Big.gltf',
    'Flower_3_Group.gltf',
    'Flower_4_Group.gltf',
    'Mushroom_Common.gltf',
    'Mushroom_Laetiporus.gltf',
  ];

  Promise.allSettled(propFiles.map((fn) => loadNatureModel(fn).then((m) => ({ fn, m })))).then((results) => {
    if (disposed) return;
    const loaded = new Map<string, THREE.Group>();
    results.forEach((r) => {
      if (r.status === 'fulfilled') loaded.set(r.value.fn, r.value.m);
    });

    const natureGroup = new THREE.Group();
    const treeModels = pack.trees.map((fn) => loaded.get(fn)).filter(Boolean) as THREE.Group[];
    const rockModels = ['Rock_Medium_1.gltf', 'Rock_Medium_2.gltf']
      .map((fn) => loaded.get(fn))
      .filter(Boolean) as THREE.Group[];
    const pebbleModels = ['Pebble_Round_1.gltf', 'Pebble_Round_2.gltf', 'Pebble_Round_3.gltf']
      .map((fn) => loaded.get(fn))
      .filter(Boolean) as THREE.Group[];
    const pathModels = ['RockPath_Round_Small_1.gltf', 'RockPath_Round_Small_2.gltf']
      .map((fn) => loaded.get(fn))
      .filter(Boolean) as THREE.Group[];
    const floraModels = [
      loaded.get('Clover_1.gltf'),
      loaded.get('Clover_2.gltf'),
      loaded.get('Bush_Common_Flowers.gltf'),
      loaded.get('Plant_1.gltf'),
      loaded.get('Plant_1_Big.gltf'),
      loaded.get('Flower_3_Group.gltf'),
      loaded.get('Flower_4_Group.gltf'),
      loaded.get('Mushroom_Common.gltf'),
      loaded.get('Mushroom_Laetiporus.gltf'),
    ].filter(Boolean) as THREE.Group[];
    const bush = loaded.get('Bush_Common.gltf');
    const fern = loaded.get('Fern_1.gltf');
    const grassTall = loaded.get('Grass_Common_Tall.gltf');
    const grassShort = loaded.get('Grass_Common_Short.gltf');
    const grassWispy = loaded.get('Grass_Wispy_Tall.gltf');
    const grassWispyShort = loaded.get('Grass_Wispy_Short.gltf');

    if (treeModels.length > 0) {
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI * 2 + (detRand(i * 4.3) - 0.5) * 0.14;
        const xDir = Math.cos(a);
        const zDir = Math.sin(a);
        if (zDir < -0.78 && Math.abs(xDir) < 0.45) continue;
        if (zDir > 0.78 && Math.abs(xDir) < 0.36) continue;
        const r = arenaRadius + 5.0 + detRand(i * 9.7) * 15.2;
        const tree = makeMatteNatureClone(treeModels[i % treeModels.length], pack.accentTint, pack.tintAmt);
        tree.scale.setScalar(0.85 + detRand(i * 6.1) * 0.95);
        tree.position.set(xDir * r, -0.15 + Math.max(0, (r - arenaRadius - 5) * 0.08), zDir * r);
        tree.rotation.y = detRand(i * 11.2) * Math.PI * 2;
        natureGroup.add(tree);
      }
    }

    if (rockModels.length > 0) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + 0.08;
        if (Math.sin(a) < -0.82 && Math.abs(Math.cos(a)) < 0.35) continue;
        const r = arenaRadius + 1.85 + detRand(i * 5.2) * 3.9;
        const rock = makeMatteNatureClone(rockModels[i % rockModels.length], biome.pillarColor, 0.28);
        rock.scale.setScalar(0.85 + detRand(i * 3.9) * 1.15);
        rock.position.set(Math.cos(a) * r, -0.08, Math.sin(a) * r);
        rock.rotation.y = detRand(i * 2.1) * Math.PI * 2;
        natureGroup.add(rock);
      }
    }

    if (pebbleModels.length > 0) {
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2 + (detRand(i * 1.9) - 0.5) * 0.08;
        const r = arenaRadius - 0.34 + (i % 2 === 0 ? 0.14 : 2.1 + detRand(i * 4.7) * 1.4);
        const peb = makeMatteNatureClone(pebbleModels[i % pebbleModels.length], biome.groundColor, 0.25, false);
        peb.scale.setScalar(0.6 + detRand(i * 5.5) * 0.72);
        peb.position.set(Math.cos(a) * r, 0.01, Math.sin(a) * r);
        peb.rotation.y = detRand(i * 9.3) * Math.PI * 2;
        natureGroup.add(peb);
      }
    }

    if (pathModels.length > 0) {
      for (let i = 0; i < 8; i++) {
        const z = -(arenaRadius + 1.35 + i * 0.55);
        const x = (i % 2 === 0 ? -0.6 : 0.6) * detRand(i * 3.2);
        const slab = makeMatteNatureClone(pathModels[i % pathModels.length], biome.groundColor, 0.2, false);
        slab.scale.setScalar(1.0 + detRand(i * 2.6) * 0.35);
        slab.position.set(x, 0.02, z);
        slab.rotation.y = detRand(i * 6.1) * Math.PI;
        natureGroup.add(slab);
      }
    }

    // Layered multi-height forest floor undergrowth & wild blooms outside retaining wall
    const grassPool = [grassTall, grassShort, grassWispy, grassWispyShort].filter(Boolean) as THREE.Group[];
    for (let i = 0; i < 68; i++) {
      const a = (i / 68) * Math.PI * 2 + (detRand(i * 2.7) - 0.5) * 0.06;
      if (Math.sin(a) < -0.88 && Math.abs(Math.cos(a)) < 0.26) continue;
      const r = arenaRadius + 1.52 + detRand(i * 8.1) * 2.2;
      const pick =
        i % 6 === 0
          ? bush
          : i % 6 === 1
            ? fern
            : i % 4 === 0 && floraModels.length > 0
              ? floraModels[i % floraModels.length]
              : grassPool[i % grassPool.length];
      if (!pick) continue;
      const tuft = makeMatteNatureClone(pick, pack.accentTint, pack.tintAmt * 0.72, false);
      tuft.scale.setScalar(0.8 + detRand(i * 3.3) * 0.85);
      tuft.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      tuft.rotation.y = detRand(i * 12.7) * Math.PI * 2;
      natureGroup.add(tuft);
    }

    if (floraModels.length > 0) {
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 + 0.17;
        const sprig = makeMatteNatureClone(floraModels[i % Math.min(2, floraModels.length)], pack.accentTint, 0.35, false);
        sprig.scale.setScalar(0.55 + detRand(i * 4.4) * 0.32);
        sprig.position.set(Math.cos(a) * (arenaRadius - 0.08), 0.005, Math.sin(a) * (arenaRadius - 0.08));
        sprig.rotation.y = detRand(i * 10.1) * Math.PI * 2;
        natureGroup.add(sprig);
      }
    }

    group.add(natureGroup);
  });

  // Dynamic tumbling 3D wind flakes / ash chips / dry leaves
  const flakeCount = 46;
  const flakeGeo = new THREE.PlaneGeometry(0.16, 0.09, 1, 1);
  const flakeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(biome.groundAccent).lerp(new THREE.Color(0x8e8378), 0.65),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const flakes = new THREE.InstancedMesh(flakeGeo, flakeMat, flakeCount);
  const flakeData = Array.from({ length: flakeCount }, (_, i) => ({
    x: (detRand(i * 3.1) - 0.5) * 34,
    y: 0.6 + detRand(i * 7.2) * 7.5,
    z: (detRand(i * 5.9) - 0.5) * 34,
    vx: 0.85 + detRand(i * 2.3) * 1.15,
    vy: -0.28 - detRand(i * 4.1) * 0.25,
    phase: detRand(i * 8.4) * Math.PI * 2,
    spin: 1.5 + detRand(i * 6.6) * 2.8,
  }));
  const flakeDummy = new THREE.Object3D();
  group.add(flakes);
  disposables.push(flakeGeo, flakeMat, flakes);

  // Subtle matte ambient dust specks
  const pCount = 96;
  const positions = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 32;
    positions[i * 3 + 1] = Math.random() * 8 + 0.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 32;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dustTex = createGlowSpriteTexture();
  const pMat = new THREE.PointsMaterial({
    map: dustTex,
    color: new THREE.Color(biome.skyHorizon).lerp(new THREE.Color(0xd6cfc5), 0.55),
    size: 0.14,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const particles = new THREE.Points(pGeo, pMat);
  group.add(particles);
  disposables.push(pGeo, dustTex, pMat);

  // Zero-allocation per-frame animation update
  const update = (dt: number, elapsed: number) => {
    if (disposed) return;

    skyMat.uniforms.uTime.value = elapsed;
    for (let i = 0; i < godRayMats.length; i++) {
      godRayMats[i].uniforms.uTime.value = elapsed;
    }

    particles.rotation.y += dt * 0.036;
    for (let i = 0; i < fogRibbons.length; i++) {
      fogRibbons[i].rotation.z += dt * (i % 2 === 0 ? 0.022 : -0.017);
    }

    // Wind-rippling weathered cloth war banners
    for (let b = 0; b < animatedBanners.length; b++) {
      const bn = animatedBanners[b];
      const posAttr = bn.geo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = bn.basePos;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        const hang = Math.min(1, Math.max(0, -by / 2.85));
        arr[i * 3 + 2] =
          bz +
          Math.sin(elapsed * 2.1 + bn.phase + hang * 3.1 + bx * 1.4) * 0.18 * hang * hang +
          Math.cos(elapsed * 3.7 + bn.phase * 1.3 + hang * 5.0) * 0.055 * hang;
      }
      posAttr.needsUpdate = true;
    }

    // Swaying hanging iron cage lanterns
    for (let i = 0; i < swayLanterns.length; i++) {
      const sl = swayLanterns[i];
      sl.pivot.rotation.z = Math.sin(elapsed * 1.6 + sl.phase) * 0.11;
      sl.pivot.rotation.x = Math.cos(elapsed * 1.2 + sl.phase * 1.3) * 0.06;
      sl.glowMat.emissiveIntensity = 0.65 + Math.sin(elapsed * 6.8 + sl.phase) * 0.16;
    }

    // Flickering braziers & distant watchtower beacons
    for (let i = 0; i < animatedBraziers.length; i++) {
      const br = animatedBraziers[i];
      if (br.light) {
        br.light.intensity =
          br.baseLightIntensity *
          (1 + Math.sin(elapsed * 7.8 + br.phase) * 0.14 + Math.sin(elapsed * 13.4 + br.phase * 1.7) * 0.08);
      }
      for (let f = 0; f < br.flames.length; f++) {
        const fl = br.flames[f];
        const { baseScaleY, baseRotZ, offset } = fl.userData;
        fl.scale.y = baseScaleY + Math.sin(elapsed * 11.2 + br.phase + offset) * 0.24;
        fl.rotation.z = baseRotZ + Math.sin(elapsed * 6.5 + br.phase + offset) * 0.18;
      }
    }
    for (let i = 0; i < distantFlames.length; i++) {
      const df = distantFlames[i];
      df.scale.y = 0.9 + Math.sin(elapsed * 8.4 + df.userData.offset) * 0.28;
    }

    // Rising brazier smoke wisps
    for (let i = 0; i < smokePuffs.length; i++) {
      const sp = smokePuffs[i];
      sp.age += dt;
      if (sp.age >= sp.life) sp.age -= sp.life;
      const t = sp.age / sp.life;
      sp.sprite.position.set(
        sp.origin.x + sp.driftX * sp.age + Math.sin(elapsed * 1.2 + i) * 0.14 * t,
        sp.origin.y + sp.riseSpeed * sp.age,
        sp.origin.z + sp.driftZ * sp.age,
      );
      const sz = 0.55 + t * 1.45;
      sp.sprite.scale.set(sz, sz, 1);
      sp.sprite.material.opacity = Math.sin(t * Math.PI) * 0.24;
    }

    // Rising brazier ember sparks
    for (let i = 0; i < emberCount; i++) {
      const em = emberData[i];
      em.age += dt;
      if (em.age >= em.life) em.age -= em.life;
      const t = em.age / em.life;
      const origin = animatedBraziers[em.bIdx].smokeOrigin;
      emberDummy.position.set(
        origin.x + Math.cos(elapsed * 2.1 + em.phase) * em.swirlR * (0.5 + t),
        origin.y - 0.18 + em.speed * em.age,
        origin.z + Math.sin(elapsed * 1.9 + em.phase) * em.swirlR * (0.5 + t),
      );
      emberDummy.scale.setScalar(Math.max(0.01, (1 - t) * 1.0));
      emberDummy.updateMatrix();
      embersMesh.setMatrixAt(i, emberDummy.matrix);
    }
    embersMesh.instanceMatrix.needsUpdate = true;

    // Circling distant silhouette ravens/crows
    for (let i = 0; i < birds.length; i++) {
      const bd = birds[i];
      const ang = elapsed * bd.speed + bd.phase;
      const x = Math.cos(ang) * bd.orbitR;
      const z = Math.sin(ang) * bd.orbitR - 6;
      const y = bd.baseY + Math.sin(elapsed * 0.65 + bd.phase) * 1.4;
      bd.root.position.set(x, y, z);
      bd.root.rotation.y = -ang;
      const flap = Math.sin(elapsed * 6.2 + bd.phase * 2.7) * 0.52;
      bd.wingL.rotation.z = flap;
      bd.wingR.rotation.z = -flap;
    }

    // Tumbling 3D wind flakes / ash chips
    for (let i = 0; i < flakeCount; i++) {
      const fl = flakeData[i];
      fl.x += fl.vx * dt;
      fl.y += fl.vy * dt + Math.sin(elapsed * 2.2 + fl.phase) * 0.12 * dt;
      fl.z += Math.cos(elapsed * 1.4 + fl.phase) * 0.45 * dt;
      if (fl.x > 18) fl.x = -18;
      if (fl.y < 0.2) fl.y = 7.8;
      if (fl.z > 18) fl.z = -18;
      if (fl.z < -18) fl.z = 18;
      flakeDummy.position.set(fl.x, fl.y, fl.z);
      flakeDummy.rotation.set(
        elapsed * fl.spin + fl.phase,
        elapsed * fl.spin * 0.7,
        elapsed * fl.spin * 0.5,
      );
      flakeDummy.updateMatrix();
      flakes.setMatrixAt(i, flakeDummy.matrix);
    }
    flakes.instanceMatrix.needsUpdate = true;

    // Post-boss sanctuary gate portal & sequential guiding floor trail
    const targetOpen = gateOpen ? 1 : 0;
    gateBlend += (targetOpen - gateBlend) * Math.min(1, dt * 3.2);
    const showGate = gateBlend > 0.01;
    if (gatePortalMesh && gatePortalMat) {
      gatePortalMesh.visible = showGate;
      gatePortalMat.uniforms.uTime.value = elapsed;
      gatePortalMat.uniforms.uOpen.value = gateBlend;
    }
    if (gateLight) {
      gateLight.intensity = gateBlend * (2.9 + Math.sin(elapsed * 4.2) * 0.45);
    }
    if (gateBeaconGroup) {
      gateBeaconGroup.visible = showGate;
      gateBeaconGroup.position.y = 4.5 + Math.sin(elapsed * 3.1) * 0.42;
      gateBeaconGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.22;
    }
    for (let i = 0; i < guideChevrons.length; i++) {
      const gc = guideChevrons[i];
      gc.mesh.visible = showGate;
      const pulse = 0.28 + 0.72 * Math.max(0, Math.sin(elapsed * 4.0 - gc.phase));
      gc.mat.opacity = gateBlend * pulse * 0.88;
    }
  };

  return {
    group,
    particles,
    colliders,
    arenaRadius,
    disposables,
    fogColor: biome.fogColor,
    skyTop: biome.skyTop,
    skyHorizon: biome.skyHorizon,
    keyColor: biome.keyLightColor,
    hemiSky: biome.hemiSky,
    hemiGround: biome.hemiGround,
    markDisposed: () => {
      disposed = true;
    },
    setGateOpen: (open: boolean) => {
      gateOpen = open;
    },
    update,
  };
}
