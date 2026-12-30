import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { BossDef, HeroId, RarityId } from '../types';
import { RARITIES } from '../data/items';

const MODEL_URLS = {
  ranger: '/models/hero/Female_Ranger.gltf',
  elfo: '/models/races/Elf_Male.glb',
  imp: '/models/monsters/imp.glb',
  puglin: '/models/monsters/puglin.glb',
  ual1: '/models/hero/ual1.glb',
  ual2: '/models/hero/ual2.glb',
};

const loader = new GLTFLoader();
const gltfCache = new Map<string, Promise<any>>();
const clipCache = new Map<string, Promise<THREE.AnimationClip[]>>();

function loadGltf(url: string): Promise<any> {
  let p = gltfCache.get(url);
  if (!p) {
    p = loader.loadAsync(url).catch((err) => {
      gltfCache.delete(url);
      throw err;
    });
    gltfCache.set(url, p);
  }
  return p;
}

function loadClips(url: string): Promise<THREE.AnimationClip[]> {
  let p = clipCache.get(url);
  if (!p) {
    p = loader
      .loadAsync(url)
      .then((g: any) => {
        const clips = (g.animations || []) as THREE.AnimationClip[];
        g.scene?.traverse((o: any) => {
          if (o.geometry) o.geometry.dispose();
        });
        return clips;
      })
      .catch((err) => {
        clipCache.delete(url);
        throw err;
      });
    clipCache.set(url, p);
  }
  return p;
}

let allClipsPromise: Promise<THREE.AnimationClip[]> | null = null;
function getAllAnimations(): Promise<THREE.AnimationClip[]> {
  if (!allClipsPromise) {
    allClipsPromise = Promise.allSettled([loadClips(MODEL_URLS.ual1), loadClips(MODEL_URLS.ual2)]).then(
      (res) => {
        const out: THREE.AnimationClip[] = [];
        for (const r of res) {
          if (r.status === 'fulfilled') out.push(...r.value);
        }
        return out;
      },
    );
  }
  return allClipsPromise;
}

function findBone(root: THREE.Object3D, re: RegExp): THREE.Bone | null {
  let found: THREE.Bone | null = null;
  root.traverse((o: any) => {
    if (!found && o.isBone && re.test(o.name)) found = o;
  });
  return found;
}

function collectNodeNames(root: THREE.Object3D): Set<string> {
  const names = new Set<string>();
  root.traverse((o) => {
    if (o.name) names.add(o.name);
  });
  return names;
}

