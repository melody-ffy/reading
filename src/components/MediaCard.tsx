import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaBlock } from '../types';
import { PinyinText } from './PinyinText';

interface MediaCardProps {
  block: MediaBlock;
  showPinyin?: boolean;
}

export function MediaCard({ block, showPinyin = false }: MediaCardProps) {
  const image = useRef<HTMLImageElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<'waiting'|'playing'|'ended'|'failed'>('waiting');
  const movie = block.mediaKind === 'video_or_image' && !!block.videoUrl;
  const gif = block.gifUrl;
  const [gifUrl, setGifUrl] = useState('');
  useEffect(() => {
    if (!gif || phase !== 'playing') return;
    const controller = new AbortController();
    let url = '';
    fetch(gif, {signal: controller.signal}).then(r => {
      if (!r.ok) throw Error('GIF unavailable');
      return r.blob();
    }).then(blob => {
      if (!controller.signal.aborted) {
        url = URL.createObjectURL(blob);
        setGifUrl(url);
      }
    }).catch(() => { if (!controller.signal.aborted) setPhase('ended'); });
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
      player.play().catch(() => setPhase(state => state === 'playing' ? 'ended' : state));
    }
  }, []);

  useEffect(() => {
    if (!loaded || !playable || phase !== 'waiting' || !image.current) return;
    let visible = false;
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      if (visible && !document.hidden) timer = window.setTimeout(play, 2000);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.5;
      schedule();
    }, {threshold: 0.5});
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
      <div className="relative overflow-hidden rounded-3xl bg-amber-100/60 shadow-sm ring-1 ring-amber-900/10 aspect-video">
        <img ref={image} src={block.imageUrl} alt={label} loading="lazy"
          onLoad={() => setLoaded(true)} className="h-full w-full object-cover" />
        {gifUrl && phase === 'playing' && (
          <img src={gifUrl} alt="" onError={finish} className="absolute inset-0 h-full w-full object-cover" />
        )}
        {movie && block.videoUrl && (
          <video ref={video} src={block.videoUrl} muted playsInline preload="metadata"
            onEnded={finish} onError={() => setPhase('failed')}
            className="absolute inset-0 h-full w-full object-cover"
            style={{opacity: phase === 'playing' ? 1 : 0}} poster={block.imageUrl} />
        )}
        {replay && <button type="button" aria-label={'重播：' + label} onClick={play}
          className="absolute inset-0 w-full h-full cursor-pointer bg-transparent" />}
      </div>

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
