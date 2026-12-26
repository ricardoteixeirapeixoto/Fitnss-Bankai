import React, { useState } from 'react';
import { Award, Flame, Mountain, Route, Timer, Trophy, Zap } from 'lucide-react';
import { formatDurationLabel, getRankInfo } from '../lib/metrics';
import { SessionRecord } from '../types';
import { AiAnalysisCard } from './AiAnalysisCard';

interface SummaryScreenProps {
  session: SessionRecord;
  history: SessionRecord[];
  weightKg: number;
  apiKey?: string;
  voiceEnabled?: boolean;
  totalXpAfter: number;
  onClose: () => void;
  onRepeat: () => void;
  onUseSuggestedPrompt: (prompt: string) => void;
  onFeedback: (feedback: 'easy' | 'ideal' | 'hard') => void;
}

export const SummaryScreen: React.FC<SummaryScreenProps> = ({
  session,
  history,
  weightKg,
  apiKey,
  voiceEnabled,
  totalXpAfter,
  onClose,
  onRepeat,
  onUseSuggestedPrompt,
  onFeedback,
}) => {
  const [feedback, setFeedback] = useState<SessionRecord['postWorkoutFeedback']>(
    session.postWorkoutFeedback
  );
  const rankBefore = getRankInfo(Math.max(0, totalXpAfter - session.xpEarned));
  const rankAfter = getRankInfo(totalXpAfter);
  const leveledUp = rankAfter.current.name !== rankBefore.current.name;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto px-4 py-6 safe-pt safe-pb" style={{ background: 'var(--bg-base)' }}>
      <div
        className="pointer-events-none fixed inset-0 opacity-50"
        style={{
          background:
            'radial-gradient(circle at 50% 15%, var(--accent-glow), transparent 55%)',
        }}
      />

      <div className="relative mx-auto flex w-full max-w-md flex-col gap-5 animate-pop-in">
        {/* Hero badge */}
        <div className="flex flex-col items-center text-center gap-3 pt-2">
          <div
            className="flex h-20 w-20 items-center justify-center rounded-3xl border"
            style={{
              background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
              borderColor: 'rgba(255,255,255,0.25)',
              boxShadow: '0 0 40px var(--accent-glow)',
              color: 'var(--accent-contrast)',
            }}
          >
            <Trophy className="h-10 w-10" strokeWidth={2.3} />
          </div>
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-[0.26em]" style={{ color: 'var(--accent)' }}>
              {leveledUp ? 'LEVEL UP DESBLOQUEADO!' : 'SESSÃO CONCLUÍDA'}
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight mt-1">
              {session.workoutTitle}
            </h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
              {session.mode === 'free'
                ? 'Corrida livre encerrada com energia máxima.'
                : `${session.blocksCompleted} de ${session.totalBlocks} blocos concluídos`}
            </p>
          </div>
        </div>

        {/* XP Gain Banner */}
        <div className="hud-card-strong hud-slash p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl font-display text-lg font-bold"
                style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
              >
                {rankAfter.current.badge}
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Patente Atual
                </p>
                <p className="font-display text-lg font-bold leading-tight">{rankAfter.current.name}</p>
              </div>
            </div>
            <div className="text-right">
              <span
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono-num text-sm font-bold"
                style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--accent-2)' }}
              >
                <Zap className="h-3.5 w-3.5" />+{session.xpEarned} XP
              </span>
            </div>
          </div>

          <div className="mt-3.5">
            <div className="flex justify-between text-[11px] font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              <span>{totalXpAfter} XP total</span>
              <span>
                {rankAfter.next
                  ? `Faltam ${rankAfter.xpToNext} XP para ${rankAfter.next.name}`
                  : 'Patente máxima alcançada!'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${rankAfter.progress}%`,
                  background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                }}
              />
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3">
          <StatTile icon={<Timer className="h-4 w-4" />} label="Tempo" value={formatDurationLabel(session.durationSec)} />
          <StatTile icon={<Route className="h-4 w-4" />} label="Distância est." value={`${session.distanceKm.toFixed(2)} km`} />
          <StatTile icon={<Flame className="h-4 w-4" />} label="Calorias est." value={`${session.calories} kcal`} />
          <StatTile icon={<Award className="h-4 w-4" />} label="Vel. média" value={`${session.avgSpeedKmh.toFixed(1)} km/h`} />
          <StatTile icon={<Zap className="h-4 w-4" />} label="Vel. máxima" value={`${session.maxSpeedKmh.toFixed(1)} km/h`} />
          <StatTile icon={<Mountain className="h-4 w-4" />} label="Inclinação máx." value={`${session.maxInclinePct.toFixed(0)}%`} />
        </div>

        <section className="hud-card-strong p-4 space-y-3">
          <div>
            <p className="font-display text-sm font-bold">Como foi o treino?</p>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Sua resposta ajusta os próximos treinos da IA com mais segurança.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {([
              ['easy', 'Muito fácil'],
              ['ideal', 'Na medida'],
              ['hard', 'Muito difícil'],
            ] as const).map(([value, label]) => {
              const active = feedback === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setFeedback(value);
                    onFeedback(value);
                  }}
                  className="rounded-xl border px-2 py-3 text-[11px] font-bold cursor-pointer transition"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'rgba(255,255,255,0.10)',
                    background: active ? 'var(--accent)' : 'rgba(255,255,255,0.05)',
                    color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </section>

        <AiAnalysisCard
          session={session}
          history={history}
          weightKg={weightKg}
          apiKey={apiKey}
          voiceEnabled={voiceEnabled}
          autoRun
          onUseSuggestedPrompt={onUseSuggestedPrompt}
        />
      </div>

      {/* Actions */}
      <div className="relative mx-auto mt-6 flex w-full max-w-md flex-col gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="hud-slash flex h-14 w-full items-center justify-center rounded-2xl font-display text-base font-bold uppercase tracking-wider transition-transform active:scale-[0.98] cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
            color: 'var(--accent-contrast)',
            boxShadow: '0 8px 28px -6px var(--accent-glow)',
          }}
        >
          Voltar ao Painel
        </button>
        <button
          type="button"
          onClick={onRepeat}
          className="hud-card flex h-12 w-full items-center justify-center rounded-2xl font-display text-sm font-semibold uppercase tracking-wider transition-transform active:scale-[0.98] cursor-pointer"
          style={{ color: 'var(--text-primary)' }}
        >
          Repetir Treino
        </button>
      </div>
    </div>
  );
};

const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({
  icon,
  label,
  value,
}) => (
  <div className="hud-card p-3.5">
    <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
      <span style={{ color: 'var(--accent)' }}>{icon}</span>
      {label}
    </div>
    <p className="font-mono-num text-xl font-bold mt-1">{value}</p>
  </div>
);
