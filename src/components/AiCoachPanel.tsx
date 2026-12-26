import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Play, Save, Sparkles, Wand2 } from 'lucide-react';
import { AiCoachResponse, generateWorkoutWithAi } from '../lib/aiCoach';
import { estimateDistanceKm, estimatePlanCalories, formatDurationLabel, getTotalDuration } from '../lib/metrics';
import { speakCue } from '../lib/audio';
import { SessionRecord, WeeklyGoals, WorkoutPlan } from '../types';
import { BlockTimeline } from './BlockTimeline';

interface SpeechRecognitionEventLike extends Event {
  results: ArrayLike<{ 0: { transcript: string } }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: Event & { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const speechWindow = window as typeof window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

interface AiCoachPanelProps {
  history: SessionRecord[];
  weightKg: number;
  apiKey?: string;
  voiceEnabled?: boolean;
  weeklyGoals?: WeeklyGoals;
  initialPrompt?: string;
  onApplyPlan?: (plan: WorkoutPlan) => void;
  onSavePlan: (plan: WorkoutPlan) => void;
  onStartPlan: (plan: WorkoutPlan) => void;
}

const QUICK_PROMPTS = [
  'HIIT explosivo de 15 min até 13 km/h',
  'Caminhada inclinada de 20 min foco em glúteos',
  'Progressivo de 22 min sem passar de 11 km/h',
  'Treino leve de 15 min para soltar as pernas',
];

export const AiCoachPanel: React.FC<AiCoachPanelProps> = ({
  history,
  weightKg,
  apiKey,
  voiceEnabled = true,
  weeklyGoals,
  initialPrompt,
  onApplyPlan,
  onSavePlan,
  onStartPlan,
}) => {
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiCoachResponse | null>(null);
  const [saved, setSaved] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (initialPrompt) {
      setPrompt(initialPrompt);
    }
  }, [initialPrompt]);

  useEffect(() => () => {
    recognitionRef.current?.stop();
  }, []);

  const handleGenerate = async (textOverride?: string) => {
    const query = (textOverride ?? prompt).trim();
    if (!query || loading) return;
    setLoading(true);
    setSaved(false);
    try {
      const res = await generateWorkoutWithAi({
        prompt: query,
        history,
        weightKg,
        apiKey,
        weeklyGoals,
      });
      setResult(res);
      if (voiceEnabled) {
        speakCue(`Treino gerado: ${res.plan.title}. ${res.coachNote}`, true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVoicePrompt = () => {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      setVoiceError('Reconhecimento de voz não suportado neste navegador.');
      return;
    }

    const recognition = new Recognition();
    recognition.lang = 'pt-BR';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (!transcript) return;
      setPrompt(transcript);
      setVoiceError('');
      void handleGenerate(transcript);
    };
    recognition.onerror = (event) => {
      setListening(false);
      setVoiceError(
        event.error === 'not-allowed'
          ? 'Permita o acesso ao microfone para usar a voz.'
          : 'Não consegui ouvir o pedido. Tente novamente.'
      );
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setVoiceError('');
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      setVoiceError('Não foi possível iniciar o microfone.');
    }
  };

  const handleSave = () => {
    if (!result) return;
    onSavePlan(result.plan);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="hud-card-strong hud-slash p-4 space-y-3.5 relative overflow-hidden">
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full blur-2xl opacity-60"
        style={{ background: 'var(--accent-glow)' }}
      />

      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-xl"
            style={{
              background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
              color: 'var(--accent-contrast)',
            }}
          >
            <Sparkles className="h-4 w-4" />
          </div>

          {voiceError && (
            <p className="text-[11px]" style={{ color: '#FF5577' }}>
              {voiceError}
            </p>
          )}
          <div>
            <p className="font-display text-sm font-bold leading-tight">Coach IA // Gerador</p>
            <p className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
              Calibrado para Northmarch M3 (1–16 km/h • 0–12)
            </p>
          </div>
        </div>
        {result && (
          <span
            className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider border border-white/15"
            style={{
              background: result.source === 'local' ? 'rgba(255,255,255,0.06)' : 'rgba(16,245,160,0.14)',
              color: result.source === 'local' ? 'var(--text-secondary)' : '#10F5A0',
            }}
          >
            {result.source === 'local' ? 'Modo Local' : 'Gemini IA'}
          </span>
        )}
      </div>

      {/* Prompt Input */}
      <div className="relative flex gap-2">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleGenerate();
          }}
          placeholder="Ex.: HIIT de 16 min até 12 km/h com subida..."
          className="flex-1 min-w-0 rounded-xl border border-white/12 bg-black/40 px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
        />
        <button
          type="button"
          onClick={handleVoicePrompt}
          disabled={loading}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/6 disabled:opacity-45 cursor-pointer"
          style={{ color: listening ? '#FF5577' : 'var(--accent)' }}
          aria-label={listening ? 'Parar gravação de voz' : 'Ditar pedido por voz'}
          title={listening ? 'Parar gravação' : 'Ditar pedido'}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => handleGenerate()}
          disabled={loading || !prompt.trim()}
          className="hud-slash flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-4 font-display text-xs font-bold uppercase tracking-wider disabled:opacity-45 cursor-pointer transition-transform active:scale-95"
          style={{
            background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
            color: 'var(--accent-contrast)',
          }}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
          <span className="hidden sm:inline">Gerar</span>
        </button>
      </div>

      {/* Quick Prompt Chips */}
      <div className="relative flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => {
              setPrompt(q);
              handleGenerate(q);
            }}
            className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-medium hover:border-[var(--accent)] cursor-pointer transition"
            style={{ color: 'var(--text-secondary)' }}
          >
            {q}
          </button>
        ))}
      </div>

      {/* Generated Preview */}
      {result && (
        <div className="relative rounded-2xl border border-white/12 bg-black/35 p-3.5 space-y-3 animate-pop-in">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="font-display text-base font-bold">{result.plan.title}</h4>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {result.plan.subtitle}
              </p>
            </div>
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--accent)' }}
            >
              {result.plan.difficulty}
            </span>
          </div>

          <BlockTimeline blocks={result.plan.blocks} height={24} />

          <div className="flex flex-wrap gap-3 font-mono-num text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            <span>{formatDurationLabel(getTotalDuration(result.plan.blocks))}</span>
            <span>{estimateDistanceKm(result.plan.blocks).toFixed(2)} km</span>
            <span>{estimatePlanCalories(result.plan.blocks, weightKg)} kcal</span>
            <span>{result.plan.blocks.length} blocos</span>
          </div>

          <p className="rounded-xl bg-white/5 px-3 py-2 text-xs italic" style={{ color: 'var(--text-secondary)' }}>
            “{result.coachNote}”
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onStartPlan(result.plan)}
              className="hud-slash flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
              style={{
                background: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Iniciar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="hud-card flex h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" /> {saved ? 'Salvo!' : 'Salvar'}
            </button>
            {onApplyPlan && (
              <button
                type="button"
                onClick={() => onApplyPlan(result.plan)}
                className="hud-card flex h-10 items-center justify-center rounded-xl px-3 font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                Editar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
