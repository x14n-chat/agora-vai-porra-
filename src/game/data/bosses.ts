import type {
  BossArchetype,
  BossDef,
  BossSkillDef,
  BossTier,
  ElementId,
  StatusEffectId,
} from "../types";

export interface BiomeDef {
  index: number;
  name: string;
  subtitle: string;
  primaryElement: ElementId;
  secondaryElement: ElementId;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  groundColor: number;
  groundAccent: number;
  keyLightColor: number;
  hemiSky: number;
  hemiGround: number;
  pillarColor: number;
}

export const BIOMES: BiomeDef[] = [
  {
    index: 0,
    name: "Pátio das Cinzas",
    subtitle: "Arenas 1–10 · Ruínas do Crepúsculo",
    primaryElement: "fogo",
    secondaryElement: "terra",
    skyTop: 0x3b4d6b,
    skyHorizon: 0xb79b8b,
    fogColor: 0x8f8382,
    groundColor: 0x625c57,
    groundAccent: 0xb38a62,
    keyLightColor: 0xffe4c4,
    hemiSky: 0xaab9d0,
    hemiGround: 0x524841,
    pillarColor: 0x736c66,
  },
  {
    index: 1,
    name: "Catedral Afogada",
    subtitle: "Arenas 11–20 · Abismo das Águas",
    primaryElement: "agua",
    secondaryElement: "trevas",
    skyTop: 0x0b1622,
    skyHorizon: 0x1c3a52,
    fogColor: 0x142838,
    groundColor: 0x24333d,
    groundAccent: 0x38bdf8,
    keyLightColor: 0xbde6ff,
    hemiSky: 0x457599,
    hemiGround: 0x101c24,
    pillarColor: 0x2e3f49,
  },
  {
    index: 2,
    name: "Cidadela Glacial",
    subtitle: "Arenas 21–30 · Gelo Eterno",
    primaryElement: "gelo",
    secondaryElement: "vento",
    skyTop: 0x101a28,
    skyHorizon: 0x314b66,
    fogColor: 0x22364a,
    groundColor: 0x3c4b5b,
    groundAccent: 0x93c5fd,
    keyLightColor: 0xe0f2fe,
    hemiSky: 0x76a2cc,
    hemiGround: 0x1c2530,
    pillarColor: 0x4f6378,
  },
  {
    index: 3,
    name: "Torre das Tempestades",
    subtitle: "Arenas 31–40 · Trovão e Ouro",
    primaryElement: "eletricidade",
    secondaryElement: "vento",
    skyTop: 0x12131f,
    skyHorizon: 0x363452,
    fogColor: 0x242336,
    groundColor: 0x2a2c38,
    groundAccent: 0xfacc15,
    keyLightColor: 0xfef3c7,
    hemiSky: 0x626699,
    hemiGround: 0x1a1924,
    pillarColor: 0x3c3e4f,
  },
  {
    index: 4,
    name: "Ruínas do Colosso",
    subtitle: "Arenas 41–50 · Pedra Ancestral",
    primaryElement: "terra",
    secondaryElement: "fogo",
    skyTop: 0x1a1510,
    skyHorizon: 0x4d3a24,
    fogColor: 0x33271a,
    groundColor: 0x3d3226,
    groundAccent: 0xb48a5a,
    keyLightColor: 0xffd7a1,
    hemiSky: 0x876846,
    hemiGround: 0x211a12,
    pillarColor: 0x4f4030,
  },
  {
    index: 5,
    name: "Pináculo dos Ventos",
    subtitle: "Arenas 51–60 · Cumes Nebulosos",
    primaryElement: "vento",
    secondaryElement: "eletricidade",
    skyTop: 0x0f1f22,
    skyHorizon: 0x264f4d,
    fogColor: 0x1b3736,
    groundColor: 0x2d3f3d,
    groundAccent: 0x5eead4,
    keyLightColor: 0xccfbf1,
    hemiSky: 0x558a83,
    hemiGround: 0x162221,
    pillarColor: 0x3b504e,
  },
  {
    index: 6,
    name: "Nave Solar",
    subtitle: "Arenas 61–70 · Mármore e Chama",
    primaryElement: "luz",
    secondaryElement: "fogo",
    skyTop: 0x1f1911,
    skyHorizon: 0x5e4624,
    fogColor: 0x3d2e18,
    groundColor: 0x453b2e,
    groundAccent: 0xfde68a,
    keyLightColor: 0xfff3cc,
    hemiSky: 0xa68955,
    hemiGround: 0x261f16,
    pillarColor: 0x5c4f3d,
  },
  {
    index: 7,
    name: "Cripta do Eclipse",
    subtitle: "Arenas 71–80 · Sombras Sagradas",
    primaryElement: "trevas",
    secondaryElement: "gelo",
    skyTop: 0x0c0916,
    skyHorizon: 0x2e1f48,
    fogColor: 0x1c132b,
    groundColor: 0x252030,
    groundAccent: 0xa78bfa,
    keyLightColor: 0xdccdff,
    hemiSky: 0x5b4280,
    hemiGround: 0x130e1c,
    pillarColor: 0x362d47,
  },
  {
    index: 8,
    name: "Forja Astral",
    subtitle: "Arenas 81–90 · Fogo e Relâmpago",
    primaryElement: "fogo",
    secondaryElement: "eletricidade",
    skyTop: 0x1c0d10,
    skyHorizon: 0x5e2519,
    fogColor: 0x381712,
    groundColor: 0x2c201e,
    groundAccent: 0xfb923c,
    keyLightColor: 0xffd199,
    hemiSky: 0x8a4534,
    hemiGround: 0x1a100e,
    pillarColor: 0x402d29,
  },
  {
    index: 9,
    name: "Trono do Soberano",
    subtitle: "Arenas 91–100 · Fim das Eras",
    primaryElement: "trevas",
    secondaryElement: "luz",
    skyTop: 0x0c0a0d,
    skyHorizon: 0x3b2c22,
    fogColor: 0x1f1716,
    groundColor: 0x221f24,
    groundAccent: 0xe6c173,
    keyLightColor: 0xffe9bd,
    hemiSky: 0x6e5942,
    hemiGround: 0x120f14,
    pillarColor: 0x362f2c,
  },
];

