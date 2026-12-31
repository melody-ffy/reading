import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  FileText,
  Lightbulb,
  Sparkles,
} from 'lucide-react';
import type { ArticleBlock, ArticleData, FontSizeKey, ReaderSettings } from '../types';
import { PinyinText } from './PinyinText';
import { MediaCard } from './MediaCard';
import { ReadingTutor } from './ReadingTutor';

interface ReaderPageProps {
  article: ArticleData;
  settings: ReaderSettings;
  isCompleted: boolean;
  onTogglePinyin: () => void;
  onChangeFontSize: (size: FontSizeKey) => void;
  onComplete: () => void;
  onBack: () => void;
}

const FONT_SIZE_OPTIONS: { key: FontSizeKey; label: string }[] = [
  { key: 'lg', label: '超大' },
  { key: 'xl', label: '护眼+' },
];

const BODY_TEXT_CLASSES: Record<FontSizeKey, { withPinyin: string; noPinyin: string }> = {
  lg: {
    withPinyin: 'text-[24px] sm:text-[26px] leading-[2.8] tracking-[0.04em]',
    noPinyin: 'text-[24px] sm:text-[26px] leading-[2.05] tracking-[0.04em]',
  },
  xl: {
    withPinyin: 'text-[28px] sm:text-[30px] leading-[2.85] tracking-[0.05em]',
    noPinyin: 'text-[28px] sm:text-[30px] leading-[2.1] tracking-[0.05em]',
  },
};

type BookPageItem =
  | { kind: 'title' }
  | { kind: 'block'; block: ArticleBlock }
  | { kind: 'funFact' }
  | { kind: 'checkIn' };

interface BookPage {
  pageNumber: number; // 1-based
  items: BookPageItem[];
}

function paginateArticle(article: ArticleData): BookPage[] {
  const pages: BookPageItem[][] = [];
  const blocks = article.blocks;
  let idx = 0;

  const firstPage: BookPageItem[] = [{ kind: 'title' }];
  if (idx < blocks.length && blocks[idx].type === 'media') {
    firstPage.push({ kind: 'block', block: blocks[idx] });
    idx++;
  }
  pages.push(firstPage);

  let curItems: BookPageItem[] = [];
  let curChars = 0;
  let curHasMedia = false;

  const flushPage = () => {
    if (curItems.length > 0) {
      pages.push(curItems);
      curItems = [];
      curChars = 0;
      curHasMedia = false;
    }
  };

  while (idx < blocks.length) {
    const b = blocks[idx];

    if (b.type === 'subheading' && idx + 1 < blocks.length) {
      const next = blocks[idx + 1];
      const nextChars = next.type === 'paragraph' ? next.text.length : 0;
      const nextIsMedia = next.type === 'media';
      const unitChars = b.text.length + nextChars;

      const wouldOverflow =
        curItems.length > 0 &&
        ((curHasMedia && (nextIsMedia || curChars + unitChars > 95)) ||
          (!curHasMedia && curChars + unitChars > 215));

      if (wouldOverflow) {
        flushPage();
      }
      curItems.push({ kind: 'block', block: b });
      curItems.push({ kind: 'block', block: next });
      curChars += unitChars;
      if (nextIsMedia) curHasMedia = true;
      idx += 2;
      continue;
    }

    if (b.type === 'media') {
      if (curItems.length > 0 && (curHasMedia || curChars > 130)) {
        flushPage();
      }
      curItems.push({ kind: 'block', block: b });
      curHasMedia = true;
      idx++;
      continue;
    }

    const chars = b.text.length;
    const maxChars = curHasMedia ? 135 : 225;
    if (curItems.length > 0 && curChars + chars > maxChars) {
      flushPage();
    }
    curItems.push({ kind: 'block', block: b });
    curChars += chars;
    idx++;
  }
  flushPage();

  const funFactLen = article.funFact?.text?.length ?? 0;
  if (funFactLen > 0 && funFactLen <= 115) {
    pages.push([{ kind: 'funFact' }, { kind: 'checkIn' }]);
  } else if (funFactLen > 115) {
    pages.push([{ kind: 'funFact' }]);
    pages.push([{ kind: 'checkIn' }]);
  } else {
    pages.push([{ kind: 'checkIn' }]);
  }

  return pages.map((items, i) => ({
    pageNumber: i + 1,
    items,
  }));
}

