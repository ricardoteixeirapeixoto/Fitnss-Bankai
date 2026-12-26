import { describe, expect, it } from 'vitest';
import { sanitizeWorkoutPlan } from './aiCoach';

describe('sanitizeWorkoutPlan', () => {
  it('clamps speed and incline to Northmarch M3 limits', () => {
    const plan = sanitizeWorkoutPlan({
      title: 'Teste',
      subtitle: 'Limites',
      category: 'HIIT',
      difficulty: 'Bankai',
      blocks: [{
        id: 'raw-block',
        label: 'Máximos',
        zone: 'sprint',
        durationSec: 99999,
        speedKmh: 99,
        inclinePct: 99,
      }],
    });

    expect(plan.blocks[0].speedKmh).toBe(16);
    expect(plan.blocks[0].inclinePct).toBe(12);
    expect(plan.blocks[0].durationSec).toBe(1800);
  });

  it('creates a safe fallback workout when blocks are missing', () => {
    const plan = sanitizeWorkoutPlan({ title: '', blocks: [] });

    expect(plan.blocks.length).toBeGreaterThanOrEqual(3);
    expect(plan.blocks[0].zone).toBe('warmup');
    expect(plan.blocks.at(-1)?.zone).toBe('cooldown');
  });
});
