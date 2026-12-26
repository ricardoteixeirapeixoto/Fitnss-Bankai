import { IntensityZone, SessionRecord, WeeklyGoals, WorkoutBlock, WorkoutPlan } from '../types';

export type AiSource = 'gemini-api' | 'gemini-byok' | 'local';

export interface AiCoachResponse {
  plan: WorkoutPlan;
  coachNote: string;
  source: AiSource;
}

export interface AiAnalysisResult {
  headline: string;
  summary: string;
  highlights: string[];
  nextStep: string;
  suggestedPrompt: string;
  source: AiSource;
}

const VALID_ZONES: IntensityZone[] = ['warmup', 'easy', 'tempo', 'incline', 'sprint', 'cooldown'];
const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

function sanitizeZone(zone: unknown): IntensityZone {
  if (typeof zone === 'string' && VALID_ZONES.includes(zone as IntensityZone)) {
    return zone as IntensityZone;
  }
  return 'tempo';
}

function clamp(num: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeWorkoutPlan(raw: Partial<WorkoutPlan>, fallbackTitle = 'Treino IA Bankai'): WorkoutPlan {
  const rawBlocks = Array.isArray(raw.blocks) ? raw.blocks : [];
  const blocks: WorkoutBlock[] = rawBlocks
    .slice(0, 20)
    .map((b, i) => ({
      id: `ai-${Date.now()}-${i}`,
      label: typeof b?.label === 'string' && b.label.trim() ? b.label.trim().slice(0, 42) : `Bloco ${i + 1}`,
      zone: sanitizeZone(b?.zone),
      durationSec: Math.round(clamp(Number(b?.durationSec), 15, 1800, 60)),
      speedKmh: Math.round(clamp(Number(b?.speedKmh), 1.0, 16.0, 6.0) * 2) / 2,
      inclinePct: Math.round(clamp(Number(b?.inclinePct), 0, 12, 1)),
    }));

  if (blocks.length === 0) {
    blocks.push(
      { id: `ai-${Date.now()}-0`, label: 'Aquecimento', zone: 'warmup', durationSec: 180, speedKmh: 5.5, inclinePct: 1 },
      { id: `ai-${Date.now()}-1`, label: 'Ritmo Base', zone: 'tempo', durationSec: 360, speedKmh: 8.5, inclinePct: 1 },
      { id: `ai-${Date.now()}-2`, label: 'Desaceleração', zone: 'cooldown', durationSec: 120, speedKmh: 4.5, inclinePct: 0 }
    );
  }

  const category =
    raw.category === 'HIIT' ||
    raw.category === 'Progressivo' ||
    raw.category === 'Subida' ||
    raw.category === 'Resistência'
      ? raw.category
      : 'Personalizado';

  const difficulty =
    raw.difficulty === 'Iniciante' ||
    raw.difficulty === 'Intermediário' ||
    raw.difficulty === 'Intenso' ||
    raw.difficulty === 'Bankai'
      ? raw.difficulty
      : blocks.some((b) => b.zone === 'sprint')
        ? 'Bankai'
        : 'Intermediário';

  return {
    id: `ai-plan-${Date.now()}`,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 50) : fallbackTitle,
    subtitle:
      typeof raw.subtitle === 'string' && raw.subtitle.trim()
        ? raw.subtitle.trim().slice(0, 110)
        : 'Treino gerado por IA calibrado para Northmarch M3.',
    category,
    difficulty,
    blocks,
    isCustom: true,
  };
}

