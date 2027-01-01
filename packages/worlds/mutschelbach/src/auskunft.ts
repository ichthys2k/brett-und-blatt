/*
 * Die Auskunft am Markt (Etappe 3 des Wegweiser-Plans): eine Figur, die man „Wo ist …?“ fragt. Nur feste Auswahl, kein
 * Freitext. Die Ziele kommen wie bei den Wegweisern aus den Einträgen der Karte. Rein, ohne three, React und DOM.
 */
import { STADT_NEU } from './stadtNeu/an';
import { kartenEintraege } from './karte/namen';
import { freierStand, wegZiele, type WegZiel } from './wegweiser';
import type { Welt } from './welt';

/** So nah muss man stehen. */
export const AUSKUNFT_NAH = 2.8;
/** Ziele je Seite der Tafel; mehr passt am Handy nicht übereinander. */
export const JE_SEITE = 4;
const WUNSCH = { x: -2.5, z: -12.5 };

export type Gruppe = 'stadt' | 'spiele' | 'laender';
export const GRUPPEN: readonly { id: Gruppe; name: string }[] = [
  { id: 'stadt', name: 'In der Stadt' },
  { id: 'spiele', name: 'Spiele' },
  { id: 'laender', name: 'Länder' },
];

/** Freier Platz der Figur; `null`, wenn dort alles verbaut ist. */
export function auskunftStand(welt: Welt, hoeheAn: (x: number, z: number) => number): readonly [number, number] | null {
  return freierStand(welt, WUNSCH, [], hoeheAn);
}

export function auskunftZiele(welt: Welt, gruppe: Gruppe): WegZiel[] {
  if (gruppe === 'spiele')
    return kartenEintraege(welt).flatMap((e) =>
      // Das Minigolf hat in der neuen Stadt kein Tor; dafür steht der Park selbst da.
      (e.id === 'minigolf' && STADT_NEU) || (e.id.startsWith('portal-') && e.id !== 'portal-bibliothek' && e.id !== 'portal-vr-app') ? [{ id: e.id, name: e.name, x: e.x, z: e.z, zeichen: 'portal' as const, farbe: e.farbe ?? '#8a2c9e' }] : [],
    );
  // Am Markt steht man schon.
  return wegZiele(welt).filter((z) => z.id !== 'viertel-markt' && z.id.startsWith('land-') === (gruppe === 'laender'));
}

/** Eine Seite der Auswahl; `seite` läuft im Kreis. */
export function auskunftSeite(ziele: readonly WegZiel[], seite: number): { ziele: WegZiel[]; mehr: boolean } {
  const seiten = Math.max(1, Math.ceil(ziele.length / JE_SEITE));
  const von = (seite % seiten) * JE_SEITE;
  return { ziele: ziele.slice(von, von + JE_SEITE), mehr: seiten > 1 };
}
