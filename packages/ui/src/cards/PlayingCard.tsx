import {
  cardKennungCandidates,
  cardName,
  cardRank,
  cardSuit,
  isJoker,
  rankLabel,
  type CardId,
  type DeckStyle,
  type PlayingCardOverride,
  type Suit,
} from '@brett-und-blatt/engine';
import { useId, type CSSProperties, type MouseEventHandler } from 'react';
import { CardBack, type CardBackProps } from './CardBack';
import { useCardCosmetics } from './CardCosmeticsContext';
import { GameCard } from './GameCard';
import { portraitUrl, useCardPortraits } from './portraits';
import { useInspectProps } from '../inspect/CardInspect';

export type { DeckStyle };

/** Hintergrundfarbe je Farbe im Stil „einfache Farben“ (wie bei Uno) und passende Schriftfarbe. */
const SIMPLE_COLORS: Record<Suit, { bg: string; fg: string }> = {
  H: { bg: '#d32f2f', fg: '#fff' },
  D: { bg: '#fbc02d', fg: '#1f2328' },
  S: { bg: '#1565c0', fg: '#fff' },
  C: { bg: '#2e7d32', fg: '#fff' },
};

/** Farbzeichen als SVG-Pfade (Feld 0–100) */
export function SuitShape({
  suit,
  deckStyle = 'four-color',
  x = 0,
  y = 0,
  size = 100,
}: {
  suit: Suit;
  deckStyle?: DeckStyle;
  x?: number;
  y?: number;
  size?: number;
}) {
  const scale = size / 100;
  const isGermanic = deckStyle === 'bavarian' || deckStyle === 'german';

  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Herz: Französisch wie Deutsch/Bayerisch gleich */}
      {suit === 'H' && <path d="M50 90C20 66 4 49 4 30 4 14 16 4 30 4c10 0 17 6 20 14 3-8 10-14 20-14 14 0 26 10 26 26 0 19-16 36-46 60z" />}

      {/* Karo (französisch) vs. Schellen (deutsch/bayerisch) */}
      {suit === 'D' &&
        (!isGermanic ? (
          <path d="M50 2 86 50 50 98 14 50z" />
        ) : (
          /* Schelle: runde Glocke mit Aufhängung und Schallschlitz */
          <g>
            <circle cx="50" cy="18" r="8" fill="none" stroke="currentColor" strokeWidth="6" />
            <circle cx="50" cy="56" r="38" />
            <line x1="22" y1="64" x2="78" y2="64" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
            <circle cx="30" cy="64" r="5" fill="#fff" />
            <circle cx="70" cy="64" r="5" fill="#fff" />
          </g>
        ))}

      {/* Pik (französisch) vs. Gras/Grün (deutsch/bayerisch) */}
      {suit === 'S' &&
        (!isGermanic ? (
          <path d="M50 4c30 26 46 40 46 57 0 15-11 23-23 23-9 0-16-4-20-11 1 10 5 17 12 23H35c7-6 11-13 12-23-4 7-11 11-20 11C15 84 4 76 4 61 4 44 20 30 50 4z" />
        ) : (
          /* Grasblatt: spitz zulaufendes Laubblatt mit Mittelrippe */
          <g>
            <path d="M50 6 C25 24 18 52 32 78 C38 88 44 94 50 96 C56 94 62 88 68 78 C82 52 75 24 50 6 Z" />
            <path d="M50 26 L50 92" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
          </g>
        ))}

      {/* Kreuz (französisch) vs. Eichel (deutsch/bayerisch) */}
      {suit === 'C' &&
        (!isGermanic ? (
          <>
            <circle cx="50" cy="27" r="21" />
            <circle cx="26" cy="58" r="21" />
            <circle cx="74" cy="58" r="21" />
            <path d="M45 50c0 22-4 34-12 46h34c-8-12-12-24-12-46z" />
          </>
        ) : (
          /* Eichel: Hütchen oben mit Stiel und Eichelkörper unten */
          <g>
            <rect x="47" y="6" width="6" height="16" rx="2" />
            <path d="M26 30 C26 22 74 22 74 30 L76 38 C76 40 24 40 24 38 Z" />
            <path d="M28 40 C28 68 40 92 50 96 C60 92 72 68 72 40 Z" />
          </g>
        ))}
    </g>
  );
}

