import { useState, useEffect, useCallback } from 'react';
import type { ArticleData, CatalogData, CatalogDay } from './types';
import { useReadingProgress, useReaderSettings } from './hooks/useReadingProgress';
import { HomePage } from './components/HomePage';
import { ReaderPage } from './components/ReaderPage';

export default function App() {
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [activeArticle, setActiveArticle] = useState<ArticleData | null>(null);
  const [loadingArticle, setLoadingArticle] = useState(false);

  const { completedDays, checkInDates, markCompleted, isCompleted } = useReadingProgress();
  const { settings, togglePinyin, setFontSize } = useReaderSettings();

  // Load 30-day catalog
  useEffect(() => {
    fetch('/data/catalog.json')
      .then((res) => {
        if (!res.ok) throw new Error('无法加载阅读目录');
        return res.json() as Promise<CatalogData>;
      })
      .then((data) => setCatalog(data))
      .catch((err: unknown) => {
        setCatalogError(err instanceof Error ? err.message : '加载失败');
      });
  }, []);

  const openDay = useCallback(async (day: CatalogDay) => {
    if (day.status !== 'ready' || !day.dataFile) return;
    setLoadingArticle(true);
    try {
      const res = await fetch(day.dataFile);
      if (!res.ok) throw new Error('文章加载失败');
      const article = (await res.json()) as ArticleData;
      setActiveArticle(article);
      if (window.location.hash !== `#${day.id}`) {
        window.history.pushState(null, '', `#${day.id}`);
      }
    } catch {
      alert('文章加载失败，请稍后重试。');
    } finally {
      setLoadingArticle(false);
    }
  }, []);

  const goHome = useCallback(() => {
    setActiveArticle(null);
    if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname);
    }
  }, []);

  // Sync with browser back/forward hash navigation
  useEffect(() => {
    if (!catalog) return;

    const handleHashChange = () => {
      const hashId = window.location.hash.replace(/^#/, '');
      if (!hashId) {
        setActiveArticle(null);
        return;
      }
      const matched = catalog.days.find((d) => d.id === hashId && d.status === 'ready');
      if (matched) {
        openDay(matched);
      } else {
        setActiveArticle(null);
      }
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [catalog, openDay]);

  if (catalogError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center">
        <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-stone-200">
          <p className="text-lg font-bold text-stone-800">目录加载出错了</p>
          <p className="mt-2 text-sm text-stone-500">{catalogError}</p>
        </div>
      </div>
    );
  }

  if (!catalog || loadingArticle) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF6EE]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-200 border-t-amber-500" />
        <p className="text-sm font-medium text-stone-500">
          {loadingArticle ? '正在打开今日故事...' : '正在准备阅读地图...'}
        </p>
      </div>
    );
  }

  if (activeArticle) {
    return (
      <ReaderPage
        article={activeArticle}
        settings={settings}
        isCompleted={isCompleted(activeArticle.id)}
        onTogglePinyin={togglePinyin}
        onChangeFontSize={setFontSize}
        onComplete={() => markCompleted(activeArticle.id)}
        onBack={goHome}
      />
    );
  }

  return (
    <HomePage
      catalog={catalog}
      completedDays={completedDays}
      checkInDates={checkInDates}
      onSelectDay={openDay}
    />
  );
}