/**
 * Pure geometric Apple Books conical page-curl math:
 * Given progress `p` in [0, 1] (0 = flat on right edge, 1 = completely turned off left edge),
 * returns exact coordinates in [0..100] SVG/clip-path percentage space for:
 * - The diagonal fold seam (tx, 0) -> (bx, 100)
 * - The tapered folded-back white paper flap (wider at top with a soft curved lip, narrowing toward bottom)
 * - The soft cast shadow on the revealed underlying page immediately to the right of the fold seam
 */
function computeAppleBooksCurl(p: number) {
  const t = Math.max(0, Math.min(1, p));
  // Diagonal fold seam: top leads bottom for the signature Apple Books tapered paper curl
  const tx = 100 - t * 136; // 100 -> -36
  const bx = 100 - t * 94;  // 100 -> +6

  // Tapered folded-back paper width (grows smoothly as page peels, widest near top, tapering down)
  const peelTop = Math.max(0, 100 - tx);
  const peelBot = Math.max(0, 100 - bx);
  const flapTopW = Math.min(34, peelTop * 0.48);
  const flapBotW = Math.min(11, peelBot * 0.24);

  // Outer curled left edge of the folded-back paper flap
  const outerTopX = tx - flapTopW;
  const outerTopY = Math.min(7.5, flapTopW * 0.22); // top corner dips naturally due to diagonal fold
  const outerBotX = bx - flapBotW;

  // Curved top lip control point where paper arches softly over
  const archCtrlX = tx - flapTopW * 0.32;
  const archCtrlY = -outerTopY * 0.35;

  // Soft cast shadow band on the newly revealed page just to the right of the fold seam
  const shadowSpan = Math.min(13, 3 + Math.sin(t * Math.PI) * 11);

  // Fade out smoothly at the very start/end so there's zero pop
  const edgeFade =
    t < 0.04 ? t / 0.04 : t > 0.92 ? (1 - t) / 0.08 : 1;

  // Unit normal pointing perpendicular to the diagonal fold seam (to the right)
  const dxFold = bx - tx;
  const dyFold = 100;
  const lenFold = Math.hypot(dxFold, dyFold) || 100;
  const nx = dyFold / lenFold;
  const ny = -dxFold / lenFold;
  const midX = (tx + bx) / 2;
  const midY = 50;
  const midFlapW = (flapTopW + flapBotW) / 2;

  return {
    tx,
    bx,
    outerTopX,
    outerTopY,
    outerBotX,
    archCtrlX,
    archCtrlY,
    shadowSpan,
    midX,
    midY,
    shadowEndX: midX + nx * shadowSpan,
    shadowEndY: midY + ny * shadowSpan,
    flapGradStartX: midX - nx * Math.max(4, midFlapW),
    flapGradStartY: midY - ny * Math.max(4, midFlapW),
    edgeFade: Math.max(0, Math.min(1, edgeFade)),
  };
}

interface ActiveTurn {
  /** Page index sitting on the TOP (being peeled away on next, or peeled back in on prev) */
  topIdx: number;
  /** Page index sitting UNDERNEATH (revealed to the right of the fold seam) */
  bottomIdx: number;
  /** 0 = topIdx fully visible, 1 = bottomIdx fully visible */
  progress: number;
  /** Target index once the turn completes */
  targetIdx: number;
}

