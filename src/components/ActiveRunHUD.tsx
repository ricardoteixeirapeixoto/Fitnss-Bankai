import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth,
  ChevronRight,
  Flame,
  Heart,
  Lock,
  Minus,
  Pause,
  Play,
  Plus,
  SkipForward,
  Square,
  Sun,
  Volume2,
  VolumeX,
  X,
  Zap,
  Mic,
  MicOff,
  Palette,
} from 'lucide-react';
import { THEME_OPTIONS, ZONE_META } from '../data/presets';
import { TreadmillBluetoothController } from '../hooks/useTreadmillBluetooth';
import { useWakeLock } from '../hooks/useWakeLock';
import {
  playClickTick,
  playCompleteFanfare,
  playCountdownBeep,
  playZoneTransition,
  speakCue,
  stopSpeech,
  unlockAudio,
  vibrate,
} from '../lib/audio';
import { estimateCaloriesPerSecond, formatPace, formatTime, getTotalDuration } from '../lib/metrics';
import {
  AppSettings,
  IntensityZone,
  SessionRecord,
  ThemeMode,
  WorkoutPlan,
} from '../types';
import { BlockTimeline } from './BlockTimeline';

interface ActiveRunHUDProps {
  mode: 'guided' | 'free';
  plan: WorkoutPlan;
  settings: AppSettings;
  ble: TreadmillBluetoothController;
  onOpenBluetooth: () => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onComplete: (record: SessionRecord) => void;
  onExit: () => void;
  environment?: 'coast' | 'forest' | 'city' | 'mountain';
}

const FREE_ZONES: Array<{ zone: IntensityZone; label: string; speed: number; incline: number }> = [
  { zone: 'easy', label: 'LEVE', speed: 6.0, incline: 1 },
  { zone: 'tempo', label: 'RITMO', speed: 9.5, incline: 1 },
  { zone: 'incline', label: 'SUBIDA', speed: 5.5, incline: 8 },
  { zone: 'sprint', label: 'TIRO', speed: 13.0, incline: 2 },
];

