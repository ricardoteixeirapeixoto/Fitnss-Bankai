import { RANKS } from '../data/presets';
import { SessionRecord, WorkoutBlock } from '../types';

export function formatTime(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDurationLabel(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s}s`;
  if (s === 0) return `${m} min`;
  return `${m}m ${s}s`;
}

export function formatPace(speedKmh: number): string {
  if (speedKmh <= 0.1) return '--:--';
  const minPerKm = 60 / speedKmh;
  const mins = Math.floor(minPerKm);
  const secs = Math.round((minPerKm - mins) * 60);
  if (secs === 60) return `${mins + 1}:00`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function getTotalDuration(blocks: WorkoutBlock[]): number {
  return blocks.reduce((acc, b) => acc + b.durationSec, 0);
}

export function estimateDistanceKm(blocks: WorkoutBlock[]): number {
  return blocks.reduce((acc, b) => acc + (b.speedKmh * b.durationSec) / 3600, 0);
}

/**
 * ACSM metabolic equation for treadmill kcal/sec estimation.
 */
export function estimateCaloriesPerSecond(speedKmh: number, inclinePct: number, weightKg: number): number {
  const speedMPerMin = (speedKmh * 1000) / 60;
  const grade = Math.max(0, inclinePct) / 100;
  const vo2 =
    speedKmh >= 7.2
      ? 0.2 * speedMPerMin + 0.9 * speedMPerMin * grade + 3.5
      : 0.1 * speedMPerMin + 1.8 * speedMPerMin * grade + 3.5;
  const kcalPerMin = (vo2 * weightKg) / 200;
  return kcalPerMin / 60;
}

export function estimatePlanCalories(blocks: WorkoutBlock[], weightKg: number): number {
  return Math.round(
    blocks.reduce((sum, b) => sum + estimateCaloriesPerSecond(b.speedKmh, b.inclinePct, weightKg) * b.durationSec, 0)
  );
}

export function getRankInfo(totalXp: number) {
  let current = RANKS[0];
  let next = RANKS[1] ?? null;
  for (let i = 0; i < RANKS.length; i++) {
    if (totalXp >= RANKS[i].minXp) {
      current = RANKS[i];
      next = RANKS[i + 1] ?? null;
    }
  }
  const progress = next
    ? Math.min(100, Math.max(0, ((totalXp - current.minXp) / (next.minXp - current.minXp)) * 100))
    : 100;
  return { current, next, progress, xpToNext: next ? Math.max(0, next.minXp - totalXp) : 0 };
}

export function computeStreak(history: SessionRecord[]): number {
  if (history.length === 0) return 0;
  const uniqueDays = new Set(
    history.map((h) => {
      const d = new Date(h.completedAt);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })
  );

  const dayKey = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  const cursor = new Date();
  if (!uniqueDays.has(dayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDays.has(dayKey(cursor))) return 0;
  }

  let streak = 0;
  while (uniqueDays.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getWeekStart(date: Date = new Date()): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

export function getWeeklyStats(history: SessionRecord[], date = new Date()) {
  const start = getWeekStart(date);
  const sessions = history.filter((item) => new Date(item.completedAt) >= start);
  return {
    sessions: sessions.length,
    durationMinutes: Math.round(sessions.reduce((sum, item) => sum + item.durationSec, 0) / 60),
    distanceKm: sessions.reduce((sum, item) => sum + item.distanceKm, 0),
  };
}
