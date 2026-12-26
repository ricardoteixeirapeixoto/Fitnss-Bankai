import React, { useState } from 'react';
import { Copy, Play, Plus, Save, Trash2 } from 'lucide-react';
import { ZONE_META } from '../data/presets';
import { estimateDistanceKm, estimatePlanCalories, formatDurationLabel, getTotalDuration } from '../lib/metrics';
import { IntensityZone, WorkoutBlock, WorkoutPlan } from '../types';
import { AiCoachPanel } from './AiCoachPanel';
import { SessionRecord, WeeklyGoals } from '../types';
import { BlockTimeline } from './BlockTimeline';

interface BuilderViewProps {
  weightKg: number;
  history: SessionRecord[];
  apiKey?: string;
  voiceEnabled?: boolean;
  weeklyGoals?: WeeklyGoals;
  initialPrompt?: string;
  onSave: (plan: WorkoutPlan) => void;
  onSaveAndStart: (plan: WorkoutPlan) => void;
}

const ZONE_ORDER: IntensityZone[] = ['warmup', 'easy', 'tempo', 'incline', 'sprint', 'cooldown'];

const createDefaultBlock = (zone: IntensityZone = 'tempo'): WorkoutBlock => ({
  id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  label: ZONE_META[zone].name,
  zone,
  durationSec: zone === 'sprint' ? 60 : 120,
  speedKmh: zone === 'sprint' ? 12.5 : zone === 'tempo' ? 9.5 : zone === 'incline' ? 5.5 : 6.0,
  inclinePct: zone === 'incline' ? 8 : zone === 'sprint' ? 2 : 1,
});

