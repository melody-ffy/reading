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

const MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
];

const SYSTEM_PROMPT = `你是「小书童」，一位温柔、博学、充满好奇心的中文阅读伴读老师，专门陪伴 7 岁孩子阅读科普、人文、山海经和少年侦探故事。
请严格遵守以下要求：
1. 优先结合孩子当前正在读的这篇文章内容来解答问题；如果是延伸百科问题，也可以生动科普。
2. 用 7 岁孩子一听就懂的温暖口语回答，多打生活里常见的小比方。
3. 每次回答控制在 3 到 5 句话（约 70 到 150 字），简短好听、不啰嗦。
4. 绝对不要使用任何 Markdown 格式符号（不要出现星号 *、井号 #、列表横杠 - 等），输出干净的纯中文自然段落，方便直接语音朗读。
5. 保持温暖、安全、正向的童书氛围；回答完可以轻轻抛一个简短有趣的小联想，鼓励孩子继续观察或发问。`;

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
    return Response.json({ error: '请先说出或输入你的问题哦！' }, { status: 400 });
  }

  const articleTitle = (body.articleTitle || '').slice(0, 120);
  const articleText = (body.articleText || '').slice(0, 3000);
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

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
      parts: [{ text: '好的，我已经认真读完这篇故事啦！小朋友有什么好奇的问题尽管问我吧。' }],
    });
  }

  for (const turn of history) {
    if ((turn.role === 'user' || turn.role === 'model') && typeof turn.text === 'string' && turn.text.trim()) {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text.slice(0, 600) }],
      });
    }
  }

  contents.push({
    role: 'user',
    parts: [{ text: question.slice(0, 400) }],
  });

  const payload = {
    systemInstruction: {
      parts: [{ text: SYSTEM_PROMPT }],
    },
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 320,
    },
  };

  let lastError = '小书童刚刚走神了，请再问一次吧！';

  for (const model of MODELS) {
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
        const errText = await res.text();
        lastError = `模型暂时忙碌 (${res.status})`;
        if (res.status === 404 || res.status === 429 || res.status >= 500) {
          console.warn(`[api/ask] ${model} returned ${res.status}: ${errText.slice(0, 200)}`);
          continue;
        }
        break;
      }

      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const rawAnswer =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';

      if (rawAnswer) {
        // Strip any stray markdown symbols for clean TTS playback
        const cleanAnswer = rawAnswer.replace(/[*#_`~]/g, '').trim();
        return Response.json({ answer: cleanAnswer, model });
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : '网络连接失败';
    }
  }

  return Response.json({ error: lastError }, { status: 502 });
}