function filterClipForSkeleton(
  clip: THREE.AnimationClip | null,
  nodeNames: Set<string>,
): THREE.AnimationClip | null {
  if (!clip) return null;
  const tracks = clip.tracks.filter((t) => {
    const dot = t.name.indexOf('.');
    const node = dot >= 0 ? t.name.slice(0, dot) : t.name;
    return nodeNames.has(node);
  });
  if (!tracks.length) return null;
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

function pinClipPelvis(clip: THREE.AnimationClip | null, factor: number, base: { x: number; z: number } | null): void {
  if (!clip || !base) return;
  for (const track of clip.tracks) {
    if (track.name !== 'pelvis.position') continue;
    const v = track.values as Float32Array;
    for (let i = 0; i < v.length; i += 3) {
      v[i] = base.x + (v[i] - base.x) * factor;
      v[i + 2] = base.z + (v[i + 2] - base.z) * factor;
    }
  }
}

function pickClip(clips: THREE.AnimationClip[], ...patterns: RegExp[]): THREE.AnimationClip | null {
  for (const re of patterns) {
    const found = clips.find((c) => re.test(c.name));
    if (found) return found;
  }
  return null;
}

function orientForwardPlusZ(root: THREE.Object3D, targetHeight: number): void {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const h = size.y > 0.01 ? size.y : 1;
  root.scale.multiplyScalar(targetHeight / h);
  root.updateMatrixWorld(true);

  const footL = findBone(root, /leftfoot|foot[._ ]?l$/i);
  const toeL = findBone(root, /lefttoe|toe[._ ]?l$|ball_l$/i);
  if (footL && toeL) {
    const fp = footL.getWorldPosition(new THREE.Vector3());
    const tp = toeL.getWorldPosition(new THREE.Vector3());
    if (tp.z - fp.z < -0.02) {
      root.rotation.y += Math.PI;
      root.updateMatrixWorld(true);
    }
  }

  const adj = new THREE.Box3().setFromObject(root);
  const center = adj.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.y -= adj.min.y;
  root.position.z -= center.z;
  root.updateMatrixWorld(true);
}

function attachWeaponToHand(
  root: THREE.Group,
  model: THREE.Object3D,
  boneRe: RegExp,
  obj: THREE.Object3D,
  localOffset: THREE.Vector3,
  localEuler: THREE.Euler,
): void {
  const bone = findBone(model, boneRe);
  if (!bone) {
    obj.position.set(0.35, 1.1, 0.25);
    root.add(obj);
    return;
  }
  // Compute compensating scale so weapon matches world meters regardless of bone scale
  const boneScale = bone.getWorldScale(new THREE.Vector3()).x || 1;
  obj.scale.setScalar(1 / Math.max(0.001, boneScale));
  obj.position.copy(localOffset).multiplyScalar(1 / Math.max(0.001, boneScale));
  obj.rotation.copy(localEuler);
  bone.add(obj);
}

export type BossPose =
  | 'neutral'
  | 'strafe'
  | 'chase'
  | 'windup'
  | 'dash'
  | 'evade'
  | 'leapAir'
  | 'leapLand'
  | 'spin'
  | 'cast'
  | 'recover';

export type OneShotKind =
  | 'attack0'
  | 'attack1'
  | 'attack2'
  | 'cast'
  | 'roll'
  | 'hurt'
  | 'death'
  | 'monsterAttack'
  | 'dash'
  | 'leapStart'
  | 'leapAir'
  | 'leapLand'
  | 'evade'
  | 'spin';

export interface RiggedEntity {
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  glowColor: number;
  auraRing: THREE.Mesh;
  hitMats: THREE.MeshStandardMaterial[];
  baseEmissives: THREE.Color[];
  baseEmissiveIntensities: number[];
  cape?: THREE.Mesh;
  wings?: THREE.Group;
  orbitals?: THREE.Group;
  update: (
    dt: number,
    state: {
      moving: boolean;
      speed: number;
      flash: number;
      elapsed: number;
      bossPose?: BossPose;
      strafeDir?: number;
    },
  ) => void;
  playOneShot: (kind: OneShotKind, timeScale?: number) => void;
  isOneShotActive: () => boolean;
  dispose: () => void;
}

function buildWeaponMesh(heroId: HeroId, rarityHex: number, accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe6f2ff,
    metalness: 0.92,
    roughness: 0.18,
    emissive: rarityHex,
    emissiveIntensity: 0.35,
  });
  const guardMat = new THREE.MeshStandardMaterial({ color: 0xc99c4f, metalness: 0.85, roughness: 0.28 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x261c16, roughness: 0.9 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  if (heroId === 'espadachim') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.26, 8), gripMat);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.048, 0.065), guardMat);
    guard.position.y = 0.15;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.082, 1.18, 0.026), bladeMat);
    blade.position.y = 0.74;
    blade.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.22, 4), bladeMat);
    tip.position.y = 1.44;
    tip.rotation.y = Math.PI / 4;
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.96, 0.036), glowMat);
    fuller.position.y = 0.68;
    g.add(hilt, guard, blade, tip, fuller);
  } else if (heroId === 'assassino') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.18, 6), gripMat);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.045), guardMat);
    guard.position.y = 0.1;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.64, 4), bladeMat);
    blade.position.y = 0.42;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.46, 0.028), glowMat);
    edge.position.y = 0.34;
    g.add(hilt, guard, blade, edge);
  } else {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 1.85, 8), guardMat);
    pole.position.y = 0.55;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 18), guardMat);
    ring.position.y = 1.54;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), glowMat);
    orb.position.y = 1.54;
    g.add(pole, ring, orb);
  }
  return g;
}

