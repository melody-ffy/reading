import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Box, Image as ImageIcon } from 'lucide-react';
import type { MediaBlock } from '../types';
import { PinyinText } from './PinyinText';

const SunEarthMoon3D = lazy(() =>
  import('./SunEarthMoon3D').then((m) => ({ default: m.SunEarthMoon3D }))
);

interface MediaCardProps {
  block: MediaBlock;
  showPinyin?: boolean;
}

export function MediaCard({ block, showPinyin = false }: MediaCardProps) {
  const image = useRef<HTMLImageElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<'waiting' | 'playing' | 'ended' | 'failed'>('waiting');
  const [fallbackImgAvailable, setFallbackImgAvailable] = useState(false);
  const [showStaticFallback, setShowStaticFallback] = useState(false);

  const isInteractive3D =
    block.mediaKind === 'interactive_3d' && block.widgetName === 'SunEarthMoon3D';
  const movie = block.mediaKind === 'video_or_image' && !!block.videoUrl;
  const gif = block.gifUrl;
  const [gifUrl, setGifUrl] = useState('');

  useEffect(() => {
    let cancelled = false;
    setFallbackImgAvailable(false);
    setShowStaticFallback(false);

    if (!isInteractive3D || !block.imageUrl) return;

    fetch(block.imageUrl, { method: 'HEAD' })
      .then((res) => {
        if (cancelled) return;
        const ct = res.headers.get('content-type') || '';
        setFallbackImgAvailable(res.ok && ct.startsWith('image/'));
      })
      .catch(() => {
        if (!cancelled) setFallbackImgAvailable(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isInteractive3D, block.imageUrl]);

  useEffect(() => {
    if (!gif || phase !== 'playing') return;
    const controller = new AbortController();
    let url = '';
    fetch(gif, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error('GIF unavailable');
        return r.blob();
      })
      .then((blob) => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(blob);
          setGifUrl(url);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setPhase('ended');
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
      setGifUrl('');
    };
  }, [gif, phase]);

  const playable = (movie || !!gif) && phase !== 'failed';
  const label = typeof block.caption === 'string' ? block.caption : block.caption?.text || '故事插图';
  const finish = useCallback(() => setPhase('ended'), []);
  const play = useCallback(() => {
    setPhase('playing');
    const player = video.current;
    if (player) {
      player.muted = true;
      player.play().catch(() => setPhase((state) => (state === 'playing' ? 'ended' : state)));
    }
  }, []);

  useEffect(() => {
    if (!loaded || !playable || phase !== 'waiting' || !image.current) return;
    let visible = false;
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      if (visible && !document.hidden) timer = window.setTimeout(play, 1000);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.5;
        schedule();
      },
      { threshold: 0.5 }
    );
    observer.observe(image.current);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [loaded, playable, phase, play]);

  useEffect(() => {
    if (!gifUrl) return;
    const timer = window.setTimeout(finish, 3000);
    return () => window.clearTimeout(timer);
  }, [gifUrl, finish]);

  const replay = playable && phase === 'ended';

  return (
    <figure className="my-6">
      {isInteractive3D ? (
        <div className="relative">
          {showStaticFallback && fallbackImgAvailable && block.imageUrl ? (
            <div className="relative overflow-hidden rounded-3xl bg-amber-100/60 shadow-sm ring-1 ring-amber-900/10 aspect-video">
              <img
                src={block.imageUrl}
                alt={label}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setShowStaticFallback(false)}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-amber-500/95 px-4 py-2 text-sm font-semibold text-white shadow-md backdrop-blur-sm transition hover:bg-amber-600 active:scale-95 cursor-pointer"
              >
                <Box className="h-4 w-4" />
                <span>打开 3D 模拟器</span>
              </button>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-3xl bg-[#060B1A] text-amber-100 ring-1 ring-amber-900/15">
                  <div className="h-8 w-8 animate-spin rounded-full border-3 border-amber-400/30 border-t-amber-400" />
                  <span className="text-sm font-medium">正在点亮 3D 星空实验室…</span>
                </div>
              }
            >
              <SunEarthMoon3D />
            </Suspense>
          )}

          {fallbackImgAvailable && !showStaticFallback && (
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowStaticFallback(true)}
                className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-600 transition hover:bg-stone-200 cursor-pointer"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>切换回静态插图</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-3xl bg-amber-100/60 shadow-sm ring-1 ring-amber-900/10 aspect-video">
          <img
            ref={image}
            src={block.imageUrl}
            alt={label}
            loading="lazy"
            onLoad={() => setLoaded(true)}
            className="h-full w-full object-cover"
          />
          {gifUrl && phase === 'playing' && (
            <img
              src={gifUrl}
              alt=""
              onError={finish}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          {movie && block.videoUrl && (
            <video
              ref={video}
              src={block.videoUrl}
              muted
              playsInline
              preload="metadata"
              onEnded={finish}
              onError={() => setPhase('failed')}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ opacity: phase === 'playing' ? 1 : 0 }}
              poster={block.imageUrl}
            />
          )}
          {replay && (
            <button
              type="button"
              aria-label={'重播：' + label}
              onClick={play}
              className="absolute inset-0 h-full w-full cursor-pointer bg-transparent"
            />
          )}
        </div>
      )}

      {block.caption && (
        <figcaption
          className={`mt-2.5 text-center text-sm text-stone-500 ${
            showPinyin && typeof block.caption !== 'string' ? 'leading-[2.4]' : 'leading-relaxed'
          }`}
        >
          {typeof block.caption === 'string' ? (
            block.caption
          ) : (
            <PinyinText
              tokens={block.caption.tokens}
              showPinyin={showPinyin}
              rtClassName="text-[0.65em] text-stone-400"
            />
          )}
        </figcaption>
      )}
    </figure>
  );
}