export function cardSuitColor(suit: Suit, deckStyle: DeckStyle = 'french'): string {
  if (deckStyle === 'simple') return SIMPLE_COLORS[suit].bg;

  if (deckStyle === 'four-color') {
    switch (suit) {
      case 'C':
        return 'var(--bub-card-black, #1f2328)'; // Kreuz: Schwarz
      case 'S':
        return '#2e7d32'; // Pik: Grün
      case 'H':
        return 'var(--bub-card-red, #c62828)'; // Herz: Rot
      case 'D':
        return '#d97706'; // Karo: Goldgelb
    }
  }

  if (deckStyle === 'bavarian' || deckStyle === 'german') {
    switch (suit) {
      case 'C':
        return '#5d4037'; // Eichel: Braun
      case 'S':
        return '#2e7d32'; // Gras: Grün
      case 'H':
        return 'var(--bub-card-red, #c62828)'; // Herz: Rot
      case 'D':
        return '#d97706'; // Schellen: Goldgelb
    }
  }

  // french standard: Rot für H/D, Schwarz für C/S
  return suit === 'H' || suit === 'D' ? 'var(--bub-card-red, #c62828)' : 'var(--bub-card-black, #1f2328)';
}

export function getRankLabel(rank: number, deckStyle: DeckStyle = 'french'): string {
  if (deckStyle === 'bavarian') {
    if (rank === 1) return 'S'; // Sau
    if (rank === 11) return 'U'; // Unter
    if (rank === 12) return 'O'; // Ober
    if (rank === 13) return 'K'; // König
  }
  if (deckStyle === 'german') {
    if (rank === 1) return 'A'; // Ass / Daus
    if (rank === 11) return 'U'; // Unter
    if (rank === 12) return 'O'; // Ober
    if (rank === 13) return 'K'; // König
  }
  return rankLabel(rank);
}

export interface PlayingCardProps {
  /** Die Karte – oder null für eine verdeckte Karte. */
  card: CardId | null;
  /** Optionale Kennzeichnung als verdeckte Karte (auch wenn card angegeben ist). */
  faceDown?: boolean;
  /** Eigener Kartenrücken für verdeckte Karten (überschreibt Standard/Context). */
  cardBackProps?: CardBackProps;
  selected?: boolean;
  /** Hervorhebung, z. B. als mögliches Ziel oder als Tipp. */
  highlight?: 'target' | 'hint' | null;
  onClick?: MouseEventHandler<HTMLElement>;
  className?: string;
  style?: CSSProperties;
  /** Text für Screenreader, falls abweichend vom Kartennamen. */
  label?: string;
  deckStyle?: DeckStyle;
  /** Optionale Animation (z. B. 'drop' beim Ausspielen, 'shake' bei Erschütterung, 'deal' beim Austeilen). */
  anim?: 'drop' | 'shake' | 'deal' | null;
  /**
   * Bildkarten: das Porträt füllt die ganze Karte, Wert und Farbe sitzen nur in den Ecken auf einem
   * hellen Schild (Narrenhof, #115). Ohne Angabe bleibt das Porträt in der Mitte gerahmt.
   */
  fullPortrait?: boolean;
  /**
   * Dynamische Funktionsbeschreibung oder Untertitel für die Karte
   * (z. B. aus cardDescriptionProvider / runtimeFields.SpielHinweis).
   */
  description?: string;
}

/**
 * Eine Spielkarte (französisches, 4-farbiges oder bayerisch/deutsches Blatt).
 * Die Größe bestimmt die umgebende Breite (Seitenverhältnis 5:7); Vorderseiten werden als SVG gezeichnet.
 * Unterstützt Anki-Overrides (Bilder, Rahmen, Namen) aus einem aktiven Anki-Spielblatt-Paket
 * sowie dynamische Spielhinweise (runtimeFields.SpielHinweis).
 */