function makeContactShadow(radius: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.72 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  return m;
}

function buildBossWeaponMesh(boss: BossDef, glowHex: number, secHex: number): THREE.Group {
  const g = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1c1e26,
    metalness: 0.9,
    roughness: 0.28,
    emissive: secHex,
    emissiveIntensity: 0.22,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 2.1,
    roughness: 0.16,
    metalness: 0.5,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.45,
    roughness: 0.42,
    emissive: glowHex,
    emissiveIntensity: 0.15,
  });

  const isScytheBoss =
    boss.archetype === 'ceifador' ||
    boss.archetype === 'lich' ||
    boss.archetype === 'aracnideo' ||
    boss.archetype === 'serpente' ||
    boss.number <= 15;

  if (isScytheBoss) {
    // Monumental curved Boss Scythe (distinct silhouette!)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 2.75, 8), darkMetal);
    shaft.position.y = 0.72;
    shaft.castShadow = true;
    const collar = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), edgeMat);
    collar.position.y = 2.02;
    // Curved crescent blade built from arc torus segment
    const blade = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.075, 6, 18, Math.PI * 0.62), boneMat);
    blade.position.set(0.0, 1.98, 0.85);
    blade.rotation.set(Math.PI * 0.5, Math.PI * 0.5, 0.35);
    blade.scale.set(1.2, 0.45, 0.32);
    blade.castShadow = true;
    const glowEdge = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.025, 5, 18, Math.PI * 0.58), edgeMat);
    glowEdge.position.set(0.0, 1.98, 0.85);
    glowEdge.rotation.set(Math.PI * 0.5, Math.PI * 0.5, 0.35);
    glowEdge.scale.set(1.2, 0.45, 0.32);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.48, 5), boneMat);
    spike.position.y = 2.3;
    g.add(shaft, collar, blade, glowEdge, spike);
  } else {
    // Colossal dark-fantasy greatsword / cleaver
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.52, 8), darkMetal);
    hilt.position.y = 0.08;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.14), darkMetal);
    guard.position.y = 0.34;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.05, 0.055), boneMat);
    blade.position.y = 1.38;
    blade.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.48, 4), boneMat);
    tip.position.y = 2.64;
    tip.rotation.y = Math.PI / 4;
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.72, 0.078), edgeMat);
    rune.position.y = 1.32;
    g.add(hilt, guard, blade, tip, rune);
  }
  g.scale.setScalar(1.28);
  return g;
}

