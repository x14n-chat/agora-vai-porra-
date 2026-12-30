import * as THREE from 'three';
import { BossDef, HeroId, HubStation, RarityId } from '../types';
import { BIOMES } from '../data/bosses';
import { RARITIES } from '../data/items';
import { createContactShadowTexture } from './textures';
import { ArenaCollider, buildOrganicArena } from './arenaBuilder';

export interface ArticulatedActor {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  rightLeg: THREE.Group;
  leftLeg: THREE.Group;
  cape?: THREE.Mesh;
  wings?: THREE.Group;
  auraRing?: THREE.Mesh;
  weaponGlow?: THREE.Mesh;
  orbitals?: THREE.Group;
  hitMaterials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  baseEmissives: THREE.Color[];
  glowColor: number;
}

const shadowTex = createContactShadowTexture();

function attachContactShadow(parent: THREE.Group, radius = 1.05): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  parent.add(m);
  return m;
}

function registerMat(actor: ArticulatedActor, mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  actor.hitMaterials.push(mat);
  actor.baseColors.push(mat.color.clone());
  actor.baseEmissives.push(mat.emissive.clone());
  return mat;
}

function makeActorBase(glowColor: number): ArticulatedActor {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightLeg = new THREE.Group();
  const leftLeg = new THREE.Group();
  root.add(body);
  return {
    root,
    body,
    head,
    rightArm,
    leftArm,
    rightLeg,
    leftLeg,
    hitMaterials: [],
    baseColors: [],
    baseEmissives: [],
    glowColor,
  };
}

