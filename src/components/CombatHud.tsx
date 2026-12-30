import React from 'react';
import {
  Backpack,
  Castle,
  Crosshair,
  Droplets,
  Flame,
  Heart,
  Moon,
  Mountain,
  Pause,
  Play,
  Settings,
  Shield,
  Snowflake,
  Sparkles,
  Sun,
  Swords,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { BossDef, CombatSnapshot, ElementId, GameSettings, HeroId, PermanentSave } from '../game/types';
import { HERO_CLASSES } from '../game/data/heroes';
import { ELEMENTS, STATUS_EFFECTS } from '../game/data/elements';
import { RARITIES } from '../game/data/items';

interface CombatHudProps {
  heroId: HeroId;
  boss: BossDef;
  snap: CombatSnapshot;
  save: PermanentSave;
  settings: GameSettings;
  onCastSkill: (key: '1' | '2' | '3' | '4') => void;
  onBasicAttack: () => void;
  onDodge: () => void;
  onBlock: () => void;
  onToggleLockOn: () => void;
  onUseHpPotion: () => void;
  onUseManaPotion: () => void;
  onToggleAuto: () => void;
  onCycleSpeed: () => void;
  onOpenInventory: () => void;
  onOpenTree: () => void;
  onOpenSettings: () => void;
  onReturnHub: () => void;
  onToggleMute: () => void;
}

const ELEMENT_ICONS: Record<ElementId, React.ReactNode> = {
  fogo: <Flame className="w-6 h-6" />,
  agua: <Droplets className="w-6 h-6" />,
  gelo: <Snowflake className="w-6 h-6" />,
  eletricidade: <Zap className="w-6 h-6" />,
  terra: <Mountain className="w-6 h-6" />,
  vento: <Wind className="w-6 h-6" />,
  luz: <Sun className="w-6 h-6" />,
  trevas: <Moon className="w-6 h-6" />,
};

export const CombatHud: React.FC<CombatHudProps> = ({
  heroId,
  boss,
  snap,
  save,
  settings,
  onCastSkill,
  onBasicAttack,
  onDodge,
  onBlock,
  onToggleLockOn,
  onUseHpPotion,
  onUseManaPotion,
  onToggleAuto,
  onCycleSpeed,
  onOpenInventory,
  onOpenTree,
  onOpenSettings,
  onReturnHub,
  onToggleMute,
}) => {
  const hero = HERO_CLASSES[heroId];
  const equippedWeapon = save.equippedByHero[heroId]?.arma;
  const hpPct = Math.max(0, Math.min(100, (snap.playerHp / Math.max(1, snap.playerMaxHp)) * 100));
  const manaPct = Math.max(0, Math.min(100, (snap.playerMana / Math.max(1, snap.playerMaxMana)) * 100));
  const bossPct = Math.max(0, Math.min(100, (snap.bossHp / Math.max(1, snap.bossMaxHp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (snap.runXp / Math.max(1, snap.runXpNext)) * 100));
  const muted = settings.musicVolume === 0 && settings.sfxVolume === 0;

  const skQ = hero.skills[0];
  const skE = hero.skills[1];
  const skF = hero.skills[2];

  const renderSkillSlot = (
    sk: typeof hero.skills[0] | undefined,
    hotkeyLabel: string,
    keyIndex: '1' | '2' | '3' | '4',
  ) => {
    if (!sk) return null;
    const cd = snap.skillCooldowns[sk.id] ?? 0;
    const maxCd = Math.max(0.1, snap.skillMaxCooldowns[sk.id] ?? sk.cooldown);
    const cdPct = Math.min(100, (cd / maxCd) * 100);
    const noMana = snap.playerMana < sk.manaCost;
    const eDef = ELEMENTS[sk.element];
    return (
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => onCastSkill(keyIndex)}
          title={`${sk.name} — ${sk.description} (${sk.manaCost} Mana)`}
          className={`relative w-14 h-14 lg:w-16 lg:h-16 rounded-md border-2 flex items-center justify-center transition-transform cursor-pointer overflow-hidden shadow-[0_6px_18px_rgba(0,0,0,0.65)] ${
            cd > 0 || noMana
              ? 'border-[#6d6250]/60 bg-[#0d1424]/90 opacity-75'
              : 'border-[#d6b36c] bg-gradient-to-b from-[#173664] to-[#0b1930] hover:scale-105 hover:border-[#f5dca0]'
          }`}
        >
          {/* Small top elemental diamond indicator */}
          <span
            className="absolute top-1 left-1 w-2 h-2 rotate-45"
            style={{ backgroundColor: eDef.color }}
          />
          <span style={{ color: '#e8f1ff' }}>{ELEMENT_ICONS[sk.element]}</span>
          {cd > 0 && (
            <div
              className="absolute inset-x-0 bottom-0 bg-black/72 flex items-center justify-center font-mono-num text-xs font-bold text-white"
              style={{ height: `${cdPct}%` }}
            >
              <span className="absolute inset-0 flex items-center justify-center">
                {cd.toFixed(1)}
              </span>
            </div>
          )}
        </button>
        <span className="text-[10px] font-medium tracking-wide text-[#f2e8d4] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
          {hotkeyLabel}
        </span>
      </div>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 lg:p-6 select-none">
      {/* Floating combat numbers */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {snap.floatingTexts.map((ft) => (
          <div
            key={ft.id}
            className="floating-combat-text absolute font-mono-num font-bold whitespace-nowrap"
            style={{
              left: `${ft.x}%`,
              top: `${ft.y}%`,
              color: ft.color,
              fontSize: `${Math.round((ft.isCrit ? 28 : 19) * ft.scale)}px`,
            }}
          >
            {ft.text}
            {ft.subtext && (
              <div className="text-[10px] font-sans font-medium text-center text-[#f4e7ce]">
                {ft.subtext}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Cinematic Banner */}
      {snap.bannerText && (
        <div className="cinematic-banner fixed top-24 left-1/2 -translate-x-1/2 text-center pointer-events-none">
          <div className="font-display text-2xl lg:text-3xl tracking-wider text-[#f8ecd1] drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]">
            {snap.bannerText}
          </div>
          {snap.bannerSub && (
            <div className="text-xs text-[#e0d3bd] mt-0.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              {snap.bannerSub}
            </div>
          )}
        </div>
      )}

      {/* TOP: Clean centered Boss Name + Slim Gold-Trimmed Crimson Bar */}
      <div className="relative flex items-start justify-center w-full pt-1">
        {snap.trialActive ? (
          <div className="w-full max-w-[520px] text-center">
            <div className="font-display text-xl lg:text-2xl text-[#f7ebd4] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              Desafio de DPS · {snap.trialRemaining.toFixed(1)}s
            </div>
            <div className="relative mt-2 h-3 bg-[#101218]/85 border border-[#c9a864] shadow-[0_4px_16px_rgba(0,0,0,0.65)]">
              <div
                className="h-full bg-gradient-to-r from-[#a16207] via-[#eab308] to-[#fde68a] transition-all duration-100"
                style={{ width: `${(snap.trialRemaining / 60) * 100}%` }}
              />
            </div>
            <div className="mt-1.5 text-xs font-mono-num text-[#f2e8d4] drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              {snap.trialDps.toLocaleString('pt-BR')} DPS · Total {snap.trialTotalDamage.toLocaleString('pt-BR')} · Crít. {snap.trialMaxCrit.toLocaleString('pt-BR')}
            </div>
          </div>
        ) : (
          <div className="w-full max-w-[660px] text-center">
            <h2 className="font-display text-2xl lg:text-3xl font-medium tracking-wide text-[#faf2e1] drop-shadow-[0_3px_12px_rgba(0,0,0,0.88)]">
              {boss.name}
            </h2>
            <div className="relative mt-2 flex items-center">
              {/* Left diamond end-cap */}
              <div className="w-2.5 h-2.5 rotate-45 bg-[#f4ead2] border border-[#6e5628] -mr-1.5 z-10 shrink-0" />
              {/* Wide slim crimson HP bar */}
              <div className="relative flex-1 h-3.5 bg-[#0e1015]/88 border border-[#c8ab6c] overflow-hidden shadow-[0_4px_16px_rgba(0,0,0,0.7)]">
                <div
                  className="h-full bg-gradient-to-b from-[#e05252] via-[#b8252f] to-[#7c121b] transition-all duration-100"
                  style={{ width: `${bossPct}%` }}
                />
                {/* Phase divider ticks */}
                {snap.bossTotalPhases >= 2 && (
                  <div className="absolute top-0 bottom-0 left-1/2 w-px bg-[#f4ead2]/65" />
                )}
                {snap.bossTotalPhases === 3 && (
                  <>
                    <div className="absolute top-0 bottom-0 left-[34%] w-px bg-[#f4ead2]/55" />
                    <div className="absolute top-0 bottom-0 left-[68%] w-px bg-[#f4ead2]/55" />
                  </>
                )}
              </div>
              {/* Right diamond end-cap */}
              <div className="w-2.5 h-2.5 rotate-45 bg-[#f4ead2] border border-[#6e5628] -ml-1.5 z-10 shrink-0" />
            </div>

            {/* Quiet subtitle / cast warning */}
            <div className="mt-1 flex items-center justify-center gap-3 text-[11px] text-[#f0e6d2]/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              {snap.bossCasting ? (
                <span className="text-[#fde047] font-medium">
                  {snap.bossCasting.name} — Interrompa ou esquive!
                </span>
              ) : (
                <>
                  <span>Arena {boss.number}/100</span>
                  <span>·</span>
                  <span>
                    Fraqueza: <strong style={{ color: ELEMENTS[boss.weakness].color }}>{ELEMENTS[boss.weakness].name}</strong>
                  </span>
                </>
              )}
              {snap.bossStatuses.slice(0, 3).map((s) => (
                <span
                  key={s.id}
                  className="font-mono-num text-[10px] font-semibold"
                  style={{ color: STATUS_EFFECTS[s.id].color }}
                >
                  {STATUS_EFFECTS[s.id].short}{s.stacks > 1 ? `×${s.stacks}` : ''}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Quiet top-right utility icons */}
        <div className="pointer-events-auto absolute right-0 top-0 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLockOn}
            title="Travar Alvo (Tab) · Câmera livre (L) · Correr (Shift) · Pular (C)"
            className={`p-2 rounded cursor-pointer ${
              Boolean(snap.cameraLocked) ? 'obsidian-btn-primary' : 'obsidian-btn'
            }`}
          >
            <Crosshair className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleAuto}
            title={settings.autoCombat ? 'Desligar Auto' : 'Ligar Auto'}
            className={`p-2 rounded cursor-pointer ${
              settings.autoCombat ? 'obsidian-btn-primary' : 'obsidian-btn'
            }`}
          >
            {settings.autoCombat ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onCycleSpeed}
            title="Velocidade"
            className="obsidian-btn px-2 py-2 rounded font-mono-num text-[11px] cursor-pointer"
          >
            {settings.combatSpeed}x
          </button>
          <button type="button" onClick={onOpenInventory} title="Inventário (I)" className="obsidian-btn p-2 rounded cursor-pointer">
            <Backpack className="w-4 h-4" />
          </button>
          <button type="button" onClick={onOpenTree} title="Constelação (K)" className="obsidian-btn px-2 py-2 rounded text-[11px] font-mono-num flex items-center gap-1 cursor-pointer">
            <Sparkles className="w-3.5 h-3.5 text-[#d6ab61]" />
            {save.skillPoints}
          </button>
          <button type="button" onClick={onToggleMute} title="Som" className="obsidian-btn p-2 rounded cursor-pointer">
            {muted ? <VolumeX className="w-4 h-4 text-[#a89b87]" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button type="button" onClick={onOpenSettings} title="Ajustes" className="obsidian-btn p-2 rounded cursor-pointer">
            <Settings className="w-4 h-4" />
          </button>
          <button type="button" onClick={onReturnHub} title="Base Central" className="obsidian-btn p-2 rounded cursor-pointer">
            <Castle className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Combo Indicator (right side, unobtrusive) */}
      {snap.comboCount >= 2 && (
        <div className="fixed right-8 top-1/3 text-right pointer-events-none">
          <div className="font-display text-4xl font-bold text-[#fde68a] drop-shadow-[0_4px_12px_rgba(0,0,0,0.95)] font-mono-num">
            {snap.comboCount}×
          </div>
          <div className="text-xs tracking-wider text-[#f2e8d4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            Combo
          </div>
        </div>
      )}

      {/* BOTTOM BAR: Matches Reference Screenshot Framing (Red HP Globe | Diamond Level + 6 Action Slots + XP | Weapon/Mana Medallion) */}
      <div className="flex items-end justify-between gap-4 w-full">
        {/* Bottom-left: Ornate Gold-Rimmed Red Liquid HP Globe + Circular Status Badges */}
        <div className="flex items-start gap-2">
          <div className="relative w-28 h-28 lg:w-32 lg:h-32 rounded-full border-[3px] border-[#d6b36c] bg-[#140709] overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.85),inset_0_0_24px_rgba(0,0,0,0.95)] shrink-0">
            <div
              className="absolute inset-x-0 bottom-0 transition-all duration-150"
              style={{
                height: `${hpPct}%`,
                background: 'linear-gradient(180deg, #e03131 0%, #9b121b 58%, #47060b 100%)',
              }}
            >
              <div className="globe-wave absolute -top-1.5 left-0 w-[200%] h-3 bg-[#ff8787]/40 rounded-[50%]" />
            </div>
            {snap.playerShield > 0 && (
              <div className="absolute inset-0 rounded-full border-4 border-[#93c5fd]/80 pointer-events-none" />
            )}
            <div className="absolute top-3 left-5 w-9 h-4 rounded-full bg-white/20 -rotate-30 pointer-events-none" />
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              <span className="font-display text-2xl lg:text-3xl font-bold text-white leading-none">
                {Math.round(snap.playerHp)}
              </span>
              <span className="text-[11px] font-mono-num text-[#f4cccc] mt-0.5">
                de {snap.playerMaxHp}
              </span>
            </div>
          </div>

          {/* Circular Status & Potion badges tucked cleanly next to HP globe */}
          <div className="pointer-events-auto flex flex-col gap-1.5 pt-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onUseHpPotion}
                disabled={save.potions <= 0}
                title="Poção de Vida [R]"
                className="relative w-9 h-9 rounded-full border border-[#d6b36c]/80 bg-[#2a0d12]/90 flex items-center justify-center cursor-pointer hover:scale-105 disabled:opacity-40"
              >
                <Heart className="w-4 h-4 text-[#ef4444] fill-[#ef4444]/40" />
                <span className="absolute -bottom-1 -right-1 text-[9px] font-mono-num bg-[#0b0e14] border border-[#c8ab6c]/70 rounded-full px-1 text-[#f4e8ce]">
                  {save.potions}
                </span>
              </button>
              <button
                type="button"
                onClick={onUseManaPotion}
                disabled={save.manaPotions <= 0}
                title="Poção de Mana [T]"
                className="relative w-9 h-9 rounded-full border border-[#d6b36c]/80 bg-[#0d1c33]/90 flex items-center justify-center cursor-pointer hover:scale-105 disabled:opacity-40"
              >
                <Droplets className="w-4 h-4 text-[#60a5fa] fill-[#60a5fa]/40" />
                <span className="absolute -bottom-1 -right-1 text-[9px] font-mono-num bg-[#0b0e14] border border-[#c8ab6c]/70 rounded-full px-1 text-[#d5e8fc]">
                  {save.manaPotions}
                </span>
              </button>
            </div>
            {snap.playerStatuses.length > 0 && (
              <div className="flex items-center gap-1.5">
                {snap.playerStatuses.slice(0, 4).map((s) => (
                  <div
                    key={s.id}
                    className="w-7 h-7 rounded-full border border-[#d6b36c]/80 bg-[#10141e]/90 flex items-center justify-center text-[9px] font-mono-num font-bold"
                    style={{ color: STATUS_EFFECTS[s.id].color }}
                    title={STATUS_EFFECTS[s.id].name}
                  >
                    {Math.ceil(s.remaining)}s
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom-center: Gold Diamond Level Badge + 6-Slot Action Bar + Thin XP Bar */}
        <div className="pointer-events-auto flex flex-col items-center gap-2 flex-1 max-w-[540px]">
          {/* Centered Diamond Level Badge */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rotate-45 border-2 border-[#d6b36c] bg-[#0e1420] flex items-center justify-center shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
              <span className="-rotate-45 font-display text-sm font-bold text-[#f8ebd0]">
                {snap.runLevel}
              </span>
            </div>
            <span className="text-xs font-medium text-[#f2e8d4] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              Nível {snap.runLevel}
            </span>
          </div>

          {/* Sleek 6-Slot Action Bar */}
          <div className="flex items-end justify-center gap-2.5 lg:gap-3">
            {/* Clique: Basic Attack */}
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={onBasicAttack}
                title="Ataque Básico / Combo"
                className="w-14 h-14 lg:w-16 lg:h-16 rounded-md border-2 border-[#d6b36c]/90 bg-gradient-to-b from-[#232b38] to-[#0f141c] flex items-center justify-center hover:scale-105 hover:border-[#f5dca0] cursor-pointer shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
              >
                <Swords className="w-6 h-6 text-[#f5eedc]" />
              </button>
              <span className="text-[10px] font-medium text-[#f2e8d4] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                Clique
              </span>
            </div>

            {/* Direito: Parry / Guard */}
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={onBlock}
                disabled={snap.blockCooldown > 0}
                title="Aparar / Guarda (Clique direito rápido)"
                className={`relative w-14 h-14 lg:w-16 lg:h-16 rounded-md border-2 flex items-center justify-center cursor-pointer overflow-hidden shadow-[0_6px_18px_rgba(0,0,0,0.65)] ${
                  snap.blockCooldown > 0
                    ? 'border-[#6d6250]/60 bg-[#0d1424]/90 opacity-75'
                    : 'border-[#d6b36c] bg-gradient-to-b from-[#1a3e73] to-[#0c1c36] hover:scale-105'
                }`}
              >
                <Shield className="w-6 h-6 text-[#e4efff]" />
                {snap.blockCooldown > 0 && (
                  <div className="absolute inset-0 bg-black/70 flex items-center justify-center font-mono-num text-xs font-bold text-white">
                    {snap.blockCooldown.toFixed(1)}
                  </div>
                )}
              </button>
              <span className="text-[10px] font-medium text-[#f2e8d4] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                Direito
              </span>
            </div>

            {renderSkillSlot(skQ, 'Q', '1')}
            {renderSkillSlot(skE, 'E', '2')}
            {renderSkillSlot(skF, 'F', '3')}

            {/* Espaço: Dodge Roll */}
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={onDodge}
                disabled={snap.dodgeCooldown > 0}
                title="Esquiva com invulnerabilidade"
                className={`relative w-14 h-14 lg:w-16 lg:h-16 rounded-md border-2 flex items-center justify-center cursor-pointer overflow-hidden shadow-[0_6px_18px_rgba(0,0,0,0.65)] ${
                  snap.dodgeCooldown > 0
                    ? 'border-[#6d6250]/60 bg-[#0d1424]/90 opacity-75'
                    : 'border-[#d6b36c] bg-gradient-to-b from-[#334155] to-[#111827] hover:scale-105'
                }`}
              >
                <Wind className="w-6 h-6 text-[#f2f6fb]" />
                {snap.dodgeCooldown > 0 && (
                  <div className="absolute inset-0 bg-black/70 flex items-center justify-center font-mono-num text-xs font-bold text-white">
                    {snap.dodgeCooldown.toFixed(1)}
                  </div>
                )}
              </button>
              <span className="text-[10px] font-medium text-[#f2e8d4] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                Espaço
              </span>
            </div>
          </div>

          {/* Thin Gold XP Bar along the bottom edge */}
          <div className="w-full h-1.5 bg-[#0c0d11]/90 border border-[#c49e5c]/50 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#b47b2b] via-[#e2b44e] to-[#fef08a] transition-all duration-200"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>

        {/* Bottom-right: Ornate Gold-Rimmed Weapon / Mana Medallion */}
        <div className="flex flex-col items-center shrink-0">
          <div className="relative w-28 h-28 lg:w-32 lg:h-32 rounded-full border-[3px] border-[#d6b36c] bg-[#081020] overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.85),inset_0_0_24px_rgba(0,0,0,0.95)] flex items-center justify-center">
            <div
              className="absolute inset-x-0 bottom-0 transition-all duration-150"
              style={{
                height: `${manaPct}%`,
                background: 'linear-gradient(180deg, #2563eb 0%, #1d4ed8 55%, #0a1936 100%)',
              }}
            >
              <div className="globe-wave absolute -top-1.5 left-0 w-[200%] h-3 bg-[#93c5fd]/35 rounded-[50%]" />
            </div>
            <div className="relative z-10 flex flex-col items-center text-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              <Swords
                className="w-9 h-9 -rotate-12"
                style={{ color: equippedWeapon ? RARITIES[equippedWeapon.rarity].color : '#e2e8f0' }}
              />
              <span className="font-mono-num text-[11px] font-bold text-[#e5f0ff] mt-0.5">
                {Math.round(snap.playerMana)} MP
              </span>
            </div>
          </div>
          <span className="mt-1 px-2.5 py-0.5 rounded-sm bg-[#0c111b]/90 border border-[#c49e5c]/55 text-[10px] font-medium text-[#f2e8d4] max-w-[140px] truncate">
            {equippedWeapon?.name ?? hero.name}
          </span>
        </div>
      </div>
    </div>
  );
};
