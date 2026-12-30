import React from 'react';
import { Shield, Sparkles, Swords, Play, Castle, Settings, Trophy, Eye } from 'lucide-react';
import { HeroId, PermanentSave } from '../game/types';
import { HERO_LIST } from '../game/data/heroes';
import { ELEMENTS } from '../game/data/elements';

interface LobbyOverlayProps {
  save: PermanentSave;
  selectedHero: HeroId;
  modelChoice: 'ranger' | 'elfo';
  onSelectHero: (heroId: HeroId) => void;
  onSelectModel: (model: 'ranger' | 'elfo') => void;
  onStartRun: () => void;
  onOpenHub: () => void;
  onOpenSettings: () => void;
  onOpenRanking: () => void;
  onOpenTree: () => void;
  onPreviewAnim: (anim: 'attack' | 'special' | 'dodge') => void;
}

const HERO_ICONS: Record<HeroId, React.ReactNode> = {
  espadachim: <Swords className="w-4 h-4" />,
  assassino: <Eye className="w-4 h-4" />,
  arcano: <Sparkles className="w-4 h-4" />,
};

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  save,
  selectedHero,
  modelChoice,
  onSelectHero,
  onSelectModel,
  onStartRun,
  onOpenHub,
  onOpenSettings,
  onOpenRanking,
  onOpenTree,
  onPreviewAnim,
}) => {
  const hero = HERO_LIST.find((h) => h.id === selectedHero) ?? HERO_LIST[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 lg:p-10">
      {/* Top gradient scrim for title contrast */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#08090c]/88 via-[#08090c]/20 to-[#08090c]/75 pointer-events-none" />

      {/* Top row: minimal wordmark + clean utility nav */}
      <header className="relative z-10 flex items-center justify-between gap-8">
        <div>
          <h1 className="font-display text-3xl lg:text-5xl font-semibold tracking-wide text-[#f6ebd4]">
            Trono de Cinzas
          </h1>
          <p className="mt-1 text-xs lg:text-sm text-[#c4b7a2]">
            100 chefes únicos · 5.000 pontos · WASD mover · Clique atacar · Espaço esquivar · Recorde: {save.highestBoss}/100
          </p>
        </div>

        <nav className="pointer-events-auto flex items-center gap-4 text-sm">
          <button
            type="button"
            onClick={onOpenTree}
            className="text-[#d6c9b4] hover:text-[#fff3d6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Constelação ({save.skillPoints})
          </button>
          <button
            type="button"
            onClick={onOpenRanking}
            className="text-[#d6c9b4] hover:text-[#fff3d6] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <Trophy className="w-3.5 h-3.5" />
            Ranking
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-[#d6c9b4] hover:text-[#fff3d6] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5" />
            Ajustes
          </button>
        </nav>
      </header>

      {/* Center flanks leave middle 3D hero showcase 100% unobstructed */}
      <div className="relative z-10 flex flex-1 items-center justify-between gap-6 my-6">
        {/* Left column: Hero class selector */}
        <aside className="pointer-events-auto w-full max-w-[320px] flex flex-col gap-3">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#b59f7a] mb-1.5">
              Modelo original
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSelectModel('ranger')}
                className={`px-3 py-2 rounded text-xs font-medium transition-all cursor-pointer ${
                  modelChoice === 'ranger'
                    ? 'obsidian-btn-primary'
                    : 'obsidian-btn opacity-85 hover:opacity-100'
                }`}
              >
                Guardiã (Ranger)
              </button>
              <button
                type="button"
                onClick={() => onSelectModel('elfo')}
                className={`px-3 py-2 rounded text-xs font-medium transition-all cursor-pointer ${
                  modelChoice === 'elfo'
                    ? 'obsidian-btn-primary'
                    : 'obsidian-btn opacity-85 hover:opacity-100'
                }`}
              >
                Elfo da Aurora
              </button>
            </div>
          </div>

          <p className="text-xs font-medium tracking-wider text-[#b59f7a] mt-1">
            Escolha sua classe
          </p>

          <div className="flex flex-col gap-2">
            {HERO_LIST.map((h) => {
              const active = h.id === selectedHero;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onSelectHero(h.id)}
                  className={`text-left px-4 py-3.5 rounded transition-all cursor-pointer ${
                    active
                      ? 'obsidian-panel border-[#d6ab61]/80'
                      : 'obsidian-surface opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span style={{ color: h.accentColor }}>{HERO_ICONS[h.id]}</span>
                      <span className="font-display text-base font-semibold text-[#f5ebd6]">
                        {h.name}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono-num text-[#b8a993]">
                      {ELEMENTS[h.primaryElement].name}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#a89b87]">{h.epithet}</p>
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPreviewAnim('attack')}
              className="obsidian-btn flex-1 px-3 py-1.5 rounded text-xs cursor-pointer"
            >
              Atacar
            </button>
            <button
              type="button"
              onClick={() => onPreviewAnim('special')}
              className="obsidian-btn flex-1 px-3 py-1.5 rounded text-xs cursor-pointer"
            >
              Especial
            </button>
            <button
              type="button"
              onClick={() => onPreviewAnim('dodge')}
              className="obsidian-btn flex-1 px-3 py-1.5 rounded text-xs cursor-pointer"
            >
              Esquiva
            </button>
          </div>
        </aside>

        {/* Right column: Selected Hero Skill & Stat Showcase */}
        <aside className="pointer-events-auto hidden md:flex w-full max-w-[330px] flex-col gap-4 obsidian-panel p-5 rounded">
          <div>
            <p className="text-xs text-[#b59f7a]">{hero.role}</p>
            <h2 className="font-display text-2xl text-[#f7eedc] mt-0.5">{hero.name}</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#beb29f]">{hero.description}</p>
          </div>

          <div className="grid grid-cols-3 gap-3 border-y border-[#c49e5c]/20 py-3 text-center">
            <div>
              <div className="font-mono-num text-sm font-semibold text-[#f3e5cb]">
                {hero.baseStats.hp}
              </div>
              <div className="text-[11px] text-[#9c8f7d]">Vida</div>
            </div>
            <div>
              <div className="font-mono-num text-sm font-semibold text-[#f3e5cb]">
                {Math.max(hero.baseStats.atk, hero.baseStats.mag)}
              </div>
              <div className="text-[11px] text-[#9c8f7d]">
                {hero.id === 'arcano' ? 'Magia' : 'Ataque'}
              </div>
            </div>
            <div>
              <div className="font-mono-num text-sm font-semibold text-[#f3e5cb]">
                {hero.baseStats.critChance}%
              </div>
              <div className="text-[11px] text-[#9c8f7d]">Crítico</div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-[#b59f7a]">Habilidades exclusivas</p>
            {hero.skills.map((sk) => (
              <div key={sk.id} className="flex items-start justify-between gap-2 text-xs">
                <div>
                  <span className="font-medium text-[#efe4cf]">{sk.name}</span>
                  <span className="text-[#8f8270]"> · {ELEMENTS[sk.element].name}</span>
                </div>
                <span className="font-mono-num text-[11px] text-[#9f917c] shrink-0">
                  [{sk.key}]
                </span>
              </div>
            ))}
          </div>

          <div className="text-xs text-[#a99b87] flex items-center gap-1.5 pt-1 border-t border-[#c49e5c]/15">
            <Shield className="w-3.5 h-3.5 text-[#c89b52] shrink-0" />
            <span className="truncate">{hero.passives[0].name}: {hero.passives[0].description}</span>
          </div>
        </aside>
      </div>

      {/* Bottom primary actions + quiet classic link */}
      <footer className="relative z-10 flex flex-wrap items-end justify-between gap-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStartRun}
            className="obsidian-btn-primary px-7 py-3 rounded font-display text-sm tracking-wider font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            Iniciar Tentativa
          </button>
          <button
            type="button"
            onClick={onOpenHub}
            className="obsidian-btn px-5 py-3 rounded text-sm font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Castle className="w-4 h-4" />
            Base Central
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-4 text-xs text-[#8f8270]">
          <span>Cinzas Eternas: <strong className="font-mono-num text-[#d8be8f]">{save.gold.toLocaleString('pt-BR')}</strong></span>
          <span>·</span>
          <a
            href="/ecos.html"
            className="hover:text-[#e8d6b3] underline underline-offset-4 transition-colors whitespace-nowrap"
          >
            Modo Exploração Clássico
          </a>
        </div>
      </footer>
    </div>
  );
};
