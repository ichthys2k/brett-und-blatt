import { useState, type CSSProperties, type MouseEventHandler } from 'react';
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
  /** Optionale bewegte Schleife über dem Bild (WebM/MP4); das Bild bleibt Rückfall (Bewegung reduziert, Fehler, Datensparmodus). */
  clips?: { src: string; type: string }[];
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
/** Zierbewegung erlaubt? Nicht bei „Bewegung reduzieren“ und im Datensparmodus. */
function clipAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}

function CardClip({ clips }: { clips: { src: string; type: string }[] }) {
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed || clips.length === 0 || !clipAllowed()) return null;
  return (
    <video
      className="bub-ccard-clip"
      data-playing={playing || undefined}
      autoPlay
      muted
      loop
      playsInline
      disablePictureInPicture
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setPlaying(true)}
      onError={() => setFailed(true)}
    >
      {clips.map((clip, i) => (
        <source key={clip.type} src={clip.src} type={clip.type} onError={i === clips.length - 1 ? () => setFailed(true) : undefined} />
      ))}
    </video>
  );
}

export function ContentCard({ content, image, clips, caption, highlight, dimmed, onClick, label, className = '', style, anim }: ContentCardProps) {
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
        {image && clips && clips.length > 0 && <CardClip clips={clips} />}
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