export function PlayingCard({
  card,
  faceDown = false,
  cardBackProps,
  selected,
  highlight,
  onClick,
  className = '',
  style,
  label,
  deckStyle = 'four-color',
  anim,
  fullPortrait,
  description,
}: PlayingCardProps) {
  const cosmetics = useCardCosmetics();
  const animClass = anim ? `bub-animate-${anim}` : '';
  const isDown = card === null || faceDown;

  // Prüfen auf Anki-Overrides über useCardCosmetics()
  const candidates = card ? cardKennungCandidates(card, deckStyle) : [];
  const override = card && !isDown
    ? candidates.reduce<PlayingCardOverride | undefined>(
        (found, k) => found ?? cosmetics.playingCardOverrides?.[k] ?? cosmetics.getCardOverride?.(k),
        undefined,
      )
    : undefined;

  // Großansicht (#422) nur auf Wunsch (Rechtsklick, Taste i, lange drücken), nie beim Überfahren: Beim
  // schnellen Spielen stört sie sonst. Gezeigt werden Porträt der Bildkarte und Kartenhinweis.
  const inspectPortrait = !isDown && card ? override?.image || portraitUrl(card, deckStyle) : undefined;
  const inspect = useInspectProps(
    !isDown && card && (description || inspectPortrait)
      ? () => ({
          title: override?.name ?? cardName(card),
          image: inspectPortrait ? { src: inspectPortrait, aspect: 4 / 5 } : undefined,
          lines: description ? [description] : undefined,
        })
      : undefined,
    {},
    { hover: false },
  );

  const frameClass = override?.frame ? `bub-card-frame--${override.frame}` : '';
  const classes = `bub-card ${selected ? 'bub-card-selected' : ''} ${highlight ? `bub-card-${highlight}` : ''} ${onClick ? 'bub-card-clickable' : ''} ${animClass} ${frameClass} ${className}`.trim();

  // Falls ein vollständiges Anki-HTML vorgerendert bereitliegt, direkt GameCard verwenden
  if (!isDown && override?.ankiFront) {
    return (
      <GameCard
        ankiFront={override.ankiFront}
        selected={selected}
        playable={highlight === 'target' || highlight === 'hint'}
        onClick={onClick}
        label={label ?? (description ? `${override.name ?? cardName(card)} – ${description}` : (override.name ?? cardName(card)))}
        className={`${animClass} ${className}`.trim()}
        style={style}
      />
    );
  }

  const effectiveCardBackProps: CardBackProps | undefined = cardBackProps ?? (cosmetics.tableCardBack ? { design: cosmetics.tableCardBack } : undefined);
  const content = isDown ? (
    <CardBack {...effectiveCardBackProps} />
  ) : (
    <CardFace
      card={card}
      deckStyle={deckStyle}
      fullPortrait={fullPortrait}
      override={override}
      description={description}
    />
  );

  const baseName = override?.name ?? (isDown ? 'verdeckte Karte' : cardName(card));
  const fullLabel = label ?? (description && !isDown ? `${baseName} – ${description}` : baseName);
  const titleText = description || undefined;

  return onClick ? (
    <button
      type="button"
      className={classes}
      style={style}
      onClick={onClick}
      title={titleText}
      aria-label={fullLabel}
      aria-pressed={selected || undefined}
      {...inspect}
    >
      {content}
    </button>
  ) : (
    <span className={classes} style={style} role="img" title={titleText} aria-label={fullLabel} {...inspect}>
      {content}
    </span>
  );
}

