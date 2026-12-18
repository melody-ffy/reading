import { useState, useEffect, useRef } from 'react';
import { Sparkles, Pause } from 'lucide-react';
import type { MediaBlock } from '../types';
import { PinyinText } from './PinyinText';

interface MediaCardProps {
  block: MediaBlock;
  showPinyin?: boolean;
}

export function MediaCard({ block, showPinyin = false }: MediaCardProps) {
  const [videoAvailable, setVideoAvailable] = useState(false);
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const hasCandidateVideo = block.mediaKind === 'video_or_image' && Boolean(block.videoUrl);

  useEffect(() => {
    let cancelled = false;
    setIsPlayingVideo(false);
    setVideoAvailable(false);

    if (!hasCandidateVideo || !block.videoUrl) return;

    // Verify the video file actually exists and is a video (avoid SPA HTML fallback)
    fetch(block.videoUrl, { method: 'HEAD' })
      .then((res) => {
        if (cancelled) return;
        const ct = res.headers.get('content-type') || '';
        const isVideo = res.ok && (ct.startsWith('video/') || ct === 'application/octet-stream');
        setVideoAvailable(isVideo);
      })
      .catch(() => {
        if (!cancelled) setVideoAvailable(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hasCandidateVideo, block.videoUrl]);

  const handleToggleVideo = () => {
    if (!videoAvailable) return;
    setIsPlayingVideo((prev) => !prev);
  };

  useEffect(() => {
    if (isPlayingVideo && videoRef.current) {
      videoRef.current.play().catch(() => {
        setIsPlayingVideo(false);
      });
    }
  }, [isPlayingVideo]);

  return (
    <figure className="my-6">
      <div className="relative overflow-hidden rounded-3xl bg-amber-100/60 shadow-sm ring-1 ring-amber-900/10 aspect-video">
        {isPlayingVideo && videoAvailable && block.videoUrl ? (
          <video
            ref={videoRef}
            src={block.videoUrl}
            poster={block.imageUrl}
            autoPlay
            loop
            muted
            playsInline
            onError={() => {
              setIsPlayingVideo(false);
              setVideoAvailable(false);
            }}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src={block.imageUrl}
            alt={typeof block.caption === 'string' ? block.caption : block.caption?.text || '故事插图'}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        )}

        {videoAvailable && (
          <button
            type="button"
            onClick={handleToggleVideo}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-amber-500/95 px-4 py-2 text-sm font-semibold text-white shadow-md backdrop-blur-sm transition hover:bg-amber-600 active:scale-95 cursor-pointer"
          >
            {isPlayingVideo ? (
              <>
                <Pause className="h-4 w-4" />
                <span>静静看图</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>让画面动起来</span>
              </>
            )}
          </button>
        )}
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
