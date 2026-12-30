import {
  DpsRecord,
  EquipSlot,
  GameSettings,
  HeroId,
  PermanentSave,
  RunState,
  StatBlock,
} from './types';
import { HERO_CLASSES } from './data/heroes';
import {
  ITEM_SETS,
  generateEquipment,
  generateGem,
  getEffectiveItemStats,
  getStartingLoadout,
} from './data/items';
import { computeConstellationBonuses } from './data/constellation';

const SAVE_KEY = 'trono_de_cinzas_save_v2';

export const DEFAULT_SETTINGS: GameSettings = {
  cameraShake: 0.75,
  autoCamera: true,
  reduceCinematic: false,
  musicVolume: 0.45,
  sfxVolume: 0.72,
  graphicsQuality: 'balanced',
  combatSpeed: 1,
  autoCombat: false,
  modelChoice: 'ranger',
};

export function createInitialSave(): PermanentSave {
  const merchantStock = [
    generateEquipment(1, { rarity: 'incomum' }),
    generateEquipment(3, { rarity: 'raro' }),
    generateEquipment(5, { rarity: 'raro' }),
    generateEquipment(8, { rarity: 'epico' }),
    generateEquipment(10, { rarity: 'lendario' }),
  ];

  const seedLeaderboard: DpsRecord[] = [
    {
      id: 'seed_1',
      heroId: 'assassino',
      date: '2026-12-01',
      season: 'Temporada I',
      totalDamage: 384200,
      avgDps: 6403,
      maxCrit: 14280,
      attackSpeed: 2.3,
      combos: 94,
      weaponName: 'Presa do Véu do Eclipse',
      nodesUnlocked: 42,
    },
    {
      id: 'seed_2',
      heroId: 'espadachim',
      date: '2026-12-04',
      season: 'Temporada I',
      totalDamage: 312900,
      avgDps: 5215,
      maxCrit: 18940,
      attackSpeed: 1.5,
      combos: 61,
      weaponName: 'Montante de Cinza',
      nodesUnlocked: 38,
    },
    {
      id: 'seed_3',
      heroId: 'arcano',
      date: '2026-12-07',
      season: 'Temporada I',
      totalDamage: 356400,
      avgDps: 5940,
      maxCrit: 21500,
      attackSpeed: 1.6,
      combos: 58,
      weaponName: 'Cajado Astral da Tempestade',
      nodesUnlocked: 45,
    },
  ];

  return {
    version: 1,
    selectedHero: 'espadachim',
    gold: 420,
    shards: 28,
    essences: 14,
    potions: 5,
    manaPotions: 3,
    skillPoints: 12,
    totalSkillPointsEarned: 12,
    unlockedNodes: [],
    highestBoss: 0,
    totalRuns: 0,
    totalKills: 0,
    unlockedTrialRanked: false,
    equippedByHero: {
      espadachim: getStartingLoadout('espadachim'),
      assassino: getStartingLoadout('assassino'),
      arcano: getStartingLoadout('arcano'),
    },
    inventory: [
      generateEquipment(2, { slot: 'anel', rarity: 'raro' }),
      generateEquipment(3, { slot: 'amuleto', rarity: 'incomum' }),
      generateEquipment(4, { slot: 'reliquia', rarity: 'epico' }),
    ],
    stash: [generateEquipment(1, { slot: 'capacete', rarity: 'raro' })],
    gems: [generateGem(1), generateGem(5)],
    leaderboard: seedLeaderboard,
    merchantStock,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadSave(): PermanentSave {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialSave();
    const parsed = JSON.parse(raw) as Partial<PermanentSave>;
    const base = createInitialSave();
    return {
      ...base,
      ...parsed,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      equippedByHero: {
        espadachim: parsed.equippedByHero?.espadachim ?? base.equippedByHero.espadachim,
        assassino: parsed.equippedByHero?.assassino ?? base.equippedByHero.assassino,
        arcano: parsed.equippedByHero?.arcano ?? base.equippedByHero.arcano,
      },
    };
  } catch {
    return createInitialSave();
  }
}

export function persistSave(save: PermanentSave): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage quota errors
  }
}

