import { describe, expect, it } from 'vitest';
import { computeStreak, getWeeklyStats } from './metrics';
import { SessionRecord } from '../types';

function session(completedAt: string, overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: completedAt,
    workoutId: 'test',
    workoutTitle: 'Teste',
    completedAt,
    durationSec: 1200,
    distanceKm: 3,
    avgSpeedKmh: 9,
    maxSpeedKmh: 11,
    maxInclinePct: 4,
    calories: 100,
    xpEarned: 100,
    blocksCompleted: 1,
    totalBlocks: 1,
    mode: 'guided',
    ...overrides,
  };
}

describe('weekly metrics', () => {
  it('counts streak across today and yesterday', () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    expect(computeStreak([
      session(today.toISOString()),
      session(yesterday.toISOString()),
    ])).toBe(2);
  });

  it('returns zero streak when recent sessions are not consecutive', () => {
    const old = new Date();
    old.setDate(old.getDate() - 3);
    expect(computeStreak([session(old.toISOString())])).toBe(0);
  });

  it('sums sessions, minutes and distance from the current week', () => {
    const now = new Date();
    const stats = getWeeklyStats([
      session(now.toISOString(), { durationSec: 1800, distanceKm: 4.5 }),
      session(now.toISOString(), { durationSec: 900, distanceKm: 2 }),
    ], now);

    expect(stats.sessions).toBe(2);
    expect(stats.durationMinutes).toBe(45);
    expect(stats.distanceKm).toBe(6.5);
  });
});