/** Builds a detailed composite 3D hero (14+ parts, grounded at y=0). */
export function createHeroMesh(heroId: HeroId, weaponRarity: RarityId = 'incomum'): ArticulatedActor {
  const rarityHex = RARITIES[weaponRarity].hex;
  const accentHex =
    heroId === 'espadachim' ? 0xe08b3e : heroId === 'assassino' ? 0xc74b6c : 0x5aa6e8;
  const actor = makeActorBase(accentHex);

  const plateColor = heroId === 'espadachim' ? 0x585e68 : heroId === 'assassino' ? 0x2a2730 : 0x24344d;
  const clothColor = heroId === 'espadachim' ? 0x6e2422 : heroId === 'assassino' ? 0x1d1b24 : 0x1e2c4a;
  const trimColor = heroId === 'espadachim' ? 0xc9a058 : heroId === 'assassino' ? 0xa38564 : 0xdcb464;

  const armorMat = registerMat(actor, new THREE.MeshStandardMaterial({
    color: plateColor,
    metalness: heroId === 'espadachim' ? 0.82 : heroId === 'assassino' ? 0.35 : 0.25,
    roughness: heroId === 'espadachim' ? 0.28 : heroId === 'assassino' ? 0.62 : 0.72,
  }));
  const clothMat = registerMat(actor, new THREE.MeshStandardMaterial({
    color: clothColor,
    metalness: 0.08,
    roughness: 0.86,
    side: THREE.DoubleSide,
  }));
  const trimMat = registerMat(actor, new THREE.MeshStandardMaterial({
    color: trimColor,
    metalness: 0.9,
    roughness: 0.22,
  }));
  const bladeMat = registerMat(actor, new THREE.MeshStandardMaterial({
    color: 0xd9e1ea,
    metalness: 0.94,
    roughness: 0.16,
    emissive: rarityHex,
    emissiveIntensity: 0.18,
  }));
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.1,
  });

  attachContactShadow(actor.root, 1.0);

  // Subtle grounded aura ring
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.88, 36),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.04;
  actor.root.add(auraRing);
  actor.auraRing = auraRing;

  // Legs (pivoted at hip y = 0.92)
  const legGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.62, 10);
  const bootGeo = new THREE.BoxGeometry(0.18, 0.28, 0.3);
  [actor.leftLeg, actor.rightLeg].forEach((leg, idx) => {
    leg.position.set(idx === 0 ? -0.2 : 0.2, 0.92, 0);
    const thigh = new THREE.Mesh(legGeo, armorMat);
    thigh.position.y = -0.32;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(bootGeo, trimMat);
    boot.position.set(0, -0.78, 0.06);
    boot.castShadow = true;
    leg.add(thigh, boot);
    actor.body.add(leg);
  });

  // Torso (layered armor chest + belt + waist skirt)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.26, 10), armorMat);
  pelvis.position.y = 0.96;
  const chest = new THREE.Mesh(
    heroId === 'espadachim'
      ? new THREE.CylinderGeometry(0.36, 0.26, 0.66, 8)
      : heroId === 'assassino'
        ? new THREE.CylinderGeometry(0.3, 0.22, 0.62, 8)
        : new THREE.CylinderGeometry(0.29, 0.34, 0.72, 10),
    heroId === 'arcano' ? clothMat : armorMat,
  );
  chest.position.y = 1.38;
  chest.castShadow = true;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.045, 8, 18), trimMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 1.08;
  const sternum = new THREE.Mesh(new THREE.OctahedronGeometry(0.085), glowMat);
  sternum.position.set(0, 1.46, 0.31);
  actor.body.add(pelvis, chest, belt, sternum);

  if (heroId === 'arcano') {
    // Flowing lower mage robe skirt
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 0.88, 12, 1, true), clothMat);
    robe.position.y = 0.54;
    robe.castShadow = true;
    actor.body.add(robe);
  }

  // Pauldrons
  const pauldronGeo = new THREE.SphereGeometry(heroId === 'espadachim' ? 0.21 : 0.145, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  [-1, 1].forEach((side) => {
    const p = new THREE.Mesh(pauldronGeo, heroId === 'espadachim' ? trimMat : armorMat);
    p.position.set(side * 0.42, 1.62, 0);
    p.rotation.z = side * -0.45;
    p.castShadow = true;
    actor.body.add(p);
  });

  // Head & distinctive class headgear
  actor.head.position.set(0, 1.88, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), armorMat);
  skull.castShadow = true;
  actor.head.add(skull);

  if (heroId === 'espadachim') {
    // Greathelm visor + crest plume
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.08), glowMat);
    visor.position.set(0, 0.02, 0.18);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.36), clothMat);
    crest.position.set(0, 0.22, -0.02);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.12, 8), trimMat);
    crown.position.y = 0.08;
    actor.head.add(visor, crest, crown);
  } else if (heroId === 'assassino') {
    // Pointed shadow hood + glowing eyes
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.44, 7), clothMat);
    hood.position.set(0, 0.14, -0.04);
    hood.rotation.x = -0.3;
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.04), glowMat);
    eyeL.position.set(-0.075, 0.02, 0.18);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.075;
    actor.head.add(hood, eyeL, eyeR);
  } else {
    // Astral crown / haloed hood
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.32, 8), clothMat);
    hood.position.set(0, 0.08, -0.02);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.024, 8, 28), trimMat);
    halo.position.set(0, 0.24, -0.14);
    const eyeVisor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.04), glowMat);
    eyeVisor.position.set(0, 0.02, 0.18);
    actor.head.add(hood, halo, eyeVisor);

    // Floating orbiting astral shards
    const orbitals = new THREE.Group();
    orbitals.position.set(0, 1.45, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), glowMat);
      shard.position.set(Math.cos(a) * 0.85, Math.sin(i * 2) * 0.18, Math.sin(a) * 0.85);
      orbitals.add(shard);
    }
    actor.body.add(orbitals);
    actor.orbitals = orbitals;
  }
  actor.body.add(actor.head);

  // Arms & weapons
  actor.rightArm.position.set(0.45, 1.56, 0);
  actor.leftArm.position.set(-0.45, 1.56, 0);

  const armMeshR = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.56, 8), armorMat);
  armMeshR.position.y = -0.26;
  armMeshR.castShadow = true;
  actor.rightArm.add(armMeshR);

  const armMeshL = armMeshR.clone();
  actor.leftArm.add(armMeshL);

  if (heroId === 'espadachim') {
    // Greatsword in right hand + kite shield in left
    const sword = new THREE.Group();
    sword.position.set(0, -0.52, 0.14);
    sword.rotation.x = Math.PI * 0.36;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 8), clothMat);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.09), trimMat);
    guard.position.y = 0.2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.65, 0.035), bladeMat);
    blade.position.y = 1.05;
    blade.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.28, 4), bladeMat);
    tip.position.y = 1.98;
    tip.rotation.y = Math.PI / 4;
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.38, 0.046), glowMat);
    fuller.position.y = 0.96;
    sword.add(hilt, guard, blade, tip, fuller);
    actor.rightArm.add(sword);
    actor.weaponGlow = fuller;

    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.08, 6), trimMat);
    shield.position.set(-0.14, -0.38, 0.22);
    shield.rotation.x = Math.PI / 2;
    shield.scale.set(0.85, 1, 1.25);
    actor.leftArm.add(shield);
  } else if (heroId === 'assassino') {
    // Dual curved daggers
    [actor.rightArm, actor.leftArm].forEach((arm, idx) => {
      const dg = new THREE.Group();
      dg.position.set(0, -0.5, 0.14);
      dg.rotation.x = idx === 0 ? Math.PI * 0.42 : -Math.PI * 0.52;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6), clothMat);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.78, 4), bladeMat);
      blade.position.y = 0.46;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.55, 0.03), glowMat);
      edge.position.y = 0.36;
      dg.add(hilt, blade, edge);
      arm.add(dg);
      if (idx === 0) actor.weaponGlow = edge;
    });
  } else {
    // Arcane ornate staff
    const staff = new THREE.Group();
    staff.position.set(0, -0.52, 0.16);
    staff.rotation.x = Math.PI * 0.16;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.2, 8), trimMat);
    pole.position.y = 0.6;
    pole.castShadow = true;
    const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 8, 20), trimMat);
    cradle.position.y = 1.78;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), glowMat);
    orb.position.y = 1.78;
    staff.add(pole, cradle, orb);
    actor.rightArm.add(staff);
    actor.weaponGlow = orb;
  }

  actor.body.add(actor.rightArm, actor.leftArm);
  return actor;
}

