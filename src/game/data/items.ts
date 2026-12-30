import {
  ElementId,
  EquipSlot,
  EquipmentItem,
  GemItem,
  HeroId,
  RarityId,
  StatBlock,
  WeaponType,
} from '../types';
import { ELEMENT_LIST } from './elements';

export interface RarityDef {
  id: RarityId;
  name: string;
  color: string;
  hex: number;
  multiplier: number;
  affixCount: number;
  sellMult: number;
}

export const RARITIES: Record<RarityId, RarityDef> = {
  comum: { id: 'comum', name: 'Comum', color: '#a8a29e', hex: 0xa8a29e, multiplier: 1.0, affixCount: 0, sellMult: 1 },
  incomum: { id: 'incomum', name: 'Incomum', color: '#4ade80', hex: 0x4ade80, multiplier: 1.24, affixCount: 1, sellMult: 1.6 },
  raro: { id: 'raro', name: 'Raro', color: '#60a5fa', hex: 0x60a5fa, multiplier: 1.54, affixCount: 2, sellMult: 2.6 },
  epico: { id: 'epico', name: 'Épico', color: '#c084fc', hex: 0xc084fc, multiplier: 1.92, affixCount: 3, sellMult: 4.5 },
  lendario: { id: 'lendario', name: 'Lendário', color: '#f59e0b', hex: 0xf59e0b, multiplier: 2.42, affixCount: 4, sellMult: 8.5 },
  mitico: { id: 'mitico', name: 'Mítico', color: '#fb7185', hex: 0xfb7185, multiplier: 3.1, affixCount: 5, sellMult: 16 },
  divino: { id: 'divino', name: 'Divino', color: '#fde68a', hex: 0xfde68a, multiplier: 4.0, affixCount: 6, sellMult: 30 },
};

export const RARITY_ORDER: RarityId[] = [
  'comum',
  'incomum',
  'raro',
  'epico',
  'lendario',
  'mitico',
  'divino',
];

export const EQUIP_SLOTS: Array<{ id: EquipSlot; label: string }> = [
  { id: 'arma', label: 'Arma' },
  { id: 'armadura', label: 'Armadura' },
  { id: 'capacete', label: 'Capacete' },
  { id: 'luvas', label: 'Luvas' },
  { id: 'botas', label: 'Botas' },
  { id: 'anel', label: 'Anel' },
  { id: 'amuleto', label: 'Amuleto' },
  { id: 'reliquia', label: 'Relíquia' },
];

export const STAT_LABELS: Record<keyof StatBlock, string> = {
  hp: 'Vida',
  mana: 'Mana',
  atk: 'Ataque',
  mag: 'Magia',
  def: 'Defesa',
  spd: 'Velocidade',
  critChance: 'Chance Crít.',
  critDmg: 'Dano Crít.',
  lifesteal: 'Roubo de Vida',
  regen: 'Regeneração',
  elemDmg: 'Dano Elem.',
  bleedDmg: 'Sangramento',
  armorPen: 'Pen. Armadura',
  dodgeChance: 'Esquiva',
  blockChance: 'Bloqueio',
  comboPower: 'Poder Combo',
  cdr: 'Red. Recarga',
  shieldPower: 'Escudo',
};

export interface ItemSetDef {
  id: string;
  name: string;
  bonus2Label: string;
  bonus4Label: string;
  bonus2: Partial<StatBlock>;
  bonus4: Partial<StatBlock>;
}

export const ITEM_SETS: ItemSetDef[] = [
  {
    id: 'cinzas',
    name: 'Juramento das Cinzas',
    bonus2Label: '+35 Ataque e +12% Dano Elemental',
    bonus4Label: '+12% Chance Crítica e +40% Dano Crítico',
    bonus2: { atk: 35, elemDmg: 12 },
    bonus4: { critChance: 12, critDmg: 40 },
  },
  {
    id: 'veu',
    name: 'Sudário do Véu',
    bonus2Label: '+20 Velocidade e +25% Sangramento',
    bonus4Label: '+8% Roubo de Vida e +15% Penetração',
    bonus2: { spd: 20, bleedDmg: 25 },
    bonus4: { lifesteal: 8, armorPen: 15 },
  },
  {
    id: 'astral',
    name: 'Ordem Astral',
    bonus2Label: '+42 Magia e +80 Mana',
    bonus4Label: '+14% Red. Recarga e +25% Dano Elemental',
    bonus2: { mag: 42, mana: 80 },
    bonus4: { cdr: 14, elemDmg: 25 },
  },
  {
    id: 'bastiao',
    name: 'Bastião Imortal',
    bonus2Label: '+380 Vida e +28 Defesa',
    bonus4Label: '+18% Bloqueio e +20 Regeneração',
    bonus2: { hp: 380, def: 28 },
    bonus4: { blockChance: 18, regen: 20 },
  },
];

