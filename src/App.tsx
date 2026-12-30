import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CombatSnapshot,
  EquipSlot,
  EquipmentItem,
  GameMode,
  GameSettings,
  GemItem,
  HeroId,
  HubStation,
  PermanentSave,
  RunBoon,
  RunState,
} from './game/types';
import {
  computeHeroStats,
  createNewRun,
  loadSave,
  persistSave,
  resetAllSave,
} from './game/storage';
import { getBoss } from './game/data/bosses';
import { RUN_BOON_POOL } from './game/data/heroes';
import {
  generateEquipment,
  generateGem,
  getUpgradeCost,
  nextItemId,
} from './game/data/items';
import { audioEngine } from './game/audio/AudioEngine';
import { GameViewport, GameViewportHandle } from './game/three/GameViewport';
import { LobbyOverlay } from './components/LobbyOverlay';
import { CombatHud } from './components/CombatHud';
import { HubDock } from './components/HubDock';
import { ConstellationModal } from './components/ConstellationModal';
import { InventoryModal, InventoryTab } from './components/InventoryModal';
import { RankingModal } from './components/RankingModal';
import { DeathVictoryModal, PostBossModal, SettingsModal } from './components/GameModals';

const EMPTY_SNAP: CombatSnapshot = {
  playerHp: 1200,
  playerMaxHp: 1200,
  playerMana: 240,
  playerMaxMana: 240,
  playerShield: 0,
  playerStatuses: [],
  bossHp: 1650,
  bossMaxHp: 1650,
  bossPhase: 1,
  bossTotalPhases: 2,
  bossStatuses: [],
  bossCasting: null,
  skillCooldowns: {},
  skillMaxCooldowns: {},
  dodgeCooldown: 0,
  blockCooldown: 0,
  comboCount: 0,
  comboTimer: 0,
  runLevel: 1,
  runXp: 0,
  runXpNext: 120,
  elapsed: 0,
  bannerText: null,
  bannerSub: null,
  floatingTexts: [],
  fps: 60,
  cameraLocked: false,
  trialActive: false,
  trialRemaining: 60,
  trialTotalDamage: 0,
  trialDps: 0,
  trialMaxCrit: 0,
  trialAttacks: 0,
  trialCombos: 0,
};