function buildGenerateSystemPrompt(
  userPrompt: string,
  history: SessionRecord[],
  weightKg: number,
  weeklyGoals?: WeeklyGoals
): string {
  const recentSummary = history.slice(0, 5).map((h) => ({
    titulo: h.workoutTitle,
    duracaoSeg: h.durationSec,
    km: Number(h.distanceKm.toFixed(2)),
    velMedia: Number(h.avgSpeedKmh.toFixed(1)),
    velMax: Number(h.maxSpeedKmh.toFixed(1)),
    incMax: h.maxInclinePct,
    bpmMedio: h.avgHeartRateBpm ?? null,
    feedbackPosTreino: h.postWorkoutFeedback ?? 'não informado',
  }));
  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const thisWeek = history.filter((h) => new Date(h.completedAt) >= weekStart);
  const weeklySummary = {
    treinos: thisWeek.length,
    minutos: Math.round(thisWeek.reduce((sum, h) => sum + h.durationSec, 0) / 60),
    km: Number(thisWeek.reduce((sum, h) => sum + h.distanceKm, 0).toFixed(1)),
  };

  return `Você é o coach de esteira do app FITNSS // BANKAI (em português do Brasil), energético, objetivo e focado em segurança.
A esteira do usuário é uma Northmarch M3 com limites ESTRITOS:
- Velocidade: entre 1.0 e 16.0 km/h (incrementos de 0.5)
- Inclinação automática: inteiro entre 0 e 12
- Peso do usuário: ${weightKg} kg
- Últimos treinos: ${JSON.stringify(recentSummary)}
- Progresso desta semana: ${JSON.stringify(weeklySummary)}
- Metas desta semana: ${JSON.stringify(weeklyGoals ?? { sessions: 4, durationMinutes: 120, distanceKm: 15 })}

Adapte o próximo estímulo pelo feedback pós-treino e pelas metas semanais: "hard" exige mais leveza, menor velocidade e mais recuperação; "easy" permite desafio gradual; "ideal" mantém uma progressão equilibrada. Se já estiver perto ou acima da meta, evite aumentar carga demais e valorize recuperação. Se estiver abaixo da meta, priorize consistência com sessões realistas.

Pedido do usuário: "${userPrompt}"

Responda APENAS um objeto JSON válido (sem markdown) exatamente neste formato:
{
  "title": "Nome curto e empolgante do treino",
  "subtitle": "Resumo de 1 frase do objetivo",
  "category": "HIIT" | "Progressivo" | "Subida" | "Resistência" | "Personalizado",
  "difficulty": "Iniciante" | "Intermediário" | "Intenso" | "Bankai",
  "coachNote": "Dica prática curta de execução/respiração (máx 2 frases)",
  "blocks": [
    {
      "label": "Nome do bloco",
      "zone": "warmup" | "easy" | "tempo" | "incline" | "sprint" | "cooldown",
      "durationSec": 60,
      "speedKmh": 8.5,
      "inclinePct": 1
    }
  ]
}
Regras: sempre comece com warmup e termine com cooldown; respeite a duração aproximada pedida; nunca ultrapasse 16.0 km/h ou inclinação 12.`;
}

function buildAnalyzeSystemPrompt(session: SessionRecord | null, history: SessionRecord[], weightKg: number): string {
  const recent = history.slice(0, 8).map((h) => ({
    titulo: h.workoutTitle,
    data: h.completedAt.slice(0, 10),
    duracaoSeg: h.durationSec,
    km: Number(h.distanceKm.toFixed(2)),
    velMedia: Number(h.avgSpeedKmh.toFixed(1)),
    velMax: Number(h.maxSpeedKmh.toFixed(1)),
    incMax: h.maxInclinePct,
    kcal: h.calories,
    bpmMedio: h.avgHeartRateBpm ?? null,
    xp: h.xpEarned,
    feedbackPosTreino: h.postWorkoutFeedback ?? 'não informado',
  }));

  return `Você é o coach de esteira do app FITNSS // BANKAI (português do Brasil), direto, motivador e técnico.
Equipamento: Northmarch M3 (1–16 km/h, inclinação 0–12). Peso: ${weightKg} kg.
Sessão recém-concluída: ${JSON.stringify(session)}
Histórico recente: ${JSON.stringify(recent)}

Faça uma análise pós-treino fortemente motivacional e positiva. Reconheça o esforço do usuário, mostre que a consistência melhora saúde cardiovascular, disposição, condicionamento e qualidade de vida, e use argumentos simples e realistas sobre saúde. Nunca humilhe, prometa resultados garantidos ou incentive dor, desidratação ou excesso. Se o treino foi exigente, valorize a recuperação e peça atenção a sinais como tontura, dor no peito ou falta de ar incomum. Sugira o próximo estímulo de forma segura e encorajadora.

Responda APENAS um JSON válido (sem markdown) neste formato:
{
  "headline": "Frase curta de impacto (máx 8 palavras)",
  "summary": "Análise direta do desempenho e consistência em 2 frases",
  "highlights": ["ponto forte 1", "ponto forte 2", "ponto de atenção ou dica"],
  "nextStep": "Recomendação clara para o próximo treino",
  "suggestedPrompt": "Prompt pronto de 1 frase para gerar o próximo treino na IA"
}`;
}