const WEAPON_NAMES: Record<WeaponType, string[]> = {
  espada: ['Montante', 'Lâmina Longa', 'Espada Bastarda', 'Alabarda de Aço', 'Sabre de Cinza'],
  adaga: ['Adaga Gêmea', 'Presa do Véu', 'Estilete Sombrio', 'Katar de Obsidiana', 'Lâmina Curva'],
  machado: ['Machado de Guerra', 'Cutelo de Ferro', 'Bipene Ruinosa', 'Foice de Brasa'],
  cajado: ['Cajado Astral', 'Cetro Rúnico', 'Báculo da Tempestade', 'Orbe de Obsidiana'],
};

const SLOT_NAMES: Record<Exclude<EquipSlot, 'arma'>, string[]> = {
  armadura: ['Couraça', 'Peitoral de Placas', 'Manto Rúnico', 'Brigandina'],
  capacete: ['Elmo', 'Coroa Quebrada', 'Capuz do Véu', 'Tiara Estelar'],
  botas: ['Grevas', 'Botas de Guerra', 'Sapatilhas Sombrias', 'Escarpes'],
  luvas: ['Manoplas', 'Luvas de Couro', 'Braçadeiras Rúnicas', 'Garras'],
  anel: ['Anel', 'Sinete', 'Aliança Eterna', 'Círculo de Prata'],
  amuleto: ['Amuleto', 'Talismã', 'Colar de Osso', 'Medalhão Solar'],
  reliquia: ['Relíquia', 'Fragmento de Trono', 'Ídolo Quebrado', 'Cálice Sagrado'],
};

const EPITHETS = [
  'da Aurora',
  'de Cinza',
  'do Eclipse',
  'da Tempestade',
  'do Abismo',
  'da Ruína',
  'de Obsidiana',
  'do Juízo',
  'de Sangue',
  'do Crepúsculo',
];

const AFFIX_POOL: Array<{ label: string; stat: keyof StatBlock; base: number; scale: number }> = [
  { label: 'Fúria', stat: 'atk', base: 8, scale: 2.2 },
  { label: 'Arcanismo', stat: 'mag', base: 10, scale: 2.6 },
  { label: 'Vitalidade', stat: 'hp', base: 45, scale: 14 },
  { label: 'Bastião', stat: 'def', base: 6, scale: 1.5 },
  { label: 'Precisão', stat: 'critChance', base: 2, scale: 0.25 },
  { label: 'Brutalidade', stat: 'critDmg', base: 8, scale: 1.1 },
  { label: 'Rapidez', stat: 'spd', base: 4, scale: 0.5 },
  { label: 'Vampirismo', stat: 'lifesteal', base: 1.5, scale: 0.16 },
  { label: 'Resonância', stat: 'elemDmg', base: 5, scale: 0.6 },
  { label: 'Hemorragia', stat: 'bleedDmg', base: 6, scale: 0.7 },
  { label: 'Perfuração', stat: 'armorPen', base: 3, scale: 0.35 },
  { label: 'Fluxo', stat: 'cdr', base: 2, scale: 0.18 },
  { label: 'Regeneração', stat: 'regen', base: 3, scale: 0.6 },
  { label: 'Cadência', stat: 'comboPower', base: 5, scale: 0.65 },
  { label: 'Égide', stat: 'shieldPower', base: 6, scale: 0.7 },
];