/** Builds one of 12 distinct composite 3D Boss archetypes. */
export function createBossMesh(boss: BossDef): ArticulatedActor {
  const primHex = new THREE.Color(boss.colorPrimary).getHex();
  const secHex = new THREE.Color(boss.colorSecondary).getHex();
  const glowHex = new THREE.Color(boss.colorGlow).getHex();
  const actor = makeActorBase(glowHex);

  const primaryMat = registerMat(actor, new THREE.MeshStandardMaterial({
    color: primHex,
    metalness: 0.72,
    roughness: 0.36,
  }));
  const secondaryMat = registerMat(actor, new THREE.MeshStandardMaterial({
    color: secHex,
    metalness: 0.58,
    roughness: 0.45,
  }));
  const darkMat = registerMat(actor, new THREE.MeshStandardMaterial({
    color: 0x16141a,
    metalness: 0.4,
    roughness: 0.78,
  }));
  const glowMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 2.1,
    roughness: 0.15,
  });

  attachContactShadow(actor.root, 1.55);

  // Boss grounded sigil ring
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.2, 1.48, 40),
    new THREE.MeshBasicMaterial({
      color: glowHex,
      transparent: true,
      opacity: boss.isMilestone ? 0.62 : 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.05;
  actor.root.add(auraRing);
  actor.auraRing = auraRing;

  const arch = boss.archetype;

  // Base legs / hover pedestal
  if (arch === 'aracnideo') {
    // 6 articulated spider legs
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const idx = i % 3;
      const leg = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.9, 6), primaryMat);
      leg.position.set(side * 1.15, 0.72, (idx - 1) * 0.7);
      leg.rotation.z = side * 0.72;
      leg.rotation.x = (idx - 1) * 0.28;
      leg.castShadow = true;
      actor.body.add(leg);
    }
    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 12), secondaryMat);
    abdomen.scale.set(1, 0.8, 1.3);
    abdomen.position.set(0, 1.15, -0.78);
    abdomen.castShadow = true;
    actor.body.add(abdomen);
  } else if (arch === 'serpente') {
    // Coiled serpentine lower tail
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.26, 10, 24), primaryMat);
    coil1.rotation.x = Math.PI / 2;
    coil1.position.y = 0.26;
    const coil2 = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.22, 10, 22), secondaryMat);
    coil2.rotation.x = Math.PI / 2;
    coil2.position.y = 0.62;
    actor.body.add(coil1, coil2);
  } else if (arch === 'lich' || arch === 'ceifador' || arch === 'serafim') {
    // Floating tattered robe base
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.92, 1.45, 10, 1, true), darkMat);
    shroud.position.y = 0.82;
    shroud.castShadow = true;
    actor.body.add(shroud);
  } else {
    // Heavy biped / colossus / beast legs
    const legScale = arch === 'colosso' || arch === 'golem' ? 1.4 : 1.05;
    [actor.leftLeg, actor.rightLeg].forEach((leg, idx) => {
      leg.position.set(idx === 0 ? -0.36 * legScale : 0.36 * legScale, 1.18, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * legScale, 0.14 * legScale, 0.86, 8), primaryMat);
      upper.position.y = -0.45;
      upper.castShadow = true;
      const greave = new THREE.Mesh(new THREE.BoxGeometry(0.28 * legScale, 0.42, 0.42), secondaryMat);
      greave.position.set(0, -0.96, 0.08);
      greave.castShadow = true;
      leg.add(upper, greave);
      actor.body.add(leg);
    });
  }

  // Torso sculpted per archetype
  const torsoRadius =
    arch === 'colosso' || arch === 'golem' ? 0.72 : arch === 'draco' ? 0.62 : 0.52;
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(torsoRadius, torsoRadius * 0.68, arch === 'colosso' ? 1.35 : 1.12, 8),
    primaryMat,
  );
  torso.position.y = arch === 'aracnideo' ? 1.55 : 1.78;
  torso.castShadow = true;
  actor.body.add(torso);

  // Glowing elemental core in chest
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), glowMat);
  core.position.set(0, torso.position.y + 0.12, torsoRadius * 0.84);
  actor.body.add(core);

  // Massive Pauldrons / Spikes
  [-1, 1].forEach((side) => {
    const p = new THREE.Mesh(new THREE.DodecahedronGeometry(arch === 'colosso' ? 0.42 : 0.32), secondaryMat);
    p.position.set(side * (torsoRadius + 0.2), torso.position.y + 0.44, 0);
    p.castShadow = true;
    actor.body.add(p);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 6), glowMat);
    spike.position.set(side * (torsoRadius + 0.34), torso.position.y + 0.72, 0);
    spike.rotation.z = side * -0.5;
    actor.body.add(spike);
  });

  // Wings for Serafim, Draco, Demonio, Soberano, or Divine tier
  if (
    arch === 'serafim' ||
    arch === 'draco' ||
    arch === 'demonio' ||
    arch === 'soberano' ||
    boss.isMilestone
  ) {
    const wings = new THREE.Group();
    wings.position.set(0, torso.position.y + 0.38, -0.4);
    const wingCount = arch === 'serafim' || arch === 'soberano' ? 4 : 2;
    for (let i = 0; i < wingCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = Math.floor(i / 2);
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(1.55 - tier * 0.32, 0.55 - tier * 0.1, 0.08),
        arch === 'serafim' ? glowMat : secondaryMat,
      );
      blade.position.set(side * (0.95 - tier * 0.16), 0.32 - tier * 0.42, -0.15);
      blade.rotation.z = side * (0.38 - tier * 0.22);
      blade.rotation.y = side * -0.28;
      blade.castShadow = true;
      wings.add(blade);
    }
    actor.body.add(wings);
    actor.wings = wings;
  }

  // Head + Horns / Crown
  actor.head.position.set(0, torso.position.y + 0.88, 0.08);
  const headMesh = new THREE.Mesh(
    arch === 'draco' || arch === 'fera'
      ? new THREE.BoxGeometry(0.46, 0.38, 0.68)
      : new THREE.DodecahedronGeometry(0.32),
    primaryMat,
  );
  headMesh.castShadow = true;
  actor.head.add(headMesh);

  // Burning eyes
  const eyeGeo = new THREE.BoxGeometry(0.11, 0.055, 0.06);
  const eyeL = new THREE.Mesh(eyeGeo, glowMat);
  eyeL.position.set(-0.11, 0.04, arch === 'draco' || arch === 'fera' ? 0.34 : 0.26);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.11;
  actor.head.add(eyeL, eyeR);

  // Crown or Horns
  if (arch === 'soberano' || arch === 'serafim' || arch === 'lich' || boss.isMilestone) {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 8, 12), glowMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.34;
    actor.head.add(crown);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.032, 8, 28), secondaryMat);
    halo.position.set(0, 0.38, -0.24);
    actor.head.add(halo);
  }
  if (arch === 'demonio' || arch === 'draco' || arch === 'cavaleiro' || arch === 'fera') {
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.68, 6), secondaryMat);
      horn.position.set(side * 0.26, 0.32, -0.05);
      horn.rotation.z = side * -0.58;
      horn.rotation.x = -0.22;
      actor.head.add(horn);
    });
  }
  actor.body.add(actor.head);

  // Arms & Signature Weapon
  actor.rightArm.position.set(torsoRadius + 0.28, torso.position.y + 0.34, 0);
  actor.leftArm.position.set(-(torsoRadius + 0.28), torso.position.y + 0.34, 0);

  [actor.rightArm, actor.leftArm].forEach((arm) => {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.85, 8), primaryMat);
    seg.position.y = -0.4;
    seg.castShadow = true;
    arm.add(seg);
    actor.body.add(arm);
  });

  // Signature boss weapon
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.75, 0.18);
  weapon.rotation.x = Math.PI * 0.38;
  if (arch === 'ceifador') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.0, 8), darkMat);
    pole.position.y = 0.85;
    const scythe = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.075, 6, 16, Math.PI * 0.85), glowMat);
    scythe.position.set(-0.35, 2.25, 0);
    scythe.rotation.z = Math.PI * 0.5;
    weapon.add(pole, scythe);
    actor.weaponGlow = scythe;
  } else if (arch === 'golem' || arch === 'colosso') {
    const maul = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), darkMat);
    maul.position.y = 0.7;
    const headBlock = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.82, 0.52), secondaryMat);
    headBlock.position.y = 1.85;
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.56), glowMat);
    rune.position.y = 1.85;
    weapon.add(maul, headBlock, rune);
    actor.weaponGlow = rune;
  } else if (arch === 'lich') {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 2.7, 8), secondaryMat);
    staff.position.y = 0.8;
    const skullOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), glowMat);
    skullOrb.position.y = 2.25;
    weapon.add(staff, skullOrb);
    actor.weaponGlow = skullOrb;
  } else {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.55, 0.065), secondaryMat);
    blade.position.y = 1.3;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.095), glowMat);
    edge.position.y = 1.25;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.16), primaryMat);
    guard.position.y = 0.05;
    weapon.add(guard, blade, edge);
    actor.weaponGlow = edge;
  }
  actor.rightArm.add(weapon);

  // Scale whole boss by its tier/milestone scale
  actor.root.scale.setScalar(boss.scale);
  return actor;
}

