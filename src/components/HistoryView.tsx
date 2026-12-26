import React, { useMemo, useState } from 'react';
import { Flame, Goal, Route, Trash2, Trophy, Zap } from 'lucide-react';
import { computeStreak, formatDurationLabel, getRankInfo } from '../lib/metrics';
import { SessionRecord, WeeklyGoals } from '../types';

interface HistoryViewProps {
  history: SessionRecord[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
  goals: WeeklyGoals;
  onGoalsChange: (goals: WeeklyGoals) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onDelete,
  onClearAll,
  goals,
  onGoalsChange,
}) => {
  const [editingGoals, setEditingGoals] = useState(false);
  const totalXp = history.reduce((acc, s) => acc + s.xpEarned, 0);
  const totalKm = history.reduce((acc, s) => acc + s.distanceKm, 0);
  const totalKcal = history.reduce((acc, s) => acc + s.calories, 0);
  const streak = computeStreak(history);
  const rank = getRankInfo(totalXp);
  const weekStats = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const sessions = history.filter((item) => new Date(item.completedAt) >= start);
    return {
      sessions: sessions.length,
      durationMinutes: Math.round(sessions.reduce((sum, item) => sum + item.durationSec, 0) / 60),
      distanceKm: sessions.reduce((sum, item) => sum + item.distanceKm, 0),
    };
  }, [history]);

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-[0.22em]" style={{ color: 'var(--accent)' }}>
            Evolução
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight">Histórico & XP</h2>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-xs font-semibold text-white/45 hover:text-red-400 cursor-pointer"
          >
            Limpar tudo
          </button>
        )}
      </div>

      <section className="hud-card-strong p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Goal className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <div>
              <p className="font-display text-sm font-bold">Metas da semana</p>
              <p className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                Semana atual • segunda a domingo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingGoals((value) => !value)}
            className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-bold uppercase cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            {editingGoals ? 'Fechar' : 'Editar'}
          </button>
        </div>

        {editingGoals ? (
          <div className="grid grid-cols-3 gap-2">
            {([
              ['sessions', 'Treinos', 1, 21],
              ['durationMinutes', 'Minutos', 15, 1000],
              ['distanceKm', 'Km', 1, 500],
            ] as const).map(([key, label, min, max]) => (
              <label key={key} className="rounded-xl bg-black/30 px-2 py-2">
                <span className="text-[9px] uppercase" style={{ color: 'var(--text-muted)' }}>{label}</span>
                <input
                  type="number"
                  min={min}
                  max={max}
                  value={goals[key]}
                  onChange={(event) => onGoalsChange({
                    ...goals,
                    [key]: Math.max(min, Math.min(max, Number(event.target.value) || min)),
                  })}
                  className="mt-1 w-full bg-transparent font-mono-num text-sm font-bold outline-none"
                />
              </label>
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            <GoalProgress label="Treinos" value={weekStats.sessions} target={goals.sessions} suffix="" />
            <GoalProgress label="Tempo" value={weekStats.durationMinutes} target={goals.durationMinutes} suffix=" min" />
            <GoalProgress label="Distância" value={weekStats.distanceKm} target={goals.distanceKm} suffix=" km" decimal />
          </div>
        )}
      </section>

      {/* Rank Card */}
      <div className="hud-card-strong hud-slash p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl font-display text-xl font-bold"
              style={{
                background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                color: 'var(--accent-contrast)',
              }}
            >
              {rank.current.badge}
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Patente Atual
              </p>
              <p className="font-display text-xl font-bold leading-tight">{rank.current.name}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-mono-num text-lg font-extrabold" style={{ color: 'var(--accent-2)' }}>
              {totalXp} XP
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {streak} {streak === 1 ? 'dia seguido' : 'dias seguidos'}
            </p>
          </div>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${rank.progress}%`,
              background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
            }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <div className="rounded-xl bg-white/5 py-2">
            <Trophy className="mx-auto h-4 w-4 mb-0.5" style={{ color: 'var(--accent)' }} />
            <p className="font-mono-num text-sm font-bold">{history.length}</p>
            <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>treinos</p>
          </div>
          <div className="rounded-xl bg-white/5 py-2">
            <Route className="mx-auto h-4 w-4 mb-0.5" style={{ color: 'var(--accent)' }} />
            <p className="font-mono-num text-sm font-bold">{totalKm.toFixed(1)} km</p>
            <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>distância</p>
          </div>
          <div className="rounded-xl bg-white/5 py-2">
            <Flame className="mx-auto h-4 w-4 mb-0.5" style={{ color: 'var(--accent-2)' }} />
            <p className="font-mono-num text-sm font-bold">{totalKcal}</p>
            <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>kcal est.</p>
          </div>
        </div>
      </div>

      {history.length >= 2 && (
        <section className="hud-card p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            Comparação recente
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {history.slice(0, 2).map((item, index) => (
              <div key={item.id} className="rounded-xl bg-white/5 p-3">
                <p className="text-[9px] uppercase" style={{ color: 'var(--text-muted)' }}>
                  {index === 0 ? 'Último treino' : 'Anterior'}
                </p>
                <p className="mt-1 truncate font-display text-sm font-bold">{item.workoutTitle}</p>
                <p className="mt-2 font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {item.distanceKm.toFixed(1)} km • {formatDurationLabel(item.durationSec)} • {item.avgSpeedKmh.toFixed(1)} km/h
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Session List */}
      {history.length === 0 ? (
        <div className="hud-card p-8 text-center space-y-2">
          <Zap className="mx-auto h-8 w-8 opacity-40" style={{ color: 'var(--accent)' }} />
          <p className="font-display text-base font-bold">Nenhum treino registrado ainda</p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Complete sua primeira corrida guiada ou livre para começar a acumular XP!
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {history.map((item) => {
            const dateStr = new Date(item.completedAt).toLocaleDateString('pt-BR', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div key={item.id} className="hud-card p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-display text-sm font-bold">{item.workoutTitle}</p>
                    <span
                      className="rounded-full px-2 py-0.5 font-mono-num text-[10px] font-bold shrink-0"
                      style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--accent-2)' }}
                    >
                      +{item.xpEarned} XP
                    </span>
                  </div>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {dateStr}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3 font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <span>{formatDurationLabel(item.durationSec)}</span>
                    <span>{item.distanceKm.toFixed(2)} km</span>
                    <span>{item.avgSpeedKmh.toFixed(1)} km/h</span>
                    <span>{item.calories} kcal</span>
                    {item.avgHeartRateBpm !== undefined && (
                      <span className="text-rose-300">{item.avgHeartRateBpm} bpm</span>
                    )}
                    {item.bluetoothDevice && (
                      <span className="text-[#00F0FF]">{item.bluetoothDevice}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/5 hover:bg-red-500/20 text-white/45 hover:text-red-400 cursor-pointer"
                  aria-label="Excluir sessão"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const GoalProgress: React.FC<{
  label: string;
  value: number;
  target: number;
  suffix: string;
  decimal?: boolean;
}> = ({ label, value, target, suffix, decimal }) => {
  const displayValue = decimal ? value.toFixed(1) : String(value);
  const progress = Math.min(100, Math.max(0, (value / target) * 100));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
        <span>{label}</span>
        <span className="font-mono-num">{displayValue}{suffix} / {target}{suffix}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full"
          style={{ width: `${progress}%`, background: 'linear-gradient(90deg, var(--accent), var(--accent-2))' }}
        />
      </div>
    </div>
  );
};
