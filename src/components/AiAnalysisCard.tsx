import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { AiAnalysisResult, analyzeProgressWithAi } from '../lib/aiCoach';
import { speakCue } from '../lib/audio';
import { SessionRecord } from '../types';

interface AiAnalysisCardProps {
  session: SessionRecord | null;
  history: SessionRecord[];
  weightKg: number;
  apiKey?: string;
  voiceEnabled?: boolean;
  autoRun?: boolean;
  onUseSuggestedPrompt?: (prompt: string) => void;
}

export const AiAnalysisCard: React.FC<AiAnalysisCardProps> = ({
  session,
  history,
  weightKg,
  apiKey,
  voiceEnabled = true,
  autoRun = false,
  onUseSuggestedPrompt,
}) => {
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AiAnalysisResult | null>(null);

  const runAnalysis = async () => {
    setLoading(true);
    try {
      const res = await analyzeProgressWithAi({ session, history, weightKg, apiKey });
      setAnalysis(res);
      if (voiceEnabled) {
        speakCue(`${res.headline}. ${res.summary} Próximo passo: ${res.nextStep}`, true);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (autoRun) {
      runAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun, session?.id]);

  return (
    <div className="hud-card-strong hud-slash p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <h3 className="font-display text-xs font-bold uppercase tracking-[0.18em]" style={{ color: 'var(--accent)' }}>
            Análise do Coach IA
          </h3>
        </div>
        {analysis ? (
          <span
            className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider border border-white/12"
            style={{
              background: analysis.source === 'local' ? 'rgba(255,255,255,0.06)' : 'rgba(16,245,160,0.14)',
              color: analysis.source === 'local' ? 'var(--text-secondary)' : '#10F5A0',
            }}
          >
            {analysis.source === 'local' ? 'Modo Local' : 'Gemini IA'}
          </span>
        ) : (
          <button
            type="button"
            onClick={runAnalysis}
            disabled={loading}
            className="rounded-full px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider cursor-pointer"
            style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
          >
            {loading ? 'Analisando...' : 'Analisar agora'}
          </button>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
          <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
          Analisando ritmo, inclinação e evolução...
        </div>
      )}

      {!loading && !analysis && (
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Toque em <strong>Analisar agora</strong> para receber um diagnóstico do seu histórico e a sugestão do próximo treino.
        </p>
      )}

      {!loading && analysis && (
        <div className="space-y-2.5 animate-pop-in">
          <p className="font-display text-base font-bold leading-snug">{analysis.headline}</p>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {analysis.summary}
          </p>

          {analysis.highlights.length > 0 && (
            <ul className="space-y-1.5 pt-0.5">
              {analysis.highlights.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent-2)' }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          {analysis.nextStep && (
            <div className="rounded-xl bg-black/30 p-3 space-y-2">
              <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>Próximo passo:</strong> {analysis.nextStep}
              </p>
              {onUseSuggestedPrompt && (
                <button
                  type="button"
                  onClick={() => onUseSuggestedPrompt(analysis.suggestedPrompt)}
                  className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Gerar este treino com IA <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
