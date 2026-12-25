import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Mic, Sparkles, X } from 'lucide-react';
import type { ArticleData } from '../types';

interface ReadingTutorProps {
  article: ArticleData;
}

type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'ready' | 'error';

interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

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

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

export function ReadingTutor({ article }: ReadingTutorProps) {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [subtitle, setSubtitle] = useState('');
  const historyRef = useRef<HistoryTurn[]>([]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const latestTranscriptRef = useRef('');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);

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

  // Stop all active audio and recognition cleanly
  const stopAudio = useCallback(() => {
    try {
      activeSourceRef.current?.stop();
    } catch {
      // ignore
    }
    activeSourceRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const dismiss = useCallback(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopAudio();
    setSubtitle('');
    setPhase('idle');
  }, [stopAudio]);

  // Reset when switching articles or unmounting
  useEffect(() => {
    historyRef.current = [];
    dismiss();
    return () => {
      dismiss();
    };
  }, [article.id, dismiss]);

  // Unlock iOS Safari Web Audio inside a direct user gesture
  const ensureAudioContext = useCallback(() => {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new Ctor();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  // Play 16-bit signed little-endian PCM returned by Gemini 2.5 Flash Neural TTS
  const playPcmBase64 = useCallback(
    async (base64: string, sampleRate: number): Promise<boolean> => {
      const ctx = ensureAudioContext();
      if (!ctx) return false;
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const numSamples = Math.floor(bytes.length / 2);
        const audioBuffer = ctx.createBuffer(1, numSamples, sampleRate);
        const channel = audioBuffer.getChannelData(0);
        const view = new DataView(bytes.buffer);
        for (let i = 0; i < numSamples; i++) {
          channel[i] = view.getInt16(i * 2, true) / 32768;
        }

        stopAudio();
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);
        activeSourceRef.current = source;

        return await new Promise<boolean>((resolve) => {
          source.onended = () => {
            if (activeSourceRef.current === source) {
              activeSourceRef.current = null;
              setPhase((cur) => (cur === 'speaking' ? 'ready' : cur));
            }
            resolve(true);
          };
          setPhase('speaking');
          source.start(0);
        });
      } catch {
        return false;
      }
    },
    [ensureAudioContext, stopAudio]
  );

  const askGemini = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q) {
        setPhase('ready');
        return;
      }

      setPhase('thinking');
      setSubtitle(q);

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: q,
            articleTitle: article.title.text,
            articleText: articlePlainText,
            history: historyRef.current.slice(-4),
          }),
        });

        const data = (await res.json()) as {
          answer?: string;
          audioBase64?: string | null;
          sampleRate?: number;
          error?: string;
        };

        if (!res.ok || !data.answer) {
          throw new Error(data.error || '小书童刚刚走神了，再点话筒试试吧');
        }

        historyRef.current = [
          ...historyRef.current.slice(-4),
          { role: 'user', text: q },
          { role: 'model', text: data.answer },
        ];

        setSubtitle(data.answer);

        if (data.audioBase64) {
          const played = await playPcmBase64(data.audioBase64, data.sampleRate || 24000);
          if (played) return;
        }

        // Graceful fallback if Gemini TTS unavailable
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const u = new SpeechSynthesisUtterance(data.answer);
          u.lang = 'zh-CN';
          u.rate = 0.94;
          u.onstart = () => setPhase('speaking');
          u.onend = () => setPhase((cur) => (cur === 'speaking' ? 'ready' : cur));
          u.onerror = () => setPhase('ready');
          setPhase('speaking');
          window.speechSynthesis.speak(u);
        } else {
          setPhase('ready');
        }
      } catch (err) {
        setSubtitle(err instanceof Error ? err.message : '网络开小差了，点话筒再试一次吧');
        setPhase('error');
      }
    },
    [article.title.text, articlePlainText, playPcmBase64]
  );

  const startListening = useCallback(() => {
    // Prime iOS Safari AudioContext inside this tap gesture!
    ensureAudioContext();
    stopAudio();
    recognitionRef.current?.abort();

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSubtitle('当前浏览器不支持直接语音识别，请用 Safari 或 Chrome 打开哦');
      setPhase('error');
      return;
    }

    latestTranscriptRef.current = '';
    setSubtitle('我在听呢，说吧…');
    setPhase('listening');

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
        const trimmed = combined.trim();
        if (trimmed) {
          latestTranscriptRef.current = trimmed;
          setSubtitle(trimmed);
        }
      };

      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          setSubtitle('请在弹窗里点“允许”使用麦克风哦');
          setPhase('error');
        } else if (e.error === 'no-speech') {
          setSubtitle('没听到声音，点话筒再说一次吧');
          setPhase('ready');
        } else if (e.error !== 'aborted') {
          setSubtitle('没听清楚，点话筒再试一次吧');
          setPhase('error');
        }
      };

      rec.onend = () => {
        const spoken = latestTranscriptRef.current;
        latestTranscriptRef.current = '';
        if (spoken) {
          void askGemini(spoken);
        } else {
          setPhase((cur) => (cur === 'listening' ? 'ready' : cur));
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setSubtitle('麦克风启动失败，再点一次试试吧');
      setPhase('error');
    }
  }, [askGemini, ensureAudioContext, stopAudio]);

  const handleOrbTap = () => {
    if (phase === 'listening') {
      // Stop listening early and submit whatever was spoken
      recognitionRef.current?.stop();
      return;
    }
    if (phase === 'thinking') return;
    // If speaking, ready, or error: tapping orb immediately starts a new voice question!
    startListening();
  };

  // Idle state: compact glowing mic pill at bottom-right
  if (phase === 'idle') {
    return (
      <button
        type="button"
        onClick={startListening}
        aria-label="语音问问小书童"
        className="fixed bottom-5 right-5 sm:bottom-7 sm:right-7 z-40 group flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white shadow-lg ring-4 ring-amber-200/70 transition hover:scale-105 active:scale-95 cursor-pointer"
      >
        <span className="absolute inset-0 rounded-full bg-amber-400/40 animate-ping [animation-duration:2.6s]" />
        <Mic className="relative h-6 w-6 drop-shadow-xs" />
      </button>
    );
  }

  // Active Siri-style floating sparkling voice orb (no heavy chat box!)
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {/* Lightweight translucent floating subtitle pill */}
      {subtitle && (
        <div className="pointer-events-auto mb-4 max-w-md rounded-2xl bg-[#1E1B18]/82 px-4 py-2.5 text-center text-sm sm:text-base font-medium leading-relaxed text-amber-50 shadow-xl backdrop-blur-md ring-1 ring-white/15 animate-pop-in">
          {subtitle}
        </div>
      )}

      {/* Siri-style Big Sparkling Voice Orb + Close Button */}
      <div className="pointer-events-auto relative flex items-center justify-center">
        {/* Expanding ambient aura rings */}
        <span
          className={`absolute h-32 w-32 rounded-full blur-md transition-all duration-500 ${
            phase === 'listening'
              ? 'bg-gradient-to-tr from-amber-400/55 via-orange-400/45 to-rose-400/55 animate-pulse scale-110'
              : phase === 'thinking'
              ? 'bg-gradient-to-tr from-sky-400/50 via-violet-400/45 to-amber-300/50 animate-spin [animation-duration:3s] scale-105'
              : phase === 'speaking'
              ? 'bg-gradient-to-tr from-emerald-400/50 via-amber-400/50 to-orange-400/50 animate-pulse scale-115'
              : 'bg-amber-400/25 scale-95'
          }`}
        />

        {phase === 'listening' && (
          <span className="absolute h-28 w-28 rounded-full border-2 border-amber-300/70 animate-ping [animation-duration:1.5s]" />
        )}

        {/* Main Sparkling Orb Button */}
        <button
          type="button"
          onClick={handleOrbTap}
          aria-label={
            phase === 'listening'
              ? '点击结束说话'
              : phase === 'speaking'
              ? '点击打断并继续提问'
              : '点击说话提问'
          }
          className={`relative flex h-24 w-24 items-center justify-center rounded-full text-white shadow-2xl ring-4 ring-white/85 transition-transform active:scale-95 cursor-pointer ${
            phase === 'listening'
              ? 'bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500'
              : phase === 'thinking'
              ? 'bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-500'
              : phase === 'speaking'
              ? 'bg-gradient-to-br from-emerald-400 via-teal-500 to-sky-500'
              : 'bg-gradient-to-br from-amber-400 to-orange-500'
          }`}
        >
          {/* Floating sparkle accents */}
          <Sparkles className="absolute -right-1 -top-1 h-6 w-6 text-amber-200 drop-shadow animate-bounce [animation-duration:1.8s]" />

          {phase === 'speaking' ? (
            /* Animated Siri-like voice waveform bars while Gemini Orus speaks */
            <div className="flex items-center gap-1.5 h-9">
              <span className="w-1.5 rounded-full bg-white siri-bar-1" />
              <span className="w-1.5 rounded-full bg-white siri-bar-2" />
              <span className="w-1.5 rounded-full bg-white siri-bar-3" />
              <span className="w-1.5 rounded-full bg-white siri-bar-2" />
              <span className="w-1.5 rounded-full bg-white siri-bar-1" />
            </div>
          ) : phase === 'thinking' ? (
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-white/30 border-t-white" />
          ) : (
            <Mic className="h-10 w-10 drop-shadow" />
          )}
        </button>

        {/* Small Close Button */}
        <button
          type="button"
          onClick={dismiss}
          aria-label="关闭语音助手"
          className="absolute -right-12 flex h-9 w-9 items-center justify-center rounded-full bg-[#1E1B18]/75 text-white shadow-md backdrop-blur-md ring-1 ring-white/20 transition hover:bg-[#1E1B18] active:scale-90 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tiny status hint */}
      <span className="mt-2 rounded-full bg-[#1E1B18]/65 px-3 py-0.5 text-[11px] font-semibold text-amber-100 backdrop-blur-sm">
        {phase === 'listening'
          ? '正在倾听…说完自动回答'
          : phase === 'thinking'
          ? '小书童正在思考…'
          : phase === 'speaking'
          ? '回答中 · 点话筒可继续提问'
          : '点大话筒继续说话'}
      </span>
    </div>
  );
}
