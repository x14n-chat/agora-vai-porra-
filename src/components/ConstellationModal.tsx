import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Search, Sparkles, X, ZoomIn, ZoomOut } from 'lucide-react';
import { ConstellationCategory, ConstellationNode, PermanentSave } from '../game/types';
import {
  CATEGORY_MAP,
  CONSTELLATION_CATEGORIES,
  TIER_COUNTS,
  findPathToNode,
  getConstellationNodes,
} from '../game/data/constellation';

interface ConstellationModalProps {
  save: PermanentSave;
  onClose: () => void;
  onUnlockPath: (nodeIds: number[], totalCost: number) => void;
  onResetTree: () => void;
}

const TIER_LABELS = {
  convencional: 'Convencional',
  especial: 'Especial',
  transformacao: 'Transformação Avançada',
  supremo: 'Supremo',
};

export const ConstellationModal: React.FC<ConstellationModalProps> = ({
  save,
  onClose,
  onUnlockPath,
  onResetTree,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodes = useMemo(() => getConstellationNodes(), []);
  const unlockedSet = useMemo(() => new Set(save.unlockedNodes), [save.unlockedNodes]);

  const [zoom, setZoom] = useState(0.24);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [filterCat, setFilterCat] = useState<ConstellationCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [hovered, setHovered] = useState<ConstellationNode | null>(null);
  const [selected, setSelected] = useState<ConstellationNode | null>(null);

  const dragRef = useRef<{ active: boolean; lx: number; ly: number; moved: boolean }>({
    active: false,
    lx: 0,
    ly: 0,
    moved: false,
  });

  const previewPath = useMemo(() => {
    const target = selected ?? hovered;
    if (!target || unlockedSet.has(target.id)) return [];
    return findPathToNode(target.id, unlockedSet);
  }, [selected, hovered, unlockedSet]);

  const previewSet = useMemo(() => new Set(previewPath), [previewPath]);
  const previewCost = useMemo(
    () => previewPath.reduce((acc, id) => acc + (nodes[id]?.cost ?? 1), 0),
    [previewPath, nodes],
  );

  const searchMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const set = new Set<number>();
    for (const n of nodes) {
      if (n.name.toLowerCase().includes(q) || n.description.toLowerCase().includes(q)) {
        set.add(n.id);
      }
    }
    return set;
  }, [search, nodes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      canvas.width = Math.max(300, Math.floor(rect.width));
      canvas.height = Math.max(300, Math.floor(rect.height));
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2 + pan.x;
      const cy = h / 2 + pan.y;

      // Deep nebula backdrop
      ctx.fillStyle = '#07080c';
      ctx.fillRect(0, 0, w, h);

      const bg = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(w, h) * 0.72);
      bg.addColorStop(0, 'rgba(54, 42, 28, 0.24)');
      bg.addColorStop(0.55, 'rgba(18, 22, 34, 0.14)');
      bg.addColorStop(1, 'rgba(5, 6, 9, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Draw connections (fast batched pass)
      const invZoom = 1 / Math.max(0.05, zoom);
      const minX = (-cx - 60) * invZoom;
      const maxX = (w - cx + 60) * invZoom;
      const minY = (-cy - 60) * invZoom;
      const maxY = (h - cy + 60) * invZoom;

      ctx.lineWidth = Math.max(0.5, zoom * 2.2);
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(120, 130, 155, 0.14)';
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (a.x < minX || a.x > maxX || a.y < minY || a.y > maxY) continue;
        if (filterCat !== 'all' && a.category !== filterCat) continue;
        for (const nbId of a.neighbors) {
          if (nbId < a.id) continue;
          const b = nodes[nbId];
          ctx.moveTo(cx + a.x * zoom, cy + a.y * zoom);
          ctx.lineTo(cx + b.x * zoom, cy + b.y * zoom);
        }
      }
      ctx.stroke();

      // Highlight unlocked connections
      if (unlockedSet.size > 0) {
        ctx.lineWidth = Math.max(1.2, zoom * 4);
        ctx.strokeStyle = 'rgba(234, 188, 98, 0.85)';
        ctx.beginPath();
        for (const uId of unlockedSet) {
          const a = nodes[uId];
          if (!a) continue;
          for (const nbId of a.neighbors) {
            if (nbId < uId || !unlockedSet.has(nbId)) continue;
            const b = nodes[nbId];
            ctx.moveTo(cx + a.x * zoom, cy + a.y * zoom);
            ctx.lineTo(cx + b.x * zoom, cy + b.y * zoom);
          }
        }
        ctx.stroke();
      }

      // Highlight shortest path preview
      if (previewPath.length > 0) {
        ctx.lineWidth = Math.max(1.6, zoom * 4.8);
        ctx.strokeStyle = '#60a5fa';
        ctx.beginPath();
        for (let i = 0; i < previewPath.length - 1; i++) {
          const a = nodes[previewPath[i]];
          const b = nodes[previewPath[i + 1]];
          if (!a || !b) continue;
          ctx.moveTo(cx + a.x * zoom, cy + a.y * zoom);
          ctx.lineTo(cx + b.x * zoom, cy + b.y * zoom);
        }
        ctx.stroke();
      }

      // Draw visible nodes (frustum culled for smooth 60fps across all 5,000 nodes)
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.x < minX || n.x > maxX || n.y < minY || n.y > maxY) continue;
        const sx = cx + n.x * zoom;
        const sy = cy + n.y * zoom;

        const isUnlocked = unlockedSet.has(n.id);
        const isPreview = previewSet.has(n.id);
        const isMatch = searchMatches ? searchMatches.has(n.id) : true;
        const inCat = filterCat === 'all' || n.category === filterCat;
        const dimmed = (!inCat || (searchMatches && !isMatch)) && !isUnlocked && !isPreview;

        let r = n.tier === 'supremo' ? 11 : n.tier === 'transformacao' ? 6.5 : n.tier === 'especial' ? 4 : 2.1;
        r = Math.max(1.6, r * Math.min(2.2, 0.55 + zoom * 2.1));

        const baseColor = CATEGORY_MAP[n.category].color;
        ctx.globalAlpha = dimmed ? 0.14 : 1;

        if (n.tier === 'supremo' || isUnlocked || isPreview || selected?.id === n.id) {
          ctx.beginPath();
          ctx.fillStyle = isUnlocked
            ? 'rgba(253, 230, 138, 0.35)'
            : isPreview
              ? 'rgba(96, 165, 250, 0.35)'
              : 'rgba(255, 220, 150, 0.2)';
          ctx.arc(sx, sy, r * 2.1, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.beginPath();
        ctx.fillStyle = isUnlocked
          ? '#fde68a'
          : isPreview
            ? '#60a5fa'
            : n.tier === 'supremo'
              ? '#fff7d6'
              : baseColor;
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();

        if (selected?.id === n.id || hovered?.id === n.id) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // Central origin crest
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(218, 174, 96, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.arc(cx, cy, 118 * zoom, 0, Math.PI * 2);
      ctx.stroke();
    };

    draw();
    return () => window.removeEventListener('resize', resize);
  }, [nodes, zoom, pan, filterCat, unlockedSet, previewPath, previewSet, selected, hovered, searchMatches]);

  const screenToNode = (clientX: number, clientY: number): ConstellationNode | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const wx = (clientX - rect.left - (canvas.width / 2 + pan.x)) / zoom;
    const wy = (clientY - rect.top - (canvas.height / 2 + pan.y)) / zoom;
    let best: ConstellationNode | null = null;
    let bestD = 22 / zoom;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (filterCat !== 'all' && n.category !== filterCat) continue;
      const d = Math.hypot(n.x - wx, n.y - wy);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050609]/95 flex flex-col">
      {/* Header bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 border-b border-[#c49e5c]/25 bg-[#0c0d12]">
        <div>
          <h2 className="font-display text-xl text-[#f7e9cb] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#d6ab61]" />
            Constelação de Habilidades
          </h2>
          <p className="text-[11px] text-[#a99b86]">
            {TIER_COUNTS.convencional.toLocaleString('pt-BR')} convencionais · {TIER_COUNTS.especial} especiais · {TIER_COUNTS.transformacao} transformação · {TIER_COUNTS.supremo} supremos (Total: 5.000)
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="obsidian-surface px-3 py-1.5 rounded font-mono-num">
            Pontos disponíveis: <strong className="text-[#fde68a]">{save.skillPoints}</strong> · Desbloqueados: <strong>{save.unlockedNodes.length}</strong>/5000
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#9e917d] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nó ou atributo..."
              className="pl-8 pr-3 py-1.5 bg-[#090a0e] border border-[#c49e5c]/30 rounded text-xs text-[#f2e8d4] focus:outline-none focus:border-[#d6ab61]"
            />
          </div>
          <button
            type="button"
            onClick={onResetTree}
            className="obsidian-btn px-3 py-1.5 rounded flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Redefinir
          </button>
          <button
            type="button"
            onClick={onClose}
            className="obsidian-btn p-1.5 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Filter strip */}
      <div className="flex items-center gap-1.5 px-5 py-2 border-b border-[#c49e5c]/15 bg-[#090a0e] overflow-x-auto dark-scroll">
        <button
          type="button"
          onClick={() => setFilterCat('all')}
          className={`px-2.5 py-1 rounded text-[11px] whitespace-nowrap cursor-pointer ${
            filterCat === 'all' ? 'obsidian-btn-primary' : 'obsidian-btn'
          }`}
        >
          Todos (5.000)
        </button>
        {CONSTELLATION_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setFilterCat(c.id);
              const rad = (c.angleDeg * Math.PI) / 180;
              setPan({ x: -Math.cos(rad) * 180 * zoom, y: -Math.sin(rad) * 180 * zoom });
            }}
            className={`px-2.5 py-1 rounded text-[11px] whitespace-nowrap cursor-pointer ${
              filterCat === c.id ? 'obsidian-btn-primary' : 'obsidian-btn'
            }`}
          >
            <span style={{ color: filterCat === c.id ? '#fff' : c.color }}>{c.name}</span>
          </button>
        ))}
      </div>

      {/* Main interactive canvas */}
      <div className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            dragRef.current = { active: true, lx: e.clientX, ly: e.clientY, moved: false };
          }}
          onPointerMove={(e) => {
            if (dragRef.current.active) {
              const dx = e.clientX - dragRef.current.lx;
              const dy = e.clientY - dragRef.current.ly;
              if (Math.abs(dx) + Math.abs(dy) > 3) dragRef.current.moved = true;
              dragRef.current.lx = e.clientX;
              dragRef.current.ly = e.clientY;
              setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
            } else {
              setHovered(screenToNode(e.clientX, e.clientY));
            }
          }}
          onPointerUp={(e) => {
            const wasClick = !dragRef.current.moved;
            dragRef.current.active = false;
            if (wasClick) {
              setSelected(screenToNode(e.clientX, e.clientY));
            }
          }}
          onWheel={(e) => {
            e.preventDefault();
            setZoom((z) => Math.max(0.08, Math.min(2.2, z * (e.deltaY < 0 ? 1.16 : 0.86))));
          }}
        />

        {/* Zoom controls */}
        <div className="absolute bottom-4 left-4 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, z * 1.25))}
            className="obsidian-btn p-2 rounded cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.08, z * 0.8))}
            className="obsidian-btn p-2 rounded cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => { setPan({ x: 0, y: 0 }); setZoom(0.24); }}
            className="obsidian-btn px-3 py-2 rounded text-xs cursor-pointer"
          >
            Centralizar
          </button>
        </div>

        {/* Selected / Hovered Node Inspector */}
        {(selected ?? hovered) && (
          <div className="absolute bottom-4 right-4 w-80 obsidian-panel p-4 rounded">
            {(() => {
              const n = selected ?? hovered!;
              const isUnlocked = unlockedSet.has(n.id);
              const cat = CATEGORY_MAP[n.category];
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium" style={{ color: cat.color }}>
                      {cat.name} · {TIER_LABELS[n.tier]}
                    </span>
                    <span className="text-[11px] font-mono-num text-[#b8a993]">
                      Custo: {n.cost} pt
                    </span>
                  </div>
                  <h3 className="font-display text-lg text-[#f7ebd4] mt-1">{n.name}</h3>
                  <p className="text-xs text-[#c7b9a4] mt-1 leading-relaxed">{n.description}</p>

                  {isUnlocked ? (
                    <p className="mt-3 text-xs text-[#34d399] font-medium">Nó desbloqueado</p>
                  ) : (
                    <div className="mt-3 flex flex-col gap-2">
                      {previewPath.length > 0 && (
                        <div className="text-[11px] text-[#93c5fd] font-mono-num">
                          Caminho mais curto: {previewPath.length} nó(s) · Total {previewCost} pt
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={previewPath.length === 0 || save.skillPoints < previewCost}
                        onClick={() => onUnlockPath(previewPath, previewCost)}
                        className="obsidian-btn-primary w-full py-2 rounded text-xs font-medium cursor-pointer disabled:opacity-45"
                      >
                        {save.skillPoints >= previewCost
                          ? `Desbloquear Caminho (${previewCost} pt)`
                          : `Pontos insuficientes (${save.skillPoints}/${previewCost})`}
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
};
