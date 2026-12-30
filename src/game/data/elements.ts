import { ElementId, StatusEffectId } from '../types';

export interface ElementDef {
  id: ElementId;
  name: string;
  color: string;
  hex: number;
  glowHex: number;
  description: string;
}

export const ELEMENTS: Record<ElementId, ElementDef> = {
  fogo: {
    id: 'fogo',
    name: 'Fogo',
    color: '#f97316',
    hex: 0xf97316,
    glowHex: 0xffb347,
    description: 'Causa queimadura contínua e amplifica ataques contra Gelo e Terra.',
  },
  agua: {
    id: 'agua',
    name: 'Água',
    color: '#38bdf8',
    hex: 0x38bdf8,
    glowHex: 0x7dd3fc,
    description: 'Conduz Eletricidade e prepara o alvo para Congelamento.',
  },
  gelo: {
    id: 'gelo',
    name: 'Gelo',
    color: '#93c5fd',
    hex: 0x93c5fd,
    glowHex: 0xdbeafe,
    description: 'Reduz a velocidade do inimigo e pode congelar em golpes críticos.',
  },
  eletricidade: {
    id: 'eletricidade',
    name: 'Eletricidade',
    color: '#facc15',
    hex: 0xfacc15,
    glowHex: 0xfef08a,
    description: 'Aplica paralisia e interrompe conjurações inimigas.',
  },
  terra: {
    id: 'terra',
    name: 'Terra',
    color: '#b48a5a',
    hex: 0xb48a5a,
    glowHex: 0xd8b88a,
    description: 'Quebra a defesa e reforça escudos temporários.',
  },
  vento: {
    id: 'vento',
    name: 'Vento',
    color: '#5eead4',
    hex: 0x5eead4,
    glowHex: 0x99f6e4,
    description: 'Aumenta mobilidade, velocidade de combo e propaga queimadura.',
  },
  luz: {
    id: 'luz',
    name: 'Luz',
    color: '#fde68a',
    hex: 0xfde68a,
    glowHex: 0xfffbeb,
    description: 'Purifica, regenera vida e causa dano extra contra Trevas.',
  },
  trevas: {
    id: 'trevas',
    name: 'Trevas',
    color: '#a78bfa',
    hex: 0xa78bfa,
    glowHex: 0xc4b5fd,
    description: 'Drena essência vital e aplica vulnerabilidade severa.',
  },
};

export const ELEMENT_LIST: ElementDef[] = Object.values(ELEMENTS);

export interface StatusEffectDef {
  id: StatusEffectId;
  name: string;
  short: string;
  color: string;
  isBuff: boolean;
  description: string;
}

