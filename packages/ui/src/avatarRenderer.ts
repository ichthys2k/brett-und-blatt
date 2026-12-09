import type { ReactNode } from 'react';

/**
 * Wie ein Avatar gezeichnet wird: Standard ist der Text (Emoji). Die Web-App meldet hier ihre Darstellung mit
 * gemaltem Bild an (#312), damit der gemeinsame Spielerchip sie nutzt, ohne die Bilder zu kennen.
 */
let renderer: ((avatar: string) => ReactNode) | null = null;

export function setAvatarRenderer(next: ((avatar: string) => ReactNode) | null): void {
  renderer = next;
}

export function renderAvatar(avatar: string): ReactNode {
  return renderer ? renderer(avatar) : avatar;
}

/**
 * Bewegter Clip über einem Avatar: im Spielverlauf die ruhige Tier-Schleife (#1395), nach Partieende ggf. ein
 * Gefühls-Clip (#1420). Die Web-App meldet hier, wie er gezeichnet wird; ohne Anmeldung oder Clip bleibt das Standbild.
 */
let moodRenderer: ((avatar: string, mood: string | undefined) => ReactNode) | null = null;

export function setAvatarMoodRenderer(next: ((avatar: string, mood: string | undefined) => ReactNode) | null): void {
  moodRenderer = next;
}

export function renderAvatarMood(avatar: string, mood: string | undefined): ReactNode {
  return moodRenderer && avatar ? moodRenderer(avatar, mood) : null;
}

/**
 * Bild zu einem Avatar für die Großansicht des Spielerchips (#422). Die Web-App meldet hier ihre gemalten
 * Avatare an; ohne Bild bleibt der Chip ohne Großansicht.
 */
let imageResolver: ((avatar: string) => string | undefined) | null = null;

export function setAvatarImageResolver(next: ((avatar: string) => string | undefined) | null): void {
  imageResolver = next;
}

export function avatarImageOf(avatar: string): string | undefined {
  return imageResolver ? imageResolver(avatar) : undefined;
}

/**
 * Avatar-Rahmen (#598): vier Bilder mit freiem Loch in der Mitte. `hole` ist der Durchmesser des Lochs in Anteilen der
 * Bildbreite (gemessen an den Bildern); der Rahmen wird so groß gezeichnet, dass das Loch genau den Avatar umschließt,
 * und ragt nach außen über ihn hinaus. Die Bild-URLs meldet die Web-App an (`setFrameImageResolver`).
 */
export const AVATAR_FRAMES = {
  efeu: { label: 'Efeu', hole: 0.61 },
  sterne: { label: 'Sterne', hole: 0.57 },
  laterne: { label: 'Laterne', hole: 0.6 },
  aehren: { label: 'Ähren', hole: 0.52 },
} as const;

export type AvatarFrameId = keyof typeof AVATAR_FRAMES;

export const AVATAR_FRAME_IDS = Object.keys(AVATAR_FRAMES) as AvatarFrameId[];

/** Ist die Kennung einer der vier Rahmen? Alles andere zeigt keinen Rahmen. */
export function isAvatarFrame(value: unknown): value is AvatarFrameId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(AVATAR_FRAMES, value);
}

/** Kantenlänge des Rahmenbildes in Einheiten des Avatars (Durchmesser 1): Avatar geteilt durch den Lochanteil. */
export function frameScale(frame: AvatarFrameId): number {
  return 1 / AVATAR_FRAMES[frame].hole;
}

let frameResolver: ((frame: AvatarFrameId) => string | undefined) | null = null;

export function setFrameImageResolver(next: ((frame: AvatarFrameId) => string | undefined) | null): void {
  frameResolver = next;
}

export function frameImageOf(frame: string | undefined): string | undefined {
  return frame && isAvatarFrame(frame) && frameResolver ? frameResolver(frame) : undefined;
}
