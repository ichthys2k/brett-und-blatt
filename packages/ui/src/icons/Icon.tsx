import type { CSSProperties } from 'react';
import { ICONS, type IconName } from './catalog';
import { splitEmoji } from './glyphs';
import { SPRITE } from './sprite';

export interface IconProps {
  name: IconName;
  /** Kantenlänge in px; ohne Angabe so groß wie die Schrift (`1em`), wie ein Emoji im Text. */
  size?: number;
  /** Name für Vorlesegeräte; ohne `label` ist das Symbol reine Zierde (`aria-hidden`). */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Das einzige Bauteil, das kleine Symbole zeichnet (#1512). Einfarbig in `currentColor`, scharf in jeder Größe,
 * folgt damit Hell/Dunkel, Hervorhebung und „deaktiviert“ des Knopfes.
 */
export function Icon({ name, size, label, className, style }: IconProps) {
  const body = SPRITE[name];
  const box = size === undefined ? '1em' : `${size}px`;
  return (
    <svg
      className={className ? `bub-icon ${className}` : 'bub-icon'}
      viewBox="0 0 24 24"
      width={box}
      height={box}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      style={style}
      dangerouslySetInnerHTML={{ __html: body ?? '' }}
    />
  );
}

/** Neutraler Platzhalter für ein Emoji, das der Katalog noch nicht kennt – nie das Systememoji. */
export function IconPlaceholder({ size, className }: Pick<IconProps, 'size' | 'className'>) {
  const box = size === undefined ? '1em' : `${size}px`;
  return (
    <svg
      className={className ? `bub-icon bub-icon-missing ${className}` : 'bub-icon bub-icon-missing'}
      viewBox="0 0 24 24"
      width={box}
      height={box}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeDasharray="3 3"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="4" y="4" width="16" height="16" rx="4" />
    </svg>
  );
}

/** Ein Text, in dem Emoji durch Symbole des Katalogs ersetzt sind (für Meldungen, Zählerstände, Altdaten). */
export function RichText({ text, size }: { text: string; size?: number }) {
  return (
    <>
      {splitEmoji(text).map((part, index) =>
        'text' in part ? (
          part.text
        ) : part.icon ? (
          <Icon key={index} name={part.icon} size={size} label={ICONS[part.icon].label} />
        ) : (
          <IconPlaceholder key={index} size={size} />
        ),
      )}
    </>
  );
}