function createRigController(
  root: THREE.Group,
  model: THREE.Object3D,
  clips: THREE.AnimationClip[],
  glowColor: number,
  auraRing: THREE.Mesh,
  hitMats: THREE.MeshStandardMaterial[],
  options?: {
    isMonster?: boolean;
    poseGroup?: THREE.Group;
    cape?: THREE.Mesh;
    wings?: THREE.Group;
    orbitals?: THREE.Group;
  },
): RiggedEntity {
  const mixer = new THREE.AnimationMixer(model);
  const names = collectNodeNames(model);
  const f = (...re: RegExp[]) => filterClipForSkeleton(pickClip(clips, ...re), names);
  const isBoss = Boolean(options?.isMonster);

  // Completely SEPARATE base locomotion clips for Boss vs Hero!
  const idleClip = f(
    ...(isBoss
      ? [/^Zombie_Idle_Loop$/i, /^Crouch_Idle_Loop$/i, /^Idle_FoldArms_Loop$/i]
      : [/^Idle_Loop$/i, /^Sword_Idle$/i, /^Idle/i]),
  );
  const pelvisTrack = idleClip?.tracks.find((t) => t.name === 'pelvis.position');
  const base = pelvisTrack ? { x: pelvisTrack.values[0], z: pelvisTrack.values[2] } : null;

  const walkClip = f(
    ...(isBoss ? [/^Zombie_Walk_Fwd_Loop$/i, /^Crouch_Fwd_Loop$/i] : [/^Walk_Loop$/i]),
  );
  const jogClip = f(
    ...(isBoss ? [/^Crouch_Fwd_Loop$/i, /^Zombie_Walk_Fwd_Loop$/i] : [/^Jog_Fwd_Loop$/i, /^Sprint_Loop$/i]),
  );
  const runClip = f(
    ...(isBoss ? [/^Push_Loop$/i, /^Crouch_Fwd_Loop$/i, /^Zombie_Walk_Fwd_Loop$/i] : [/^Sprint_Loop$/i, /^Jog_Fwd_Loop$/i]),
  );

  [idleClip, walkClip, jogClip, runClip].forEach((c) => pinClipPelvis(c, 0.1, base));

  const baseActions = {
    idle: idleClip ? mixer.clipAction(idleClip) : null,
    walk: walkClip ? mixer.clipAction(walkClip) : null,
    jog: jogClip ? mixer.clipAction(jogClip) : null,
    run: runClip ? mixer.clipAction(runClip) : null,
  };

  // Completely SEPARATE combat/action clips for Boss vs Hero!
  const oneShotClips: Record<OneShotKind, THREE.AnimationClip | null> = isBoss
    ? {
        attack0: f(/^Zombie_Scratch$/i, /^Melee_Hook$/i),
        attack1: f(/^Melee_Hook$/i, /^Punch_Cross$/i, /^Zombie_Scratch$/i),
        attack2: f(/^Sword_Heavy_Combo$/i, /^OverhandThrow$/i, /^Melee_Hook$/i),
        cast: f(/^Spell_Simple_Enter$/i, /^Spell_Simple_Idle_Loop$/i, /^Yes$/i),
        roll: f(/^Slide_Start$/i, /^Hit_Knockback$/i),
        hurt: f(/^Hit_Knockback$/i, /^Hit_Head$/i),
        death: f(/^Death01$/i),
        monsterAttack: f(/^Zombie_Scratch$/i, /^Melee_Hook$/i),
        dash: f(/^Sword_Dash$/i, /^Shield_Dash$/i, /^Melee_Hook$/i),
        leapStart: f(/^NinjaJump_Start$/i, /^Jump_Start$/i),
        leapAir: f(/^NinjaJump_Idle_Loop$/i, /^Jump_Loop$/i),
        leapLand: f(/^NinjaJump_Land$/i, /^Jump_Land$/i),
        evade: f(/^Slide_Start$/i, /^Hit_Knockback$/i),
        spin: f(/^OverhandThrow$/i, /^Melee_Hook$/i, /^Zombie_Scratch$/i),
      }
    : {
        attack0: f(/^Sword_Regular_A$/i, /^Sword_Attack$/i),
        attack1: f(/^Sword_Regular_B$/i, /^Sword_Regular_A$/i),
        attack2: f(/^Sword_Regular_C$/i, /^Sword_Regular_A$/i),
        cast: f(/^Spell_Simple_Shoot$/i, /^Sword_Regular_A$/i),
        roll: f(/^Roll$/i),
        hurt: f(/^Hit_Chest$/i, /^Hit_Head$/i),
        death: f(/^Death01$/i),
        monsterAttack: f(/^Zombie_Scratch$/i, /^Sword_Regular_A$/i),
        dash: f(/^Sword_Dash$/i, /^Sword_Regular_A$/i),
        leapStart: f(/^Jump_Start$/i),
        leapAir: f(/^Jump_Loop$/i),
        leapLand: f(/^Jump_Land$/i),
        evade: f(/^Roll$/i),
        spin: f(/^Sword_Heavy_Combo$/i, /^Sword_Regular_C$/i),
      };

  Object.values(oneShotClips).forEach((c) => pinClipPelvis(c, 0.1, base));

  // Cache boss upper-body bones for subtle distinct hunched predatory posture
  const bossSpine = isBoss ? findBone(model, /^spine_02$/i) || findBone(model, /^spine_01$/i) : null;
  const bossHead = isBoss ? findBone(model, /^head$/i) : null;

  const baseEmissives = hitMats.map((m) => m.emissive.clone());
  const baseEmissiveIntensities = hitMats.map((m) => m.emissiveIntensity);

  let currentBase: THREE.AnimationAction | null = baseActions.idle || baseActions.walk;
  let oneShot: { action: THREE.AnimationAction; t: number; dur: number; kind: string } | null = null;

  // Smooth procedural boss pose state
  let curPitch = 0;
  let curBank = 0;
  let curHover = 0;
  let curScaleY = 1;
  let curScaleXZ = 1;

  if (currentBase) {
    currentBase.reset().play();
    mixer.update(0.01);
  }

  const endOneShot = () => {
    if (!oneShot) return;
    const prev = oneShot.action;
    oneShot = null;
    if (currentBase) {
      currentBase.reset().setEffectiveWeight(1).play();
      currentBase.crossFadeFrom(prev, 0.12, false);
    } else {
      prev.fadeOut(0.12);
    }
  };

  const playOneShot: RiggedEntity['playOneShot'] = (kind, timeScale = 1.2) => {
    const clip = oneShotClips[kind];
    if (!clip) return;
    const prev = oneShot?.action || currentBase;
    const act = mixer.clipAction(clip);
    act.enabled = true;
    act.paused = false;
    act.reset();
    act.setLoop(kind === 'leapAir' ? THREE.LoopRepeat : THREE.LoopOnce, kind === 'leapAir' ? Infinity : 1);
    act.clampWhenFinished = kind === 'death';
    act.timeScale = Math.max(0.35, timeScale);
    act.setEffectiveWeight(1).play();
    if (prev && prev !== act) act.crossFadeFrom(prev, 0.08, false);
    oneShot = {
      action: act,
      t: 0,
      dur: kind === 'leapAir' ? 99 : clip.duration / Math.max(0.35, timeScale),
      kind,
    };
  };

  const update: RiggedEntity['update'] = (
    dt,
    { moving, speed, flash, elapsed, bossPose = 'neutral', strafeDir = 1 },
  ) => {
    if (oneShot) {
      oneShot.t += dt;
      if (oneShot.kind !== 'death' && oneShot.kind !== 'leapAir' && oneShot.t >= oneShot.dur - 0.06) {
        endOneShot();
      }
    } else {
      const target = !moving
        ? baseActions.idle || baseActions.walk
        : speed >= 6.4 && baseActions.run
          ? baseActions.run
          : speed >= 3.2 && baseActions.jog
            ? baseActions.jog
            : baseActions.walk || baseActions.jog || baseActions.idle;
      if (target && target !== currentBase) {
        const prev = currentBase;
        target.enabled = true;
        target.paused = false;
        target.reset().setEffectiveWeight(1).play();
        if (prev) target.crossFadeFrom(prev, 0.14, false);
        currentBase = target;
      }
      if (currentBase && moving) {
        currentBase.timeScale = isBoss
          ? currentBase === baseActions.run
            ? 0.85
            : currentBase === baseActions.jog
              ? 0.78
              : 0.68
          : currentBase === baseActions.run
            ? 1.2
            : currentBase === baseActions.jog
              ? 1.1
              : 1.05;
      } else if (currentBase) {
        currentBase.timeScale = isBoss ? 0.62 : 1.0;
      }
    }

    mixer.update(dt);

    // Distinct BOSS-ONLY procedural posture & skeletal body-language layer!
    if (isBoss && options?.poseGroup) {
      const breathe = Math.sin(elapsed * 2.4) * 0.02;
      const sway = moving ? Math.sin(elapsed * 5.2) * 0.06 : Math.sin(elapsed * 1.5) * 0.025;
      let tPitch = 0.11; // Default towering menacing forward lean
      let tBank = sway;
      let tHover = 0;
      let tScaleY = 1 + breathe;
      let tScaleXZ = 1 - breathe * 0.5;

      switch (bossPose) {
        case 'strafe':
          tPitch = 0.14;
          tBank = -strafeDir * 0.17 + sway;
          tScaleY = 0.96 + breathe;
          tScaleXZ = 1.03;
          break;
        case 'chase':
          tPitch = 0.24;
          tBank = sway * 1.4;
          break;
        case 'windup':
          tPitch = -0.18; // Pulls torso back dramatically to telegraph strike!
          tScaleY = 0.88;
          tScaleXZ = 1.08;
          break;
        case 'dash':
          tPitch = 0.42; // Aerodynamic predator lunge!
          tScaleY = 0.93;
          tScaleXZ = 1.06;
          break;
        case 'evade':
          tPitch = -0.22;
          tBank = -strafeDir * 0.28;
          tScaleY = 0.92;
          tScaleXZ = 1.05;
          break;
        case 'leapAir':
          tPitch = 0.34;
          tScaleY = 1.09;
          tScaleXZ = 0.94;
          break;
        case 'leapLand':
          tPitch = 0.26;
          tScaleY = 0.8;
          tScaleXZ = 1.14;
          break;
        case 'spin':
          tPitch = 0.16;
          tBank = 0.22;
          break;
        case 'cast':
          // Floating dark ritual levitation!
          tPitch = -0.24;
          tHover = 0.42 + Math.sin(elapsed * 4.5) * 0.09;
          tScaleY = 1.05;
          tScaleXZ = 0.98;
          break;
        case 'recover':
          // Heavy exhausted slump so the player clearly reads the punish window
          tPitch = 0.32 + Math.sin(elapsed * 6.5) * 0.04;
          tScaleY = 0.91 + Math.sin(elapsed * 6.5) * 0.03;
          tScaleXZ = 1.04;
          break;
        case 'neutral':
        default:
          break;
      }

      const k = 1 - Math.exp(-dt * 11);
      curPitch += (tPitch - curPitch) * k;
      curBank += (tBank - curBank) * k;
      curHover += (tHover - curHover) * k;
      curScaleY += (tScaleY - curScaleY) * k;
      curScaleXZ += (tScaleXZ - curScaleXZ) * k;

      options.poseGroup.rotation.x = curPitch;
      options.poseGroup.rotation.z = curBank;
      options.poseGroup.position.y = curHover;
      options.poseGroup.scale.set(curScaleXZ, curScaleY, curScaleXZ);

      // Add subtle spine hunch & head counter-tilt so silhouette never mirrors the upright player
      if (bossSpine) {
        bossSpine.rotation.x += bossPose === 'cast' ? -0.18 : 0.18;
      }
      if (bossHead) {
        bossHead.rotation.x -= bossPose === 'cast' ? -0.12 : 0.16;
      }
    }

    auraRing.rotation.z += dt * (isBoss ? -0.55 : 0.6);
    if (options?.cape) options.cape.rotation.x = 0.2 + (moving ? 0.22 : 0) + Math.sin(elapsed * 3.2) * 0.08;
    if (options?.wings) {
      const wingRate = bossPose === 'cast' || bossPose === 'leapAir' ? 5.2 : 2.2;
      options.wings.rotation.x = Math.sin(elapsed * wingRate) * (bossPose === 'leapAir' ? 0.26 : 0.13);
    }
    if (options?.orbitals) options.orbitals.rotation.y += dt * 1.9;

    hitMats.forEach((m, i) => {
      if (flash > 0) {
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = flash * 3.5;
      } else {
        m.emissive.copy(baseEmissives[i]);
        m.emissiveIntensity = baseEmissiveIntensities[i];
      }
    });
  };

  return {
    root,
    model,
    mixer,
    glowColor,
    auraRing,
    hitMats,
    baseEmissives,
    baseEmissiveIntensities,
    cape: options?.cape,
    wings: options?.wings,
    orbitals: options?.orbitals,
    update,
    playOneShot,
    isOneShotActive: () => oneShot !== null,
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    },
  };
}