// Each column is a body plan, each row a regional order with its own regalia.
const forms: BossArchetype[] = [
  "cavaleiro",
  "aracnideo",
  "fera",
  "ceifador",
  "golem",
  "serpente",
  "lich",
  "draco",
  "serafim",
  "soberano",
];
const titles = [
  "Malkor, Guarda das Cinzas|Tecelã de Carvão|Mastim da Caldeira|Carrasco das Piras|Forno Andante|Víbora de Escória|Vidente da Fumaça|Serpe do Incêndio|Anjo de Fuligem|Rei da Última Brasa",
  "Vigia do Cais|Viúva das Redes|Cão dos Náufragos|Barqueiro Sem Rosto|Sino Submerso|Enguia das Marés|Oráculo da Salmoura|Leviatã de Coral|Coro das Profundezas|Rainha do Dilúvio",
  "Sentinela do Degelo|Rendeira de Neve|Lobo da Aurora|Ceifador do Solstício|Geleira Viva|Áspide de Vidro|Ermitão da Geada|Asa de Granizo|Arauto da Nevasca|Czar do Inverno",
  "Escudo do Trovão|Fiandeira de Raios|Predador de Nuvens|Condutor das Centelhas|Dínamo de Bronze|Serpente Voltaica|Profeta do Relâmpago|Rasga-Céus|Anjo da Tormenta|Senhor do Tufão",
  "Guarda da Pedreira|Aranha de Sílex|Javali de Granito|Corta-Montes|Bastião Partido|Naja das Dunas|Guardião dos Fósseis|Dragão de Ônix|Ídolo das Falésias|Monarca de Basalto",
  "Lança do Vendaval|Tecelã de Brumas|Fera dos Picos|Foice da Monção|Coluna Errante|Cobra do Redemoinho|Voz do Desfiladeiro|Draco das Correntes|Serafim do Zênite|Regente dos Ventos",
  "Cavaleiro da Alvorada|Aranha de Âmbar|Leão do Meio-Dia|Ceifador do Poente|Relicário Solar|Cobra de Ouro|Áugure da Luz|Dragão do Nascente|Anjo dos Sete Sóis|Imperatriz do Dia",
  "Paladino do Luto|Viúva do Túmulo|Cão da Cripta|Coveiro da Lua|Sepulcro Vivo|Naja do Veneno|Vidente Sem Olhos|Asa do Eclipse|Anjo do Silêncio|Rei sem Sombra",
  "Escudo da Forja|Aranha de Cobre|Fera da Bigorna|Fundidor de Estrelas|Autômato de Ferro|Serpente de Mercúrio|Artífice Cego|Draco de Aço|Arauto da Fundição|Soberana do Crisol",
  "Guarda do Trono|Tecelã do Destino|Devorador de Reis|Ceifador das Eras|Última Muralha|Serpente da Eternidade|Conselheiro Espectral|Dragão da Ruína|Juiz Celeste|Vaelor, o Trono Eterno",
].map((row) => row.split("|"));
const strikes = [
  "Gume",
  "Teia",
  "Presa",
  "Foice",
  "Punho",
  "Bote",
  "Maldição",
  "Sopro",
  "Asa",
  "Decreto",
];
const domains = [
  "das Cinzas",
  "da Maré",
  "do Gelo",
  "do Trovão",
  "da Rocha",
  "do Vendaval",
  "do Sol",
  "do Eclipse",
  "da Forja",
  "do Trono",
];
const SKILL_NAMES: Record<ElementId, string[]> = {
  fogo: ["Explosão de Cinzas", "Varredura Ígnea", "Pilar Vulcânico"],
  agua: ["Onda Abissal", "Vórtice Sombrio", "Maré Esmagadora"],
  gelo: ["Estilhaço Glacial", "Prisão de Geada", "Nevasca Cortante"],
  eletricidade: ["Descarga Real", "Chuva de Raios", "Arco Voltáico"],
  terra: ["Fissura Sísmica", "Punho de Basalto", "Queda de Monólito"],
  vento: ["Lâmina de Vendaval", "Ciclone Voraz", "Corte do Horizonte"],
  luz: ["Lança Solar", "Julgamento Dourado", "Erupção Radiante"],
  trevas: ["Foice do Vazio", "Corrupção Astral", "Sombra Devoradora"],
};