export const BuilderView: React.FC<BuilderViewProps> = ({
  weightKg,
  history,
  apiKey,
  voiceEnabled,
  weeklyGoals,
  initialPrompt,
  onSave,
  onSaveAndStart,
}) => {
  const [title, setTitle] = useState('Meu Treino Bankai');
  const [blocks, setBlocks] = useState<WorkoutBlock[]>([
    { ...createDefaultBlock('warmup'), label: 'Aquecimento', durationSec: 180, speedKmh: 5.5, inclinePct: 1 },
    { ...createDefaultBlock('sprint'), label: 'Tiro 1', durationSec: 60, speedKmh: 12.5, inclinePct: 1 },
    { ...createDefaultBlock('easy'), label: 'Recuperação', durationSec: 60, speedKmh: 6.0, inclinePct: 1 },
    { ...createDefaultBlock('cooldown'), label: 'Desaceleração', durationSec: 120, speedKmh: 4.5, inclinePct: 0 },
  ]);
  const [savedToast, setSavedToast] = useState(false);

  const totalSec = getTotalDuration(blocks);
  const totalKm = estimateDistanceKm(blocks);
  const totalKcal = estimatePlanCalories(blocks, weightKg);

  const updateBlock = (id: string, partial: Partial<WorkoutBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...partial } : b)));
  };

  const duplicateBlock = (idx: number) => {
    const src = blocks[idx];
    const copy: WorkoutBlock = {
      ...src,
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setBlocks((prev) => [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)]);
  };

  const removeBlock = (id: string) => {
    if (blocks.length <= 1) return;
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const buildPlan = (): WorkoutPlan => ({
    id: `custom-${Date.now()}`,
    title: title.trim() || 'Treino Personalizado',
    subtitle: `${blocks.length} blocos • criado por você`,
    category: 'Personalizado',
    difficulty: blocks.some((b) => b.zone === 'sprint') ? 'Bankai' : 'Intermediário',
    blocks,
    isCustom: true,
  });

  const handleSave = () => {
    onSave(buildPlan());
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2000);
  };

  const handleApplyAiPlan = (plan: WorkoutPlan) => {
    setTitle(plan.title);
    setBlocks(plan.blocks.map((block) => ({
      ...block,
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    })));
  };

  return (
    <div className="space-y-4 pb-6">
      <div>
        <p className="font-display text-xs font-bold uppercase tracking-[0.22em]" style={{ color: 'var(--accent)' }}>
          Modo Dinâmico
        </p>
        <h2 className="font-display text-2xl font-bold tracking-tight">Criar Treino</h2>
      </div>

      <AiCoachPanel
        history={history}
        weightKg={weightKg}
        apiKey={apiKey}
        voiceEnabled={voiceEnabled}
        weeklyGoals={weeklyGoals}
        initialPrompt={initialPrompt}
        onApplyPlan={handleApplyAiPlan}
        onSavePlan={onSave}
        onStartPlan={onSaveAndStart}
      />

      {/* Header & Live Summary */}
      <div className="hud-card-strong hud-slash p-4 space-y-3">
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Nome do Treino
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Tiros de Quinta"
            className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 font-display text-base font-bold outline-none focus:border-[var(--accent)]"
          />
        </div>

        <BlockTimeline blocks={blocks} height={24} />

        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <div className="rounded-xl bg-white/5 py-2">
            <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Duração</p>
            <p className="font-mono-num text-sm font-bold">{formatDurationLabel(totalSec)}</p>
          </div>
          <div className="rounded-xl bg-white/5 py-2">
            <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Distância</p>
            <p className="font-mono-num text-sm font-bold">{totalKm.toFixed(2)} km</p>
          </div>
          <div className="rounded-xl bg-white/5 py-2">
            <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Calorias</p>
            <p className="font-mono-num text-sm font-bold">{totalKcal} kcal</p>
          </div>
        </div>
      </div>

      {/* Block List */}
      <div className="space-y-2.5">
        {blocks.map((block, idx) => {
          const meta = ZONE_META[block.zone];
          return (
            <div
              key={block.id}
              className="hud-card p-3.5 space-y-3"
              style={{ borderLeft: `4px solid ${meta.color}` }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="font-mono-num text-xs font-bold opacity-55">#{idx + 1}</span>
                  <input
                    type="text"
                    value={block.label}
                    onChange={(e) => updateBlock(block.id, { label: e.target.value })}
                    className="w-full min-w-0 bg-transparent font-display text-sm font-bold outline-none"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => duplicateBlock(idx)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/6 hover:bg-white/14 cursor-pointer"
                    title="Duplicar bloco"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(block.id)}
                    disabled={blocks.length <= 1}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/6 hover:bg-red-500/25 disabled:opacity-30 cursor-pointer"
                    title="Remover bloco"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Zone Chips */}
              <div className="flex flex-wrap gap-1.5">
                {ZONE_ORDER.map((z) => {
                  const zm = ZONE_META[z];
                  const active = block.zone === z;
                  return (
                    <button
                      key={z}
                      type="button"
                      onClick={() => updateBlock(block.id, { zone: z })}
                      className="rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition"
                      style={{
                        background: active ? zm.color : 'rgba(255,255,255,0.06)',
                        color: active ? '#070709' : 'var(--text-secondary)',
                      }}
                    >
                      {zm.shortName}
                    </button>
                  );
                })}
              </div>

              {/* Numeric controls */}
              <div className="grid grid-cols-3 gap-2">
                <label className="block rounded-xl bg-black/30 px-2.5 py-1.5">
                  <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Segundos
                  </span>
                  <input
                    type="number"
                    min={15}
                    max={3600}
                    step={15}
                    value={block.durationSec}
                    onChange={(e) => updateBlock(block.id, { durationSec: Math.max(15, Number(e.target.value) || 60) })}
                    className="w-full bg-transparent font-mono-num text-sm font-bold outline-none"
                  />
                </label>
                <label className="block rounded-xl bg-black/30 px-2.5 py-1.5">
                  <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    km/h
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    step={0.5}
                    value={block.speedKmh}
                    onChange={(e) => updateBlock(block.id, { speedKmh: Math.max(1, Math.min(16, Number(e.target.value) || 6)) })}
                    className="w-full bg-transparent font-mono-num text-sm font-bold outline-none"
                  />
                </label>
                <label className="block rounded-xl bg-black/30 px-2.5 py-1.5">
                  <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Inclinação %
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    step={1}
                    value={block.inclinePct}
                    onChange={(e) => updateBlock(block.id, { inclinePct: Math.max(0, Math.min(12, Number(e.target.value) || 0)) })}
                    className="w-full bg-transparent font-mono-num text-sm font-bold outline-none"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Block */}
      <button
        type="button"
        onClick={() => setBlocks((prev) => [...prev, createDefaultBlock('tempo')])}
        className="hud-card flex h-12 w-full items-center justify-center gap-2 font-display text-sm font-bold uppercase tracking-wider hover:border-[var(--accent)] cursor-pointer transition"
      >
        <Plus className="h-4 w-4" /> Adicionar Bloco
      </button>

      {/* Save / Launch */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={handleSave}
          className="hud-card flex h-13 items-center justify-center gap-2 rounded-2xl font-display text-sm font-bold uppercase tracking-wider cursor-pointer"
        >
          <Save className="h-4 w-4" /> {savedToast ? 'Salvo!' : 'Salvar'}
        </button>
        <button
          type="button"
          onClick={() => onSaveAndStart(buildPlan())}
          className="hud-slash flex h-13 items-center justify-center gap-2 rounded-2xl font-display text-sm font-bold uppercase tracking-wider cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
            color: 'var(--accent-contrast)',
            boxShadow: '0 8px 24px -8px var(--accent-glow)',
          }}
        >
          <Play className="h-4 w-4 fill-current" /> Iniciar Agora
        </button>
      </div>
    </div>
  );
};
