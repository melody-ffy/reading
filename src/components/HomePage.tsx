import { useState, useMemo, useEffect, useRef } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  X,
} from 'lucide-react';
import type { CatalogData, CatalogDay, Category } from '../types';
import { getLocalDateKey } from '../hooks/useReadingProgress';
import { ReadingTutor } from './ReadingTutor';

interface HomePageProps {
  catalog: CatalogData;
  completedDays: string[];
  checkInDates: string[];
  onSelectDay: (day: CatalogDay) => void;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

const CATEGORY_SUBTITLES: Record<string, string> = {
  ocean: '潜入蔚蓝深海，认识自带超能力的海洋居民',
  society: '藏在超市、电影院与街道里的有趣生活小秘密',
  dino: '穿越远古时代，像小侦探一样读懂恐龙化石',
  science: '从窗花彩虹到地下盾构机，发现身边的科学原理',
  space: '仰望星空、月亮与土星光环，开启宇宙漫游',
  math: '向日葵、松果与桥梁里藏着的神奇数字魔法',
  thinking: '学会从不同角度看问题，培养独立的小脑袋',
  philosophy: '借《道德经》《庄子》《论语》温柔认识世界与自己',
  festival: '穿梭东西方四季烟火，了解节日背后的故事',
  shanhai: '按原书顺序走完十八卷，探索古人的奇幻山海地图',
  holmes: '跟着贝克街大侦探，从细节里找出破案线索',
  physics: '从惯性、浮力到静电，把好玩的物理变成家庭小实验',
};

interface BookCardProps {
  day: CatalogDay;
  indexInCat: number;
  isDone: boolean;
  onSelect: (day: CatalogDay) => void;
  fullWidth?: boolean;
}

function UniformBookCard({
  day,
  indexInCat,
  isDone,
  onSelect,
  fullWidth = false,
}: BookCardProps) {
  const isReady = day.status === 'ready';

  return (
    <button
      type="button"
      disabled={!isReady}
      onClick={() => isReady && onSelect(day)}
      className={`group relative flex flex-col overflow-hidden rounded-2xl bg-[#FFFDF9] text-left transition-all duration-200 ${
        fullWidth ? 'w-full' : 'w-[164px] sm:w-[192px] shrink-0 snap-start'
      } ${
        isReady
          ? 'cursor-pointer shadow-[0_6px_20px_-6px_rgba(44,34,20,0.18)] ring-1 ring-stone-900/10 hover:-translate-y-1 hover:shadow-[0_14px_28px_-8px_rgba(44,34,20,0.24)] active:scale-[0.98]'
          : 'cursor-not-allowed opacity-60 ring-1 ring-stone-200 grayscale-[0.35]'
      }`}
    >
      {/* Uniform Cover Art Area */}
      <div className="relative aspect-[16/11] w-full overflow-hidden bg-amber-50">
        {day.coverImage ? (
          <img
            src={day.coverImage}
            alt={day.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-stone-100 text-stone-400">
            <span className="text-3xl">{day.badgeIcon}</span>
            <span className="mt-1 inline-flex items-center gap-1 text-[11px]">
              <Lock className="h-3 w-3" />
              敬请期待
            </span>
          </div>
        )}

        {/* Subtle Apple Books physical left-edge spine crease highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/22 via-white/18 to-transparent"
        />

        {/* Completed Stamp */}
        {isDone && (
          <span className="absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-full bg-emerald-500/95 px-2 py-0.5 text-[11px] font-bold text-white shadow-xs backdrop-blur-xs">
            <CheckCircle2 className="h-3 w-3" />
            <span>已读</span>
          </span>
        )}
      </div>

      {/* Uniform Fixed-Height Title Area (All cards identical height!) */}
      <div className="flex h-[82px] sm:h-[88px] flex-col justify-between p-3">
        <h3 className="text-[13px] sm:text-[14px] font-bold leading-snug text-[#26231F] line-clamp-2">
          {day.title}
        </h3>

        <div className="flex items-center justify-between text-[11px] text-stone-400">
          <span className="font-medium">第 {indexInCat} 篇</span>
          <span className={isDone ? 'opacity-100' : 'opacity-65'}>{day.badgeIcon}</span>
        </div>
      </div>
    </button>
  );
}

interface CategoryShelfRowProps {
  category: Category;
  items: CatalogDay[];
  completedSet: Set<string>;
  onSelectDay: (day: CatalogDay) => void;
  onOpenCategory: (category: Category) => void;
}

function CategoryShelfRow({
  category,
  items,
  completedSet,
  onSelectDay,
  onOpenCategory,
}: CategoryShelfRowProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const readCount = items.filter((d) => completedSet.has(d.id)).length;
  const tagline = CATEGORY_SUBTITLES[category.id] || '精选有趣好故事，陪孩子每天读一点';

  const scrollShelf = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(360, el.clientWidth * 0.72), behavior: 'smooth' });
  };

  return (
    <section className="border-t border-stone-200/75 py-6 first:border-t-0 sm:py-7">
      {/* Apple Books Style Section Header with Clickable Chevron */}
      <div className="mb-3.5 flex items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onOpenCategory(category)}
          className="group min-w-0 text-left cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <span className="text-xl sm:text-2xl leading-none">{category.icon}</span>
            <h2 className="text-xl sm:text-[23px] font-extrabold tracking-tight text-[#1E1C19] group-hover:text-amber-700 transition-colors">
              {category.name}
            </h2>
            <ChevronRight className="h-5 w-5 text-stone-400 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-600" />
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-stone-500 line-clamp-1">
            {tagline}
            <span className="ml-2 text-stone-400">
              · {items.length} 篇{readCount > 0 ? `（已读 ${readCount}）` : ''}
            </span>
          </p>
        </button>

        {/* Subtle Desktop Scroll Arrows */}
        {items.length > 3 && (
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => scrollShelf(-1)}
              aria-label={`向左滑动${category.name}`}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-600 transition hover:bg-amber-100 hover:text-stone-900 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollShelf(1)}
              aria-label={`向右滑动${category.name}`}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-600 transition hover:bg-amber-100 hover:text-stone-900 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Horizontal Uniform Book Carousel */}
      <div
        ref={scrollerRef}
        className="flex gap-3.5 sm:gap-4 overflow-x-auto px-4 pt-1 pb-3 sm:px-6 lg:px-8 snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-6 lg:scroll-pl-8 no-scrollbar"
      >
        {items.map((day, idx) => (
          <UniformBookCard
            key={day.id}
            day={day}
            indexInCat={idx + 1}
            isDone={completedSet.has(day.id)}
            onSelect={onSelectDay}
          />
        ))}
      </div>
    </section>
  );
}

