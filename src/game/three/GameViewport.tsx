import { loadRiggedBoss } from './bestiary';
import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ActiveStatusInstance,
  BossDef,
  CombatSnapshot,
  ElementId,
  FloatingText,
  GameMode,
  GameSettings,
  HeroId,
  HubStation,
  RarityId,
  StatBlock,
  StatusEffectId,
} from '../types';
import { HERO_CLASSES } from '../data/heroes';
import { ELEMENTS, resolveElementalReaction } from '../data/elements';
import {
  BuiltEnvironment,
  buildEnvironment,
  createLootDropMesh,
  createTrainingDummy,
  ArticulatedActor,
} from './models';
import { BossPose, RiggedEntity, loadRiggedHero } from './realModels';
import { CinematicCamera } from './CinematicCamera';
import { BossAI } from './BossAI';
import { getNorthStairHeight, resolveArenaCollision } from './arenaBuilder';
import { createImpactCraterTexture, createSmokePuffTexture } from './textures';
import { audioEngine } from '../audio/AudioEngine';

export interface GameViewportHandle {
  basicAttack: () => void;
  castSkill: (key: '1' | '2' | '3' | '4') => void;
  dodge: () => void;
  block: () => void;
  toggleLockOn: () => boolean;
  toggleMouseLook: () => void;
  drinkHpPotion: () => boolean;
  drinkManaPotion: () => boolean;
  previewAnim: (anim: 'attack' | 'special' | 'dodge') => void;
  spawnLootDrops: (rarities: RarityId[]) => void;
}

