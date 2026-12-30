import React from 'react';
import {
  Archive,
  Backpack,
  FlaskConical,
  Hammer,
  Home,
  ShoppingBag,
  Sparkles,
  Swords,
  Target,
  Trophy,
} from 'lucide-react';
import { HubStation, PermanentSave } from '../game/types';
import { HERO_CLASSES } from '../game/data/heroes';

interface HubDockProps {
  save: PermanentSave;
  hoveredLabel: string | null;
  onStation: (station: HubStation) => void;
  onOpenInventory: () => void;
  onBackLobby: () => void;
}

const STATIONS: Array<{ id: HubStation; label: string; icon: React.ReactNode }> = [
  { id: 'portal', label: 'Arenas', icon: <Swords className="w-4 h-4 text-[#f97316]" /> },
  { id: 'ferreiro', label: 'Ferreiro', icon: <Hammer className="w-4 h-4 text-[#ef4444]" /> },
  { id: 'comerciante', label: 'Comerciante', icon: <ShoppingBag className="w-4 h-4 text-[#f59e0b]" /> },
  { id: 'mestre', label: 'Constelação', icon: <Sparkles className="w-4 h-4 text-[#a78bfa]" /> },
  { id: 'alquimista', label: 'Alquimista', icon: <FlaskConical className="w-4 h-4 text-[#34d399]" /> },
  { id: 'bau', label: 'Baú', icon: <Archive className="w-4 h-4 text-[#60a5fa]" /> },
  { id: 'treinamento', label: 'Treino DPS', icon: <Target className="w-4 h-4 text-[#fde68a]" /> },
  { id: 'ranking', label: 'Ranking', icon: <Trophy className="w-4 h-4 text-[#e2e8f0]" /> },
];

export const HubDock: React.FC<HubDockProps> = ({
  save,
  hoveredLabel,
  onStation,
  onOpenInventory,
  onBackLobby,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5">
      {/* Top minimal header leaving center 3D fortress open */}
      <div className="flex items-start justify-between gap-4">
        <div className="obsidian-surface px-4 py-2.5 rounded">
          <h2 className="font-display text-xl text-[#f5ebd6]">Fortaleza de Cinzas</h2>
          <p className="text-xs text-[#b5a58d]">
            {HERO_CLASSES[save.selectedHero].name} · Arena {save.highestBoss}/100 · WASD andar (3ª pessoa) · Arrastar mouse girar · Scroll zoom · E interagir
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-4 obsidian-surface px-4 py-2 rounded text-xs font-mono-num">
          <span className="text-[#f59e0b]">Cinzas: {save.gold.toLocaleString('pt-BR')}</span>
          <span className="text-[#60a5fa]">Estilhaços: {save.shards}</span>
          <span className="text-[#c084fc]">Essência: {save.essences}</span>
          <button
            type="button"
            onClick={onBackLobby}
            className="obsidian-btn px-2.5 py-1 rounded text-xs flex items-center gap-1 font-sans cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            Menu
          </button>
        </div>
      </div>

      {/* Hover indicator when raycasting a 3D NPC station */}
      {hoveredLabel && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none obsidian-panel px-4 py-1.5 rounded text-sm font-display text-[#fde68a]">
          {hoveredLabel} · Clique para interagir
        </div>
      )}

      {/* Unified bottom control dock */}
      <div className="pointer-events-auto self-center obsidian-panel px-2.5 py-2 rounded flex flex-wrap items-center justify-center gap-1.5 max-w-[96vw]">
        {STATIONS.map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => onStation(st.id)}
            className={`px-3 py-2 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              st.id === 'portal' ? 'obsidian-btn-primary' : 'obsidian-btn'
            }`}
          >
            {st.icon}
            <span>{st.label}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={onOpenInventory}
          className="obsidian-btn px-3 py-2 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Backpack className="w-4 h-4 text-[#d6b67c]" />
          Inventário ({save.inventory.length})
        </button>
      </div>
    </div>
  );
};