const ELEMENT_WEAKNESS: Record<ElementId, ElementId> = {
  fogo: "agua",
  agua: "eletricidade",
  gelo: "fogo",
  eletricidade: "terra",
  terra: "vento",
  vento: "gelo",
  luz: "trevas",
  trevas: "luz",
};

const ELEMENT_STATUS: Record<ElementId, StatusEffectId> = {
  fogo: "queimadura",
  agua: "reducao_defesa",
  gelo: "congelamento",
  eletricidade: "paralisia",
  terra: "atordoamento",
  vento: "sangramento",
  luz: "vulnerabilidade",
  trevas: "envenenamento",
};

const COLOR_PALETTES: Array<[string, string, string]> = [
  ["#3a2e2c", "#7a3e28", "#f97316"],
  ["#243544", "#406b82", "#38bdf8"],
  ["#3d4f63", "#8cb4d8", "#93c5fd"],
  ["#2e2f42", "#706b99", "#facc15"],
  ["#473828", "#8a6b48", "#d4a36a"],
  ["#2a403d", "#4f827c", "#5eead4"],
  ["#4d4232", "#b89452", "#fde68a"],
  ["#292038", "#5e4585", "#a78bfa"],
  ["#3d2420", "#964226", "#fb923c"],
  ["#242024", "#c9a156", "#fff0c4"],
];

