import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Mic, MicOff, Sparkles, X } from 'lucide-react';
import type { ArticleData } from '../types';

interface ReadingTutorProps {
  article?: ArticleData;
  variant?: 'floating' | 'inline';
}

type LivePhase = 'idle' | 'connecting' | 'listening' | 'speaking' | 'muted' | 'error';

interface LiveSessionLike {
  receive: () => AsyncIterable<{
    event_type?: string;
    source?: string;
    text?: string;
    delta?: string;
    transcript_id?: string;
    status?: string;
    error?: { message?: string };
  }>;
  complete?: () => Promise<void> | void;
  detach?: () => Promise<void> | void;
  close?: () => Promise<void> | void;
}

interface WebRTCTransportLike {
  setAudioEnabled?: (enabled: boolean) => void;
  close?: () => void;
}

export function ReadingTutor({ article, variant = 'floating' }: ReadingTutorProps) {
  const [phase, setPhase] = useState<LivePhase>('idle');
  const [subtitle, setSubtitle] = useState('');
  const [muted, setMuted] = useState(false);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<LiveSessionLike | null>(null);
  const transportRef = useRef<WebRTCTransportLike | null>(null);
  const activeRunIdRef = useRef(0);

  const articlePlainText = useMemo(() => {
    if (!article) return '';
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

  const disconnect = useCallback(() => {
    activeRunIdRef.current += 1;

    const sess = sessionRef.current;
    sessionRef.current = null;
    if (sess) {
      try {
        void sess.complete?.();
      } catch {
        // ignore
      }
      try {
        void sess.detach?.();
      } catch {
        // ignore
      }
    }

    try {
      transportRef.current?.close?.();
    } catch {
      // ignore
    }
    transportRef.current = null;

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }

    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.srcObject = null;
    }

    setMuted(false);
    setSubtitle('');
    setPhase('idle');
  }, []);

  // Clean up on article change or unmount
  useEffect(() => {
    disconnect();
    return () => {
      disconnect();
    };
  }, [article?.id, disconnect]);

  const startLiveSession = useCallback(async () => {
    const runId = ++activeRunIdRef.current;
    setPhase('connecting');
    setSubtitle('正在接通小书童…');
    setMuted(false);

    try {
      // 1. Prime hidden <audio> element inside user tap gesture for iOS Safari autoplay
      if (!audioElRef.current) {
        const el = document.createElement('audio');
        el.autoplay = true;
        el.setAttribute('playsinline', 'true');
        audioElRef.current = el;
      }
      const audioElement = audioElRef.current;

      // 2. Request microphone with hardware echo cancellation for smooth barge-in
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('当前浏览器不支持麦克风权限，请用 Safari 或 Chrome 打开');
      }
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (activeRunIdRef.current !== runId) {
        mediaStream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = mediaStream;

      // 3. Mint ephemeral interaction token from our Vercel backend + lazy-load @google/genai in parallel
      const [tokenRes, genaiMod] = await Promise.all([
        fetch('/api/live-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            articleTitle: article?.title.text || '',
            articleText: articlePlainText,
          }),
        }),
        import('@google/genai'),
      ]);

      const tokenData = (await tokenRes.json()) as {
        interactionId?: string;
        authToken?: string;
        error?: string;
      };
      if (!tokenRes.ok || !tokenData.interactionId || !tokenData.authToken) {
        throw new Error(tokenData.error || '未能连接小书童，请稍后再试');
      }

      if (activeRunIdRef.current !== runId) return;

      // 4. Connect via official Gemini Live Interactions WebRTC transport (v1beta)
      const { GoogleGenAI, InteractionWebRTCTransport } = genaiMod as unknown as {
        GoogleGenAI: new (opts: { apiKey: string; apiVersion: string }) => {
          interactions: {
            connect: (
              id: string,
              opts: { transport: WebRTCTransportLike; api_version: string },
              connectOpts?: { timeout_ms?: number }
            ) => Promise<LiveSessionLike>;
          };
        };
        InteractionWebRTCTransport: new (opts: {
          mediaStream: MediaStream;
          audioElement: HTMLAudioElement;
        }) => WebRTCTransportLike;
      };

      const clientAi = new GoogleGenAI({
        apiKey: tokenData.authToken,
        apiVersion: 'v1beta',
      });
      const transport = new InteractionWebRTCTransport({
        mediaStream,
        audioElement,
      });
      transportRef.current = transport;

      const session = await clientAi.interactions.connect(
        tokenData.interactionId,
        { transport, api_version: 'v1beta' },
        { timeout_ms: 25_000 }
      );

      if (activeRunIdRef.current !== runId) {
        void session.complete?.();
        return;
      }

      sessionRef.current = session;
      setPhase('listening');
      setSubtitle('已接通！直接开口问我吧～');

      // Ensure iOS audio element plays incoming remote track
      audioElement.play().catch(() => {
        // WebRTC track will autoplay once unlocked
      });

      // 5. Listen to live transcript & turn-state events over WebRTC DataChannel
      let currentTranscriptId = '';
      let transcriptBuffer = '';

      for await (const event of session.receive()) {
        if (activeRunIdRef.current !== runId) break;
        const type = event.event_type || '';

        if (type === 'output.audio.start') {
          setPhase('speaking');
        } else if (type === 'output.audio.stop' || type === 'output.interrupted') {
          setPhase((cur) => (cur === 'muted' ? 'muted' : 'listening'));
        } else if (type === 'interaction.status_update') {
          if (event.status === 'idle') {
            setPhase((cur) => (cur === 'muted' ? 'muted' : 'listening'));
          }
        } else if (
          type === 'output.transcript.start' ||
          type === 'output.transcript.delta' ||
          type === 'output.transcript.stop'
        ) {
          const piece = event.text || event.delta || '';
          const tid = event.transcript_id || '';
          if (type === 'output.transcript.start' || (tid && tid !== currentTranscriptId)) {
            currentTranscriptId = tid;
            transcriptBuffer = piece;
          } else if (piece) {
            transcriptBuffer += piece;
          }
          if (transcriptBuffer.trim()) {
            setSubtitle(transcriptBuffer.trim());
          }
          if (event.source === 'model' && type !== 'output.transcript.stop') {
            setPhase('speaking');
          }
        } else if (type === 'interaction.requires_reconnection') {
          setSubtitle('网络波动，请点话筒重新连接～');
          setPhase('error');
          break;
        } else if (type === 'error') {
          setSubtitle(event.error?.message || '语音连接中断，请点话筒重试');
          setPhase('error');
          break;
        }
      }
    } catch (err) {
      if (activeRunIdRef.current !== runId) return;
      const msg = err instanceof Error ? err.message : '连接失败，请稍后再试';
      if (/Permission|NotAllowed|denied/i.test(msg)) {
        setSubtitle('请在弹窗里点“允许”使用麦克风哦');
      } else {
        setSubtitle(msg);
      }
      setPhase('error');
    }
  }, [article?.title.text, articlePlainText]);

  const handleOrbTap = () => {
    if (phase === 'connecting') return;
    if (phase === 'error') {
      disconnect();
      void startLiveSession();
      return;
    }
    // Toggle mic mute during active live call
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (transportRef.current?.setAudioEnabled) {
      transportRef.current.setAudioEnabled(!nextMuted);
    } else if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    setPhase(nextMuted ? 'muted' : 'listening');
    setSubtitle(nextMuted ? '麦克风已静音，点一下继续说' : '我在听呢，说吧…');
  };

  // Idle state: inline button (under HomePage title) or compact floating mic (in ReaderPage)
  if (phase === 'idle') {
    if (variant === 'inline') {
      return (
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void startLiveSession()}
            aria-label="实时语音问问小书童"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-5 py-2.5 text-sm sm:text-base font-extrabold text-white shadow-md ring-2 ring-amber-200/80 transition hover:scale-[1.02] hover:shadow-lg active:scale-95 cursor-pointer"
          >
            <Mic className="h-5 w-5 drop-shadow-xs" />
            <span>点我问问小书童</span>
            <Sparkles className="h-4 w-4 text-amber-100" />
          </button>
          <span className="text-xs font-medium text-stone-400">Gemini Live</span>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void startLiveSession()}
        aria-label="实时语音问问小书童"
        className="fixed bottom-5 right-5 sm:bottom-7 sm:right-7 z-40 group flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white shadow-lg ring-4 ring-amber-200/70 transition hover:scale-105 active:scale-95 cursor-pointer"
      >
        <span className="absolute inset-0 rounded-full bg-amber-400/40 animate-ping [animation-duration:2.6s]" />
        <Mic className="relative h-6 w-6 drop-shadow-xs" />
      </button>
    );
  }

  // Active Siri-style floating sparkling Gemini Live voice orb
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {subtitle && (
        <div className="pointer-events-auto mb-4 max-w-md rounded-2xl bg-[#1E1B18]/82 px-4 py-2.5 text-center text-sm sm:text-base font-medium leading-relaxed text-amber-50 shadow-xl backdrop-blur-md ring-1 ring-white/15 animate-pop-in">
          {subtitle}
        </div>
      )}

      <div className="pointer-events-auto relative flex items-center justify-center">
        {/* Expanding ambient aura rings */}
        <span
          className={`absolute h-32 w-32 rounded-full blur-md transition-all duration-500 ${
            phase === 'listening'
              ? 'bg-gradient-to-tr from-amber-400/55 via-orange-400/45 to-rose-400/55 animate-pulse scale-110'
              : phase === 'connecting'
              ? 'bg-gradient-to-tr from-sky-400/50 via-violet-400/45 to-amber-300/50 animate-spin [animation-duration:3s] scale-105'
              : phase === 'speaking'
              ? 'bg-gradient-to-tr from-emerald-400/55 via-teal-400/50 to-sky-400/55 animate-pulse scale-115'
              : 'bg-stone-400/30 scale-95'
          }`}
        />

        {phase === 'listening' && (
          <span className="absolute h-28 w-28 rounded-full border-2 border-amber-300/70 animate-ping [animation-duration:1.5s]" />
        )}

        {/* Main Sparkling Live Orb */}
        <button
          type="button"
          onClick={handleOrbTap}
          aria-label={muted ? '取消静音' : '静音麦克风'}
          className={`relative flex h-24 w-24 items-center justify-center rounded-full text-white shadow-2xl ring-4 ring-white/85 transition-transform active:scale-95 cursor-pointer ${
            phase === 'listening'
              ? 'bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500'
              : phase === 'connecting'
              ? 'bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-500'
              : phase === 'speaking'
              ? 'bg-gradient-to-br from-emerald-400 via-teal-500 to-sky-500'
              : phase === 'muted'
              ? 'bg-gradient-to-br from-stone-500 to-stone-700'
              : 'bg-gradient-to-br from-rose-500 to-orange-500'
          }`}
        >
          <Sparkles className="absolute -right-1 -top-1 h-6 w-6 text-amber-200 drop-shadow animate-bounce [animation-duration:1.8s]" />

          {phase === 'speaking' ? (
            <div className="flex items-center gap-1.5 h-9">
              <span className="w-1.5 rounded-full bg-white siri-bar-1" />
              <span className="w-1.5 rounded-full bg-white siri-bar-2" />
              <span className="w-1.5 rounded-full bg-white siri-bar-3" />
              <span className="w-1.5 rounded-full bg-white siri-bar-2" />
              <span className="w-1.5 rounded-full bg-white siri-bar-1" />
            </div>
          ) : phase === 'connecting' ? (
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-white/30 border-t-white" />
          ) : phase === 'muted' ? (
            <MicOff className="h-9 w-9 drop-shadow" />
          ) : (
            <Mic className="h-10 w-10 drop-shadow" />
          )}
        </button>

        {/* Hang up / Close button */}
        <button
          type="button"
          onClick={disconnect}
          aria-label="结束语音通话"
          className="absolute -right-12 flex h-9 w-9 items-center justify-center rounded-full bg-[#1E1B18]/80 text-white shadow-md backdrop-blur-md ring-1 ring-white/20 transition hover:bg-rose-600 active:scale-90 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <span className="mt-2 rounded-full bg-[#1E1B18]/65 px-3 py-0.5 text-[11px] font-semibold text-amber-100 backdrop-blur-sm">
        {phase === 'connecting'
          ? '正在接通 Gemini Live…'
          : phase === 'listening'
          ? '实时通话中 · 直接说话即可提问'
          : phase === 'speaking'
          ? '小书童回答中 · 随时可以开口插话'
          : phase === 'muted'
          ? '已静音 · 点话筒恢复说话'
          : '点大话筒重新连接'}
      </span>
    </div>
  );
}
