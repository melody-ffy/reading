import { useState, useMemo } from 'react';
import { Award, CheckCircle2, Lock, Film, BookOpen } from 'lucide-react';
import type { CatalogData, CatalogDay, Category } from '../types';

interface HomePageProps {
  catalog: CatalogData;
  completedDays: string[];
  onSelectDay: (day: CatalogDay) => void;
}

export function HomePage({ catalog, completedDays, onSelectDay }: HomePageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    catalog.categories.forEach((cat) => map.set(cat.id, cat));
    return map;
  }, [catalog.categories]);

  const filteredDays = useMemo(() => {
    if (selectedCategory === 'all') return catalog.days;
    return catalog.days.filter((d) => d.categoryId === selectedCategory);
  }, [catalog.days, selectedCategory]);

  const totalDays = catalog.days.length;
  const completedCount = completedDays.length;
  const progressPercent = totalDays > 0 ? Math.round((completedCount / totalDays) * 100) : 0;

  return (
    <div className="min-h-screen pb-14">
      {/* Top Hero & Progress Banner */}
      <header className="bg-gradient-to-b from-[#FFF6E5] to-[#FAF6EE] border-b border-amber-200/70">
        <div className="mx-auto max-w-6xl px-4 pt-7 pb-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-amber-100/90 px-3.5 py-1 text-xs font-semibold text-amber-900 mb-2.5">
                <BookOpen className="h-3.5 w-3.5 text-amber-600" />
                <span>{catalog.targetAge} 岁专属 · 护眼绘本阅读</span>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#2C2A25]">
                {catalog.title}
              </h1>
              <p className="mt-1.5 text-sm sm:text-base text-stone-600">
                {catalog.subtitle}
              </p>
            </div>

            {/* 30-day Badge Progress Card */}
            <div className="w-full md:w-80 rounded-3xl bg-[#FFFDF9] p-4 shadow-sm ring-1 ring-amber-900/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-medium text-stone-500">寒假打卡徽章进度</div>
                    <div className="text-base font-bold text-[#2C2A25]">
                      已点亮 <span className="text-amber-600">{completedCount}</span> / {totalDays} 天
                    </div>
                  </div>
                </div>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                  {progressPercent}%
                </span>
              </div>

              {/* Progress bar */}
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-amber-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Mini 30-day badge dots */}
              <div className="mt-3 flex flex-wrap gap-1">
                {catalog.days.map((d) => {
                  const done = completedDays.includes(d.id);
                  return (
                    <span
                      key={d.id}
                      title={`第 ${d.day} 天：${d.title}`}
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] transition-all ${
                        done
                          ? 'bg-amber-400/25 ring-1 ring-amber-500 scale-105'
                          : d.status === 'ready'
                          ? 'bg-stone-100 text-stone-400'
                          : 'bg-stone-100/60 opacity-45'
                      }`}
                    >
                      {done ? d.badgeIcon : d.day}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#2C2A25] text-white shadow-sm'
                  : 'bg-[#FFFDF9] text-stone-700 ring-1 ring-stone-200 hover:bg-amber-50'
              }`}
            >
              ✨ 全部 ({catalog.days.length})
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

      {/* 30-Day Reading Map / Card Wall */}
      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-5">
          {filteredDays.map((day) => {
            const category = categoryMap.get(day.categoryId);
            const isReady = day.status === 'ready';
            const isDone = completedDays.includes(day.id);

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

                  {/* Day Number Pill */}
                  <div className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
                    第 {day.day} 天
                  </div>

                  {/* Completed Badge Stamp */}
                  {isDone && (
                    <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white shadow-sm">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>已打卡</span>
                    </div>
                  )}

                  {/* Video indicator for ready cards */}
                  {isReady && day.hasVideo && !isDone && (
                    <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-500/90 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                      <Film className="h-3.5 w-3.5" />
                      <span>含动图</span>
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
    </div>
  );
}
