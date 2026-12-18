import { useCallback, useEffect, useRef, useState } from 'react';
import { OctopusScene } from './OctopusScene';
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
  const animated = block.imageUrl === '/media/day-01/scene-03.jpg';
  const movie = block.mediaKind === 'video_or_image' && !!block.videoUrl;
  const parcel = block.imageUrl.startsWith('/media/day-05/');
  const playable = (animated || movie || parcel) && phase !== 'failed';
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
    if (!parcel || phase !== 'playing') return;
    const timer = window.setTimeout(finish, 5000);
    return () => window.clearTimeout(timer);
  }, [parcel, phase, finish]);

  const replay = playable && phase === 'ended';
  return (
    <figure className="my-6">
      <div className="relative overflow-hidden rounded-3xl bg-amber-100/60 shadow-sm ring-1 ring-amber-900/10 aspect-video">
        <img ref={image} src={block.imageUrl} alt={label} loading="lazy"
          onLoad={() => setLoaded(true)} className="h-full w-full object-cover" />
        {parcel && phase === 'playing' && (
          <img className="absolute inset-0 h-full w-full object-cover" alt=""
            src={block.imageUrl.replace('.svg','-play.svg')} />
        )}
        {movie && block.videoUrl && (
          <video ref={video} src={block.videoUrl} muted playsInline preload="metadata"
            onEnded={finish} onError={() => setPhase('failed')}
            className="absolute inset-0 h-full w-full object-cover"
            style={{opacity: phase === 'playing' ? 1 : 0}} poster={block.imageUrl} />
        )}
        {animated && phase === 'playing' && image.current &&
          <OctopusScene img={image.current} onEnd={finish} />}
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