/**
 * Loads the REAL existing project characters:
 * - 'ranger' -> /models/hero/Female_Ranger.gltf (original Guardiã!)
 * - 'elfo'   -> /models/races/Elf_Male.glb (original Elfo da Aurora!)
 * Equipped with class weapon, shield/offhand, cape, aura, and real UAL animations.
 */
export async function loadRiggedHero(
  heroId: HeroId,
  modelChoice: 'ranger' | 'elfo',
  weaponRarity: RarityId = 'incomum',
): Promise<RiggedEntity> {
  const url = modelChoice === 'elfo' ? MODEL_URLS.elfo : MODEL_URLS.ranger;
  const [gltf, clips] = await Promise.all([loadGltf(url), getAllAnimations()]);

  const root = new THREE.Group();
  const model = cloneSkeleton(gltf.scene);
  orientForwardPlusZ(model, modelChoice === 'elfo' ? 1.94 : 1.84);

  const accentHex =
    heroId === 'espadachim' ? 0xe08b3e : heroId === 'assassino' ? 0xc74b6c : 0x5aa6e8;
  const rarityHex = RARITIES[weaponRarity].hex;

  const hitMats: THREE.MeshStandardMaterial[] = [];
  model.traverse((o: any) => {
    if (!o.isMesh) return;
    if (/Horns/i.test(o.name || '') && heroId !== 'arcano') {
      o.visible = false;
      return;
    }
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.isSkinnedMesh) o.frustumCulled = false;

    const list = Array.isArray(o.material) ? o.material : [o.material];
    const cloned = list.map((m: any) => {
      const c = m.clone();
      // Preserve original PBR textures while giving a subtle class aura tint
      if (heroId === 'assassino' && !/Eyes|Hair/i.test(m.name || '')) {
        c.color.multiply(new THREE.Color(0x8a8296));
      } else if (heroId === 'arcano' && !/Eyes|Hair/i.test(m.name || '')) {
        c.color.multiply(new THREE.Color(0xaec4eb));
      }
      if (c.isMeshStandardMaterial) hitMats.push(c);
      return c;
    });
    o.material = Array.isArray(o.material) ? cloned : cloned[0];
  });

  root.add(model);
  root.add(makeContactShadow(0.95));

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.84, 36),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.04;
  root.add(auraRing);

  // Orbiting astral shards for Arcano
  let orbitals: THREE.Group | undefined;
  if (heroId === 'arcano') {
    orbitals = new THREE.Group();
    orbitals.position.set(0, 1.38, 0);
    const orbMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 2.0,
    });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.085), orbMat);
      sh.position.set(Math.cos(a) * 0.82, Math.sin(i * 2) * 0.14, Math.sin(a) * 0.82);
      orbitals.add(sh);
    }
    root.add(orbitals);
  }

  // Attach real class weapons to hand bones!
  const rig = createRigController(root, model, clips, accentHex, auraRing, hitMats, { orbitals });

  const mainWeapon = buildWeaponMesh(heroId, rarityHex, accentHex);
  attachWeaponToHand(
    root,
    model,
    /^hand_r$/i,
    mainWeapon,
    new THREE.Vector3(0.02, 0.08, 0.02),
    new THREE.Euler(Math.PI * 0.45, 0, 0),
  );

  if (heroId === 'assassino') {
    const offDagger = buildWeaponMesh('assassino', rarityHex, accentHex);
    attachWeaponToHand(
      root,
      model,
      /^hand_l$/i,
      offDagger,
      new THREE.Vector3(-0.02, 0.08, 0.02),
      new THREE.Euler(-Math.PI * 0.55, 0, 0),
    );
  } else if (heroId === 'espadachim') {
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.2, 0.07, 6),
      new THREE.MeshStandardMaterial({ color: 0x9c783d, metalness: 0.82, roughness: 0.3 }),
    );
    shield.scale.set(0.85, 1, 1.25);
    attachWeaponToHand(
      root,
      model,
      /^hand_l$/i,
      shield,
      new THREE.Vector3(-0.08, 0.08, 0.12),
      new THREE.Euler(Math.PI / 2, 0, 0),
    );
  }

  return rig;
}