function CardFace({
  card,
  deckStyle = 'four-color',
  fullPortrait,
  override,
  description,
}: {
  card: CardId;
  deckStyle?: DeckStyle;
  fullPortrait?: boolean;
  override?: PlayingCardOverride;
  description?: string;
}) {
  // Vor den frühen Rückgaben: Hooks laufen in jedem Durchgang, auch bei einem Joker.
  const portraitsOn = useCardPortraits();
  const clipId = useId();

  if (isJoker(card)) {
    const jokerColor = '#7c3aed';
    const corner = (
      <>
        <text x="14" y="44" fontSize="36" fontWeight="800" fontFamily="system-ui, sans-serif" fill={jokerColor}>
          J
        </text>
        <text x="14" y="60" fontSize="16" fontWeight="700" fontFamily="system-ui, sans-serif" fill={jokerColor}>
          ★
        </text>
      </>
    );
    const jokerTitle = override?.name ?? 'JOKER';
    return (
      <svg viewBox="0 0 250 350" className="bub-card-face bub-card-joker" aria-hidden="true">
        <rect x="2" y="2" width="246" height="346" rx="20" fill="#fff" stroke="#c9c2b6" strokeWidth="3" />
        <rect x="10" y="10" width="230" height="330" rx="14" fill="none" stroke={jokerColor} strokeWidth="1.5" strokeDasharray="4 3" opacity="0.6" />
        <g>{corner}</g>
        <g transform="rotate(180 125 175)">{corner}</g>
        <g transform="translate(125 155)">
          <path
            d="M-55 20 C-65 -25 -25 -50 0 -25 C25 -50 65 -25 55 20 C35 30 -35 30 -55 20 Z"
            fill={jokerColor}
          />
          <path
            d="M0 -25 C-15 -75 0 -85 0 -85 C0 -85 15 -75 0 -25 Z"
            fill="#d97706"
          />
          <path
            d="M-40 2 C-70 -20 -80 -5 0 10 Z"
            fill="#dc2626"
          />
          <path
            d="M40 2 C70 -20 80 -5 0 10 Z"
            fill="#2563eb"
          />
          <circle cx="0" cy="-86" r="6" fill="#facc15" stroke="#78350f" strokeWidth="1.5" />
          <circle cx="-68" cy="-12" r="5" fill="#facc15" stroke="#78350f" strokeWidth="1.5" />
          <circle cx="68" cy="-12" r="5" fill="#facc15" stroke="#78350f" strokeWidth="1.5" />
          <path
            d="M-48 18 Q0 32 48 18 Q0 24 -48 18 Z"
            fill="#facc15"
          />
        </g>
        <text x="125" y="222" fontSize="28" fontWeight="800" fontFamily="system-ui, sans-serif" textAnchor="middle" fill={jokerColor} letterSpacing="4">
          {jokerTitle}
        </text>
      </svg>
    );
  }

  const suit = cardSuit(card);
  const rank = cardRank(card);
  const label = getRankLabel(rank, deckStyle);
  const simple = deckStyle === 'simple';
  const color = simple ? SIMPLE_COLORS[suit].fg : cardSuitColor(suit, deckStyle);
  const defaultPortrait = portraitsOn ? portraitUrl(card, deckStyle) : undefined;
  // Anki-Override-Bild hat Vorrang vor Standard-Porträt
  const portrait = override?.image || defaultPortrait;
  // Rahmen-Styling aus Anki-Override
  const frameColor =
    override?.frame === 'gold' || override?.frame === 'gold-barock'
      ? '#ca8a04'
      : override?.frame === 'wood-tavern'
        ? '#78350f'
        : override?.frame === 'emerald'
          ? '#059669'
          : override?.frame === 'crimson'
            ? '#b91c1c'
            : override?.frame && override.frame.startsWith('#')
              ? override.frame
              : null;

  if (portrait && fullPortrait) {
    // Porträt über die ganze Karte; Wert und Farbe stehen in den Ecken auf einem hellen Schild in der Farbe der Kartenfarbe.
    const badge = (
      <>
        <rect x="6" y="6" width="66" height="94" rx="12" fill="#fff" fillOpacity="0.93" stroke={frameColor ?? color} strokeWidth="3" />
        <g fill={color}>
          <text x="39" y="52" fontSize="46" fontWeight="700" fontFamily="system-ui, sans-serif" textAnchor="middle">
            {label}
          </text>
          <SuitShape suit={suit} deckStyle={deckStyle} x={25} y={59} size={28} />
        </g>
      </>
    );
    return (
      <svg viewBox="0 0 250 350" className="bub-card-face" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <rect x="2" y="2" width="246" height="346" rx="20" />
          </clipPath>
        </defs>
        <rect x="2" y="2" width="246" height="346" rx="20" fill="#fff" />
        <image href={portrait} x="0" y="0" width="250" height="350" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} />
        <rect x="2" y="2" width="246" height="346" rx="20" fill="none" stroke={frameColor ?? color} strokeWidth="4" />
        {frameColor && (
          <rect x="6" y="6" width="238" height="338" rx="16" fill="none" stroke="#fde047" strokeWidth="1.5" strokeDasharray="4 2" />
        )}
        {badge}
        <g transform="rotate(180 125 175)">{badge}</g>
      </svg>
    );
  }

  if (portrait) {
    // Bildkarte oder Anki-Kartenbild: Index in den Ecken, Porträt in der Mitte mit Rahmen.
    const corner = (
      <>
        {/* Einstellige Kürzel größer, damit sie auch am Handy lesbar bleiben; „10“ (Anki-Bild) passt nur kleiner neben das Bild. */}
        <text x="8" y="56" fontSize={label.length > 1 ? 40 : 58} fontWeight="700" fontFamily="system-ui, sans-serif">
          {label}
        </text>
        <SuitShape suit={suit} deckStyle={deckStyle} x={9} y={66} size={34} />
      </>
    );
    return (
      <svg viewBox="0 0 250 350" className="bub-card-face" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <rect x="50" y="22" width="150" height="306" rx="10" />
          </clipPath>
        </defs>
        <rect x="2" y="2" width="246" height="346" rx="20" fill="#fff" stroke={frameColor ?? '#c9c2b6'} strokeWidth={frameColor ? '4' : '3'} />
        {frameColor && (
          <rect x="6" y="6" width="238" height="338" rx="16" fill="none" stroke={frameColor} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.7" />
        )}
        <g fill={color}>
          {corner}
          <g transform="rotate(180 125 175)">{corner}</g>
        </g>
        <image href={portrait} x="-5" y="22" width="260" height="306" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} />
        <rect x="50" y="22" width="150" height="306" rx="10" fill="none" stroke={frameColor ?? color} strokeWidth="4" />
        {override?.name && (
          <g>
            <rect x="54" y="296" width="142" height="26" rx="5" fill="#ffffff" fillOpacity="0.88" />
            <text x="125" y="314" fontSize="13" fontWeight="700" fontFamily="system-ui, sans-serif" textAnchor="middle" fill="#1f2328">
              {override.name}
            </text>
          </g>
        )}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 250 350" className="bub-card-face" aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="246"
        height="346"
        rx="20"
        fill={simple ? SIMPLE_COLORS[suit].bg : '#fff'}
        stroke={frameColor ?? (simple ? 'rgba(0,0,0,.35)' : '#c9c2b6')}
        strokeWidth={frameColor ? '4' : '3'}
      />
      {frameColor && (
        <rect x="6" y="6" width="238" height="338" rx="16" fill="none" stroke={frameColor} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.7" />
      )}
      <g fill={color}>
        <text x="20" y="72" fontSize="70" fontWeight="700" fontFamily="system-ui, sans-serif" letterSpacing="-4">
          {label}
        </text>
        <SuitShape suit={suit} deckStyle={deckStyle} x={22} y={84} size={44} />
        <g transform="rotate(180 125 175)">
          <text x="20" y="72" fontSize="70" fontWeight="700" fontFamily="system-ui, sans-serif" letterSpacing="-4">
            {label}
          </text>
          <SuitShape suit={suit} deckStyle={deckStyle} x={22} y={84} size={44} />
        </g>
        {rank > 10 ? (
          <>
            <text x="125" y="200" fontSize="120" fontWeight="700" fontFamily="Georgia, serif" textAnchor="middle">
              {label}
            </text>
            <SuitShape suit={suit} deckStyle={deckStyle} x={100} y={220} size={50} />
          </>
        ) : (
          <SuitShape suit={suit} deckStyle={deckStyle} x={rank === 1 ? 55 : 70} y={rank === 1 ? 105 : 120} size={rank === 1 ? 140 : 110} />
        )}
        {override?.name && (
          <text x="125" y="320" fontSize="14" fontWeight="700" fontFamily="system-ui, sans-serif" textAnchor="middle" fill="#1f2328">
            {override.name}
          </text>
        )}
      </g>
    </svg>
  );
}