async function callGeminiDirect(prompt: string, apiKey: string): Promise<string> {
  const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Resposta vazia do Gemini');
  return text;
}

async function callServerlessCoach(body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Smart offline generator tuned for Northmarch M3 when no API key/backend is configured. */
function generateLocalWorkout(userPrompt: string): AiCoachResponse {
  const lower = userPrompt.toLowerCase();
  const feltTooHard = /mais leve|muito difícil|treino difícil|recuperação maior|reduzir|menor velocidade/.test(lower);
  const feltTooEasy = /mais desafiador|muito fácil|aumentando progressivamente|um pouco mais forte/.test(lower);

  // Extract requested duration in minutes (default 18)
  const minMatch = lower.match(/(\d{1,2})\s*(min|m\b|minuto)/);
  const targetMin = clamp(minMatch ? Number(minMatch[1]) : 18, 6, 60, 18);

  // Extract optional max speed cap (e.g. "até 11 km/h", "sem passar de 10")
  const spdMatch = lower.match(/(?:até|max|máx|passar de|limite)\s*(\d{1,2}(?:[.,]\d)?)/);
  const baseMaxSpd = clamp(
    spdMatch ? Number(spdMatch[1].replace(',', '.')) : 13.0,
    4.5,
    16.0,
    13.0
  );
  const maxSpd = clamp(
    baseMaxSpd + (feltTooEasy ? 1.0 : feltTooHard ? -1.5 : 0),
    4.5,
    16.0,
    13.0
  );

  const wantsIncline = /subida|rampa|inclin|caminhada|gl[uú]teo/.test(lower);
  const wantsHiit = /hiit|tiro|sprint|tabata|explos|queima|intenso|bankai/.test(lower);
  const wantsEasy = feltTooHard || /leve|recupera|iniciante|soltar|regenerat/.test(lower);

  const warmupSec = targetMin <= 10 ? 120 : 180;
  const cooldownSec = targetMin <= 10 ? 90 : 150;
  const coreSec = Math.max(180, targetMin * 60 - warmupSec - cooldownSec);
  const blocks: WorkoutBlock[] = [
    {
      id: `loc-${Date.now()}-w`,
      label: 'Aquecimento Progressivo',
      zone: 'warmup',
      durationSec: warmupSec,
      speedKmh: wantsEasy ? 4.5 : 5.5,
      inclinePct: wantsIncline ? 2 : 1,
    },
  ];

  let title = 'Treino Dinâmico Bankai';
  let subtitle = `Sessão personalizada de ${targetMin} min calibrada para a Northmarch M3.`;
  let category: WorkoutPlan['category'] = 'Progressivo';
  let difficulty: WorkoutPlan['difficulty'] = 'Intermediário';
  let coachNote = 'Mantenha postura alta, ombros relaxados e respiração cadenciada em cada troca de bloco.';

  if (wantsIncline && !wantsHiit) {
    title = `Escalada M3 • ${targetMin}m`;
    subtitle = `Foco em inclinação automática até ${Math.min(12, wantsEasy ? 7 : 11)} com impacto reduzido.`;
    category = 'Subida';
    difficulty = wantsEasy ? 'Iniciante' : 'Intermediário';
    coachNote = 'Evite se apoiar no painel durante as rampas para ativar glúteos e posterior de coxa.';
    const rounds = Math.max(2, Math.round(coreSec / 180));
    const perClimb = Math.max(60, Math.round((coreSec * 0.72) / rounds / 15) * 15);
    const perRest = Math.max(45, Math.round((coreSec * 0.28) / rounds / 15) * 15);
    for (let i = 0; i < rounds; i++) {
      const inc = Math.min(12, (wantsEasy ? 4 : 6) + i * 2);
      blocks.push({
        id: `loc-${Date.now()}-inc-${i}`,
        label: `Rampa ${inc}%`,
        zone: 'incline',
        durationSec: perClimb,
        speedKmh: Math.min(maxSpd, Math.max(4.2, 5.4 - i * 0.2)),
        inclinePct: inc,
      });
      if (i < rounds - 1) {
        blocks.push({
          id: `loc-${Date.now()}-er-${i}`,
          label: 'Respiro Plano',
          zone: 'easy',
          durationSec: perRest,
          speedKmh: 4.5,
          inclinePct: 1,
        });
      }
    }
  } else if (wantsHiit) {
    title = `HIIT IA • ${targetMin}m`;
    subtitle = `Tiros controlados até ${Math.min(16, maxSpd).toFixed(1)} km/h com recuperação ativa.`;
    category = 'HIIT';
    difficulty = maxSpd >= 12.5 ? 'Bankai' : 'Intenso';
    coachNote = 'Nos últimos 10 segundos de cada tiro, mantenha os braços rápidos e prepare a redução.';
    const roundSec = 105;
    const rounds = Math.max(3, Math.min(8, Math.round(coreSec / roundSec)));
    for (let i = 0; i < rounds; i++) {
      const pct = i / Math.max(1, rounds - 1);
      const spd = Math.round(clamp(maxSpd * (0.86 + pct * 0.14), 6.5, 16.0, 11.5) * 2) / 2;
      blocks.push({
        id: `loc-${Date.now()}-sp-${i}`,
        label: i === rounds - 1 ? 'Tiro Final — BANKAI' : `Tiro ${i + 1}`,
        zone: 'sprint',
        durationSec: 45,
        speedKmh: spd,
        inclinePct: wantsIncline ? 4 : i >= rounds - 2 ? 2 : 1,
      });
      blocks.push({
        id: `loc-${Date.now()}-re-${i}`,
        label: 'Recuperação',
        zone: 'easy',
        durationSec: 60,
        speedKmh: Math.min(6.0, Math.max(4.5, maxSpd * 0.48)),
        inclinePct: 1,
      });
    }
  } else if (wantsEasy) {
    title = `Base Leve • ${targetMin}m`;
    subtitle = 'Ritmo aeróbico confortável para soltar as pernas e construir consistência.';
    category = 'Resistência';
    difficulty = 'Iniciante';
    coachNote = 'Você deve conseguir falar frases curtas durante todo o bloco principal.';
    blocks.push({
      id: `loc-${Date.now()}-ez`,
      label: 'Trote Confortável',
      zone: 'easy',
      durationSec: Math.round(coreSec * 0.7 / 15) * 15,
      speedKmh: Math.min(maxSpd, 6.5),
      inclinePct: 1,
    });
    blocks.push({
      id: `loc-${Date.now()}-tm`,
      label: 'Aceleração Suave',
      zone: 'tempo',
      durationSec: Math.round(coreSec * 0.3 / 15) * 15,
      speedKmh: Math.min(maxSpd, 7.5),
      inclinePct: 1,
    });
  } else {
    title = `Progressivo IA • ${targetMin}m`;
    subtitle = `Evolução gradual em ondas até ${Math.min(16, maxSpd).toFixed(1)} km/h.`;
    category = 'Progressivo';
    difficulty = 'Intermediário';
    coachNote = 'Aumente a cadência aos poucos a cada faixa sem tensionar os ombros.';
    const stepSec = Math.max(90, Math.round(coreSec / 4 / 15) * 15);
    const base = Math.max(5.5, Math.min(8.0, maxSpd * 0.58));
    blocks.push(
      { id: `loc-${Date.now()}-p1`, label: 'Base Fluida', zone: 'easy', durationSec: stepSec, speedKmh: Math.round(base * 2) / 2, inclinePct: 1 },
      { id: `loc-${Date.now()}-p2`, label: 'Ritmo Médio', zone: 'tempo', durationSec: stepSec, speedKmh: Math.round(clamp(base + 1.5, 6, maxSpd, 8.5) * 2) / 2, inclinePct: 1 },
      { id: `loc-${Date.now()}-p3`, label: 'Ritmo Forte', zone: 'tempo', durationSec: stepSec, speedKmh: Math.round(clamp(base + 3.0, 6.5, maxSpd, 10.0) * 2) / 2, inclinePct: 2 },
      { id: `loc-${Date.now()}-p4`, label: 'Fechamento Explosivo', zone: 'sprint', durationSec: Math.max(60, Math.round(stepSec * 0.65 / 15) * 15), speedKmh: Math.round(clamp(maxSpd, 7.5, 16.0, 11.5) * 2) / 2, inclinePct: 2 }
    );
  }

  blocks.push({
    id: `loc-${Date.now()}-cd`,
    label: 'Desaceleração',
    zone: 'cooldown',
    durationSec: cooldownSec,
    speedKmh: 4.0,
    inclinePct: 0,
  });

  return {
    plan: sanitizeWorkoutPlan({ title, subtitle, category, difficulty, blocks }),
    coachNote,
    source: 'local',
  };
}

function generateLocalAnalysis(session: SessionRecord | null, history: SessionRecord[]): AiAnalysisResult {
  const target = session ?? history[0] ?? null;
  if (!target) {
    return {
      headline: 'Seu próximo passo começa agora!',
      summary: 'Cada treino é um investimento real na sua saúde: fortalece o corpo, melhora o condicionamento e constrói uma rotina mais saudável. Vamos começar com cuidado e progressão.',
      highlights: [
        'Movimento consistente protege sua disposição e melhora a qualidade de vida',
        'Evolua respeitando limites — progresso sustentável é mais importante que exageros',
        'Northmarch M3 calibrada para um treino seguro (1–16 km/h • inclinação 0–12)',
      ],
      nextStep: 'Comece com um treino progressivo de 15 minutos e celebre cada etapa concluída.',
      suggestedPrompt: 'Treino progressivo motivador de 15 min para iniciante',
      source: 'local',
    };
  }

  const avgAllSpeed =
    history.length > 0 ? history.reduce((sum, h) => sum + h.avgSpeedKmh, 0) / history.length : target.avgSpeedKmh;
  const fasterThanAvg = target.avgSpeedKmh >= avgAllSpeed + 0.2;
  const highIncline = target.maxInclinePct >= 6;
  const highHr = (target.avgHeartRateBpm ?? 0) >= 165;

  const highlights: string[] = [
    `${target.distanceKm.toFixed(2)} km em ${Math.round(target.durationSec / 60)} min (média ${target.avgSpeedKmh.toFixed(1)} km/h)`,
    fasterThanAvg
      ? 'Ritmo acima da sua média recente — evolução consistente!'
      : 'Ritmo controlado, ótimo para sustentar volume e recuperação.',
    highHr
      ? `BPM médio alto (${target.avgHeartRateBpm}) — inclua mais recuperação no próximo.`
      : highIncline
        ? `Excelente trabalho de força com inclinação até ${target.maxInclinePct}%.`
        : `Pico de ${target.maxSpeedKmh.toFixed(1)} km/h dentro da faixa segura da M3.`,
  ];

  const nextSpeed = Math.min(16, Math.round((target.maxSpeedKmh + (highHr ? 0 : 0.5)) * 2) / 2);

  return {
    headline: highHr ? 'Você deu tudo de si — agora recupere!' : fasterThanAvg ? 'Sua evolução está ficando real!' : 'Você venceu hoje — e isso constrói futuro!',
    summary: `Você completou "${target.workoutTitle}", somando +${target.xpEarned} XP e cuidando da sua saúde com ${target.calories} kcal estimadas. Com ${history.length} ${history.length === 1 ? 'treino registrado' : 'treinos registrados'}, a consistência está transformando esforço em condicionamento e bem-estar.`,
    highlights,
    nextStep: highHr
      ? 'Na próxima sessão, faça 20 min de base leve ou caminhada inclinada para recuperar.'
      : `Tente um HIIT curto de 16 min mirando pico de ${nextSpeed.toFixed(1)} km/h na M3.`,
    suggestedPrompt: highHr
      ? 'Caminhada inclinada leve de 20 min para recuperação'
      : `HIIT de 16 min até ${nextSpeed.toFixed(1)} km/h para queimar calorias`,
    source: 'local',
  };
}

export async function generateWorkoutWithAi(opts: {
  prompt: string;
  history: SessionRecord[];
  weightKg: number;
  apiKey?: string;
  weeklyGoals?: WeeklyGoals;
}): Promise<AiCoachResponse> {
  const cleanPrompt = opts.prompt.trim();
  if (!cleanPrompt) {
    return generateLocalWorkout('HIIT 16 min');
  }

  // 1) Try secure serverless endpoint (/api/coach on Vercel or Netlify)
  const serverRes = await callServerlessCoach({
    action: 'generate',
    prompt: cleanPrompt,
    history: opts.history.slice(0, 6),
    weightKg: opts.weightKg,
    weeklyGoals: opts.weeklyGoals,
  });
  if (serverRes && serverRes.plan) {
    return {
      plan: sanitizeWorkoutPlan(serverRes.plan as Partial<WorkoutPlan>),
      coachNote: typeof serverRes.coachNote === 'string' ? serverRes.coachNote : 'Treino montado pelo seu Coach IA!',
      source: 'gemini-api',
    };
  }

  // 2) Try user-provided BYOK key stored only locally in their browser
  const key = opts.apiKey?.trim();
  if (key) {
    try {
      const rawText = await callGeminiDirect(
        buildGenerateSystemPrompt(cleanPrompt, opts.history, opts.weightKg, opts.weeklyGoals),
        key
      );
      const parsed = JSON.parse(rawText) as Partial<WorkoutPlan> & { coachNote?: string };
      return {
        plan: sanitizeWorkoutPlan(parsed),
        coachNote:
          typeof parsed.coachNote === 'string' && parsed.coachNote.trim()
            ? parsed.coachNote.trim()
            : 'Treino personalizado pela IA Gemini para a Northmarch M3.',
        source: 'gemini-byok',
      };
    } catch {
      // Fall back gracefully to smart local engine
    }
  }

  // 3) Smart offline fallback
  return generateLocalWorkout(cleanPrompt);
}

export async function analyzeProgressWithAi(opts: {
  session: SessionRecord | null;
  history: SessionRecord[];
  weightKg: number;
  apiKey?: string;
}): Promise<AiAnalysisResult> {
  // 1) Try serverless endpoint
  const serverRes = await callServerlessCoach({
    action: 'analyze',
    session: opts.session,
    history: opts.history.slice(0, 8),
    weightKg: opts.weightKg,
  });
  if (serverRes && typeof serverRes.headline === 'string') {
    return {
      headline: serverRes.headline,
      summary: typeof serverRes.summary === 'string' ? serverRes.summary : '',
      highlights: Array.isArray(serverRes.highlights) ? (serverRes.highlights as string[]).slice(0, 4) : [],
      nextStep: typeof serverRes.nextStep === 'string' ? serverRes.nextStep : '',
      suggestedPrompt:
        typeof serverRes.suggestedPrompt === 'string'
          ? serverRes.suggestedPrompt
          : 'HIIT progressivo de 16 min',
      source: 'gemini-api',
    };
  }

  // 2) Try BYOK key
  const key = opts.apiKey?.trim();
  if (key && (opts.session || opts.history.length > 0)) {
    try {
      const rawText = await callGeminiDirect(
        buildAnalyzeSystemPrompt(opts.session, opts.history, opts.weightKg),
        key
      );
      const parsed = JSON.parse(rawText) as Partial<AiAnalysisResult>;
      if (parsed.headline && parsed.summary) {
        return {
          headline: parsed.headline,
          summary: parsed.summary,
          highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 4) : [],
          nextStep: parsed.nextStep ?? '',
          suggestedPrompt: parsed.suggestedPrompt ?? 'HIIT de 16 min para evoluir ritmo',
          source: 'gemini-byok',
        };
      }
    } catch {
      // Fall back gracefully
    }
  }

  // 3) Smart offline analysis
  return generateLocalAnalysis(opts.session, opts.history);
}
