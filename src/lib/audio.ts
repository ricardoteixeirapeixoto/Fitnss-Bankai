import { IntensityZone } from '../types';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function unlockAudio() {
  getCtx();
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.16,
  delaySec = 0,
  endFreq?: number
) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playCountdownBeep(secondsLeft: number, enabled: boolean) {
  if (!enabled) return;
  if (secondsLeft === 1) {
    playTone(980, 0.18, 'triangle', 0.22);
  } else {
    playTone(660, 0.11, 'sine', 0.16);
  }
}

export function playZoneTransition(zone: IntensityZone, enabled: boolean) {
  if (!enabled) return;
  switch (zone) {
    case 'sprint':
      // Energetic Bankai ignition chord
      playTone(220, 0.22, 'sawtooth', 0.1, 0, 620);
      playTone(523.25, 0.22, 'triangle', 0.18, 0.08);
      playTone(783.99, 0.28, 'triangle', 0.2, 0.16);
      playTone(1046.5, 0.34, 'sine', 0.18, 0.24);
      break;
    case 'tempo':
    case 'incline':
      playTone(440, 0.16, 'triangle', 0.18, 0);
      playTone(659.25, 0.22, 'triangle', 0.18, 0.11);
      break;
    case 'easy':
    case 'warmup':
      playTone(523.25, 0.16, 'sine', 0.15, 0);
      playTone(392, 0.24, 'sine', 0.14, 0.11);
      break;
    case 'cooldown':
      playTone(493.88, 0.2, 'sine', 0.12, 0);
      playTone(392, 0.24, 'sine', 0.12, 0.14);
      playTone(329.63, 0.32, 'sine', 0.12, 0.28);
      break;
  }
}

export function playCompleteFanfare(enabled: boolean) {
  if (!enabled) return;
  playTone(523.25, 0.18, 'triangle', 0.18, 0);
  playTone(659.25, 0.18, 'triangle', 0.18, 0.12);
  playTone(783.99, 0.2, 'triangle', 0.18, 0.24);
  playTone(1046.5, 0.45, 'triangle', 0.22, 0.38);
}

export function playClickTick(enabled: boolean) {
  if (!enabled) return;
  playTone(540, 0.045, 'sine', 0.07);
}

export function speakCue(text: string, enabled: boolean) {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'pt-BR';
    utter.rate = 1.08;
    utter.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const ptVoice = voices.find((v) => v.lang.toLowerCase().startsWith('pt-br')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
    if (ptVoice) utter.voice = ptVoice;

    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech errors on restricted devices
  }
}

export function stopSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // noop
    }
  }
}

export function vibrate(pattern: number | number[], enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // noop
  }
}
