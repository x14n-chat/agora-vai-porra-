import { ashGuard } from "./ashGuard.ts";
import * as T from "three";
import type { BossDef } from "../types";
import type { OneShotKind, RiggedEntity } from "./realModels";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type Point = [number, number, number];
type Joint = T.Object3D;
const PI = Math.PI;
const sides = [-1, 1];

export async function loadRiggedBoss(b: BossDef): Promise<RiggedEntity> {
  if (["cavaleiro", "soberano"].includes(b.archetype)) return ashGuard(b);
  const root = new T.Group();
  root.name = b.name;
  const form = b.archetype,
    zone = b.biomeIndex;
  const spider = form === "aracnideo",
    beast = form === "fera",
    snake = form === "serpente";
  const dragon = form === "draco",
    angel = form === "serafim",
    king = form === "soberano";
  const mage = form === "lich",
    giant = form === "golem",
    reaper = form === "ceifador";
  const low = spider || beast || dragon;
  const floating = angel || mage || reaper;
  function group(parent: Joint, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  const model = group(root);
  const body = group(model);
  const height = spider ? 1.28 : low ? 1.6 : snake ? 2.25 : 2.08;
  const material = (color: string, m: number, r: number) =>
    new T.MeshStandardMaterial({
      color,
      metalness: m,
      roughness: r,
      flatShading: false,
    });
  const iron = material("#252533", 0.73, 0.36);
  const shell = material(b.colorPrimary, 0.48, 0.45);
  const cloth = material(b.colorSecondary, 0.14, 0.75);
  const trim = material(
    [
      "#e9a556",
      "#98dcd4",
      "#d8efff",
      "#ffca61",
      "#d69968",
      "#b8eedb",
      "#fff1ae",
      "#ba95ed",
      "#ff9859",
      "#e5c679",
    ][zone],
    0.72,
    0.28,
  );
  const bone = material("#e6d7b8", 0.27, 0.42);
  const fire = material(b.colorGlow, 0.1, 0.27);
  fire.emissive.set(b.colorGlow);
  const mats = [iron, shell, cloth, trim, bone, fire];
  const glowColor = fire.color.getHex();
  const parts = new Map<Joint, Map<T.Material, T.BufferGeometry[]>>();
  // Bake rigid pieces together per joint and finish. No geometry creation during play.
  function add(
    p: Joint,
    geo: T.BufferGeometry,
    m: T.Material,
    x = 0,
    y = 0,
    z = 0,
  ) {
    if (!parts.has(p)) parts.set(p, new Map());
    const map = parts.get(p)!;
    if (!map.has(m)) map.set(m, []);
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.translate(x, y, z);
    map.get(m)!.push(g);
    if (g !== geo) geo.dispose();
  }
  function oval(
    p: Joint,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    add(p, new T.SphereGeometry(1, 20, 14).scale(w, h, d), m, x, y, z);
  }
  function pole(
    p: Joint,
    m: T.Material,
    a: Point,
    c: Point,
    r: number,
    end = 0,
    n = 8,
  ) {
    const start = new T.Vector3(...a),
      v = new T.Vector3(...c).sub(start);
    const mid = start.addScaledVector(v, 0.5);
    const g = new T.CylinderGeometry(end, r, v.length(), n);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        v.normalize(),
      ),
    );
    add(p, g, m, mid.x, mid.y, mid.z);
  }
  function plate(
    p: Joint,
    m: T.Material,
    points: number[][],
    z: number,
    depth = 0.08,
  ) {
    const path = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    add(
      p,
      new T.ExtrudeGeometry(path, {
        depth,
        bevelSize: 0.018,
        bevelThickness: 0.018,
        bevelSegments: 1,
      }),
      m,
      0,
      0,
      z,
    );
  }
  function ring(
    p: Joint,
    m: T.Material,
    r: number,
    y: number,
    z: number,
    t = 0.035,
  ) {
    add(p, new T.TorusGeometry(r, t, 6, 48), m, 0, y, z);
  }
  const limbs: T.Group[] = [],
    wings: T.Group[] = [],
    arms: T.Group[] = [];
  const helm = group(body, 0, low ? 0.43 : 0.98, low ? 0.92 : 0.04);
  const mantle = group(body, 0, 0.45, -0.38);
  const crest = group(helm, 0, 0.2, 0);
  // Each order has a different headpiece, readable against the skyline.
  for (const s of sides) {
    const h = [0.68, 0.47, 0.86, 0.54, 0.3, 0.69, 0.42, 0.7, 0.48, 0.83][zone];
    const w = [0.46, 0.74, 0.37, 0.64, 0.57, 0.81, 0.45, 0.61, 0.37, 0.51][
      zone
    ];
    const metal = zone === 2 || zone === 1 ? bone : trim;
    pole(
      crest,
      metal,
      [s * 0.24, 0, 0],
      [s * w, h * 0.49, -0.13],
      0.105,
      0.075,
    );
    pole(
      crest,
      metal,
      [s * w, h * 0.49, -0.13],
      [s * (w + (zone % 2 ? 0.18 : -0.09)), h, -0.21],
      0.08,
    );
    if ([1, 3, 5, 8].includes(zone))
      for (let j = 0; j < 3; j++)
        pole(
          crest,
          j === 1 ? fire : metal,
          [s * (0.29 + j * 0.08), 0.08 * j, 0],
          [s * (0.51 + j * 0.13), 0.3 + j * 0.08, -0.33],
          0.054,
        );
    if (king || zone === 9 || zone === 2)
      pole(crest, metal, [s * 0.12, 0, 0.22], [s * 0.18, h * 0.87, 0.24], 0.09);
  }
  if (zone === 6 || zone === 7 || king || angel) {
    ring(mantle, trim, 1.13, 0.52, -0.29);
    ring(mantle, fire, 1.02, 0.52, -0.29, 0.014);
    for (let j = 0; j < 16; j++) {
      const x = Math.cos((j * PI) / 8),
        y = Math.sin((j * PI) / 8);
      const length = j % 2 ? 1.24 : 1.48;
      pole(
        mantle,
        trim,
        [x * 1.1, 0.52 + y * 1.1, -0.29],
        [x * length, 0.52 + y * length, -0.29],
        0.068,
      );
    }
  }
  oval(helm, iron, 0, 0, 0, 0.41, 0.45, 0.38);
  if (low || snake) {
    const nose = spider ? 0.36 : dragon ? 0.78 : 0.61;
    oval(helm, shell, 0, -0.1, nose * 0.57, 0.34, 0.24, nose * 0.64);
    oval(helm, iron, 0, -0.32, nose * 0.6, 0.26, 0.1, nose * 0.52);
    for (const s of sides) {
      pole(
        helm,
        bone,
        [s * 0.24, -0.14, nose],
        [s * 0.19, -0.54, nose + 0.09],
        0.085,
      );
      for (let j = 0; j < (spider ? 4 : 1); j++)
        oval(
          helm,
          fire,
          s * (0.17 + j * 0.054),
          0.11 + j * 0.05,
          0.35 - j * 0.059,
          0.083,
          0.064,
          0.061,
        );
      for (let j = 0; j < 4; j++)
        pole(
          helm,
          trim,
          [s * 0.22, 0, -j * 0.13],
          [s * 0.62, 0.23 - j * 0.1, -0.25 - j * 0.14],
          0.125,
        );
    }
  } else if (mage || reaper || angel || giant) {
    if (giant) {
      pole(helm, shell, [0, -0.48, 0], [0, 0.3, 0], 0.44, 0.61, 6);
      ring(helm, trim, 0.23, 0, 0.54);
      oval(helm, fire, 0, 0, 0.54, 0.18, 0.18, 0.14);
    } else if (angel) {
      plate(
        helm,
        bone,
        [
          [-0.32, 0.28],
          [0, 0.47],
          [0.32, 0.28],
          [0.23, -0.24],
          [0, -0.53],
          [-0.23, -0.24],
        ],
        0.3,
      );
      for (const side of sides)
        for (let i = 0; i < 3; i++)
          pole(
            helm,
            trim,
            [0, 0.09 - i * 0.09, 0.43],
            [side * (0.65 - 0.1 * i), 0.48 - i * 0.25, 0.29],
            0.063,
          );
    } else {
      crest.visible = false;
      pole(helm, cloth, [0, -0.46, -0.12], [0, 0.67, -0.31], 0.64, 0.15);
      oval(helm, iron, 0, 0, 0.14, 0.44, 0.51, 0.38);
      for (const side of sides) {
        pole(helm, trim, [0, 0.55, 0.24], [side * 0.45, 0, 0.27], 0.04, 0.025);
        pole(
          helm,
          trim,
          [side * 0.45, 0, 0.27],
          [side * 0.5, -0.48, 0.26],
          0.025,
          0.05,
        );
      }
      if (mage) {
        ring(helm, trim, 0.19, 0, 0.54);
        oval(helm, fire, 0, 0, 0.56, 0.055, 0.14, 0.05);
        for (let j = -2; j <= 2; j++)
          pole(
            helm,
            trim,
            [j * 0.15, 0.29, 0],
            [j * 0.28, 0.98 - Math.abs(j) * 0.14, -0.13],
            0.088,
          );
      } else {
        oval(helm, bone, 0, 0.02, 0.46, 0.29, 0.34, 0.13);
        for (const side of sides) {
          oval(helm, iron, side * 0.12, 0.04, 0.57, 0.11, 0.1, 0.05);
          oval(helm, fire, side * 0.12, 0.04, 0.615, 0.03, 0.044, 0.02);
          for (let i = 0; i < 3; i++)
            pole(
              helm,
              bone,
              [side * (i + 0.5) * 0.056, -0.15, 0.54],
              [side * (i + 0.5) * 0.056, -0.39 + i * 0.03, 0.54],
              0.028,
              0.018,
            );
        }
      }
    }
  } else {
    plate(
      helm,
      trim,
      [
        [-0.37, 0.24],
        [0, 0.43],
        [0.37, 0.24],
        [0.36, 0.17],
        [0, 0.07],
        [-0.36, 0.17],
      ],
      0.29,
    );
    plate(
      helm,
      fire,
      [
        [-0.34, 0.12],
        [0, 0.025],
        [0.34, 0.12],
        [0.28, 0.025],
        [0, -0.045],
        [-0.28, 0.025],
      ],
      0.365,
      0.03,
    );
    plate(
      helm,
      shell,
      [
        [-0.3, -0.04],
        [0, -0.1],
        [0.3, -0.04],
        [0.23, -0.31],
        [0, -0.54],
        [-0.23, -0.31],
      ],
      0.32,
    );
    pole(helm, trim, [0, 0.3, 0.43], [0, -0.5, 0.46], 0.052, 0.012);
    for (const s of sides)
      for (let j = 1; j <= 3; j++)
        pole(
          helm,
          trim,
          [s * 0.065 * j, -0.13, 0.428],
          [s * 0.058 * j, -0.42 + j * 0.042, 0.428],
          0.014,
          0.009,
        );
  }
  const vertebrae: T.Group[] = [];
  if (snake) {
    for (let j = 0; j < 12; j++) {
      const t = j / 11;
      const vertebra = group(body);
      vertebrae.push(vertebra);
      oval(
        vertebra,
        j % 3 === 1 ? trim : shell,
        0.38 * Math.sin(t * 6),
        -1.95 + 2.65 * t,
        -0.28 * Math.sin(5 * t),
        0.55 - 0.22 * t,
        0.33,
        0.48,
      );
    }
    for (const s of sides)
      plate(
        body,
        cloth,
        [
          [0, -0.7],
          [s * 0.96, 0.48],
          [s * 0.8, 1.1],
          [0, 0.82],
        ],
        -0.35,
        0.15,
      );
    for (let j = 0; j < 2; j++)
      add(
        model,
        new T.TorusGeometry(0.92 - j * 0.24, 0.25, 8, 32).rotateX(PI / 2),
        iron,
        0,
        0.28 + j * 0.33,
        0,
      );
  } else if (low) {
    oval(body, shell, 0, 0, -0.29, 0.79, 0.72, 1.37);
    for (let j = 0; j < 5; j++) {
      oval(
        body,
        j % 2 ? iron : cloth,
        0,
        0.24,
        0.46 - 0.37 * j,
        0.8 - j * 0.04,
        0.57,
        0.38,
      );
      pole(
        body,
        trim,
        [0, 0.65, 0.43 - 0.37 * j],
        [0, 1.18 - j * 0.06, 0.15 - 0.37 * j],
        0.14,
      );
    }
    if (dragon || beast) {
      for (let k = 0; k < 8; k++) {
        const radius = 0.36 - 0.034 * k;
        const vertebra = group(body);
        vertebrae.push(vertebra);
        pole(
          vertebra,
          k % 2 ? iron : cloth,
          [0.13 * k, 0.13 - 0.073 * k, -1.21 - 0.24 * k],
          [0.13 * (k + 1), 0.13 - 0.073 * (k + 1), -1.21 - 0.24 * (k + 1)],
          radius,
          radius - 0.032,
        );
      }
    }
    if (spider) oval(body, cloth, 0, 0.46, -1.07, 0.91, 1, 1.01);
    for (const s of sides)
      for (let i = 0; i < (spider ? 4 : 2); i++) {
        const leg = group(body, s * 0.46, 0, 0.58 - i * (spider ? 0.48 : 1.35));
        limbs.push(leg);
        const x = s * (spider ? 1.18 : 0.36),
          y = spider ? 0.81 : -0.62,
          z = spider ? 0.61 - i * 0.4 : 0.2;
        pole(leg, iron, [0, 0, 0], [x, y, z], 0.24, 0.14);
        oval(leg, trim, x, y, z, 0.18, 0.18, 0.18);
        pole(
          leg,
          shell,
          [x, y, z],
          [x * 1.36, -height, z * 1.46],
          0.17,
          spider ? 0.018 : 0.14,
        );
        if (!spider)
          oval(leg, iron, x * 1.36, -height + 0.12, z * 1.46, 0.24, 0.17, 0.37);
      }
  } else {
    const width = giant ? 1.08 : mage ? 0.52 : 0.72;
    pole(body, iron, [0, -0.55, 0], [0, 0.52, 0], 0.4, width);
    for (let j = 0; j < 4; j++) {
      const w = width * (1 - j * 0.12),
        y = 0.56 - j * 0.23;
      plate(
        body,
        j % 2 ? shell : iron,
        [
          [-w, y],
          [0, y - 0.17],
          [w, y],
          [w * 0.77, y - 0.24],
          [0, y - 0.47],
          [-w * 0.77, y - 0.24],
        ],
        0.28 - j * 0.047,
        0.16,
      );
      for (const s of sides)
        pole(
          body,
          trim,
          [s * w, y, 0.46 - j * 0.047],
          [0, y - 0.18, 0.46 - j * 0.047],
          0.026,
          0.021,
        );
    }
    oval(body, trim, 0, 0.26, 0.5, 0.26, 0.31, 0.085);
    add(
      body,
      new T.OctahedronGeometry(0.19).scale(1, 1.4, 0.72),
      fire,
      0,
      0.26,
      0.58,
    );
    for (const s of sides) {
      const arm = group(body, s * width, 0.45, 0);
      arms.push(arm);
      pole(arm, iron, [0, 0, 0], [s * 0.23, -0.96, 0.34], 0.21, 0.19);
      for (let j = 0; j < 3; j++) {
        oval(
          arm,
          j === 1 ? trim : shell,
          s * 0.085 * j,
          0.03 - j * 0.14,
          0.01,
          0.46 - j * 0.04,
          0.3,
          0.45,
        );
        pole(
          arm,
          j === 1 ? trim : iron,
          [s * 0.2, 0.06, -0.14 * j],
          [s * (0.5 + 0.12 * j), 0.58 - j * 0.08, -0.21 * j],
          0.12,
        );
      }
      oval(
        arm,
        giant ? cloth : iron,
        s * 0.23,
        -0.93,
        0.37,
        giant ? 0.52 : 0.24,
        giant ? 0.57 : 0.26,
        giant ? 0.55 : 0.23,
      );
      if (!floating) {
        const leg = group(body, s * 0.32, -0.45, 0);
        limbs.push(leg);
        pole(
          leg,
          iron,
          [0, 0, 0],
          [s * 0.16, -1.48, 0],
          giant ? 0.38 : 0.22,
          0.18,
        );
        pole(
          leg,
          shell,
          [s * 0.16, -1.52, 0],
          [s * 0.13, -0.68, 0.06],
          0.19,
          giant ? 0.42 : 0.31,
        );
        oval(leg, trim, s * 0.13, -0.69, 0.19, 0.23, 0.26, 0.14);
        oval(leg, iron, s * 0.16, -1.46, 0.11, 0.26, 0.19, 0.42);
      }
      for (let j = 0; j < 4; j++) {
        const x = s * (0.1 + j * 0.18);
        plate(
          body,
          j % 2 ? cloth : shell,
          [
            [x * 0.6, -0.31],
            [x * 0.6 + s * 0.18, -0.31],
            [x * 1.45 + s * 0.21, -1.12],
            [x * 1.3, -(floating ? 1.79 : 0.94) - 0.16 * Math.cos(j * 4)],
          ],
          floating ? 0.085 : -0.35,
        );
      }
    }
    if (giant)
      for (const [i, hand] of arms.entries()) {
        for (let j = -1; j <= 1; j++) {
          const x = (i ? 1 : -1) * 0.23 + j * 0.23;
          pole(hand, iron, [x, -1.24, 0.76], [x, -0.67, 0.76], 0.14, 0.13, 6);
          pole(hand, fire, [x, -0.8, 0.89], [x, -0.92, 0.89], 0.037, 0.025);
        }
      }
    if (!giant && !angel) {
      const hand = group(arms[0], -0.23, -0.94, 0.44);
      hand.rotation.x = mage || reaper ? 0.19 : 0.91;
      hand.rotation.z = 0.35;
      hand.name = "weapon";
      pole(hand, iron, [0, -0.5, 0], [0, 1.9, 0], 0.064, 0.055);
      if (mage || reaper) {
        ring(hand, trim, 0.26, 1.8, 0);
        oval(hand, fire, 0, 1.8, 0, 0.15, 0.2, 0.15);
        if (reaper)
          plate(
            hand,
            bone,
            [
              [0, 1.89],
              [-0.65, 1.75],
              [-1.22, 1.25],
              [-0.83, 1.93],
              [0, 2.15],
            ],
            0,
          );
      } else {
        plate(
          hand,
          trim,
          [
            [-0.42, 0.18],
            [0, 0.07],
            [0.42, 0.18],
            [0.35, 0.31],
            [0, 0.22],
            [-0.35, 0.31],
          ],
          0,
        );
        plate(
          hand,
          iron,
          [
            [-0.19, 0.26],
            [0.19, 0.26],
            [0.15, 1.86],
            [0, 2.39],
            [-0.15, 1.86],
          ],
          0,
          0.12,
        );
        plate(
          hand,
          fire,
          [
            [-0.05, 0.35],
            [0.05, 0.35],
            [0, 2.21],
          ],
          0.13,
          0.018,
        );
        for (const s of sides)
          pole(
            hand,
            trim,
            [0.18 * s, 0.27, 0.08],
            [0.15 * s, 1.87, 0.08],
            0.029,
            0.014,
          );
        const shield = group(arms[1], 0.18, -0.68, 0.66);
        for (const [j, m] of [trim, iron, shell].entries()) {
          const k = 1 - j * 0.09;
          plate(
            shield,
            m,
            [
              [-0.56, 0.54],
              [0, 0.84],
              [0.56, 0.54],
              [0.51, -0.24],
              [0, -0.94],
              [-0.51, -0.24],
            ].map((row) => row.map((q) => q * k)),
            0.09 * j,
          );
        }
        ring(shield, trim, 0.31, 0, 0.29);
        plate(
          shield,
          fire,
          [
            [0, 0.54],
            [0.105, 0],
            [0, -0.57],
            [-0.105, 0],
          ],
          0.29,
        );
      }
    }
  }
  if (dragon || angel || king)
    for (const s of sides) {
      const wing = group(mantle, s * 0.34, 0.07, -0.12);
      wings.push(wing);
      const n = dragon ? 5 : 9;
      for (let j = 0; j < n; j++) {
        const angle = 1.07 - (j * 1.6) / n,
          len = (dragon ? 2.65 : 2.23) - j * 0.09;
        const x = s * Math.cos(angle) * len,
          y = Math.sin(angle) * len;
        plate(
          wing,
          j % 2 ? cloth : iron,
          [
            [0, 0],
            [x * 0.52, y * 0.7 + 0.22],
            [x, y],
            [x * 0.72, y * 0.6 - 0.21],
          ],
          -0.05 * j,
        );
        pole(
          wing,
          trim,
          [0, 0, -0.05 * j + 0.1],
          [x, y, -0.05 * j + 0.1],
          0.053,
        );
      }
    }
  // Region-specific relics: furnace vents, coral, ice shards, lightning forks,
  // basalt, streamers, sunburst, eclipse, gears and the final crown.
  for (const s of sides)
    for (let i = 0; i < 3; i++) {
      const x = s * (0.25 + 0.21 * i),
        y = 0.42 - i * 0.14;
      if (zone === 0 || zone === 8) {
        pole(
          mantle,
          iron,
          [x, 0, -0.17],
          [x * 1.52, y + 0.5, -0.46],
          0.16,
          0.115,
        );
        pole(
          mantle,
          fire,
          [x * 1.52, y + 0.5, -0.46],
          [x * 1.52, y + 0.56, -0.46],
          0.105,
          0.09,
        );
      } else if (zone === 1 || zone === 3) {
        pole(mantle, trim, [x, 0, 0], [x * 2, y + 0.5, -0.2], 0.065, 0.032);
        pole(
          mantle,
          fire,
          [x * 1.6, y * 0.65 + 0.24, -0.12],
          [x * 1.46, y + 0.73, -0.27],
          0.049,
        );
      } else if (zone === 2 || zone === 4) {
        add(
          mantle,
          new T.OctahedronGeometry(0.36)
            .scale(0.52, 1.9, 0.74)
            .rotateZ(-s * 0.53),
          zone === 2 ? bone : cloth,
          x * 1.55,
          y,
          -0.24,
        );
      } else if (zone === 5 || zone === 9) {
        plate(
          mantle,
          cloth,
          [
            [x, 0],
            [x + s * 0.24, 0.1],
            [x * 2, -1.5],
            [x * 1.8, -1.17],
          ],
          -0.19 * i,
        );
      }
    }
  // Tapered ridges follow the centre line of each horn, rib and claw.
  function sweep(
    p: Joint,
    m: T.Material,
    path: Point[],
    radius: number,
    tip = 0.003,
    fluted = false,
  ) {
    const curve = new T.CatmullRomCurve3(path.map((q) => new T.Vector3(...q)));
    const n = fluted ? 32 : 10;
    const geo = new T.TubeGeometry(curve, n, 1, fluted ? 10 : 6, false);
    const pos = geo.attributes.position;
    const stride = fluted ? 11 : 7;
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        c = curve.getPointAt(u);
      const r =
        (tip + (radius - tip) * (1 - u)) *
        (fluted ? 1 + 0.085 * Math.sin(i * PI * 0.75) : 1);
      for (let k = 0; k < stride; k++) {
        const j = i * stride + k;
        const v = new T.Vector3()
          .fromBufferAttribute(pos, j)
          .sub(c)
          .multiplyScalar(r)
          .add(c);
        pos.setXYZ(j, v.x, v.y, v.z);
      }
    }
    geo.computeVertexNormals();
    add(p, geo, m);
  }
  const knight = form === "cavaleiro";
  const velvet = material(
    zone === 0 ? "#821d1c" : b.colorSecondary,
    0.03,
    0.89,
  );
  velvet.side = T.DoubleSide;
  const black = material("#14131b", 0.38, 0.46);
  mats.push(velvet, black);
  // Worn metal, using a repeatable grain independent of the combat RNG.
  const grain = new Uint8Array(128 * 128 * 4);
  let seed = 173;
  for (let i = 0; i < grain.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = (i / 4) % 128,
      y = Math.floor(i / 512);
    const patina =
      168 +
      (seed >>> 26) +
      12 * Math.sin(y * 2 + x * 0.21) +
      9 * Math.sin(x * 0.31 + y * 0.17);
    grain.set([patina, patina, patina, 255], i);
  }
  const wear = new T.DataTexture(grain, 128, 128);
  wear.wrapS = wear.wrapT = T.RepeatWrapping;
  wear.magFilter = T.LinearFilter;
  wear.minFilter = T.LinearMipmapLinearFilter;
  wear.generateMipmaps = true;
  wear.needsUpdate = true;
  for (const m of [iron, shell, trim, black]) {
    m.map = wear;
    m.bumpMap = wear;
    m.bumpScale = 0.032;
  }
  const tails: T.Group[] = [];
  if (!low && !snake) {
    // Overlapping pleats with independently animated roots and embroidered edges.
    for (let j = -4; j <= 4; j++) {
      const panel = group(body, j * 0.15, 0.49, -0.41);
      tails.push(panel);
      const geo = new T.PlaneGeometry(1, 1, 8, 18);
      const a = geo.attributes.position;
      const length = (floating ? 2.49 : 2.36) - 0.038 * Math.abs(j);
      for (let i = 0; i < a.count; i++) {
        const u = a.getX(i),
          v = 0.5 - a.getY(i);
        a.setXYZ(
          i,
          u * (0.21 + 0.29 * v) + j * 0.18 * v,
          -length * v +
            Math.pow(v, 8) *
              (0.1 * Math.sin(17 * u + j) + 0.08 * Math.sin(4 * j)),
          -0.55 * v -
            0.09 * Math.cos(5 * u) -
            0.12 * Math.sin(4 * v + j * 0.8) * v,
        );
      }
      geo.computeVertexNormals();
      add(panel, geo, j % 3 ? velvet : cloth);
      if (j % 2 === 0)
        sweep(
          panel,
          trim,
          [
            [0, 0, -0.1],
            [j * 0.085, -length * 0.5, -0.41],
            [j * 0.17, -length + 0.16, -0.7],
          ],
          0.018,
          0.008,
        );
    }
    for (const s of sides) {
      const arm = arms[s < 0 ? 0 : 1];
      for (let i = 0; i < 4; i++) {
        const y = -0.26 - i * 0.16;
        pole(
          arm,
          i % 2 ? iron : shell,
          [s * 0.19, y - 0.18, 0.33],
          [s * 0.18, y, 0.25],
          0.22,
          0.3,
          16,
        );
        pole(
          arm,
          trim,
          [s * 0.18, y - 0.03, 0.27],
          [s * 0.18, y, 0.25],
          0.3,
          0.31,
          16,
        );
        oval(
          arm,
          trim,
          s * (0.08 + i * 0.089),
          -0.98,
          0.57,
          0.048,
          0.126,
          0.06,
        );
      }
      for (let i = 0; i < 3; i++) {
        const y = 0.36 - i * 0.145;
        sweep(
          arm,
          i === 1 ? trim : iron,
          [
            [0, y, -0.32],
            [s * 0.36, y + 0.03, 0.07],
            [s * 0.55, y - 0.15, 0.29],
            [s * 0.69, y - 0.38, 0.35],
          ],
          0.13,
          0.009,
        );
        for (let k = 0; k < 4; k++)
          oval(
            arm,
            trim,
            s * (0.04 + k * 0.093),
            y - 0.23,
            0.46 - k * 0.023,
            0.027,
            0.027,
            0.027,
          );
      }
      for (let i = 0; i < 5; i++) {
        const y = -0.08 - i * 0.095;
        sweep(
          body,
          i === 4 ? trim : iron,
          [
            [s * 0.43, y + 0.15, 0.24],
            [s * 0.32, y + 0.02, 0.42],
            [0, y - 0.06, 0.47],
          ],
          0.067,
          0.044,
        );
      }
      if (!floating) {
        const leg = limbs[s < 0 ? 0 : 1];
        sweep(
          leg,
          trim,
          [
            [s * 0.13, -0.43, 0.24],
            [s * 0.13, -0.7, 0.36],
            [s * 0.16, -1.41, 0.24],
          ],
          0.087,
          0.02,
        );
        for (let i = 0; i < 3; i++) {
          const y = -1.38 + i * 0.13;
          pole(
            leg,
            iron,
            [s * 0.16, y - 0.09, 0.06],
            [s * 0.16, y, 0.06],
            0.23,
            0.27,
            14,
          );
          pole(
            leg,
            trim,
            [s * 0.16, y, 0.06],
            [s * 0.16, y + 0.022, 0.06],
            0.27,
            0.26,
            14,
          );
        }
      }
      if (knight || king) {
        sweep(
          helm,
          black,
          [
            [s * 0.29, 0.08, 0],
            [s * 0.58, 0.32, -0.08],
            [s * 0.66, 0.69, -0.18],
            [s * 0.47, 1.04, -0.16],
          ],
          0.167,
          0.003,
          true,
        );
        sweep(
          helm,
          trim,
          [
            [s * 0.32, 0.08, 0.14],
            [s * 0.58, 0.32, 0.039],
            [s * 0.66, 0.69, -0.13],
            [s * 0.47, 1.04, -0.16],
          ],
          0.031,
        );
        for (let k = 0; k < 4; k++)
          sweep(
            helm,
            iron,
            [
              [s * 0.32, 0.13 - k * 0.084, 0.19],
              [s * 0.38, -0.04 - k * 0.09, 0.26],
              [s * 0.28, -0.56 - k * 0.044, 0.08],
            ],
            0.079,
          );
        for (let k = 0; k < 5; k++)
          sweep(
            arm,
            k === 0 ? trim : iron,
            [
              [s * 0.08, 0.19, -0.09 * k],
              [s * 0.56, 0.35, -0.11 * k],
              [s * (0.85 + 0.05 * k), 0.82 - 0.09 * k, -0.26 * k],
            ],
            0.137,
            0.005,
            true,
          );
      }
      if (reaper || mage) {
        for (let k = 0; k < 5; k++)
          sweep(
            arm,
            bone,
            [
              [s * (0.08 + k * 0.069), -1, 0.48],
              [s * (0.08 + k * 0.093), -1.26, 0.53],
              [s * (0.08 + k * 0.09), -1.39, 0.69],
            ],
            0.043,
          );
      }
    }
    if (knight || king) {
      crest.visible = false;
      const guard = arms[1].children.find((c) => c.position.z === 0.66);
      if (guard)
        for (let i = 0; i < 16; i++) {
          const a = (i * PI) / 8,
            x = Math.cos(a),
            y = Math.sin(a);
          oval(guard, trim, 0.36 * x, 0.36 * y, 0.31, 0.025, 0.025, 0.027);
          if (i % 2 === 0)
            sweep(
              guard,
              trim,
              [
                [0.18 * x, 0.18 * y, 0.32],
                [0.31 * x, 0.31 * y, 0.37],
                [0.42 * x, 0.56 * y, 0.29],
              ],
              0.028,
            );
        }
      for (let j = -2; j <= 2; j++)
        sweep(
          helm,
          velvet,
          [
            [0, 0.3, -0.04],
            [0.035 * j, 0.68, -0.23],
            [j * 0.11, 0.46, -0.76],
            [j * 0.16, -0.39, -1.05],
          ],
          0.084,
        );
    }
  } else {
    // Curved mandibles, scaled brows and swept dorsal spines.
    for (const s of sides) {
      for (let i = 0; i < 5; i++) {
        const z = 0.25 - i * 0.17;
        sweep(
          helm,
          i % 2 ? shell : iron,
          [
            [s * 0.15, 0.24, z],
            [s * 0.4, 0.26, z - 0.18],
            [s * (0.55 + 0.055 * i), 0.4 + 0.06 * i, z - 0.53],
          ],
          0.153,
        );
      }
      if (spider) {
        sweep(
          helm,
          bone,
          [
            [s * 0.28, 0, 0.19],
            [s * 0.56, -0.14, 0.46],
            [s * 0.48, -0.51, 0.72],
            [s * 0.16, -0.61, 0.81],
          ],
          0.132,
          0.003,
          true,
        );
      } else {
        sweep(
          helm,
          dragon ? bone : iron,
          [
            [s * 0.23, 0.15, -0.02],
            [s * 0.48, 0.59, -0.22],
            [s * 0.53, 0.73, -0.69],
            [s * 0.41, 0.86, -1.13],
          ],
          0.173,
          0.003,
          true,
        );
        for (let j = 0; j < 6; j++)
          pole(
            helm,
            bone,
            [s * 0.26, -0.16, 0.29 + j * 0.062],
            [s * 0.23, -0.29, 0.32 + j * 0.062],
            0.035,
          );
      }
      if (snake)
        for (let j = 0; j < 8; j++)
          sweep(
            body,
            j % 3 ? trim : fire,
            [
              [0, -0.42, 0.03],
              [s * 0.51, 0.11 + j * 0.085, 0],
              [s * (1.15 - j * 0.068), 0.24 + j * 0.14, -0.27],
            ],
            0.032,
          );
    }
    if (spider)
      limbs.forEach((leg, i) => {
        const s = i < 4 ? -1 : 1,
          z = 0.61 - (i % 4) * 0.4;
        sweep(
          leg,
          shell,
          [
            [0, 0, 0],
            [s * 0.69, 0.62, z * 0.6],
            [s * 1.18, 0.81, z],
            [s * 1.45, 1.25, z],
          ],
          0.16,
        );
        sweep(
          leg,
          iron,
          [
            [s * 1.18, 0.81, z],
            [s * 1.55, 0.2, z * 1.2],
            [s * 1.6, -1.28, z * 1.46],
          ],
          0.136,
        );
      });
    if (!snake)
      for (let j = 0; j < 8; j++)
        for (const s of sides) {
          const z = 0.56 - j * 0.21;
          sweep(
            body,
            j % 3 ? iron : trim,
            [
              [0, 0.81, z],
              [s * 0.56, 0.68, z - 0.12],
              [s * 0.84, 0.18, z - 0.32],
              [s * 0.73, -0.32, z - 0.47],
            ],
            0.105,
          );
        }
  }
  if (angel || dragon || king)
    wings.forEach((wing, i) => {
      const s = i ? 1 : -1;
      for (let j = 0; j < 17; j++) {
        const a = 1.03 - j * 0.093,
          r = (dragon ? 2.72 : 2.42) - j * 0.042;
        const x = s * Math.cos(a) * r,
          y = r * Math.sin(a);
        sweep(
          wing,
          j % 4 === 0 ? trim : angel ? bone : shell,
          [
            [0, 0, 0.06],
            [x * 0.56, y * 0.65, 0.1],
            [x, y, -0.09],
            [x * 1.11, y - 0.42, -0.28],
          ],
          0.127,
        );
      }
    });
  if (knight || king) {
    helm.scale.setScalar(0.82);
    arms[0].position.z = 0.14;
    arms[1].position.z = 0.28;
    limbs[0].position.z = -0.21;
    limbs[1].position.z = 0.24;
    for (const leg of limbs) leg.scale.y = 1.14;
  }
  if (giant) {
    body.scale.x = 1.19;
    helm.scale.setScalar(0.69);
  }
  if (dragon) {
    helm.scale.set(1.06, 1.15, 1.48);
    helm.position.z = 1.16;
    wings.forEach((w) => w.scale.set(1.31, 1.27, 1));
  }
  if (spider) helm.scale.set(1.25, 0.91, 1.2);
  if (beast) helm.scale.setScalar(1.22);
  if (mage || reaper) body.scale.x = 0.86;
  for (const [joint, batches] of parts)
    for (const [mat, geos] of batches) {
      const merged = mergeGeometries(geos);
      const mesh = new T.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      joint.add(mesh);
      geos.forEach((g) => g.dispose());
    }
  parts.clear();
  const auraRing = new T.Mesh(
    new T.RingGeometry(0.88, 0.91, 64),
    new T.MeshBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  auraRing.rotation.x = -PI / 2;
  root.add(auraRing);
  const scale = Math.min(b.scale, 1.22) * (spider ? 1.13 : 1);
  model.scale.setScalar(scale);
  const weapon = model.getObjectByName("weapon");
  const mixer = new T.AnimationMixer(model);
  let clock = 0,
    land = 0,
    flight = 0,
    evade = 0,
    coil = 0;
  const mass = giant ? 1.55 : dragon ? 1.22 : spider ? 0.67 : beast ? 0.84 : 1;
  let stride = 0,
    twist = 0,
    reach = 0;
  let action: OneShotKind = "hurt",
    progress = 1,
    rate = 1,
    gait = 0,
    charge = 0;
  return {
    model,
    root,
    mixer,
    auraRing,
    glowColor,
    hitMats: mats,
    baseEmissives: mats.map((m) => m.emissive.clone()),
    baseEmissiveIntensities: mats.map((m) => m.emissiveIntensity),
    playOneShot(kind, speed = 1) {
      if (action === "death") return;
      action = kind;
      progress = 0;
      rate =
        speed /
        (kind === "death"
          ? 1
          : kind === "hurt"
            ? 0.28
            : kind === "spin"
              ? 1.35
              : 0.74);
    },
    isOneShotActive: () => progress < 1,
    update(dt, state) {
      if (action.startsWith("attack")) rate = 1 / 1.13;
      progress = Math.min(1, progress + dt * rate);
      clock += dt;
      const pose = state.bossPose,
        t = clock;
      const ease = T.MathUtils.damp;
      land = ease(
        land,
        pose === "leapLand" ? 1 : 0,
        pose === "leapLand" ? 24 : 7 / mass,
        dt,
      );
      flight = ease(flight, pose === "leapAir" ? 1 : 0, 12, dt);
      evade = ease(evade, pose === "evade" ? 1 : 0, 12, dt);
      const dead = action === "death" ? progress : 0;
      const recoil = action === "hurt" ? Math.sin(progress * PI) : 0;
      const combo = action.startsWith("attack");
      const phaseSpeed =
        root.userData.phase === 3 ? 1.18 : root.userData.phase === 2 ? 1.09 : 1;
      const contact =
        (action === "attack0" ? 0.78 : action === "attack1" ? 0.72 : 0.92) /
        phaseSpeed;
      const u = combo ? Math.min(1, progress / rate / contact) : progress;
      const ramp = T.MathUtils.smoothstep;
      coil = ease(
        coil,
        combo ? ramp(u, 0, 0.56) - ramp(u, 0.59, 0.83) : 0,
        17,
        dt,
      );
      const pulse = combo
        ? ramp(u, 0.63, 0.94) * (1 - ramp(u, 0.97, 1))
        : pose === "dash"
          ? 1
          : pose === "leapLand"
            ? 0.65
            : 0;
      reach = ease(reach, pulse, pulse > reach ? 24 : 9 / mass, dt);
      const strike = reach;
      twist = T.MathUtils.damp(
        twist,
        0.1 * stride * Math.sin(gait) + 0.42 * strike,
        10,
        dt,
      );
      const phase = Number(root.userData.phase ?? 1) - 1;
      charge = T.MathUtils.damp(
        charge,
        pose === "cast" || pose === "windup" || pose === "leapAir" ? 1 : 0,
        10,
        dt,
      );
      gait += dt * Math.min(13, (1.6 + state.speed * 2.35) / mass);
      stride = T.MathUtils.damp(stride, state.moving ? 1 : 0, 8, dt);
      const step = stride * Math.sin(gait);
      const breath = Math.sin((t * 2.3) / mass);
      const compression =
        land * (giant ? 0.37 : 0.22) +
        charge * 0.13 +
        coil * 0.085 +
        evade * 0.1;
      const sway = snake ? 0.31 * Math.sin(t * 2.7) : 0;
      vertebrae.forEach((v, i) => {
        const k = i / (vertebrae.length - 1);
        if (snake) {
          v.position.x =
            -sway * (1 - k) +
            0.29 * Math.sin(3 * t - 5 * k) * Math.sin(Math.PI * k);
          v.position.z =
            -(1 - k) * (0.76 * strike - 0.31 * coil) +
            0.11 * Math.sin(3 * t - 4 * k);
        } else {
          v.position.x = k * 0.54 * Math.sin(t * 3.3 - 1.8 * k);
          v.position.y = k * (0.18 * Math.cos(t * 3.3 - k) + 0.25 * flight);
        }
      });
      body.position.set(
        snake ? sway : (giant ? 0.13 : 0.05) * step,
        height +
          (knight || king ? 0.21 : 0) +
          (floating ? 0.23 + 0.13 * Math.sin(t * 2) : 0.038 * Math.abs(step)) -
          0.87 * dead -
          compression +
          0.025 * breath,
        (snake ? 0.76 : beast ? 0.44 : 0.23) * strike -
          (snake ? 0.31 : 0.12) * coil,
      );
      body.rotation.set(
        (beast ? 0.12 : knight ? 0.055 : 0) +
          (low ? 0.1 : 0.27) * strike +
          0.16 * land -
          0.15 * coil +
          0.05 * flight -
          0.18 * charge -
          0.19 * recoil -
          dead * 1.08,
        twist,
        dead * 0.45 + 0.12 * evade * (state.strafeDir || 1) + 0.035 * step,
      );
      helm.rotation.y =
        (knight ? 0.26 : 0) + -0.46 * twist + 0.055 * Math.sin(t * 1.4);
      helm.rotation.x =
        0.045 * Math.sin(t * 2.2) - 0.21 * charge + 0.32 * strike - 0.17 * land;
      mantle.position.y = 0.45 + 0.04 * Math.sin(t * 2) + 0.16 * phase;
      crest.scale.setScalar(1 + 0.15 * phase + 0.08 * charge);
      limbs.forEach((leg, i) => {
        const k = spider
          ? stride * Math.sin(gait + i * 2.36)
          : step * (i % 2 ? 1 : -1) * (low && i >= 2 ? -1 : 1);
        if (low)
          leg.position.y =
            (spider ? 0.28 : 0.17) *
            Math.max(
              0,
              stride *
                Math.cos(
                  gait + (spider ? i * 2.36 : i === 0 || i === 3 ? Math.PI : 0),
                ),
            );
        leg.rotation.x =
          k * (spider ? 0.19 : 0.39) + flight * (i % 2 ? 0.52 : -0.33);
        if (low || giant) {
          const stance = low ? 0 : -0.45;
          if (giant)
            leg.position.y =
              stance +
              0.18 * Math.max(0, stride * Math.cos(gait + i * Math.PI));
          leg.position.y += compression - 0.025 * breath;
          if (low)
            leg.position.y +=
              leg.position.z * Math.sin(body.rotation.x) -
              0.038 * Math.abs(step);
        }
        leg.rotation.z = spider ? k * 0.12 : 0;
      });
      arms.forEach((arm, i) => {
        arm.rotation.x =
          (i ? -0.29 : -0.16) +
          (i ? 1 : -1) * step * 0.19 -
          0.9 * charge +
          (giant ? 0.78 : 0.36) * coil +
          (i ? -0.12 : 0.17) * breath -
          (i ? 0.47 : 1.25) * strike;
        arm.rotation.z = (i ? 1 : -1) * (0.08 + charge * 0.64 + dead * 0.56);
        arm.rotation.y = (i ? 1 : -1) * (strike * 0.58 + evade * 0.22);
        if (giant) arm.rotation.x += 0.38 * land - 0.48 * flight;
        if (mage || angel)
          arm.rotation.z +=
            (i ? 1 : -1) *
            (0.24 + 0.18 * Math.sin(t * 1.7 + i) + charge * 0.46);
      });
      if (weapon) {
        weapon.rotation.x =
          (mage || reaper ? 0.19 : 0.91) + 2.05 * strike + 0.48 * charge;
        weapon.rotation.z = 0.35 - 1.12 * strike;
      }
      wings.forEach((w, i) => {
        const beat = Math.sin(t * (dragon ? 3.4 : 2.3));
        w.rotation.y =
          (i ? 1 : -1) * (0.48 + 0.24 * beat - 0.33 * flight + 0.34 * land);
        w.rotation.z =
          (i ? 1 : -1) *
          (0.14 * beat + 0.25 * flight - 0.26 * land + 0.12 * charge);
      });
      tails.forEach((panel, i) => {
        panel.rotation.x =
          0.08 +
          0.065 * Math.sin(t * 2.7 + i * 0.36) +
          0.23 * Math.abs(step) +
          0.28 * charge;
        panel.rotation.z = 0.04 * Math.sin(t * 1.91 + i * 0.19);
      });
      fire.emissiveIntensity =
        1.4 + phase * 0.65 + charge * 2.8 + 0.25 * Math.sin(4 * t);
      iron.emissive
        .setHex(glowColor)
        .multiplyScalar(0.06 * phase + state.flash * 0.6);
      auraRing.material.opacity = (0.34 + 0.35 * charge) * (1 - dead);
      auraRing.scale.setScalar((low ? 1.6 : 1.22) * scale * (1 + 0.13 * phase));
    },
    dispose() {
      root.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
      wear.dispose();
      mats.forEach((m) => m.dispose());
      auraRing.material.dispose();
      mixer.uncacheRoot(model);
    },
  };
}