/** Training dummy colossus for the 60s DPS Trial Arena. */
export function createTrainingDummy(): ArticulatedActor {
  const actor = makeActorBase(0xf59e0b);
  const woodMat = registerMat(actor, new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.85, metalness: 0.1 }));
  const brassMat = registerMat(actor, new THREE.MeshStandardMaterial({ color: 0xc99c4a, roughness: 0.3, metalness: 0.85 }));
  const runeMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.6 });

  attachContactShadow(actor.root, 1.35);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.1, 0.45, 12), brassMat);
  base.position.y = 0.225;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.4, 10), woodMat);
  post.position.y = 1.4;
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.42, 1.1, 10), brassMat);
  chest.position.y = 1.85;
  chest.castShadow = true;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), runeMat);
  core.position.set(0, 1.9, 0.56);
  const arms = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.18), woodMat);
  arms.position.y = 2.0;
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32), brassMat);
  head.position.y = 2.75;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.035, 8, 28), runeMat);
  ring.position.y = 2.0;
  ring.rotation.x = Math.PI / 3;

  actor.body.add(base, post, chest, core, arms, head, ring);
  actor.head.position.y = 2.75;
  actor.weaponGlow = core;
  return actor;
}

/** Builds a rich atmospheric 3D environment: 10 Biomes, Hub Fortress, or DPS Trial Hall. */
export interface BuiltEnvironment {
  group: THREE.Group;
  particles: THREE.Points;
  interactiveStations: Array<{ id: HubStation; mesh: THREE.Object3D; ring: THREE.Mesh; label: string; color: number }>;
  colliders: ArenaCollider[];
  arenaRadius: number;
  disposables: Array<{ dispose: () => void }>;
  markDisposed: () => void;
  setGateOpen: (open: boolean) => void;
  update: (dt: number, elapsed: number) => void;
  fogColor: number;
  skyTop: number;
  skyHorizon: number;
  keyColor: number;
  hemiSky: number;
  hemiGround: number;
}