export function resetAllSave(): PermanentSave {
  const fresh = createInitialSave();
  persistSave(fresh);
  return fresh;
}

export function createNewRun(heroId: HeroId): RunState {
  return {
    active: true,
    heroId,
    arenaNumber: 1,
    level: 1,
    xp: 0,
    xpNext: 120,
    boons: [],
    tempGold: 0,
    tempDefeated: 0,
    startTime: Date.now(),
    bestDamageInRun: 0,
  };
}

/** Computes complete character stat sheet combining class base, run level/boons, equipment, sets, and constellation tree. */
export function computeHeroStats(
  save: PermanentSave,
  heroId: HeroId,
  run?: RunState | null,
): { stats: StatBlock; activeSets: Array<{ name: string; count: number; bonus2: boolean; bonus4: boolean }> } {
  const hero = HERO_CLASSES[heroId];
  const stats: StatBlock = { ...hero.baseStats };

  // Level scaling inside current roguelike run
  const runLevel = run?.level ?? 1;
  stats.hp += (runLevel - 1) * 115;
  stats.mana += (runLevel - 1) * 18;
  stats.atk += (runLevel - 1) * 14;
  stats.mag += (runLevel - 1) * 14;
  stats.def += (runLevel - 1) * 5;

  // Equipped gear + set counters
  const equipped = save.equippedByHero[heroId] ?? {};
  const setCounts: Record<string, number> = {};
  for (const slot of Object.keys(equipped) as EquipSlot[]) {
    const item = equipped[slot];
    if (!item) continue;
    if (item.setId) setCounts[item.setId] = (setCounts[item.setId] ?? 0) + 1;
    const itemStats = getEffectiveItemStats(item);
    for (const [k, v] of Object.entries(itemStats) as Array<[keyof StatBlock, number]>) {
      stats[k] += v;
    }
  }

  const activeSets: Array<{ name: string; count: number; bonus2: boolean; bonus4: boolean }> = [];
  for (const setDef of ITEM_SETS) {
    const count = setCounts[setDef.id] ?? 0;
    if (count > 0) {
      const b2 = count >= 2;
      const b4 = count >= 4;
      if (b2) {
        for (const [k, v] of Object.entries(setDef.bonus2) as Array<[keyof StatBlock, number]>) {
          stats[k] += v;
        }
      }
      if (b4) {
        for (const [k, v] of Object.entries(setDef.bonus4) as Array<[keyof StatBlock, number]>) {
          stats[k] += v;
        }
      }
      activeSets.push({ name: setDef.name, count, bonus2: b2, bonus4: b4 });
    }
  }

  // Constellation tree bonuses
  const cBonus = computeConstellationBonuses(save.unlockedNodes);
  for (const [k, v] of Object.entries(cBonus) as Array<[keyof StatBlock, number]>) {
    stats[k] += v;
  }

  // Run boons (temporary roguelike upgrades)
  if (run?.boons) {
    for (const boon of run.boons) {
      if (boon.stat && boon.value) stats[boon.stat] += boon.value;
    }
  }

  // Sensible caps
  stats.critChance = Math.min(95, stats.critChance);
  stats.cdr = Math.min(60, stats.cdr);
  stats.dodgeChance = Math.min(60, stats.dodgeChance);
  stats.blockChance = Math.min(60, stats.blockChance);
  stats.armorPen = Math.min(85, stats.armorPen);
  stats.hp = Math.round(stats.hp);
  stats.mana = Math.round(stats.mana);
  stats.atk = Math.round(stats.atk);
  stats.mag = Math.round(stats.mag);
  stats.def = Math.round(stats.def);

  return { stats, activeSets };
}
