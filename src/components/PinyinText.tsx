import type { PinyinToken } from '../types';

interface PinyinTextProps {
  tokens: PinyinToken[];
  showPinyin: boolean;
  rtClassName?: string;
  className?: string;
}

export function PinyinText({
  tokens,
  showPinyin,
  rtClassName = 'text-[0.5em] text-amber-800/75',
  className = '',
}: PinyinTextProps) {
  return (
    <span className={className}>
      {tokens.map((t, i) =>
        t.p ? (
          <ruby key={i} className={showPinyin ? 'mx-[2px]' : 'mx-[0.5px]'}>
            {t.c}
            {showPinyin && <rt className={rtClassName}>{t.p}</rt>}
          </ruby>
        ) : (
          <span key={i}>{t.c}</span>
        )
      )}
    </span>
  );
}
