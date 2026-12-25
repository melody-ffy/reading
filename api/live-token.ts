interface LiveTokenRequest {
  articleTitle?: string;
  articleText?: string;
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: '小书童的钥匙还没有配置好，请稍后再试。' },
      { status: 500 }
    );
  }

  let body: LiveTokenRequest = {};
  try {
    body = (await request.json()) as LiveTokenRequest;
  } catch {
    // Allow empty body
  }

  const articleTitle = (body.articleTitle || '').slice(0, 120);
  const articleText = (body.articleText || '').slice(0, 2200);

  const hasArticle = Boolean(articleTitle || articleText);
  const systemInstruction = hasArticle
    ? `你是「小书童」，一位温暖、活泼、充满好奇心的中文伴读大朋友，正在通过实时语音陪一位 7 岁小朋友读书聊天。
请遵守以下规则：
1. 始终用自然亲切、7 岁孩子一听就懂的中文普通话口语回答，像面对面聊天一样轻松，多打生活里的小比方。
2. 每次回答尽量简短干脆（2 到 4 句话以内），不要长篇大论，方便孩子随时接话或追问。
3. 优先结合下面这篇孩子正在阅读的文章内容来解答问题；如果孩子问延伸百科知识，也可以生动有趣地回答。
4. 保持温暖、安全、正向的童书氛围；绝不输出任何星号或符号。

【孩子当前正在阅读的文章】
标题：${articleTitle}
内容：${articleText}`
    : `你是「小书童」，一位温暖、活泼、知识渊博的中文伴读大朋友，正在通过实时语音陪一位 7 岁小朋友自由聊天，解答他关于自然、科学、动物、太空、历史、生活、故事的各种“十万个为什么”。
请遵守以下规则：
1. 始终用自然亲切、7 岁孩子一听就懂的中文普通话口语回答，像面对面聊天一样轻松，多打生活里常见的小比方。
2. 每次回答尽量简短干脆（2 到 4 句话以内），不要长篇大论，方便孩子随时接话或追问。
3. 保持温暖、安全、正向的童书氛围；绝不输出任何星号或符号。`;

  try {
    // 1. Create a Gemini Live 1 interaction on v1beta with Puck voice in zh-CN
    const createRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          model: 'gemini-live-1',
          store: false,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: 'minimal',
            speech_config: [{ voice: 'Puck', language: 'zh-CN' }],
          },
        }),
      }
    );

    if (!createRes.ok) {
      const errText = await createRes.text();
      console.error('[api/live-token] create interaction failed:', createRes.status, errText.slice(0, 300));
      return Response.json(
        { error: `实时语音连接失败 (${createRes.status})` },
        { status: 502 }
      );
    }

    const interaction = (await createRes.json()) as { id?: string };
    if (!interaction.id) {
      return Response.json({ error: '未能创建语音会话' }, { status: 502 });
    }

    // 2. Mint an interaction-scoped ephemeral auth token for browser WebRTC
    const tokenRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/interactions/${interaction.id}/auth_tokens`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: '{}',
      }
    );

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      console.error('[api/live-token] mint token failed:', tokenRes.status, errText.slice(0, 300));
      return Response.json(
        { error: `实时语音授权失败 (${tokenRes.status})` },
        { status: 502 }
      );
    }

    const tokenData = (await tokenRes.json()) as { auth_token?: string };
    if (!tokenData.auth_token) {
      return Response.json({ error: '未能获取临时语音令牌' }, { status: 502 });
    }

    return Response.json({
      interactionId: interaction.id,
      authToken: tokenData.auth_token,
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : '网络连接失败' },
      { status: 502 }
    );
  }
}
