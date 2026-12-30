import { ConstellationCategory, ConstellationNode, ConstellationTier, StatBlock } from '../types';

export interface CategoryMeta {
  id: ConstellationCategory;
  name: string;
  color: string;
  stat: keyof StatBlock;
  baseValue: number;
  angleDeg: number;
}

export const CONSTELLATION_CATEGORIES: CategoryMeta[] = [
  { id: 'forca', name: 'Força', color: '#ef4444', stat: 'atk', baseValue: 5, angleDeg: 0 },
  { id: 'sangramento', name: 'Sangramento', color: '#dc2626', stat: 'bleedDmg', baseValue: 4, angleDeg: 24 },
  { id: 'critico', name: 'Dano Crítico', color: '#f97316', stat: 'critDmg', baseValue: 5, angleDeg: 48 },
  { id: 'combos', name: 'Combos', color: '#fb923c', stat: 'comboPower', baseValue: 4, angleDeg: 72 },
  { id: 'agilidade', name: 'Agilidade', color: '#facc15', stat: 'dodgeChance', baseValue: 1, angleDeg: 96 },
  { id: 'velocidade', name: 'Velocidade', color: '#a3e635', stat: 'spd', baseValue: 2, angleDeg: 120 },
  { id: 'regeneracao', name: 'Regeneração', color: '#34d399', stat: 'regen', baseValue: 2, angleDeg: 144 },
  { id: 'roubo_vida', name: 'Roubo de Vida', color: '#fb7185', stat: 'lifesteal', baseValue: 0.6, angleDeg: 168 },
  { id: 'vitalidade', name: 'Vitalidade', color: '#10b981', stat: 'hp', baseValue: 32, angleDeg: 192 },
  { id: 'defesa', name: 'Defesa', color: '#b48a5a', stat: 'def', baseValue: 3, angleDeg: 216 },
  { id: 'controle', name: 'Controle', color: '#5eead4', stat: 'cdr', baseValue: 0.8, angleDeg: 240 },
  { id: 'inteligencia', name: 'Inteligência', color: '#60a5fa', stat: 'mag', baseValue: 6, angleDeg: 264 },
  { id: 'magia', name: 'Magia', color: '#3b82f6', stat: 'mana', baseValue: 14, angleDeg: 288 },
  { id: 'elemental', name: 'Dano Elemental', color: '#a78bfa', stat: 'elemDmg', baseValue: 3, angleDeg: 312 },
  { id: 'hibrido', name: 'Híbrido', color: '#fde68a', stat: 'armorPen', baseValue: 1.2, angleDeg: 336 },
];

export const CATEGORY_MAP: Record<ConstellationCategory, CategoryMeta> = Object.fromEntries(
  CONSTELLATION_CATEGORIES.map((c) => [c.id, c]),
) as Record<ConstellationCategory, CategoryMeta>;

export const TIER_COUNTS: Record<ConstellationTier, number> = {
  convencional: 4445,
  especial: 500,
  transformacao: 50,
  supremo: 5,
};

const SUPREME_DEFS: Array<{
  name: string;
  category: ConstellationCategory;
  stat: keyof StatBlock;
  value: number;
  description: string;
}> = [
  {
    name: 'Lâmina Imortal',
    category: 'forca',
    stat: 'atk',
    value: 140,
    description: 'Supremo: +140 Ataque e golpes críticos restauram 6% da Vida máxima.',
  },
  {
    name: 'Eco do Abismo',
    category: 'sangramento',
    stat: 'bleedDmg',
    value: 120,
    description: 'Supremo: +120% Sangramento e todos os acúmulos avançam instantaneamente ao acertar.',
  },
  {
    name: 'Tempestade Primordial',
    category: 'elemental',
    stat: 'elemDmg',
    value: 95,
    description: 'Supremo: +95% Dano Elemental e reações elementais ignoram 40% da defesa.',
  },
  {
    name: 'Voto do Sangue',
    category: 'roubo_vida',
    stat: 'lifesteal',
    value: 18,
    description: 'Supremo: +18% Roubo de Vida e excesso de cura transforma-se em Escudo.',
  },
  {
    name: 'Soberano do Tempo',
    category: 'controle',
    stat: 'cdr',
    value: 22,
    description: 'Supremo: +22% Redução de Recarga e habilidades finais disparam em dobro.',
  },
];

