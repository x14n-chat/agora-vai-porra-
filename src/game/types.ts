export type HeroId = 'espadachim' | 'assassino' | 'arcano';

export type ElementId =
  | 'fogo'
  | 'agua'
  | 'gelo'
  | 'eletricidade'
  | 'terra'
  | 'vento'
  | 'luz'
  | 'trevas';

export type StatusEffectId =
  | 'sangramento'
  | 'envenenamento'
  | 'queimadura'
  | 'congelamento'
  | 'paralisia'
  | 'atordoamento'
  | 'reducao_defesa'
  | 'roubo_vida'
  | 'vulnerabilidade'
  | 'regeneracao'
  | 'escudo';

export type EquipSlot =
  | 'arma'
  | 'armadura'
  | 'capacete'
  | 'botas'
  | 'luvas'
  | 'anel'
  | 'amuleto'
  | 'reliquia';

export type WeaponType = 'espada' | 'adaga' | 'machado' | 'cajado';

export type RarityId =
  | 'comum'
  | 'incomum'
  | 'raro'
  | 'epico'
  | 'lendario'
  | 'mitico'
  | 'divino';

export type BossTier = 'comum' | 'elite' | 'guardiao' | 'lendario' | 'divino';

export type BossArchetype =
  | 'cavaleiro'
  | 'colosso'
  | 'ceifador'
  | 'draco'
  | 'aracnideo'
  | 'serafim'
  | 'lich'
  | 'fera'
  | 'golem'
  | 'demonio'
  | 'serpente'
  | 'soberano';

export interface StatBlock {
  hp: number;
  mana: number;
  atk: number;
  mag: number;
  def: number;
  spd: number;
  critChance: number; // 0..100
  critDmg: number; // multiplier %, e.g. 165
  lifesteal: number; // 0..100
  regen: number; // HP per sec
  elemDmg: number; // bonus %
  bleedDmg: number; // bonus %
  armorPen: number; // 0..100
  dodgeChance: number; // 0..100
  blockChance: number; // 0..100
  comboPower: number; // bonus %
  cdr: number; // cooldown reduction 0..60
  shieldPower: number; // bonus %
}

export interface GemItem {
  id: string;
  name: string;
  element?: ElementId;
  color: string;
  kind: 'gema' | 'runa';
  stat: keyof StatBlock;
  value: number;
}

export interface EquipmentItem {
  id: string;
  name: string;
  slot: EquipSlot;
  weaponType?: WeaponType;
  rarity: RarityId;
  level: number;
  upgrade: number;
  element?: ElementId;
  setId?: string;
  enchantment?: { label: string; stat: keyof StatBlock; value: number };
  socket?: GemItem;
  stats: Partial<StatBlock>;
  affixes: Array<{ label: string; stat: keyof StatBlock; value: number }>;
  sellValue: number;
}

export interface ActiveSkillDef {
  id: string;
  key: '1' | '2' | '3' | '4';
  name: string;
  description: string;
  element: ElementId;
  manaCost: number;
  cooldown: number; // seconds
  power: number; // scalar vs atk/mag
  hits: number;
  usesMagic?: boolean;
  canInterrupt?: boolean;
  statusApply?: { id: StatusEffectId; chance: number; duration: number; power: number };
  selfBuff?: { id: StatusEffectId; duration: number; power: number };
  isFinisher?: boolean;
  isAoe?: boolean;
  animation: 'slash' | 'flurry' | 'leap' | 'cast' | 'spin' | 'execute';
}

export interface HeroClassDef {
  id: HeroId;
  name: string;
  epithet: string;
  description: string;
  role: string;
  primaryElement: ElementId;
  secondaryElement: ElementId;
  accentColor: string;
  weaponType: WeaponType;
  baseStats: StatBlock;
  skills: ActiveSkillDef[];
  passives: Array<{ name: string; description: string }>;
}

export interface BossSkillDef {
  name: string;
  element: ElementId;
  cooldown: number;
  windup: number; // interruptible window in seconds
  power: number;
  isAoe?: boolean;
  statusApply?: { id: StatusEffectId; chance: number; duration: number; power: number };
}

export interface BossDef {
  number: number; // 1..100
  name: string;
  epithet: string;
  tier: BossTier;
  biomeIndex: number; // 0..9
  biomeName: string;
  archetype: BossArchetype;
  primaryElement: ElementId;
  secondaryElement: ElementId;
  weakness: ElementId;
  resistance: ElementId;
  scale: number;
  colorPrimary: string;
  colorSecondary: string;
  colorGlow: string;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  phases: number; // 1..3
  isMilestone: boolean;
  skills: BossSkillDef[];
  xpReward: number;
  goldReward: number;
  shardReward: number;
  skillPointReward: number;
}

