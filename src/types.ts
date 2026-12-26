export type ThemeMode = 'bankai' | 'cyber' | 'sport';

export type IntensityZone =
  | 'warmup'
  | 'easy'
  | 'tempo'
  | 'sprint'
  | 'incline'
  | 'cooldown';

export interface WorkoutBlock {
  id: string;
  label: string;
  zone: IntensityZone;
  durationSec: number;
  speedKmh: number;
  inclinePct: number;
}

export interface WorkoutPlan {
  id: string;
  title: string;
  subtitle: string;
  category: 'HIIT' | 'Progressivo' | 'Subida' | 'Resistência' | 'Personalizado';
  difficulty: 'Iniciante' | 'Intermediário' | 'Intenso' | 'Bankai';
  blocks: WorkoutBlock[];
  isCustom?: boolean;
}

export interface SessionRecord {
  id: string;
  workoutId: string;
  workoutTitle: string;
  completedAt: string; // ISO
  durationSec: number;
  distanceKm: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  maxInclinePct: number;
  calories: number;
  xpEarned: number;
  blocksCompleted: number;
  totalBlocks: number;
  mode: 'guided' | 'free';
  avgHeartRateBpm?: number;
  bluetoothDevice?: string;
  postWorkoutFeedback?: 'easy' | 'ideal' | 'hard';
}

export interface AppSettings {
  theme: ThemeMode;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  weightKg: number;
  bleRemoteControl: boolean;
  geminiApiKey?: string;
  weeklyGoals?: WeeklyGoals;
  reminderEnabled?: boolean;
  reminderTime?: string;
  hydrationAlerts?: boolean;
  maintenanceAlerts?: boolean;
  pauseAlerts?: boolean;
}

export interface WeeklyGoals {
  sessions: number;
  durationMinutes: number;
  distanceKm: number;
}

export interface ZoneMeta {
  id: IntensityZone;
  name: string;
  shortName: string;
  cue: string;
  color: string;
  glow: string;
  softBg: string;
  xpMultiplier: number;
  intensity: number; // 1-5
}

export type AppTab =
  | 'dashboard'
  | 'training'
  | 'live'
  | 'programs'
  | 'history'
  | 'stats'
  | 'bluetooth'
  | 'equipment'
  | 'profile';
