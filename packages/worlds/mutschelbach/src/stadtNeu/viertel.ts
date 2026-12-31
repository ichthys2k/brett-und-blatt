/*
 * Die Stadt neu, erster Probeabschnitt (Testschalter `stadt=neu`, #2577): Das Wirtshausviertel an der Brettgasse wird
 * geschlossen. Mauern füllen die Lücken zwischen den Häusern, an beiden Enden der Gasse steht ein Torhaus mit
 * geknicktem Durchgang (äußeres Tor im Süden, inneres im Norden), sodass man nicht geradeaus hindurchsieht. Es kommen
 * nur Teile dazu; nichts Vorhandenes wird versetzt oder entfernt. Ohne Schalter bleibt die Welt, wie sie ist. Rein,
 * ohne three und DOM.
 */
import { Bau, satteldach } from '../bau';
import { mitBlockern, type Welt } from '../welt';

/** Liest den Testschalter aus der Adresse. */
export const stadtNeuAn = (hash: string): boolean => /[?&]stadt=neu(&|$)/.test(hash);

const CASTLE = 'castle-kit';
const TOWN = 'fantasy-town-kit';
/** Höhe der neuen Mauern in Metern: über dem Auge der gewöhnlichen Kamera (`SIEB_AUGE_MAX`). */
export const MAUER_HOCH = 6.2;
/** Dicke der Mauern. */
const DICKE = 0.6;
/** Unterkante des Torsturzes: Reiter samt Kamera passen darunter durch. */
const STURZ = 3.8;

/** Innenraum der Gasse: Nur von hier aus darf etwas weggelassen werden. */
export const VIERTEL_INNEN = { x0: -53.5, z0: -33.7, x1: -4.5, z1: -20.9 } as const;

/** Hausfronten der Brettgasse (Mitte der Füllmauern zwischen den Häusern). */
const NORD = -34;
const SUED = -20.7;

/** Lücken zwischen den Häusern, als Spannen in x (mit etwas Überstand in die Häuser). */
const LUECKEN_NORD: readonly (readonly [number, number])[] = [[-53.8, -51.2], [-44.8, -43.2], [-36.8, -35.2], [-28.8, -27.2], [-20.8, -19.2], [-12.8, -12.1]];
const LUECKEN_SUED: readonly (readonly [number, number])[] = [[-53.8, -51.2], [-44.8, -43.2], [-36.8, -35.2], [-28.8, -27.2], [-20.8, -19.2], [-12.8, -11.2], [-4.8, -4.0]];

/** Ein Tor quer zur Gasse: Mauer von `z0` bis `z1` bei `x`, mit einer Öffnung von `von` bis `bis`. */
export interface Tor {
  x: number;
  z0: number;
  z1: number;
  von: number;
  bis: number;
}

/** Je Ende ein äußeres Tor (Öffnung im Süden) und dahinter eine Querwand (Öffnung im Norden). */
export const TORE_NEU: readonly Tor[] = [
  // Osten, zur Hauptstraße; die innere Wand steht westlich der Wirtshaustür.
  { x: -4.2, z0: -30.3, z1: -20.6, von: -24.4, bis: -20.9 },
  { x: -9.4, z0: -30.2, z1: -20.6, von: -30.2, bis: -24.9 },
  // Westen, zum Gang an der Stadtmauer.
  { x: -53.8, z0: -34.3, z1: -20.4, von: -24.4, bis: -20.9 },
  { x: -50.2, z0: -33.6, z1: -20.6, von: -33.6, bis: -24.9 },
];

function mauer(b: Bau, x0: number, z0: number, x1: number, z1: number, y0 = 0, solid = true): void {
  b.put(CASTLE, 'wall', [(x0 + x1) / 2, y0, (z0 + z1) / 2], 0, [x1 - x0, (MAUER_HOCH - y0) / 1.31, z1 - z0], solid);
}

/** Alle neuen Teile und Hindernisse. Der Boden der Stadt ist eben (y = 0). */
export function viertelBau(): Bau {
  const b = new Bau();
  b.stoff = 'kalk';
  b.from = 'viertel-wirtshaus-mauer';
  for (const [x0, x1] of LUECKEN_NORD) mauer(b, x0, NORD - DICKE / 2, x1, NORD + DICKE / 2);
  for (const [x0, x1] of LUECKEN_SUED) mauer(b, x0, SUED - DICKE / 2, x1, SUED + DICKE / 2);
  for (const t of TORE_NEU) {
    b.from = 'viertel-wirtshaus-tor';
    const [a, c] = [t.x - DICKE / 2, t.x + DICKE / 2];
    if (t.von > t.z0) mauer(b, a, t.z0, c, t.von);
    if (t.bis < t.z1) mauer(b, a, t.bis, c, t.z1);
    // Sturz über der Öffnung: nur gezeichnet, kein Hindernis am Boden.
    mauer(b, a, t.von, c, t.bis, STURZ, false);
    delete b.stoff;
    satteldach(b, TOWN, 'roof-high', a - 0.1, t.z0, c + 0.1, t.z1, MAUER_HOCH, 0.9);
    b.stoff = 'kalk';
  }
  delete b.stoff;
  // Das Pflaster der Gasse reicht bis an die Südzeile, damit die Durchgänge nicht über Gras führen.
  b.from = 'viertel-wirtshaus-pflaster';
  for (const [x0, x1] of [[-9.4, -3.6], [-54, -50.2]] as const) b.put(TOWN, 'road', [(x0 + x1) / 2, 0.035, -21.9], 0, [x1 - x0, 1, 2]);
  b.from = 'viertel-wirtshaus-schmuck';
  // Fahnen am äußeren Tor zur Hauptstraße.
  for (const z of [-25.2, -28.8]) b.put(TOWN, 'banner-green', [-3.6, 2.6, z], 0, 2.4);
  return b;
}

export function mitNeuerStadt(welt: Welt, an: boolean): Welt {
  if (!an) return welt;
  const b = viertelBau();
  return mitBlockern({ ...welt, teile: [...welt.teile, ...b.teile] }, [...welt.blocker, ...b.blocker]);
}
