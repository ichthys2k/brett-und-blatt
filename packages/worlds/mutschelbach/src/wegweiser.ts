import type { MapIconId } from '@brett-und-blatt/hud/light';
import { weltSperren } from './bausperren';
import type { Kollision } from './kollision';
import { kartenEintraege } from './karte/namen';
import { ORTSCHAFTEN } from './ortschaften';
import { LANDSCHAFTSZIELE } from './reiseziele';
import type { Schild } from './schilder';
import { entfernung } from './karte/entfernung';
import { fusswegFest, neuerMerker } from './fuehrung';
import { zeigtAuf } from './route';
import type { Blocker, WeltTeil } from './spec';
import { STADTTEILE } from './stadtteile';
import { STADT_NEU } from './stadtNeu/an';
import { neueViertelEintraege, QUARTIER_FARBEN } from './stadtNeu/karte';
import { QUARTIERE } from './stadtNeu/plan';
import type { Welt } from './welt';

export { zeigtAuf } from './route';

/*
 * Wegweiser der Stadt (Etappe 1 des Wegweiser-Plans): Pfosten mit zugespitzten Brettern, die in Richtung Ziel zeigen.
 * Namen, Lage und Richtung kommen aus den Weltdaten, damit verschobene Ziele von selbst stimmen. Jeder Pfosten sucht sich
 * in der gespielten Welt (samt gebauten Teilen) einen freien Platz nahe seinem Wunschort; gibt es keinen, fällt er weg.
 * Gebautes wird nie verschoben. Rein, ohne three und DOM.
 */

export interface WegZiel {
  id: string;
  name: string;
  x: number;
  z: number;
  zeichen: MapIconId;
  farbe: string;
}

/** Zeichen für Einträge der Karte, die dort nur als Schrift stehen (Länder und Viertel), und eigene für ein paar Orte. */
const ZEICHEN: Record<string, readonly [MapIconId, string?]> = {
  'viertel-markt': ['haus'],
  'viertel-brettgasse': ['tisch'],
  'viertel-abenteuer': ['portal'],
  'viertel-gelehrte': ['stern'],
  'viertel-kirche': ['flagge'],
  // Nur mit `stadt=neu`.
  'viertel-spielgaerten': ['baum'],
  'viertel-tor': ['haus'],
  'ort-rathaus': ['haus', '#d9a441'],
  'ort-laden': ['herz', '#d9a441'],
  'ort-graben': ['berg', '#a0672e'],
  'portal-bibliothek': ['ort', '#d9a441'],
  'land-echaz-auen': ['tropfen'],
  'land-buchenwald': ['baum'],
  'land-sonnensteine': ['berg'],
  'land-streuobstwiese': ['baum'],
  'land-achalm': ['berg'],
  'land-savanne': ['tier'],
  'land-albpass': ['tropfen'],
  'land-bambusberge': ['baum'],
  'land-regenwald': ['baum'],
  'land-wueste': ['stern', '#a8542f'],
  'tor-hoehlen': ['hoehle', '#5d5348'],
  gasthof: ['haus', '#a0522d'],
  boot: ['tropfen', '#2b7bbd'],
  turmplatz: ['flagge', '#8a4b9e'],
  'dorf-pfaeffingen': ['haus'],
  'dorf-entringen': ['haus'],
  'dorf-poltringen': ['haus'],
  'dorf-reusten': ['haus'],
  'dorf-altingen': ['haus'],
  'dorf-breitenholz': ['haus'],
  roseck: ['haus', '#b0503a'],
  minigolf: ['flagge'],
  feldflur: ['baum', '#8a6b2f'],
  'dorf-betzingen': ['haus'],
  'dorf-pfullingen': ['haus'],
  'dorf-metzingen': ['haus'],
  ...Object.fromEntries(ORTSCHAFTEN.filter((o) => o.dorf).map((o) => [`dorf-${o.id}`, ['haus'] as const])),
};

const landFarbe = (id: string): string | undefined => LANDSCHAFTSZIELE.find((l) => `land-${l.id}` === id)?.farbe;

