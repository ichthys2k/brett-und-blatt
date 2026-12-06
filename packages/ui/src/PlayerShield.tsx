import { DEFAULT_CREST, parseCrest, type ClockReading } from '@brett-und-blatt/engine';
import type { ReactNode } from 'react';
import { avatarImageOf } from './avatarRenderer';
import { CREST_ORNAMENT_MIN_SIZE, PlayerCrest, PORTRAIT_MEDALLION } from './crest/PlayerCrest';
import { clockTone } from './clockTone';

/** Das Medaillon hat höchstens diesen Durchmesser (px): Bilder werden nie größer als ihre Datei (192 px bei Avataren). */
export const SHIELD_MAX_PORTRAIT = 192;
/** Größter Medaillon-Durchmesser in Schildbreiten (Radius 34 von 100). */
const MEDALLION_PER_WIDTH = 0.68;

export interface PlayerShieldProps {
  /** Avatar-Kennung des Spielers (Emoji oder `bot:<kennung>`). */
  avatar: string;
  /** Wappen als Beschreibung (wie `MemberInfo.crest`); ungültig oder leer → Standardschild. */
  crest?: string;
  /** Breite in px. */
  size: number;
  clock?: ClockReading | null;
  /** Platzzeichen des Spiels; sitzt als kleine Plakette unten rechts am Schild. */
  symbol?: ReactNode;
  label?: string;
  /** Avatar-Rahmen (#598), gezeichnet um das Medaillon. */
  frame?: string;
  /** Liegt rund beschnitten genau über dem Porträt, z. B. ein Gefühls-Clip (#1420); nur mit Porträtbild. */
  overlay?: ReactNode;
}

/** Lage des Porträts im Schild in px (links, oben, Durchmesser), passend zu `PlayerCrest` und seinem Medaillon. */
export function shieldPortraitBox(shield: keyof typeof PORTRAIT_MEDALLION, width: number, ring: boolean): { left: number; top: number; size: number } {
  const { y, r } = PORTRAIT_MEDALLION[shield];
  const inner = r - (ring ? 4 : 2);
  const small = width < CREST_ORNAMENT_MIN_SIZE;
  const [x0, y0, w] = small ? [10, 28, 80] : [0, 0, 100];
  const scale = width / w;
  return { left: (50 - inner - x0) * scale, top: (y - inner - y0) * scale, size: 2 * inner * scale };
}

/** Breite, bei der das Medaillon höchstens `SHIELD_MAX_PORTRAIT` px misst. */
export function shieldWidth(size: number): number {
  return Math.min(size, Math.floor(SHIELD_MAX_PORTRAIT / MEDALLION_PER_WIDTH));
}

/** Innenabstand des Platzzeichens im Abzeichen in px (12 % der Abzeichen-Größe, #605). */
export function shieldBadgePadding(badge: number): number {
  return Math.round(badge * 0.12);
}

/** Ein Spieler als Porträt im Wappenschild mit Uhr-Ring und Platzzeichen (#491). */
export function PlayerShield({ avatar, crest, size, clock = null, symbol, label, frame, overlay }: PlayerShieldProps) {
  const spec = parseCrest(crest) ?? DEFAULT_CREST;
  const width = shieldWidth(size);
  const image = avatarImageOf(avatar);
  const emoji = avatar.startsWith('bot:') ? '🤖' : avatar || spec.animal;
  const ring = clock && clock.kind !== 'none' ? { fraction: clock.fraction, tone: clockTone(clock) } : undefined;
  const badge = Math.max(18, Math.round(width * 0.3));
  const height = width < CREST_ORNAMENT_MIN_SIZE ? (width * 106) / 80 : width * 1.5;
  return (
    <span className="bub-shield" style={{ width, height }}>
      <PlayerCrest spec={spec} size={width} label={label} portrait={image ?? ''} portraitEmoji={emoji} ring={ring} frame={frame} />
      {image && overlay ? (
        <span className="bub-shield-overlay" style={(({ left, top, size: box }) => ({ left, top, width: box, height: box }))(shieldPortraitBox(spec.shield, width, Boolean(ring)))} aria-hidden="true">
          {overlay}
        </span>
      ) : null}
      {symbol ? (
        // Innenabstand in px aus der Abzeichen-Größe: Prozent bezöge sich auf die Breite des Wappens und ließe nur 2 px übrig (#605).
        <span className="bub-shield-badge" style={{ width: badge, height: badge, padding: shieldBadgePadding(badge) }}>
          {symbol}
        </span>
      ) : null}
    </span>
  );
}
