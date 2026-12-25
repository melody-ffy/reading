import { useState, useMemo, useEffect } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  List,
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

export function HomePage({
  catalog,
  completedDays,
  checkInDates,
  onSelectDay,
}: HomePageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showDirectory, setShowDirectory] = useState(false);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  const groupedByCategory = useMemo(() => {
    return catalog.categories
      .map((cat) => ({
        category: cat,
        items: catalog.days.filter((d) => d.categoryId === cat.id),
      }))
      .filter((g) => g.items.length > 0);
  }, [catalog.categories, catalog.days]);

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
    if (!showDirectory) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDirectory(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showDirectory]);

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getLocalDateKey(today), [today]);
  const [viewYear, setViewYear] = useState(() => today.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => today.getMonth()); // 0-11

  const checkInSet = useMemo(() => new Set(checkInDates), [checkInDates]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    catalog.categories.forEach((cat) => map.set(cat.id, cat));
    return map;
  }, [catalog.categories]);

  const filteredDays = useMemo(() => {
    if (selectedCategory === 'all') return catalog.days;
    return catalog.days.filter((d) => d.categoryId === selectedCategory);
  }, [catalog.days, selectedCategory]);

  // Build real calendar cells for viewYear / viewMonth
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

  return (
    <div className="min-h-screen pb-14">
      {/* Top Hero & Real Calendar Check-in Banner */}
      <header className="bg-gradient-to-b from-[#FFF6E5] to-[#FAF6EE] border-b border-amber-200/70">
        <div className="mx-auto max-w-6xl px-4 pt-7 pb-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-[#2C2A25]">
                Kid&apos;s Daily Reading
              </h1>
              <p className="mt-2 text-sm sm:text-base text-stone-600">
                {catalog.subtitle}
              </p>
              <ReadingTutor variant="inline" />
            </div>

            {/* Real Monthly Check-in Calendar Card */}
            <div className="w-full md:w-[340px] rounded-3xl bg-[#FFFDF9] p-4 shadow-sm ring-1 ring-amber-900/10">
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

                {/* Month Switcher */}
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

              {/* Weekday Headers */}
              <div className="mt-3 grid grid-cols-7 text-center text-[11px] font-semibold text-stone-400">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="py-0.5">
                    {w}
                  </div>
                ))}
              </div>

              {/* Calendar Date Cells */}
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

          {/* Category Filter Pills */}
          <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setShowDirectory(true);
              }}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#2C2A25] text-white shadow-sm'
                  : 'bg-[#FFFDF9] text-stone-700 ring-1 ring-stone-200 hover:bg-amber-50'
              }`}
            >
              <List className="h-4 w-4" />
              <span>全部 ({catalog.days.length})</span>
            </button>
            {catalog.categories.map((cat) => {
              const active = selectedCategory === cat.id;
              const count = catalog.days.filter((d) => d.categoryId === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  style={active ? { backgroundColor: cat.color } : undefined}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition cursor-pointer ${
                    active
                      ? 'text-white shadow-sm'
                      : 'bg-[#FFFDF9] text-stone-700 ring-1 ring-stone-200 hover:bg-amber-50'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.name}</span>
                  <span className={`text-xs ${active ? 'text-white/85' : 'text-stone-400'}`}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Reading Map / Card Wall (unlimited entries) */}
      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-5">
          {filteredDays.map((day) => {
            const category = categoryMap.get(day.categoryId);
            const isReady = day.status === 'ready';
            const isDone = completedDays.includes(day.id);
            const orderNum = catalog.days.findIndex((d) => d.id === day.id) + 1;

            return (
              <article
                key={day.id}
                onClick={() => isReady && onSelectDay(day)}
                role={isReady ? 'button' : undefined}
                tabIndex={isReady ? 0 : undefined}
                onKeyDown={(e) => {
                  if (isReady && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectDay(day);
                  }
                }}
                className={`group relative flex flex-col overflow-hidden rounded-3xl bg-[#FFFDF9] ring-1 transition-all duration-200 ${
                  isReady
                    ? 'cursor-pointer ring-amber-900/10 shadow-sm hover:-translate-y-1 hover:shadow-md active:scale-[0.99]'
                    : 'cursor-not-allowed ring-stone-200/80 opacity-65 grayscale-[0.35]'
                } ${isDone ? 'ring-2 ring-amber-400' : ''}`}
              >
                {/* Cover Area */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-amber-50/80">
                  {day.coverImage ? (
                    <img
                      src={day.coverImage}
                      alt={day.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-stone-100 to-stone-200/70">
                      <span className="text-4xl opacity-75">{day.badgeIcon}</span>
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-medium text-stone-500">
                        <Lock className="h-3 w-3" />
                        敬请期待
                      </span>
                    </div>
                  )}

                  {/* Story Number Pill */}
                  <div className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
                    第 {orderNum} 篇
                  </div>

                  {/* Completed Badge Stamp */}
                  {isDone && (
                    <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white shadow-sm">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>已读</span>
                    </div>
                  )}
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2">
                    {category && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        style={{
                          backgroundColor: `${category.color}18`,
                          color: category.color,
                        }}
                      >
                        <span>{category.icon}</span>
                        <span>{category.name}</span>
                      </span>
                    )}
                    <span
                      className={`text-xl transition-transform ${
                        isDone ? 'scale-110' : 'opacity-60'
                      }`}
                      title={isDone ? '徽章已点亮' : '阅读打卡后点亮徽章'}
                    >
                      {day.badgeIcon}
                    </span>
                  </div>

                  <h2 className="mt-2.5 text-base font-bold leading-snug text-[#2C2A25] line-clamp-2">
                    {day.title}
                  </h2>

                  <p className="mt-1.5 flex-1 text-xs sm:text-sm leading-relaxed text-stone-500 line-clamp-2">
                    {day.summary}
                  </p>

                  <div className="mt-3.5 pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-semibold">
                    {isReady ? (
                      <span className="text-amber-600 group-hover:text-amber-700">
                        {isDone ? '再读一遍 →' : '开始今日阅读 →'}
                      </span>
                    ) : (
                      <span className="text-stone-400">即将解锁 · 敬请期待</span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {/* All Articles Directory Modal */}
      {showDirectory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setShowDirectory(false)}
          role="dialog"
          aria-modal="true"
          aria-label="全部文章目录"
        >
          <div
            className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-[#FFFDF9] shadow-2xl ring-1 ring-amber-900/15"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-2 border-b border-amber-100 bg-[#FFF8EB] px-5 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#2C2A25]">全部文章目录</h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  共 {catalog.days.length} 篇 · 已读{' '}
                  <span className="font-bold text-emerald-600">{completedDays.length}</span> 篇（点击分类展开或收起）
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

            {/* Modal Collapsible Category List */}
            <div className="overflow-y-auto p-3 sm:p-4 space-y-2.5">
              {groupedByCategory.map(({ category, items }) => {
                const isExpanded = Boolean(expandedCats[category.id]);
                const readInCat = items.filter((d) => completedDays.includes(d.id)).length;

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
                          const isDone = completedDays.includes(day.id);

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