export function buildEnvironment(
  kind: 'arena' | 'hub' | 'trial',
  biomeIndex: number,
  maxAniso = 4,
): BuiltEnvironment {
  const biome = kind === 'hub' ? BIOMES[0] : kind === 'trial' ? BIOMES[6] : BIOMES[biomeIndex % BIOMES.length];
  const core = buildOrganicArena(kind, biome, maxAniso);
  const { group, particles, colliders, arenaRadius, disposables, markDisposed } = core;
  const interactiveStations: BuiltEnvironment['interactiveStations'] = [];

  // Hub Central 3D Interactive NPC Stations (matte weathered stone + solid collision!)
  if (kind === 'hub') {
    const stonePedMat = new THREE.MeshStandardMaterial({
      color: biome.pillarColor,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.2,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x8a7554,
      roughness: 0.62,
      metalness: 0.55,
      envMapIntensity: 0.3,
    });
    disposables.push(stonePedMat, bronzeMat);

    const stations: Array<{ id: HubStation; label: string; angle: number; dist: number; color: number }> = [
      { id: 'portal', label: 'Portal das Arenas', angle: Math.PI * 1.5, dist: 10.6, color: 0xc27849 },
      { id: 'ferreiro', label: 'Ferreiro', angle: Math.PI * 1.15, dist: 9.4, color: 0xb85c4b },
      { id: 'comerciante', label: 'Comerciante', angle: Math.PI * 1.85, dist: 9.4, color: 0xc4954a },
      { id: 'mestre', label: 'Mestre de Habilidades', angle: Math.PI * 0.82, dist: 9.6, color: 0x8274a8 },
      { id: 'alquimista', label: 'Alquimista', angle: Math.PI * 0.18, dist: 9.6, color: 0x4f9476 },
      { id: 'bau', label: 'Baú', angle: Math.PI * 0.58, dist: 9.2, color: 0x5c7ea3 },
      { id: 'treinamento', label: 'Treinamento DPS', angle: Math.PI * 0.42, dist: 9.2, color: 0xb8a369 },
      { id: 'ranking', label: 'Ranking', angle: Math.PI * 1.32, dist: 11.4, color: 0x9aa3ad },
    ];

    stations.forEach((st) => {
      const x = Math.cos(st.angle) * st.dist;
      const z = Math.sin(st.angle) * st.dist;
      const node = new THREE.Group();
      node.position.set(x, 0, z);
      node.userData = { hubStation: st.id };

      const accentMat = new THREE.MeshStandardMaterial({
        color: st.color,
        roughness: 0.72,
        metalness: 0.18,
        emissive: st.color,
        emissiveIntensity: 0.18,
      });
      disposables.push(accentMat);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, 0.34, 18), stonePedMat);
      base.position.y = 0.17;
      base.receiveShadow = true;
      base.castShadow = true;
      node.add(base);

      if (st.id === 'portal') {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.28, 12, 32, Math.PI), stonePedMat);
        arch.position.y = 1.65;
        arch.castShadow = true;
        const inner = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.08, 10, 32, Math.PI), bronzeMat);
        inner.position.y = 1.65;
        node.add(arch, inner);
        node.lookAt(0, 0, 0);
        colliders.push({ x, z, r: 1.35 });
      } else {
        const ped = new THREE.Mesh(
          new THREE.LatheGeometry(
            [
              new THREE.Vector2(0.56, 0.3),
              new THREE.Vector2(0.36, 0.55),
              new THREE.Vector2(0.32, 1.25),
              new THREE.Vector2(0.52, 1.48),
              new THREE.Vector2(0.01, 1.5),
            ],
            14,
          ),
          stonePedMat,
        );
        ped.castShadow = true;
        const emblem = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), accentMat);
        emblem.position.y = 1.98;
        emblem.castShadow = true;
        node.add(ped, emblem);
        colliders.push({ x, z, r: 0.92 });
      }

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.12, 1.3, 32),
        new THREE.MeshBasicMaterial({
          color: st.color,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.025;
      node.add(ring);

      const hitProxy = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.4, 3.2, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitProxy.position.y = 1.6;
      hitProxy.userData = { hubStation: st.id };
      node.add(hitProxy);

      group.add(node);
      interactiveStations.push({ id: st.id, mesh: hitProxy, ring, label: st.label, color: st.color });
    });
  }

  return {
    group,
    particles,
    interactiveStations,
    colliders,
    arenaRadius,
    disposables,
    markDisposed,
    setGateOpen: core.setGateOpen,
    update: core.update,
    fogColor: core.fogColor,
    skyTop: core.skyTop,
    skyHorizon: core.skyHorizon,
    keyColor: core.keyColor,
    hemiSky: core.hemiSky,
    hemiGround: core.hemiGround,
  };
}

/** Physical 3D loot beam dropped inside the arena when a boss dies. */
export function createLootDropMesh(rarity: RarityId, position: THREE.Vector3): THREE.Group {
  const r = RARITIES[rarity];
  const g = new THREE.Group();
  g.position.copy(position);

  const chestMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c1e,
    metalness: 0.45,
    roughness: 0.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: r.hex,
    emissive: r.hex,
    emissiveIntensity: 1.8,
    metalness: 0.85,
    roughness: 0.2,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.4), chestMat);
  box.position.y = 0.2;
  box.castShadow = true;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), trimMat);
  gem.position.y = 0.65;
  const beamHeight = rarity === 'divino' ? 12 : rarity === 'mitico' ? 10 : rarity === 'lendario' ? 8 : 5;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.24, beamHeight, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: r.hex,
      transparent: true,
      opacity: rarity === 'divino' || rarity === 'mitico' ? 0.52 : 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beam.position.y = beamHeight / 2;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.54, 24),
    new THREE.MeshBasicMaterial({
      color: r.hex,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;

  g.add(box, gem, beam, ring);
  return g;
}
