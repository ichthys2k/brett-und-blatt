import type { ReactNode } from 'react';

/*
 * Hinze der Kater und seine Kätzchen im Dorfbild (#959, Charge 2): `hinze-dorf.webp` und `kaetzchen-dorf.webp` unter
 * `apps/web/src/assets/brezelbach/`; fehlt ein Bild, steht das Emoji da.
 */

const FILES = import.meta.glob<string>('../../assets/brezelbach/*-dorf.webp', { eager: true, query: '?url', import: 'default' });
const byName = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]));

/** Hinze (`kitten` falsch) oder ein Kätzchen (`kitten` wahr); ohne Bild das Emoji. */
export function catArt(kitten: boolean): ReactNode {
  const src = byName.get(kitten ? 'kaetzchen-dorf' : 'hinze-dorf');
  return src ? <img className="bzb-cat-img" src={src} alt="" decoding="async" draggable={false} /> : <span aria-hidden="true">{kitten ? '🐱' : '🐈'}</span>;
}
