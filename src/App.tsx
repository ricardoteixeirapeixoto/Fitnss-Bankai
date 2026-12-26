import React, { useEffect, useMemo, useState } from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  Flame,
  History,
  Home,
  Play,
  PlusCircle,
  Trash2,
  Zap,
  Timer,
  Route,
  Sparkles,
  HeartPulse,
  Target,
  Activity,
  Dumbbell,
  BarChart3,
  Cpu,
  UserRound,
} from 'lucide-react';
import { ActiveRunHUD } from './components/ActiveRunHUD';
import { BlockTimeline } from './components/BlockTimeline';
import { BluetoothModal } from './components/BluetoothModal';
import { BuilderView } from './components/BuilderView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { SummaryScreen } from './components/SummaryScreen';
import { AiAnalysisCard } from './components/AiAnalysisCard';
import { PRESET_WORKOUTS } from './data/presets';
import { useTreadmillBluetooth } from './hooks/useTreadmillBluetooth';
import {
  computeStreak,
  estimateDistanceKm,
  estimatePlanCalories,
  formatDurationLabel,
  getRankInfo,
  getTotalDuration,
} from './lib/metrics';
import {
  loadCustomWorkouts,
  loadHistory,
  loadSettings,
  saveCustomWorkouts,
  saveHistory,
  saveSettings,
} from './lib/storage';
import { AppSettings, AppTab, SessionRecord, WorkoutPlan } from './types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface RegisteredEquipment {
  id: string;
  name: string;
  model: string;
  protocol: string;
  registeredAt: string;
}

const FREE_RUN_PLAN: WorkoutPlan = {
  id: 'free-run',
  title: 'Corrida Livre Dinâmica',
  subtitle: 'Controle livre com troca de zonas em 1 toque.',
  category: 'HIIT',
  difficulty: 'Intermediário',
  blocks: [
    { id: 'fr-1', label: 'Corrida Livre', zone: 'easy', durationSec: 3600, speedKmh: 6.0, inclinePct: 1 },
  ],
};