function pickThreeBoons(): RunBoon[] {
  const pool = [...RUN_BOON_POOL];
  const out: RunBoon[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

export default function App() {
  const [save, setSave] = useState<PermanentSave>(() => loadSave());
  const [mode, setMode] = useState<GameMode>('lobby');
  const [run, setRun] = useState<RunState>(() => createNewRun(loadSave().selectedHero));
  const [snap, setSnap] = useState<CombatSnapshot>(EMPTY_SNAP);
  const [hoveredStation, setHoveredStation] = useState<string | null>(null);

  // Modals
  const [invOpen, setInvOpen] = useState<{ open: boolean; tab: InventoryTab }>({ open: false, tab: 'equipamento' });
  const [treeOpen, setTreeOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Post-boss reward state
  const [lastLoot, setLastLoot] = useState<EquipmentItem[]>([]);
  const [boonChoices, setBoonChoices] = useState<RunBoon[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const viewportRef = useRef<GameViewportHandle>(null);

  const updateSave = useCallback((fn: (prev: PermanentSave) => PermanentSave) => {
    setSave((prev) => {
      const next = fn(prev);
      persistSave(next);
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  // Sync audio volumes with saved settings
  useEffect(() => {
    audioEngine.setVolumes(save.settings.musicVolume, save.settings.sfxVolume);
  }, [save.settings.musicVolume, save.settings.sfxVolume]);

  const currentHeroId = save.selectedHero;
  const currentBoss = useMemo(() => getBoss(run.arenaNumber), [run.arenaNumber]);
  const { stats: heroStats } = useMemo(
    () => computeHeroStats(save, currentHeroId, mode === 'combat' || mode === 'postBoss' ? run : null),
    [save, currentHeroId, mode, run],
  );
  const weaponRarity = save.equippedByHero[currentHeroId]?.arma?.rarity ?? 'incomum';

  // Keyboard bindings for PC ARPG combat & quick panels
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'Escape') {
        setInvOpen((p) => ({ ...p, open: false }));
        setTreeOpen(false);
        setRankingOpen(false);
        setSettingsOpen(false);
        return;
      }
      if (e.key.toLowerCase() === 'i') {
        setInvOpen((p) => ({ open: !p.open, tab: 'equipamento' }));
        return;
      }
      if (e.key.toLowerCase() === 'k') {
        setTreeOpen((v) => !v);
        return;
      }
      if (mode !== 'combat' && mode !== 'trial') return;
      const lower = e.key.toLowerCase();
      if (e.key === '1' || lower === 'q') {
        viewportRef.current?.castSkill('1');
      } else if (e.key === '2' || lower === 'e') {
        viewportRef.current?.castSkill('2');
      } else if (e.key === '3' || lower === 'f') {
        viewportRef.current?.castSkill('3');
      } else if (e.key === '4') {
        viewportRef.current?.castSkill('4');
      } else if (e.code === 'Space') {
        e.preventDefault();
        viewportRef.current?.dodge();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        viewportRef.current?.toggleLockOn();
      } else if (lower === 'r') {
        handleUsePotion('hp');
      } else if (lower === 't') {
        handleUsePotion('mana');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSelectHero = (heroId: HeroId) => {
    audioEngine.ensureStarted();
    audioEngine.playUiClick();
    updateSave((s) => ({ ...s, selectedHero: heroId }));
  };

  const handleStartRun = () => {
    audioEngine.ensureStarted();
    audioEngine.playUiClick();
    const freshRun = createNewRun(currentHeroId);
    setRun(freshRun);
    updateSave((s) => ({ ...s, totalRuns: s.totalRuns + 1 }));
    setMode('combat');
  };

  const handleStartTrial = () => {
    audioEngine.ensureStarted();
    audioEngine.playUiClick();
    setMode('trial');
  };

  const handleUsePotion = (kind: 'hp' | 'mana') => {
    if (kind === 'hp') {
      if (save.potions <= 0) return;
      if (viewportRef.current?.drinkHpPotion()) {
        updateSave((s) => ({ ...s, potions: Math.max(0, s.potions - 1) }));
      }
    } else {
      if (save.manaPotions <= 0) return;
      if (viewportRef.current?.drinkManaPotion()) {
        updateSave((s) => ({ ...s, manaPotions: Math.max(0, s.manaPotions - 1) }));
      }
    }
  };

  const handleBossDefeated = useCallback(() => {
    const boss = getBoss(run.arenaNumber);
    // Drop 1–3 items (milestone bosses drop guaranteed higher rarity + gem)
    const dropCount = boss.isMilestone ? 3 : Math.random() < 0.55 ? 2 : 1;
    const dropped: EquipmentItem[] = [];
    for (let i = 0; i < dropCount; i++) {
      dropped.push(
        generateEquipment(boss.number, {
          heroHint: currentHeroId,
          minRarity: boss.isMilestone ? 'lendario' : boss.tier === 'lendario' ? 'epico' : undefined,
        }),
      );
    }
    const maybeGem = Math.random() < (boss.isMilestone ? 1 : 0.35) ? generateGem(boss.number) : null;

    viewportRef.current?.spawnLootDrops(dropped.map((d) => d.rarity));
    setLastLoot(dropped);
    setBoonChoices(pickThreeBoons());

    // Grant permanent rewards & advance XP
    updateSave((s) => ({
      ...s,
      gold: s.gold + boss.goldReward,
      shards: s.shards + boss.shardReward,
      essences: s.essences + (boss.isMilestone ? 4 : 1),
      skillPoints: s.skillPoints + boss.skillPointReward,
      totalSkillPointsEarned: s.totalSkillPointsEarned + boss.skillPointReward,
      highestBoss: Math.max(s.highestBoss, boss.number),
      totalKills: s.totalKills + 1,
      unlockedTrialRanked: s.unlockedTrialRanked || boss.number >= 100,
      inventory: [...dropped, ...s.inventory].slice(0, 60),
      gems: maybeGem ? [maybeGem, ...s.gems].slice(0, 30) : s.gems,
    }));

    setRun((r) => {
      let xp = r.xp + boss.xpReward;
      let level = r.level;
      let xpNext = r.xpNext;
      while (xp >= xpNext) {
        xp -= xpNext;
        level += 1;
        xpNext = Math.round(xpNext * 1.28);
      }
      return {
        ...r,
        level,
        xp,
        xpNext,
        tempGold: r.tempGold + boss.goldReward,
        tempDefeated: r.tempDefeated + 1,
      };
    });

    if (boss.number >= 100) {
      setMode('victory');
    } else {
      window.setTimeout(() => setMode('postBoss'), 1350);
    }
  }, [run.arenaNumber, currentHeroId, updateSave]);

  const handlePlayerDefeated = useCallback(() => {
    window.setTimeout(() => setMode('death'), 900);
  }, []);

  const handleTrialFinished = useCallback(
    (metrics: {
      totalDamage: number;
      avgDps: number;
      maxCrit: number;
      attackSpeed: number;
      combos: number;
    }) => {
      const weaponName = save.equippedByHero[currentHeroId]?.arma?.name ?? 'Lâmina Básica';
      const rec = {
        id: nextItemId('dps'),
        heroId: currentHeroId,
        date: new Date().toISOString().slice(0, 10),
        season: 'Temporada I',
        totalDamage: metrics.totalDamage,
        avgDps: metrics.avgDps,
        maxCrit: metrics.maxCrit,
        attackSpeed: metrics.attackSpeed,
        combos: metrics.combos,
        weaponName,
        nodesUnlocked: save.unlockedNodes.length,
      };
      updateSave((s) => ({
        ...s,
        leaderboard: [rec, ...s.leaderboard].sort((a, b) => b.avgDps - a.avgDps).slice(0, 40),
      }));
      showToast(`Teste concluído: ${metrics.avgDps.toLocaleString('pt-BR')} DPS médio!`);
      setMode('hub');
      setRankingOpen(true);
    },
    [currentHeroId, save.equippedByHero, save.unlockedNodes.length, updateSave, showToast],
  );

  const handlePickBoonAndNext = (boon: RunBoon) => {
    audioEngine.playUiClick();
    setRun((r) => ({
      ...r,
      arenaNumber: Math.min(100, r.arenaNumber + 1),
      boons: [...r.boons, boon],
    }));
    setMode('combat');
  };

  const handleHubStation = (st: HubStation) => {
    audioEngine.ensureStarted();
    audioEngine.playUiClick();
    switch (st) {
      case 'portal':
        handleStartRun();
        break;
      case 'ferreiro':
        setInvOpen({ open: true, tab: 'ferreiro' });
        break;
      case 'comerciante':
        setInvOpen({ open: true, tab: 'comerciante' });
        break;
      case 'mestre':
        setTreeOpen(true);
        break;
      case 'alquimista':
        setInvOpen({ open: true, tab: 'alquimista' });
        break;
      case 'bau':
        setInvOpen({ open: true, tab: 'bau' });
        break;
      case 'treinamento':
        handleStartTrial();
        break;
      case 'ranking':
        setRankingOpen(true);
        break;
    }
  };

  // Inventory & crafting actions
  const handleEquip = (item: EquipmentItem) => {
    audioEngine.playUiClick();
    updateSave((s) => {
      const heroEq = { ...(s.equippedByHero[s.selectedHero] ?? {}) };
      const prev = heroEq[item.slot];
      heroEq[item.slot] = item;
      const inv = s.inventory.filter((x) => x.id !== item.id);
      if (prev) inv.unshift(prev);
      return {
        ...s,
        equippedByHero: { ...s.equippedByHero, [s.selectedHero]: heroEq },
        inventory: inv,
      };
    });
    showToast(`Equipado: ${item.name}`);
  };

  const handleUnequip = (slot: EquipSlot) => {
    updateSave((s) => {
      const heroEq = { ...(s.equippedByHero[s.selectedHero] ?? {}) };
      const item = heroEq[slot];
      if (!item) return s;
      delete heroEq[slot];
      return {
        ...s,
        equippedByHero: { ...s.equippedByHero, [s.selectedHero]: heroEq },
        inventory: [item, ...s.inventory],
      };
    });
  };

  const handleSalvage = (item: EquipmentItem) => {
    audioEngine.playUiClick();
    updateSave((s) => ({
      ...s,
      gold: s.gold + item.sellValue,
      shards: s.shards + 2,
      essences: s.essences + 1,
      inventory: s.inventory.filter((x) => x.id !== item.id),
    }));
    showToast(`Reciclado: +${item.sellValue} Cinzas`);
  };

  const mutateItem = (item: EquipmentItem, isEquipped: boolean, mutator: (it: EquipmentItem) => EquipmentItem) => {
    updateSave((s) => {
      if (isEquipped) {
        const heroEq = { ...(s.equippedByHero[s.selectedHero] ?? {}) };
        if (heroEq[item.slot]) heroEq[item.slot] = mutator({ ...heroEq[item.slot]! });
        return { ...s, equippedByHero: { ...s.equippedByHero, [s.selectedHero]: heroEq } };
      }
      return {
        ...s,
        inventory: s.inventory.map((x) => (x.id === item.id ? mutator({ ...x }) : x)),
      };
    });
  };

  const handleUpgrade = (item: EquipmentItem, isEquipped: boolean) => {
    const cost = getUpgradeCost(item);
    if (item.upgrade >= 15 || save.gold < cost.gold || save.shards < cost.shards) return;
    audioEngine.playLootDrop('raro');
    updateSave((s) => ({ ...s, gold: s.gold - cost.gold, shards: s.shards - cost.shards }));
    mutateItem(item, isEquipped, (it) => ({ ...it, upgrade: it.upgrade + 1 }));
    showToast(`Aprimorado para +${item.upgrade + 1}!`);
  };

  const handleEnchant = (item: EquipmentItem, isEquipped: boolean) => {
    if (save.essences < 3) return;
    const enchants: Array<{ label: string; stat: 'atk' | 'mag' | 'critChance' | 'elemDmg' | 'lifesteal'; val: number }> = [
      { label: 'Fúria Ancestral', stat: 'atk', val: 18 + item.level * 2 },
      { label: 'Mente Astral', stat: 'mag', val: 20 + item.level * 2 },
      { label: 'Lâmina Precisa', stat: 'critChance', val: 5 },
      { label: 'Aura Elemental', stat: 'elemDmg', val: 14 },
      { label: 'Sede Eterna', stat: 'lifesteal', val: 4 },
    ];
    const pick = enchants[Math.floor(Math.random() * enchants.length)];
    audioEngine.playLootDrop('epico');
    updateSave((s) => ({ ...s, essences: s.essences - 3 }));
    mutateItem(item, isEquipped, (it) => ({
      ...it,
      enchantment: { label: pick.label, stat: pick.stat, value: pick.val },
    }));
    showToast(`Encantado: ${pick.label}`);
  };

  const handleSocketGem = (item: EquipmentItem, gem: GemItem, isEquipped: boolean) => {
    audioEngine.playLootDrop('lendario');
    updateSave((s) => ({
      ...s,
      gems: s.gems.filter((g) => g.id !== gem.id),
    }));
    mutateItem(item, isEquipped, (it) => ({ ...it, socket: gem }));
    showToast(`Engastado: ${gem.name}`);
  };

  const handleCraft = (slot: EquipSlot) => {
    if (save.gold < 50 || save.shards < 4) return;
    const crafted = generateEquipment(Math.max(1, save.highestBoss), {
      slot,
      heroHint: currentHeroId,
      minRarity: 'raro',
    });
    audioEngine.playLootDrop(crafted.rarity);
    updateSave((s) => ({
      ...s,
      gold: s.gold - 50,
      shards: s.shards - 4,
      inventory: [crafted, ...s.inventory],
    }));
    showToast(`Forjado: ${crafted.name}`);
  };

  const handleBuyItem = (item: EquipmentItem) => {
    const price = item.sellValue * 2;
    if (save.gold < price) return;
    audioEngine.playLootDrop(item.rarity);
    updateSave((s) => ({
      ...s,
      gold: s.gold - price,
      inventory: [item, ...s.inventory],
      merchantStock: [
        ...s.merchantStock.filter((x) => x.id !== item.id),
        generateEquipment(Math.max(2, s.highestBoss + 2)),
      ],
    }));
    showToast(`Comprado: ${item.name}`);
  };

  const handleBuyPotion = (kind: 'hp' | 'mana') => {
    const price = kind === 'hp' ? 35 : 30;
    if (save.gold < price) return;
    audioEngine.playUiClick();
    updateSave((s) => ({
      ...s,
      gold: s.gold - price,
      potions: kind === 'hp' ? s.potions + 1 : s.potions,
      manaPotions: kind === 'mana' ? s.manaPotions + 1 : s.manaPotions,
    }));
  };

  const handleMoveStash = (item: EquipmentItem, toStash: boolean) => {
    updateSave((s) =>
      toStash
        ? {
            ...s,
            inventory: s.inventory.filter((x) => x.id !== item.id),
            stash: [item, ...s.stash],
          }
        : {
            ...s,
            stash: s.stash.filter((x) => x.id !== item.id),
            inventory: [item, ...s.inventory],
          },
    );
  };

  const handleSettingsChange = (next: GameSettings) => {
    updateSave((s) => ({ ...s, settings: next }));
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#08090c]">
      {/* Isolated persistent WebGL 3D Viewport */}
      <GameViewport
        ref={viewportRef}
        mode={mode}
        heroId={currentHeroId}
        weaponRarity={weaponRarity}
        heroStats={heroStats}
        boss={currentBoss}
        runLevel={run.level}
        runXp={run.xp}
        runXpNext={run.xpNext}
        settings={save.settings}
        unlockedNodes={save.unlockedNodes}
        uiBlocked={invOpen.open || treeOpen || rankingOpen || settingsOpen}
        onSnapshot={setSnap}
        onBossDefeated={handleBossDefeated}
        onPlayerDefeated={handlePlayerDefeated}
        onTrialFinished={handleTrialFinished}
        onHubStationClick={handleHubStation}
        onHubStationHover={setHoveredStation}
      />

      {/* Mode Overlays */}
      {mode === 'lobby' && (
        <LobbyOverlay
          save={save}
          selectedHero={currentHeroId}
          modelChoice={save.settings.modelChoice}
          onSelectHero={handleSelectHero}
          onSelectModel={(m) => {
            audioEngine.ensureStarted();
            audioEngine.playUiClick();
            handleSettingsChange({ ...save.settings, modelChoice: m });
          }}
          onStartRun={handleStartRun}
          onOpenHub={() => { audioEngine.ensureStarted(); setMode('hub'); }}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenRanking={() => setRankingOpen(true)}
          onOpenTree={() => setTreeOpen(true)}
          onPreviewAnim={(anim) => viewportRef.current?.previewAnim(anim)}
        />
      )}

      {mode === 'hub' && (
        <HubDock
          save={save}
          hoveredLabel={hoveredStation}
          onStation={handleHubStation}
          onOpenInventory={() => setInvOpen({ open: true, tab: 'equipamento' })}
          onBackLobby={() => setMode('lobby')}
        />
      )}

      {(mode === 'combat' || mode === 'trial') && (
        <CombatHud
          heroId={currentHeroId}
          boss={currentBoss}
          snap={snap}
          save={save}
          settings={save.settings}
          onCastSkill={(k) => viewportRef.current?.castSkill(k)}
          onBasicAttack={() => viewportRef.current?.basicAttack()}
          onDodge={() => viewportRef.current?.dodge()}
          onBlock={() => viewportRef.current?.block()}
          onToggleLockOn={() => viewportRef.current?.toggleLockOn()}
          onUseHpPotion={() => handleUsePotion('hp')}
          onUseManaPotion={() => handleUsePotion('mana')}
          onToggleAuto={() =>
            handleSettingsChange({ ...save.settings, autoCombat: !save.settings.autoCombat })
          }
          onCycleSpeed={() => {
            const next: 1 | 1.5 | 2 =
              save.settings.combatSpeed === 1 ? 1.5 : save.settings.combatSpeed === 1.5 ? 2 : 1;
            handleSettingsChange({ ...save.settings, combatSpeed: next });
          }}
          onOpenInventory={() => setInvOpen({ open: true, tab: 'equipamento' })}
          onOpenTree={() => setTreeOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onReturnHub={() => setMode('hub')}
          onToggleMute={() => {
            const mute = save.settings.musicVolume > 0 || save.settings.sfxVolume > 0;
            handleSettingsChange({
              ...save.settings,
              musicVolume: mute ? 0 : 0.45,
              sfxVolume: mute ? 0 : 0.72,
            });
          }}
        />
      )}

      {mode === 'postBoss' && (
        <PostBossModal
          boss={currentBoss}
          loot={lastLoot}
          boons={boonChoices}
          onPickBoonAndNext={handlePickBoonAndNext}
          onEquipLoot={handleEquip}
          onReturnHub={() => setMode('hub')}
        />
      )}

      {(mode === 'death' || mode === 'victory') && (
        <DeathVictoryModal
          kind={mode}
          arenaReached={run.arenaNumber}
          save={save}
          onReturnHub={() => setMode('hub')}
          onNewRun={handleStartRun}
          onOpenTrial={handleStartTrial}
        />
      )}

      {/* Modals */}
      {invOpen.open && (
        <InventoryModal
          save={save}
          initialTab={invOpen.tab}
          onClose={() => setInvOpen((p) => ({ ...p, open: false }))}
          onEquip={handleEquip}
          onUnequip={handleUnequip}
          onSalvage={handleSalvage}
          onUpgrade={handleUpgrade}
          onEnchant={handleEnchant}
          onSocketGem={handleSocketGem}
          onCraft={handleCraft}
          onBuyItem={handleBuyItem}
          onBuyPotion={handleBuyPotion}
          onMoveStash={handleMoveStash}
        />
      )}

      {treeOpen && (
        <ConstellationModal
          save={save}
          onClose={() => setTreeOpen(false)}
          onUnlockPath={(ids, totalCost) => {
            if (save.skillPoints < totalCost) return;
            audioEngine.playLootDrop('lendario');
            updateSave((s) => ({
              ...s,
              skillPoints: s.skillPoints - totalCost,
              unlockedNodes: Array.from(new Set([...s.unlockedNodes, ...ids])),
            }));
            showToast(`${ids.length} nó(s) da constelação desbloqueado(s)!`);
          }}
          onResetTree={() => {
            audioEngine.playUiClick();
            updateSave((s) => ({
              ...s,
              unlockedNodes: [],
              skillPoints: s.totalSkillPointsEarned,
            }));
            showToast('Árvore redefinida. Todos os pontos foram devolvidos.');
          }}
        />
      )}

      {rankingOpen && (
        <RankingModal
          save={save}
          onClose={() => setRankingOpen(false)}
          onStartTrial={handleStartTrial}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={save.settings}
          onChange={handleSettingsChange}
          onResetSave={() => {
            const fresh = resetAllSave();
            setSave(fresh);
            setRun(createNewRun(fresh.selectedHero));
            setSettingsOpen(false);
            setMode('lobby');
            showToast('Progresso restaurado para o início.');
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Subtle transient feedback toast */}
      {toast && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-[60] obsidian-panel px-4 py-2 rounded text-xs font-medium text-[#fde68a] pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
