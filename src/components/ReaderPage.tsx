import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Volume2,
  Square,
  Lightbulb,
  MessageCircleHeart,
  CheckCircle2,
  Sparkles,
  Clock,
} from 'lucide-react';
import type { ArticleData, FontSizeKey, ReaderSettings } from '../types';
import { PinyinText } from './PinyinText';
import { MediaCard } from './MediaCard';
import { useSpeech } from '../hooks/useSpeech';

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
  { key: 'sm', label: '标准' },
  { key: 'md', label: '大字' },
  { key: 'lg', label: '超大' },
  { key: 'xl', label: '护眼+' },
];

const BODY_TEXT_CLASSES: Record<FontSizeKey, { withPinyin: string; noPinyin: string }> = {
  sm: {
    withPinyin: 'text-[19px] leading-[2.75] tracking-[0.04em]',
    noPinyin: 'text-[19px] leading-[1.95] tracking-[0.03em]',
  },
  md: {
    withPinyin: 'text-[22px] leading-[2.8] tracking-[0.05em]',
    noPinyin: 'text-[22px] leading-[2.0] tracking-[0.04em]',
  },
  lg: {
    withPinyin: 'text-[26px] leading-[2.85] tracking-[0.05em]',
    noPinyin: 'text-[26px] leading-[2.05] tracking-[0.04em]',
  },
  xl: {
    withPinyin: 'text-[30px] leading-[2.9] tracking-[0.06em]',
    noPinyin: 'text-[30px] leading-[2.1] tracking-[0.05em]',
  },
};