export const STATUS_EFFECTS: Record<StatusEffectId, StatusEffectDef> = {
  sangramento: {
    id: 'sangramento',
    name: 'Sangramento',
    short: 'SNG',
    color: '#ef4444',
    isBuff: false,
    description: 'Perda de vida contínua física que acumula até 5 vezes.',
  },
  envenenamento: {
    id: 'envenenamento',
    name: 'Envenenamento',
    short: 'ENV',
    color: '#84cc16',
    isBuff: false,
    description: 'Dano tóxico contínuo e leve redução de cura recebida.',
  },
  queimadura: {
    id: 'queimadura',
    name: 'Queimadura',
    short: 'QMD',
    color: '#f97316',
    isBuff: false,
    description: 'Chamas constantes que causam dano de Fogo por segundo.',
  },
  congelamento: {
    id: 'congelamento',
    name: 'Congelamento',
    short: 'CNG',
    color: '#60a5fa',
    isBuff: false,
    description: 'Reduz velocidade de ação em 40% e aumenta dano de impacto.',
  },
  paralisia: {
    id: 'paralisia',
    name: 'Paralisia',
    short: 'PRL',
    color: '#facc15',
    isBuff: false,
    description: 'Descargas travam o ritmo e reduzem a precisão de golpes.',
  },
  atordoamento: {
    id: 'atordoamento',
    name: 'Atordoamento',
    short: 'ATD',
    color: '#fbbf24',
    isBuff: false,
    description: 'Impede ações e interrompe habilidades em carregamento.',
  },
  reducao_defesa: {
    id: 'reducao_defesa',
    name: 'Defesa Reduzida',
    short: 'DEF-',
    color: '#b48a5a',
    isBuff: false,
    description: 'Armadura rachada: recebe 25% mais dano físico.',
  },
  roubo_vida: {
    id: 'roubo_vida',
    name: 'Roubo de Vida',
    short: 'DRV',
    color: '#fb7185',
    isBuff: true,
    description: 'Parte do dano causado retorna imediatamente como vida.',
  },
  vulnerabilidade: {
    id: 'vulnerabilidade',
    name: 'Vulnerabilidade',
    short: 'VUL',
    color: '#a78bfa',
    isBuff: false,
    description: 'Aumenta todo dano sofrido em 22% e chance crítica contra o alvo.',
  },
  regeneracao: {
    id: 'regeneracao',
    name: 'Regeneração',
    short: 'REG',
    color: '#34d399',
    isBuff: true,
    description: 'Recupera vida continuamente ao longo do tempo.',
  },
  escudo: {
    id: 'escudo',
    name: 'Escudo',
    short: 'ESC',
    color: '#93c5fd',
    isBuff: true,
    description: 'Absorve dano antes que atinja a barra de vida.',
  },
};

export interface ElementalReaction {
  name: string;
  color: string;
  bonusMultiplier: number;
  applyStatus?: { id: StatusEffectId; duration: number; power: number };
}

/** Pairwise elemental combo reactions triggered when hitting an afflicted target. */
export function resolveElementalReaction(
  attackElement: ElementId,
  targetElementHint: ElementId | null,
): ElementalReaction | null {
  if (!targetElementHint || attackElement === targetElementHint) return null;
  const pair = [attackElement, targetElementHint].sort().join('+');
  switch (pair) {
    case 'agua+eletricidade':
      return {
        name: 'Eletrocução',
        color: '#fef08a',
        bonusMultiplier: 1.38,
        applyStatus: { id: 'paralisia', duration: 3.5, power: 1 },
      };
    case 'fogo+gelo':
      return {
        name: 'Fusão Térmica',
        color: '#fdba74',
        bonusMultiplier: 1.48,
        applyStatus: { id: 'vulnerabilidade', duration: 4.5, power: 1 },
      };
    case 'agua+gelo':
      return {
        name: 'Congelamento Profundo',
        color: '#bae6fd',
        bonusMultiplier: 1.25,
        applyStatus: { id: 'congelamento', duration: 4.0, power: 1 },
      };
    case 'fogo+vento':
      return {
        name: 'Tempestade Ígnea',
        color: '#fb923c',
        bonusMultiplier: 1.35,
        applyStatus: { id: 'queimadura', duration: 5.0, power: 1.2 },
      };
    case 'eletricidade+terra':
      return {
        name: 'Sobrecarga Tectônica',
        color: '#eab308',
        bonusMultiplier: 1.32,
        applyStatus: { id: 'atordoamento', duration: 1.4, power: 1 },
      };
    case 'luz+trevas':
      return {
        name: 'Eclipse',
        color: '#e9d5ff',
        bonusMultiplier: 1.55,
        applyStatus: { id: 'reducao_defesa', duration: 5.0, power: 1 },
      };
    case 'fogo+agua':
      return {
        name: 'Vaporização',
        color: '#e2e8f0',
        bonusMultiplier: 1.4,
      };
    case 'terra+vento':
      return {
        name: 'Ruptura de Areia',
        color: '#d6b384',
        bonusMultiplier: 1.28,
        applyStatus: { id: 'reducao_defesa', duration: 4.0, power: 1 },
      };
    default:
      return null;
  }
}