/**
 * Loads the REAL existing monster models (/models/monsters/imp.glb & puglin.glb)
 * scaled and adorned into imposing dark-fantasy bosses with UAL animations!
 */
export async function loadRiggedBoss(boss: BossDef): Promise<RiggedEntity> {
  const usePuglin =
    boss.archetype === 'aracnideo' || boss.archetype === 'golem' || boss.archetype === 'fera';
  const url = usePuglin ? MODEL_URLS.puglin : MODEL_URLS.imp;
  const [gltf, clips] = await Promise.all([loadGltf(url), getAllAnimations()]);

  const root = new THREE.Group();
  const model = cloneSkeleton(gltf.scene);
  const targetH = (usePuglin ? 3.25 : 4.0) * Math.min(1.6, Math.max(1.0, boss.scale));
  orientForwardPlusZ(model, targetH);

  const glowHex = new THREE.Color(boss.colorGlow).getHex();
  const secHex = new THREE.Color(boss.colorSecondary).getHex();
  const tintCol = new THREE.Color(boss.colorSecondary).lerp(new THREE.Color(0xffffff), 0.35);

  const hitMats: THREE.MeshStandardMaterial[] = [];
  model.traverse((o: any) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.isSkinnedMesh) o.frustumCulled = false;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const cloned = list.map((m: any) => {
      const c = m.clone();
      c.color.multiply(tintCol);
      c.emissive = c.emissive || new THREE.Color(0x000000);
      c.emissive.setHex(glowHex);
      c.emissiveIntensity = boss.isMilestone ? 0.22 : 0.08;
      if (c.isMeshStandardMaterial) hitMats.push(c);
      return c;
    });
    o.material = Array.isArray(o.material) ? cloned : cloned[0];
  });

  const poseGroup = new THREE.Group();
  poseGroup.add(model);
  root.add(poseGroup);
  root.add(makeContactShadow(2.05 * boss.scale));

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.55 * boss.scale, 1.88 * boss.scale, 44),
    new THREE.MeshBasicMaterial({
      color: glowHex,
      transparent: true,
      opacity: boss.isMilestone ? 0.68 : 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.05;
  root.add(auraRing);

  // Crown / Wings for elite, legendary & divine bosses (attached to poseGroup so they tilt & hover with the boss!)
  let wings: THREE.Group | undefined;
  const glowMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const secMat = new THREE.MeshStandardMaterial({ color: secHex, metalness: 0.7, roughness: 0.35 });

  if (boss.isMilestone || boss.tier === 'lendario' || boss.archetype === 'draco' || boss.archetype === 'serafim') {
    wings = new THREE.Group();
    wings.position.set(0, targetH * 0.68, -0.35);
    [-1, 1].forEach((side) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.52, 0.07), boss.tier === 'divino' ? glowMat : secMat);
      w.position.set(side * 0.92, 0.22, -0.1);
      w.rotation.z = side * 0.38;
      w.rotation.y = side * -0.22;
      wings!.add(w);
    });
    poseGroup.add(wings);

    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 14), glowMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0, targetH * 1.04, 0);
    poseGroup.add(crown);
  }

  // Equip the boss with its own imposing Scythe or Colossal Greatsword
  const bossWeapon = buildBossWeaponMesh(boss, glowHex, secHex);
  attachWeaponToHand(
    poseGroup,
    model,
    /^hand_r$/i,
    bossWeapon,
    new THREE.Vector3(0.03, 0.08, 0.02),
    new THREE.Euler(Math.PI * 0.42, 0.08, -0.12),
  );

  return createRigController(root, model, clips, glowHex, auraRing, hitMats, {
    isMonster: true,
    poseGroup,
    wings,
  });
}