export function ReaderPage({
  article,
  settings,
  isCompleted,
  onTogglePinyin,
  onChangeFontSize,
  onComplete,
  onBack,
}: ReaderPageProps) {
  const { supported: speechSupported, speakingId, speak, stop } = useSpeech();
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setJustCheckedIn(false);
    return () => {
      stop();
    };
  }, [article.id, stop]);

  const bodyClass = settings.showPinyin
    ? BODY_TEXT_CLASSES[settings.fontSize].withPinyin
    : BODY_TEXT_CLASSES[settings.fontSize].noPinyin;

  const handleCheckIn = () => {
    onComplete();
    setJustCheckedIn(true);
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE] pb-20">
      {/* Sticky Eye-Care Toolbar */}
      <header className="sticky top-0 z-30 border-b border-amber-200/80 bg-[#FAF6EE]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => {
              stop();
              onBack();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF9] px-3.5 py-2 text-sm font-semibold text-stone-700 shadow-xs ring-1 ring-stone-200 transition hover:bg-amber-50 active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>返回地图</span>
          </button>

          <div className="flex items-center gap-2">
            {/* Pinyin Toggle */}
            <button
              type="button"
              onClick={onTogglePinyin}
              aria-pressed={settings.showPinyin}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-bold transition active:scale-95 cursor-pointer ${
                settings.showPinyin
                  ? 'bg-amber-500 text-white shadow-xs hover:bg-amber-600'
                  : 'bg-[#FFFDF9] text-stone-600 ring-1 ring-stone-200 hover:bg-amber-50'
              }`}
            >
              <span>拼</span>
              <span className="text-xs">{settings.showPinyin ? '开' : '关'}</span>
            </button>

            {/* Font Size Segmented Control */}
            <div
              className="inline-flex items-center rounded-full bg-[#FFFDF9] p-1 ring-1 ring-stone-200"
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
                        ? 'bg-[#2C2A25] text-white'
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

      {/* Main Reading Sheet */}
      <main className="mx-auto max-w-3xl px-4 pt-6 sm:px-8 sm:pt-8">
        <article className="rounded-[2rem] bg-[#FFFDF9] px-5 py-7 shadow-sm ring-1 ring-amber-900/10 sm:px-10 sm:py-10">
          {/* Meta Badges */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
              第 {article.day} 天
            </span>
            <span className="rounded-full bg-sky-100/80 px-3 py-1 text-sky-800">
              {article.badge.icon} {article.categoryName}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-stone-600">
              <Clock className="h-3.5 w-3.5" />
              约 {article.estimatedMinutes} 分钟
            </span>
          </div>

          {/* Title & Subtitle */}
          <h1
            className={`mt-5 font-extrabold text-[#2C2A25] ${
              settings.showPinyin
                ? 'text-2xl sm:text-3xl leading-[2.45]'
                : 'text-2xl sm:text-3xl leading-snug'
            }`}
          >
            <PinyinText
              tokens={article.title.tokens}
              showPinyin={settings.showPinyin}
              rtClassName="text-[0.44em] font-medium text-amber-800/80"
            />
          </h1>

          <p
            className={`mt-3 text-stone-600 ${
              settings.showPinyin
                ? 'text-base sm:text-lg leading-[2.5]'
                : 'text-base sm:text-lg leading-relaxed'
            }`}
          >
            <PinyinText
              tokens={article.subtitle.tokens}
              showPinyin={settings.showPinyin}
              rtClassName="text-[0.55em] text-stone-500"
            />
          </p>

          <hr className="my-6 border-amber-100" />

          {/* Article Blocks */}
          <div className="space-y-5">
            {article.blocks.map((block) => {
              if (block.type === 'media') {
                return <MediaCard key={block.id} block={block} />;
              }

              if (block.type === 'subheading') {
                return (
                  <h2
                    key={block.id}
                    className={`mt-8 flex items-start gap-2.5 font-bold text-amber-950 ${
                      settings.showPinyin
                        ? 'text-xl sm:text-2xl leading-[2.5]'
                        : 'text-xl sm:text-2xl leading-snug'
                    }`}
                  >
                    <span className="mt-2.5 h-5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <PinyinText
                      tokens={block.tokens}
                      showPinyin={settings.showPinyin}
                      rtClassName="text-[0.48em] font-medium text-amber-700/80"
                    />
                  </h2>
                );
              }

              // Paragraph block with right-side TTS speaker button
              const isSpeaking = speakingId === block.id;
              return (
                <div
                  key={block.id}
                  className={`group flex items-start gap-3 rounded-2xl p-3 -mx-3 transition-colors ${
                    isSpeaking ? 'bg-amber-100/70 ring-1 ring-amber-300' : 'hover:bg-amber-50/50'
                  }`}
                >
                  <p className={`flex-1 text-[#2C2A25] ${bodyClass}`}>
                    <PinyinText
                      tokens={block.tokens}
                      showPinyin={settings.showPinyin}
                    />
                  </p>

                  {speechSupported && (
                    <button
                      type="button"
                      onClick={() => speak(block.id, block.text)}
                      title={isSpeaking ? '停止朗读' : '朗读这一段'}
                      aria-label={isSpeaking ? '停止朗读' : '朗读这一段'}
                      className={`mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-90 cursor-pointer ${
                        isSpeaking
                          ? 'bg-amber-500 text-white shadow-sm animate-pulse'
                          : 'bg-amber-100/80 text-amber-800 hover:bg-amber-200'
                      }`}
                    >
                      {isSpeaking ? (
                        <Square className="h-4 w-4 fill-current" />
                      ) : (
                        <Volume2 className="h-5 w-5" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </article>

        {/* Fun Fact Card (冷知识) */}
        <section className="mt-7 rounded-[2rem] bg-gradient-to-br from-[#EFF9FF] to-[#E6F4FE] p-6 sm:p-8 shadow-xs ring-1 ring-sky-200/80">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500 text-white shadow-xs">
                <Lightbulb className="h-5 w-5" />
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-sky-950">
                你知道吗？冷知识小卡片
              </h3>
            </div>

            {speechSupported && (
              <button
                type="button"
                onClick={() => speak('fun-fact', article.funFact.text)}
                title={speakingId === 'fun-fact' ? '停止朗读' : '朗读冷知识'}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-90 cursor-pointer ${
                  speakingId === 'fun-fact'
                    ? 'bg-sky-600 text-white animate-pulse'
                    : 'bg-white/80 text-sky-700 hover:bg-white'
                }`}
              >
                {speakingId === 'fun-fact' ? (
                  <Square className="h-4 w-4 fill-current" />
                ) : (
                  <Volume2 className="h-5 w-5" />
                )}
              </button>
            )}
          </div>

          <p className={`mt-4 text-sky-950/90 ${bodyClass}`}>
            <PinyinText
              tokens={article.funFact.tokens}
              showPinyin={settings.showPinyin}
              rtClassName="text-[0.5em] text-sky-700/80"
            />
          </p>
        </section>

        {/* Parent-Child Questions Card (亲子思考题) */}
        <section className="mt-6 rounded-[2rem] bg-gradient-to-br from-[#FFF8EB] to-[#FEF2DA] p-6 sm:p-8 shadow-xs ring-1 ring-amber-200/90">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-xs">
              <MessageCircleHeart className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-extrabold text-amber-950">
                亲子思考题
              </h3>
              <p className="text-xs text-amber-800/80">和爸爸妈妈一起聊一聊你的想法吧</p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {article.questions.map((q, idx) => {
              const qId = `question-${idx}`;
              const isSpeaking = speakingId === qId;
              return (
                <div
                  key={qId}
                  className={`flex items-start gap-3 rounded-2xl bg-white/80 p-4 ring-1 transition ${
                    isSpeaking ? 'ring-amber-400 bg-white' : 'ring-amber-900/5'
                  }`}
                >
                  <p className={`flex-1 text-[#2C2A25] ${bodyClass}`}>
                    <PinyinText
                      tokens={q.tokens}
                      showPinyin={settings.showPinyin}
                    />
                  </p>
                  {speechSupported && (
                    <button
                      type="button"
                      onClick={() => speak(qId, q.text)}
                      title={isSpeaking ? '停止朗读' : '朗读思考题'}
                      className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-90 cursor-pointer ${
                        isSpeaking
                          ? 'bg-amber-500 text-white animate-pulse'
                          : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                      }`}
                    >
                      {isSpeaking ? (
                        <Square className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Check-in Button & Badge Celebration */}
        <section className="mt-8 rounded-[2rem] bg-[#FFFDF9] p-6 sm:p-8 text-center shadow-sm ring-1 ring-amber-900/10">
          {isCompleted ? (
            <div className={justCheckedIn ? 'animate-pop-in' : ''}>
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-5xl shadow-inner ring-4 ring-amber-300/60">
                {article.badge.icon}
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3.5 py-1 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                <span>今日阅读打卡成功！</span>
              </div>
              <h4 className="mt-2 text-xl font-extrabold text-[#2C2A25]">
                已点亮「{article.badge.name}」徽章
              </h4>
              <p className="mt-1 text-sm text-stone-500">
                太棒啦！你已经完成了第 {article.day} 天的奇妙阅读探险。
              </p>
              <button
                type="button"
                onClick={() => {
                  stop();
                  onBack();
                }}
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#2C2A25] px-6 py-3 text-base font-bold text-white shadow-sm transition hover:bg-stone-800 active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>返回 30 天阅读地图</span>
              </button>
            </div>
          ) : (
            <div>
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-stone-100 text-4xl grayscale-[0.4]">
                {article.badge.icon}
              </div>
              <h4 className="mt-3 text-lg font-bold text-[#2C2A25]">
                读完啦？快来点亮今天的专属徽章吧！
              </h4>
              <p className="mt-1 text-sm text-stone-500">
                打卡即可获得「{article.badge.name}」徽章
              </p>
              <button
                type="button"
                onClick={handleCheckIn}
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-8 py-4 text-lg font-extrabold text-white shadow-md transition hover:from-amber-600 hover:to-orange-600 active:scale-95 cursor-pointer"
              >
                <Sparkles className="h-5 w-5" />
                <span>今日阅读打卡</span>
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
