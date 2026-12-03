import { figureAlt, figureSvg, isMathFigure } from '@brett-und-blatt/engine';
import { useMemo } from 'react';

/*
 * Erzeugtes Bild einer Aufgabenvorlage (#1190): zeichnet einen Code wie `figur:uhr(3; 45)` als SVG. Das SVG entsteht in der Engine nur aus
 * Zahlen (kein fremder Text, keine Skripte) und darf deshalb direkt eingesetzt werden; so erbt es die Schriftfarbe (`currentColor`) und
 * passt zu hellem und dunklem Aussehen. Spiele nutzen es überall, wo eine Frage ein Bild haben kann: `isMathFigure(bild)` → `<LearnFigure>`.
 */

export { isMathFigure };

export interface LearnFigureProps {
  code: string;
  className?: string;
}

export function LearnFigure({ code, className }: LearnFigureProps) {
  const svg = useMemo(() => figureSvg(code), [code]);
  if (!svg) return null;
  return <span className={['bub-figure', className].filter(Boolean).join(' ')} role="img" aria-label={figureAlt(code)} dangerouslySetInnerHTML={{ __html: svg.replace(' role="img"', ' aria-hidden="true"') }} />;
}
