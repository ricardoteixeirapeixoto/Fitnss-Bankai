import { AppSettings, SessionRecord, WorkoutPlan } from '../types';

const KEYS = {
  settings: 'fitnss_bankai_settings_v1',
  customWorkouts: 'fitnss_bankai_custom_workouts_v1',
  history: 'fitnss_bankai_history_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'bankai',
  soundEnabled: true,
  voiceEnabled: true,
  vibrationEnabled: true,
  weightKg: 75,
  bleRemoteControl: false,
  geminiApiKey: '',
  weeklyGoals: {
    sessions: 4,
    durationMinutes: 120,
    distanceKm: 15,
  },
  reminderEnabled: false,
  reminderTime: '18:00',
  hydrationAlerts: true,
  maintenanceAlerts: true,
  pauseAlerts: true,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or private mode
  }
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(KEYS.settings, {}) };
}

export function saveSettings(settings: AppSettings) {
  writeJson(KEYS.settings, settings);
}

export function loadCustomWorkouts(): WorkoutPlan[] {
  return readJson<WorkoutPlan[]>(KEYS.customWorkouts, []);
}

export function saveCustomWorkouts(workouts: WorkoutPlan[]) {
  writeJson(KEYS.customWorkouts, workouts);
}

export function loadHistory(): SessionRecord[] {
  return readJson<SessionRecord[]>(KEYS.history, []);
}

export function saveHistory(history: SessionRecord[]) {
  writeJson(KEYS.history, history);
}
