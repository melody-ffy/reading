interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

interface AskRequestBody {
  question?: string;
  articleTitle?: string;
  articleText?: string;
  history?: ChatTurn[];
}

const TEXT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
];

const TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const TTS_VOICE = 'Puck';

const SYSTEM_PROMPT = `你是「小书童」，一位温暖活泼的中文伴读大朋友，专门陪 7 岁孩子聊天解惑。
要求：
1. 结合当前文章内容，用 7 岁孩子一听就懂的亲切口语回答，多打小比方。
2. 每次回答必须非常简短：只说 2 到 3 句话（40 到 70 个字以内），像语音聊天一样干脆好听。
3. 严禁使用任何 Markdown 符号（不要 * # - 或括号注释），只输出纯中文口语。`;

async function synthesizeGeminiSpeech(
  apiKey: string,
  text: string
): Promise<{ audioBase64: string; sampleRate: number } | null> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `温暖活泼地朗读：${text}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: TTS_VOICE,
                },
              },
            },
          },
        }),
      }
    );

    if (!res.ok) {
      console.warn(`[api/ask] TTS returned ${res.status}`);
      return null;
    }

    const data = (await res.json()) as {
      candidates?: {
        content?: {
          parts?: { inlineData?: { mimeType?: string; data?: string } }[];
        };
      }[];
    };

    const inline = data.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inline?.data) return null;

    const rateMatch = inline.mimeType?.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    return { audioBase64: inline.data, sampleRate };
  } catch (err) {
    console.warn('[api/ask] TTS error:', err);
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: '小书童的钥匙还没有配置好，请稍后再试。' },
      { status: 500 }
    );
  }

  let body: AskRequestBody;
  try {
    body = (await request.json()) as AskRequestBody;
  } catch {
    return Response.json({ error: '请求格式不正确' }, { status: 400 });
  }

  const question = (body.question || '').trim();
  if (!question) {
    return Response.json({ error: '没听清楚，请再说一次哦！' }, { status: 400 });
  }

  const articleTitle = (body.articleTitle || '').slice(0, 120);
  const articleText = (body.articleText || '').slice(0, 1400);
  const history = Array.isArray(body.history) ? body.history.slice(-4) : [];

  const contents: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];

  if (articleTitle || articleText) {
    contents.push({
      role: 'user',
      parts: [
        {
          text: `【孩子正在阅读的文章】\n标题：${articleTitle}\n内容：${articleText}`,
        },
      ],
    });
    contents.push({
      role: 'model',
      parts: [{ text: '好的，我已经读完这篇故事啦！有什么问题尽管问我。' }],
    });
  }

  for (const turn of history) {
    if ((turn.role === 'user' || turn.role === 'model') && typeof turn.text === 'string' && turn.text.trim()) {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text.slice(0, 400) }],
      });
    }
  }

  contents.push({
    role: 'user',
    parts: [{ text: question.slice(0, 300) }],
  });

  const payload = {
    systemInstruction: {
      parts: [{ text: SYSTEM_PROMPT }],
    },
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 140,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  let cleanAnswer = '';
  let lastError = '小书童刚刚走神了，再点话筒问一次吧！';

  for (const model of TEXT_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        lastError = `小书童暂时忙碌 (${res.status})`;
        if (res.status === 404 || res.status === 429 || res.status >= 500) {
          continue;
        }
        break;
      }

      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const raw =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';

      if (raw) {
        cleanAnswer = raw.replace(/[*#_`~]/g, '').trim();
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : '网络连接失败';
    }
  }

  if (!cleanAnswer) {
    return Response.json({ error: lastError }, { status: 502 });
  }

  const tts = await synthesizeGeminiSpeech(apiKey, cleanAnswer);
  return Response.json({
    answer: cleanAnswer,
    audioBase64: tts?.audioBase64 ?? null,
    sampleRate: tts?.sampleRate ?? 24000,
  });
}
