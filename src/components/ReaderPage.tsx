import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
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
    withPinyin: 'text-[24px] sm:text-[25px] leading-[2.75] tracking-[0.04em]',
    noPinyin: 'text-[24px] sm:text-[25px] leading-[2.0] tracking-[0.04em]',
  },
  xl: {
    withPinyin: 'text-[28px] sm:text-[29px] leading-[2.8] tracking-[0.05em]',
    noPinyin: 'text-[28px] sm:text-[29px] leading-[2.05] tracking-[0.05em]',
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

/**
 * Semantic picture-book pagination:
 * - Page 1: Story Title + Subtitle + opening illustration (if blocks[0] is media)
 * - Middle pages: Balanced editorial pages keeping subheadings glued to their paragraph,
 *   never splitting a 16:9 illustration or a line of pinyin in half!
 * - Final page: Fun Fact card + Check-in Badge celebration (or split into 2 pages if funFact is long)
 */
function paginateArticle(article: ArticleData): BookPage[] {
  const pages: BookPageItem[][] = [];
  const blocks = article.blocks;
  let idx = 0;

  // Page 1: Opening Title Page (Title + Subtitle + first media if present right at top)
  const firstPage: BookPageItem[] = [{ kind: 'title' }];
  if (idx < blocks.length && blocks[idx].type === 'media') {
    firstPage.push({ kind: 'block', block: blocks[idx] });
    idx++;
  }
  pages.push(firstPage);

  // Group remaining article blocks into well-proportioned picture-book pages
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

    // Keep a subheading together with the block immediately following it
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
      // At most 1 illustration/video per page; if current page already has substantial text or media, start a new page
      if (curItems.length > 0 && (curHasMedia || curChars > 130)) {
        flushPage();
      }
      curItems.push({ kind: 'block', block: b });
      curHasMedia = true;
      idx++;
      continue;
    }

    // Standalone paragraph (or trailing subheading)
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

  // Closing pages: Fun Fact + Check-in Badge Celebration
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

  // Automatic Portrait (1 page) / Landscape (2 pages) orientation detection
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

  // Current 0-based index of the left/single visible page
  const [pageIdx, setPageIdx] = useState(0);
  const [flipAnim, setFlipAnim] = useState<{ dir: 'next' | 'prev'; id: number } | null>(null);
  const flipTimerRef = useRef<number | null>(null);

  // Refs to scroll each page paper back to top upon page turn
  const leftScrollRef = useRef<HTMLDivElement | null>(null);
  const rightScrollRef = useRef<HTMLDivElement | null>(null);

  // Reset to page 1 when switching articles
  useEffect(() => {
    setPageIdx(0);
    setJustCheckedIn(false);
    setFlipAnim(null);
  }, [article.id]);

  // Keep pageIdx aligned to even left-page index when entering 2-page spread mode
  useEffect(() => {
    if (isSpread) {
      setPageIdx((prev) => Math.min(Math.floor(prev / 2) * 2, Math.max(0, totalPages - 1)));
    } else {
      setPageIdx((prev) => Math.min(prev, Math.max(0, totalPages - 1)));
    }
  }, [isSpread, totalPages]);

  const step = isSpread ? 2 : 1;
  const maxStartIdx = isSpread
    ? Math.floor(Math.max(0, totalPages - 1) / 2) * 2
    : Math.max(0, totalPages - 1);

  const canPrev = pageIdx > 0;
  const canNext = pageIdx < maxStartIdx;

  const triggerFlip = useCallback(
    (dir: 'next' | 'prev', targetIdx: number) => {
      const clamped = Math.max(0, Math.min(maxStartIdx, targetIdx));
      if (clamped === pageIdx) return;

      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
      setFlipAnim({ dir, id: Date.now() });
      setPageIdx(clamped);

      leftScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      rightScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });

      flipTimerRef.current = window.setTimeout(() => {
        setFlipAnim(null);
      }, 480);
    },
    [maxStartIdx, pageIdx]
  );

  const handleNext = useCallback(() => {
    if (!canNext) return;
    triggerFlip('next', pageIdx + step);
  }, [canNext, pageIdx, step, triggerFlip]);

  const handlePrev = useCallback(() => {
    if (!canPrev) return;
    triggerFlip('prev', pageIdx - step);
  }, [canPrev, pageIdx, step, triggerFlip]);

  // Keyboard arrow navigation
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

  // Touch swipe gesture to turn pages (ignores drags inside 3D interactive widgets!)
  const swipeStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    const insideInteractive3D = Boolean(target?.closest('canvas, input[type="range"]'));
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      ignore: insideInteractive3D,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.ignore || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      if (dx < 0) {
        handleNext();
      } else {
        handlePrev();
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

  // Render a single BookPage's content cleanly
  const renderPageItems = (page: BookPage) => {
    return (
      <div className="space-y-4">
        {page.items.map((item, idx) => {
          if (item.kind === 'title') {
            return (
              <div key="title-header" className="pb-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
                    第 {article.day} 篇
                  </span>
                  <span className="rounded-full bg-sky-100/80 px-3 py-1 text-sky-800">
                    {article.badge.icon} {article.categoryName}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-stone-600">
                    <Clock className="h-3.5 w-3.5" />
                    约 {article.estimatedMinutes} 分钟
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
                  className={`mt-2.5 text-stone-600 ${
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

                <div className="mt-4 h-px bg-gradient-to-r from-amber-200 via-amber-100 to-transparent" />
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
                  className={`pt-1 flex items-start gap-2.5 font-bold text-amber-950 ${
                    settings.showPinyin
                      ? 'text-xl sm:text-[22px] leading-[2.45]'
                      : 'text-xl sm:text-[22px] leading-snug'
                  }`}
                >
                  <span className="mt-2.5 h-5 w-1.5 shrink-0 rounded-full bg-amber-400" />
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
                className="rounded-3xl bg-gradient-to-br from-[#EFF9FF] to-[#E6F4FE] p-5 sm:p-6 shadow-xs ring-1 ring-sky-200/80"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-sky-500 text-white shadow-xs">
                    <Lightbulb className="h-5 w-5" />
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

          // Check-in & Badge Celebration Card
          return (
            <section
              key={`checkin-${idx}`}
              className="rounded-3xl bg-[#FFF9ED] p-5 sm:p-6 text-center ring-1 ring-amber-200/80"
            >
              {isCompleted ? (
                <div className={justCheckedIn ? 'animate-pop-in' : ''}>
                  <div className="mx-auto flex h-18 w-18 items-center justify-center rounded-full bg-amber-100 text-4xl shadow-inner ring-4 ring-amber-300/60">
                    {article.badge.icon}
                  </div>
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3.5 py-1 text-xs sm:text-sm font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>今日阅读打卡成功！</span>
                  </div>
                  <h4 className="mt-2 text-lg sm:text-xl font-extrabold text-[#2C2A25]">
                    已点亮「{article.badge.name}」徽章
                  </h4>
                  <p className="mt-1 text-xs sm:text-sm text-stone-500">
                    太棒啦！你又读完了一本奇妙绘本。
                  </p>
                  <button
                    type="button"
                    onClick={onBack}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#3B2512] px-6 py-2.5 text-sm sm:text-base font-bold text-white shadow-sm transition hover:bg-[#2A190B] active:scale-95 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>放回书架 · 挑下一本</span>
                  </button>
                </div>
              ) : (
                <div>
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-4xl grayscale-[0.35] ring-2 ring-amber-200">
                    {article.badge.icon}
                  </div>
                  <h4 className="mt-3 text-base sm:text-lg font-extrabold text-[#2C2A25]">
                    读完啦？快来点亮今天的专属徽章吧！
                  </h4>
                  <p className="mt-1 text-xs sm:text-sm text-stone-500">
                    打卡即可获得「{article.badge.name}」徽章
                  </p>
                  <button
                    type="button"
                    onClick={handleCheckIn}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-7 py-3.5 text-base font-extrabold text-white shadow-md transition hover:from-amber-600 hover:to-orange-600 active:scale-95 cursor-pointer"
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
  };

  const leftPage = pages[pageIdx] ?? pages[0];
  const rightPage = isSpread ? pages[pageIdx + 1] ?? null : null;

  const pageRangeLabel = isSpread
    ? rightPage
      ? `第 ${leftPage.pageNumber}–${rightPage.pageNumber} 页 / 共 ${totalPages} 页`
      : `第 ${leftPage.pageNumber} 页 / 共 ${totalPages} 页`
    : `第 ${leftPage.pageNumber} 页 / 共 ${totalPages} 页`;

  // Total navigable spreads (for bottom page indicator dots)
  const totalStops = isSpread ? Math.ceil(totalPages / 2) : totalPages;
  const currentStop = isSpread ? Math.floor(pageIdx / 2) : pageIdx;

  return (
    <div className="ebook-desk-bg flex h-[100dvh] flex-col overflow-hidden">
      {/* ============================================================
          TOP EYE-CARE READER TOOLBAR
         ============================================================ */}
      <header className="z-30 shrink-0 border-b border-amber-900/10 bg-[#FAF3E6]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF9] px-3.5 py-1.5 text-xs sm:text-sm font-bold text-[#4A2E17] shadow-xs ring-1 ring-amber-900/15 transition hover:bg-amber-50 active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>返回书店</span>
            </button>

            <span className="hidden md:inline-flex items-center gap-1.5 truncate text-xs font-bold text-[#7A5D43]">
              <BookOpen className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              <span className="truncate max-w-[300px]">{article.title.text}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Single / Spread Quick Override on Wider Screens (auto follows portrait/landscape by default) */}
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
              title={isSpread ? '当前双页模式，点击切换单页' : '当前单页模式，点击切换双页'}
              className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#FFFDF9] px-3 py-1.5 text-xs font-bold text-[#5C3D24] ring-1 ring-amber-900/15 transition hover:bg-amber-50 cursor-pointer"
            >
              {isSpread ? (
                <>
                  <Columns2 className="h-3.5 w-3.5 text-amber-600" />
                  <span>双页</span>
                </>
              ) : (
                <>
                  <FileText className="h-3.5 w-3.5 text-amber-600" />
                  <span>单页</span>
                </>
              )}
            </button>

            {/* Pinyin Toggle */}
            <button
              type="button"
              onClick={onTogglePinyin}
              aria-pressed={settings.showPinyin}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs sm:text-sm font-bold transition active:scale-95 cursor-pointer ${
                settings.showPinyin
                  ? 'bg-amber-500 text-white shadow-xs hover:bg-amber-600'
                  : 'bg-[#FFFDF9] text-stone-600 ring-1 ring-stone-200 hover:bg-amber-50'
              }`}
            >
              <span>拼</span>
              <span className="text-[11px]">{settings.showPinyin ? '开' : '关'}</span>
            </button>

            {/* Font Size Toggle */}
            <div
              className="inline-flex items-center rounded-full bg-[#FFFDF9] p-0.5 ring-1 ring-stone-200"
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
                        ? 'bg-[#3B2512] text-white'
                        : 'text-stone-600 hover:text-stone-900'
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
          MAIN 3D OPEN E-BOOK STAGE (1-Page Portrait / 2-Page Landscape)
         ============================================================ */}
      <main
        className="ebook-stage relative flex flex-1 min-h-0 items-center justify-center px-2 py-2.5 sm:px-5 sm:py-4"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Side Floating Left Turn Button (Desktop & iPad Landscape) */}
        <button
          type="button"
          onClick={handlePrev}
          disabled={!canPrev}
          aria-label="上一页"
          className={`hidden md:flex mr-3 h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFFDF8]/90 text-[#4A2E17] shadow-md ring-1 ring-amber-900/15 transition cursor-pointer ${
            canPrev
              ? 'hover:bg-white hover:scale-105 active:scale-95'
              : 'opacity-30 cursor-not-allowed'
          }`}
        >
          <ChevronLeft className="h-6 w-6" />
        </button>

        {/* Physical Hardcover E-Book Frame */}
        <div
          className={`ebook-shell relative flex h-full w-full overflow-hidden rounded-[22px] sm:rounded-[26px] p-1.5 sm:p-2.5 ${
            isSpread ? 'max-w-[1220px]' : 'max-w-[720px]'
          }`}
        >
          {isSpread ? (
            /* ------------ LANDSCAPE TWO-PAGE BOOK SPREAD ------------ */
            <div className="relative grid h-full w-full grid-cols-2 overflow-hidden rounded-[16px] sm:rounded-[18px]">
              {/* LEFT PAGE */}
              <div
                key={`L-${leftPage.pageNumber}-${flipAnim?.id ?? 0}`}
                className="ebook-page-paper ebook-left-gutter animate-page-reveal relative flex h-full min-h-0 flex-col border-r border-amber-900/12"
              >
                {/* Running Header */}
                <div className="flex shrink-0 items-center justify-between px-6 pt-3.5 pb-1 text-[11px] font-semibold text-stone-400">
                  <span className="truncate max-w-[75%]">{article.categoryName}</span>
                  <span>第 {article.day} 篇</span>
                </div>

                {/* Page Content */}
                <div
                  ref={leftScrollRef}
                  className="flex-1 min-h-0 overflow-y-auto px-6 py-2 sm:px-8 sm:py-3"
                >
                  {renderPageItems(leftPage)}
                </div>

                {/* Bottom-Left Page Number */}
                <div className="flex shrink-0 items-center justify-between px-6 pb-3 pt-1.5 text-xs font-bold text-[#9A7F63]">
                  <span className="font-serif tracking-widest">— {leftPage.pageNumber} —</span>
                  <span className="text-[10px] font-medium text-stone-400">
                    Kid&apos;s Daily Reading
                  </span>
                </div>
              </div>

              {/* RIGHT PAGE (or Charming Book Endpaper if odd total pages) */}
              <div
                key={`R-${rightPage?.pageNumber ?? 'end'}-${flipAnim?.id ?? 0}`}
                className="ebook-page-paper ebook-right-gutter animate-page-reveal relative flex h-full min-h-0 flex-col"
              >
                {rightPage ? (
                  <>
                    <div className="flex shrink-0 items-center justify-between px-6 pt-3.5 pb-1 text-[11px] font-semibold text-stone-400">
                      <span className="truncate max-w-[85%]">{article.title.text}</span>
                      <span>{article.badge.icon}</span>
                    </div>

                    <div
                      ref={rightScrollRef}
                      className="flex-1 min-h-0 overflow-y-auto px-6 py-2 sm:px-8 sm:py-3"
                    >
                      {renderPageItems(rightPage)}
                    </div>

                    {/* Bottom-Right Page Number */}
                    <div className="flex shrink-0 items-center justify-between px-6 pb-3 pt-1.5 text-xs font-bold text-[#9A7F63]">
                      <span className="text-[10px] font-medium text-stone-400">
                        {article.badge.name}
                      </span>
                      <span className="font-serif tracking-widest">— {rightPage.pageNumber} —</span>
                    </div>
                  </>
                ) : (
                  /* Decorative Book Endpaper (藏书票封底页) when total pages is odd */
                  <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                    <div className="rounded-3xl border-2 border-dashed border-amber-300/80 bg-[#FFF9EC] px-8 py-10 max-w-xs">
                      <div className="text-5xl">{article.badge.icon}</div>
                      <div className="mt-4 text-sm font-extrabold tracking-widest text-amber-800">
                        EX LIBRIS · 藏书票
                      </div>
                      <div className="mt-1.5 text-xs text-[#8A6D50]">
                        《{article.title.text}》
                      </div>
                      <div className="mt-4 text-xs font-semibold text-stone-400">
                        — 全文完 —
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Center Book Spine Fold Highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 bg-gradient-to-r from-amber-950/15 via-amber-950/28 to-amber-950/12"
              />

              {/* 3D Animated Turning Paper Leaf Overlay (Spread Mode) */}
              {flipAnim && (
                <div
                  key={`flip-spread-${flipAnim.id}`}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-0 z-20 w-1/2 bg-gradient-to-br from-[#FFFDF7] via-[#FBF2E0] to-[#F2E2C6] ${
                    flipAnim.dir === 'next'
                      ? 'left-1/2 border-l border-amber-900/15 animate-spread-flip-next'
                      : 'left-0 border-r border-amber-900/15 animate-spread-flip-prev'
                  }`}
                />
              )}
            </div>
          ) : (
            /* ------------ PORTRAIT SINGLE-PAGE BOOK VIEW ------------ */
            <div className="relative h-full w-full overflow-hidden rounded-[16px] sm:rounded-[18px]">
              <div
                key={`S-${leftPage.pageNumber}-${flipAnim?.id ?? 0}`}
                className="ebook-page-paper ebook-single-edges animate-page-reveal flex h-full min-h-0 flex-col"
              >
                {/* Running Header */}
                <div className="flex shrink-0 items-center justify-between px-5 pt-3 pb-1 text-[11px] font-semibold text-stone-400 sm:px-7">
                  <span className="truncate max-w-[75%]">{article.title.text}</span>
                  <span>{article.badge.icon}</span>
                </div>

                {/* Single Page Scrollable Body */}
                <div
                  ref={leftScrollRef}
                  className="flex-1 min-h-0 overflow-y-auto px-5 py-2 sm:px-8 sm:py-3"
                >
                  {renderPageItems(leftPage)}
                </div>

                {/* Centered Classic Page Number Footer */}
                <div className="flex shrink-0 items-center justify-center px-5 pb-3 pt-1.5 text-xs font-bold text-[#9A7F63]">
                  <span className="font-serif tracking-widest">
                    — {leftPage.pageNumber} / {totalPages} —
                  </span>
                </div>
              </div>

              {/* 3D Animated Turning Paper Leaf Overlay (Single-Page Portrait Mode) */}
              {flipAnim && (
                <div
                  key={`flip-single-${flipAnim.id}`}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[#F4E6CE] via-[#FFFDF7] to-[#F8ECDA] ${
                    flipAnim.dir === 'next'
                      ? 'animate-single-flip-next'
                      : 'animate-single-flip-prev'
                  }`}
                />
              )}
            </div>
          )}
        </div>

        {/* Side Floating Right Turn Button (Desktop & iPad Landscape) */}
        <button
          type="button"
          onClick={handleNext}
          disabled={!canNext}
          aria-label="下一页"
          className={`hidden md:flex ml-3 h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFFDF8]/90 text-[#4A2E17] shadow-md ring-1 ring-amber-900/15 transition cursor-pointer ${
            canNext
              ? 'hover:bg-white hover:scale-105 active:scale-95'
              : 'opacity-30 cursor-not-allowed'
          }`}
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </main>

      {/* ============================================================
          BOTTOM E-BOOK PAGE-TURN BAR & PROGRESS DOTS
         ============================================================ */}
      <footer className="z-20 shrink-0 border-t border-amber-900/10 bg-[#FAF3E6]/92 px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <button
            type="button"
            onClick={handlePrev}
            disabled={!canPrev}
            className={`inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              canPrev
                ? 'bg-[#FFFDF8] text-[#4A2E17] shadow-xs ring-1 ring-amber-900/15 hover:bg-amber-50 active:scale-95'
                : 'bg-stone-200/60 text-stone-400 cursor-not-allowed'
            }`}
          >
            <ChevronLeft className="h-4 w-4" />
            <span>上一页</span>
          </button>

          {/* Center Page Progress Indicator & Clickable Page Dots */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5">
              {Array.from({ length: totalStops }).map((_, i) => {
                const targetIdx = isSpread ? i * 2 : i;
                const active = i === currentStop;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`跳到第 ${targetIdx + 1} 页`}
                    onClick={() =>
                      triggerFlip(targetIdx >= pageIdx ? 'next' : 'prev', targetIdx)
                    }
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      active
                        ? 'w-6 bg-amber-500'
                        : 'w-2 bg-amber-900/20 hover:bg-amber-900/40'
                    }`}
                  />
                );
              })}
            </div>
            <div className="text-[11px] font-bold text-[#7A5D43]">{pageRangeLabel}</div>
          </div>

          <button
            type="button"
            onClick={handleNext}
            disabled={!canNext}
            className={`inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              canNext
                ? 'bg-amber-500 text-white shadow-xs hover:bg-amber-600 active:scale-95'
                : 'bg-stone-200/60 text-stone-400 cursor-not-allowed'
            }`}
          >
            <span>下一页</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </footer>

      {/* Floating Gemini Live Voice Tutor (raised slightly above bottom page bar) */}
      <div className="[&>button]:bottom-16 [&>button]:sm:bottom-18">
        <ReadingTutor article={article} />
      </div>
    </div>
  );
}
