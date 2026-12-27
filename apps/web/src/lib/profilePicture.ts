import { DEFAULT_FIGURE, parsePlayerFigure, petIdForAvatar, serializePlayerFigure, withPassPet, type FigureSpec } from '@brett-und-blatt/engine';
import { FIGURE_VIEWS, figureSvg } from '@brett-und-blatt/ui';
import { useSyncExternalStore } from 'react';
import { builtFigure, currentFigure, FIGURE_KEY, useFigure } from './figureStore';
import { passBook } from './passes';
import { passSyncSoon } from './playerPass';

/*
 * Das eine Profilbild je Person: das eigene Begleittier oder die eigene Spielfigur. Die Wahl liegt je Pass unter
 * `brett-und-blatt:profilbild` (`SCOPED_KEYS`, reist im Block `einstellungen`). Die Tierart ist weiter `Profile.avatar`.
 * Wer „Meine Figur“ wählt, erscheint auch in Räumen, Lobby und Party als Figur: Die Wahl geht als `bild:figur` in der
 * Figurbeschreibung mit (`figureForRoom`). Alles, was nur das Avatar-Emoji bekommt (Klasse, Rangliste, Freunde …),
 * zeigt weiter das Tier.
 */

export type ProfileKind = 'pet' | 'figure';

export interface Portrait {
  spec: FigureSpec;
  kind: ProfileKind;
}

export const PICTURE_KEY = 'brett-und-blatt:profilbild';

const listeners = new Set<() => void>();
let version = 0;

const read = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const kindOf = (value: string | null): ProfileKind => (value === 'figure' ? 'figure' : 'pet');

/** Die Wahl des aktiven Passes; Gäste haben immer das Tier. */
export function profileKind(): ProfileKind {
  return passBook.activeIsGuest() ? 'pet' : kindOf(read(PICTURE_KEY));
}

export function saveProfileKind(kind: ProfileKind): void {
  if (passBook.activeIsGuest()) return;
  try {
    window.localStorage.setItem(PICTURE_KEY, kind);
  } catch {
    // Ohne Speicher gilt die Wahl nicht über das Neuladen hinaus.
  }
  version++;
  for (const listener of listeners) listener();
  passSyncSoon();
}

/** Zeichnet neu, sobald sich die Wahl ändert. */
export function useProfileKind(): ProfileKind {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => version,
  );
  return profileKind();
}

/** Das Tier eines anderen: nur aus dem Bild, ohne erfundene Figur. */
export function petPortrait(avatar: string): Portrait | null {
  return petIdForAvatar(avatar) ? { spec: withPassPet(DEFAULT_FIGURE, avatar), kind: 'pet' } : null;
}

/** Das eigene Profilbild zu `avatar` (Tier mit eigenem Fell und Zubehör, oder die Figur). */
export function ownPortrait(avatar: string, kind: ProfileKind = profileKind(), figure: FigureSpec = currentFigure()): Portrait | null {
  if (kind === 'figure') return { spec: withPassPet(figure, avatar), kind };
  return petIdForAvatar(avatar) ? { spec: withPassPet(figure, avatar), kind } : null;
}

/** Profilbild eines Passes auf diesem Gerät: der aktive unter den gewohnten Schlüsseln, die übrigen beiseite. */
export function passPortrait(entry: { id: string; avatar: string; guest?: boolean }): Portrait | null {
  if (entry.id === passBook.activeId()) return ownPortrait(entry.avatar);
  const stash = (key: string) => read(`brett-und-blatt:pass:${entry.id}:${key}`);
  const kind = entry.guest ? 'pet' : kindOf(stash(PICTURE_KEY));
  return ownPortrait(entry.avatar, kind, parsePlayerFigure(stash(FIGURE_KEY)) ?? DEFAULT_FIGURE);
}

/**
 * Die Figur, wie sie an Raum und Party geht (#1587): wenn „im Raum zeigen“ an ist oder die Figur das Profilbild ist
 * (dann mit `bild:figur`, auch ohne selbst gebaute Figur). Gäste haben immer das Tier.
 */
export function figureForRoom(): string | undefined {
  const asPicture = profileKind() === 'figure';
  if (!asPicture && !builtFigure()?.inRoom) return undefined;
  return serializePlayerFigure({ ...currentFigure(), asPicture });
}

/** Profilbild einer anderen Person im Raum oder in der Party: ihre Figur nur, wenn sie diese als Bild gewählt hat, sonst ihr Tier. */
export function memberPortrait(avatar: string, figure?: string | null): Portrait | null {
  const spec = parsePlayerFigure(figure);
  return spec?.asPicture ? { spec: withPassPet(spec, avatar), kind: 'figure' } : petPortrait(avatar);
}

/** Bildadresse zu `memberPortrait`, sonst `undefined`. */
export function memberPictureUrl(avatar: string, figure?: string | null): string | undefined {
  const portrait = memberPortrait(avatar, figure);
  return portrait ? portraitUrl(portrait) : undefined;
}

/** Ausschnitt des Bildes: Kopf der Figur bzw. Kopf des Tiers. */
export const portraitView = (kind: ProfileKind): 'face' | 'petPortrait' => (kind === 'figure' ? 'face' : 'petPortrait');

const cache = new Map<string, string>();

/**
 * Standbild als `data:`-Adresse: eine Zeichnung je Aussehen, ohne Animation (auch für lange Listen auf Schulgeräten).
 * `bare`: freigestellt ohne Hintergrund und unbeschnitten (das ganze Tier bzw. der Kopf der Figur), für die Kopfleiste.
 */
export function portraitUrl({ spec, kind }: Portrait, bare = false): string {
  const key = `${kind}|${bare}|${serializePlayerFigure(spec)}`;
  let url = cache.get(key);
  if (!url) {
    const box = FIGURE_VIEWS[bare ? (kind === 'figure' ? 'head' : 'pet') : portraitView(kind)];
    const [x, y, width, height] = box.split(' ').map(Number) as [number, number, number, number];
    const drawing = figureSvg(spec, { person: kind === 'figure', pet: kind === 'pet', idPrefix: 'bild' });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="192" height="192">${bare ? '' : `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#f1e8d4"/>`}${drawing}</svg>`;
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    if (cache.size > 300) cache.clear();
    cache.set(key, url);
  }
  return url;
}

/** Bildadresse zu einem Avatar-Emoji, sonst `undefined` (dann bleibt das Zeichen). `own`: das eigene Profilbild. */
export function pictureUrl(avatar: string, own = false): string | undefined {
  const portrait = own ? ownPortrait(avatar) : petPortrait(avatar);
  return portrait ? portraitUrl(portrait) : undefined;
}

/** Adresse des eigenen Profilbilds, wenn `own`; sonst `undefined` (dann gilt die Zeichnung zum Avatar). Zeichnet bei Änderungen neu. */
export function useOwnPictureUrl(avatar: string, own: boolean): string | undefined {
  const kind = useProfileKind();
  const figure = useFigure();
  const portrait = own ? ownPortrait(avatar, kind, figure) : null;
  return portrait ? portraitUrl(portrait) : undefined;
}
