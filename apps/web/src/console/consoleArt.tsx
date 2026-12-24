import { isStickerLook } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';

/**
 * Gemalte Bilder für Konsolen-Kacheln (#306, Manifest `scripts/grafik/manifeste/konsole-kacheln.json`): `art(name, emoji)`
 * gibt das Bild für die `art`-Eigenschaft von `KnsTile`; fehlt es, bleibt das Emoji.
 */
const FILES = import.meta.glob<string>('../assets/konsole/*.webp', { eager: true, query: '?url', import: 'default' });

const STICKERS = import.meta.glob<string>('../assets/sticker/konsole/*.svg', { eager: true, query: '?no-inline', import: 'default' });

export type ConsoleArtName =
  | 'online-neu'
  | 'online-code'
  | 'online-taverne'
  | 'helfer-wuerfel'
  | 'helfer-muenze'
  | 'helfer-startspieler'
  | 'helfer-sanduhr'
  | 'helfer-punkte'
  | 'helfer-leben'
  | 'helfer-kampf'
  | 'lernen-notizen'
  | 'lernen-paket'
  | 'galerie-welt'
  | 'galerie-buecher';

export function consoleArt(name: ConsoleArtName, emoji: string): ReactNode {
  const sticker = isStickerLook() ? STICKERS[`../assets/sticker/konsole/${name}.svg`] : undefined;
  const src = sticker ?? FILES[`../assets/konsole/${name}.webp`];
  return src ? <img className="kns-art-painted" src={src} alt="" draggable={false} /> : emoji;
}
