import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { BossDef } from "../types";
import type { OneShotKind, RiggedEntity } from "./realModels";

type P = [number, number, number];
type Section = [number, number, number, number?];
const { sin, cos, PI } = Math;
const smooth = (x: number, a: number, b: number) =>
  T.MathUtils.smoothstep(x, a, b);
export function ashGuard(b: BossDef): RiggedEntity {
  const root = new T.Group(),
    royal = b.archetype === "soberano";
  root.name = b.name;
  function joint(parent: T.Group, ...xyz: P) {
    const g = new T.Group();
    parent.add(g);
    g.position.set(...xyz);
    return g;
  }
  const model = joint(root, 0, 0, 0),
    hip = joint(model, 0, 1.77, 0),
    spine = joint(hip, 0, 0.15, 0),
    head = joint(spine, 0, 1.26, 0.07);
  model.scale.setScalar(royal ? 1.21 : 1.06);
  const steel = (color: string, m = 0.66, r = 0.39) =>
    new T.MeshStandardMaterial({
      color,
      metalness: m,
      roughness: r,
      side: T.DoubleSide,
    });
  const iron = steel("#383941"),
    edge = steel("#a38760"),
    silk = steel(b.biomeIndex ? b.colorSecondary : "#6e1416", 0.04, 0.88),
    shade = steel("#151419", 0.11, 0.81),
    blade = steel("#dadbde", 0.7, 0.22),
    ember = steel(b.colorGlow, 0.17);
  ember.emissive.set(b.colorGlow);
  const mats = [iron, edge, silk, shade, blade, ember];
  const malkor = b.number === 1;
  const ivory = steel("#d2b48b", 0.23, 0.42),
    copper = steel("#873b27", 0.62, 0.42);
  mats.push(ivory, copper);
  // Reproducible hammered metal and crosswoven fabric without touching combat RNG.
  let seed = b.number;
  const surfaces = [iron, silk, shade].map((mat, index) => {
    const pixels = new Uint8Array(128 * 128 * 4);
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        const noise = seed >>> 26;
        const value =
          index === 0
            ? 161 + noise + 19 * sin(0.49 * x + 0.098 * y) + 9 * cos(y * 0.98)
            : 160 + noise * 0.63 + 28 * sin((x * PI) / 2) * cos((y * PI) / 2);
        pixels.set([value, value, value, 255], 4 * (128 * y + x));
      }
    const tex = new T.DataTexture(pixels, 128, 128);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(index ? 2 : 1, index ? 6 : 1);
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    mat.map = mat.bumpMap = mat.roughnessMap = tex;
    mat.bumpScale = index ? 0.012 : 0.025;
    return tex;
  });
  const batches = new Map<T.Group, Map<T.Material, T.BufferGeometry[]>>();
  function put(p: T.Group, m: T.Material, g: T.BufferGeometry) {
    if (!batches.has(p)) batches.set(p, new Map());
    const bucket = batches.get(p)!;
    if (!bucket.has(m)) bucket.set(m, []);
    bucket.get(m)!.push(g.index ? g.toNonIndexed() : g);
  }
  // Loft asymmetric profiles around the vertical axis. The front is +Z.
  function form(p: T.Group, m: T.Material, rows: Section[], dip = 0, ribs = 0) {
    const n = 48,
      g = new T.PlaneGeometry(1, 1, n, rows.length - 1),
      pos = g.attributes.position;
    rows.forEach(([y, w, d, z = 0], i) => {
      for (let k = 0; k <= n; k++) {
        const a = (k * 2 * PI) / n,
          f = 1 + ribs * cos(12 * a);
        pos.setXYZ(
          i * (n + 1) + k,
          w * sin(a) * f,
          y - dip * Math.pow(Math.max(0, cos(a)), 6),
          d * cos(a) * f + z,
        );
      }
    });
    g.computeVertexNormals();
    put(p, m, g);
  }
  function line(p: T.Group, m: T.Material, r: number, ...points: P[]) {
    put(
      p,
      m,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v))),
        Math.max(4, points.length * 3),
        r,
        6,
        false,
      ),
    );
  }
  function band(
    p: T.Group,
    m: T.Material,
    y: number,
    w: number,
    d: number,
    h: number,
    dip = 0,
  ) {
    form(
      p,
      m,
      [
        [y, w, d],
        [y - h, w + 0.008, d + 0.008],
      ],
      dip,
    );
  }
  form(spine, shade, [
    [1.29, 0.14, 0.14],
    [1.1, 0.43, 0.26],
    [0.78, 0.51, 0.32],
    [0.36, 0.33, 0.23],
    [-0.3, 0.42, 0.29],
  ]);
  for (let j = 0; j < 7; j++) {
    const w = 0.35 + 0.13 * sin(j * 0.45),
      y = 0.24 + j * 0.123,
      d = 0.26 + 0.075 * sin(j * 0.45);
    form(
      spine,
      iron,
      [
        [y + 0.15, w - 0.032, d - 0.028],
        [y, w, d],
        [y - 0.026, w + 0.012, d + 0.012],
      ],
      0.083,
    );
    band(
      spine,
      j % 3 ? shade : edge,
      y - 0.02,
      w + 0.012,
      d + 0.012,
      0.018,
      0.083,
    );
  }
  for (let i = 0; i < 6; i++)
    band(
      spine,
      i === 2 ? edge : silk,
      0.23 - i * 0.042,
      0.39,
      0.305,
      0.045,
      0.045,
    );
  for (const s of [-1, 1]) {
    line(
      spine,
      edge,
      0.017,
      [s * 0.36, 1.03, 0.21],
      [s * 0.28, 0.87, 0.31],
      [s * 0.04, 0.36, 0.31],
    );
    for (let i = 0; i < 9; i++)
      line(
        spine,
        shade,
        0.022,
        [s * 0.33, 0.88 - i * 0.06, 0.25],
        [s * 0.27, 0.85 - i * 0.06, 0.293],
      );
  }
  form(head, shade, [
    [0.31, 0.02, 0.02],
    [0.18, 0.216, 0.21],
    [-0.02, 0.207, 0.221],
    [-0.255, 0.135, 0.17, 0.05],
    [-0.27, 0, 0],
  ]);
  function facet(parent: T.Group, mat: T.Material, pos: P, size: P, roll = 0) {
    put(
      parent,
      mat,
      new T.SphereGeometry(1, 16, 10)
        .scale(...size)
        .rotateZ(roll)
        .translate(...pos),
    );
  }
  function tooth(parent: T.Group, pos: P, len: number, angle: number) {
    put(
      parent,
      ivory,
      new T.ConeGeometry(0.019, len, 9).rotateZ(angle).translate(...pos),
    );
  }
  const jaw = joint(head, 0, -0.112, 0.132);
  jaw.name = "mask-jaw";
  if (malkor) {
    head.scale.setScalar(1.1);
    facet(head, iron, [0, -0.04, 0.223], [0.048, 0.089, 0.059]);
    facet(head, shade, [0, -0.152, 0.193], [0.131, 0.081, 0.057]);
    facet(jaw, iron, [0, -0.093, 0.076], [0.14, 0.069, 0.082]);
    line(
      jaw,
      edge,
      0.009,
      [-0.125, -0.078, 0.11],
      [0, -0.13, 0.16],
      [0.125, -0.078, 0.11],
    );
    for (const side of [-1, 1]) {
      facet(
        head,
        shade,
        [side * 0.1, 0.01, 0.194],
        [0.109, 0.058, 0.047],
        side * 0.27,
      );
      facet(
        head,
        ember,
        [side * 0.096, 0.009, 0.236],
        [0.068, 0.012, 0.012],
        side * 0.32,
      );
      facet(
        head,
        iron,
        [side * 0.118, 0.059, 0.193],
        [0.13, 0.039, 0.058],
        side * 0.31,
      );
      facet(
        head,
        copper,
        [side * 0.142, -0.061, 0.164],
        [0.102, 0.049, 0.064],
        side * 0.58,
      );
      line(
        head,
        edge,
        0.009,
        [side * 0.044, -0.05, 0.25],
        [side * 0.146, -0.032, 0.213],
        [side * 0.217, 0.024, 0.124],
      );
      line(
        head,
        iron,
        0.027,
        [side * 0.03, -0.089, 0.223],
        [side * 0.132, -0.1, 0.219],
        [side * 0.195, -0.06, 0.126],
      );
      tooth(jaw, [side * 0.124, -0.005, 0.135], 0.159, -side * 0.32);
      for (let j = 0; j < 3; j++) {
        tooth(
          head,
          [side * (0.018 + 0.032 * j), -0.119, 0.247 - 0.005 * j],
          0.059,
          PI,
        );
        tooth(
          jaw,
          [side * (0.017 + 0.03 * j), -0.052, 0.126 - 0.004 * j],
          0.047,
          0,
        );
      }
      for (let j = 0; j < 6; j++) {
        const x = side * (0.152 + j * 0.016);
        line(
          head,
          shade,
          0.02,
          [x, 0.12, -0.085],
          [x * 1.13, -0.17, -0.16],
          [x * 1.42, -0.48 - j * 0.034, -0.41],
        );
      }
      // Laced leather straps and brass rivets bridge the overlapping cuirass.
      for (let j = 0; j < 6; j++) {
        const y = 0.33 + j * 0.116;
        const x = side * (0.159 + 0.017 * j);
        facet(spine, edge, [x, y, 0.327], [0.023, 0.021, 0.018]);
        line(
          spine,
          silk,
          0.014,
          [x, y, 0.32],
          [x + side * 0.071, y + 0.043, 0.353],
          [x, y + 0.092, 0.32],
        );
      }
      line(
        spine,
        copper,
        0.035,
        [side * 0.45, 0.99, 0.181],
        [side * 0.33, 0.89, 0.29],
        [side * 0.19, 0.68, 0.349],
        [0, 0.55, 0.37],
      );
    }
    facet(spine, edge, [0, 0.53, 0.37], [0.103, 0.112, 0.039]);
    facet(spine, iron, [0, 0.53, 0.404], [0.085, 0.091, 0.024]);
    line(
      spine,
      ember,
      0.011,
      [-0.045, 0.552, 0.43],
      [0, 0.48, 0.43],
      [0.045, 0.552, 0.43],
    );
  } else {
    for (const s of [-1, 1]) {
      line(
        head,
        ember,
        0.014,
        [s * 0.038, 0.008, 0.224],
        [s * 0.103, 0.029, 0.205],
        [s * 0.164, 0.046, 0.151],
      );
      for (let i = 0; i < 4; i++)
        line(
          head,
          iron,
          0.022,
          [s * 0.16, -0.003 - i * 0.04, 0.141],
          [s * 0.11, -0.053 - i * 0.04, 0.212],
          [0, -0.073 - i * 0.042, 0.257],
        );
    }
  }
  for (let i = 0; i < 5; i++)
    band(
      spine,
      i % 2 ? shade : silk,
      1.22 - i * 0.045,
      0.25 + i * 0.041,
      0.246 + i * 0.03,
      0.075,
      0.095,
    );
  const hat = joint(head, 0, 0.09, 0);
  hat.rotation.z = -0.1;
  if (malkor) {
    hat.position.y = 0.145;
    hat.rotation.x = -0.095;
  }
  const radius = royal ? 0.48 : 0.76 + 0.04 * (b.biomeIndex % 3);
  form(
    hat,
    iron,
    [
      [0.385, 0, 0],
      [0.36, 0.125, 0.125],
      [0.275, 0.21, 0.21],
      [0.048, radius * 0.86, radius * 0.86],
      [0, radius, radius],
      [-0.022, radius, radius],
      [-0.012, 0.15, 0.15],
    ],
    0,
    0.009,
  );
  band(hat, edge, 0.006, radius, radius, 0.014);
  for (let j = 0; j < 32; j++) {
    const a = (j * PI) / 16,
      x = sin(a),
      z = cos(a);
    line(
      hat,
      j % 4 ? shade : edge,
      0.006,
      [0.11 * x, 0.367, 0.11 * z],
      [0.22 * x, 0.275, 0.22 * z],
      [radius * x, 0.006, radius * z],
    );
    if (royal && j % 4 === 0)
      line(
        hat,
        edge,
        0.031,
        [0.31 * x, 0.14, 0.31 * z],
        [0.36 * x, 0.45, 0.36 * z],
        [0.42 * x, 0.67, 0.42 * z],
      );
  }
  const legs: { thigh: T.Group; shin: T.Group; foot: T.Group; s: number }[] =
      [],
    arms: { arm: T.Group; elbow: T.Group; hand: T.Group; s: number }[] = [];
  for (const s of [-1, 1]) {
    const thigh = joint(hip, s * 0.244, 0, s * 0.16),
      shin = joint(thigh, 0, -0.8, 0),
      foot = joint(shin, 0, -0.77, 0);
    legs.push({ thigh, shin, foot, s });
    form(
      thigh,
      shade,
      [
        [0.08, 0.19, 0.2],
        [-0.28, 0.221, 0.24],
        [-0.68, 0.178, 0.193],
        [-0.86, 0.148, 0.15],
      ],
      0,
      0.05,
    );
    form(
      shin,
      iron,
      [
        [0.12, 0.16, 0.19],
        [0, 0.18, 0.217],
        [-0.29, 0.166, 0.155],
        [-0.73, 0.098, 0.118],
        [-0.82, 0.114, 0.13],
      ],
      0.026,
    );
    for (let j = 0; j < 5; j++)
      band(
        shin,
        j === 0 ? edge : shade,
        -j * 0.147,
        0.185 - j * 0.016,
        0.224 - j * 0.023,
        0.035,
        0.034,
      );
    form(foot, shade, [
      [0.12, 0.114, 0.12],
      [-0.08, 0.148, 0.27, 0.11],
      [-0.18, 0.16, 0.31, 0.138],
      [-0.2, 0, 0, 0.13],
    ]);
    const arm = joint(spine, s * 0.495, 0.93, 0),
      elbow = joint(arm, 0, -0.62, 0),
      hand = joint(elbow, 0, -0.58, 0);
    arms.push({ arm, elbow, hand, s });
    if (malkor) {
      facet(
        hand,
        shade,
        [-s * 0.101, -0.035, 0.086],
        [0.05, 0.097, 0.059],
        s * 0.29,
      );
      for (let j = 0; j < 4; j++) {
        facet(
          hand,
          edge,
          [s * 0.072, -0.111, 0.089 - 0.056 * j],
          [0.027, 0.024, 0.024],
        );
        const y = 0.065 - j * 0.115;
        line(
          arm,
          copper,
          0.012,
          [s * 0.196, y, -0.16],
          [s * 0.245, y - 0.015, 0],
          [s * 0.19, y - 0.029, 0.19],
        );
      }
      if (s === 1)
        for (let i = 0; i < 3; i++) {
          const y = 0.24 - i * 0.108;
          form(
            arm,
            iron,
            [
              [y, 0.17, 0.184],
              [y - 0.09, 0.296, 0.304],
              [y - 0.12, 0.306, 0.318],
            ],
            0.072,
          );
          band(arm, edge, y - 0.12, 0.307, 0.319, 0.014, 0.072);
        }
    }
    form(arm, shade, [
      [0.13, 0.12, 0.13],
      [0, 0.21, 0.226],
      [-0.48, 0.166, 0.18],
      [-0.69, 0.124, 0.14],
    ]);
    for (let j = 0; j < 4; j++) {
      const y = 0.19 - j * 0.115,
        w = 0.246 - j * 0.012;
      form(
        arm,
        iron,
        [
          [y, w - 0.115, w - 0.095],
          [y - 0.116, w, w + 0.023],
          [y - 0.17, w + 0.018, w + 0.045],
        ],
        0.055,
      );
      band(
        arm,
        j === 0 ? edge : shade,
        y - 0.17,
        w + 0.019,
        w + 0.046,
        0.016,
        0.055,
      );
    }
    form(elbow, iron, [
      [0.07, 0.143, 0.15],
      [-0.13, 0.17, 0.18],
      [-0.48, 0.101, 0.11],
      [-0.57, 0.104, 0.115],
    ]);
    for (let j = 0; j < 5; j++)
      band(
        elbow,
        j === 4 ? edge : shade,
        -0.11 - j * 0.1,
        0.175 - j * 0.016,
        0.19 - j * 0.017,
        0.027,
      );
    form(hand, shade, [
      [0.103, 0.103, 0.11],
      [-0.1, 0.116, 0.125],
      [-0.19, 0.061, 0.08],
      [-0.21, 0, 0],
    ]);
    for (let j = 0; j < 4; j++)
      line(
        hand,
        iron,
        0.032,
        [s * 0.064, -0.04, 0.085 - 0.055 * j],
        [0, -0.17, 0.092 - 0.055 * j],
        [-s * 0.079, -0.13, 0.09 - 0.055 * j],
      );
  }
  const sword = joint(arms[0].hand, 0, -0.065, 0);
  sword.name = "guard-sword";
  band(sword, shade, 0.28, 0.049, 0.049, 0.78);
  for (let j = 0; j < 11; j++)
    band(sword, edge, 0.23 - j * 0.067, 0.052, 0.052, 0.012);
  band(sword, edge, 0.32, 0.17, 0.145, 0.058);
  form(sword, iron, [
    [0.321, 0, 0],
    [0.32, 0.174, 0.15],
    [0.266, 0.174, 0.15],
    [0.265, 0, 0],
  ]);
  const length = royal ? 2.53 : 2.18;
  for (const s of [-1, 1]) {
    const path = (x: number): P[] =>
      Array.from({ length: 10 }, (_, i) => [
        x * (1 - i * 0.035) + 0.31 * (i / 9) ** 3,
        0.31 + (length * i) / 9,
        s * 0.014,
      ]);
    line(sword, blade, 0.041, ...path(0.053));
    line(sword, iron, 0.046, ...path(-0.018));
    line(
      sword,
      ember,
      0.009,
      ...path(0.013).map(([x, y]): P => [x, y, s * 0.059]),
    );
  }
  const ribbons: T.PlaneGeometry[] = [];
  if (malkor)
    for (let j = 0; j < 2; j++) {
      const strip = new T.PlaneGeometry(1, 1, 4, 24);
      const fabric = new T.Mesh(strip, silk);
      fabric.frustumCulled = false;
      fabric.castShadow = true;
      spine.add(fabric);
      ribbons.push(strip);
    }
  const cloths: { geo: T.PlaneGeometry; a: number; h: number; w: number }[] =
    [];
  for (let j = 0; j < 15; j++) {
    const a = (j - 7) * 0.354,
      h = 1.36 + 0.23 * cos(a * 1.7) + 0.09 * sin(j * 17);
    const geo = new T.PlaneGeometry(1, 1, 5, 12);
    const panel = new T.Mesh(geo, j % 4 === 1 ? silk : shade);
    panel.castShadow = true;
    panel.frustumCulled = false;
    hip.add(panel);
    cloths.push({ geo, a, h, w: 0.415 });
  }
  for (const [parent, batch] of batches)
    for (const [mat, gs] of batch) {
      const mesh = new T.Mesh(mergeGeometries(gs), mat);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      gs.forEach((g) => g.dispose());
    }
  batches.clear();
  const auraRing = new T.Mesh(
    new T.RingGeometry(0.84, 0.854, 56),
    new T.MeshBasicMaterial({
      color: b.colorGlow,
      opacity: 0.27,
      transparent: true,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -PI / 2;
  root.add(auraRing);
  const mixer = new T.AnimationMixer(model);
  let time = 0,
    walk = 0,
    gait = 0,
    age = 9,
    action: OneShotKind = "hurt",
    duration = 0.4,
    wind = 0;
  let spell = 0,
    lean = 0,
    wrath = 0,
    lag = 0;
  const damp = T.MathUtils.damp;
  // Foot targets are held in arena coordinates during the support part of each step.
  const planted = legs.map(() => new T.Vector3());
  const target = new T.Vector3(),
    velocity = new T.Vector3(),
    prev = new T.Vector3(),
    local = new T.Vector3();
  const inverse = new T.Quaternion();
  let initialized = false,
    landing = 0,
    airborne = 0,
    brake = 0,
    follow = 0,
    clothTurn = 0;
  legs.forEach(({ foot, s }) => (foot.name = s < 0 ? "leftBoot" : "rightBoot"));
  const axis = new T.Vector3(0, 1, 0),
    dir = new T.Vector3(),
    chest = new T.Quaternion(),
    localBlade = new T.Vector3(),
    correction = new T.Quaternion(),
    relative = new T.Quaternion(),
    aim = new T.Quaternion(),
    poseQ = new T.Quaternion().setFromUnitVectors(
      axis,
      new T.Vector3(-0.74, -0.37, 0.52).normalize(),
    );
  return {
    root,
    model,
    mixer,
    auraRing,
    glowColor: ember.color.getHex(),
    hitMats: mats,
    baseEmissives: mats.map((m) => m.emissive.clone()),
    baseEmissiveIntensities: mats.map((m) => m.emissiveIntensity),
    playOneShot(kind, speed = 1) {
      if (action === "death") return;
      action = kind;
      age = 0;
      const phase = root.userData.phase ?? 1;
      duration =
        (
          { attack0: 0.82, attack1: 0.76, attack2: 1.08 } as Partial<
            Record<OneShotKind, number>
          >
        )[kind]! / (phase === 3 ? 1.18 : phase === 2 ? 1.09 : 1) ||
        (kind === "death" ? 0.92 : kind === "hurt" ? 0.27 : 0.68 / speed);
    },
    isOneShotActive: () => age < duration,
    update(dt, state) {
      time += dt;
      age += dt;
      const t = Math.min(1, age / duration),
        p = state.bossPose;
      const fall = action === "death" ? smooth(t, 0, 1) : 0;
      const hit = action === "hurt" ? sin(t * PI) : 0;
      const cut = action.startsWith("attack") && t < 1,
        over = action === "attack2",
        reverse = action === "attack1" ? -1 : 1;
      const prep = cut ? smooth(t, 0, 0.57) - smooth(t, 0.6, 0.87) : 0;
      const swing = cut
        ? smooth(t, 0.61, 0.9) * (1 - smooth(t, 0.94, 1) * 0.22)
        : 0;
      const dash = p === "dash" ? 1 : 0;
      // The torso recovers after the blade passes through, even without another attack.
      follow = damp(follow, swing * reverse, dt > 0 && swing ? 28 : 7, dt);
      clothTurn = damp(clothTurn, follow, 5, dt);
      landing = damp(
        landing,
        p === "leapLand" ? 1 : 0,
        p === "leapLand" ? 23 : 6,
        dt,
      );
      airborne = damp(airborne, p === "leapAir" ? 1 : 0, 16, dt);
      brake = damp(brake, p === "evade" ? 1 : 0, 13, dt);
      wind = damp(
        wind,
        p === "cast" || p === "windup" || p === "leapAir" ? 1 : 0,
        9,
        dt,
      );
      if (!initialized) prev.copy(root.position);
      local.subVectors(root.position, prev).setY(0);
      prev.copy(root.position);
      const distance = local.length() / model.scale.x;
      const moving = state.moving && p !== "leapAir";
      const speed = dt > 0 ? Math.min(9, distance / dt) : 0;
      if (dt > 0)
        velocity.lerp(
          local.multiplyScalar(1 / dt).clampLength(0, 9),
          1 - Math.exp(-16 * dt),
        );
      walk = damp(walk, moving ? Math.min(1, speed * 0.65) : 0, 12, dt);
      gait += Math.min(0.75, (distance * PI) / (royal ? 0.86 : 0.92));
      const step = sin(gait) * walk;
      const turn = reverse * 0.86 * prep - 1.04 * follow;
      hip.position.x =
        0.066 * cos(gait) * walk - 0.075 * brake * (state.strafeDir || 1);
      hip.position.z = damp(
        hip.position.z,
        -0.13 * prep + 0.18 * Math.abs(follow) - 0.13 * brake,
        14,
        dt,
      );
      hip.position.y = damp(
        hip.position.y,
        1.645 -
          0.28 * landing -
          0.18 * brake -
          0.11 * wind -
          0.1 * prep -
          0.14 * Math.abs(follow) -
          0.12 * walk +
          0.035 * Math.abs(step) -
          1.27 * fall,
        17,
        dt,
      );
      hip.rotation.y = damp(
        hip.rotation.y,
        -0.21 + 0.23 * step + 0.26 * turn,
        16,
        dt,
      );
      spine.rotation.y = damp(
        spine.rotation.y,
        0.07 - 0.28 * step + 0.74 * turn,
        21,
        dt,
      );
      spine.rotation.x = damp(
        spine.rotation.x,
        0.13 +
          0.04 * sin(2 * time) +
          0.19 * walk -
          0.18 * prep +
          0.38 * Math.abs(follow) +
          0.36 * landing -
          0.25 * brake -
          0.26 * hit +
          0.17 * dash +
          1.3 * fall,
        18,
        dt,
      );
      spell = damp(spell, p === "cast" ? 1 : 0, 9, dt);
      wrath = damp(wrath, (root.userData.phase ?? 1) > 1 ? 1 : 0, 3, dt);
      lean = damp(
        lean,
        p === "strafe" || p === "evade" ? state.strafeDir || 1 : 0,
        8,
        dt,
      );
      lag = damp(lag, spine.rotation.y, 5, dt);
      spine.rotation.z = 0.083 * lean - 0.061 * follow - 0.11 * hit;
      spine.scale.x = 1 + 0.015 * sin(time * 2.25) + 0.024 * wind;
      head.rotation.y = damp(
        head.rotation.y,
        -0.78 * (hip.rotation.y + spine.rotation.y) - 0.14 * lean,
        18,
        dt,
      );
      head.rotation.z = -0.48 * spine.rotation.z + 0.045 * prep;
      jaw.rotation.x =
        0.045 +
        0.042 * sin(2.25 * time) +
        0.19 * hit +
        0.23 * Math.abs(follow) +
        0.46 * spell;
      if (malkor) hat.rotation.x = -0.095 - 0.14 * spell + 0.035 * landing;
      head.rotation.x =
        -0.095 - 0.44 * spine.rotation.x + 0.055 * sin(time * 1.7);
      inverse.copy(root.quaternion).invert();
      for (const [i, { thigh, shin, foot, s }] of legs.entries()) {
        const cycle = (gait / (2 * PI) + i * 0.5) % 1;
        const u = smooth(cycle, 0.5, 1);
        const lift = walk * sin(PI * u);
        const anchor = planted[i];
        target
          .set(s * 0.39, 0, s * 0.19)
          .multiplyScalar(model.scale.x)
          .applyQuaternion(root.quaternion)
          .add(root.position);
        target.y = 0;
        if (
          !initialized ||
          anchor.distanceTo(target) > 1.1 * model.scale.x ||
          airborne > 0.2
        )
          anchor.copy(target);
        else if (cycle > 0.5 && moving) {
          target.addScaledVector(
            velocity,
            Math.min(0.13, 0.39 / Math.max(1, speed)),
          );
          anchor.lerp(target, 1 - Math.exp(-dt * (8 + 28 * u)));
        } else if (!moving) anchor.lerp(target, 1 - Math.exp(-dt * 6));
        local
          .subVectors(anchor, root.position)
          .applyQuaternion(inverse)
          .divideScalar(model.scale.x);
        local.y = 0.2 + 0.22 * lift + airborne * (i ? 0.28 : 0.51);
        local
          .sub(hip.position)
          .applyAxisAngle(axis, -hip.rotation.y)
          .sub(thigh.position);
        // Solve the triangle formed by the thigh, shin and ankle, with the knee facing forward.
        const vertical = Math.hypot(local.x, local.y);
        const d = T.MathUtils.clamp(local.length(), 0.08, 1.5699);
        const bend = Math.acos(
          T.MathUtils.clamp(
            (d * d - 0.8 ** 2 - 0.77 ** 2) / (2 * 0.8 * 0.77),
            -1,
            1,
          ),
        );
        const pitch =
          -Math.atan2(local.z, vertical) -
          Math.atan2(0.77 * sin(bend), 0.8 + 0.77 * cos(bend));
        thigh.rotation.set(
          pitch * (1 - fall) - 1.06 * fall,
          0,
          Math.atan2(local.x, -local.y) * (1 - fall),
          "ZXY",
        );
        shin.rotation.x = bend * (1 - fall) + 1.72 * fall;
        foot.quaternion
          .copy(thigh.quaternion)
          .multiply(shin.quaternion)
          .invert();
        foot.rotateY(-hip.rotation.y + s * 0.11);
        foot.rotateX(0.23 * lift + 0.45 * airborne);
      }
      initialized = true;
      // Carry the hilt forward before reversing the cut. Avoid folding the
      // forearm behind the pauldron during the cross-body backswing.
      const backhand = cut && reverse < 0 ? 1 - smooth(t, 0.59, 0.98) : 0;
      for (const { arm, elbow, hand, s } of arms) {
        const weapon = s < 0;
        arm.rotation.x = damp(
          arm.rotation.x,
          -0.15 +
            s * step * 0.51 * (1 - backhand) -
            (weapon
              ? (over ? 2.56 : 1.04) * prep +
                backhand * (0.93 - 0.82 * prep) +
                1.28 * swing +
                1.4 * wind +
                dash
              : 0.35 - 0.65 * swing + 0.65 * wind + 0.68 * spell),
          21,
          dt,
        );
        arm.rotation.z = damp(
          arm.rotation.z,
          s *
            (0.22 +
              (weapon
                ? (0.9 - 0.65 * backhand) * prep +
                  0.52 * swing +
                  (p === "spin" ? 1 : 0)
                : 0.28 * swing + 0.61 * spell)),
          17,
          dt,
        );
        elbow.rotation.x = damp(
          elbow.rotation.x,
          -0.51 -
            0.21 * wind -
            (weapon
              ? (0.6 - 0.73 * backhand) * prep - 0.4 * swing
              : 0.22 * sin(time * 1.8)),
          16,
          dt,
        );
        hand.rotation.z = weapon ? -0.14 : 0.12 + 0.53 * spell;
        if (!weapon) hand.rotation.x = -0.46 * spell + 0.12 * hit;
        arm.position.y =
          0.93 + 0.035 * sin(time * 2.25) + 0.057 * prep * (weapon ? 1 : -1);
      }
      // Aim in actor space so the strike crosses the target regardless of torso rotation.
      chest.copy(hip.quaternion).multiply(spine.quaternion);
      relative
        .copy(chest)
        .multiply(arms[0].arm.quaternion)
        .multiply(arms[0].elbow.quaternion)
        .multiply(arms[0].hand.quaternion);
      dir.set(-0.74, -0.37 + 0.12 * walk + 0.17 * landing, 0.52);
      if (cut) {
        const u = smooth(t, 0.61, 1);
        const arc = reverse < 0 ? 1.14 - 1.68 * u : (u - 0.8) * 2.4;
        if (over) dir.set(-0.14, Math.cos(u * 2.03), Math.sin(u * 2.03));
        else dir.set(sin(arc), 0.52 - 0.78 * u, cos(arc));
      } else if (p === "spin") dir.set(-1, 0.04, 0.1);
      else if (dash) dir.set(0, -0.07, 1);
      else if (wind > 0.1) dir.set(-0.42, wind, 0.58);
      aim.setFromUnitVectors(axis, dir.normalize());
      poseQ.slerp(aim, 1 - Math.exp(-dt * (cut ? 20 : 10)));
      // Project the interpolated blade onto a safe forward cone in chest space.
      // Only constrain inward sweeps. Preserve the outward guard and vertical lift.
      localBlade
        .copy(axis)
        .applyQuaternion(poseQ)
        .applyQuaternion(chest.invert());
      if (localBlade.x > 0 && localBlade.z < 0.54 * localBlade.x) {
        dir.copy(localBlade);
        dir.z = 0.54 * dir.x;
        dir.normalize();
        chest.invert();
        correction.setFromUnitVectors(
          localBlade.applyQuaternion(chest),
          dir.applyQuaternion(chest),
        );
        poseQ.premultiply(correction).normalize();
      }
      sword.quaternion.copy(relative.invert()).multiply(poseQ);
      // Keep the blade outside the forearm even while the elbow folds for an overhead cut.
      localBlade
        .copy(axis)
        .applyQuaternion(sword.quaternion)
        .applyQuaternion(arms[0].hand.quaternion);
      if (localBlade.y > 0.61) {
        dir.copy(localBlade).setY(0);
        if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1);
        dir.setLength(Math.sqrt(1 - 0.61 ** 2)).setY(0.61);
        correction.setFromUnitVectors(localBlade, dir);
        sword.quaternion.premultiply(
          aim
            .copy(arms[0].hand.quaternion)
            .invert()
            .multiply(correction)
            .multiply(arms[0].hand.quaternion),
        );
      }
      ember.emissiveIntensity =
        1.7 + wind * 3 + prep * 2 + (root.userData.phase ?? 1) * 0.34;
      if (malkor) {
        ember.emissiveIntensity +=
          wrath * (0.92 + 0.53 * sin(time * 6)) + spell * 1.4;
        copper.emissive
          .set(b.colorGlow)
          .multiplyScalar(0.09 * wrath + 0.15 * spell);
        ribbons.forEach((geo, j) => {
          const pos = geo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const v = Math.floor(i / 5) / 24,
              u = (i % 5) / 4 - 0.5;
            const wave = sin(4 * time - 7 * v + j * 1.4);
            pos.setXYZ(
              i,
              0.19 +
                j * 0.094 +
                0.31 * v +
                0.21 * v * wave +
                0.43 * v * (lag - spine.rotation.y) +
                u * (0.18 - 0.067 * v),
              1.12 -
                v * (1.19 + j * 0.41) +
                v * (0.13 * wave + 0.45 * walk + 0.37 * spell) +
                0.057 * u * sin(7 * v + time),
              -0.25 -
                v * (0.56 + 0.39 * walk + 0.47 * spell) +
                0.064 * v * cos(5 * u + v * 6),
            );
          }
          pos.needsUpdate = true;
          geo.computeVertexNormals();
        });
      }
      iron.emissive.set(b.colorGlow).multiplyScalar(state.flash * 0.86);
      for (const { geo, a, h, w } of cloths) {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const u = (i % 6) / 5 - 0.5,
            v = Math.floor(i / 6) / 12,
            theta =
              a +
              w * u +
              0.28 * v * v * sin(3 * time + a) +
              (0.16 * prep - 0.36 * clothTurn) * v;
          const r =
            0.373 +
            0.37 * v +
            0.065 * cos(6 * u) * v +
            0.14 * v * Math.abs(step) +
            v * v * (0.11 * landing + 0.13 * spell);
          pos.setXYZ(
            i,
            sin(theta) * r,
            0.15 - v * h + 0.12 * v * v * sin((i % 6) * 7 + a * 21),
            -cos(theta) * r -
              v *
                v *
                (0.12 +
                  0.48 * walk +
                  0.21 * airborne +
                  0.15 * sin(time * 3 + a)),
          );
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
      }
    },
    dispose() {
      root.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
      surfaces.forEach((tex) => tex.dispose());
      mats.forEach((m) => m.dispose());
      auraRing.material.dispose();
      mixer.uncacheRoot(model);
    },
  };
}
