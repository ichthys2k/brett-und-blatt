import { isStickerLook } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';

/*
 * Hinze der Kater und seine Kätzchen im Dorfbild (#959, Charge 2): `hinze-dorf.webp` und `kaetzchen-dorf.webp` unter
 * `apps/web/src/assets/brezelbach/`; fehlt ein Bild, steht das Emoji da.
 */

const FILES = import.meta.glob<string>('../../assets/brezelbach/*-dorf.webp', { eager: true, query: '?url', import: 'default' });
const STICKERS = import.meta.glob<string>('../../assets/sticker/brezelbach/*-dorf.svg', { eager: true, query: '?no-inline', import: 'default' });
const imageOf = (name: string): string | undefined => (isStickerLook() ? STICKERS[`../../assets/sticker/brezelbach/${name}.svg`] : undefined) ?? FILES[`../../assets/brezelbach/${name}.webp`];

/** Hinze (`kitten` falsch) oder ein Kätzchen (`kitten` wahr); ohne Bild das Emoji. */
export function catArt(kitten: boolean): ReactNode {
  const src = imageOf(kitten ? 'kaetzchen-dorf' : 'hinze-dorf');
  return src ? <img className="bzb-cat-img" src={src} alt="" decoding="async" draggable={false} /> : <span aria-hidden="true">{kitten ? '🐱' : '🐈'}</span>;
}