let cachedNodes: ConstellationNode[] | null = null;

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Generates EXACTLY 5,000 interconnected constellation nodes:
 * - 4,445 Convencionais
 * - 500 Especiais
 * - 50 Transformação Avançada
 * - 5 Supremos
 * Arranged in 15 radial galaxy arms with cross-ring bridges.
 */
export function getConstellationNodes(): ConstellationNode[] {
  if (cachedNodes) return cachedNodes;

  const nodes: ConstellationNode[] = [];
  const totalBranches = 15;
  const maxNodes = 5000;

  // Center node 0 (origin hub, auto-unlocked anchor)
  const makeNode = (
    id: number,
    name: string,
    tier: ConstellationTier,
    category: ConstellationCategory,
    x: number,
    y: number,
    stat: keyof StatBlock,
    value: number,
    description: string,
    cost: number,
  ): ConstellationNode => ({
    id,
    name,
    tier,
    category,
    x,
    y,
    neighbors: [],
    cost,
    stat,
    value,
    description,
  });

  // Track exact tier quotas
  let remConv = TIER_COUNTS.convencional;
  let remEsp = TIER_COUNTS.especial;
  let remTrans = TIER_COUNTS.transformacao;
  let remSup = TIER_COUNTS.supremo;

  // Assign indices for each of the 15 arms (333 or 334 nodes per arm -> 5000 total)
  const armRings: number[][] = Array.from({ length: totalBranches }, () => []);
  let idCounter = 0;

  // Reserve 5 Supreme indices at outer crown of arms 0, 3, 6, 9, 12
  const supremeArms = new Map<number, number>();
  [0, 3, 6, 9, 12].forEach((arm, idx) => supremeArms.set(arm, idx));

  const perArmBase = Math.floor(maxNodes / totalBranches); // 333
  const extra = maxNodes % totalBranches; // 5

  for (let arm = 0; arm < totalBranches; arm++) {
    const count = perArmBase + (arm < extra ? 1 : 0);
    const meta = CONSTELLATION_CATEGORIES[arm];
    const baseAngle = (meta.angleDeg * Math.PI) / 180;

    for (let step = 0; step < count; step++) {
      const id = idCounter++;
      const t = step / (count - 1); // 0..1 outward from origin
      const lane = (step % 3) - 1; // -1, 0, +1 sub-strands per arm
      const radius = 140 + t * 2600 + (pseudoRand(id * 3.1) - 0.5) * 42;
      const spiral = t * 0.42 + (lane * 0.048) / (0.35 + t * 0.65);
      const jitter = (pseudoRand(id * 7.7) - 0.5) * 0.018;
      const angle = baseAngle + spiral + jitter;

      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;

      let tier: ConstellationTier = 'convencional';
      let name = `${meta.name} ${step + 1}`;
      let stat: keyof StatBlock = meta.stat;
      let val = Number((meta.baseValue * (1 + t * 0.7)).toFixed(1));
      let cost = 1;
      let description = `Concede +${val} em ${meta.name}.`;

      if (supremeArms.has(arm) && step === count - 1 && remSup > 0) {
        const sDef = SUPREME_DEFS[supremeArms.get(arm)!];
        tier = 'supremo';
        name = sDef.name;
        stat = sDef.stat;
        val = sDef.value;
        cost = 5;
        description = sDef.description;
        remSup--;
      } else if (remTrans > 0 && step > 35 && lane === 0 && step % 95 === 0) {
        tier = 'transformacao';
        name = `Ascensão de ${meta.name} ${Math.floor(step / 90) + 1}`;
        val = Number((meta.baseValue * 5.2).toFixed(1));
        cost = 3;
        description = `Transformação Avançada: +${val} em ${meta.name} e amplia sinergias do ramo.`;
        remTrans--;
      } else if (remEsp > 0 && step > 0 && step % 9 === 0) {
        tier = 'especial';
        name = `Maestria: ${meta.name} ${Math.floor(step / 9)}`;
        val = Number((meta.baseValue * 2.6).toFixed(1));
        cost = 2;
        description = `Ponto Especial: +${val} em ${meta.name}.`;
        remEsp--;
      } else if (remConv > 0) {
        remConv--;
      } else if (remEsp > 0) {
        tier = 'especial';
        cost = 2;
        remEsp--;
      } else if (remTrans > 0) {
        tier = 'transformacao';
        cost = 3;
        remTrans--;
      } else if (remSup > 0) {
        tier = 'supremo';
        cost = 5;
        remSup--;
      }

      nodes.push(makeNode(id, name, tier, meta.id, x, y, stat, val, description, cost));
      armRings[arm].push(id);
    }
  }

  const link = (a: number, b: number) => {
    if (a === b || a < 0 || b < 0 || a >= nodes.length || b >= nodes.length) return;
    if (!nodes[a].neighbors.includes(b)) nodes[a].neighbors.push(b);
    if (!nodes[b].neighbors.includes(a)) nodes[b].neighbors.push(a);
  };

  // Connect intra-arm strands and inner spine
  for (let arm = 0; arm < totalBranches; arm++) {
    const ids = armRings[arm];
    for (let i = 0; i < ids.length; i++) {
      if (i + 1 < ids.length) link(ids[i], ids[i + 1]);
      if (i + 3 < ids.length && i % 2 === 0) link(ids[i], ids[i + 3]);
    }
    // Inner origin ring connects all 15 arm roots together
    const nextArm = (arm + 1) % totalBranches;
    link(ids[0], armRings[nextArm][0]);

    // Cross-arm constellation bridges every 55 nodes
    for (let ring = 45; ring < ids.length - 5; ring += 55) {
      if (ring < armRings[nextArm].length) {
        link(ids[ring], armRings[nextArm][ring]);
      }
    }
  }

  cachedNodes = nodes;
  return nodes;
}