/** Alle Ziele, auf die Wegweiser zeigen: die Einträge der Karte, damit Name und Lage überall gleich sind. */
export function wegZiele(welt: Welt): WegZiel[] {
  // Im Weltmenü stehen die nahen Viertel vor den Orten, die weiten Länder zuletzt.
  const reihe = { viertel: 0, ort: 1, land: 2 } as const;
  const alle = kartenEintraege(welt);
  const eintraege = [...(STADT_NEU ? neueViertelEintraege(alle) : alle)].sort((a, b) => reihe[a.art] - reihe[b.art]);
  return eintraege.flatMap((e) => {
    const eigen = ZEICHEN[e.id];
    if (!eigen) return [];
    const neu = STADT_NEU && e.art === 'viertel' ? QUARTIERE.find((q) => `viertel-${q.kennung}` === e.id) : undefined;
    const viertel = neu ? { farbe: QUARTIER_FARBEN[neu.id] } : e.art === 'viertel' ? STADTTEILE.find((s) => `viertel-${s.id}` === e.id) : undefined;
    // Der Markt liegt auf der Stadtmitte, sein Rechteck auch.
    // Der Kartenpunkt der neuen Brettgasse liegt hinter den Häuserzeilen, zu Fuß kommt man dort kaum hin: Führung und Bretter
    // zeigen auf den Ankunftspunkt in der Gasse.
    const [x, z] = neu?.id === 'brettgasse' ? neu.ankunft : [e.x, e.z];
    return [{ id: e.id, name: e.name, x, z, zeichen: eigen[0], farbe: eigen[1] ?? viertel?.farbe ?? landFarbe(e.id) ?? e.farbe ?? '#2f8a4c' }];
  });
}

export interface Pfosten {
  id: string;
  /** Wunschort; gesucht wird höchstens `SUCHE` Meter darum. */
  x: number;
  z: number;
  /** Höchstens fünf, das erste Brett hängt oben. */
  ziele: readonly string[];
}

const ALTE_PFOSTEN: readonly Pfosten[] = [
  { id: 'markt', x: 2, z: -9.2, ziele: ['viertel-brettgasse', 'viertel-kirche', 'viertel-abenteuer', 'viertel-gelehrte', 'ort-rathaus'] },
  { id: 'nord', x: 2.8, z: -34, ziele: ['viertel-brettgasse', 'viertel-kirche', 'viertel-markt', 'minigolf', 'land-buchenwald'] },
  { id: 'sued', x: -2.8, z: 30, ziele: ['viertel-abenteuer', 'viertel-gelehrte', 'viertel-markt', 'portal-bibliothek', 'land-echaz-auen'] },
  { id: 'ost', x: 30, z: 2.8, ziele: ['viertel-abenteuer', 'viertel-kirche', 'viertel-markt', 'ort-laden', 'ort-graben'] },
  { id: 'west', x: -30, z: -2.8, ziele: ['viertel-brettgasse', 'viertel-gelehrte', 'viertel-markt', 'land-sonnensteine', 'land-bambusberge'] },
  { id: 'nordtor', x: 4.8, z: -65, ziele: ['viertel-markt', 'minigolf', 'land-buchenwald', 'land-achalm', 'land-regenwald'] },
  { id: 'suedtor', x: -4.8, z: 65, ziele: ['viertel-markt', 'feldflur', 'land-echaz-auen', 'land-sonnensteine', 'land-savanne'] },
  { id: 'gartentor', x: 65, z: 4.8, ziele: ['viertel-markt', 'turmplatz', 'land-streuobstwiese', 'land-achalm', 'land-wueste'] },
  // Abzweige zu den Kleinstädten und je ein Pfosten an ihrem Platz.
  { id: 'weg-betzingen', x: 5, z: -160, ziele: ['dorf-betzingen', 'viertel-markt', 'land-buchenwald'] },
  { id: 'weg-pfullingen', x: 6, z: 303, ziele: ['dorf-pfullingen', 'viertel-markt', 'land-echaz-auen'] },
  { id: 'weg-metzingen', x: 556, z: -296, ziele: ['dorf-metzingen', 'viertel-markt', 'land-achalm'] },
  { id: 'betzingen', x: -408, z: -64, ziele: ['viertel-markt', 'dorf-pfullingen', 'dorf-metzingen'] },
  { id: 'pfullingen', x: 158, z: 381, ziele: ['viertel-markt', 'dorf-betzingen', 'dorf-metzingen'] },
  { id: 'metzingen', x: 607, z: -566, ziele: ['viertel-markt', 'dorf-betzingen', 'dorf-pfullingen'] },
  // Je ein Pfosten auf jedem Dorfplatz.
  { id: 'eningen', x: 494, z: 157, ziele: ['viertel-markt', 'dorf-pfullingen', 'dorf-sondelfingen'] },
  { id: 'wannweil', x: -622, z: -207, ziele: ['viertel-markt', 'dorf-betzingen', 'dorf-altenburg'] },
  { id: 'rommelsbach', x: -87, z: -550, ziele: ['viertel-markt', 'dorf-altenburg', 'dorf-mittelstadt'] },
  { id: 'sondelfingen', x: 138, z: -382, ziele: ['viertel-markt', 'dorf-rommelsbach', 'dorf-metzingen'] },
  { id: 'ohmenhausen', x: -609, z: 183, ziele: ['viertel-markt', 'dorf-betzingen', 'dorf-goenningen'] },
  { id: 'goenningen', x: -493, z: 742, ziele: ['viertel-markt', 'dorf-ohmenhausen', 'dorf-lichtenstein'] },
  { id: 'altenburg', x: -282, z: -601, ziele: ['viertel-markt', 'dorf-rommelsbach', 'dorf-mittelstadt'] },
  { id: 'mittelstadt', x: 178, z: -816, ziele: ['viertel-markt', 'dorf-rommelsbach', 'dorf-metzingen'] },
  { id: 'lichtenstein', x: 298, z: 953, ziele: ['viertel-markt', 'dorf-pfullingen', 'dorf-eningen'] },
  { id: 'hohbuch', x: -387, z: 178, ziele: ['viertel-markt', 'dorf-ohmenhausen', 'dorf-betzingen'] },
  { id: 'orschelhagen', x: -82, z: -434, ziele: ['viertel-markt', 'dorf-rommelsbach', 'dorf-degerschlacht'] },
  { id: 'oferdingen', x: -61, z: -758, ziele: ['viertel-markt', 'dorf-rommelsbach', 'dorf-altenburg'] },
  { id: 'sickenhausen', x: -273, z: -539, ziele: ['viertel-markt', 'dorf-altenburg', 'dorf-degerschlacht'] },
  { id: 'degerschlacht', x: -329, z: -414, ziele: ['viertel-markt', 'dorf-sickenhausen', 'dorf-orschelhagen'] },
  { id: 'reicheneck', x: 158, z: -632, ziele: ['viertel-markt', 'dorf-mittelstadt', 'dorf-sondelfingen'] },
  { id: 'bronnweiler', x: -643, z: 516, ziele: ['viertel-markt', 'dorf-goenningen', 'dorf-ohmenhausen'] },
  { id: 'glems', x: 777, z: -164, ziele: ['viertel-markt', 'dorf-metzingen', 'dorf-eningen'] },
];

