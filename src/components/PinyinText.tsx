import type { PinyinToken } from '../types';

interface PinyinTextProps {
  tokens: PinyinToken[];
  showPinyin: boolean;
  rtClassName?: string;
  className?: string;
}

// Keep opening quotes with the following character and closing marks with the previous one.
function readingUnits(tokens: PinyinToken[]) {
  const units: PinyinToken[][] = [];
  for (const token of tokens) {
    const last = units[units.length - 1];
    const previous = last?.[last.length - 1]?.c;
    if (last && (
      /[，。、；：！？…）”]/.test(token.c) ||
      /[（“]/.test(previous) ||
      (/[0-9.]/.test(previous) && /[0-9.]/.test(token.c))
    )) {
      last.push(token);
    } else {
      units.push([token]);
    }
  }
  return units;
}

export function PinyinText({
  tokens,
  showPinyin,
  rtClassName = '',
  className = '',
}: PinyinTextProps) {
  return (
    <span className={`reader-text ${className}`}>
      {!showPinyin ? tokens.map(t => t.c).join('') : readingUnits(tokens).map((unit, i) => (
        <span key={i} className="reader-unit">
          {unit.map((t, j) => t.p ? (
            <ruby key={j}>
              <span>{t.c}</span>
              <rt className={rtClassName}>{t.p}</rt>
            </ruby>
          ) : (
            <span key={j}>{t.c}</span>
          ))}
        </span>
      ))}
    </span>
  );
}