export function ReaderPage({
  article,
  settings,
  isCompleted,
  onTogglePinyin,
  onChangeFontSize,
  onComplete,
  onBack,
}: ReaderPageProps) {
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  const detectLandscape = () => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > window.innerHeight && window.innerWidth >= 768;
  };
  const [isLandscapeAuto, setIsLandscapeAuto] = useState<boolean>(detectLandscape);
  const [manualLayout, setManualLayout] = useState<'auto' | 'single' | 'spread'>('auto');

  useEffect(() => {
    const update = () => setIsLandscapeAuto(detectLandscape());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  const isSpread =
    manualLayout === 'spread'
      ? true
      : manualLayout === 'single'
      ? false
      : isLandscapeAuto;

  const pages = useMemo(() => paginateArticle(article), [article]);
  const totalPages = pages.length;

  const [pageIdx, setPageIdx] = useState(0);
  const [activeTurn, setActiveTurn] = useState<ActiveTurn | null>(null);

  const rafRef = useRef<number | null>(null);
  const leftScrollRef = useRef<HTMLDivElement | null>(null);
  const rightScrollRef = useRef<HTMLDivElement | null>(null);

  const stopAnim = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopAnim(), [stopAnim]);

  useEffect(() => {
    stopAnim();
    setPageIdx(0);
    setActiveTurn(null);
    setJustCheckedIn(false);
  }, [article.id, stopAnim]);

  useEffect(() => {
    stopAnim();
    setActiveTurn(null);
    if (isSpread) {
      setPageIdx((prev) => Math.min(Math.floor(prev / 2) * 2, Math.max(0, totalPages - 1)));
    } else {
      setPageIdx((prev) => Math.min(prev, Math.max(0, totalPages - 1)));
    }
  }, [isSpread, totalPages, stopAnim]);

  const step = isSpread ? 2 : 1;
  const maxStartIdx = isSpread
    ? Math.floor(Math.max(0, totalPages - 1) / 2) * 2
    : Math.max(0, totalPages - 1);

  const canPrev = pageIdx > 0;
  const canNext = pageIdx < maxStartIdx;

  // Smooth 60fps Apple Books curl animation from `startP` to `endP`
  const animateCurl = useCallback(
    (
      topIdx: number,
      bottomIdx: number,
      startP: number,
      endP: number,
      finalPageIdx: number,
      durationMs = 420
    ) => {
      stopAnim();
      const startTime = performance.now();

      const tick = (now: number) => {
        const raw = Math.min(1, (now - startTime) / durationMs);
        // Smooth Apple cubic ease-out
        const eased = 1 - Math.pow(1 - raw, 3);
        const curP = startP + (endP - startP) * eased;

        if (raw < 1) {
          setActiveTurn({ topIdx, bottomIdx, progress: curP, targetIdx: finalPageIdx });
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          setPageIdx(finalPageIdx);
          setActiveTurn(null);
          leftScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
          rightScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        }
      };

      setActiveTurn({ topIdx, bottomIdx, progress: startP, targetIdx: finalPageIdx });
      rafRef.current = requestAnimationFrame(tick);
    },
    [stopAnim]
  );

  const turnToIndex = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(0, Math.min(maxStartIdx, targetIdx));
      if (clamped === pageIdx) return;
      if (clamped > pageIdx) {
        // Next: peel current page (top) away from 0 -> 1 revealing target (bottom)
        animateCurl(pageIdx, clamped, 0.01, 1, clamped, 430);
      } else {
        // Prev: unroll target page (top) back across current page (bottom) from 0.99 -> 0
        animateCurl(clamped, pageIdx, 0.99, 0, clamped, 430);
      }
    },
    [animateCurl, maxStartIdx, pageIdx]
  );

  const handleNext = useCallback(() => {
    if (!canNext) return;
    turnToIndex(pageIdx + step);
  }, [canNext, pageIdx, step, turnToIndex]);

  const handlePrev = useCallback(() => {
    if (!canPrev) return;
    turnToIndex(pageIdx - step);
  }, [canPrev, pageIdx, step, turnToIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev]);

  // Tactile iPhone/iPad finger-tracking swipe gesture
  const swipeRef = useRef<{
    x: number;
    y: number;
    locked: 'none' | 'horiz' | 'vert';
    dir: 'next' | 'prev' | null;
    progress: number;
    ignore: boolean;
  } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    const ignore = Boolean(target?.closest('canvas, input[type="range"], button'));
    if (ignore) return;
    stopAnim();
    swipeRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: 'none',
      dir: null,
      progress: 0,
      ignore: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const st = swipeRef.current;
    if (!st || st.ignore || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - st.x;
    const dy = e.touches[0].clientY - st.y;

    if (st.locked === 'none') {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        st.locked = 'horiz';
      } else if (Math.abs(dy) > 10) {
        st.locked = 'vert';
        return;
      } else {
        return;
      }
    }
    if (st.locked !== 'horiz') return;

    const w = window.innerWidth || 400;
    if (dx < 0 && canNext) {
      const p = Math.max(0.01, Math.min(0.96, Math.abs(dx) / (w * 0.72)));
      st.dir = 'next';
      st.progress = p;
      setActiveTurn({
        topIdx: pageIdx,
        bottomIdx: pageIdx + step,
        progress: p,
        targetIdx: pageIdx + step,
      });
    } else if (dx > 0 && canPrev) {
      const p = Math.max(0.04, Math.min(0.99, 1 - dx / (w * 0.72)));
      st.dir = 'prev';
      st.progress = p;
      setActiveTurn({
        topIdx: pageIdx - step,
        bottomIdx: pageIdx,
        progress: p,
        targetIdx: pageIdx - step,
      });
    }
  };

  const handleTouchEnd = () => {
    const st = swipeRef.current;
    swipeRef.current = null;
    if (!st || st.ignore || st.locked !== 'horiz' || !st.dir) return;

    if (st.dir === 'next') {
      if (st.progress > 0.16) {
        animateCurl(pageIdx, pageIdx + step, st.progress, 1, pageIdx + step, 300);
      } else {
        // Snap gently back
        animateCurl(pageIdx, pageIdx + step, st.progress, 0, pageIdx, 200);
      }
    } else {
      if (st.progress < 0.84) {
        animateCurl(pageIdx - step, pageIdx, st.progress, 0, pageIdx - step, 300);
      } else {
        animateCurl(pageIdx - step, pageIdx, st.progress, 1, pageIdx, 200);
      }
    }
  };

  const bodyClass = settings.showPinyin
    ? BODY_TEXT_CLASSES[settings.fontSize].withPinyin
    : BODY_TEXT_CLASSES[settings.fontSize].noPinyin;

  const handleCheckIn = () => {
    onComplete();
    setJustCheckedIn(true);
  };

  const renderPageItems = (page: BookPage) => (
    <div className="space-y-4 pb-6">
      {page.items.map((item, idx) => {
        if (item.kind === 'title') {
          return (
            <div key="title-header" className="pb-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-stone-500">
                <span className="rounded-full bg-amber-100/80 px-2.5 py-0.5 font-semibold text-amber-900">
                  第 {article.day} 篇
                </span>
                <span>
                  {article.badge.icon} {article.categoryName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />约 {article.estimatedMinutes} 分钟
                </span>
              </div>

              <h1
                className={`mt-4 font-extrabold text-[#2C2A25] ${
                  settings.showPinyin
                    ? 'text-2xl sm:text-[28px] leading-[2.4]'
                    : 'text-2xl sm:text-[28px] leading-snug'
                }`}
              >
                <PinyinText
                  tokens={article.title.tokens}
                  showPinyin={settings.showPinyin}
                  rtClassName="title-sound"
                />
              </h1>

              <p
                className={`mt-2.5 text-stone-500 ${
                  settings.showPinyin
                    ? 'text-base sm:text-lg leading-[2.45]'
                    : 'text-base sm:text-lg leading-relaxed'
                }`}
              >
                <PinyinText
                  tokens={article.subtitle.tokens}
                  showPinyin={settings.showPinyin}
                />
              </p>
            </div>
          );
        }

        if (item.kind === 'block') {
          const block = item.block;
          if (block.type === 'media') {
            return (
              <div key={block.id} className="-my-2">
                <MediaCard block={block} showPinyin={settings.showPinyin} />
              </div>
            );
          }

          if (block.type === 'subheading') {
            return (
              <h2
                key={block.id}
                className={`pt-2 flex items-start gap-2.5 font-bold text-[#2C2A25] ${
                  settings.showPinyin
                    ? 'text-xl sm:text-[22px] leading-[2.45]'
                    : 'text-xl sm:text-[22px] leading-snug'
                }`}
              >
                <span className="mt-2.5 h-5 w-1 shrink-0 rounded-full bg-amber-400" />
                <PinyinText tokens={block.tokens} showPinyin={settings.showPinyin} />
              </h2>
            );
          }

          return (
            <p key={block.id} className={`py-1.5 text-[#2C2A25] ${bodyClass}`}>
              <PinyinText tokens={block.tokens} showPinyin={settings.showPinyin} />
            </p>
          );
        }

        if (item.kind === 'funFact') {
          return (
            <section
              key={`funfact-${idx}`}
              className="rounded-3xl bg-[#F2F8FD] p-5 sm:p-6 ring-1 ring-sky-200/60"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500 text-white">
                  <Lightbulb className="h-4 w-4" />
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-sky-950">
                  你知道吗？冷知识小卡片
                </h3>
              </div>

              <p className={`mt-3 text-sky-950/90 ${bodyClass}`}>
                <PinyinText
                  tokens={article.funFact.tokens}
                  showPinyin={settings.showPinyin}
                />
              </p>
            </section>
          );
        }

        return (
          <section
            key={`checkin-${idx}`}
            className="rounded-3xl bg-[#FAF4E8] p-6 text-center ring-1 ring-amber-200/70"
          >
            {isCompleted ? (
              <div className={justCheckedIn ? 'animate-pop-in' : ''}>
                <div className="mx-auto flex h-18 w-18 items-center justify-center rounded-full bg-amber-100 text-4xl ring-4 ring-amber-200/70">
                  {article.badge.icon}
                </div>
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3.5 py-1 text-xs sm:text-sm font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>今日阅读打卡成功！</span>
                </div>
                <h4 className="mt-2 text-lg sm:text-xl font-extrabold text-[#2C2A25]">
                  已点亮「{article.badge.name}」徽章
                </h4>
                <button
                  type="button"
                  onClick={onBack}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#2C2A25] px-6 py-2.5 text-sm sm:text-base font-bold text-white transition hover:bg-stone-800 active:scale-95 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>返回书店挑下一本</span>
                </button>
              </div>
            ) : (
              <div>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-4xl grayscale-[0.35] ring-1 ring-amber-200">
                  {article.badge.icon}
                </div>
                <h4 className="mt-3 text-base sm:text-lg font-extrabold text-[#2C2A25]">
                  读完啦？点亮今天的专属徽章吧！
                </h4>
                <p className="mt-1 text-xs sm:text-sm text-stone-500">
                  打卡即可获得「{article.badge.name}」徽章
                </p>
                <button
                  type="button"
                  onClick={handleCheckIn}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-7 py-3.5 text-base font-extrabold text-white shadow-sm transition hover:from-amber-600 hover:to-orange-600 active:scale-95 cursor-pointer"
                >
                  <Sparkles className="h-5 w-5" />
                  <span>今日阅读打卡</span>
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );

  const renderBookSurface = (startIdx: number, attachRefs: boolean) => {
    const lPage = pages[startIdx] ?? pages[0];
    const rPage = isSpread ? pages[startIdx + 1] ?? null : null;

    if (isSpread) {
      return (
        <div className="apple-books-paper relative grid h-full w-full grid-cols-2">
          <div className="relative flex h-full min-h-0 flex-col">
            <div className="shrink-0 px-8 pt-3.5 pb-1 text-center text-[12px] font-medium tracking-wide text-stone-400 truncate">
              {article.title.text}
            </div>

            <div
              ref={attachRefs ? leftScrollRef : undefined}
              className="flex-1 min-h-0 overflow-y-auto px-8 py-3 lg:px-12 lg:py-4"
            >
              {renderPageItems(lPage)}
            </div>

            <div className="shrink-0 pb-3 pt-1.5 text-center text-[12px] font-medium text-stone-400 select-none">
              {lPage.pageNumber}
            </div>
          </div>

          <div className="relative flex h-full min-h-0 flex-col">
            <div className="shrink-0 px-8 pt-3.5 pb-1 text-center text-[12px] font-medium tracking-wide text-stone-400 truncate">
              {rPage ? article.categoryName : ''}
            </div>

            {rPage ? (
              <>
                <div
                  ref={attachRefs ? rightScrollRef : undefined}
                  className="flex-1 min-h-0 overflow-y-auto px-8 py-3 lg:px-12 lg:py-4"
                >
                  {renderPageItems(rPage)}
                </div>

                <div className="shrink-0 pb-3 pt-1.5 text-center text-[12px] font-medium text-stone-400 select-none">
                  {rPage.pageNumber}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
                <div className="text-4xl opacity-80">{article.badge.icon}</div>
                <div className="mt-3 text-xs font-semibold tracking-widest text-stone-400">
                  — 全文完 —
                </div>
              </div>
            )}
          </div>

          <div
            aria-hidden="true"
            className="apple-books-gutter pointer-events-none absolute inset-y-0 left-1/2 w-8 -translate-x-1/2"
          />
        </div>
      );
    }

    return (
      <div className="apple-books-paper flex h-full w-full min-h-0 flex-col">
        <div className="shrink-0 px-6 pt-3 pb-1 text-center text-[12px] font-medium tracking-wide text-stone-400 truncate">
          {article.title.text}
        </div>

        <div
          ref={attachRefs ? leftScrollRef : undefined}
          className="mx-auto w-full max-w-[720px] flex-1 min-h-0 overflow-y-auto px-5 py-2 sm:px-10 sm:py-3"
        >
          {renderPageItems(lPage)}
        </div>

        <div className="shrink-0 pb-3 pt-1.5 text-center text-[12px] font-medium text-stone-400 select-none">
          {lPage.pageNumber}
        </div>
      </div>
    );
  };

  const curlGeom = activeTurn ? computeAppleBooksCurl(activeTurn.progress) : null;

  const totalStops = isSpread ? Math.ceil(totalPages / 2) : totalPages;
  const currentStop = isSpread ? Math.floor(pageIdx / 2) : pageIdx;
  const percentRead = Math.round(((currentStop + 1) / Math.max(1, totalStops)) * 100);

  return (
    <div className="apple-books-paper flex h-[100dvh] flex-col overflow-hidden">
      {/* ============================================================
          MINIMALIST APPLE BOOKS TOP BAR
         ============================================================ */}
      <header className="z-30 shrink-0 border-b border-stone-200/70 bg-[#FCF9F2]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm font-semibold text-stone-600 transition hover:bg-stone-200/50 hover:text-stone-900 active:scale-95 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>书店</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setManualLayout((prev) =>
                  prev === 'auto'
                    ? isLandscapeAuto
                      ? 'single'
                      : 'spread'
                    : prev === 'spread'
                    ? 'single'
                    : 'spread'
                )
              }
              title={isSpread ? '切换为单页' : '切换为双页'}
              className="hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-stone-500 transition hover:bg-stone-200/50 hover:text-stone-800 cursor-pointer"
            >
              {isSpread ? (
                <>
                  <Columns2 className="h-4 w-4" />
                  <span>双页</span>
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4" />
                  <span>单页</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onTogglePinyin}
              aria-pressed={settings.showPinyin}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs sm:text-sm font-bold transition active:scale-95 cursor-pointer ${
                settings.showPinyin
                  ? 'bg-amber-500 text-white'
                  : 'bg-stone-200/60 text-stone-600 hover:bg-stone-200'
              }`}
            >
              <span>拼</span>
              <span className="text-[11px]">{settings.showPinyin ? '开' : '关'}</span>
            </button>

            <div
              className="inline-flex items-center rounded-full bg-stone-200/60 p-0.5"
              role="group"
              aria-label="字号调节"
            >
              {FONT_SIZE_OPTIONS.map((opt) => {
                const active = settings.fontSize === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onChangeFontSize(opt.key)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* ============================================================
          FULL-BLEED READING CANVAS + TRUE GEOMETRIC APPLE BOOKS CURL
         ============================================================ */}
      <main
        className="relative flex-1 min-h-0 w-full overflow-hidden"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Layer 1 (Bottom): Revealed Next Page during turn, or Active Page at rest */}
        <div className="absolute inset-0">
          {activeTurn
            ? renderBookSurface(activeTurn.bottomIdx, false)
            : renderBookSurface(pageIdx, true)}
        </div>

        {/* Layer 2 (Middle) & Layer 3 (Top): Clipped Outgoing Page + Tapered Folded Paper Flap */}
        {activeTurn && curlGeom && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
            {/* Clipped Outgoing Page — sits flush to the LEFT of the diagonal fold seam */}
            <div
              className="absolute inset-0"
              style={{
                clipPath: `polygon(-60% 0%, ${curlGeom.tx}% 0%, ${curlGeom.bx}% 100%, -60% 100%)`,
              }}
            >
              {renderBookSurface(activeTurn.topIdx, false)}
            </div>

            {/* Precision SVG Folded Paper Flap + Dual Realistic Paper Shadows */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full"
              style={{ opacity: curlGeom.edgeFade }}
            >
              <defs>
                {/* Soft cast shadow perpendicular to the diagonal fold seam */}
                <linearGradient
                  id="curl-under-shadow"
                  gradientUnits="userSpaceOnUse"
                  x1={curlGeom.midX}
                  y1={curlGeom.midY}
                  x2={curlGeom.shadowEndX}
                  y2={curlGeom.shadowEndY}
                >
                  <stop offset="0%" stopColor="#1F1810" stopOpacity="0.18" />
                  <stop offset="35%" stopColor="#1F1810" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#1F1810" stopOpacity="0" />
                </linearGradient>

                {/* Silky curved paper backside lighting perpendicular to the diagonal crease */}
                <linearGradient
                  id="curl-flap-paper"
                  gradientUnits="userSpaceOnUse"
                  x1={curlGeom.flapGradStartX}
                  y1={curlGeom.flapGradStartY}
                  x2={curlGeom.midX}
                  y2={curlGeom.midY}
                >
                  <stop offset="0%" stopColor="#EFECE5" />
                  <stop offset="18%" stopColor="#FAF8F3" />
                  <stop offset="68%" stopColor="#FFFFFF" />
                  <stop offset="90%" stopColor="#F5F1E8" />
                  <stop offset="98%" stopColor="#DFD9CC" />
                  <stop offset="100%" stopColor="#C9C1B2" />
                </linearGradient>

                {/* Soft drop shadow cast by the curled flap's left outer edge onto the outgoing page */}
                <filter id="curl-flap-drop" x="-40%" y="-15%" width="180%" height="130%">
                  <feDropShadow dx="-1.8" dy="0.8" stdDeviation="2.1" floodColor="#1D160E" floodOpacity="0.22" />
                </filter>
              </defs>

              {/* Shadow cast right onto the newly revealed page */}
              <polygon
                points={`${curlGeom.tx},0 ${curlGeom.tx + curlGeom.shadowSpan},0 ${curlGeom.bx + curlGeom.shadowSpan},100 ${curlGeom.bx},100`}
                fill="url(#curl-under-shadow)"
              />

              {/* Folded-back tapered paper flap with soft curved top lip (exact Apple Books silhouette!) */}
              <path
                d={`M ${curlGeom.tx} 0 Q ${curlGeom.archCtrlX} ${curlGeom.archCtrlY} ${curlGeom.outerTopX} ${curlGeom.outerTopY} L ${curlGeom.outerBotX} 102 L ${curlGeom.bx} 102 Z`}
                fill="url(#curl-flap-paper)"
                filter="url(#curl-flap-drop)"
              />
            </svg>
          </div>
        )}

        {/* Subtle Left / Right Edge Click Zones for Effortless Turning on Desktop & iPad */}
        {canPrev && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label="上一页"
            className="group absolute inset-y-0 left-0 z-10 hidden sm:flex w-12 items-center justify-start pl-2 text-stone-300 transition hover:text-stone-600 cursor-pointer"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/0 transition group-hover:bg-stone-200/50">
              <ChevronLeft className="h-6 w-6" />
            </span>
          </button>
        )}

        {canNext && (
          <button
            type="button"
            onClick={handleNext}
            aria-label="下一页"
            className="group absolute inset-y-0 right-0 z-10 hidden sm:flex w-12 items-center justify-end pr-2 text-stone-300 transition hover:text-stone-600 cursor-pointer"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/0 transition group-hover:bg-stone-200/50">
              <ChevronRight className="h-6 w-6" />
            </span>
          </button>
        )}
      </main>

      {/* ============================================================
          APPLE BOOKS MINIMAL BOTTOM SCRUBBER & PAGE INDICATOR
         ============================================================ */}
      <footer className="z-20 shrink-0 border-t border-stone-200/60 bg-[#FCF9F2]/95 px-4 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button
            type="button"
            onClick={handlePrev}
            disabled={!canPrev}
            aria-label="上一页"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition cursor-pointer ${
              canPrev
                ? 'text-stone-600 hover:bg-stone-200/60 active:scale-90'
                : 'text-stone-300 cursor-not-allowed'
            }`}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex flex-1 flex-col items-center gap-1">
            <input
              type="range"
              min={0}
              max={Math.max(0, totalStops - 1)}
              step={1}
              value={currentStop}
              aria-label="翻页进度条"
              onChange={(e) => {
                const nextStop = Number(e.target.value);
                const targetIdx = isSpread ? nextStop * 2 : nextStop;
                turnToIndex(targetIdx);
              }}
              className="h-1 w-full cursor-pointer appearance-none rounded-full bg-stone-300/80 accent-stone-600"
            />
            <div className="text-[11px] font-medium text-stone-400 select-none">
              第 {isSpread && pages[pageIdx + 1] ? `${pageIdx + 1}–${pageIdx + 2}` : pageIdx + 1} 页，共 {totalPages} 页 · {percentRead}%
            </div>
          </div>

          <button
            type="button"
            onClick={handleNext}
            disabled={!canNext}
            aria-label="下一页"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition cursor-pointer ${
              canNext
                ? 'text-stone-600 hover:bg-stone-200/60 active:scale-90'
                : 'text-stone-300 cursor-not-allowed'
            }`}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </footer>

      {/* Floating Gemini Live Voice Tutor */}
      <div className="[&>button]:bottom-16 [&>button]:sm:bottom-18">
        <ReadingTutor article={article} />
      </div>
    </div>
  );
}
