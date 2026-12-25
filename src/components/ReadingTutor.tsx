import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
  Sparkles,
  Square,
} from 'lucide-react';
import type { ArticleData } from '../types';

interface ReadingTutorProps {
  article: ArticleData;
}

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
}

// Minimal Web Speech Recognition types for Safari/Chrome compatibility
interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function ReadingTutor({ article }: ReadingTutorProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Voice input state
  const [listening, setListening] = useState(false);
  const [speechRecSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const latestTranscriptRef = useRef('');

  // Voice output (TTS) state
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [ttsSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  // Extract plain article text once per article so AI has full context
  const articlePlainText = useMemo(() => {
    const parts: string[] = [article.subtitle.text];
    for (const b of article.blocks) {
      if (b.type === 'paragraph' || b.type === 'subheading') {
        parts.push(b.text);
      }
    }
    if (article.funFact?.text) {
      parts.push(`冷知识：${article.funFact.text}`);
    }
    return parts.join('\n');
  }, [article]);

  // Reset conversation when switching articles
  useEffect(() => {
    setMessages([]);
    setInput('');
    setErrorMsg(null);
    setOpen(false);
    if (ttsSupported) window.speechSynthesis.cancel();
    setSpeakingId(null);
    recognitionRef.current?.abort();
    setListening(false);
  }, [article.id, ttsSupported]);

  // Pick a friendly Mandarin Chinese TTS voice
  useEffect(() => {
    if (!ttsSupported) return;
    const pick = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;
      voiceRef.current =
        voices.find(
          (v) =>
            v.lang === 'zh-CN' &&
            /Tingting|Xiaoxiao|Meijia|Mei-Jia|Google 普通话|Microsoft/i.test(v.name)
        ) ||
        voices.find((v) => v.lang.toLowerCase() === 'zh-cn') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('zh')) ||
        null;
    };
    pick();
    window.speechSynthesis.onvoiceschanged = pick;
    return () => {
      window.speechSynthesis.cancel();
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [ttsSupported]);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, open]);

  const stopSpeaking = useCallback(() => {
    if (!ttsSupported) return;
    window.speechSynthesis.cancel();
    setSpeakingId(null);
  }, [ttsSupported]);

  const speakText = useCallback(
    (id: string, text: string) => {
      if (!ttsSupported) return;
      if (speakingId === id) {
        window.speechSynthesis.cancel();
        setSpeakingId(null);
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 0.94;
      u.pitch = 1.04;
      if (voiceRef.current) u.voice = voiceRef.current;
      u.onstart = () => setSpeakingId(id);
      u.onend = () => setSpeakingId((cur) => (cur === id ? null : cur));
      u.onerror = () => setSpeakingId((cur) => (cur === id ? null : cur));
      setSpeakingId(id);
      window.speechSynthesis.speak(u);
    },
    [ttsSupported, speakingId]
  );

  const sendQuestion = useCallback(
    async (rawQuestion: string) => {
      const q = rawQuestion.trim();
      if (!q || loading) return;

      stopSpeaking();
      setErrorMsg(null);
      setInput('');

      const userMsg: Message = { id: `u-${Date.now()}`, role: 'user', text: q };
      const historyForApi = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: q,
            articleTitle: article.title.text,
            articleText: articlePlainText,
            history: historyForApi,
          }),
        });

        const data = (await res.json()) as { answer?: string; error?: string };
        if (!res.ok || !data.answer) {
          throw new Error(data.error || '小书童暂时联系不上，请稍后再试');
        }

        const aiMsg: Message = {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.answer,
        };
        setMessages((prev) => [...prev, aiMsg]);

        if (autoSpeak && ttsSupported) {
          speakText(aiMsg.id, aiMsg.text);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : '网络开小差了，请再试一次');
      } finally {
        setLoading(false);
      }
    },
    [loading, stopSpeaking, messages, article.title.text, articlePlainText, autoSpeak, ttsSupported, speakText]
  );

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg('当前浏览器不支持网页直接录音，可以点输入框用键盘上的麦克风说话哦！');
      return;
    }

    stopSpeaking();
    setErrorMsg(null);
    latestTranscriptRef.current = '';

    try {
      const rec = new Ctor();
      rec.lang = 'zh-CN';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (e) => {
        let combined = '';
        for (let i = 0; i < e.results.length; i++) {
          combined += e.results[i][0].transcript;
        }
        latestTranscriptRef.current = combined.trim();
        setInput(combined.trim());
      };

      rec.onerror = (e) => {
        setListening(false);
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          setErrorMsg('请在浏览器弹窗里允许使用麦克风，或者直接打字提问哦！');
        } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
          setErrorMsg('没听清楚，再点一下麦克风试试吧！');
        }
      };

      rec.onend = () => {
        setListening(false);
        const spoken = latestTranscriptRef.current;
        latestTranscriptRef.current = '';
        if (spoken) {
          void sendQuestion(spoken);
        }
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg('启动麦克风失败，可以用输入框键盘听写提问哦！');
    }
  };

  const quickPrompts = [
    '这篇文章里最神奇的地方是什么？',
    '再给我讲一个和这篇相关的好玩冷知识吧！',
    '如果我穿越到这个故事里，会发生什么？',
  ];

  const handleClose = () => {
    stopSpeaking();
    recognitionRef.current?.abort();
    setListening(false);
    setOpen(false);
  };

  return (
    <>
      {/* Floating Kid-Friendly Ask Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-4 sm:bottom-7 sm:right-7 z-40 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-3 text-sm sm:text-base font-extrabold text-white shadow-lg ring-2 ring-white/80 transition hover:from-amber-600 hover:to-orange-600 active:scale-95 cursor-pointer"
        >
          <Mic className="h-5 w-5" />
          <span>问问小书童</span>
        </button>
      )}

      {/* Voice & Text Reading Companion Drawer */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 backdrop-blur-xs"
          onClick={handleClose}
          role="dialog"
          aria-modal="true"
          aria-label="问问小书童"
        >
          <div
            className="flex h-[82vh] sm:h-[620px] w-full sm:max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#FFFDF9] shadow-2xl ring-1 ring-amber-900/15"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-amber-100 bg-gradient-to-r from-[#FFF6E5] to-[#FEF2DA] px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-xl text-white shadow-xs">
                  🦉
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-[#2C2A25]">问问小书童</h3>
                  <p className="truncate text-xs text-stone-500">
                    正在陪读：《{article.title.text}》
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {ttsSupported && (
                  <button
                    type="button"
                    onClick={() => {
                      if (autoSpeak) stopSpeaking();
                      setAutoSpeak((v) => !v);
                    }}
                    title={autoSpeak ? '关闭自动朗读' : '开启自动朗读'}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      autoSpeak
                        ? 'bg-amber-500/15 text-amber-800'
                        : 'bg-stone-100 text-stone-500'
                    }`}
                  >
                    {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                    <span>{autoSpeak ? '朗读开' : '静音'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="关闭小书童"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-stone-500 ring-1 ring-stone-200 hover:bg-amber-50 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
              {messages.length === 0 ? (
                <div className="space-y-4 pt-2">
                  <div className="rounded-2xl bg-amber-50/90 p-4 text-sm sm:text-base leading-relaxed text-amber-950 ring-1 ring-amber-200/70">
                    <div className="flex items-center gap-1.5 font-bold text-amber-800 mb-1">
                      <Sparkles className="h-4 w-4" />
                      <span>嗨，小探险家！</span>
                    </div>
                    读这篇故事时有什么好奇的问题？点下面**大麦克风**直接说话问我，或者点一个快捷问题试试吧！
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-stone-400 px-1">猜你想问：</div>
                    {quickPrompts.map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        onClick={() => void sendQuestion(qp)}
                        className="block w-full rounded-2xl bg-white px-4 py-2.5 text-left text-sm font-semibold text-stone-700 ring-1 ring-amber-900/10 transition hover:bg-amber-50 hover:text-amber-900 active:scale-[0.99] cursor-pointer"
                      >
                        💬 {qp}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => {
                  const isUser = m.role === 'user';
                  const isSpeaking = speakingId === m.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-[15px] sm:text-base leading-relaxed shadow-xs ${
                          isUser
                            ? 'bg-[#2C2A25] text-white rounded-br-sm'
                            : 'bg-amber-50 text-[#2C2A25] ring-1 ring-amber-200/80 rounded-bl-sm'
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{m.text}</p>
                        {!isUser && ttsSupported && (
                          <div className="mt-2 flex justify-end">
                            <button
                              type="button"
                              onClick={() => speakText(m.id, m.text)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                                isSpeaking
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-white text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100'
                              }`}
                            >
                              {isSpeaking ? (
                                <>
                                  <Square className="h-3 w-3 fill-current" />
                                  <span>停止</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3.5 w-3.5" />
                                  <span>听一遍</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {loading && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 ring-1 ring-amber-200/80">
                    <span className="h-2 w-2 animate-bounce rounded-full bg-amber-500" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-amber-500 [animation-delay:0.15s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-amber-500 [animation-delay:0.3s]" />
                    <span>小书童正在想答案…</span>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                  {errorMsg}
                </div>
              )}

              <div ref={listEndRef} />
            </div>

            {/* Bottom Input & Big Voice Button */}
            <div className="border-t border-amber-100 bg-[#FAF6EE] px-3.5 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
              {listening && (
                <div className="mb-2 flex items-center justify-center gap-2 rounded-full bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700 animate-pulse">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  <span>正在听你说话…说完会自动提问（点红色按钮结束）</span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendQuestion(input);
                }}
                className="flex items-center gap-2"
              >
                {speechRecSupported && (
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    disabled={loading}
                    aria-label={listening ? '停止录音' : '点击说话提问'}
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition active:scale-90 cursor-pointer ${
                      listening
                        ? 'bg-rose-500 animate-pulse ring-4 ring-rose-200'
                        : 'bg-gradient-to-br from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600'
                    }`}
                  >
                    {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>
                )}

                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={listening ? '正在听你说话…' : '点左边麦克风说话，或在这里打字提问'}
                  disabled={loading}
                  className="h-12 flex-1 rounded-full bg-white px-4 text-sm sm:text-base text-[#2C2A25] ring-1 ring-stone-200 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />

                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  aria-label="发送问题"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#2C2A25] text-white transition hover:bg-stone-800 disabled:opacity-35 active:scale-90 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
