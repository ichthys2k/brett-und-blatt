import type { ClockReading } from '@brett-und-blatt/engine';
import type { ReactNode } from 'react';
import { avatarImageOf } from './avatarRenderer';
import { clockTone } from './clockTone';

export interface PlayerPortraitProps {
  /** Avatar-Kennung des Spielers (Emoji oder `bot:<kennung>`). */
  avatar: string;
  /** Bildadresse statt der Zeichnung zu `avatar` (das eigene Profilbild). */
  picture?: string;
  /** Durchmesser in px. */
  size: number;
  clock?: ClockReading | null;
  /** Platzzeichen des Spiels; sitzt als kleine Plakette unten rechts am Bild. */
  symbol?: ReactNode;
  label?: string;
}

/** Innenabstand des Platzzeichens im Abzeichen in px (12 % der Abzeichen-Größe, #605). */
export function portraitBadgePadding(badge: number): number {
  return Math.round(badge * 0.12);
}

const RADIUS = 47;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Ein Spieler als rundes Profilbild mit Uhr-Ring und Platzzeichen (#491). */
export function PlayerPortrait({ avatar, picture, size, clock = null, symbol, label }: PlayerPortraitProps) {
  const image = picture ?? avatarImageOf(avatar);
  const running = clock && clock.kind !== 'none';
  const fraction = running ? Math.max(0, Math.min(1, clock.fraction)) : 1;
  const badge = Math.max(18, Math.round(size * 0.3));
  return (
    <span className="bub-portrait" role={label ? 'img' : undefined} aria-label={label} data-tone={clockTone(clock)} style={{ width: size, height: size }}>
      {image ? (
        <img className="bub-portrait-img" src={image} alt="" draggable={false} decoding="async" />
      ) : (
        <span className="bub-portrait-emoji" style={{ fontSize: size * 0.55 }} aria-hidden="true">
          {avatar.startsWith('bot:') ? '🤖' : avatar}
        </span>
      )}
      <svg className="bub-portrait-ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle className="bub-portrait-track" cx="50" cy="50" r={RADIUS} />
        {running ? <circle className="bub-portrait-bar" cx="50" cy="50" r={RADIUS} strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - fraction)} transform="rotate(-90 50 50)" /> : null}
      </svg>
      {symbol ? (
        // Innenabstand in px aus der Abzeichen-Größe: Prozent bezöge sich auf die Breite des Bilds und ließe nur 2 px übrig (#605).
        <span className="bub-portrait-badge" style={{ width: badge, height: badge, padding: portraitBadgePadding(badge) }}>
          {symbol}
        </span>
      ) : null}
    </span>
  );
}