export interface GameViewportProps {
  mode: GameMode;
  heroId: HeroId;
  weaponRarity: RarityId;
  heroStats: StatBlock;
  boss: BossDef;
  runLevel: number;
  runXp: number;
  runXpNext: number;
  settings: GameSettings;
  unlockedNodes: number[];
  uiBlocked?: boolean;
  onSnapshot: (snap: CombatSnapshot) => void;
  onBossDefeated: (metrics: { elapsed: number; maxHit: number; combos: number }) => void;
  onPlayerDefeated: () => void;
  onTrialFinished: (metrics: {
    totalDamage: number;
    avgDps: number;
    maxCrit: number;
    attackSpeed: number;
    combos: number;
  }) => void;
  onHubStationClick: (station: HubStation) => void;
  onHubStationHover: (label: string | null) => void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface SlashArc {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  rotSpeed: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface FootDustPuff {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
}

interface StoneDebris {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface CraterDecal {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  element: ElementId;
  power: number;
  usesMagic: boolean;
}

interface TelegraphZone {
  group: THREE.Group;
  fillMesh: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  remaining: number;
  duration: number;
  damage: number;
  element: ElementId;
  status?: { id: StatusEffectId; chance: number; duration: number; power: number };
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _moveDir = new THREE.Vector3();

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

const detectSoftwareGl = (): boolean => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
};

export const GameViewport = React.forwardRef<GameViewportHandle, GameViewportProps>(
  (props, ref) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const propsRef = useRef(props);
    propsRef.current = props;

    const engineRef = useRef<GameViewportHandle | null>(null);

    useImperativeHandle(ref, () => ({
      basicAttack: () => engineRef.current?.basicAttack(),
      castSkill: (k) => engineRef.current?.castSkill(k),
      dodge: () => engineRef.current?.dodge(),
      block: () => engineRef.current?.block(),
      toggleLockOn: () => engineRef.current?.toggleLockOn() ?? false,
      toggleMouseLook: () => engineRef.current?.toggleMouseLook(),
      drinkHpPotion: () => engineRef.current?.drinkHpPotion() ?? false,
      drinkManaPotion: () => engineRef.current?.drinkManaPotion() ?? false,
      previewAnim: (a) => engineRef.current?.previewAnim(a),
      spawnLootDrops: (r) => engineRef.current?.spawnLootDrops(r),
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.96;
      renderer.setPixelRatio(
        isSoftwareGl
          ? 1
          : Math.min(
              window.devicePixelRatio || 1,
              propsRef.current.settings.graphicsQuality === 'high' ? 2 : 1.5,
            ),
      );
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(
        container.clientWidth || window.innerWidth,
        container.clientHeight || window.innerHeight,
      );
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const scene = new THREE.Scene();

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.24;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        46,
        (container.clientWidth || window.innerWidth) /
          Math.max(1, container.clientHeight || window.innerHeight),
        0.1,
        220,
      );
      const camCtrl = new CinematicCamera();

      // Natural matte open-air daylight/twilight lighting rig (zero harsh glare!)
      const hemi = new THREE.HemisphereLight(0xb8c8de, 0x4b423b, 1.32);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xffe8c8, 2.48);
      keyLight.position.set(19, 19, 14);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(2048, 2048);
        keyLight.shadow.radius = 3.2;
        keyLight.shadow.camera.near = 2;
        keyLight.shadow.camera.far = 65;
        const d = 21;
        keyLight.shadow.camera.left = -d;
        keyLight.shadow.camera.right = d;
        keyLight.shadow.camera.top = d;
        keyLight.shadow.camera.bottom = -d;
        keyLight.shadow.bias = -0.00045;
        keyLight.shadow.normalBias = 0.032;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x9fb8d8, 0.68);
      rimLight.position.set(-16, 12, -18);
      scene.add(rimLight);

      const accentPoint = new THREE.PointLight(0xd99b52, 0.55, 22, 1.8);
      accentPoint.position.set(0, 4.2, -12);
      scene.add(accentPoint);

      // Scene holders
      let env: BuiltEnvironment | null = null;
      let heroRig: RiggedEntity | null = null;
      let bossRig: RiggedEntity | null = null;
      let dummyActor: ArticulatedActor | null = null;
      let loadToken = 0;
      const lootGroup = new THREE.Group();
      scene.add(lootGroup);

      // VFX pools
      const bursts: BurstParticle[] = [];
      const slashes: SlashArc[] = [];
      const shockwaves: ShockwaveRing[] = [];
      const footDusts: FootDustPuff[] = [];
      const stoneDebris: StoneDebris[] = [];
      const craterDecals: CraterDecal[] = [];
      const projectiles: Projectile[] = [];
      const telegraphs: TelegraphZone[] = [];
      const burstGeo = new THREE.SphereGeometry(0.068, 8, 6);
      const slashGeo = new THREE.TorusGeometry(1.5, 0.09, 6, 22, Math.PI * 0.85);
      const projGeo = new THREE.OctahedronGeometry(0.24);
      const shockwaveGeo = new THREE.RingGeometry(0.68, 1.0, 36);
      const craterGeo = new THREE.PlaneGeometry(1, 1);
      const debrisGeo = new THREE.DodecahedronGeometry(0.085, 0);
      const debrisMat = new THREE.MeshStandardMaterial({
        color: 0x6c655c,
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.14,
      });
      const smokePuffTex = createSmokePuffTexture();
      const craterTex = createImpactCraterTexture();
      let heroDustTimer = 0;
      let bossDustTimer = 0;

      const clearCraters = () => {
        while (craterDecals.length > 0) {
          const cd = craterDecals.pop()!;
          scene.remove(cd.mesh);
          (cd.mesh.material as THREE.Material).dispose();
        }
      };

      const spawnBurst = (pos: THREE.Vector3, colorHex: number, count = 14, speed = 5.5) => {
        for (let i = 0; i < count; i++) {
          const mat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const m = new THREE.Mesh(burstGeo, mat);
          m.position.copy(pos);
          m.position.y += 1.2 + (Math.random() - 0.5) * 0.6;
          scene.add(m);
          const angle = Math.random() * Math.PI * 2;
          const up = 1.2 + Math.random() * speed * 0.8;
          const horiz = (0.4 + Math.random() * 0.8) * speed;
          bursts.push({
            mesh: m,
            vel: new THREE.Vector3(Math.cos(angle) * horiz, up, Math.sin(angle) * horiz),
            life: 0.5 + Math.random() * 0.25,
            maxLife: 0.75,
          });
        }
      };

      const spawnSlash = (pos: THREE.Vector3, yaw: number, colorHex: number, scale = 1.0) => {
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const m = new THREE.Mesh(slashGeo, mat);
        m.position.set(pos.x + Math.sin(yaw) * 0.9, 1.25, pos.z + Math.cos(yaw) * 0.9);
        m.rotation.set(Math.PI / 2, yaw, -0.7);
        m.scale.setScalar(scale);
        scene.add(m);
        slashes.push({ mesh: m, life: 0.26, maxLife: 0.26, rotSpeed: 7.5 });
      };

      const spawnShockwave = (pos: THREE.Vector3, maxRadius = 3.8, dustColorHex = 0x8f8578) => {
        const mat = new THREE.MeshBasicMaterial({
          color: dustColorHex,
          transparent: true,
          opacity: 0.56,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.NormalBlending,
        });
        const m = new THREE.Mesh(shockwaveGeo, mat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(pos.x, 0.06, pos.z);
        m.scale.setScalar(0.35);
        scene.add(m);
        shockwaves.push({ mesh: m, life: 0.52, maxLife: 0.52, maxRadius });

        // Earthy stone/ash dust chips tossed outward around the ring
        const chipCount = 7;
        for (let i = 0; i < chipCount; i++) {
          const a = (i / chipCount) * Math.PI * 2 + Math.random() * 0.5;
          const spMat = new THREE.SpriteMaterial({
            map: smokePuffTex,
            color: dustColorHex,
            transparent: true,
            opacity: 0.44,
            depthWrite: false,
            blending: THREE.NormalBlending,
          });
          const sp = new THREE.Sprite(spMat);
          sp.position.set(pos.x + Math.cos(a) * 0.6, 0.35, pos.z + Math.sin(a) * 0.6);
          const sc = 0.7 + Math.random() * 0.5;
          sp.scale.set(sc, sc, 1);
          scene.add(sp);
          footDusts.push({
            sprite: sp,
            vel: new THREE.Vector3(Math.cos(a) * (2.2 + Math.random() * 1.4), 0.9 + Math.random() * 0.9, Math.sin(a) * (2.2 + Math.random() * 1.4)),
            life: 0.65,
            maxLife: 0.65,
            startScale: sc,
          });
        }

        // Round 2 #18: Persistent cracked-stone impact crater decal (recycled max 14)
        if (craterDecals.length >= 14) {
          const oldest = craterDecals.shift()!;
          scene.remove(oldest.mesh);
          (oldest.mesh.material as THREE.Material).dispose();
        }
        const cMat = new THREE.MeshStandardMaterial({
          map: craterTex,
          transparent: true,
          opacity: 0.72,
          roughness: 0.98,
          metalness: 0.0,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        });
        const cMesh = new THREE.Mesh(craterGeo, cMat);
        cMesh.rotation.x = -Math.PI / 2;
        cMesh.rotation.z = Math.random() * Math.PI * 2;
        cMesh.position.set(pos.x, 0.018, pos.z);
        const cSize = Math.min(5.2, Math.max(2.0, maxRadius * 0.85));
        cMesh.scale.set(cSize, cSize, 1);
        cMesh.receiveShadow = true;
        scene.add(cMesh);
        craterDecals.push({ mesh: cMesh, life: 24, maxLife: 24 });

        // Round 2 #19: 3D gravity-bouncing matte stone debris shards
        const shardCount = 9;
        for (let i = 0; i < shardCount; i++) {
          if (stoneDebris.length > 54) break;
          const a = Math.random() * Math.PI * 2;
          const speed = 2.4 + Math.random() * 3.8;
          const shard = new THREE.Mesh(debrisGeo, debrisMat);
          shard.position.set(pos.x + Math.cos(a) * 0.35, 0.16, pos.z + Math.sin(a) * 0.35);
          shard.scale.set(
            0.7 + Math.random() * 0.9,
            0.5 + Math.random() * 0.8,
            0.7 + Math.random() * 0.9,
          );
          shard.castShadow = true;
          scene.add(shard);
          stoneDebris.push({
            mesh: shard,
            vel: new THREE.Vector3(Math.cos(a) * speed, 3.2 + Math.random() * 3.4, Math.sin(a) * speed),
            rotVel: new THREE.Vector3(
              (Math.random() - 0.5) * 12,
              (Math.random() - 0.5) * 12,
              (Math.random() - 0.5) * 12,
            ),
            life: 1.55 + Math.random() * 0.65,
            maxLife: 2.2,
          });
        }
      };

      const spawnFootDust = (pos: THREE.Vector3, scale = 0.62) => {
        if (footDusts.length > 48) return;
        const spMat = new THREE.SpriteMaterial({
          map: smokePuffTex,
          color: 0x9b9082,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
          blending: THREE.NormalBlending,
        });
        const sp = new THREE.Sprite(spMat);
        sp.position.set(
          pos.x + (Math.random() - 0.5) * 0.45,
          0.22,
          pos.z + (Math.random() - 0.5) * 0.45,
        );
        sp.scale.set(scale, scale, 1);
        scene.add(sp);
        footDusts.push({
          sprite: sp,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.65, 0.65 + Math.random() * 0.4, (Math.random() - 0.5) * 0.65),
          life: 0.48,
          maxLife: 0.48,
          startScale: scale,
        });
      };

      const spawnTelegraph = (
        x: number,
        z: number,
        radius: number,
        duration: number,
        damage: number,
        element: ElementId,
        status?: { id: StatusEffectId; chance: number; duration: number; power: number },
      ) => {
        const group = new THREE.Group();
        group.position.set(x, 0.05, z);
        const col = element === 'luz' ? 0xfde68a : ELEMENTS[element]?.hex ?? 0xef4444;
        const border = new THREE.Mesh(
          new THREE.RingGeometry(radius - 0.14, radius, 40),
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        border.rotation.x = -Math.PI / 2;
        const fillMesh = new THREE.Mesh(
          new THREE.CircleGeometry(radius, 36),
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        fillMesh.rotation.x = -Math.PI / 2;
        fillMesh.scale.setScalar(0.05);
        group.add(border, fillMesh);
        scene.add(group);
        telegraphs.push({
          group,
          fillMesh,
          x,
          z,
          radius,
          remaining: duration,
          duration,
          damage,
          element,
          status,
        });
      };

      const clearTelegraphs = () => {
        while (telegraphs.length > 0) {
          const t = telegraphs.pop()!;
          scene.remove(t.group);
        }
      };

      const clearProjectiles = () => {
        while (projectiles.length > 0) {
          const pr = projectiles.pop()!;
          scene.remove(pr.mesh);
        }
      };

      // Live keyboard state for FULL manual WASD / Arrow control
      const keys = new Set<string>();
      let nearestHubStation: HubStation | null = null;

      // Simulation state
      let activeSceneKey = '';
      const heroPos = new THREE.Vector3(-2.8, 0, 0);
      const bossPos = new THREE.Vector3(2.8, 0, 0);
      let heroYaw = Math.PI / 2;
      let bossYaw = -Math.PI / 2;
      let heroMoving = false;
      let heroSpeed = 0;
      let bossMoving = false;
      let bossSpeed = 0;
      let bossPose: BossPose = 'neutral';
      let bossStrafeDir = 1;

      let heroFlash = 0;
      let bossFlash = 0;
      let attackComboIdx = 0;
      let attackCooldown = 0;
      let dodgeTimer = 0;
      const dodgeDir = new THREE.Vector3(1, 0, 0);
      let heroVy = 0;
      let isGrounded = true;
      let moveVx = 0;
      let moveVz = 0;

      let playerHp = 1200;
      let playerMaxHp = 1200;
      let playerMana = 240;
      let playerMaxMana = 240;
      let playerShield = 0;
      let bossHp = 2000;
      let bossMaxHp = 2000;
      let bossPhase = 1;
      let bossTotalPhases = 2;

      let playerStatuses: ActiveStatusInstance[] = [];
      let bossStatuses: ActiveStatusInstance[] = [];
      let bossLastElem: ElementId | null = null;
      let skillCooldowns: Record<string, number> = {};
      let skillMaxCooldowns: Record<string, number> = {};
      let autoAttackTimer = 0.6;
      const bossAI = new BossAI();
      let bossCasting: {
        skillIdx: number;
        name: string;
        remaining: number;
        duration: number;
        element: ElementId;
      } | null = null;

      let dodgeCooldown = 0;
      let blockCooldown = 0;
      let dodgeInvuln = 0;
      let blockActive = 0;
      let nextHitGuaranteedCrit = false;

      let comboCount = 0;
      let comboTimer = 0;
      let hitstopTimer = 0;
      let slowMoTimer = 0;
      let elapsed = 0;
      let combatElapsed = 0;
      let maxHitDone = 0;
      let outcomeEmitted = false;
      let bossDefeatedAwaitingGate = false;

      let bannerText: string | null = null;
      let bannerSub: string | null = null;
      let bannerTimer = 0;

      let floatId = 1;
      let floatingTexts: FloatingText[] = [];
      const floatTimers = new Map<number, number>();

      // Trial metrics
      let trialRemaining = 60;
      let trialTotalDamage = 0;
      let trialMaxCrit = 0;
      let trialAttacks = 0;
      let trialCombos = 0;

      let fpsFrames = 0;
      let fpsTime = 0;
      let currentFps = 60;
      let lastSnapTime = 0;

      const projectToScreenPct = (worldPos: THREE.Vector3, yOffset = 2.4) => {
        _vec3A.copy(worldPos);
        _vec3A.y += yOffset;
        _vec3A.project(camera);
        return {
          x: Math.max(8, Math.min(92, (_vec3A.x * 0.5 + 0.5) * 100 + (Math.random() - 0.5) * 4)),
          y: Math.max(12, Math.min(82, (-_vec3A.y * 0.5 + 0.5) * 100 + (Math.random() - 0.5) * 3)),
        };
      };

      const pushFloat = (
        worldPos: THREE.Vector3,
        text: string,
        color: string,
        opts?: { subtext?: string; scale?: number; isCrit?: boolean; yOffset?: number },
      ) => {
        const sc = projectToScreenPct(worldPos, opts?.yOffset ?? 2.4);
        const id = floatId++;
        floatingTexts.push({
          id,
          x: sc.x,
          y: sc.y,
          text,
          subtext: opts?.subtext,
          color,
          scale: opts?.scale ?? 1,
          isCrit: opts?.isCrit,
        });
        floatTimers.set(id, 0.92);
        if (floatingTexts.length > 18) {
          const rm = floatingTexts.shift();
          if (rm) floatTimers.delete(rm.id);
        }
      };

      const showBanner = (title: string, sub?: string, dur = 2.4) => {
        bannerText = title;
        bannerSub = sub ?? null;
        bannerTimer = dur;
      };

      const applyStatus = (
        list: ActiveStatusInstance[],
        id: StatusEffectId,
        duration: number,
        power: number,
      ) => {
        const existing = list.find((s) => s.id === id);
        if (existing) {
          existing.remaining = Math.max(existing.remaining, duration);
          existing.duration = Math.max(existing.duration, duration);
          existing.stacks = Math.min(5, existing.stacks + 1);
          existing.power = Math.max(existing.power, power);
        } else {
          list.push({ id, remaining: duration, duration, power, stacks: 1 });
        }
      };

      const hasStatus = (list: ActiveStatusInstance[], id: StatusEffectId) =>
        list.some((s) => s.id === id && s.remaining > 0);

      const clearLoot = () => {
        while (lootGroup.children.length > 0) lootGroup.remove(lootGroup.children[0]);
      };

      const faceTarget = (from: THREE.Vector3, to: THREE.Vector3) =>
        Math.atan2(to.x - from.x, to.z - from.z);

      const resetCombatState = () => {
        const p = propsRef.current;
        playerMaxHp = p.heroStats.hp;
        playerHp = playerMaxHp;
        playerMaxMana = p.heroStats.mana;
        playerMana = playerMaxMana;
        playerShield = p.heroId === 'arcano' ? Math.round(playerMaxMana * 0.22) : 0;
        bossMaxHp = p.mode === 'trial' ? 99999999 : p.boss.maxHp;
        bossHp = bossMaxHp;
        bossPhase = 1;
        bossTotalPhases = p.mode === 'trial' ? 1 : p.boss.phases;
        playerStatuses = [];
        bossStatuses = [];
        bossLastElem = null;
        skillCooldowns = {};
        skillMaxCooldowns = {};
        HERO_CLASSES[p.heroId].skills.forEach((sk) => {
          skillCooldowns[sk.id] = 0;
          skillMaxCooldowns[sk.id] = sk.cooldown * (1 - p.heroStats.cdr / 100);
        });
        autoAttackTimer = 0.6;
        bossAI.reset();
        bossPos.y = 0;
        bossPose = 'neutral';
        bossStrafeDir = 1;
        bossCasting = null;
        dodgeCooldown = 0;
        blockCooldown = 0;
        dodgeInvuln = 0;
        blockActive = 0;
        dodgeTimer = 0;
        attackCooldown = 0;
        comboCount = 0;
        comboTimer = 0;
        combatElapsed = 0;
        maxHitDone = 0;
        outcomeEmitted = false;
        bossDefeatedAwaitingGate = false;
        heroPos.y = 0;
        env?.setGateOpen(false);
        floatingTexts = [];
        floatTimers.clear();
        clearTelegraphs();
        clearProjectiles();
      };

      const rebuildSceneIfNeeded = () => {
        const p = propsRef.current;
        const envKind = p.mode === 'hub' ? 'hub' : p.mode === 'trial' ? 'trial' : 'arena';
        const biomeIdx = p.mode === 'lobby' ? 0 : p.boss.biomeIndex;
        const key = `${envKind}_${biomeIdx}_${p.heroId}_${p.settings.modelChoice}_${p.weaponRarity}_${p.mode === 'combat' ? p.boss.number : 0}_${p.mode}`;
        if (key === activeSceneKey) return;
        activeSceneKey = key;
        const myToken = ++loadToken;

        if (env) {
          env.markDisposed();
          scene.remove(env.group);
          env.disposables.forEach((d) => d.dispose());
          env = null;
        }
        if (heroRig) {
          scene.remove(heroRig.root);
          heroRig.dispose();
          heroRig = null;
        }
        if (bossRig) {
          scene.remove(bossRig.root);
          bossRig.dispose();
          bossRig = null;
        }
        if (dummyActor) {
          scene.remove(dummyActor.root);
          dummyActor = null;
        }
        clearLoot();
        clearTelegraphs();
        clearProjectiles();
        clearCraters();
        while (stoneDebris.length > 0) {
          const sd = stoneDebris.pop()!;
          scene.remove(sd.mesh);
        }

        scene.environmentIntensity = envKind === 'arena' ? .38 : 1;
        renderer.toneMappingExposure = envKind === 'arena' ? .92 : 1.16;
        env = buildEnvironment(envKind, biomeIdx, maxAniso);
        scene.add(env.group);
        scene.background = new THREE.Color(env.fogColor);
        scene.fog = new THREE.FogExp2(env.fogColor, 0.0115);
        keyLight.color.setHex(env.keyColor);
        hemi.color.setHex(env.hemiSky);
        hemi.groundColor.setHex(env.hemiGround);
        accentPoint.color.setHex(
          envKind === 'trial' ? 0xf59e0b : new THREE.Color(p.boss.colorGlow).getHex(),
        );

        // Load REAL existing GLTF Hero (Female_Ranger.gltf or Elf_Male.glb) with UAL animations!
        loadRiggedHero(p.heroId, p.settings.modelChoice, p.weaponRarity)
          .then((rig) => {
            if (myToken !== loadToken) {
              rig.dispose();
              return;
            }
            heroRig = rig;
            heroRig.root.position.copy(heroPos);
            heroRig.root.rotation.y = heroYaw;
            scene.add(heroRig.root);
          })
          .catch((err) => console.warn('Falha ao carregar modelo do herói:', err));

        if (p.mode === 'lobby') {
          heroPos.set(0, 0, 0);
          heroYaw = 0.15;
          camCtrl.setLockOn(false);
          camCtrl.setMode('lobby');
          audioEngine.setTrack('lobby');
        } else if (p.mode === 'hub') {
          heroPos.set(0, 0, 7.2);
          heroYaw = Math.PI;
          moveVx = 0;
          moveVz = 0;
          camCtrl.setLockOn(false);
          camCtrl.resetBehind(heroYaw);
          camCtrl.snap(camera, heroPos);
          camCtrl.setMode('hub');
          audioEngine.setTrack('lobby');
          showBanner('Fortaleza de Cinzas', 'WASD + Mouse (visão Ecos) · Shift correr · E interagir');
        } else if (p.mode === 'combat' || p.mode === 'postBoss' || p.mode === 'death' || p.mode === 'victory') {
          heroPos.set(0, 0, 6.2);
          bossPos.set(0, 0, -5.2);
          heroYaw = Math.PI;
          bossYaw = 0;
          heroVy = 0;
          isGrounded = true;
          moveVx = 0;
          moveVz = 0;
          camCtrl.setLockOn(p.settings.autoCamera);
          camCtrl.resetBehind(heroYaw);
          camCtrl.snap(camera, heroPos);

          loadRiggedBoss(p.boss)
            .then((rig) => {
              if (myToken !== loadToken) {
                rig.dispose();
                return;
              }
              bossRig = rig;
              bossRig.root.position.copy(bossPos);
              bossRig.root.rotation.y = bossYaw;
              if (p.mode === 'postBoss' || p.mode === 'victory') {
                bossRig.root.visible = false;
              }
              scene.add(bossRig.root);
            })
            .catch((err) => console.warn('Falha ao carregar modelo do chefe:', err));

          if (p.mode === 'combat') {
            resetCombatState();
            camCtrl.setMode('duelSide');
            showBanner(
              `Arena ${p.boss.number} · ${p.boss.biomeName}`,
              `${p.boss.name} — WASD + Mouse (visão Ecos) · Shift correr · Espaço esquivar`,
            );
            audioEngine.setTrack(p.boss.isMilestone ? 'boss2' : 'combat');
          } else {
            camCtrl.setMode('victory');
          }
        } else if (p.mode === 'trial') {
          heroPos.set(0, 0, 4.6);
          bossPos.set(0, 0, -3.4);
          heroYaw = Math.PI;
          heroVy = 0;
          isGrounded = true;
          moveVx = 0;
          moveVz = 0;
          camCtrl.setLockOn(false);
          camCtrl.resetBehind(heroYaw);
          camCtrl.snap(camera, heroPos);
          dummyActor = createTrainingDummy();
          dummyActor.root.position.copy(bossPos);
          dummyActor.root.rotation.y = 0;
          scene.add(dummyActor.root);
          resetCombatState();
          trialRemaining = 60;
          trialTotalDamage = 0;
          trialMaxCrit = 0;
          trialAttacks = 0;
          trialCombos = 0;
          camCtrl.setMode('trial');
          showBanner('Arena de Teste de DPS', 'WASD livre · Shift correr · Clique/Q/E/F atacar (60s)');
          audioEngine.setTrack('combat');
        }
      };

      const dealDamageToBoss = (
        rawPower: number,
        element: ElementId,
        opts?: {
          usesMagic?: boolean;
          label?: string;
          canInterrupt?: boolean;
          isFinisher?: boolean;
          isAoe?: boolean;
          statusApply?: { id: StatusEffectId; chance: number; duration: number; power: number };
        },
      ) => {
        if (outcomeEmitted) return;
        const p = propsRef.current;
        const st = p.heroStats;
        const isTrial = p.mode === 'trial';
        const baseStat = opts?.usesMagic ? st.mag : st.atk;

        let dmg = baseStat * rawPower * (1 + st.elemDmg / 100);
        if (!isTrial) {
          if (element === p.boss.weakness) dmg *= 1.32;
          if (element === p.boss.resistance) dmg *= 0.82;
        }
        dmg *= 1 + Math.min(60, comboCount) * (0.008 + st.comboPower * 0.00025);

        const effectiveDef = isTrial
          ? 12
          : Math.max(
              0,
              p.boss.def *
                (1 - st.armorPen / 100) *
                (hasStatus(bossStatuses, 'reducao_defesa') ? 0.72 : 1),
            );
        dmg *= 100 / (100 + effectiveDef * 0.85);
        if (hasStatus(bossStatuses, 'vulnerabilidade')) dmg *= 1.22;

        const critBonus = hasStatus(bossStatuses, 'sangramento') && p.heroId === 'assassino' ? 20 : 0;
        const isCrit = nextHitGuaranteedCrit || Math.random() * 100 < st.critChance + critBonus;
        nextHitGuaranteedCrit = false;
        if (isCrit) dmg *= st.critDmg / 100;

        const reaction = resolveElementalReaction(element, bossLastElem);
        if (reaction) {
          dmg *= reaction.bonusMultiplier * (p.heroId === 'arcano' ? 1.3 : 1);
          if (p.heroId === 'arcano') playerMana = Math.min(playerMaxMana, playerMana + 14);
          if (reaction.applyStatus) {
            applyStatus(
              bossStatuses,
              reaction.applyStatus.id,
              reaction.applyStatus.duration,
              reaction.applyStatus.power,
            );
          }
          pushFloat(bossPos, reaction.name, reaction.color, { yOffset: 3.3, scale: 1.1 });
        }
        bossLastElem = element;

        dmg = Math.max(1, Math.round(dmg * (0.93 + Math.random() * 0.14)));
        bossHp = Math.max(0, bossHp - dmg);
        maxHitDone = Math.max(maxHitDone, dmg);
        comboCount += 1;
        comboTimer = 4.5;

        if (isTrial) {
          trialTotalDamage += dmg;
          trialAttacks += 1;
          if (isCrit) trialMaxCrit = Math.max(trialMaxCrit, dmg);
          if (comboCount % 5 === 0) trialCombos += 1;
          bossHp = bossMaxHp;
        }

        const leech = Math.round(
          dmg * (st.lifesteal / 100) * (hasStatus(playerStatuses, 'roubo_vida') ? 1.65 : 1),
        );
        if (leech > 0 && playerHp < playerMaxHp) {
          playerHp = Math.min(playerMaxHp, playerHp + leech);
        }

        if (opts?.canInterrupt && bossCasting) {
          bossCasting = null;
          bossAI.interrupt(bossPos);
          clearTelegraphs();
          applyStatus(bossStatuses, 'atordoamento', 1.8, 1);
          pushFloat(bossPos, 'INTERROMPIDO!', '#fde047', { yOffset: 3.7, scale: 1.25 });
          audioEngine.playInterrupt();
          hitstopTimer = 0.08;
          camCtrl.addShake(0.6);
        }

        if (opts?.statusApply && Math.random() < opts.statusApply.chance) {
          applyStatus(bossStatuses, opts.statusApply.id, opts.statusApply.duration, opts.statusApply.power);
        }

        const eDef = ELEMENTS[element];
        spawnBurst(bossPos, eDef.hex, isCrit ? 18 : 9, isCrit ? 6.5 : 4.2);
        bossFlash = 0.15;
        if (bossRig && !bossRig.isOneShotActive()) bossRig.playOneShot('hurt', 1.35);
        audioEngine.playHit(isCrit, element);

        // Subtle knockback away from hero
        const kbDirX = bossPos.x - heroPos.x;
        const kbDirZ = bossPos.z - heroPos.z;
        const kbLen = Math.hypot(kbDirX, kbDirZ) || 1;
        const kb = opts?.isFinisher ? 0.55 : isCrit ? 0.25 : 0.1;
        bossPos.x += (kbDirX / kbLen) * kb;
        bossPos.z += (kbDirZ / kbLen) * kb;

        if (opts?.isFinisher) {
          hitstopTimer = 0.09;
          slowMoTimer = 0.32;
          camCtrl.setMode('finisher', 1.0);
          camCtrl.addShake(0.7);
          spawnShockwave(bossPos, 4.2, 0x9c8f7d);
        } else if (isCrit) {
          hitstopTimer = 0.04;
          camCtrl.setMode('critZoom', 0.5);
          camCtrl.addShake(0.32);
        } else if (opts?.isAoe) {
          camCtrl.setMode('aoePullback', 0.8);
          camCtrl.addShake(0.24);
        } else {
          camCtrl.addShake(0.12);
        }

        pushFloat(
          bossPos,
          isCrit ? `${dmg.toLocaleString('pt-BR')}!` : dmg.toLocaleString('pt-BR'),
          isCrit ? '#fde047' : eDef.color,
          { isCrit, scale: opts?.isFinisher ? 1.4 : isCrit ? 1.2 : 1.0, subtext: opts?.label },
        );

        // Phase transitions
        if (!isTrial && bossTotalPhases > 1) {
          const pct = bossHp / bossMaxHp;
          const nextPhase =
            bossTotalPhases === 3
              ? pct <= 0.34 ? 3 : pct <= 0.68 ? 2 : 1
              : pct <= 0.5 ? 2 : 1;
          if (nextPhase > bossPhase) {
            bossPhase = nextPhase;
            showBanner(`FASE ${bossPhase}`, `${p.boss.name} libera todo o seu poder!`);
            spawnBurst(bossPos, new THREE.Color(p.boss.colorGlow).getHex(), 32, 8.2);
            spawnShockwave(bossPos, 6.4, 0x8f8274);
            slowMoTimer = 0.42;
            camCtrl.setMode('specialOrbit', 1.4);
            camCtrl.addShake(0.55);
            audioEngine.setTrack('boss2');
          }
        }

        if (!isTrial && bossHp <= 0 && !outcomeEmitted && !bossDefeatedAwaitingGate) {
          openNorthGateAfterVictory();
        }
      };

      const openNorthGateAfterVictory = () => {
        if (bossDefeatedAwaitingGate || outcomeEmitted) return;
        bossDefeatedAwaitingGate = true;
        clearTelegraphs();
        bossCasting = null;
        bossMoving = false;
        bossSpeed = 0;
        bossRig?.playOneShot('death', 0.9);
        slowMoTimer = 0.65;
        camCtrl.setLockOn(false);
        camCtrl.setMode('duelSide');
        spawnBurst(bossPos, 0xfde68a, 34, 7.6);
        spawnShockwave(bossPos, 5.8, 0x9e9282);
        audioEngine.playVictory();
        env?.setGateOpen(true);
        showBanner(
          'PORTÃO ABERTO!',
          'Suba a escada norte e atravesse o portão para avançar (ou pressione E)',
          999,
        );
        pushFloat(new THREE.Vector3(0, 3.2, -(env ? env.arenaRadius : 14.8)), 'PORTÃO →', '#fde68a', {
          yOffset: 0.5,
          scale: 1.35,
        });
      };

      const dealDamageToPlayer = (
        rawDmg: number,
        element: ElementId,
        status?: { id: StatusEffectId; chance: number; duration: number; power: number },
      ) => {
        if (outcomeEmitted || propsRef.current.mode !== 'combat') return;
        const st = propsRef.current.heroStats;

        if (dodgeInvuln > 0) {
          pushFloat(heroPos, 'ESQUIVA!', '#99f6e4', { scale: 1.08 });
          nextHitGuaranteedCrit = propsRef.current.heroId === 'assassino';
          audioEngine.playDodge();
          return;
        }

        let dmg = rawDmg * (100 / (100 + st.def * 0.9));
        let blocked = false;
        if (blockActive > 0 || Math.random() * 100 < st.blockChance) {
          blocked = true;
          dmg *= 0.35;
          pushFloat(heroPos, 'APARADO!', '#93c5fd', { yOffset: 3.1, scale: 1.1 });
          audioEngine.playParry();
          if (propsRef.current.heroId === 'espadachim' && heroPos.distanceTo(bossPos) < 4.8) {
            dealDamageToBoss(0.85, 'luz', { label: 'Contra-Golpe' });
          }
        }

        dmg = Math.max(1, Math.round(dmg));
        if (playerShield > 0) {
          const absorbed = Math.min(playerShield, dmg);
          playerShield -= absorbed;
          dmg -= absorbed;
          if (absorbed > 0) {
            pushFloat(heroPos, `-${absorbed} ESC`, '#93c5fd', { yOffset: 2.0, scale: 0.85 });
          }
        }

        if (dmg > 0) {
          playerHp = Math.max(0, playerHp - dmg);
          heroFlash = 0.16;
          heroRig?.playOneShot('hurt', 1.3);
          pushFloat(heroPos, `-${dmg}`, '#f87171', { scale: 1.05 });
          camCtrl.addShake(blocked ? 0.14 : 0.35);
          spawnBurst(heroPos, ELEMENTS[element].hex, 8, 3.8);
          if (status && Math.random() < status.chance) {
            applyStatus(playerStatuses, status.id, status.duration, status.power);
          }
        }

        if (playerHp <= 0 && !outcomeEmitted) {
          outcomeEmitted = true;
          clearTelegraphs();
          heroRig?.playOneShot('death', 0.95);
          audioEngine.playDefeat();
          propsRef.current.onPlayerDefeated();
        }
      };

      const fireProjectile = (element: ElementId, power: number, usesMagic: boolean) => {
        const dir = _vec3B;
        if (camCtrl.isLockedOn()) {
          dir.subVectors(bossPos, heroPos);
          dir.y = 0;
        } else {
          dir.set(Math.sin(heroYaw), 0, Math.cos(heroYaw));
        }
        if (dir.lengthSq() < 0.01) dir.set(Math.sin(heroYaw), 0, Math.cos(heroYaw));
        dir.normalize();
        const mesh = new THREE.Mesh(
          projGeo,
          new THREE.MeshBasicMaterial({
            color: ELEMENTS[element].hex,
          }),
        );
        mesh.position.set(heroPos.x, 1.35, heroPos.z);
        scene.add(mesh);
        projectiles.push({
          mesh,
          vel: dir.clone().multiplyScalar(16.5),
          life: 1.4,
          element,
          power,
          usesMagic,
        });
      };

      /** MANUAL Basic 3-Hit Combo Attack (Left Click / J) */
      const executeBasicAttack = () => {
        const p = propsRef.current;
        if (p.mode !== 'combat' && p.mode !== 'trial') return;
        if (outcomeEmitted || attackCooldown > 0) return;

        const heroDef = HERO_CLASSES[p.heroId];
        const spdFactor = Math.max(0.42, 100 / Math.max(60, p.heroStats.spd));
        attackCooldown = 0.44 * spdFactor;

        if (_moveDir.lengthSq() > 0.01) {
          heroYaw = Math.atan2(_moveDir.x, _moveDir.z);
        } else if (camCtrl.isLockedOn()) {
          heroYaw = faceTarget(heroPos, bossPos);
        }

        const animKey =
          p.heroId === 'arcano'
            ? 'cast'
            : ((`attack${attackComboIdx % 3}` as 'attack0' | 'attack1' | 'attack2'));
        attackComboIdx += 1;
        heroRig?.playOneShot(animKey, 1.45);
        spawnSlash(heroPos, heroYaw, ELEMENTS[heroDef.primaryElement].glowHex, attackComboIdx % 3 === 0 ? 1.25 : 0.95);

        // Small forward lunge step for weighty game feel
        heroPos.x += Math.sin(heroYaw) * 0.42;
        heroPos.z += Math.cos(heroYaw) * 0.42;

        if (p.heroId === 'arcano') {
          fireProjectile(heroDef.primaryElement, 1.05, true);
          audioEngine.playHit(false, heroDef.primaryElement);
        } else {
          const dist = heroPos.distanceTo(bossPos);
          const meleeRange = 5.0 + (p.boss.scale - 1) * 1.4;
          if (dist <= meleeRange) {
            const mult = attackComboIdx % 3 === 0 ? 1.32 : 0.96;
            dealDamageToBoss(mult, heroDef.primaryElement, {
              label: attackComboIdx % 3 === 0 ? 'Finalizador' : undefined,
            });
          } else {
            audioEngine.playDodge();
            pushFloat(heroPos, 'Fora de alcance', '#a8a29e', { scale: 0.78, yOffset: 2.2 });
          }
        }
      };

      const executeSkill = (key: '1' | '2' | '3' | '4') => {
        const p = propsRef.current;
        if (p.mode !== 'combat' && p.mode !== 'trial') return;
        if (outcomeEmitted) return;
        const heroDef = HERO_CLASSES[p.heroId];
        const sk = heroDef.skills.find((s) => s.key === key);
        if (!sk) return;
        if ((skillCooldowns[sk.id] ?? 0) > 0) return;
        if (playerMana < sk.manaCost) {
          pushFloat(heroPos, 'Mana Insuficiente', '#60a5fa', { scale: 0.85 });
          return;
        }
        playerMana -= sk.manaCost;
        const cd = sk.cooldown * (1 - p.heroStats.cdr / 100);
        skillCooldowns[sk.id] = cd;
        skillMaxCooldowns[sk.id] = cd;

        heroYaw = faceTarget(heroPos, bossPos);
        heroRig?.playOneShot(sk.usesMagic ? 'cast' : sk.isFinisher ? 'attack2' : 'attack1', 1.25);
        spawnSlash(heroPos, heroYaw, ELEMENTS[sk.element].glowHex, sk.isFinisher ? 1.55 : 1.18);

        if (sk.selfBuff) {
          applyStatus(playerStatuses, sk.selfBuff.id, sk.selfBuff.duration, sk.selfBuff.power);
          if (sk.selfBuff.id === 'escudo') {
            playerShield += Math.round(playerMaxHp * sk.selfBuff.power * (1 + p.heroStats.shieldPower / 100));
            pushFloat(heroPos, '+ESCUDO', '#93c5fd', { yOffset: 3.0 });
          } else if (sk.selfBuff.id === 'regeneracao') {
            pushFloat(heroPos, '+REGENERAÇÃO', '#34d399', { yOffset: 3.0 });
          }
        }

        if (sk.isFinisher) {
          camCtrl.setMode('specialOrbit', 1.0);
          showBanner(sk.name, heroDef.name, 1.3);
        }

        // Dash slightly closer on melee skills
        if (!sk.usesMagic && heroPos.distanceTo(bossPos) > 2.8) {
          heroPos.x += Math.sin(heroYaw) * Math.min(2.6, heroPos.distanceTo(bossPos) - 2.3);
          heroPos.z += Math.cos(heroYaw) * Math.min(2.6, heroPos.distanceTo(bossPos) - 2.3);
        }

        for (let h = 0; h < sk.hits; h++) {
          const delay = h * 120;
          const hitFn = () => {
            if (outcomeEmitted) return;
            if (sk.usesMagic && !sk.isAoe) {
              fireProjectile(sk.element, sk.power, true);
            } else {
              dealDamageToBoss(sk.power, sk.element, {
                usesMagic: sk.usesMagic,
                label: h === 0 ? sk.name : undefined,
                canInterrupt: sk.canInterrupt,
                isFinisher: sk.isFinisher,
                isAoe: sk.isAoe,
                statusApply: sk.statusApply,
              });
            }
          };
          if (delay === 0) hitFn();
          else window.setTimeout(hitFn, delay);
        }
      };

      const executeDodge = () => {
        if (dodgeCooldown > 0) return;
        dodgeCooldown = 1.65;
        dodgeInvuln = 0.55;
        dodgeTimer = 0.34;
        // Roll in held WASD direction or backward from boss
        if (_moveDir.lengthSq() > 0.01) {
          dodgeDir.copy(_moveDir).normalize();
        } else {
          dodgeDir.set(-Math.sin(heroYaw), 0, -Math.cos(heroYaw));
        }
        heroYaw = Math.atan2(dodgeDir.x, dodgeDir.z);
        heroRig?.playOneShot('roll', 1.5);
        audioEngine.playDodge();
        spawnBurst(heroPos, 0x99f6e4, 7, 3.0);
        spawnFootDust(heroPos, 0.92);
        pushFloat(heroPos, 'ESQUIVA', '#5eead4', { scale: 0.85 });
      };

      const executeBlock = () => {
        if (blockCooldown > 0) return;
        blockCooldown = 2.6;
        blockActive = 1.15;
        pushFloat(heroPos, 'GUARDA', '#93c5fd', { scale: 0.9 });
      };

      engineRef.current = {
        basicAttack: executeBasicAttack,
        castSkill: executeSkill,
        dodge: executeDodge,
        block: executeBlock,
        toggleLockOn: () => {
          const locked = camCtrl.toggleLockOn();
          pushFloat(
            heroPos,
            locked ? 'ALVO TRAVADO' : 'MOVIMENTO LIVRE',
            locked ? '#fde68a' : '#bae6fd',
            { scale: 0.9, yOffset: 2.5 },
          );
          return locked;
        },
        toggleMouseLook: () => {
          try {
            if (document.pointerLockElement === renderer.domElement) {
              document.exitPointerLock?.();
            } else {
              const res = renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
              if (res && typeof res.catch === 'function') res.catch(() => {});
            }
          } catch {
            // Sandbox iframes may ignore pointer lock; mouse-drag orbit stays active
          }
        },
        drinkHpPotion: () => {
          if (playerHp >= playerMaxHp) return false;
          const heal = Math.round(playerMaxHp * 0.42);
          playerHp = Math.min(playerMaxHp, playerHp + heal);
          pushFloat(heroPos, `+${heal} HP`, '#4ade80', { scale: 1.15 });
          spawnBurst(heroPos, 0x4ade80, 12, 4.0);
          audioEngine.playLootDrop('incomum');
          return true;
        },
        drinkManaPotion: () => {
          if (playerMana >= playerMaxMana) return false;
          const gain = Math.round(playerMaxMana * 0.55);
          playerMana = Math.min(playerMaxMana, playerMana + gain);
          pushFloat(heroPos, `+${gain} MP`, '#60a5fa', { scale: 1.1 });
          spawnBurst(heroPos, 0x60a5fa, 10, 3.5);
          audioEngine.playLootDrop('raro');
          return true;
        },
        previewAnim: (anim) => {
          heroRig?.playOneShot(anim === 'dodge' ? 'roll' : anim === 'special' ? 'attack2' : 'attack0', 1.25);
          spawnSlash(heroPos, heroYaw, heroRig?.glowColor ?? 0xf59e0b, anim === 'special' ? 1.4 : 0.95);
          spawnBurst(heroPos, heroRig?.glowColor ?? 0xf59e0b, anim === 'special' ? 18 : 8, 5);
          audioEngine.playHit(anim === 'special', HERO_CLASSES[propsRef.current.heroId].primaryElement);
        },
        spawnLootDrops: (rarities) => {
          clearLoot();
          rarities.forEach((r, idx) => {
            const angle = (idx / Math.max(1, rarities.length)) * Math.PI * 2;
            const radius = rarities.length === 1 ? 0.6 : 1.5;
            const pos = new THREE.Vector3(
              bossPos.x + Math.cos(angle) * radius,
              0,
              bossPos.z + Math.sin(angle) * radius,
            );
            lootGroup.add(createLootDropMesh(r, pos));
            audioEngine.playLootDrop(r);
          });
        },
      };

      // Keyboard movement & action listeners (Shift = Sprint, C = Jump, Espaço = Dodge)
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
        const k = e.key.toLowerCase();
        keys.add(k);
        if (k === 'j') executeBasicAttack();
        if (k === 'c' && isGrounded && propsRef.current.mode !== 'lobby') {
          heroVy = 8.4;
          isGrounded = false;
          audioEngine.playDodge();
        }
        if (k === 'l' && propsRef.current.mode !== 'lobby') {
          engineRef.current?.toggleMouseLook();
        }
        if (k === 'e' && propsRef.current.mode === 'hub' && nearestHubStation) {
          audioEngine.ensureStarted();
          audioEngine.playUiClick();
          propsRef.current.onHubStationClick(nearestHubStation);
        }
        if (k === 'e' && propsRef.current.mode === 'combat' && bossDefeatedAwaitingGate && !outcomeEmitted) {
          outcomeEmitted = true;
          audioEngine.ensureStarted();
          audioEngine.playUiClick();
          camCtrl.setMode('victory');
          showBanner('AVANÇANDO!', 'Atravessando o portão do santuário...');
          propsRef.current.onBossDefeated({ elapsed: combatElapsed, maxHit: maxHitDone, combos: comboCount });
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        keys.delete(e.key.toLowerCase());
      };
      const onBlur = () => {
        keys.clear();
        lastMouseX = null;
        lastMouseY = null;
        isDraggingCamera = false;
        moveVx = 0;
        moveVz = 0;
      };

      // Exact Ecos da Lâmina Input (src/ecos/input.js):
      // window mousemove + silent pointer lock on canvas click + drag fallback + wheel zoom.
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let hoveredStation: HubStation | null = null;
      let isDraggingCamera = false;
      let dragButton = -1;
      let dragStartX = 0;
      let dragStartY = 0;
      let dragMovedDist = 0;
      let lastMouseX: number | null = null;
      let lastMouseY: number | null = null;
      let lastLookLocked = false;
      let skipLockFrames = 0;
      let lastLockAttempt = 0;

      const clampDelta = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
      const isUiTarget = (el: EventTarget | null) =>
        Boolean((el as HTMLElement | null)?.closest?.('button, a, input, select, textarea'));

      renderer.domElement.tabIndex = 0;
      const tryPointerLock = () => {
        if (document.pointerLockElement === renderer.domElement) return;
        const now = performance.now();
        if (now - lastLockAttempt < 900) return;
        lastLockAttempt = now;
        try {
          const res = renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch {
          // Iframe fallback: window mousemove tracking continues seamlessly
        }
      };

      const onPointerLockChange = () => {
        const locked = document.pointerLockElement === renderer.domElement;
        if (locked) skipLockFrames = 2;
        else {
          lastMouseX = null;
          lastMouseY = null;
        }
      };

      const onMouseMove = (e: MouseEvent) => {
        const p = propsRef.current;
        const mode = p.mode;
        const inActive3D = mode === 'combat' || mode === 'trial' || mode === 'hub';

        if (!inActive3D || p.uiBlocked) {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          return;
        }

        if (document.pointerLockElement === renderer.domElement) {
          lastLookLocked = true;
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          if (skipLockFrames > 0) {
            skipLockFrames -= 1;
            return;
          }
          camCtrl.look(clampDelta(e.movementX || 0, 120), clampDelta(e.movementY || 0, 120));
          return;
        }

        if (lastLookLocked) {
          lastLookLocked = false;
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          return;
        }

        if (lastMouseX === null || lastMouseY === null) {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          return;
        }

        let dx = e.clientX - lastMouseX;
        let dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        if (dx === 0 && dy === 0 && (e.movementX || e.movementY)) {
          dx = e.movementX || 0;
          dy = e.movementY || 0;
        }

        if (isDraggingCamera) {
          dragMovedDist += Math.abs(dx) + Math.abs(dy);
          if ((mode === 'combat' || mode === 'trial') && dragMovedDist > 12 && camCtrl.isLockedOn()) {
            camCtrl.setLockOn(false);
          }
        }

        if (!isUiTarget(e.target) || isDraggingCamera) {
          if (dx !== 0 || dy !== 0) {
            camCtrl.look(clampDelta(dx, 80), clampDelta(dy, 80));
          }
        }

        // Hub NPC hover raycast
        if (mode !== 'hub' || !env) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(
          env.interactiveStations.map((s) => s.mesh),
          false,
        );
        if (hits.length > 0) {
          const id = hits[0].object.userData.hubStation as HubStation;
          if (id !== hoveredStation) {
            hoveredStation = id;
            renderer.domElement.style.cursor = 'pointer';
            propsRef.current.onHubStationHover(
              env.interactiveStations.find((x) => x.id === id)?.label ?? null,
            );
          }
        } else if (hoveredStation !== null) {
          hoveredStation = null;
          renderer.domElement.style.cursor = 'default';
          propsRef.current.onHubStationHover(null);
        }
      };

      const onMouseLeaveDoc = () => {
        lastMouseX = null;
        lastMouseY = null;
      };

      const onMouseDown = (e: MouseEvent) => {
        audioEngine.ensureStarted();
        const mode = propsRef.current.mode;
        renderer.domElement.focus?.({ preventScroll: true });
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        dragMovedDist = 0;

        if ((mode === 'combat' || mode === 'trial') && !propsRef.current.uiBlocked) {
          tryPointerLock();
        }

        if (e.button === 2 || e.button === 1) {
          isDraggingCamera = true;
          dragButton = e.button;
          return;
        }

        if (mode === 'hub' && e.button === 0) {
          if (hoveredStation) {
            audioEngine.playUiClick();
            propsRef.current.onHubStationClick(hoveredStation);
          } else {
            isDraggingCamera = true;
            dragButton = 0;
          }
        } else if ((mode === 'combat' || mode === 'trial') && e.button === 0) {
          executeBasicAttack();
        }
      };

      const onMouseUp = (e: MouseEvent) => {
        if (!isDraggingCamera) return;
        const wasRightClick = dragButton === 2;
        const wasQuickClick = dragMovedDist < 8 && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) < 8;
        isDraggingCamera = false;
        dragButton = -1;

        const mode = propsRef.current.mode;
        if (wasRightClick && wasQuickClick && (mode === 'combat' || mode === 'trial')) {
          executeBlock();
        }
      };

      const onWheel = (e: WheelEvent) => {
        if (propsRef.current.mode === 'lobby') return;
        e.preventDefault();
        camCtrl.zoom(e.deltaY);
      };

      const onContextMenu = (e: MouseEvent) => {
        if (propsRef.current.mode === 'combat' || propsRef.current.mode === 'trial' || propsRef.current.mode === 'hub') {
          e.preventDefault();
        }
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      document.addEventListener('mouseleave', onMouseLeaveDoc);
      document.addEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.addEventListener('mousedown', onMouseDown);
      renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
      renderer.domElement.addEventListener('contextmenu', onContextMenu);

      const onResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = Math.max(1, container.clientHeight || window.innerHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      let frameId = 0;
      let disposed = false;
      let lastTime = performance.now();

      function afterDraw(cb: () => void) {
        if (disposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function tick() {
        if (disposed) return;
        const now = performance.now();
        const rawDt = Math.min(0.08, (now - lastTime) / 1000);
        lastTime = now;

        fpsFrames += 1;
        fpsTime += rawDt;
        if (fpsTime >= 0.5) {
          currentFps = Math.round(fpsFrames / fpsTime);
          fpsFrames = 0;
          fpsTime = 0;
        }

        rebuildSceneIfNeeded();

        const p = propsRef.current;
        const speedMult = p.mode === 'combat' || p.mode === 'trial' ? p.settings.combatSpeed : 1;
        if (slowMoTimer > 0) slowMoTimer -= rawDt;
        const timeScale = slowMoTimer > 0 ? 0.34 : speedMult;

        let dt = rawDt * timeScale;
        let bossDt=0;
        elapsed += rawDt;

        if (hitstopTimer > 0) {
          hitstopTimer -= rawDt;
          dt = 0;
        }

        if (floatingTexts.length > 0) {
          const alive: FloatingText[] = [];
          for (const ft of floatingTexts) {
            const rem = (floatTimers.get(ft.id) ?? 0) - rawDt;
            if (rem > 0) {
              floatTimers.set(ft.id, rem);
              alive.push(ft);
            } else {
              floatTimers.delete(ft.id);
            }
          }
          floatingTexts = alive;
        }
        if (bannerTimer > 0) {
          bannerTimer -= rawDt;
          if (bannerTimer <= 0) {
            bannerText = null;
            bannerSub = null;
          }
        }
        if (heroFlash > 0) heroFlash = Math.max(0, heroFlash - rawDt);
        if (bossFlash > 0) bossFlash = Math.max(0, bossFlash - rawDt);

        // Exact Ecos da Lâmina zero-lag camera-relative input (from camCtrl.forward()/right())
        const inputFwd = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
        const inputRight = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
        const fwd = camCtrl.forward();
        const rgt = camCtrl.right();
        const rawX = rgt.x * inputRight + fwd.x * inputFwd;
        const rawZ = rgt.z * inputRight + fwd.z * inputFwd;
        const dirLen = Math.hypot(rawX, rawZ);
        if (dirLen > 0.001) {
          _moveDir.set(rawX / dirLen, 0, rawZ / dirLen);
        } else {
          _moveDir.set(0, 0, 0);
        }

        heroMoving = false;
        heroSpeed = 0;
        bossMoving = false;
        bossSpeed = 0;

        // Free vertical Jump physics (C key) across Hub, Combat & Trial
        if (!isGrounded || heroVy !== 0) {
          heroPos.y += heroVy * rawDt;
          heroVy -= 22.0 * rawDt;
          if (heroPos.y <= 0) {
            heroPos.y = 0;
            heroVy = 0;
            isGrounded = true;
          }
        }
        const sprinting = keys.has('shift');

        // HUB FREE MOVEMENT (exact Ecos velocity accel/decel curve)
        if (p.mode === 'hub' && env) {
          const targetSpd = dirLen > 0.01 ? (sprinting ? 9.6 : 6.4) : 0;
          const k = 1 - Math.exp(-rawDt * (dirLen > 0.12 ? 14 : 22));
          moveVx += (_moveDir.x * targetSpd - moveVx) * k;
          moveVz += (_moveDir.z * targetSpd - moveVz) * k;
          const spdNow = Math.hypot(moveVx, moveVz);
          if (spdNow > 0.18) {
            heroPos.x += moveVx * rawDt;
            heroPos.z += moveVz * rawDt;
            resolveArenaCollision(heroPos, 0.55, env.arenaRadius, env.colliders);
            heroYaw = dampAngle(heroYaw, Math.atan2(moveVx, moveVz), 14, rawDt);
            heroMoving = true;
            heroSpeed = spdNow;
          } else {
            moveVx = 0;
            moveVz = 0;
          }
          // Check proximity to NPC stations
          let found: { id: HubStation; label: string; d: number } | null = null;
          for (const st of env.interactiveStations) {
            const wp = st.mesh.parent!.position;
            const d = Math.hypot(heroPos.x - wp.x, heroPos.z - wp.z);
            if (d < 2.8 && (!found || d < found.d)) {
              found = { id: st.id, label: st.label, d };
            }
          }
          nearestHubStation = found?.id ?? null;
          if (found && !hoveredStation) {
            p.onHubStationHover(`${found.label} [E]`);
          } else if (!found && !hoveredStation) {
            p.onHubStationHover(null);
          }
        }

        // COMBAT & TRIAL LOOP
        const inCombat = (p.mode === 'combat' || p.mode === 'trial') && !outcomeEmitted;
        if (inCombat && dt > 0) {
          combatElapsed += dt;
          if (comboTimer > 0) {
            comboTimer -= dt;
            if (comboTimer <= 0) comboCount = 0;
          }
          if (attackCooldown > 0) attackCooldown = Math.max(0, attackCooldown - dt);
          if (dodgeCooldown > 0) dodgeCooldown = Math.max(0, dodgeCooldown - dt);
          if (blockCooldown > 0) blockCooldown = Math.max(0, blockCooldown - dt);
          if (dodgeInvuln > 0) dodgeInvuln = Math.max(0, dodgeInvuln - dt);
          if (blockActive > 0) blockActive = Math.max(0, blockActive - dt);

          Object.keys(skillCooldowns).forEach((k) => {
            if (skillCooldowns[k] > 0) skillCooldowns[k] = Math.max(0, skillCooldowns[k] - dt);
          });

          // Passive regen
          playerMana = Math.min(playerMaxMana, playerMana + (10 + p.heroStats.mag * 0.03) * dt);
          playerHp = Math.min(
            playerMaxHp,
            playerHp + (p.heroStats.regen + (hasStatus(playerStatuses, 'regeneracao') ? 28 : 0)) * dt,
          );

          // Tick DoTs
          const tickList = (list: ActiveStatusInstance[], isBoss: boolean) => {
            for (let i = list.length - 1; i >= 0; i--) {
              const s = list[i];
              s.remaining -= dt;
              if (isBoss && (s.id === 'sangramento' || s.id === 'queimadura' || s.id === 'envenenamento')) {
                const dps =
                  (s.id === 'sangramento'
                    ? p.heroStats.atk * 0.24 * (1 + p.heroStats.bleedDmg / 100)
                    : p.heroStats.mag * 0.22 * (1 + p.heroStats.elemDmg / 100)) *
                  s.stacks *
                  s.power;
                const d = dps * dt;
                bossHp = Math.max(0, bossHp - d);
                if (p.mode === 'trial') {
                  trialTotalDamage += d;
                  bossHp = bossMaxHp;
                }
              }
              if (s.remaining <= 0) list.splice(i, 1);
            }
          };
          tickList(playerStatuses, false);
          if (!bossDefeatedAwaitingGate) {
            tickList(bossStatuses, true);
            if (p.mode === 'combat' && bossHp <= 0 && !outcomeEmitted) {
              openNorthGateAfterVictory();
            }
          }

          // Dodge roll impulse OR Ecos velocity-smoothed movement
          if (dodgeTimer > 0) {
            dodgeTimer -= dt;
            heroPos.x += dodgeDir.x * 13.5 * dt;
            heroPos.z += dodgeDir.z * 13.5 * dt;
            heroMoving = true;
            heroSpeed = 12;
          } else if (dirLen > 0.01 || Math.hypot(moveVx, moveVz) > 0.18) {
            const baseSpd = 6.2 + (p.heroStats.spd - 100) * 0.025;
            const targetSpd = dirLen > 0.01 ? (sprinting ? baseSpd * 1.48 : baseSpd) : 0;
            const k = 1 - Math.exp(-dt * (dirLen > 0.12 ? 14 : 22));
            moveVx += (_moveDir.x * targetSpd - moveVx) * k;
            moveVz += (_moveDir.z * targetSpd - moveVz) * k;
            const spdNow = Math.hypot(moveVx, moveVz);
            if (spdNow > 0.18) {
              heroPos.x += moveVx * dt;
              heroPos.z += moveVz * dt;
              const targetYaw = camCtrl.isLockedOn()
                ? faceTarget(heroPos, bossPos)
                : Math.atan2(moveVx, moveVz);
              heroYaw = dampAngle(heroYaw, targetYaw, 15, dt);
              heroMoving = true;
              heroSpeed = spdNow;
            } else {
              moveVx = 0;
              moveVz = 0;
            }
          } else if (camCtrl.isLockedOn() && !p.settings.autoCombat) {
            heroYaw = dampAngle(heroYaw, faceTarget(heroPos, bossPos), 10, dt);
          } else if (p.settings.autoCombat && bossDefeatedAwaitingGate && env) {
            const gateTarget = new THREE.Vector3(0, heroPos.y, -(env.arenaRadius + 3.2));
            const yaw = faceTarget(heroPos, gateTarget);
            heroPos.x += Math.sin(yaw) * 6.4 * dt;
            heroPos.z += Math.cos(yaw) * 6.4 * dt;
            heroYaw = dampAngle(heroYaw, yaw, 12, dt);
            heroMoving = true;
            heroSpeed = 6.4;
          } else if (p.settings.autoCombat && !bossDefeatedAwaitingGate) {
            const dist = heroPos.distanceTo(bossPos);
            const desiredDist = p.heroId === 'arcano' ? 6.0 : 2.6;
            if (dist > desiredDist + 0.4) {
              const yaw = faceTarget(heroPos, bossPos);
              heroPos.x += Math.sin(yaw) * 5.2 * dt;
              heroPos.z += Math.cos(yaw) * 5.2 * dt;
              heroYaw = yaw;
              heroMoving = true;
              heroSpeed = 5.2;
            } else {
              heroYaw = faceTarget(heroPos, bossPos);
            }
            autoAttackTimer -= dt;
            if (autoAttackTimer <= 0) {
              autoAttackTimer = 0.72;
              const heroDef = HERO_CLASSES[p.heroId];
              const sk = heroDef.skills.find(
                (s) => (skillCooldowns[s.id] ?? 0) <= 0 && playerMana >= s.manaCost,
              );
              if (sk) executeSkill(sk.key);
              else executeBasicAttack();
            }
          }

          // Solid collision against stone curb, columns, and braziers — opens wide north stair corridor after boss falls!
          if (env) {
            resolveArenaCollision(heroPos, 0.58, env.arenaRadius, env.colliders, bossDefeatedAwaitingGate);
            if (bossDefeatedAwaitingGate) {
              const targetY = getNorthStairHeight(heroPos.x, heroPos.z, env.arenaRadius);
              heroPos.y += (targetY - heroPos.y) * Math.min(1, rawDt * 18);
              if (Math.abs(heroPos.x) < 3.6 && heroPos.z <= -(env.arenaRadius + 2.4) && !outcomeEmitted) {
                outcomeEmitted = true;
                audioEngine.playUiClick();
                camCtrl.setMode('victory');
                showBanner('PORTÃO ATRAVESSADO!', 'Preparando próxima arena...');
                p.onBossDefeated({ elapsed: combatElapsed, maxHit: maxHitDone, combos: comboCount });
              }
            }
          }

        // Souls-like Boss AI: pauses cleanly after boss falls so player walks freely into the open sanctuary gate
          if (p.mode === 'combat' && !bossDefeatedAwaitingGate && !hasStatus(bossStatuses, 'atordoamento')) {
            const slowMod = hasStatus(bossStatuses, 'congelamento')
              ? 0.58
              : hasStatus(bossStatuses, 'paralisia')
                ? 0.75
                : 1;
            bossDt=dt*slowMod;
            if (bossCasting) {
              bossCasting.remaining -= dt * slowMod;
              if (bossCasting.remaining <= 0) bossCasting = null;
            }
            const res = bossAI.update(dt, p.boss, bossPos, heroPos, bossPhase, slowMod, {
              playAnim: (kind, ts) => bossRig?.playOneShot(kind, ts),
              spawnTelegraph,
              spawnSlash,
              spawnBurst,
              addShake: (amt) => camCtrl.addShake(amt),
              showBanner,
              setCasting: (info) => {
                bossCasting = info;
              },
              getElementHex: (el) => ELEMENTS[el]?.hex ?? 0xef4444,
            });
            if (env) {
              resolveArenaCollision(bossPos, 1.15, env.arenaRadius, env.colliders);
            }
            bossYaw = dampAngle(bossYaw, res.yaw, 14, dt);
            bossMoving = res.moving;
            bossSpeed = res.speed;
            bossPose = res.pose;
            bossStrafeDir = res.strafeDir;
          }

          if (hasStatus(bossStatuses, 'atordoamento') || bossDefeatedAwaitingGate) bossDt = 0;
          // Update Ground Telegraph Warning Zones
          for (let i = telegraphs.length - 1; i >= 0; i--) {
            const t = telegraphs[i];
            t.remaining -= bossDt;
            const prog = Math.min(1, 1 - t.remaining / Math.max(0.05, t.duration));
            t.fillMesh.scale.setScalar(0.08 + prog * 0.92);
            if (t.remaining <= 0) {
              const hitDist = Math.hypot(heroPos.x - t.x, heroPos.z - t.z);
              spawnBurst(new THREE.Vector3(t.x, 0, t.z), ELEMENTS[t.element].hex, 18, 5.5);
              spawnShockwave(new THREE.Vector3(t.x, 0, t.z), Math.max(2.6, t.radius * 1.15), 0x8a7e70);
              if (hitDist <= t.radius + 0.35) {
                dealDamageToPlayer(t.damage, t.element, t.status);
              } else {
                pushFloat(heroPos, 'EVADIU!', '#5eead4', { scale: 0.9, yOffset: 2.3 });
              }
              scene.remove(t.group);
              telegraphs.splice(i, 1);
            }
          }

          // Update Arcane Projectiles
          for (let i = projectiles.length - 1; i >= 0; i--) {
            const pr = projectiles[i];
            pr.life -= dt;
            pr.mesh.position.addScaledVector(pr.vel, dt);
            pr.mesh.rotation.y += dt * 9;
            const d = Math.hypot(pr.mesh.position.x - bossPos.x, pr.mesh.position.z - bossPos.z);
            if (d < 2.25) {
              dealDamageToBoss(pr.power, pr.element, { usesMagic: pr.usesMagic });
              scene.remove(pr.mesh);
              projectiles.splice(i, 1);
            } else if (pr.life <= 0) {
              scene.remove(pr.mesh);
              projectiles.splice(i, 1);
            }
          }

          // Trial 60s timer
          if (p.mode === 'trial') {
            trialRemaining = Math.max(0, trialRemaining - rawDt);
            if (trialRemaining <= 0 && !outcomeEmitted) {
              outcomeEmitted = true;
              audioEngine.playVictory();
              p.onTrialFinished({
                totalDamage: Math.round(trialTotalDamage),
                avgDps: Math.round(trialTotalDamage / 60),
                maxCrit: trialMaxCrit,
                attackSpeed: Number((trialAttacks / 60).toFixed(2)),
                combos: trialCombos,
              });
            }
          }
        }

        // Update real GLTF actors & animations
        if (heroRig) {
          heroRig.root.position.copy(heroPos);
          heroRig.root.rotation.y = heroYaw;
          heroRig.update(rawDt, { moving: heroMoving, speed: heroSpeed, flash: heroFlash, elapsed });
        }
        if (bossRig) {
          bossRig.root.position.copy(bossPos);
          bossRig.root.rotation.y = bossYaw;
          bossRig.auraRing.position.y = 0.05 - bossPos.y;
          bossRig.root.userData.phase = bossPhase;
          bossRig.update(bossHp<=0?rawDt:bossDt, {
            moving: bossMoving,
            speed: bossSpeed,
            flash: bossFlash,
            elapsed,
            bossPose,
            strafeDir: bossStrafeDir,
          });
        }
        if (dummyActor) {
          dummyActor.root.position.copy(bossPos);
          dummyActor.body.rotation.y = Math.sin(elapsed * 0.5) * 0.1;
        }

        if (env) {
          env.update(rawDt, elapsed);
          env.interactiveStations.forEach((st, i) => {
            const active = st.id === hoveredStation || st.id === nearestHubStation;
            st.ring.scale.setScalar(active ? 1.32 : 1 + Math.sin(elapsed * 2 + i) * 0.05);
            (st.ring.material as THREE.MeshBasicMaterial).opacity = active ? 0.95 : 0.45;
          });
        }

        // Grounded footstep dust puffs under brisk movement
        heroDustTimer -= rawDt;
        if (heroMoving && heroSpeed > 3.6 && heroDustTimer <= 0) {
          heroDustTimer = dodgeTimer > 0 ? 0.05 : 0.16;
          spawnFootDust(heroPos, dodgeTimer > 0 ? 0.8 : 0.52);
        }
        bossDustTimer -= rawDt;
        if (bossMoving && bossSpeed > 2.2 && bossDustTimer <= 0) {
          bossDustTimer = 0.24;
          spawnFootDust(bossPos, 0.88);
        }
        lootGroup.children.forEach((g: THREE.Object3D, i: number) => {
          g.rotation.y += rawDt * 1.1;
          if (g.children[1]) g.children[1].position.y = 0.65 + Math.sin(elapsed * 3 + i) * 0.08;
        });

        // Particles & Slashes
        for (let i = bursts.length - 1; i >= 0; i--) {
          const b = bursts[i];
          b.life -= rawDt;
          b.vel.y -= 9.5 * rawDt;
          b.mesh.position.addScaledVector(b.vel, rawDt);
          b.mesh.scale.setScalar(Math.max(0.01, b.life / b.maxLife));
          (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.life / b.maxLife);
          if (b.life <= 0) {
            scene.remove(b.mesh);
            (b.mesh.material as THREE.Material).dispose();
            bursts.splice(i, 1);
          }
        }
        for (let i = slashes.length - 1; i >= 0; i--) {
          const s = slashes[i];
          s.life -= rawDt;
          s.mesh.rotation.z += s.rotSpeed * rawDt;
          (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life / s.maxLife);
          if (s.life <= 0) {
            scene.remove(s.mesh);
            (s.mesh.material as THREE.Material).dispose();
            slashes.splice(i, 1);
          }
        }
        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const sw = shockwaves[i];
          sw.life -= rawDt;
          const t = 1 - Math.max(0, sw.life / sw.maxLife);
          const rad = 0.35 + (1 - Math.pow(1 - t, 2.4)) * sw.maxRadius;
          sw.mesh.scale.setScalar(rad);
          (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.56);
          if (sw.life <= 0) {
            scene.remove(sw.mesh);
            (sw.mesh.material as THREE.Material).dispose();
            shockwaves.splice(i, 1);
          }
        }
        for (let i = footDusts.length - 1; i >= 0; i--) {
          const fd = footDusts[i];
          fd.life -= rawDt;
          const t = 1 - Math.max(0, fd.life / fd.maxLife);
          fd.sprite.position.addScaledVector(fd.vel, rawDt);
          fd.vel.multiplyScalar(1 - rawDt * 2.2);
          const sc = fd.startScale * (1 + t * 1.45);
          fd.sprite.scale.set(sc, sc, 1);
          fd.sprite.material.opacity = Math.max(0, (1 - t) * 0.36);
          if (fd.life <= 0) {
            scene.remove(fd.sprite);
            fd.sprite.material.dispose();
            footDusts.splice(i, 1);
          }
        }
        for (let i = stoneDebris.length - 1; i >= 0; i--) {
          const sd = stoneDebris[i];
          sd.life -= rawDt;
          sd.vel.y -= 14.5 * rawDt;
          sd.mesh.position.addScaledVector(sd.vel, rawDt);
          sd.mesh.rotation.x += sd.rotVel.x * rawDt;
          sd.mesh.rotation.y += sd.rotVel.y * rawDt;
          sd.mesh.rotation.z += sd.rotVel.z * rawDt;
          if (sd.mesh.position.y < 0.05) {
            sd.mesh.position.y = 0.05;
            sd.vel.y = Math.abs(sd.vel.y) * 0.34;
            sd.vel.x *= 0.62;
            sd.vel.z *= 0.62;
            sd.rotVel.multiplyScalar(0.55);
          }
          if (sd.life <= 0.35) {
            sd.mesh.scale.multiplyScalar(Math.max(0.01, 1 - rawDt * 3.5));
          }
          if (sd.life <= 0) {
            scene.remove(sd.mesh);
            stoneDebris.splice(i, 1);
          }
        }
        for (let i = craterDecals.length - 1; i >= 0; i--) {
          const cd = craterDecals[i];
          cd.life -= rawDt;
          if (cd.life < 4.5) {
            (cd.mesh.material as THREE.MeshStandardMaterial).opacity = Math.max(0, (cd.life / 4.5) * 0.72);
          }
          if (cd.life <= 0) {
            scene.remove(cd.mesh);
            (cd.mesh.material as THREE.Material).dispose();
            craterDecals.splice(i, 1);
          }
        }

        _vec3B.copy(p.mode === 'lobby' || p.mode === 'hub' ? heroPos : bossPos);
        camCtrl.update(camera, rawDt, elapsed, heroPos, _vec3B, p.settings);
        renderer.render(scene, camera);

        if (now - lastSnapTime > 60) {
          lastSnapTime = now;
          p.onSnapshot({
            playerHp,
            playerMaxHp,
            playerMana,
            playerMaxMana,
            playerShield,
            playerStatuses: [...playerStatuses],
            bossHp,
            bossMaxHp,
            bossPhase,
            bossTotalPhases,
            bossStatuses: [...bossStatuses],
            bossCasting: bossCasting
              ? {
                  name: bossCasting.name,
                  progress: 1 - bossCasting.remaining / Math.max(0.1, bossCasting.duration),
                  interruptible: true,
                  element: bossCasting.element,
                }
              : null,
            skillCooldowns: { ...skillCooldowns },
            skillMaxCooldowns: { ...skillMaxCooldowns },
            dodgeCooldown,
            blockCooldown,
            comboCount,
            comboTimer,
            runLevel: p.runLevel,
            runXp: p.runXp,
            runXpNext: p.runXpNext,
            elapsed: combatElapsed,
            bannerText,
            bannerSub,
            floatingTexts: [...floatingTexts],
            fps: currentFps,
            cameraLocked: camCtrl.isLockedOn(),
            trialActive: p.mode === 'trial',
            trialRemaining,
            trialTotalDamage: Math.round(trialTotalDamage),
            trialDps: Math.round(trialTotalDamage / Math.max(1, 60 - trialRemaining)),
            trialMaxCrit,
            trialAttacks,
            trialCombos,
          });
        }

        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      }

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        window.removeEventListener('resize', onResize);
        document.removeEventListener('mouseleave', onMouseLeaveDoc);
        document.removeEventListener('pointerlockchange', onPointerLockChange);
        renderer.domElement.removeEventListener('mousedown', onMouseDown);
        renderer.domElement.removeEventListener('wheel', onWheel);
        renderer.domElement.removeEventListener('contextmenu', onContextMenu);
        heroRig?.dispose();
        bossRig?.dispose();
        burstGeo.dispose();
        slashGeo.dispose();
        projGeo.dispose();
        shockwaveGeo.dispose();
        craterGeo.dispose();
        debrisGeo.dispose();
        debrisMat.dispose();
        smokePuffTex.dispose();
        craterTex.dispose();
        clearCraters();
        stoneDebris.forEach((sd) => scene.remove(sd.mesh));
        shockwaves.forEach((sw) => {
          scene.remove(sw.mesh);
          (sw.mesh.material as THREE.Material).dispose();
        });
        footDusts.forEach((fd) => {
          scene.remove(fd.sprite);
          fd.sprite.material.dispose();
        });
        envTex.dispose();
        if (env) {
          env.markDisposed();
          env.disposables.forEach((d) => d.dispose());
        }
        renderer.dispose();
      };
    }, []);

    return (
      <div className="w-full h-full relative overflow-hidden">
        <div ref={mountRef} className="w-full h-full relative" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(12,10,9,0.38)_100%)]" />
      </div>
    );
  },
);
GameViewport.displayName = 'GameViewport';