export interface RunBoon {
  id: string;
  name: string;
  description: string;
  rarity: RarityId;
  stat?: keyof StatBlock;
  value?: number;
  elementBonus?: ElementId;
  healPct?: number;
}

export interface ActiveStatusInstance {
  id: StatusEffectId;
  remaining: number;
  duration: number;
  power: number;
  stacks: number;
}

export interface FloatingText {
  id: number;
  x: number; // screen % 0..100
  y: number; // screen % 0..100
  text: string;
  subtext?: string;
  color: string;
  scale: number;
  isCrit?: boolean;
}

export type ConstellationCategory =
  | 'forca'
  | 'inteligencia'
  | 'agilidade'
  | 'vitalidade'
  | 'defesa'
  | 'velocidade'
  | 'critico'
  | 'elemental'
  | 'sangramento'
  | 'regeneracao'
  | 'roubo_vida'
  | 'magia'
  | 'controle'
  | 'combos'
  | 'hibrido';

export type ConstellationTier = 'convencional' | 'especial' | 'transformacao' | 'supremo';

export interface ConstellationNode {
  id: number; // 0..4999
  name: string;
  tier: ConstellationTier;
  category: ConstellationCategory;
  x: number;
  y: number;
  neighbors: number[];
  cost: number;
  stat?: keyof StatBlock;
  value?: number;
  description: string;
}

export interface DpsRecord {
  id: string;
  heroId: HeroId;
  date: string;
  season: string;
  totalDamage: number;
  avgDps: number;
  maxCrit: number;
  attackSpeed: number;
  combos: number;
  weaponName: string;
  nodesUnlocked: number;
}

export type GameMode = 'lobby' | 'hub' | 'combat' | 'trial' | 'postBoss' | 'death' | 'victory';

export type HubStation =
  | 'portal'
  | 'ferreiro'
  | 'comerciante'
  | 'mestre'
  | 'alquimista'
  | 'bau'
  | 'treinamento'
  | 'ranking';

export interface GameSettings {
  cameraShake: number; // 0..1
  autoCamera: boolean;
  reduceCinematic: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  graphicsQuality: 'low' | 'balanced' | 'high';
  combatSpeed: 1 | 1.5 | 2;
  autoCombat: boolean;
  modelChoice: 'ranger' | 'elfo';
}

export interface CombatSnapshot {
  playerHp: number;
  playerMaxHp: number;
  playerMana: number;
  playerMaxMana: number;
  playerShield: number;
  playerStatuses: ActiveStatusInstance[];
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  bossTotalPhases: number;
  bossStatuses: ActiveStatusInstance[];
  bossCasting?: { name: string; progress: number; interruptible: boolean; element: ElementId } | null;
  skillCooldowns: Record<string, number>;
  skillMaxCooldowns: Record<string, number>;
  dodgeCooldown: number;
  blockCooldown: number;
  comboCount: number;
  comboTimer: number;
  runLevel: number;
  runXp: number;
  runXpNext: number;
  elapsed: number;
  bannerText?: string | null;
  bannerSub?: string | null;
  floatingTexts: FloatingText[];
  fps: number;
  cameraLocked?: boolean;
  // Trial metrics
  trialActive: boolean;
  trialRemaining: number;
  trialTotalDamage: number;
  trialDps: number;
  trialMaxCrit: number;
  trialAttacks: number;
  trialCombos: number;
}

export interface RunState {
  active: boolean;
  heroId: HeroId;
  arenaNumber: number; // 1..100
  level: number;
  xp: number;
  xpNext: number;
  boons: RunBoon[];
  tempGold: number;
  tempDefeated: number;
  startTime: number;
  bestDamageInRun: number;
}

export interface PermanentSave {
  version: number;
  selectedHero: HeroId;
  gold: number; // Cinzas Eternas
  shards: number; // Estilhaços de Forja
  essences: number; // Essência Arcana
  potions: number; // Frascos de Vida (Alquimista)
  manaPotions: number;
  skillPoints: number;
  totalSkillPointsEarned: number;
  unlockedNodes: number[];
  highestBoss: number; // 0..100
  totalRuns: number;
  totalKills: number;
  unlockedTrialRanked: boolean;
  equippedByHero: Record<HeroId, Partial<Record<EquipSlot, EquipmentItem>>>;
  inventory: EquipmentItem[];
  stash: EquipmentItem[];
  gems: GemItem[];
  leaderboard: DpsRecord[];
  merchantStock: EquipmentItem[];
  settings: GameSettings;
}