let uidCounter = 1;
export function nextItemId(prefix = 'item'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

export function rollRarity(arenaNumber: number, guaranteedMin?: RarityId): RarityId {
  const minIdx = guaranteedMin ? RARITY_ORDER.indexOf(guaranteedMin) : 0;
  const roll = Math.random() * 100 + Math.min(48, arenaNumber * 0.52);
  let idx = 0;
  if (roll > 134) idx = 6; // divino
  else if (roll > 116) idx = 5; // mitico
  else if (roll > 98) idx = 4; // lendario
  else if (roll > 78) idx = 3; // epico
  else if (roll > 56) idx = 2; // raro
  else if (roll > 32) idx = 1; // incomum
  return RARITY_ORDER[Math.max(minIdx, idx)];
}

export function generateEquipment(
  level: number,
  options?: {
    slot?: EquipSlot;
    weaponType?: WeaponType;
    rarity?: RarityId;
    heroHint?: HeroId;
    minRarity?: RarityId;
  },
): EquipmentItem {
  const rarity = options?.rarity ?? rollRarity(level, options?.minRarity);
  const rDef = RARITIES[rarity];
  const slot: EquipSlot =
    options?.slot ?? EQUIP_SLOTS[Math.floor(Math.random() * EQUIP_SLOTS.length)].id;

  let weaponType: WeaponType | undefined;
  let baseName: string;
  if (slot === 'arma') {
    const types: WeaponType[] = ['espada', 'adaga', 'machado', 'cajado'];
    weaponType =
      options?.weaponType ??
      (options?.heroHint === 'espadachim' && Math.random() < 0.6
        ? 'espada'
        : options?.heroHint === 'assassino' && Math.random() < 0.6
          ? 'adaga'
          : options?.heroHint === 'arcano' && Math.random() < 0.6
            ? 'cajado'
            : types[Math.floor(Math.random() * types.length)]);
    const list = WEAPON_NAMES[weaponType];
    baseName = list[Math.floor(Math.random() * list.length)];
  } else {
    const list = SLOT_NAMES[slot];
    baseName = list[Math.floor(Math.random() * list.length)];
  }

  const epithet = EPITHETS[Math.floor(Math.random() * EPITHETS.length)];
  const element: ElementId = ELEMENT_LIST[Math.floor(Math.random() * ELEMENT_LIST.length)].id;
  const lvScale = 1 + (level - 1) * 0.14;
  const mult = rDef.multiplier * lvScale;

  const stats: Partial<StatBlock> = {};
  if (slot === 'arma') {
    if (weaponType === 'cajado') {
      stats.mag = Math.round(28 * mult);
      stats.atk = Math.round(9 * mult);
      stats.elemDmg = Math.round(6 * rDef.multiplier);
    } else if (weaponType === 'adaga') {
      stats.atk = Math.round(24 * mult);
      stats.critChance = Math.round(4 + rDef.affixCount * 1.4);
      stats.spd = Math.round(8 * rDef.multiplier);
    } else if (weaponType === 'machado') {
      stats.atk = Math.round(33 * mult);
      stats.critDmg = Math.round(14 * rDef.multiplier);
      stats.armorPen = Math.round(6 * rDef.multiplier);
    } else {
      stats.atk = Math.round(28 * mult);
      stats.def = Math.round(6 * mult);
      stats.comboPower = Math.round(6 * rDef.multiplier);
    }
  } else if (slot === 'armadura') {
    stats.hp = Math.round(135 * mult);
    stats.def = Math.round(16 * mult);
  } else if (slot === 'capacete') {
    stats.hp = Math.round(85 * mult);
    stats.def = Math.round(10 * mult);
    stats.mana = Math.round(25 * mult);
  } else if (slot === 'botas') {
    stats.spd = Math.round(8 * rDef.multiplier);
    stats.dodgeChance = Math.round(2.5 * rDef.multiplier);
    stats.def = Math.round(6 * mult);
  } else if (slot === 'luvas') {
    stats.atk = Math.round(12 * mult);
    stats.critChance = Math.round(2.2 * rDef.multiplier);
    stats.def = Math.round(6 * mult);
  } else if (slot === 'anel') {
    stats.critDmg = Math.round(12 * rDef.multiplier);
    stats.mag = Math.round(10 * mult);
  } else if (slot === 'amuleto') {
    stats.elemDmg = Math.round(8 * rDef.multiplier);
    stats.mana = Math.round(38 * mult);
    stats.regen = Math.round(3.5 * rDef.multiplier);
  } else if (slot === 'reliquia') {
    stats.atk = Math.round(14 * mult);
    stats.mag = Math.round(14 * mult);
    stats.hp = Math.round(75 * mult);
  }

  const affixes: EquipmentItem['affixes'] = [];
  const used = new Set<string>();
  for (let i = 0; i < rDef.affixCount; i++) {
    const candidate = AFFIX_POOL[Math.floor(Math.random() * AFFIX_POOL.length)];
    if (used.has(candidate.stat)) continue;
    used.add(candidate.stat);
    const val = Math.max(
      1,
      Math.round((candidate.base + level * candidate.scale) * (0.85 + Math.random() * 0.35)),
    );
    affixes.push({ label: candidate.label, stat: candidate.stat, value: val });
  }

  const setId =
    RARITY_ORDER.indexOf(rarity) >= 3 && Math.random() < 0.65
      ? ITEM_SETS[Math.floor(Math.random() * ITEM_SETS.length)].id
      : undefined;

  return {
    id: nextItemId('eq'),
    name: `${baseName} ${epithet}`,
    slot,
    weaponType,
    rarity,
    level,
    upgrade: 0,
    element: slot === 'arma' || slot === 'reliquia' || slot === 'amuleto' ? element : undefined,
    setId,
    stats,
    affixes,
    sellValue: Math.round((18 + level * 9) * rDef.sellMult),
  };
}

export function generateGem(level: number): GemItem {
  const isRune = Math.random() < 0.42;
  const gems: Array<{ name: string; color: string; stat: keyof StatBlock; base: number; elem?: ElementId }> = isRune
    ? [
        { name: 'Runa da Brasa', color: '#f97316', stat: 'elemDmg', base: 8, elem: 'fogo' },
        { name: 'Runa da Ruptura', color: '#ef4444', stat: 'armorPen', base: 6 },
        { name: 'Runa do Tempo', color: '#38bdf8', stat: 'cdr', base: 4 },
        { name: 'Runa do Eclipse', color: '#a78bfa', stat: 'critDmg', base: 14, elem: 'trevas' },
      ]
    : [
        { name: 'Rubi de Sangue', color: '#ef4444', stat: 'atk', base: 14 },
        { name: 'Safira Astral', color: '#60a5fa', stat: 'mag', base: 16 },
        { name: 'Esmeralda Vital', color: '#34d399', stat: 'hp', base: 110 },
        { name: 'Âmbar Solar', color: '#facc15', stat: 'critChance', base: 3.5 },
      ];
  const pick = gems[Math.floor(Math.random() * gems.length)];
  const mult = 1 + Math.floor(level / 12) * 0.35;
  return {
    id: nextItemId(isRune ? 'rune' : 'gem'),
    name: `${pick.name} ${level >= 25 ? 'Maior' : level >= 10 ? 'Polida' : 'Bruta'}`,
    color: pick.color,
    element: pick.elem,
    kind: isRune ? 'runa' : 'gema',
    stat: pick.stat,
    value: Math.max(1, Math.round(pick.base * mult)),
  };
}

export function getStartingLoadout(heroId: HeroId): Partial<Record<EquipSlot, EquipmentItem>> {
  const weaponType: WeaponType =
    heroId === 'espadachim' ? 'espada' : heroId === 'assassino' ? 'adaga' : 'cajado';
  return {
    arma: generateEquipment(1, { slot: 'arma', weaponType, rarity: 'incomum' }),
    armadura: generateEquipment(1, { slot: 'armadura', rarity: 'comum' }),
    botas: generateEquipment(1, { slot: 'botas', rarity: 'comum' }),
  };
}

/** Upgrade bonus scales primary stats by +8% per level (+1 to +15). */
export function getEffectiveItemStats(item: EquipmentItem): Partial<StatBlock> {
  const out: Partial<StatBlock> = {};
  const upMult = 1 + item.upgrade * 0.09;
  for (const [k, v] of Object.entries(item.stats) as Array<[keyof StatBlock, number]>) {
    out[k] = (out[k] ?? 0) + v * upMult;
  }
  for (const aff of item.affixes) {
    out[aff.stat] = (out[aff.stat] ?? 0) + aff.value;
  }
  if (item.enchantment) {
    out[item.enchantment.stat] = (out[item.enchantment.stat] ?? 0) + item.enchantment.value;
  }
  if (item.socket) {
    out[item.socket.stat] = (out[item.socket.stat] ?? 0) + item.socket.value;
  }
  return out;
}

export function getUpgradeCost(item: EquipmentItem): { gold: number; shards: number } {
  const rIdx = RARITY_ORDER.indexOf(item.rarity) + 1;
  return {
    gold: Math.round((45 + item.upgrade * 35) * rIdx),
    shards: Math.round(2 + item.upgrade * 2 + rIdx),
  };
}

export function getItemPowerScore(item: EquipmentItem): number {
  const s = getEffectiveItemStats(item);
  return Math.round(
    (s.atk ?? 0) * 3.2 +
      (s.mag ?? 0) * 3.0 +
      (s.hp ?? 0) * 0.35 +
      (s.def ?? 0) * 2.2 +
      (s.critChance ?? 0) * 14 +
      (s.critDmg ?? 0) * 2.2 +
      (s.spd ?? 0) * 2.8 +
      (s.elemDmg ?? 0) * 3.1 +
      (s.lifesteal ?? 0) * 12 +
      (s.armorPen ?? 0) * 5 +
      (s.cdr ?? 0) * 8 +
      (s.bleedDmg ?? 0) * 2.5 +
      (s.regen ?? 0) * 4 +
      (s.mana ?? 0) * 0.4,
  );
}