export const ActiveRunHUD: React.FC<ActiveRunHUDProps> = ({
  mode,
  plan,
  settings,
  ble,
  onOpenBluetooth,
  onUpdateSettings,
  onComplete,
  onExit,
  environment = 'coast',
}) => {
  const [countdown, setCountdown] = useState<number>(3);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [confirmExit, setConfirmExit] = useState<boolean>(false);

  // Guided mode state
  const [blockIndex, setBlockIndex] = useState<number>(0);
  const [blockElapsedSec, setBlockElapsedSec] = useState<number>(0);

  // Free mode state
  const [freeZone, setFreeZone] = useState<IntensityZone>('easy');

  // Live treadmill readouts (user can tweak on the fly)
  const initialBlock = plan.blocks[0];
  const [speedKmh, setSpeedKmh] = useState<number>(mode === 'free' ? 6.0 : initialBlock.speedKmh);
  const [inclinePct, setInclinePct] = useState<number>(mode === 'free' ? 1 : initialBlock.inclinePct);

  // Cumulative telemetry
  const [totalElapsedSec, setTotalElapsedSec] = useState<number>(0);
  const [distanceKm, setDistanceKm] = useState<number>(0);
  const [calories, setCalories] = useState<number>(0);
  const [xpFloat, setXpFloat] = useState<number>(0);
  const [maxSpeed, setMaxSpeed] = useState<number>(mode === 'free' ? 6.0 : initialBlock.speedKmh);
  const [maxIncline, setMaxIncline] = useState<number>(mode === 'free' ? 1 : initialBlock.inclinePct);

  // Flash animation when changing zone
  const [zoneFlash, setZoneFlash] = useState<boolean>(false);

  // Refs to avoid stale closures inside interval
  const speedRef = useRef(speedKmh);
  const inclineRef = useRef(inclinePct);
  const zoneRef = useRef<IntensityZone>(mode === 'free' ? 'easy' : initialBlock.zone);
  const blockIndexRef = useRef(0);
  const blockElapsedRef = useRef(0);
  const totalElapsedRef = useRef(0);
  const distanceRef = useRef(0);
  const caloriesRef = useRef(0);
  const xpRef = useRef(0);
  const maxSpeedRef = useRef(maxSpeed);
  const maxInclineRef = useRef(maxIncline);
  const lastWarnedRef = useRef<string>('');
  const completedRef = useRef(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const bleRef = useRef(ble);
  bleRef.current = ble;
  const bleStartDistMRef = useRef<number | null>(null);
  const bleStartKcalRef = useRef<number | null>(null);
  const hrSumRef = useRef(0);
  const hrCountRef = useRef(0);
  const [liveHr, setLiveHr] = useState<number | undefined>(undefined);

  const isRunning = countdown === 0 && !isPaused;
  const isBleConnected = ble.status === 'connected';
  const wakeLock = useWakeLock(countdown > 0 || !isPaused);

  // Sync incoming real-time FTMS treadmill telemetry
  useEffect(() => {
    if (!isBleConnected || !ble.telemetry) return;
    const t = ble.telemetry;
    if (t.speedKmh !== undefined && t.speedKmh >= 0) {
      setSpeedKmh(t.speedKmh);
    }
    if (t.inclinePct !== undefined && t.inclinePct >= 0) {
      setInclinePct(t.inclinePct);
    }
    if (t.distanceM !== undefined) {
      if (bleStartDistMRef.current === null) bleStartDistMRef.current = t.distanceM;
      const deltaKm = Math.max(0, (t.distanceM - bleStartDistMRef.current) / 1000);
      if (deltaKm > 0) {
        distanceRef.current = deltaKm;
        setDistanceKm(deltaKm);
      }
    }
    if (t.totalEnergyKcal !== undefined) {
      if (bleStartKcalRef.current === null) bleStartKcalRef.current = t.totalEnergyKcal;
      const deltaKcal = Math.max(0, t.totalEnergyKcal - bleStartKcalRef.current);
      if (deltaKcal > 0) {
        caloriesRef.current = deltaKcal;
        setCalories(deltaKcal);
      }
    }
    if (t.heartRateBpm !== undefined && t.heartRateBpm > 0) {
      setLiveHr(t.heartRateBpm);
      if (countdown === 0 && !isPaused) {
        hrSumRef.current += t.heartRateBpm;
        hrCountRef.current += 1;
      }
    }
  }, [ble.telemetry, isBleConnected, countdown, isPaused]);

  const sendBleTarget = (spd: number, inc: number) => {
    const b = bleRef.current;
    const s = settingsRef.current;
    if (s.bleRemoteControl && b.status === 'connected' && b.hasControl) {
      b.setTargetSpeed(spd).catch(() => undefined);
      b.setTargetIncline(inc).catch(() => undefined);
    }
  };

  const currentBlock = plan.blocks[blockIndex] ?? plan.blocks[plan.blocks.length - 1];
  const nextBlock = mode === 'guided' ? plan.blocks[blockIndex + 1] : undefined;
  const activeZone: IntensityZone = mode === 'free' ? freeZone : currentBlock.zone;
  const zoneMeta = ZONE_META[activeZone];
  const totalPlanSec = useMemo(() => getTotalDuration(plan.blocks), [plan.blocks]);

  useEffect(() => {
    speedRef.current = speedKmh;
    if (speedKmh > maxSpeedRef.current) {
      maxSpeedRef.current = speedKmh;
      setMaxSpeed(speedKmh);
    }
  }, [speedKmh]);

  useEffect(() => {
    inclineRef.current = inclinePct;
    if (inclinePct > maxInclineRef.current) {
      maxInclineRef.current = inclinePct;
      setMaxIncline(inclinePct);
    }
  }, [inclinePct]);

  useEffect(() => {
    zoneRef.current = activeZone;
  }, [activeZone]);

  // Trigger brief energy flash
  const triggerZoneFlash = () => {
    setZoneFlash(true);
    window.setTimeout(() => setZoneFlash(false), 380);
  };

  // Announce block start
  const announceZone = (label: string, zone: IntensityZone, spd: number, inc: number) => {
    const s = settingsRef.current;
    playZoneTransition(zone, s.soundEnabled);
    vibrate(zone === 'sprint' ? [120, 60, 120, 60, 180] : [90, 50, 90], s.vibrationEnabled);
    triggerZoneFlash();

    const incPhrase = inc > 0 ? `, inclinação ${inc} por cento` : '';
    const msg =
      zone === 'sprint'
        ? `Acelera! ${label}! ${spd.toFixed(1).replace('.', ' ponto ')} quilômetros por hora${incPhrase}!`
        : `${label}. ${spd.toFixed(1).replace('.', ' ponto ')} quilômetros por hora${incPhrase}.`;
    speakCue(msg, s.voiceEnabled);
    sendBleTarget(spd, inc);
  };

  // Finish session helper
  const finishSession = (blocksDone: number) => {
    if (completedRef.current) return;
    completedRef.current = true;
    const s = settingsRef.current;
    const dur = Math.max(1, Math.round(totalElapsedRef.current));
    const avgSpd = dur > 0 ? (distanceRef.current / dur) * 3600 : speedRef.current;
    playCompleteFanfare(s.soundEnabled);
    vibrate([120, 60, 120, 60, 260], s.vibrationEnabled);
    speakCue('Treino concluído! Excelente energia!', s.voiceEnabled);

    if (s.bleRemoteControl && bleRef.current.status === 'connected' && bleRef.current.hasControl) {
      bleRef.current.sendStop().catch(() => undefined);
    }

    onComplete({
      id: `sess-${Date.now()}`,
      workoutId: plan.id,
      workoutTitle: mode === 'free' ? 'Corrida Livre Dinâmica' : plan.title,
      completedAt: new Date().toISOString(),
      durationSec: dur,
      distanceKm: distanceRef.current,
      avgSpeedKmh: avgSpd,
      maxSpeedKmh: maxSpeedRef.current,
      maxInclinePct: maxInclineRef.current,
      calories: Math.round(caloriesRef.current),
      xpEarned: Math.max(10, Math.round(xpRef.current)),
      blocksCompleted: blocksDone,
      totalBlocks: mode === 'free' ? 1 : plan.blocks.length,
      mode,
      avgHeartRateBpm: hrCountRef.current > 0 ? Math.round(hrSumRef.current / hrCountRef.current) : undefined,
      bluetoothDevice: bleRef.current.status === 'connected' ? bleRef.current.deviceName ?? 'FTMS' : undefined,
    });
  };

  // Initial 3-2-1 countdown
  useEffect(() => {
    unlockAudio();
    if (countdown <= 0) return;

    playCountdownBeep(countdown, settingsRef.current.soundEnabled);
    vibrate(45, settingsRef.current.vibrationEnabled);
    if (countdown === 3) {
      speakCue('Preparar. Três, dois, um.', settingsRef.current.voiceEnabled);
    }

    const timer = window.setTimeout(() => {
      if (countdown === 1) {
        setCountdown(0);
        if (mode === 'free') {
          announceZone('Corrida livre iniciada', 'easy', speedRef.current, inclineRef.current);
        } else {
          const b = plan.blocks[0];
          announceZone(b.label, b.zone, b.speedKmh, b.inclinePct);
        }
      } else {
        setCountdown((c) => c - 1);
      }
    }, 1000);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  // Stop speech when unmounting
  useEffect(() => {
    return () => stopSpeech();
  }, []);

  // Main high-frequency tick (250ms for smooth progress ring)
  useEffect(() => {
    if (!isRunning) return;

    const TICK_SEC = 0.25;
    const id = window.setInterval(() => {
      const spd = speedRef.current;
      const inc = inclineRef.current;
      const z = zoneRef.current;
      const s = settingsRef.current;

      // Update cumulative telemetry
      totalElapsedRef.current += TICK_SEC;
      distanceRef.current += (spd * TICK_SEC) / 3600;
      caloriesRef.current += estimateCaloriesPerSecond(spd, inc, s.weightKg) * TICK_SEC;
      // 18 XP per minute * zone multiplier
      xpRef.current += (18 / 60) * ZONE_META[z].xpMultiplier * TICK_SEC;

      setTotalElapsedSec(totalElapsedRef.current);
      setDistanceKm(distanceRef.current);
      setCalories(caloriesRef.current);
      setXpFloat(xpRef.current);

      if (mode === 'guided') {
        const b = plan.blocks[blockIndexRef.current];
        if (!b) return;

        blockElapsedRef.current += TICK_SEC;
        const remaining = b.durationSec - blockElapsedRef.current;
        const ceilRem = Math.ceil(remaining);

        // 10s warning cue
        const warn10Key = `${blockIndexRef.current}-10`;
        if (b.durationSec >= 25 && ceilRem === 10 && lastWarnedRef.current !== warn10Key) {
          lastWarnedRef.current = warn10Key;
          const upcoming = plan.blocks[blockIndexRef.current + 1];
          speakCue(
            upcoming ? `Dez segundos. Próximo: ${upcoming.label}.` : 'Últimos dez segundos!',
            s.voiceEnabled
          );
          playClickTick(s.soundEnabled);
        }

        // 3-2-1 countdown beeps before transition
        if (ceilRem <= 3 && ceilRem >= 1) {
          const beepKey = `${blockIndexRef.current}-${ceilRem}`;
          if (lastWarnedRef.current !== beepKey) {
            lastWarnedRef.current = beepKey;
            playCountdownBeep(ceilRem, s.soundEnabled);
            vibrate(40, s.vibrationEnabled);
          }
        }

        if (blockElapsedRef.current >= b.durationSec) {
          const nextIdx = blockIndexRef.current + 1;
          if (nextIdx >= plan.blocks.length) {
            finishSession(plan.blocks.length);
            return;
          }
          const next = plan.blocks[nextIdx];
          blockIndexRef.current = nextIdx;
          blockElapsedRef.current = 0;
          lastWarnedRef.current = '';
          setBlockIndex(nextIdx);
          setBlockElapsedSec(0);
          setSpeedKmh(next.speedKmh);
          setInclinePct(next.inclinePct);
          announceZone(next.label, next.zone, next.speedKmh, next.inclinePct);
        } else {
          setBlockElapsedSec(blockElapsedRef.current);
        }
      }
    }, 250);

    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, mode, plan.blocks]);

  const handleAdjustSpeed = (delta: number) => {
    playClickTick(settings.soundEnabled);
    vibrate(20, settings.vibrationEnabled);
    setSpeedKmh((prev) => {
      const next = Math.max(1.0, Math.min(16.0, Math.round((prev + delta) * 2) / 2));
      if (settings.bleRemoteControl && ble.status === 'connected' && ble.hasControl) {
        ble.setTargetSpeed(next).catch(() => undefined);
      }
      return next;
    });
  };

  const handleAdjustIncline = (delta: number) => {
    playClickTick(settings.soundEnabled);
    vibrate(20, settings.vibrationEnabled);
    setInclinePct((prev) => {
      const next = Math.max(0, Math.min(12, Math.round(prev + delta)));
      if (settings.bleRemoteControl && ble.status === 'connected' && ble.hasControl) {
        ble.setTargetIncline(next).catch(() => undefined);
      }
      return next;
    });
  };

  const handleTogglePause = () => {
    unlockAudio();
    playClickTick(settings.soundEnabled);
    vibrate(35, settings.vibrationEnabled);
    setIsPaused((p) => {
      const next = !p;
      speakCue(next ? 'Pausado.' : 'Retomando treino!', settings.voiceEnabled);
      if (settings.bleRemoteControl && ble.status === 'connected' && ble.hasControl) {
        (next ? ble.sendPause() : ble.sendStart()).catch(() => undefined);
      }
      return next;
    });
  };

  const handleSkipBlock = () => {
    if (mode !== 'guided') return;
    const nextIdx = blockIndexRef.current + 1;
    if (nextIdx >= plan.blocks.length) {
      finishSession(plan.blocks.length);
      return;
    }
    const next = plan.blocks[nextIdx];
    blockIndexRef.current = nextIdx;
    blockElapsedRef.current = 0;
    lastWarnedRef.current = '';
    setBlockIndex(nextIdx);
    setBlockElapsedSec(0);
    setSpeedKmh(next.speedKmh);
    setInclinePct(next.inclinePct);
    announceZone(next.label, next.zone, next.speedKmh, next.inclinePct);
  };

  const handleFreeZoneSwitch = (preset: (typeof FREE_ZONES)[number]) => {
    unlockAudio();
    setFreeZone(preset.zone);
    setSpeedKmh(preset.speed);
    setInclinePct(preset.incline);
    announceZone(ZONE_META[preset.zone].name, preset.zone, preset.speed, preset.incline);
  };

  const cycleTheme = () => {
    playClickTick(settings.soundEnabled);
    const idx = THEME_OPTIONS.findIndex((t) => t.id === settings.theme);
    const nextTheme: ThemeMode = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length].id;
    onUpdateSettings({ theme: nextTheme });
  };

  const blockProgress =
    mode === 'guided' ? Math.min(1, blockElapsedSec / Math.max(1, currentBlock.durationSec)) : (totalElapsedSec % 60) / 60;
  const displayRemainingSec =
    mode === 'guided' ? Math.max(0, Math.ceil(currentBlock.durationSec - blockElapsedSec)) : Math.floor(totalElapsedSec);
  const totalRemainingSec = Math.max(0, Math.ceil(totalPlanSec - totalElapsedSec));

  // SVG Ring math
  const radius = 114;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - blockProgress);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden select-none safe-pt safe-pb hud-grid-overlay"
      style={{
        backgroundColor: 'var(--bg-base)',
        transition: 'background-color 0.3s ease',
      }}
    >
      {/* Dynamic zone aura background */}
      <div
        className="pointer-events-none fixed inset-0 transition-all duration-500"
        style={{
          background: `radial-gradient(circle at 50% 34%, ${zoneMeta.glow}, transparent 62%)`,
          opacity: activeZone === 'sprint' ? 0.55 : isPaused ? 0.18 : 0.34,
        }}
      />

      <div className={`virtual-course virtual-course-${environment}`} aria-hidden="true">
        <div className="virtual-course-sun" />
        <div className="virtual-course-horizon" />
        <div className="virtual-course-path" />
        <div className="virtual-course-grid" />
      </div>

      {/* Zone flash burst */}
      {zoneFlash && (
        <div
          className="pointer-events-none fixed inset-0 z-40 transition-opacity duration-300"
          style={{ background: zoneMeta.softBg, boxShadow: `inset 0 0 120px ${zoneMeta.glow}` }}
        />
      )}

      {/* Animated speed lines during high intensity */}
      {isRunning && (activeZone === 'sprint' || activeZone === 'tempo') && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden opacity-60">
          {[14, 34, 62, 79].map((top, i) => (
            <div
              key={top}
              className="animate-speed-line absolute left-0 h-[2px] w-44 rounded-full"
              style={{
                top: `${top}%`,
                background: `linear-gradient(90deg, transparent, ${zoneMeta.color}, transparent)`,
                animationDelay: `${i * 0.28}s`,
                animationDuration: activeZone === 'sprint' ? '0.85s' : '1.45s',
              }}
            />
          ))}
        </div>
      )}

      {/* 3-2-1 Countdown Overlay */}
      {countdown > 0 && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md">
          <p className="font-display text-xs font-bold uppercase tracking-[0.35em]" style={{ color: 'var(--accent)' }}>
            {mode === 'free' ? 'CORRIDA LIVRE' : plan.title}
          </p>
          <div
            key={countdown}
            className="font-display text-[9rem] font-bold leading-none animate-pop-in"
            style={{
              color: zoneMeta.color,
              textShadow: `0 0 50px ${zoneMeta.glow}`,
            }}
          >
            {countdown}
          </div>
          <p className="mt-4 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            Suba na esteira e prepare a passada!
          </p>
          <button
            type="button"
            onClick={onExit}
            className="mt-10 rounded-full px-5 py-2 text-xs font-semibold uppercase tracking-wider border border-white/15 text-white/70 hover:text-white cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* TOP BAR */}
      <header className="relative z-10 flex items-center justify-between px-4 pt-2 pb-1">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border"
            style={{
              borderColor: wakeLock.locked ? 'rgba(16,245,160,0.45)' : 'rgba(255,255,255,0.12)',
              background: wakeLock.locked ? 'rgba(16,245,160,0.12)' : 'rgba(255,255,255,0.05)',
              color: wakeLock.locked ? '#10F5A0' : 'var(--text-secondary)',
            }}
            title={wakeLock.supported ? 'Tela mantida ligada automaticamente' : 'Wake Lock indisponível neste navegador'}
          >
            {wakeLock.locked ? <Sun className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            <span className="hidden sm:inline">{wakeLock.locked ? 'Tela Ativa' : 'Auto'}</span>
          </span>
          <button
            type="button"
            onClick={onOpenBluetooth}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border cursor-pointer"
            style={{
              borderColor: isBleConnected ? 'rgba(0,240,255,0.5)' : 'rgba(255,255,255,0.12)',
              background: isBleConnected ? 'rgba(0,240,255,0.14)' : 'rgba(255,255,255,0.05)',
              color: isBleConnected ? '#00F0FF' : 'var(--text-secondary)',
            }}
            title="Gerenciar conexão Bluetooth FTMS"
          >
            <Bluetooth className="h-3 w-3" />
            {isBleConnected ? (ble.protocol === 'fitshow' ? 'FS' : 'FTMS') : 'BT'}
          </button>
          {liveHr !== undefined && (
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-mono-num font-bold bg-rose-500/15 border border-rose-500/35 text-rose-300">
              <Heart className="h-3 w-3 fill-current animate-pulse" />
              {liveHr}
            </span>
          )}
          <span className="truncate font-display text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            {mode === 'free' ? 'Livre' : `${blockIndex + 1}/${plan.blocks.length}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-xl hud-card cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
            aria-label="Trocar tema visual"
            title="Trocar tema visual"
          >
            <Palette className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ voiceEnabled: !settings.voiceEnabled })}
            className="flex h-9 w-9 items-center justify-center rounded-xl hud-card cursor-pointer"
            style={{ color: settings.voiceEnabled ? 'var(--accent)' : 'var(--text-muted)' }}
            aria-label="Alternar guia por voz"
            title="Alternar guia por voz"
          >
            {settings.voiceEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
            className="flex h-9 w-9 items-center justify-center rounded-xl hud-card cursor-pointer"
            style={{ color: settings.soundEnabled ? 'var(--accent)' : 'var(--text-muted)' }}
            aria-label="Alternar bipes sonoros"
            title="Alternar bipes sonoros"
          >
            {settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="flex h-9 w-9 items-center justify-center rounded-xl hud-card cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            aria-label="Encerrar treino"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* CENTER HERO HUD */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-3 px-4 min-h-0">
        {/* Zone Banner */}
        <div className="flex flex-col items-center text-center">
          <div
            className="inline-flex items-center gap-2 rounded-full px-4 py-1 text-xs font-display font-bold uppercase tracking-[0.22em] border"
            style={{
              background: zoneMeta.softBg,
              borderColor: zoneMeta.color,
              color: zoneMeta.color,
              boxShadow: `0 0 22px -4px ${zoneMeta.glow}`,
            }}
          >
            <span
              className={`h-2 w-2 rounded-full ${isRunning ? 'animate-ping' : ''}`}
              style={{ backgroundColor: zoneMeta.color }}
            />
            {isPaused ? 'PAUSADO' : zoneMeta.name}
          </div>
          <h2 className="font-display text-lg font-bold tracking-wide mt-1.5">
            {mode === 'free' ? zoneMeta.cue : currentBlock.label}
          </h2>
        </div>

        {/* Circular Energy Ring + Giant Timer */}
        <div className="relative flex h-[248px] w-[248px] sm:h-[272px] sm:w-[272px] items-center justify-center">
          {/* Outer pulsing ring */}
          {isRunning && (
            <div
              className={`absolute inset-2 rounded-full border-2 ${
                activeZone === 'sprint' ? 'animate-pulse-ring-fast' : 'animate-pulse-ring'
              }`}
              style={{ borderColor: zoneMeta.color }}
            />
          )}

          <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 260 260">
            <circle
              cx="130"
              cy="130"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.09)"
              strokeWidth="12"
            />
            <circle
              cx="130"
              cy="130"
              r={radius}
              fill="none"
              stroke={zoneMeta.color}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{
                filter: `drop-shadow(0 0 10px ${zoneMeta.glow})`,
                transition: 'stroke-dashoffset 0.22s linear, stroke 0.3s ease',
              }}
            />
          </svg>

          <div className="relative flex flex-col items-center justify-center text-center">
            <span className="text-[10px] font-bold uppercase tracking-[0.26em]" style={{ color: 'var(--text-secondary)' }}>
              {mode === 'free' ? 'Tempo Total' : 'Bloco Atual'}
            </span>
            <span
              className="font-mono-num font-extrabold leading-none tracking-tight mt-1"
              style={{
                fontSize: 'clamp(3.2rem, 13vw, 4.4rem)',
                color: displayRemainingSec <= 5 && mode === 'guided' && isRunning ? zoneMeta.color : 'var(--text-primary)',
                textShadow:
                  activeZone === 'sprint' || (displayRemainingSec <= 5 && mode === 'guided')
                    ? `0 0 26px ${zoneMeta.glow}`
                    : undefined,
              }}
            >
              {formatTime(displayRemainingSec)}
            </span>
            <div className="mt-2 flex items-center gap-3 text-[11px] font-mono-num" style={{ color: 'var(--text-secondary)' }}>
              <span>{mode === 'guided' ? `RESTA ${formatTime(totalRemainingSec)}` : `${formatPace(speedKmh)} /km`}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-0.5 font-bold" style={{ color: zoneMeta.color }}>
                <Zap className="h-3 w-3" />+{Math.round(xpFloat)} XP
              </span>
            </div>
          </div>
        </div>

        {/* Giant Live Telemetry Strip */}
        <div className="grid w-full max-w-md grid-cols-3 gap-2">
          <div className="hud-card px-2.5 py-2 text-center" style={{ borderColor: `${zoneMeta.color}44` }}>
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Velocidade
            </p>
            <p className="font-mono-num text-2xl font-extrabold leading-tight" style={{ color: zoneMeta.color }}>
              {speedKmh.toFixed(1)}
            </p>
            <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>km/h</p>
          </div>
          <div className="hud-card px-2.5 py-2 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Inclinação
            </p>
            <p className="font-mono-num text-2xl font-extrabold leading-tight">
              {inclinePct.toFixed(0)}%
            </p>
            <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>rampa</p>
          </div>
          <div className="hud-card px-2.5 py-2 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Distância
            </p>
            <p className="font-mono-num text-2xl font-extrabold leading-tight">
              {distanceKm.toFixed(2)}
            </p>
            <p className="text-[10px] inline-flex items-center justify-center gap-1" style={{ color: 'var(--text-muted)' }}>
              <span>km</span>
              <span>•</span>
              <span className="inline-flex items-center gap-0.5">
                <Flame className="h-2.5 w-2.5" style={{ color: 'var(--accent-2)' }} />
                {Math.round(calories)} kcal
              </span>
            </p>
          </div>
        </div>

        {/* Guided Timeline + Next Preview OR Free Run Instant Zone Switcher */}
        <div className="w-full max-w-md space-y-2">
          {mode === 'guided' ? (
            <>
              <BlockTimeline
                blocks={plan.blocks}
                activeIndex={blockIndex}
                activeProgress={blockProgress}
                height={10}
              />
              {nextBlock ? (
                <div className="hud-card flex items-center justify-between px-3.5 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: ZONE_META[nextBlock.zone].color }}
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                        Próximo bloco
                      </p>
                      <p className="truncate font-display text-xs font-bold">
                        {nextBlock.label}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono-num text-xs font-semibold">
                    <span style={{ color: ZONE_META[nextBlock.zone].color }}>{nextBlock.speedKmh} km/h</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{nextBlock.inclinePct}%</span>
                    <span className="text-white/50">{formatTime(nextBlock.durationSec)}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-white/40" />
                  </div>
                </div>
              ) : (
                <div className="hud-card px-3.5 py-2 text-center font-display text-xs font-bold uppercase tracking-wider" style={{ color: zoneMeta.color }}>
                  Último bloco! Dê seu melhor até o fim!
                </div>
              )}
            </>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {FREE_ZONES.map((z) => {
                const active = freeZone === z.zone;
                const zm = ZONE_META[z.zone];
                return (
                  <button
                    key={z.zone}
                    type="button"
                    onClick={() => handleFreeZoneSwitch(z)}
                    className="flex flex-col items-center justify-center rounded-xl py-2.5 font-display text-xs font-bold uppercase tracking-wider border transition-all active:scale-95 cursor-pointer"
                    style={{
                      background: active ? zm.color : 'rgba(255,255,255,0.05)',
                      borderColor: active ? zm.color : 'rgba(255,255,255,0.12)',
                      color: active ? '#070709' : 'var(--text-primary)',
                      boxShadow: active ? `0 0 18px ${zm.glow}` : undefined,
                    }}
                  >
                    <span>{z.label}</span>
                    <span className="font-mono-num text-[10px] opacity-80">{z.speed}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* OVERSIZED SWEAT-PROOF BOTTOM CONTROLS */}
      <footer className="relative z-10 w-full max-w-md mx-auto px-4 pt-2 pb-1 space-y-2.5">
        {/* Speed & Incline Quick Adjusters */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="hud-card flex items-center justify-between p-1.5">
            <button
              type="button"
              onClick={() => handleAdjustSpeed(-0.5)}
              className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 transition cursor-pointer"
              aria-label="Diminuir velocidade"
            >
              <Minus className="h-5 w-5" />
            </button>
            <div className="text-center">
              <p className="text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Vel
              </p>
              <p className="font-mono-num text-sm font-bold">{speedKmh.toFixed(1)}</p>
            </div>
            <button
              type="button"
              onClick={() => handleAdjustSpeed(0.5)}
              className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 transition cursor-pointer"
              aria-label="Aumentar velocidade"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          <div className="hud-card flex items-center justify-between p-1.5">
            <button
              type="button"
              onClick={() => handleAdjustIncline(-1)}
              className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 transition cursor-pointer"
              aria-label="Diminuir inclinação"
            >
              <Minus className="h-5 w-5" />
            </button>
            <div className="text-center">
              <p className="text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Rampa
              </p>
              <p className="font-mono-num text-sm font-bold">{inclinePct.toFixed(0)}%</p>
            </div>
            <button
              type="button"
              onClick={() => handleAdjustIncline(1)}
              className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 transition cursor-pointer"
              aria-label="Aumentar inclinação"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Main Play / Pause / Skip / Finish */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border border-red-400/40 bg-red-500/15 text-[9px] font-bold uppercase text-red-300 transition active:scale-95 cursor-pointer"
            aria-label="Parada de emergência"
          >
            <Square className="h-5 w-5 fill-current" />
            Parar
          </button>
          <button
            type="button"
            onClick={handleTogglePause}
            className="hud-slash flex h-16 flex-1 items-center justify-center gap-2.5 rounded-2xl font-display text-lg font-bold uppercase tracking-wider transition-transform active:scale-[0.97] cursor-pointer"
            style={{
              background: isPaused
                ? `linear-gradient(135deg, ${zoneMeta.color}, var(--accent-2))`
                : 'rgba(255,255,255,0.12)',
              color: isPaused ? '#070709' : 'var(--text-primary)',
              border: isPaused ? 'none' : `1px solid ${zoneMeta.color}66`,
              boxShadow: isPaused ? `0 0 28px -4px ${zoneMeta.glow}` : undefined,
            }}
          >
            {isPaused ? (
              <>
                <Play className="h-6 w-6 fill-current" /> Retomar
              </>
            ) : (
              <>
                <Pause className="h-6 w-6 fill-current" /> Pausar
              </>
            )}
          </button>

          {mode === 'guided' ? (
            <button
              type="button"
              onClick={handleSkipBlock}
              className="hud-card flex h-16 w-20 flex-col items-center justify-center gap-0.5 rounded-2xl font-display text-[10px] font-bold uppercase tracking-wider active:scale-95 transition cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
              aria-label="Pular bloco"
            >
              <SkipForward className="h-5 w-5" />
              Pular
            </button>
          ) : (
            <button
              type="button"
              onClick={() => finishSession(1)}
              className="hud-card flex h-16 w-24 flex-col items-center justify-center gap-0.5 rounded-2xl font-display text-[10px] font-bold uppercase tracking-wider active:scale-95 transition cursor-pointer"
              style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              aria-label="Finalizar corrida livre"
            >
              <Square className="h-5 w-5 fill-current" />
              Finalizar
            </button>
          )}
        </div>
      </footer>

      {/* Confirm Exit Modal */}
      {confirmExit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="hud-card-strong hud-slash w-full max-w-xs p-5 text-center space-y-4 animate-pop-in">
            <h3 className="font-display text-xl font-bold">Encerrar treino?</h3>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Você pode salvar o progresso feito até agora no histórico ou descartar.
            </p>
            <div className="flex flex-col gap-2">
              {totalElapsedRef.current >= 10 && (
                <button
                  type="button"
                  onClick={() => finishSession(mode === 'free' ? 1 : blockIndexRef.current + 1)}
                  className="h-12 rounded-xl font-display text-sm font-bold uppercase tracking-wider cursor-pointer"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  Salvar e Finalizar
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="h-11 rounded-xl bg-white/8 text-sm font-semibold text-white/80 hover:bg-white/15 cursor-pointer"
              >
                Descartar Sessão
              </button>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="h-10 rounded-xl text-xs font-semibold uppercase tracking-wider cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                Continuar Correndo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
