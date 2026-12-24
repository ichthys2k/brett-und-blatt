import type { CSSProperties, ReactNode } from 'react';
import { ICONS, type IconName } from './catalog';
import { glyphImageOf, splitEmoji } from './glyphs';
import { SPRITE } from './sprite';
import { stickerBody, useStickerLook } from './stickerLook';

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
 * folgt damit Hell/Dunkel, Hervorhebung und „deaktiviert“ des Knopfes. Im Aussehen „Sticker“ stattdessen als
 * farbiger Aufkleber (`stickerLook.ts`).
 */
export function Icon({ name, size, label, className, style }: IconProps) {
  const sticker = useStickerLook() ? stickerBody(name) : undefined;
  const body = sticker ?? SPRITE[name];
  const box = size === undefined ? '1em' : `${size}px`;
  return (
    <svg
      className={['bub-icon', sticker && 'bub-icon-sticker', className].filter(Boolean).join(' ')}
      viewBox={sticker ? '-1 -1 26 26' : '0 0 24 24'}
      overflow={sticker ? 'visible' : undefined}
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

/** Ein Emoji ohne Symbol im Katalog: das gemalte Bild, sonst der Platzhalter. */
function GlyphImage({ glyph, size }: { glyph: string; size?: number }) {
  const url = glyphImageOf(glyph);
  if (!url) return <IconPlaceholder size={size} />;
  const box = size === undefined ? '1.2em' : `${size}px`;
  return <img className="bub-icon bub-icon-img" src={url} alt="" width={box} height={box} draggable={false} loading="lazy" decoding="async" />;
}

/** Ein Text, in dem Emoji durch Symbole des Katalogs ersetzt sind (für Meldungen, Zählerstände, Altdaten). */
export function RichText({ text, size, decorative = false }: { text: string; size?: number; decorative?: boolean }) {
  return (
    <>
      {splitEmoji(text).map((part, index) =>
        'text' in part ? (
          part.text
        ) : part.icon ? (
          <Icon key={index} name={part.icon} size={size} label={decorative ? undefined : ICONS[part.icon].label} />
        ) : (
          <GlyphImage key={index} glyph={part.glyph} size={size} />
        ),
      )}
    </>
  );
}

/**
 * Macht aus einem Symbol-Platz einer Komponente ein Bild: eine Zeichenkette mit dem Namen eines Symbols (`"pokal"`)
 * zeichnet `<Icon>`, eine Zeichenkette mit Emoji (Altbestand) zeichnet `<RichText>` – nie das Systememoji. Alles
 * andere (Elemente, Bilder, Zahlen) bleibt, wie es ist.
 */
export function iconNode(node: ReactNode): ReactNode {
  if (typeof node !== 'string') return node;
  if (node in ICONS) return <Icon name={node as IconName} />;
  return <RichText text={node} decorative />;
}