/** In der neuen Stadt zeigen zwei Pfosten auch auf die neuen Viertel Spielgärten und Torviertel. */
const NEUE_ZIELE: Readonly<Record<string, readonly string[]>> = {
  nord: ['viertel-spielgaerten', 'viertel-kirche', 'viertel-markt', 'minigolf', 'land-buchenwald'],
  sued: ['viertel-tor', 'viertel-gelehrte', 'viertel-markt', 'portal-bibliothek', 'land-echaz-auen'],
};

export const PFOSTEN: readonly Pfosten[] = STADT_NEU ? ALTE_PFOSTEN.map((p) => ({ ...p, ziele: (NEUE_ZIELE[p.id] ?? p.ziele).filter((z) => z !== 'turmplatz') })) : ALTE_PFOSTEN;

export const SUCHE = 6;
/** Laternen und Bäume ragen in die Bretter: Sie brauchen mehr Abstand als der Pfosten selbst. */
const HOHES = /lantern|tree|banner|stall-(red|green)|pillar/;

export interface PfostenWelt {
  teile: readonly WeltTeil[];
  kollision: Kollision;
}

export function freierStand(welt: PfostenWelt, p: { x: number; z: number }, ziele: readonly { x: number; z: number }[] = [], hoeheAn: (x: number, z: number) => number = () => 0): readonly [number, number] | null {
  const sperren = weltSperren();
  const nah = welt.teile.filter((t) => Math.abs(t.pos[0] - p.x) < SUCHE + 4 && Math.abs(t.pos[2] - p.z) < SUCHE + 4);
  // Auch die Bretter dürfen in keiner Wand, keinem Dach und keiner Krone stecken.
  const armeFrei = (x: number, z: number) =>
    ziele.every((ziel) => {
      const [ax, az] = zeigtAuf(x, z, ziel);
      const l = Math.hypot(ax - x, az - z) || 1;
      return [1, 2, BRETT.ansatz + BRETT.lang].every((d) => !welt.kollision.blockedAt(x + ((ax - x) / l) * d, z + ((az - z) / l) * d, 0.1, hoeheAn(x, z) + BRETT.unten));
    });
  const frei = (x: number, z: number) =>
    !welt.kollision.blocked(x, z, 1) &&
    !sperren.some((s) => x > s.x0 - 1 && x < s.x1 + 1 && z > s.z0 - 1 && z < s.z1 + 1) &&
    !nah.some((t) => (t.from === 'bau' && Math.hypot(t.pos[0] - x, t.pos[2] - z) < 2.8) || (HOHES.test(t.model) && Math.hypot(t.pos[0] - x, t.pos[2] - z) < 2.8)) &&
    armeFrei(x, z);
  for (let r = 0; r <= SUCHE; r += 0.5) {
    const n = r === 0 ? 1 : 16;
    for (let i = 0; i < n; i += 1) {
      const w = (i / n) * Math.PI * 2;
      const x = Math.round((p.x + Math.cos(w) * r) * 100) / 100;
      const z = Math.round((p.z + Math.sin(w) * r) * 100) / 100;
      if (frei(x, z)) return [x, z];
    }
  }
  return null;
}

