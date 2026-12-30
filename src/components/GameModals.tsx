import React from 'react';
import { ArrowRight, Castle, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { BossDef, EquipmentItem, GameSettings, PermanentSave, RunBoon } from '../game/types';
import { RARITIES, getItemPowerScore } from '../game/data/items';

export const PostBossModal: React.FC<{
  boss: BossDef;
  loot: EquipmentItem[];
  boons: RunBoon[];
  onPickBoonAndNext: (boon: RunBoon) => void;
  onEquipLoot: (item: EquipmentItem) => void;
  onReturnHub: () => void;
}> = ({ boss, loot, boons, onPickBoonAndNext, onEquipLoot, onReturnHub }) => {
  return (
    <div className="fixed inset-0 z-40 bg-black/72 flex items-center justify-center p-4">
      <div className="obsidian-panel rounded w-full max-w-[780px] p-6 flex flex-col gap-5">
        <div className="text-center">
          <p className="text-xs text-[#d6ab61]">Arena {boss.number} concluída</p>
          <h2 className="font-display text-3xl text-[#f7e9cb] mt-1">{boss.name} derrotado</h2>
          <p className="text-xs text-[#b8a993] mt-1 font-mono-num">
            +{boss.goldReward} Cinzas · +{boss.shardReward} Estilhaços · +{boss.skillPointReward} Ponto(s) de Constelação
          </p>
        </div>

        {/* Loot Dropped */}
        {loot.length > 0 && (
          <div>
            <p className="text-xs font-medium text-[#b59f7a] mb-2">Equipamentos encontrados</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {loot.map((it) => (
                <div key={it.id} className="obsidian-surface p-3 rounded flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium" style={{ color: RARITIES[it.rarity].color }}>
                      {it.name}
                    </div>
                    <div className="text-[10px] text-[#9c8f7d]">
                      {RARITIES[it.rarity].name} · {it.slot} · Poder {getItemPowerScore(it)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEquipLoot(it)}
                    className="obsidian-btn px-2.5 py-1 rounded text-[11px] cursor-pointer"
                  >
                    Equipar
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Choose 1 of 3 temporary roguelike boons */}
        <div>
          <p className="text-xs font-medium text-[#b59f7a] mb-2">Escolha uma bênção para a próxima arena</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {boons.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onPickBoonAndNext(b)}
                className="obsidian-surface hover:border-[#e5bd6c] p-4 rounded text-left flex flex-col justify-between transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-[10px] font-medium" style={{ color: RARITIES[b.rarity].color }}>
                    {RARITIES[b.rarity].name}
                  </div>
                  <div className="font-display text-base text-[#f7ebd4] mt-1">{b.name}</div>
                  <p className="text-xs text-[#b8a993] mt-1.5 leading-relaxed">{b.description}</p>
                </div>
                <div className="mt-4 text-xs text-[#e5bd6c] flex items-center gap-1 font-medium">
                  Avançar Arena {boss.number + 1} <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={onReturnHub}
            className="obsidian-btn px-4 py-2 rounded text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Castle className="w-3.5 h-3.5" />
            Voltar à Fortaleza
          </button>
        </div>
      </div>
    </div>
  );
};

export const DeathVictoryModal: React.FC<{
  kind: 'death' | 'victory';
  arenaReached: number;
  save: PermanentSave;
  onReturnHub: () => void;
  onNewRun: () => void;
  onOpenTrial: () => void;
}> = ({ kind, arenaReached, save, onReturnHub, onNewRun, onOpenTrial }) => {
  const isVictory = kind === 'victory';
  return (
    <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-4">
      <div className="obsidian-panel rounded w-full max-w-[520px] p-8 text-center flex flex-col gap-5">
        <div>
          {isVictory ? (
            <Trophy className="w-10 h-10 text-[#fde68a] mx-auto mb-2" />
          ) : (
            <Sparkles className="w-8 h-8 text-[#ef4444] mx-auto mb-2" />
          )}
          <h2 className="font-display text-3xl text-[#f7e9cb]">
            {isVictory ? 'Trono Conquistado' : 'As Cinzas Caíram'}
          </h2>
          <p className="text-xs text-[#b8a993] mt-2 leading-relaxed">
            {isVictory
              ? 'Você derrotou todos os 100 chefes únicos! O Desafio Ranqueado de DPS de 60 segundos foi desbloqueado.'
              : `Você caiu na Arena ${arenaReached}. O progresso temporário da tentativa foi reiniciado, mas todos os recursos permanentes permanecem salvos.`}
          </p>
        </div>

        <div className="obsidian-surface p-4 rounded grid grid-cols-3 gap-3 text-center text-xs font-mono-num">
          <div>
            <div className="text-[#f59e0b] text-base font-bold">{save.gold.toLocaleString('pt-BR')}</div>
            <div className="text-[#9c8f7d]">Cinzas</div>
          </div>
          <div>
            <div className="text-[#a78bfa] text-base font-bold">{save.skillPoints}</div>
            <div className="text-[#9c8f7d]">Pts Árvore</div>
          </div>
          <div>
            <div className="text-[#fde68a] text-base font-bold">{save.highestBoss}/100</div>
            <div className="text-[#9c8f7d]">Recorde</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReturnHub}
            className="obsidian-btn px-5 py-2.5 rounded text-sm flex items-center gap-2 cursor-pointer"
          >
            <Castle className="w-4 h-4" />
            Base Central
          </button>
          <button
            type="button"
            onClick={isVictory ? onOpenTrial : onNewRun}
            className="obsidian-btn-primary px-6 py-2.5 rounded text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {isVictory ? 'Desafio DPS (60s)' : 'Nova Tentativa'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<{
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetSave: () => void;
  onClose: () => void;
}> = ({ settings, onChange, onResetSave, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="obsidian-panel rounded w-full max-w-[480px] p-6 flex flex-col gap-4">
        <header className="flex items-center justify-between border-b border-[#c49e5c]/20 pb-3">
          <h2 className="font-display text-xl text-[#f7e9cb]">Configurações</h2>
          <button type="button" onClick={onClose} className="obsidian-btn p-1.5 rounded cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex flex-col gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-[#c8baa3]">
              <span>Tremor de câmera</span>
              <span className="font-mono-num">{Math.round(settings.cameraShake * 100)}%</span>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.cameraShake}
              onChange={(e) => onChange({ ...settings, cameraShake: Number(e.target.value) })}
              className="accent-[#d6ab61]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-[#c8baa3]">
              <span>Volume da música</span>
              <span className="font-mono-num">{Math.round(settings.musicVolume * 100)}%</span>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.musicVolume}
              onChange={(e) => onChange({ ...settings, musicVolume: Number(e.target.value) })}
              className="accent-[#d6ab61]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-[#c8baa3]">
              <span>Volume dos efeitos</span>
              <span className="font-mono-num">{Math.round(settings.sfxVolume * 100)}%</span>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.sfxVolume}
              onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value) })}
              className="accent-[#d6ab61]"
            />
          </label>

          <label className="flex items-center justify-between py-1">
            <span className="text-[#c8baa3]">Qualidade gráfica</span>
            <select
              value={settings.graphicsQuality}
              onChange={(e) =>
                onChange({
                  ...settings,
                  graphicsQuality: e.target.value as GameSettings['graphicsQuality'],
                })
              }
              className="bg-[#090a0e] border border-[#c49e5c]/30 rounded px-2.5 py-1 text-xs text-[#f2e8d4]"
            >
              <option value="low">Leve</option>
              <option value="balanced">Equilibrado</option>
              <option value="high">Alto</option>
            </select>
          </label>

          <label className="flex items-center justify-between py-1">
            <span className="text-[#c8baa3]">Modelo do personagem</span>
            <select
              value={settings.modelChoice}
              onChange={(e) =>
                onChange({
                  ...settings,
                  modelChoice: e.target.value as GameSettings['modelChoice'],
                })
              }
              className="bg-[#090a0e] border border-[#c49e5c]/30 rounded px-2.5 py-1 text-xs text-[#f2e8d4]"
            >
              <option value="ranger">Guardiã (Ranger)</option>
              <option value="elfo">Elfo da Aurora</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-[#c8baa3] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoCombat}
              onChange={(e) => onChange({ ...settings, autoCombat: e.target.checked })}
              className="accent-[#d6ab61]"
            />
            Combate automático (desligado = controle manual completo)
          </label>

          <label className="flex items-center gap-2 text-[#c8baa3] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoCamera}
              onChange={(e) => onChange({ ...settings, autoCamera: e.target.checked })}
              className="accent-[#d6ab61]"
            />
            Movimentação automática de câmera cinematográfica
          </label>

          <label className="flex items-center gap-2 text-[#c8baa3] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.reduceCinematic}
              onChange={(e) => onChange({ ...settings, reduceCinematic: e.target.checked })}
              className="accent-[#d6ab61]"
            />
            Reduzir efeitos cinematográficos e transições
          </label>
        </div>

        <footer className="flex items-center justify-between pt-3 border-t border-[#c49e5c]/20">
          <button
            type="button"
            onClick={onResetSave}
            className="obsidian-btn px-3 py-2 rounded text-xs text-[#f87171] cursor-pointer"
          >
            Apagar Progresso
          </button>
          <button
            type="button"
            onClick={onClose}
            className="obsidian-btn-primary px-5 py-2 rounded text-xs font-medium cursor-pointer"
          >
            Concluir
          </button>
        </footer>
      </div>
    </div>
  );
};
