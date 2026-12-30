import React, { useState } from 'react';
import { Target, Trophy, X } from 'lucide-react';
import { HeroId, PermanentSave } from '../game/types';
import { HERO_CLASSES } from '../game/data/heroes';

interface RankingModalProps {
  save: PermanentSave;
  onClose: () => void;
  onStartTrial: () => void;
}

export const RankingModal: React.FC<RankingModalProps> = ({ save, onClose, onStartTrial }) => {
  const [filter, setFilter] = useState<'all' | HeroId>('all');

  const rows = [...save.leaderboard]
    .filter((r) => filter === 'all' || r.heroId === filter)
    .sort((a, b) => b.avgDps - a.avgDps);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="obsidian-panel rounded w-full max-w-[900px] max-h-[84vh] flex flex-col overflow-hidden">
        <header className="flex items-center justify-between px-6 py-4 border-b border-[#c49e5c]/25">
          <div>
            <h2 className="font-display text-2xl text-[#f7e9cb] flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#f59e0b]" />
              Ranking de DPS — Temporada I
            </h2>
            <p className="text-xs text-[#a99b86] mt-0.5">
              Desafio de 60 segundos · {save.unlockedTrialRanked ? 'Modo ranqueado liberado (Arena 100 concluída)' : 'Derrote o chefe 100 para coroar o ranque oficial ou treine livremente'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="obsidian-btn p-2 rounded cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-[#c49e5c]/15 bg-[#090a0e]">
          <div className="flex items-center gap-1.5">
            {(
              [
                ['all', 'Geral'],
                ['espadachim', 'Espadachim'],
                ['assassino', 'Assassino'],
                ['arcano', 'Arcano'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-3 py-1.5 rounded text-xs cursor-pointer ${
                  filter === id ? 'obsidian-btn-primary' : 'obsidian-btn'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onStartTrial();
            }}
            className="obsidian-btn-primary px-4 py-2 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Target className="w-3.5 h-3.5" />
            Iniciar Teste de 60s
          </button>
        </div>

        <div className="flex-1 overflow-y-auto dark-scroll p-6">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#c49e5c]/25 text-[#b59f7a]">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Classe</th>
                <th className="py-2 pr-3 text-right">DPS Médio</th>
                <th className="py-2 pr-3 text-right">Dano Total</th>
                <th className="py-2 pr-3 text-right">Maior Crít.</th>
                <th className="py-2 pr-3 text-right">Combos</th>
                <th className="py-2 pr-3">Arma</th>
                <th className="py-2 text-right">Nós</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={r.id} className="border-b border-[#c49e5c]/10 hover:bg-white/[0.03]">
                  <td className="py-2.5 pr-3 font-mono-num text-[#d8be8f]">{idx + 1}</td>
                  <td className="py-2.5 pr-3 font-medium text-[#f2e8d4]">{HERO_CLASSES[r.heroId].name}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num text-[#fde68a] font-semibold">
                    {r.avgDps.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-num text-[#d7c9b2]">
                    {r.totalDamage.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-num text-[#f97316]">
                    {r.maxCrit.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-num text-[#b8a993]">{r.combos}</td>
                  <td className="py-2.5 pr-3 text-[#c7b9a4] max-w-[160px] truncate">{r.weaponName}</td>
                  <td className="py-2.5 text-right font-mono-num text-[#a78bfa]">{r.nodesUnlocked}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