const ALL_BOSSES: BossDef[] = Array.from({ length: 100 }, (_, i) => {
  const num = i + 1;
  const biomeIndex = Math.floor(i / 10);
  const posInBiome = num % 10; // 1..9, 0 for 10th
  const biome = BIOMES[biomeIndex];

  let tier: BossTier = "comum";
  if (posInBiome === 0) tier = "divino";
  else if (posInBiome === 4 || posInBiome === 9) tier = "lendario";
  else if (posInBiome === 3 || posInBiome === 6 || posInBiome === 8)
    tier = "guardiao";
  else if (posInBiome === 2 || posInBiome === 5 || posInBiome === 7)
    tier = "elite";

  const isMilestone = posInBiome === 0;
  const slot = i % 10;
  const archetype = forms[slot];
  const name = titles[biomeIndex][slot];
  const epithet = biome.name;
  const palette = COLOR_PALETTES[biomeIndex];
  const tierMult =
    tier === "divino"
      ? 1.55
      : tier === "lendario"
        ? 1.28
        : tier === "guardiao"
          ? 1.15
          : tier === "elite"
            ? 1.07
            : 1.0;

  // Smooth exponential roguelike curve from Arena 1 (~1,800 HP) to Arena 100 (~185,000 HP)
  const curve = Math.pow(1.044, num - 1);
  const maxHp = Math.round(1650 * curve * tierMult);
  const atk = Math.round(
    48 *
      Math.pow(1.031, num - 1) *
      (tier === "divino" ? 1.32 : tierMult * 0.94),
  );
  const def = Math.round(18 + num * 1.45 * (tier === "divino" ? 1.25 : 1));
  const spd = Math.round(82 + num * 0.42 + (tier === "divino" ? 16 : 0));

  const sNames2 = SKILL_NAMES[biome.secondaryElement];

  const skills: BossSkillDef[] = [
    {
      name: strikes[slot] + " " + domains[biomeIndex],
      element: biome.primaryElement,
      cooldown: 6.2,
      windup: 1.5,
      power: 1.6,
      isAoe: tier !== "comum",
      statusApply: {
        id: ELEMENT_STATUS[biome.primaryElement],
        chance: 0.7,
        duration: 4.5,
        power: 1,
      },
    },
    {
      name: sNames2[(num + 1) % sNames2.length],
      element: biome.secondaryElement,
      cooldown: 9.8,
      windup: 2.0,
      power: 2.25,
      isAoe: true,
      statusApply: {
        id: ELEMENT_STATUS[biome.secondaryElement],
        chance: 0.85,
        duration: 5.0,
        power: 1.2,
      },
    },
  ];

  return {
    number: num,
    name,
    epithet,
    tier,
    biomeIndex,
    biomeName: biome.name,
    archetype,
    primaryElement: biome.primaryElement,
    secondaryElement: biome.secondaryElement,
    weakness: ELEMENT_WEAKNESS[biome.primaryElement],
    resistance: biome.primaryElement,
    scale: isMilestone
      ? 1.38
      : tier === "lendario"
        ? 1.22
        : 1.0 + (num % 4) * 0.05,
    colorPrimary: palette[0],
    colorSecondary: palette[1],
    colorGlow: palette[2],
    maxHp,
    atk,
    def,
    spd,
    phases: num >= 50 || isMilestone ? 3 : num >= 10 ? 2 : 2,
    isMilestone,
    skills,
    xpReward: Math.round(120 * Math.pow(1.036, num - 1) * tierMult),
    goldReward: Math.round(75 * Math.pow(1.035, num - 1) * tierMult),
    shardReward: Math.round(
      (3 + Math.floor(num / 3)) * (isMilestone ? 2.5 : 1),
    ),
    skillPointReward: isMilestone
      ? 5
      : tier === "lendario"
        ? 3
        : tier === "guardiao"
          ? 2
          : 1,
  };
});

export function getBoss(number: number): BossDef {
  const clamped = Math.max(1, Math.min(100, Math.round(number)));
  return ALL_BOSSES[clamped - 1];
}

export function getAllBosses(): BossDef[] {
  return ALL_BOSSES;
}

export const TIER_LABELS: Record<BossTier, { label: string; color: string }> = {
  comum: { label: "Comum", color: "#a8a29e" },
  elite: { label: "Elite", color: "#60a5fa" },
  guardiao: { label: "Guardião", color: "#c084fc" },
  lendario: { label: "Lendário", color: "#f59e0b" },
  divino: { label: "Divino", color: "#fde68a" },
};
