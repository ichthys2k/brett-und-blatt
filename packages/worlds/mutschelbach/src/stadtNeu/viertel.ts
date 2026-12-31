/*
 * Die Stadt neu (Testschalter `stadt=neu`, #2577): Die Stadt wird weitläufiger (`raum.ts`: Füllhäuser weg, Brettgasse
 * breiter, Glockenlauf vor der Mauer). Das Wirtshausviertel an der Brettgasse ist geschlossen: Mauern füllen die Lücken
 * zwischen den Häusern, an beiden Enden der Gasse steht ein Torhaus mit geknicktem Durchgang (äußeres Tor im Süden,
 * inneres im Norden), sodass man nicht geradeaus hindurchsieht. Ohne Schalter bleibt die Welt, wie sie ist. Rein,
 * ohne three und DOM.
 */
import { Bau, satteldach } from '../bau';
import { mitBlockern, type Welt } from '../welt';
import { GASSE_NORD, GASSE_SUED, raeume, vorDerMauer } from './raum';
import { stadtNeuAn } from './an';

export { stadtNeuAn };
export { LAUF_PLATZ } from './raum';

const CASTLE = 'castle-kit';
const TOWN = 'fantasy-town-kit';
/** Höhe der neuen Mauern in Metern: über dem Auge der gewöhnlichen Kamera (`SIEB_AUGE_MAX`). */
export const MAUER_HOCH = 6.2;
/** Dicke der Mauern. */
const DICKE = 0.6;
/** Unterkante des Torsturzes: Reiter samt Kamera passen darunter durch. */
const STURZ = 3.8;

/** Innenraum der Gasse: Nur von hier aus darf etwas weggelassen werden. */
export const VIERTEL_INNEN = { x0: -53.5, z0: -38.9, x1: -4.5, z1: -20.4 } as const;

/** Hausfronten der breiteren Brettgasse (Mitte der Füllmauern zwischen den Häusern). */
const NORD = GASSE_NORD;
const SUED = GASSE_SUED;

/** Lücken zwischen den Häusern, als Spannen in x (mit etwas Überstand in die Häuser). */
const LUECKEN_NORD: readonly (readonly [number, number])[] = [[-53.8, -51.2], [-44.8, -43.2], [-36.8, -35.2], [-28.8, -27.2], [-20.8, -19.2]];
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
  { x: -4.2, z0: -30.3, z1: -19.9, von: -24.2, bis: -20.4 },
  { x: -9.4, z0: -30.2, z1: -20, von: -29.4, bis: -24.8 },
  // Westen, zum Gang an der Stadtmauer.
  { x: -53.8, z0: -39.5, z1: -19.8, von: -24.2, bis: -20.4 },
  { x: -50.2, z0: -39, z1: -20, von: -35.6, bis: -31 },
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
  // Vom letzten Haus der Nordzeile hinüber zur Westwand des Gasthauses, das nicht mitgerückt ist.
  mauer(b, -12.8, NORD - DICKE / 2, -12.2, -36.6);
  for (const [x0, x1] of LUECKEN_SUED) mauer(b, x0, SUED - DICKE / 2, x1, SUED + DICKE / 2);
  for (const t of TORE_NEU) {
    b.from = 'viertel-wirtshaus-tor';
    const [a, c] = [t.x - DICKE / 2, t.x + DICKE / 2];
    if (t.von > t.z0) mauer(b, a, t.z0, c, t.von);
    if (t.bis < t.z1) mauer(b, a, t.bis, c, t.z1);
    // Sturz über der Öffnung: nur gezeichnet, kein Hindernis am Boden.
    mauer(b, a, t.von, c, t.bis, STURZ, false);
    // Zwei vorspringende Torpfosten mit Helm und ein hölzerner Bogen unter dem Sturz, damit man das Tor als Tor erkennt.
    const breite = t.bis - t.von;
    const mz = (t.von + t.bis) / 2;
    if (breite < 5) {
      for (const z of [t.von - 0.3, t.bis + 0.3]) {
        b.put(CASTLE, 'wall', [t.x, 0, z], 0, [DICKE + 0.5, (MAUER_HOCH + 0.6) / 1.31, 0.6]);
        b.put(CASTLE, 'tower-square-top-roof-high', [t.x, MAUER_HOCH + 0.6, z], 0, DICKE + 0.6);
      }
    }
    delete b.stoff;
    if (breite < 5) {
      b.put(TOWN, 'wall-wood-arch-top', [c - 1.08, 0, mz], 0, [2.4, STURZ, breite]);
      b.put(TOWN, 'wall-wood-arch-top', [a + 1.08, 0, mz], 180, [2.4, STURZ, breite]);
    }
    satteldach(b, TOWN, 'roof-high', a - 0.1, t.z0, c + 0.1, t.z1, MAUER_HOCH, 0.9);
    b.stoff = 'kalk';
  }
  delete b.stoff;
  // Das Pflaster der Gasse reicht bis an die Südzeile, damit die Durchgänge nicht über Gras führen.
  b.from = 'viertel-wirtshaus-pflaster';
  for (const [x0, x1] of [[-9.4, -3.6], [-54, -50.2]] as const) b.put(TOWN, 'road', [(x0 + x1) / 2, 0.035, -21.6], 0, [x1 - x0, 1, 3]);
  // Die breitere Gasse ist von Front zu Front gepflastert.
  for (let x = -46; x <= -8; x += 7.6) {
    b.put(TOWN, 'road', [x, 0.03, -35.8], 0, [7.8, 1, 6.8]);
    b.put(TOWN, 'road', [x, 0.03, -21.5], 0, [7.8, 1, 2.8]);
  }
  // Auf der gewonnenen Fläche: Bäume und Bänke entlang der Nordzeile.
  for (const x of [-44, -28.2, -16.8]) b.put(TOWN, 'tree', [x, 0, -36.6], 0, 2.6, true);
  for (const x of [-39.8, -22.4]) b.put(TOWN, 'stall-bench', [x, 0, -37.6], 0, 2);
  b.from = 'viertel-wirtshaus-schmuck';
  // Fahnen am äußeren Tor zur Hauptstraße.
  for (const z of [-25.6, -28.8]) b.put(TOWN, 'banner-green', [-3.6, 2.6, z], 0, 2.4);
  return b;
}

export function mitNeuerStadt(welt: Welt, an: boolean): Welt {
  if (!an) return welt;
  const b = viertelBau();
  const w = vorDerMauer(raeume(welt));
  return mitBlockern({ ...w, teile: [...w.teile, ...b.teile] }, [...w.blocker, ...b.blocker]);
}
