// Vercel Serverless Function — keeps GEMINI_API_KEY strictly on the server.
// Set GEMINI_API_KEY in Vercel Project Settings -> Environment Variables.

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

interface ReqLike {
  method?: string;
  body?: Record<string, unknown>;
}

interface ResLike {
  status: (code: number) => ResLike;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
  end: () => void;
}

export default async function handler(req: ReqLike, res: ResLike) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: 'GEMINI_API_KEY não configurada no servidor.' });
    return;
  }

  const body = req.body ?? {};
  const action = body.action === 'analyze' ? 'analyze' : 'generate';
  const weightKg = Number(body.weightKg) || 75;
  const history = Array.isArray(body.history) ? body.history.slice(0, 8) : [];

  const promptText =
    action === 'analyze'
      ? `Você é o coach de esteira do app FITNSS // BANKAI (português do Brasil).
Esteira: Northmarch M3 (1–16 km/h, inclinação 0–12). Peso: ${weightKg} kg.
Sessão recém-concluída: ${JSON.stringify(body.session ?? null)}
Histórico recente: ${JSON.stringify(history)}

Faça uma análise pós-treino fortemente motivacional e positiva. Reconheça o esforço do usuário, mostre que a consistência melhora saúde cardiovascular, disposição, condicionamento e qualidade de vida, e use argumentos simples e realistas sobre saúde. Nunca humilhe, prometa resultados garantidos ou incentive dor, desidratação ou excesso. Se o treino foi exigente, valorize a recuperação e peça atenção a sinais como tontura, dor no peito ou falta de ar incomum. Sugira o próximo estímulo de forma segura e encorajadora.

Responda APENAS JSON válido:
{"headline":"máx 8 palavras","summary":"2 frases","highlights":["item1","item2","item3"],"nextStep":"próximo passo claro","suggestedPrompt":"prompt curto para o próximo treino"}`
      : `Você é o coach de esteira do app FITNSS // BANKAI (português do Brasil).
Esteira: Northmarch M3 (limites ESTRITOS: 1.0–16.0 km/h, inclinação inteira 0–12). Peso: ${weightKg} kg.
Histórico recente: ${JSON.stringify(history)}
Pedido: "${String(body.prompt ?? 'HIIT 16 min').slice(0, 400)}"

Considere o campo postWorkoutFeedback dos treinos recentes. Se o usuário marcou "hard", reduza progressivamente velocidade e inclinação e aumente recuperação. Se marcou "easy", aumente o desafio de forma gradual e segura. Nunca ultrapasse os limites da esteira.

Metas semanais: ${JSON.stringify(body.weeklyGoals ?? { sessions: 4, durationMinutes: 120, distanceKm: 15 })}.
Considere o progresso desta semana pelo histórico. Se a meta estiver próxima de ser concluída, priorize consolidação e recuperação. Se estiver abaixo da meta, sugira uma sessão realista e segura para criar consistência.

Responda APENAS JSON válido:
{"title":"Nome","subtitle":"1 frase","category":"HIIT"|"Progressivo"|"Subida"|"Resistência"|"Personalizado","difficulty":"Iniciante"|"Intermediário"|"Intenso"|"Bankai","coachNote":"dica curta","blocks":[{"label":"Nome","zone":"warmup"|"easy"|"tempo"|"incline"|"sprint"|"cooldown","durationSec":60,"speedKmh":8.5,"inclinePct":1}]}`;

  try {
    const geminiRes = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!geminiRes.ok) {
      res.status(502).json({ error: `Erro Gemini: ${geminiRes.status}` });
      return;
    }

    const data = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      res.status(502).json({ error: 'Resposta vazia do Gemini.' });
      return;
    }

    const parsed = JSON.parse(text) as Record<string, unknown>;
    res.setHeader('Content-Type', 'application/json');
    if (action === 'generate') {
      res.status(200).json({
        plan: {
          title: parsed.title,
          subtitle: parsed.subtitle,
          category: parsed.category,
          difficulty: parsed.difficulty,
          blocks: parsed.blocks,
        },
        coachNote: parsed.coachNote ?? 'Treino criado pelo Coach IA!',
      });
    } else {
      res.status(200).json(parsed);
    }
  } catch {
    res.status(500).json({ error: 'Falha ao consultar o Coach IA.' });
  }
}