const CATEGORIES = ['Todos', 'HIIT', 'Progressivo', 'Subida', 'Resistência', 'Personalizado'] as const;

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [customWorkouts, setCustomWorkouts] = useState<WorkoutPlan[]>(() => loadCustomWorkouts());
  const [history, setHistory] = useState<SessionRecord[]>(() => loadHistory());
  const [tab, setTab] = useState<AppTab>('dashboard');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('Todos');
  const [equipment, setEquipment] = useState<RegisteredEquipment[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('fitnss_registered_equipment') ?? '[]') as RegisteredEquipment[];
    } catch {
      return [];
    }
  });
  const [equipmentName, setEquipmentName] = useState('Northmarch M3');
  const [equipmentModel, setEquipmentModel] = useState('');
  const [statsPeriod, setStatsPeriod] = useState<'week' | 'month'>('week');
  const [virtualEnvironment, setVirtualEnvironment] = useState<'coast' | 'forest' | 'city' | 'mountain'>('coast');

  // Active run & summary state
  const [activeRun, setActiveRun] = useState<{ mode: 'guided' | 'free'; plan: WorkoutPlan; environment?: 'coast' | 'forest' | 'city' | 'mountain' } | null>(null);
  const [summary, setSummary] = useState<{ session: SessionRecord; plan: WorkoutPlan; mode: 'guided' | 'free' } | null>(null);
  const [btModalOpen, setBtModalOpen] = useState(false);
  const [builderPrompt, setBuilderPrompt] = useState('');

  // Web Bluetooth FTMS treadmill controller
  const ble = useTreadmillBluetooth();

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // Apply theme attribute to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'elite');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        settings.theme === 'cyber' ? '#05060F' : settings.theme === 'sport' ? '#0B0D10' : '#070709'
      );
    }
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveCustomWorkouts(customWorkouts);
  }, [customWorkouts]);

  useEffect(() => {
    localStorage.setItem('fitnss_registered_equipment', JSON.stringify(equipment));
  }, [equipment]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!settings.reminderEnabled) return;

    const checkReminder = () => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (hhmm !== (settings.reminderTime ?? '18:00')) return;

      const dayKey = now.toISOString().slice(0, 10);
      const storageKey = `fitnss_bankai_reminder_${dayKey}_${settings.reminderTime ?? '18:00'}`;
      if (localStorage.getItem(storageKey)) return;

      localStorage.setItem(storageKey, 'shown');
      const options: NotificationOptions = {
        body: 'Seu próximo passo pode ser uma caminhada leve ou outro treino adaptado ao seu ritmo.',
        icon: '/icon.svg',
        badge: '/icon.svg',
        tag: 'fitnss-bankai-daily-reminder',
      };
      navigator.serviceWorker?.getRegistration().then((registration) => {
        if (registration) {
          registration.showNotification('FITNSS // BANKAI', options);
        } else {
          new Notification('FITNSS // BANKAI', options);
        }
      });
    };

    checkReminder();
    const timer = window.setInterval(checkReminder, 60_000);
    return () => window.clearInterval(timer);
  }, [settings.reminderEnabled, settings.reminderTime]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const allWorkouts = useMemo(() => [...customWorkouts, ...PRESET_WORKOUTS], [customWorkouts]);
  const filteredWorkouts = useMemo(
    () => (category === 'Todos' ? allWorkouts : allWorkouts.filter((w) => w.category === category)),
    [allWorkouts, category]
  );

  const totalXp = useMemo(() => history.reduce((sum, s) => sum + s.xpEarned, 0), [history]);
  const streak = useMemo(() => computeStreak(history), [history]);
  const rank = useMemo(() => getRankInfo(totalXp), [totalXp]);
  const nextAction = useMemo(() => {
    const goals = settings.weeklyGoals ?? { sessions: 4, durationMinutes: 120, distanceKm: 15 };
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const weekSessions = history.filter((item) => new Date(item.completedAt) >= start);
    const weekMinutes = Math.round(
      weekSessions.reduce((sum, item) => sum + item.durationSec, 0) / 60
    );
    const weekDistance = weekSessions.reduce((sum, item) => sum + item.distanceKm, 0);
    const latest = weekSessions[0] ?? history[0];

    if (latest?.postWorkoutFeedback === 'hard' || (latest?.avgHeartRateBpm ?? 0) >= 165) {
      return {
        title: 'Hoje, priorize recuperação',
        detail: 'Seu último treino foi exigente. Uma caminhada leve ou base aeróbica confortável pode manter o ritmo sem sobrecarregar.',
        prompt: 'Treino leve de 15 min para recuperação, velocidade baixa e inclinação moderada',
        accent: '#FF5577',
      };
    }

    if (weekSessions.length === 0) {
      return {
        title: 'Hora de começar sua semana',
        detail: `Complete ${goals.sessions} treinos ou ${goals.durationMinutes} minutos para atingir suas metas.`,
        prompt: 'Treino progressivo leve de 15 min para iniciar a semana',
        accent: 'var(--accent)',
      };
    }

    if (weekSessions.length >= goals.sessions && weekMinutes >= goals.durationMinutes) {
      return {
        title: 'Metas semanais concluídas!',
        detail: 'Você atingiu a frequência e o tempo previstos. Preserve a consistência e use um treino leve ou uma caminhada.',
        prompt: 'Treino leve de 20 min para consolidar a semana',
        accent: '#10F5A0',
      };
    }

    const sessionRemaining = Math.max(0, goals.sessions - weekSessions.length);
    const minuteRemaining = Math.max(0, goals.durationMinutes - weekMinutes);
    const distanceRemaining = Math.max(0, goals.distanceKm - weekDistance);
    return {
      title: 'Próximo treino estratégico',
      detail: `Faltam ${sessionRemaining} treino(s), ${minuteRemaining} min e ${distanceRemaining.toFixed(1)} km para sua meta semanal.`,
      prompt:
        minuteRemaining <= 20
          ? 'Treino progressivo curto de 15 a 20 min para fechar minhas metas semanais'
          : 'Treino progressivo de 25 min com ritmo seguro para avançar minhas metas semanais',
      accent: 'var(--accent)',
    };
  }, [history, settings.weeklyGoals]);

  const weekMetrics = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const sessions = history.filter((item) => new Date(item.completedAt) >= start);
    return {
      sessions: sessions.length,
      minutes: Math.round(sessions.reduce((sum, item) => sum + item.durationSec, 0) / 60),
      distance: sessions.reduce((sum, item) => sum + item.distanceKm, 0),
      calories: sessions.reduce((sum, item) => sum + item.calories, 0),
    };
  }, [history]);

  const updateSettings = (partial: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  };

  const handleRequestReminderPermission = async () => {
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') setInstallPrompt(null);
  };

  const handleRegisterEquipment = () => {
    if (!equipmentName.trim()) return;
    setEquipment((prev) => [
      {
        id: `eq-${Date.now()}`,
        name: equipmentName.trim(),
        model: equipmentModel.trim() || 'Modelo não informado',
        protocol: ble.protocol ?? 'Não detectado',
        registeredAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setEquipmentModel('');
  };

  const handleExportReport = () => {
    window.print();
  };

  const handleCompleteRun = (record: SessionRecord) => {
    setHistory((prev) => [record, ...prev]);
    if (activeRun) {
      setSummary({ session: record, plan: activeRun.plan, mode: activeRun.mode });
    }
    setActiveRun(null);
  };

  const handleSaveCustom = (plan: WorkoutPlan) => {
    setCustomWorkouts((prev) => [plan, ...prev]);
  };

  const handleDeleteCustom = (id: string) => {
    setCustomWorkouts((prev) => prev.filter((w) => w.id !== id));
  };

  const handlePostWorkoutFeedback = (feedback: 'easy' | 'ideal' | 'hard') => {
    if (!summary) return;
    const updatedSession = { ...summary.session, postWorkoutFeedback: feedback };
    setSummary({ ...summary, session: updatedSession });
    setHistory((prev) => prev.map((item) => item.id === updatedSession.id ? updatedSession : item));
  };

  // Full-screen Active Run HUD
  if (activeRun) {
    return (
      <>
        <ActiveRunHUD
          mode={activeRun.mode}
          plan={activeRun.plan}
          settings={settings}
          ble={ble}
          environment={activeRun.environment ?? virtualEnvironment}
          onOpenBluetooth={() => setBtModalOpen(true)}
          onUpdateSettings={updateSettings}
          onComplete={handleCompleteRun}
          onExit={() => setActiveRun(null)}
        />
        {btModalOpen && (
          <BluetoothModal
            ble={ble}
            remoteControlEnabled={settings.bleRemoteControl}
            onToggleRemoteControl={(enabled) => updateSettings({ bleRemoteControl: enabled })}
            onClose={() => setBtModalOpen(false)}
          />
        )}
      </>
    );
  }

  // Full-screen Summary Screen
  if (summary) {
    return (
      <SummaryScreen
        session={summary.session}
        history={[summary.session, ...history]}
        weightKg={settings.weightKg}
        apiKey={settings.geminiApiKey}
        voiceEnabled={settings.voiceEnabled}
        totalXpAfter={totalXp}
        onClose={() => {
          setSummary(null);
          setTab('dashboard');
        }}
        onRepeat={() => {
          const { mode, plan } = summary;
          setSummary(null);
          setActiveRun({ mode, plan });
        }}
        onFeedback={handlePostWorkoutFeedback}
        onUseSuggestedPrompt={(prompt) => {
          const feedback = summary.session.postWorkoutFeedback;
          const adaptation =
            feedback === 'hard'
              ? ' Adapte para um treino mais leve, com recuperação maior e menor velocidade.'
              : feedback === 'easy'
                ? ' Adapte para um treino um pouco mais desafiador, aumentando progressivamente velocidade ou inclinação.'
                : '';
          setBuilderPrompt(`${prompt}${adaptation}`);
          setSummary(null);
          setTab('training');
        }}
      />
    );
  }

  return (
    <div className="premium-shell min-h-[100dvh] flex flex-col">
      {/* Top Header */}
      <header className="premium-header sticky top-0 z-30 safe-pt">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between px-4 py-3 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div
              className="premium-brand-mark flex h-11 w-11 items-center justify-center rounded-2xl font-display font-bold shadow-lg"
              style={{
                background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                color: 'var(--accent-contrast)',
                boxShadow: '0 0 24px -4px var(--accent-glow)',
              }}
            >
              <Zap className="h-6 w-6 fill-current" />
            </div>
            <div>
              <h1 className="premium-brand-name font-display text-lg font-extrabold leading-none tracking-[0.08em]">
                FITNSS <span style={{ color: 'var(--accent)' }}>//</span> BANKAI
              </h1>
              <p className="premium-brand-subtitle text-[11px] font-bold uppercase tracking-[0.22em] mt-1" style={{ color: 'var(--text-muted)' }}>
                Esteira Dinâmica
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBtModalOpen(true)}
              className="flex h-8 items-center gap-1.5 rounded-full px-2.5 font-display text-[11px] font-bold uppercase tracking-wider border transition cursor-pointer"
              style={{
                borderColor: ble.status === 'connected' ? 'rgba(0,240,255,0.55)' : 'rgba(255,255,255,0.12)',
                background: ble.status === 'connected' ? 'rgba(0,240,255,0.14)' : 'rgba(255,255,255,0.04)',
                color: ble.status === 'connected' ? '#00F0FF' : 'var(--text-secondary)',
              }}
              aria-label="Conectar esteira Bluetooth"
              title="Conectar esteira via Bluetooth FTMS"
            >
              {ble.status === 'connected' ? (
                <BluetoothConnected className="h-3.5 w-3.5" />
              ) : (
                <Bluetooth className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {ble.status === 'connected'
                  ? ble.protocol === 'fitshow'
                    ? 'FitShow'
                    : 'FTMS'
                  : 'BT'}
              </span>
            </button>
            <div className="elite-theme-badge" aria-label="Tema Fitnss Elite ativo">
              <span />
              Elite
            </div>
          </div>
        </div>
      </header>

      {/* Hybrid dashboard rail: desktop sidebar, action-first navigation */}
      <aside className="dashboard-rail" aria-label="Navegação principal">
        <div className="dashboard-rail-brand">
          <span>FB</span>
        </div>
        <div className="dashboard-rail-actions">
          <NavBtn icon={<Home className="h-5 w-5" />} label="Dashboard" active={tab === 'dashboard'} onClick={() => setTab('dashboard')} />
          <NavBtn icon={<Dumbbell className="h-5 w-5" />} label="Treinamento" active={tab === 'training'} onClick={() => setTab('training')} />
          <NavBtn icon={<Activity className="h-5 w-5" />} label="Ao vivo" active={tab === 'live'} onClick={() => setTab('live')} />
          <NavBtn icon={<PlusCircle className="h-5 w-5" />} label="Programas" active={tab === 'programs'} onClick={() => setTab('programs')} />
          <NavBtn icon={<History className="h-5 w-5" />} label="Histórico" active={tab === 'history'} onClick={() => setTab('history')} />
          <NavBtn icon={<BarChart3 className="h-5 w-5" />} label="Estatísticas" active={tab === 'stats'} onClick={() => setTab('stats')} />
          <NavBtn icon={<Bluetooth className="h-5 w-5" />} label="Bluetooth" active={tab === 'bluetooth'} onClick={() => setTab('bluetooth')} />
          <NavBtn icon={<Cpu className="h-5 w-5" />} label="Equipamentos" active={tab === 'equipment'} onClick={() => setTab('equipment')} />
          <NavBtn icon={<UserRound className="h-5 w-5" />} label="Perfil" active={tab === 'profile'} onClick={() => setTab('profile')} />
        </div>
      </aside>

      {/* Main Content */}
      <main className="premium-main mx-auto w-full max-w-[1180px] flex-1 px-4 pt-5 pb-28 lg:px-8 lg:pt-8">
        {tab === 'dashboard' && (
          <div className="space-y-5">
            <section className="dashboard-section-heading">
              <div>
                <span>Centro de missão</span>
                <h2>Hoje, comece pelo próximo passo</h2>
              </div>
              <div className="dashboard-status">
                <span className="dashboard-status-dot" />
                {isOnline ? 'Sistema pronto' : 'Modo offline'}
              </div>
            </section>

            <section className="dashboard-metrics" aria-label="Resumo semanal">
              <article>
                <div className="dashboard-metric-icon"><Timer className="h-4 w-4" /></div>
                <div>
                  <span>Esta semana</span>
                  <strong>{weekMetrics.minutes}<small> min</small></strong>
                </div>
                <div className="dashboard-metric-progress">
                  <i style={{ width: `${Math.min(100, (weekMetrics.minutes / (settings.weeklyGoals?.durationMinutes ?? 120)) * 100)}%` }} />
                </div>
              </article>
              <article>
                <div className="dashboard-metric-icon"><Route className="h-4 w-4" /></div>
                <div>
                  <span>Distância</span>
                  <strong>{weekMetrics.distance.toFixed(1)}<small> km</small></strong>
                </div>
                <div className="dashboard-metric-progress">
                  <i style={{ width: `${Math.min(100, (weekMetrics.distance / (settings.weeklyGoals?.distanceKm ?? 15)) * 100)}%` }} />
                </div>
              </article>
              <article>
                <div className="dashboard-metric-icon"><Flame className="h-4 w-4" /></div>
                <div>
                  <span>Energia</span>
                  <strong>{weekMetrics.calories}<small> kcal</small></strong>
                </div>
                <div className="dashboard-metric-trend">+ {weekMetrics.sessions} sessões</div>
              </article>
            </section>

            <AiAnalysisCard
              session={null}
              history={history}
              weightKg={settings.weightKg}
              apiKey={settings.geminiApiKey}
              voiceEnabled={settings.voiceEnabled}
              onUseSuggestedPrompt={(prompt) => {
                setBuilderPrompt(prompt);
                setTab('training');
              }}
            />

            {/* Hero Status + Quick Start Free Run */}
            <section className="premium-hero hud-card-strong relative overflow-hidden p-5 space-y-4 lg:p-8">
              <div
                className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl animate-energy-breath"
                style={{ background: 'var(--accent-glow)' }}
              />

              <div className="relative flex items-center justify-between gap-3">
                <div>
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-display font-bold uppercase tracking-[0.2em]"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Patente {rank.current.name}
                  </span>
                  <h2 className="font-display text-2xl font-bold leading-tight mt-0.5">
                    Pronto para acelerar?
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono-num text-xl font-extrabold" style={{ color: 'var(--accent-2)' }}>
                    {totalXp} XP
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {streak > 0 ? `${streak}d streak` : 'Comece hoje'}
                  </p>
                </div>
              </div>

              <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${rank.progress}%`,
                    background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => setActiveRun({ mode: 'free', plan: FREE_RUN_PLAN })}
                className="relative hud-slash flex h-13 w-full items-center justify-center gap-2 rounded-2xl font-display text-sm font-bold uppercase tracking-wider transition-transform active:scale-[0.98] cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                  color: 'var(--accent-contrast)',
                  boxShadow: '0 8px 26px -6px var(--accent-glow)',
                }}
              >
                <Play className="h-4 w-4 fill-current" /> Corrida Livre (1 Toque)
              </button>
            </section>

            <section className="hud-card-strong hud-slash p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    background: `${nextAction.accent}20`,
                    color: nextAction.accent,
                  }}
                >
                  {nextAction.accent === '#FF5577'
                    ? <HeartPulse className="h-5 w-5" />
                    : <Target className="h-5 w-5" />}
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold">{nextAction.title}</p>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {nextAction.detail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBuilderPrompt(nextAction.prompt);
                  setTab('training');
                }}
                className="hud-slash flex h-11 w-full items-center justify-center gap-2 rounded-xl font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                  color: 'var(--accent-contrast)',
                }}
              >
                <Sparkles className="h-4 w-4" /> Gerar próximo treino
              </button>
            </section>

            {/* Action cards */}
            <section className="action-card-grid">
              <button
                type="button"
                onClick={() => setActiveRun({ mode: 'free', plan: FREE_RUN_PLAN })}
                className="action-card action-card-primary"
              >
                <span className="action-card-icon"><Zap className="h-5 w-5" /></span>
                <span>
                  <small>Ação rápida</small>
                  <strong>Corrida livre</strong>
                </span>
                <span className="action-card-arrow">→</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('training')}
                className="action-card"
              >
                <span className="action-card-icon"><Sparkles className="h-5 w-5" /></span>
                <span>
                  <small>Criar com IA</small>
                  <strong>Novo plano</strong>
                </span>
                <span className="action-card-arrow">→</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className="action-card"
              >
                <span className="action-card-icon"><History className="h-5 w-5" /></span>
                <span>
                  <small>Performance</small>
                  <strong>Ver evolução</strong>
                </span>
                <span className="action-card-arrow">→</span>
              </button>
            </section>

            {/* Category Filter Pills */}
            <section className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className="shrink-0 rounded-full px-3.5 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition cursor-pointer border"
                    style={{
                      background: active ? 'var(--accent)' : 'rgba(255,255,255,0.04)',
                      borderColor: active ? 'var(--accent)' : 'rgba(255,255,255,0.1)',
                      color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </section>

            {/* Workout Cards */}
            <section className="premium-workouts grid grid-cols-1 gap-3.5">
              {filteredWorkouts.length === 0 ? (
                <div className="hud-card p-6 text-center space-y-2">
                  <p className="font-display text-sm font-bold">Nenhum treino nessa categoria</p>
                  <button
                    type="button"
                    onClick={() => setTab('training')}
                    className="text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    Criar treino personalizado →
                  </button>
                </div>
              ) : (
                filteredWorkouts.map((plan) => {
                  const totalSec = getTotalDuration(plan.blocks);
                  const estKm = estimateDistanceKm(plan.blocks);
                  const estKcal = estimatePlanCalories(plan.blocks, settings.weightKg);
                  const maxSpeed = Math.max(...plan.blocks.map((b) => b.speedKmh));

                  return (
                    <article
                      key={plan.id}
                      className="hud-card p-4 space-y-3 transition hover:border-[var(--border-strong)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                              style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--accent)' }}
                            >
                              {plan.category}
                            </span>
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border border-white/10"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {plan.difficulty}
                            </span>
                          </div>
                          <h3 className="font-display text-lg font-bold leading-snug">{plan.title}</h3>
                          <p className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                            {plan.subtitle}
                          </p>
                        </div>

                        {plan.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustom(plan.id)}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/45 hover:bg-red-500/20 hover:text-red-400 cursor-pointer"
                            aria-label="Excluir treino personalizado"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Zone Energy Profile Sparkline */}
                      <div className="rounded-xl bg-black/25 px-2.5 py-2">
                        <BlockTimeline blocks={plan.blocks} height={28} />
                      </div>

                      {/* Quick metrics + Start CTA */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3 font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>
                          <span className="inline-flex items-center gap-1">
                            <Timer className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                            {formatDurationLabel(totalSec)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Route className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                            {estKm.toFixed(1)} km
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Flame className="h-3.5 w-3.5" style={{ color: 'var(--accent-2)' }} />
                            {estKcal} kcal
                          </span>
                          <span className="hidden sm:inline text-white/40">máx {maxSpeed} km/h</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setActiveRun({ mode: 'guided', plan })}
                          className="hud-slash flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 font-display text-xs font-bold uppercase tracking-wider transition-transform active:scale-95 cursor-pointer"
                          style={{
                            background: 'var(--accent)',
                            color: 'var(--accent-contrast)',
                          }}
                        >
                          <Play className="h-3.5 w-3.5 fill-current" /> Iniciar
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </div>
        )}

        {tab === 'training' && (
          <BuilderView
            weightKg={settings.weightKg}
            history={history}
            apiKey={settings.geminiApiKey}
            voiceEnabled={settings.voiceEnabled}
            initialPrompt={builderPrompt}
            onSave={handleSaveCustom}
            onSaveAndStart={(plan) => {
              handleSaveCustom(plan);
              setActiveRun({ mode: 'guided', plan });
            }}
          />
        )}

        {tab === 'programs' && (
          <div className="space-y-5 pb-6">
            <ModuleHeading eyebrow="Biblioteca" title="Programas de exercícios" />
            <section className="premium-workouts grid grid-cols-1 gap-3.5">
              {allWorkouts.map((plan) => {
                const totalSec = getTotalDuration(plan.blocks);
                const estKm = estimateDistanceKm(plan.blocks);
                return (
                  <article key={plan.id} className="hud-card p-4 space-y-3">
                    <div>
                      <div className="mb-1 flex items-center gap-2">
                        <span className="rounded-full bg-white/8 px-2 py-1 text-[10px] font-bold uppercase" style={{ color: 'var(--accent)' }}>{plan.category}</span>
                        <span className="text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>{plan.difficulty}</span>
                      </div>
                      <h3 className="font-display text-lg font-bold">{plan.title}</h3>
                      <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>{plan.subtitle}</p>
                    </div>
                    <BlockTimeline blocks={plan.blocks} height={24} />
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>{formatDurationLabel(totalSec)} • {estKm.toFixed(1)} km</span>
                      <button type="button" onClick={() => setActiveRun({ mode: 'guided', plan })} className="rounded-xl px-4 py-2.5 font-display text-xs font-bold uppercase" style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}>
                        Iniciar
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          </div>
        )}

        {tab === 'live' && (
          <div className="space-y-5 pb-6">
            <ModuleHeading eyebrow="Telemetria" title="Monitoramento em tempo real" />
            <section className="live-console hud-card-strong p-5">
              <div className="live-console-status">
                <span className={ble.status === 'connected' ? 'live-dot live-dot-on' : 'live-dot'} />
                {ble.status === 'connected' ? 'Esteira conectada' : 'Aguardando esteira'}
              </div>
              <div className="virtual-environment-grid" aria-label="Ambientes virtuais">
                {([
                  ['coast', 'Costa'],
                  ['forest', 'Floresta'],
                  ['city', 'Cidade'],
                  ['mountain', 'Montanha'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setVirtualEnvironment(id)}
                    className={virtualEnvironment === id ? 'active' : ''}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="live-console-grid">
                <LiveMetric label="Velocidade" value={ble.telemetry?.speedKmh?.toFixed(1) ?? '0.0'} unit="km/h" />
                <LiveMetric label="Inclinação" value={ble.telemetry?.inclinePct?.toFixed(1) ?? '0.0'} unit="%" />
                <LiveMetric label="Pulso" value={ble.telemetry?.heartRateBpm?.toString() ?? '--'} unit="bpm" />
                <LiveMetric label="Distância" value={ble.telemetry?.distanceM ? (ble.telemetry.distanceM / 1000).toFixed(2) : '0.00'} unit="km" />
              </div>
              <button type="button" onClick={() => ble.status === 'connected' ? setActiveRun({ mode: 'free', plan: FREE_RUN_PLAN, environment: virtualEnvironment }) : setBtModalOpen(true)} className="mt-5 h-12 w-full rounded-xl font-display text-sm font-bold uppercase" style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}>
                {ble.status === 'connected' ? 'Iniciar corrida livre' : 'Conectar esteira'}
              </button>
            </section>
            <section className="hud-card p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-300">
                  <HeartPulse className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-sm font-bold">Aviso de segurança</p>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Interrompa o treino em caso de tontura, dor no peito ou falta de ar. Os dados de saúde são opcionais e não substituem orientação médica.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {tab === 'stats' && (
          <div className="space-y-5 pb-6">
            <ModuleHeading eyebrow="Performance" title="Estatísticas" />
            <button type="button" onClick={handleExportReport} className="print-report-button h-11 rounded-xl px-4 font-display text-xs font-bold uppercase" style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}>
              Exportar relatório / PDF
            </button>
            <section className="stats-grid">
              <StatsCard label="Treinos concluídos" value={String(history.length)} icon={<History className="h-5 w-5" />} />
              <StatsCard label="Tempo acumulado" value={formatDurationLabel(history.reduce((sum, item) => sum + item.durationSec, 0))} icon={<Timer className="h-5 w-5" />} />
              <StatsCard label="Distância total" value={`${history.reduce((sum, item) => sum + item.distanceKm, 0).toFixed(1)} km`} icon={<Route className="h-5 w-5" />} />
              <StatsCard label="XP acumulado" value={`${totalXp} XP`} icon={<Zap className="h-5 w-5" />} />
            </section>
            <section className="hud-card p-5">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Últimos treinos</p>
                  <h3 className="font-display text-lg font-bold">Volume recente</h3>
                </div>
                <div className="flex rounded-xl border border-white/8 p-1">
                  {(['week', 'month'] as const).map((period) => (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setStatsPeriod(period)}
                      className="rounded-lg px-3 py-1.5 text-[10px] font-bold uppercase"
                      style={{
                        background: statsPeriod === period ? 'var(--accent)' : 'transparent',
                        color: statsPeriod === period ? 'var(--accent-contrast)' : 'var(--text-muted)',
                      }}
                    >
                      {period === 'week' ? 'Semana' : 'Mês'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="stats-bars">
                {statsPeriod === 'week'
                  ? [0, 1, 2, 3, 4, 5, 6].map((day) => {
                      const distance = history
                        .filter((item) => new Date(item.completedAt).getDay() === day)
                        .reduce((sum, item) => sum + item.distanceKm, 0);
                      return <span key={day} title={`Dia ${day}`}><i style={{ height: `${Math.max(8, distance * 14)}%` }} /></span>;
                    })
                  : [5, 4, 3, 2, 1, 0].map((monthsAgo) => {
                      const date = new Date();
                      const month = date.getMonth() - monthsAgo;
                      const distance = history
                        .filter((item) => {
                          const completed = new Date(item.completedAt);
                          return completed.getMonth() === ((month % 12 + 12) % 12) && completed.getFullYear() === date.getFullYear();
                        })
                        .reduce((sum, item) => sum + item.distanceKm, 0);
                      return <span key={monthsAgo} title={`${((month % 12 + 12) % 12) + 1}`}><i style={{ height: `${Math.max(8, distance * 8)}%` }} /></span>;
                    })}
              </div>
            </section>
          </div>
        )}

        {tab === 'bluetooth' && (
          <div className="space-y-5 pb-6">
            <ModuleHeading eyebrow="Conectividade" title="Conexão Bluetooth" />
            <section className="hud-card-strong p-5">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: ble.status === 'connected' ? 'rgba(16,245,160,.12)' : 'rgba(255,255,255,.06)', color: ble.status === 'connected' ? '#10F5A0' : 'var(--accent)' }}>
                  {ble.status === 'connected' ? <BluetoothConnected className="h-7 w-7" /> : <Bluetooth className="h-7 w-7" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg font-bold">{ble.status === 'connected' ? ble.deviceName : 'Nenhum equipamento conectado'}</p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{ble.status === 'connected' ? `Protocolo ${ble.protocol?.toUpperCase()}` : 'FTMS ou FitShow'}</p>
                </div>
                <button type="button" onClick={() => ble.status === 'connected' ? ble.disconnect() : setBtModalOpen(true)} className="rounded-xl px-4 py-2.5 font-display text-xs font-bold uppercase" style={{ background: ble.status === 'connected' ? 'rgba(255,255,255,.08)' : 'var(--accent)', color: ble.status === 'connected' ? 'var(--text-primary)' : 'var(--accent-contrast)' }}>
                  {ble.status === 'connected' ? 'Desconectar' : 'Conectar'}
                </button>
              </div>
            </section>
          </div>
        )}

        {tab === 'equipment' && (
          <div className="space-y-5 pb-6">
            <ModuleHeading eyebrow="Minha academia" title="Cadastro de equipamentos" />
            <section className="hud-card p-5 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="equipment-field">
                  <span>Nome do equipamento</span>
                  <input value={equipmentName} onChange={(event) => setEquipmentName(event.target.value)} placeholder="Ex.: Esteira principal" />
                </label>
                <label className="equipment-field">
                  <span>Modelo</span>
                  <input value={equipmentModel} onChange={(event) => setEquipmentModel(event.target.value)} placeholder="Ex.: Northmarch M3" />
                </label>
              </div>
              <button type="button" onClick={handleRegisterEquipment} className="h-11 w-full rounded-xl font-display text-xs font-bold uppercase" style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}>Cadastrar equipamento</button>
            </section>
            <section className="space-y-2.5">
              {equipment.length === 0 ? (
                <div className="hud-card p-6 text-center">
                  <Cpu className="mx-auto mb-2 h-7 w-7" style={{ color: 'var(--text-muted)' }} />
                  <p className="text-sm font-semibold">Nenhum equipamento cadastrado</p>
                </div>
              ) : equipment.map((item) => (
                <article key={item.id} className="hud-card flex items-center justify-between p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'rgba(255,255,255,.06)', color: 'var(--accent)' }}><Dumbbell className="h-5 w-5" /></div>
                    <div><p className="font-display text-sm font-bold">{item.name}</p><p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>{item.model} • {item.protocol}</p></div>
                  </div>
                  <button type="button" onClick={() => setEquipment((prev) => prev.filter((entry) => entry.id !== item.id))} className="text-xs" style={{ color: '#fb7185' }}>Remover</button>
                </article>
              ))}
            </section>
          </div>
        )}

        {tab === 'history' && (
          <HistoryView
            history={history}
            onDelete={(id) => setHistory((prev) => prev.filter((s) => s.id !== id))}
            onClearAll={() => setHistory([])}
            goals={settings.weeklyGoals ?? { sessions: 4, durationMinutes: 120, distanceKm: 15 }}
            onGoalsChange={(weeklyGoals) => updateSettings({ weeklyGoals })}
          />
        )}

        {tab === 'profile' && (
          <SettingsView
            settings={settings}
            onUpdate={updateSettings}
            canInstallPwa={Boolean(installPrompt)}
            onInstallPwa={handleInstallPwa}
            ble={ble}
            onOpenBluetooth={() => setBtModalOpen(true)}
            onRequestReminderPermission={handleRequestReminderPermission}
          />
        )}
      </main>

      {btModalOpen && (
        <BluetoothModal
          ble={ble}
          remoteControlEnabled={settings.bleRemoteControl}
          onToggleRemoteControl={(enabled) => updateSettings({ bleRemoteControl: enabled })}
          onClose={() => setBtModalOpen(false)}
        />
      )}

      {/* Bottom Mobile Navigation */}
      <nav className="premium-nav fixed bottom-0 inset-x-0 z-30 safe-pb">
        <div className="mobile-module-nav">
          <NavBtn icon={<Home className="h-5 w-5" />} label="Dashboard" active={tab === 'dashboard'} onClick={() => setTab('dashboard')} />
          <NavBtn icon={<Dumbbell className="h-5 w-5" />} label="Treinar" active={tab === 'training'} onClick={() => setTab('training')} />
          <NavBtn icon={<Activity className="h-5 w-5" />} label="Ao vivo" active={tab === 'live'} onClick={() => setTab('live')} />
          <NavBtn icon={<PlusCircle className="h-5 w-5" />} label="Programas" active={tab === 'programs'} onClick={() => setTab('programs')} />
          <NavBtn icon={<History className="h-5 w-5" />} label="Histórico" active={tab === 'history'} onClick={() => setTab('history')} />
          <NavBtn icon={<BarChart3 className="h-5 w-5" />} label="Estatísticas" active={tab === 'stats'} onClick={() => setTab('stats')} />
          <NavBtn icon={<Bluetooth className="h-5 w-5" />} label="Bluetooth" active={tab === 'bluetooth'} onClick={() => setTab('bluetooth')} />
          <NavBtn icon={<Cpu className="h-5 w-5" />} label="Equipamentos" active={tab === 'equipment'} onClick={() => setTab('equipment')} />
          <NavBtn icon={<UserRound className="h-5 w-5" />} label="Perfil" active={tab === 'profile'} onClick={() => setTab('profile')} />
        </div>
      </nav>
    </div>
  );
}

const ModuleHeading: React.FC<{ eyebrow: string; title: string }> = ({ eyebrow, title }) => (
  <div className="module-heading">
    <span>{eyebrow}</span>
    <h2>{title}</h2>
  </div>
);

const LiveMetric: React.FC<{ label: string; value: string; unit: string }> = ({ label, value, unit }) => (
  <article className="live-metric">
    <span>{label}</span>
    <strong>{value}</strong>
    <small>{unit}</small>
  </article>
);

const StatsCard: React.FC<{ label: string; value: string; icon: React.ReactNode }> = ({ label, value, icon }) => (
  <article className="stats-card">
    <div>{icon}</div>
    <span>{label}</span>
    <strong>{value}</strong>
  </article>
);

const NavBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}> = ({ icon, label, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 transition cursor-pointer"
    style={{
      color: active ? 'var(--accent)' : 'var(--text-muted)',
    }}
  >
    <div
      className="flex h-7 w-12 items-center justify-center rounded-full transition-colors"
      style={{ background: active ? 'rgba(255,255,255,0.08)' : 'transparent' }}
    >
      {icon}
    </div>
    <span className="font-display text-[10px] font-bold uppercase tracking-wider">{label}</span>
  </button>
);

export default App;
