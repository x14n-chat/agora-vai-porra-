import React, { useState } from 'react';
import {
  Archive,
  ArrowUp,
  FlaskConical,
  Gem,
  Hammer,
  Recycle,
  Shield,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { EquipSlot, EquipmentItem, GemItem, PermanentSave, StatBlock } from '../game/types';
import {
  EQUIP_SLOTS,
  RARITIES,
  STAT_LABELS,
  getEffectiveItemStats,
  getItemPowerScore,
  getUpgradeCost,
} from '../game/data/items';
import { computeHeroStats } from '../game/storage';

export type InventoryTab = 'equipamento' | 'ferreiro' | 'comerciante' | 'alquimista' | 'bau';

interface InventoryModalProps {
  save: PermanentSave;
  initialTab?: InventoryTab;
  onClose: () => void;
  onEquip: (item: EquipmentItem) => void;
  onUnequip: (slot: EquipSlot) => void;
  onSalvage: (item: EquipmentItem) => void;
  onUpgrade: (item: EquipmentItem, isEquipped: boolean) => void;
  onEnchant: (item: EquipmentItem, isEquipped: boolean) => void;
  onSocketGem: (item: EquipmentItem, gem: GemItem, isEquipped: boolean) => void;
  onCraft: (slot: EquipSlot) => void;
  onBuyItem: (item: EquipmentItem) => void;
  onBuyPotion: (kind: 'hp' | 'mana') => void;
  onMoveStash: (item: EquipmentItem, toStash: boolean) => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  save,
  initialTab = 'equipamento',
  onClose,
  onEquip,
  onUnequip,
  onSalvage,
  onUpgrade,
  onEnchant,
  onSocketGem,
  onCraft,
  onBuyItem,
  onBuyPotion,
  onMoveStash,
}) => {
  const [tab, setTab] = useState<InventoryTab>(initialTab);
  const [selected, setSelected] = useState<{ item: EquipmentItem; equipped: boolean } | null>(null);
  const [craftSlot, setCraftSlot] = useState<EquipSlot>('arma');

  const heroId = save.selectedHero;
  const equipped = save.equippedByHero[heroId] ?? {};
  const { stats, activeSets } = computeHeroStats(save, heroId);

  const renderItemStats = (item: EquipmentItem) => {
    const eff = getEffectiveItemStats(item);
    return Object.entries(eff).map(([k, v]) => (
      <div key={k} className="flex justify-between text-xs">
        <span className="text-[#a89b87]">{STAT_LABELS[k as keyof StatBlock]}</span>
        <span className="font-mono-num text-[#efe3cb]">+{Math.round(v * 10) / 10}</span>
      </div>
    ));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="obsidian-panel rounded w-full max-w-[1160px] h-[86vh] flex flex-col overflow-hidden">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 border-b border-[#c49e5c]/25">
          <div>
            <h2 className="font-display text-xl text-[#f7e9cb]">Arsenal & Forja</h2>
            <p className="text-[11px] font-mono-num text-[#b5a58d]">
              Cinzas: <span className="text-[#f59e0b]">{save.gold.toLocaleString('pt-BR')}</span>
              {' · '}Estilhaços: <span className="text-[#60a5fa]">{save.shards}</span>
              {' · '}Essência: <span className="text-[#c084fc]">{save.essences}</span>
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                ['equipamento', 'Equipamento', <Shield className="w-3.5 h-3.5" />],
                ['ferreiro', 'Ferreiro', <Hammer className="w-3.5 h-3.5" />],
                ['comerciante', 'Comerciante', <ShoppingBag className="w-3.5 h-3.5" />],
                ['alquimista', 'Alquimista', <FlaskConical className="w-3.5 h-3.5" />],
                ['bau', 'Baú', <Archive className="w-3.5 h-3.5" />],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  tab === id ? 'obsidian-btn-primary' : 'obsidian-btn'
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
            <button type="button" onClick={onClose} className="obsidian-btn p-1.5 rounded ml-2 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_1.15fr_300px] gap-4 p-5 overflow-hidden">
          {/* Left column: Equipped Paper-Doll */}
          <div className="flex flex-col gap-3 overflow-y-auto dark-scroll pr-1">
            <h3 className="text-xs font-medium text-[#b59f7a]">Equipado ({heroId})</h3>
            <div className="grid grid-cols-2 gap-2">
              {EQUIP_SLOTS.map(({ id, label }) => {
                const it = equipped[id];
                const isSel = selected?.equipped && selected.item.id === it?.id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => it && setSelected({ item: it, equipped: true })}
                    className={`p-2.5 rounded text-left obsidian-surface transition-colors cursor-pointer ${
                      isSel ? 'border-[#e5bd6c]' : ''
                    }`}
                  >
                    <div className="text-[10px] text-[#8f8270]">{label}</div>
                    {it ? (
                      <>
                        <div
                          className="text-xs font-medium truncate mt-0.5"
                          style={{ color: RARITIES[it.rarity].color }}
                        >
                          {it.upgrade > 0 ? `+${it.upgrade} ` : ''}{it.name}
                        </div>
                        <div className="text-[10px] font-mono-num text-[#a99b86]">
                          Poder {getItemPowerScore(it)}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-[#5d554a] mt-0.5">Vazio</div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active stats & set bonuses */}
            <div className="obsidian-surface p-3 rounded mt-1">
              <div className="text-xs font-medium text-[#b59f7a] mb-2">Atributos Totais</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                {(['hp', 'mana', 'atk', 'mag', 'def', 'spd', 'critChance', 'critDmg', 'lifesteal', 'elemDmg', 'armorPen', 'cdr'] as const).map((k) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-[#9e917d]">{STAT_LABELS[k]}</span>
                    <span className="font-mono-num text-[#efe3cb]">
                      {Math.round(stats[k])}
                    </span>
                  </div>
                ))}
              </div>
              {activeSets.length > 0 && (
                <div className="mt-3 pt-2 border-t border-[#c49e5c]/15 text-[11px] text-[#b8a993]">
                  {activeSets.map((s) => (
                    <div key={s.name}>
                      {s.name} ({s.count}/4){s.bonus4 ? ' · Bônus 2 e 4' : s.bonus2 ? ' · Bônus 2' : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Middle column: Tab content */}
          <div className="flex flex-col gap-3 overflow-y-auto dark-scroll pr-1">
            {tab === 'equipamento' && (
              <>
                <h3 className="text-xs font-medium text-[#b59f7a]">
                  Mochila ({save.inventory.length})
                </h3>
                {save.inventory.length === 0 ? (
                  <p className="text-xs text-[#8f8270] py-8 text-center">
                    Mochila vazia. Derrote chefes ou forje novos equipamentos.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {save.inventory.map((it) => {
                      const isSel = !selected?.equipped && selected?.item.id === it.id;
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => setSelected({ item: it, equipped: false })}
                          className={`p-3 rounded text-left obsidian-surface cursor-pointer ${
                            isSel ? 'border-[#e5bd6c]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium truncate" style={{ color: RARITIES[it.rarity].color }}>
                              {it.upgrade > 0 ? `+${it.upgrade} ` : ''}{it.name}
                            </span>
                            <span className="text-[10px] font-mono-num text-[#a99b86]">
                              Nv.{it.level}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#8f8270] mt-0.5">
                            {RARITIES[it.rarity].name} · {it.slot} · Poder {getItemPowerScore(it)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {tab === 'ferreiro' && (
              <div className="flex flex-col gap-4">
                <div className="obsidian-surface p-4 rounded">
                  <h3 className="font-display text-base text-[#f6e8cb]">Forjar Novo Equipamento</h3>
                  <p className="text-xs text-[#a99b86] mt-1">
                    Usa 50 Cinzas e 4 Estilhaços. Escala com sua Arena recorde ({Math.max(1, save.highestBoss)}).
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {EQUIP_SLOTS.map(({ id, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setCraftSlot(id)}
                        className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                          craftSlot === id ? 'obsidian-btn-primary' : 'obsidian-btn'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={save.gold < 50 || save.shards < 4}
                    onClick={() => onCraft(craftSlot)}
                    className="obsidian-btn-primary mt-3 px-4 py-2 rounded text-xs font-medium cursor-pointer"
                  >
                    Forjar {EQUIP_SLOTS.find((s) => s.id === craftSlot)?.label}
                  </button>
                </div>

                <div className="obsidian-surface p-4 rounded">
                  <h3 className="font-display text-base text-[#f6e8cb]">Gemas e Runas ({save.gems.length})</h3>
                  <p className="text-xs text-[#a99b86] mt-1">
                    Selecione um item ao lado e clique em uma gema/runa para engastar.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {save.gems.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        disabled={!selected}
                        onClick={() => selected && onSocketGem(selected.item, g, selected.equipped)}
                        className="obsidian-btn p-2 rounded text-left text-xs flex items-center gap-2 cursor-pointer disabled:opacity-45"
                      >
                        <Gem className="w-3.5 h-3.5 shrink-0" style={{ color: g.color }} />
                        <div className="truncate">
                          <div className="truncate text-[#f0e4ce]">{g.name}</div>
                          <div className="text-[10px] font-mono-num text-[#a99b86]">
                            +{g.value} {STAT_LABELS[g.stat]}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'comerciante' && (
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-medium text-[#b59f7a]">Estoque da Fortaleza</h3>
                {save.merchantStock.map((it) => (
                  <div key={it.id} className="obsidian-surface p-3 rounded flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium" style={{ color: RARITIES[it.rarity].color }}>
                        {it.name}
                      </div>
                      <div className="text-[11px] text-[#a99b86]">
                        {RARITIES[it.rarity].name} · {it.slot} · Poder {getItemPowerScore(it)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={save.gold < it.sellValue * 2}
                      onClick={() => onBuyItem(it)}
                      className="obsidian-btn-primary px-3 py-1.5 rounded text-xs font-mono-num cursor-pointer shrink-0"
                    >
                      {it.sellValue * 2} Cinzas
                    </button>
                  </div>
                ))}
              </div>
            )}

            {tab === 'alquimista' && (
              <div className="flex flex-col gap-3">
                <div className="obsidian-surface p-4 rounded flex items-center justify-between gap-4">
                  <div>
                    <h4 className="font-display text-base text-[#f6e8cb]">Frasco de Vida</h4>
                    <p className="text-xs text-[#a99b86]">Recupera 42% da Vida máxima em combate. Atual: {save.potions}</p>
                  </div>
                  <button
                    type="button"
                    disabled={save.gold < 35}
                    onClick={() => onBuyPotion('hp')}
                    className="obsidian-btn-primary px-4 py-2 rounded text-xs font-mono-num cursor-pointer"
                  >
                    35 Cinzas
                  </button>
                </div>
                <div className="obsidian-surface p-4 rounded flex items-center justify-between gap-4">
                  <div>
                    <h4 className="font-display text-base text-[#f6e8cb]">Frasco de Mana</h4>
                    <p className="text-xs text-[#a99b86]">Recupera 55% da Mana máxima em combate. Atual: {save.manaPotions}</p>
                  </div>
                  <button
                    type="button"
                    disabled={save.gold < 30}
                    onClick={() => onBuyPotion('mana')}
                    className="obsidian-btn-primary px-4 py-2 rounded text-xs font-mono-num cursor-pointer"
                  >
                    30 Cinzas
                  </button>
                </div>
              </div>
            )}

            {tab === 'bau' && (
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-medium text-[#b59f7a]">
                  Baú da Fortaleza ({save.stash.length})
                </h3>
                {save.stash.length === 0 ? (
                  <p className="text-xs text-[#8f8270] py-8 text-center">Nenhum item guardado no baú.</p>
                ) : (
                  save.stash.map((it) => (
                    <div key={it.id} className="obsidian-surface p-3 rounded flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-medium" style={{ color: RARITIES[it.rarity].color }}>
                          {it.name}
                        </div>
                        <div className="text-[10px] text-[#9c8f7d]">Poder {getItemPowerScore(it)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onMoveStash(it, false)}
                        className="obsidian-btn px-3 py-1 rounded text-xs cursor-pointer"
                      >
                        Retirar
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right column: Selected item inspector & actions */}
          <div className="obsidian-surface p-4 rounded flex flex-col justify-between overflow-y-auto dark-scroll">
            {selected ? (
              (() => {
                const it = selected.item;
                const upCost = getUpgradeCost(it);
                const comp = !selected.equipped ? equipped[it.slot] : undefined;
                const delta = comp ? getItemPowerScore(it) - getItemPowerScore(comp) : 0;
                return (
                  <div className="flex flex-col gap-3">
                    <div>
                      <div className="text-[11px]" style={{ color: RARITIES[it.rarity].color }}>
                        {RARITIES[it.rarity].name} · {it.slot} · Nível {it.level}
                      </div>
                      <h4 className="font-display text-lg text-[#f7ebd4] mt-0.5">
                        {it.upgrade > 0 ? `+${it.upgrade} ` : ''}{it.name}
                      </h4>
                      <div className="text-xs font-mono-num text-[#b8a993] mt-1">
                        Poder: {getItemPowerScore(it)}
                        {comp && (
                          <span className={delta >= 0 ? ' text-[#4ade80]' : ' text-[#f87171]'}>
                            {' '}({delta >= 0 ? `+${delta}` : delta} vs equipado)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="border-y border-[#c49e5c]/20 py-2.5 flex flex-col gap-1">
                      {renderItemStats(it)}
                    </div>

                    {it.enchantment && (
                      <div className="text-xs text-[#c084fc]">
                        Encanto: {it.enchantment.label} (+{it.enchantment.value} {STAT_LABELS[it.enchantment.stat]})
                      </div>
                    )}
                    {it.socket && (
                      <div className="text-xs" style={{ color: it.socket.color }}>
                        Engaste: {it.socket.name} (+{it.socket.value} {STAT_LABELS[it.socket.stat]})
                      </div>
                    )}

                    <div className="flex flex-col gap-2 mt-2">
                      {selected.equipped ? (
                        <button
                          type="button"
                          onClick={() => { onUnequip(it.slot); setSelected(null); }}
                          className="obsidian-btn py-2 rounded text-xs cursor-pointer"
                        >
                          Desequipar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { onEquip(it); setSelected({ item: it, equipped: true }); }}
                          className="obsidian-btn-primary py-2 rounded text-xs font-medium cursor-pointer"
                        >
                          Equipar
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={it.upgrade >= 15 || save.gold < upCost.gold || save.shards < upCost.shards}
                        onClick={() => onUpgrade(it, selected.equipped)}
                        className="obsidian-btn py-2 rounded text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5 text-[#f59e0b]" />
                        Aprimorar ({upCost.gold} C · {upCost.shards} E)
                      </button>

                      <button
                        type="button"
                        disabled={save.essences < 3}
                        onClick={() => onEnchant(it, selected.equipped)}
                        className="obsidian-btn py-2 rounded text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#c084fc]" />
                        Encantar (3 Essências)
                      </button>

                      {!selected.equipped && (
                        <>
                          <button
                            type="button"
                            onClick={() => { onMoveStash(it, true); setSelected(null); }}
                            className="obsidian-btn py-1.5 rounded text-xs cursor-pointer"
                          >
                            Guardar no Baú
                          </button>
                          <button
                            type="button"
                            onClick={() => { onSalvage(it); setSelected(null); }}
                            className="obsidian-btn py-1.5 rounded text-xs text-[#f87171] flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Recycle className="w-3.5 h-3.5" />
                            Reciclar (+{it.sellValue} Cinzas)
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="h-full flex items-center justify-center text-center text-xs text-[#8f8270]">
                Selecione um equipamento para comparar atributos, aprimorar, encantar ou reciclar.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