export const BRETT = { lang: 2.8, hoch: 0.6, abstand: 0.66, unten: 2.5, ansatz: 0.14 } as const;
const PFOSTEN_HALB = 0.14;

/** Bretter und Pfosten als Schilder für die Bühne, dazu die Blocker der Pfosten. */
export function baueWegweiser(welt: Welt, hoeheAn: (x: number, z: number) => number, pfosten: readonly Pfosten[] = PFOSTEN): { schilder: Schild[]; blocker: Blocker[] } {
  const ziele = new Map(wegZiele(welt).map((z) => [z.id, z]));
  const schilder: Schild[] = [];
  const blocker: Blocker[] = [];
  const merker = neuerMerker();
  for (const p of pfosten) {
    const stand = freierStand(welt, p, p.ziele.flatMap((id) => ziele.get(id) ?? []), hoeheAn);
    if (!stand) continue;
    const [x, z] = stand;
    const boden = [x, z] as const;
    const oben = BRETT.unten + (p.ziele.length - 1) * BRETT.abstand;
    const hoehe = oben + 0.5;
    for (const [i, [dx, dz]] of ([[0, 1], [0, -1], [1, 0], [-1, 0]] as const).entries()) {
      schilder.push({ id: `pfosten-${p.id}-${i}`, text: '', x: x + dx * PFOSTEN_HALB, y: hoehe / 2, z: z + dz * PFOSTEN_HALB, drehung: dx === 0 ? (dz > 0 ? 0 : 180) : dx > 0 ? 90 : 270, breite: PFOSTEN_HALB * 2, hoehe, stil: 'pfosten', boden, einseitig: true });
    }
    p.ziele.forEach((id, i) => {
      const ziel = ziele.get(id);
      if (!ziel) return;
      const [ax, az] = zeigtAuf(x, z, ziel);
      const l = Math.hypot(ax - x, az - z) || 1;
      const rx = (ax - x) / l;
      const rz = (az - z) / l;
      const mx = BRETT.ansatz + BRETT.lang / 2;
      schilder.push({
        id: `wegweiser-${p.id}-${ziel.id}`,
        text: ziel.name,
        x: x + rx * mx,
        y: oben - i * BRETT.abstand,
        z: z + rz * mx,
        // Vorderseite quer zur Richtung: von vorn zeigt die Spitze nach links, von hinten nach rechts.
        drehung: (Math.atan2(rz, -rx) * 180) / Math.PI,
        breite: BRETT.lang,
        hoehe: BRETT.hoch,
        stil: ziel.farbe,
        pfeil: ziel.zeichen,
        weit: entfernung(fusswegFest(welt, [x, z], [ziel.x, ziel.z], merker)),
        boden,
      });
    });
    const y = hoeheAn(x, z);
    blocker.push({ x0: x - 0.2, z0: z - 0.2, x1: x + 0.2, z1: z + 0.2, from: 'wegweiser', y0: y - 0.5, y1: y + hoehe });
  }
  return { schilder, blocker };
}

/** So nah am Pfosten darf man ihn benutzen. */export const PFOSTEN_NAH = 2.6;

/** Der Wegweiser in Reichweite, oder `null`. */
export function pfostenBei(welt: Pick<Welt, 'wegweiser'>, x: number, z: number): Pfosten | null {
  return (
    PFOSTEN.find((p) => {
      const stand = welt.wegweiser?.find((s) => s.id === `pfosten-${p.id}-0`)?.boden;
      return stand && Math.hypot(stand[0] - x, stand[1] - z) < PFOSTEN_NAH;
    }) ?? null
  );
}