/** Root node IDs (one per category arm) that can be unlocked first. */
export function getRootNodeIds(): number[] {
  const nodes = getConstellationNodes();
  const roots: number[] = [];
  const seen = new Set<ConstellationCategory>();
  for (const n of nodes) {
    if (!seen.has(n.category)) {
      seen.add(n.category);
      roots.push(n.id);
    }
  }
  return roots;
}

/** Computes shortest unlock path from currently unlocked nodes (or roots) to targetId via BFS. */
export function findPathToNode(targetId: number, unlocked: Set<number>): number[] {
  if (unlocked.has(targetId)) return [];
  const nodes = getConstellationNodes();
  const roots = getRootNodeIds();

  const starts: number[] = [];
  if (unlocked.size === 0) {
    starts.push(...roots);
  } else {
    for (const u of unlocked) {
      const n = nodes[u];
      if (!n) continue;
      for (const nb of n.neighbors) {
        if (!unlocked.has(nb)) starts.push(nb);
      }
    }
    // Always allow starting another arm root
    for (const r of roots) {
      if (!unlocked.has(r)) starts.push(r);
    }
  }

  const visited = new Set<number>(unlocked);
  const parent = new Map<number, number>();
  const queue: number[] = [];
  for (const s of starts) {
    if (!visited.has(s)) {
      visited.add(s);
      parent.set(s, -1);
      queue.push(s);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    if (curr === targetId) {
      const path: number[] = [];
      let p: number | undefined = targetId;
      while (p !== undefined && p !== -1) {
        path.push(p);
        p = parent.get(p);
      }
      return path.reverse();
    }
    const node = nodes[curr];
    for (const nb of node.neighbors) {
      if (!visited.has(nb)) {
        visited.add(nb);
        parent.set(nb, curr);
        queue.push(nb);
      }
    }
  }
  return [];
}

/** Aggregates all bonuses from unlocked constellation nodes. */
export function computeConstellationBonuses(unlockedIds: number[]): Partial<StatBlock> {
  const nodes = getConstellationNodes();
  const bonuses: Partial<StatBlock> = {};
  for (const id of unlockedIds) {
    const n = nodes[id];
    if (!n || !n.stat || !n.value) continue;
    bonuses[n.stat] = (bonuses[n.stat] ?? 0) + n.value;
  }
  return bonuses;
}
