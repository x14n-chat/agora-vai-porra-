import * as THREE from 'three';
import { createPlanicie } from './planicie.js';
import { BOSS_SITE } from './earth-layout.js';
import { GROUND_Y } from './terrain.js';

export const CHECKPOINT = { x: 0, z: 0 };
export const ENEMY_SPAWNS = [];

export function createTerrestrialWorld(scene, opts = null) {
  const world = {
    half: Infinity,
    area: 'ground',
    ground: {
      minX: -Infinity,
      maxX: Infinity,
      minZ: -Infinity,
      maxZ: Infinity,
      heightAt: () => GROUND_Y,
      waterAt: () => null,
      blocked: () => false
    },
    groundCircles: [],
    groundBoxes: [],
    groundEllipses: []
  };
  const core = createPlanicie(scene, world, opts);

  const bossCore = BOSS_SITE;
  const bossPedestalsPos = [
    { x: bossCore.x - 7, z: bossCore.z + 3 },
    { x: bossCore.x + 7, z: bossCore.z + 3 },
    { x: bossCore.x, z: bossCore.z - 7 }
  ];
  world.bossCore = bossCore;
  world.bossPedestalsPos = bossPedestalsPos;

  const bossRoot = new THREE.Group();
  bossRoot.position.y = GROUND_Y;
  scene.add(bossRoot);

  return {
    world,
    root: core.root,
    bossRoot,
    bossCore,
    bossPedestalsPos,
    interactables: [],
    groundZoneAt: () => 'vale',
    loadAround() {},
    updateVisibility() {},
    spawnGround: { x: 0, z: 0, facing: 0 },
    setEcho() {},
    isAmberStabilized: () => false,
    stabilizeAmber() {},
    setSymbolActive() {},
    resetSymbols() {},
    solvePuzzle() {},
    setBossPhase() {},
    setBossPedestal() {},
    defeatBoss() {},
    restore() {},
    setNight(v) { core.setNight?.(v); },
    setTint(hex) { core.setTint?.(hex); },
    setValley(valleyId) { return core.setValley?.(valleyId); },
    attachCombat() {},
    resetCivilization() {},
    setPerf(opts) { core.setPerf?.(opts); },
    setDebugVisible(opts) { core.setDebugVisible?.(opts); },
    update(dt, viewerPos = null) { core.update(dt, viewerPos); }
  };
}

export function facingTowardVillage() {
  return 0;
}
