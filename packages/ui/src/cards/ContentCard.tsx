import type { CSSProperties, MouseEventHandler } from 'react';
import { math } from '../math/MathText';
import { CardBack } from './CardBack';
import { mathToPlain } from '@brett-und-blatt/engine';

/** Kurze Zeichenfolge aus Emojis? Dann groß zeigen, sonst als Text. */
const EMOJI = /^(\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️)+$/u;

export interface ContentCardProps {
  /** Inhalt (Emoji oder kurzer Text) – oder null für eine verdeckte Karte. */
  content: string | null;
  /** Optionales Bild (z. B. WebP/SVG-URL); ersetzt in der Darstellung Emoji/Text. */
  image?: string;
  /** Kleine Beschriftung unter einem Emoji oder Bild, z. B. „Schwarzer Peter“. */
  caption?: string;
  highlight?: 'target' | 'hint' | null;
  dimmed?: boolean;
  onClick?: MouseEventHandler<HTMLElement>;
  label?: string;
  className?: string;
  style?: CSSProperties;
  /** Optionale Animation (z. B. 'drop', 'shake', 'deal'). */
  anim?: 'drop' | 'shake' | 'deal' | null;
}

/**
 * Karte mit eigenem Inhalt statt französischem Blatt – für Paare finden,
 * Schwarzer Peter und Lernkarten (Einmaleins, Vokabeln). Die Schrift passt sich
 * der Kartengröße an.
 */
export function ContentCard({ content, image, caption, highlight, dimmed, onClick, label, className = '', style, anim }: ContentCardProps) {
  const animClass = anim ? `bub-animate-${anim}` : '';
  const classes = `bub-ccard ${content === null ? 'bub-ccard-down' : ''} ${highlight ? `bub-card-${highlight}` : ''} ${dimmed ? 'bub-ccard-dimmed' : ''} ${onClick ? 'bub-card-clickable' : ''} ${animClass} ${className}`;
  const inner =
    content === null ? (
      <CardBack />
    ) : (
      <span className={`bub-ccard-face ${image ? 'bub-ccard-face-image' : ''}`}>
        {image ? (
          <img className="bub-ccard-img" src={image} alt="" loading="lazy" draggable={false} />
        ) : (
          <span className={EMOJI.test(content) ? 'bub-ccard-emoji' : 'bub-ccard-text'}>{math(content)}</span>
        )}
        {caption && <span className="bub-ccard-caption">{caption}</span>}
      </span>
    );
  const plain = content === null ? null : mathToPlain(content);
  const name = label ?? (plain === null ? 'verdeckte Karte' : caption ? `${plain} ${caption}` : plain);
  return onClick ? (
    <button type="button" className={classes} style={style} onClick={onClick} aria-label={name}>
      {inner}
    </button>
  ) : (
    <span className={classes} style={style} role="img" aria-label={name}>
      {inner}
    </span>
  );
}
