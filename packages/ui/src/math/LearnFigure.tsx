import { figureAlt, figureSvg, isMathFigure, parseFigure, zoneBoardOfImage } from '@brett-und-blatt/engine';
import { useMemo } from 'react';
import { isMusicFigure, soundOf } from '@brett-und-blatt/engine';
import { SoundButton } from './SoundButton';
import { useFigureData } from './useFigureData';

/*
 * Erzeugtes Bild einer Aufgabenvorlage (#1190): zeichnet einen Code wie `figur:uhr(3; 45)` als SVG. Das SVG entsteht in der Engine nur aus
 * Zahlen (kein fremder Text, keine Skripte) und darf deshalb direkt eingesetzt werden; so erbt es die Schriftfarbe (`currentColor`) und
 * passt zu hellem und dunklem Aussehen. Spiele nutzen es überall, wo eine Frage ein Bild haben kann: `isMathFigure(bild)` → `<LearnFigure>`.
 * Notenbilder und Hörbeispiele (#2006) bekommen einen Abspielknopf; `sound={false}` lässt ihn weg (Druck).
 */

export { isMathFigure };

export interface LearnFigureProps {
  code: string;
  className?: string;
  /** Abspielknopf bei Musikfiguren (Vorgabe: ja). */
  sound?: boolean;
}

export function LearnFigure({ code, className, sound = true }: LearnFigureProps) {
  const notes = useMemo(() => (sound ? soundOf(code) : null), [code, sound]);
  const { version, failed } = useFigureData(code);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` zählt hoch, sobald nachgeladene Karten da sind
  const svg = useMemo(() => figureSvg(code), [code, version]);
  // Gültiger Code ohne Bild: Die Karte wird noch geladen.
  if (!svg) return parseFigure(code) ? <span className={className} role="status">{failed ? 'Karte konnte nicht geladen werden.' : 'Karte wird geladen …'}</span> : null;
  if (isMusicFigure(code)) {
    const picture = <span className="bub-figure bub-figure-musik" role="img" aria-label={figureAlt(code)} dangerouslySetInnerHTML={{ __html: svg.replace(' role="img"', ' aria-hidden="true"') }} />;
    if (!notes) return <span className={['bub-music', className].filter(Boolean).join(' ')}>{picture}</span>;
    // `key`: eine neue Frage beginnt mit stillem Knopf
    return (
      <span className={['bub-music', className].filter(Boolean).join(' ')}>
        {picture}
        <SoundButton key={code} notes={notes} />
      </span>
    );
  }
  return <span className={['bub-figure', zoneBoardOfImage(code) && 'bub-figure-tafel', className].filter(Boolean).join(' ')} role="img" aria-label={figureAlt(code)} dangerouslySetInnerHTML={{ __html: svg.replace(' role="img"', ' aria-hidden="true"') }} />;
}
