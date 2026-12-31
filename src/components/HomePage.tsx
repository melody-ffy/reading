import { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  List,
  Shuffle,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import type { CatalogData, CatalogDay, Category } from '../types';
import { getLocalDateKey } from '../hooks/useReadingProgress';
import { ReadingTutor } from './ReadingTutor';

const Library3D = lazy(() =>
  import('./Library3D').then((m) => ({ default: m.Library3D }))
);

interface HomePageProps {
  catalog: CatalogData;
  completedDays: string[];
  checkInDates: string[];
  onSelectDay: (day: CatalogDay) => void;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export function HomePage({
  catalog,
  completedDays,
  checkInDates,
  onSelectDay,
}: HomePageProps) {
  // null = bookshop entrance panoramic view; 'table' | 'carousel' | categoryId
  const [activeShelfId, setActiveShelfId] = useState<string | null>(null);
  const [pulledBook, setPulledBook] = useState<CatalogDay | null>(null);
  const [showDirectory, setShowDirectory] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  const completedSet = useMemo(() => new Set(completedDays), [completedDays]);

  const groupedByCategory = useMemo(() => {
    return catalog.categories
      .map((cat) => ({
        category: cat,
        items: catalog.days
          .filter((d) => d.categoryId === cat.id)
          .sort((a, b) => a.day - b.day),
      }))
      .filter((g) => g.items.length > 0);
  }, [catalog.categories, catalog.days]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    catalog.categories.forEach((cat) => map.set(cat.id, cat));
    return map;
  }, [catalog.categories]);

  const activeShelfIndex = useMemo(() => {
    if (!activeShelfId) return -1;
    return groupedByCategory.findIndex((g) => g.category.id === activeShelfId);
  }, [groupedByCategory, activeShelfId]);

  const activeGroup = activeShelfIndex >= 0 ? groupedByCategory[activeShelfIndex] : null;

  const allExpanded = useMemo(
    () =>
      groupedByCategory.length > 0 &&
      groupedByCategory.every((g) => Boolean(expandedCats[g.category.id])),
    [groupedByCategory, expandedCats]
  );

  const toggleCategoryExpand = (catId: string) => {
    setExpandedCats((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedCats({});
    } else {
      const next: Record<string, boolean> = {};
      groupedByCategory.forEach((g) => {
        next[g.category.id] = true;
      });
      setExpandedCats(next);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pulledBook) {
          setPulledBook(null);
        } else if (showDirectory) {
          setShowDirectory(false);
        } else if (showCalendar) {
          setShowCalendar(false);
        } else if (activeShelfId) {
          setActiveShelfId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pulledBook, showDirectory, showCalendar, activeShelfId]);

  // Real monthly calendar state
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getLocalDateKey(today), [today]);
  const [viewYear, setViewYear] = useState(() => today.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => today.getMonth());
  const checkInSet = useMemo(() => new Set(checkInDates), [checkInDates]);

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: { day: number | null; dateKey: string | null }[] = [];
    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const m = String(viewMonth + 1).padStart(2, '0');
      const dayStr = String(d).padStart(2, '0');
      cells.push({ day: d, dateKey: `${viewYear}-${m}-${dayStr}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
  const monthCheckInCount = useMemo(
    () => checkInDates.filter((d) => d.startsWith(monthPrefix)).length,
    [checkInDates, monthPrefix]
  );

  const isViewingCurrentMonth =
    viewYear === today.getFullYear() && viewMonth === today.getMonth();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
  };

  const handleStepShelf = (delta: -1 | 1) => {
    if (groupedByCategory.length === 0) return;
    setPulledBook(null);
    const nextIdx =
      activeShelfIndex < 0
        ? 0
        : (activeShelfIndex + delta + groupedByCategory.length) % groupedByCategory.length;
    setActiveShelfId(groupedByCategory[nextIdx].category.id);
  };

  const handleRandomPullBook = () => {
    const pool = activeGroup
      ? activeGroup.items.filter((d) => d.status === 'ready')
      : catalog.days.filter((d) => d.status === 'ready');
    if (pool.length === 0) return;
    const unread = pool.filter((d) => !completedSet.has(d.id));
    const source = unread.length > 0 ? unread : pool;
    const picked = source[Math.floor(Math.random() * source.length)];
    setShowCalendar(false);
    setShowDirectory(false);
    setActiveShelfId(picked.categoryId);
    setPulledBook(picked);
  };

  const pulledBookCategory = pulledBook ? categoryMap.get(pulledBook.categoryId) : null;
  const pulledBookVolNum = useMemo(() => {
    if (!pulledBook) return 1;
    const group = groupedByCategory.find((g) => g.category.id === pulledBook.categoryId);
    if (!group) return 1;
    return group.items.findIndex((i) => i.id === pulledBook.id) + 1;
  }, [pulledBook, groupedByCategory]);

  const activeZoneLabel = useMemo(() => {
    if (activeShelfId === 'table') return { icon: '✨', name: '今日精选书桌', hint: '点桌上任意绘本直接拿起来看' };
    if (activeShelfId === 'carousel') return { icon: '🎪', name: '圆形绘本塔', hint: '拖动可绕着绘本塔转一圈挑书' };
    if (activeGroup) {
      return {
        icon: activeGroup.category.icon,
        name: `${activeGroup.category.name} (${activeGroup.items.length}册)`,
        hint: '点书架上任意竖排或封面绘本抽出来看',
      };
    }
    return null;
  }, [activeShelfId, activeGroup]);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#FAF1E0]">
      {/* ============================================================
          FULL-SCREEN 3D SUNLIT CHILDREN'S BOOKSHOP (Three.js)
         ============================================================ */}
      <Suspense
        fallback={
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#FAF1E0] text-[#5A3A1E]">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-300/40 border-t-amber-500" />
            <p className="mt-4 text-sm font-bold tracking-wide">正在推开阳光小书店的木门…</p>
          </div>
        }
      >
        <Library3D
          groups={groupedByCategory}
          completedSet={completedSet}
          activeShelfId={activeShelfId}
          pulledBookId={pulledBook?.id ?? null}
          onSelectShelf={(id) => {
            setPulledBook(null);
            setActiveShelfId(id);
          }}
          onPullBook={(book) => setPulledBook(book)}
        />
      </Suspense>

      {/* ============================================================
          TOP BRIGHT CREAM FROSTED GLASS HUD
         ============================================================ */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 p-3 sm:p-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-3">
          {/* Top-Left: Bookshop Sign + Inline Gemini Live Voice Tutor */}
          <div className="pointer-events-auto rounded-3xl bg-[#FFFDF8]/86 px-4 py-3 text-[#3B2512] shadow-lg backdrop-blur-md ring-1 ring-amber-900/12">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                <Store className="h-3 w-3 text-amber-600" />
                <span>阳光小书店</span>
              </span>
              <span className="text-[11px] font-semibold text-[#856547]">
                共 {catalog.days.length} 本绘本 · 已读 {completedDays.length} 本
              </span>
            </div>

            <h1 className="mt-1 text-lg sm:text-2xl font-extrabold tracking-tight text-[#331F0E]">
              Kid&apos;s Daily Reading
            </h1>

            <div className="-mt-2">
              <ReadingTutor variant="inline" />
            </div>
          </div>

          {/* Top-Right: Random Pull, Check-in Calendar, Full Directory */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleRandomPullBook}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-md ring-1 ring-amber-200/60 transition hover:from-amber-400 hover:to-orange-400 active:scale-95 cursor-pointer"
            >
              <Shuffle className="h-4 w-4" />
              <span>随机抽书</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowDirectory(false);
                setShowCalendar((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs sm:text-sm font-bold shadow-md backdrop-blur-md transition active:scale-95 cursor-pointer ${
                showCalendar
                  ? 'bg-amber-500 text-white ring-2 ring-amber-200'
                  : 'bg-[#FFFDF8]/90 text-[#3B2512] ring-1 ring-amber-900/15 hover:bg-white'
              }`}
            >
              <CalendarDays className={`h-4 w-4 ${showCalendar ? 'text-white' : 'text-amber-600'}`} />
              <span>打卡日历</span>
              <span
                className={`hidden sm:inline rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  showCalendar ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {monthCheckInCount}天
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowCalendar(false);
                setShowDirectory(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF8]/90 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#3B2512] shadow-md backdrop-blur-md ring-1 ring-amber-900/15 transition hover:bg-white active:scale-95 cursor-pointer"
            >
              <List className="h-4 w-4 text-amber-600" />
              <span>全馆目录</span>
            </button>
          </div>
        </div>
      </header>

      {/* ============================================================
          FLOATING CHECK-IN CALENDAR POPOVER
         ============================================================ */}
      {showCalendar && (
        <div className="fixed right-3 top-20 sm:right-5 sm:top-20 z-30 w-[calc(100vw-24px)] max-w-[340px] rounded-3xl bg-[#FFFDF8]/96 p-4 shadow-2xl backdrop-blur-md ring-1 ring-amber-900/15 animate-pop-in">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <CalendarDays className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-[#3A2412]">阅读打卡日历</div>
                <div className="text-[11px] text-[#7A5D43]">
                  本月 <span className="font-bold text-amber-700">{monthCheckInCount}</span> 天 · 已读{' '}
                  <span className="font-bold text-emerald-700">{completedDays.length}</span> 本
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {!isViewingCurrentMonth && (
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="rounded-full bg-amber-100/80 px-2 py-0.5 text-[11px] font-bold text-amber-800 hover:bg-amber-200 cursor-pointer"
                >
                  今
                </button>
              )}
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="上个月"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#7A5D43] hover:bg-amber-50 hover:text-[#3A2412] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[70px] text-center text-xs font-bold text-[#3A2412]">
                {viewYear}年{viewMonth + 1}月
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="下个月"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#7A5D43] hover:bg-amber-50 hover:text-[#3A2412] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowCalendar(false)}
                aria-label="关闭日历"
                className="ml-1 flex h-7 w-7 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-7 text-center text-[11px] font-semibold text-[#A4896E]">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-0.5">
                {w}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-y-1 text-center">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.dateKey) {
                return <div key={`empty-${idx}`} className="h-7" />;
              }
              const checked = checkInSet.has(cell.dateKey);
              const isToday = cell.dateKey === todayKey;
              return (
                <div key={cell.dateKey} className="flex items-center justify-center">
                  <span
                    className={`relative flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                      checked
                        ? 'bg-gradient-to-br from-amber-500 to-orange-600 font-bold text-white shadow-xs'
                        : isToday
                        ? 'bg-amber-50 font-extrabold text-amber-900 ring-2 ring-amber-500'
                        : 'text-[#6A4F38]'
                    }`}
                  >
                    {cell.day}
                    {checked && (
                      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-1 ring-white" />
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================
          PULLED 3D BOOK READING CARD (BESIDE THE FLOATING 3D BOOK)
         ============================================================ */}
      {pulledBook && (
        <div
          className="fixed inset-0 z-30 flex items-end justify-center md:items-center md:justify-end p-4 sm:p-8 lg:pr-16 pointer-events-none"
          role="dialog"
          aria-modal="true"
          aria-label="已拿起绘本预览"
        >
          <div
            className="pointer-events-auto fixed inset-0 bg-transparent"
            onClick={() => setPulledBook(null)}
          />

          <div className="pointer-events-auto animate-book-pull relative z-10 w-full max-w-md rounded-3xl bg-[#FFFDF8]/95 p-5 sm:p-6 shadow-2xl backdrop-blur-lg ring-2 ring-amber-300/70">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {pulledBookCategory && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold"
                    style={{
                      backgroundColor: `${pulledBookCategory.color}1F`,
                      color: pulledBookCategory.color,
                    }}
                  >
                    <span>{pulledBookCategory.icon}</span>
                    <span>
                      {pulledBookCategory.name} · 第 {pulledBookVolNum} 本
                    </span>
                  </span>
                )}
                {completedSet.has(pulledBook.id) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>已读</span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setPulledBook(null)}
                aria-label="放回原位"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 hover:bg-amber-100 hover:text-stone-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h2 className="mt-3 text-xl sm:text-2xl font-extrabold leading-snug text-[#2E1C0E]">
              {pulledBook.title}
            </h2>

            <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#6B513B]">
              {pulledBook.summary}
            </p>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const target = pulledBook;
                  setPulledBook(null);
                  onSelectDay(target);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3 text-sm sm:text-base font-extrabold text-white shadow-md transition hover:from-amber-600 hover:to-orange-600 active:scale-[0.98] cursor-pointer"
              >
                <BookOpen className="h-5 w-5" />
                <span>{completedSet.has(pulledBook.id) ? '再读一遍' : '翻开这本书'}</span>
              </button>

              <button
                type="button"
                onClick={() => setPulledBook(null)}
                className="rounded-2xl bg-[#F2E5CE] px-4 py-3 text-sm font-bold text-[#6B4221] transition hover:bg-[#E7D5B5] cursor-pointer"
              >
                放回去
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          BOTTOM BRIGHT BOOKSHOP AISLE NAVIGATION BAR
         ============================================================ */}
      {!pulledBook && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:px-5">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-2">
            {activeZoneLabel ? (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full bg-[#FFFDF8]/92 px-3 py-2 text-[#3B2512] shadow-xl backdrop-blur-md ring-1 ring-amber-900/15">
                <button
                  type="button"
                  onClick={() => setActiveShelfId(null)}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-extrabold text-amber-900 hover:bg-amber-200 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>退回全景</span>
                </button>

                {activeGroup && (
                  <button
                    type="button"
                    onClick={() => handleStepShelf(-1)}
                    aria-label="上一个书架"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-50 text-[#5C3A1E] hover:bg-amber-100 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                )}

                <div className="px-2 text-center">
                  <div className="text-xs sm:text-sm font-extrabold text-[#3B2512]">
                    {activeZoneLabel.icon} {activeZoneLabel.name}
                  </div>
                  <div className="text-[10px] font-medium text-[#856547]">
                    {activeZoneLabel.hint}
                  </div>
                </div>

                {activeGroup && (
                  <button
                    type="button"
                    onClick={() => handleStepShelf(1)}
                    aria-label="下一个书架"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-50 text-[#5C3A1E] hover:bg-amber-100 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-full bg-[#FFFDF8]/88 px-4 py-1.5 text-[11px] sm:text-xs font-bold text-[#5C3D24] shadow-md backdrop-blur-md ring-1 ring-amber-900/12">
                ✋ 拖动逛书店 · 点桌上的书直接拿起来看 · 点靠墙分类书架走近选书
              </div>
            )}

            {/* Quick Zone & Category Bookcase Jumper Strip */}
            <nav
              aria-label="小书店分区导览"
              className="pointer-events-auto flex w-full items-center gap-1.5 overflow-x-auto rounded-2xl bg-[#FFFDF8]/90 p-1.5 shadow-xl backdrop-blur-md ring-1 ring-amber-900/15 no-scrollbar"
            >
              <button
                type="button"
                onClick={() => setActiveShelfId(null)}
                className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  activeShelfId === null
                    ? 'bg-[#3B2512] text-amber-50 shadow-xs'
                    : 'text-[#5C3D24] hover:bg-amber-100/70'
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>书店全景</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveShelfId('table')}
                className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  activeShelfId === 'table'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>精选书桌</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveShelfId('carousel')}
                className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  activeShelfId === 'carousel'
                    ? 'bg-rose-500 text-white shadow-xs'
                    : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                }`}
              >
                <span>🎪</span>
                <span>绘本塔</span>
              </button>

              <span className="h-5 w-px shrink-0 bg-amber-900/15 mx-0.5" />

              {groupedByCategory.map(({ category, items }) => {
                const isActive = activeShelfId === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setActiveShelfId(category.id)}
                    style={isActive ? { backgroundColor: category.color } : undefined}
                    className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      isActive
                        ? 'text-white shadow-xs'
                        : 'text-[#5C3D24] hover:bg-amber-100/70'
                    }`}
                  >
                    <span>{category.icon}</span>
                    <span>{category.name}</span>
                    <span className={`text-[10px] ${isActive ? 'text-white/85' : 'text-[#9B7E62]'}`}>
                      {items.length}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        </footer>
      )}

      {/* ============================================================
          ALL ARTICLES DIRECTORY MODAL
         ============================================================ */}
      {showDirectory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setShowDirectory(false)}
          role="dialog"
          aria-modal="true"
          aria-label="全馆藏书目录"
        >
          <div
            className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-[#FFFDF9] shadow-2xl ring-1 ring-amber-900/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-amber-100 bg-[#FFF8EB] px-5 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#3A2412]">全馆藏书目录</h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  共 {catalog.days.length} 本 · 已读{' '}
                  <span className="font-bold text-emerald-600">{completedDays.length}</span> 本（点击分类展开或收起）
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleExpandAll}
                  className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 ring-1 ring-stone-200 transition hover:bg-amber-50 hover:text-stone-900 cursor-pointer"
                >
                  {allExpanded ? '全部收起' : '全部展开'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDirectory(false)}
                  aria-label="关闭目录"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-stone-500 ring-1 ring-stone-200 transition hover:bg-amber-50 hover:text-stone-800 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-3 sm:p-4 space-y-2.5">
              {groupedByCategory.map(({ category, items }) => {
                const isExpanded = Boolean(expandedCats[category.id]);
                const readInCat = items.filter((d) => completedSet.has(d.id)).length;

                return (
                  <div
                    key={category.id}
                    className="overflow-hidden rounded-2xl bg-white ring-1 ring-amber-900/10"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCategoryExpand(category.id)}
                      aria-expanded={isExpanded}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-amber-50/70 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-lg"
                          style={{ backgroundColor: `${category.color}1A` }}
                        >
                          {category.icon}
                        </span>
                        <span className="text-sm sm:text-base font-extrabold text-[#2C2A25] truncate">
                          {category.name}
                        </span>
                        <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-500">
                          {readInCat}/{items.length} 已读
                        </span>
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-stone-400 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180 text-amber-600' : ''
                        }`}
                      />
                    </button>

                    {isExpanded && (
                      <ul className="border-t border-amber-100/80 bg-[#FFFDF9] px-2 py-1.5 space-y-0.5">
                        {items.map((day, idx) => {
                          const isReady = day.status === 'ready';
                          const isDone = completedSet.has(day.id);

                          return (
                            <li key={day.id}>
                              <button
                                type="button"
                                disabled={!isReady}
                                onClick={() => {
                                  if (!isReady) return;
                                  setShowDirectory(false);
                                  onSelectDay(day);
                                }}
                                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                                  isReady
                                    ? 'hover:bg-amber-50 active:scale-[0.99] cursor-pointer'
                                    : 'opacity-50 cursor-not-allowed'
                                }`}
                              >
                                <span className="w-6 shrink-0 text-center text-xs font-bold text-stone-400">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="flex-1 text-sm sm:text-[15px] font-semibold text-[#2C2A25] line-clamp-1">
                                  {day.title}
                                </span>
                                {isDone ? (
                                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    已读
                                  </span>
                                ) : !isReady ? (
                                  <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-400">
                                    敬请期待
                                  </span>
                                ) : null}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