export function HomePage({
  catalog,
  completedDays,
  checkInDates,
  onSelectDay,
}: HomePageProps) {
  const [expandedCategory, setExpandedCategory] = useState<Category | null>(null);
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

  useEffect(() => {
    if (!expandedCategory) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedCategory(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expandedCategory]);

  // Real Monthly Check-in Calendar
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

  const expandedItems = useMemo(() => {
    if (!expandedCategory) return [];
    return (
      groupedByCategory.find((g) => g.category.id === expandedCategory.id)?.items ?? []
    );
  }, [expandedCategory, groupedByCategory]);

  return (
    <div className="min-h-screen bg-[#FFFDF9] pb-14">
      {/* Clean Top Hero & Real Monthly Check-in Calendar (No '全部' filter bar!) */}
      <header className="bg-gradient-to-b from-[#FAF4E8] to-[#FFFDF9] border-b border-stone-200/70">
        <div className="mx-auto max-w-6xl px-4 pt-7 pb-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-[#23201C]">
                Kid&apos;s Daily Reading
              </h1>
              <p className="mt-1.5 text-sm sm:text-base text-stone-500">
                {catalog.subtitle} · 共 {catalog.days.length} 篇
              </p>
              <ReadingTutor variant="inline" />
            </div>

            {/* Real Monthly Check-in Calendar Card */}
            <div className="w-full md:w-[340px] rounded-3xl bg-white p-4 shadow-sm ring-1 ring-stone-900/8">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                    <CalendarDays className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#2C2A25]">阅读打卡日历</div>
                    <div className="text-[11px] text-stone-500">
                      本月 <span className="font-bold text-amber-600">{monthCheckInCount}</span> 天 · 已读{' '}
                      <span className="font-bold text-emerald-600">{completedDays.length}</span> 篇
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {!isViewingCurrentMonth && (
                    <button
                      type="button"
                      onClick={handleJumpToday}
                      className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 cursor-pointer"
                    >
                      今
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="上个月"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-stone-500 hover:bg-amber-50 hover:text-stone-800 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="min-w-[74px] text-center text-xs font-bold text-[#2C2A25]">
                    {viewYear}年{viewMonth + 1}月
                  </span>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="下个月"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-stone-500 hover:bg-amber-50 hover:text-stone-800 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-7 text-center text-[11px] font-semibold text-stone-400">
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
                        title={
                          checked
                            ? `${cell.dateKey} 已打卡`
                            : isToday
                            ? `${cell.dateKey}（今天）`
                            : cell.dateKey
                        }
                        className={`relative flex h-7 w-7 items-center justify-center rounded-full text-xs transition-all ${
                          checked
                            ? 'bg-gradient-to-br from-amber-400 to-orange-500 font-bold text-white shadow-xs'
                            : isToday
                            ? 'bg-amber-50 font-extrabold text-amber-800 ring-2 ring-amber-400'
                            : 'text-stone-600'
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
          </div>
        </div>
      </header>

      {/* Apple Books Style Category Horizontal Shelves (All covers identical size!) */}
      <main className="mx-auto max-w-6xl">
        {groupedByCategory.map(({ category, items }) => (
          <CategoryShelfRow
            key={category.id}
            category={category}
            items={items}
            completedSet={completedSet}
            onSelectDay={onSelectDay}
            onOpenCategory={setExpandedCategory}
          />
        ))}
      </main>

      {/* Category Full-View Modal (opens when tapping any Category Title ›) */}
      {expandedCategory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setExpandedCategory(null)}
          role="dialog"
          aria-modal="true"
          aria-label={expandedCategory.name}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#FFFDF9] shadow-2xl ring-1 ring-stone-900/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-stone-200/80 bg-[#FAF4E8] px-5 py-4">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-lg sm:text-xl font-extrabold text-[#23201C]">
                  <span>{expandedCategory.icon}</span>
                  <span>{expandedCategory.name}</span>
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  共 {expandedItems.length} 篇 · 已读{' '}
                  <span className="font-bold text-emerald-600">
                    {expandedItems.filter((d) => completedSet.has(d.id)).length}
                  </span>{' '}
                  篇
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedCategory(null)}
                aria-label="关闭"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-stone-500 ring-1 ring-stone-200 transition hover:bg-amber-50 hover:text-stone-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 sm:p-6">
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 sm:gap-4">
                {expandedItems.map((day, idx) => (
                  <UniformBookCard
                    key={day.id}
                    day={day}
                    indexInCat={idx + 1}
                    isDone={completedSet.has(day.id)}
                    fullWidth
                    onSelect={(picked) => {
                      setExpandedCategory(null);
                      onSelectDay(picked);
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
