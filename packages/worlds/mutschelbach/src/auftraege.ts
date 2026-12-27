/*
 * Die Mechaniken der Aufträge (#2452): suchen, tragen und ablegen, beladen. Reine Logik ohne three und DOM. Die Welt kennt kein
 * Quest-Paket: Sie bekommt, welche Teile schon erledigt sind, und meldet neu erledigte. Was man gerade in der Hand hat oder
 * was auf dem Karren liegt (`Lage`), lebt nur, solange man in der Welt ist. Stellen weichen Gebautem; ist rundum alles
 * verbaut, fehlt der Auftrag in der Welt (das Quest-Buch bietet dann einen Weg ohne die Welt).
 */
import type { AuftragsDaten, Ortspunkt } from './auftragsDaten';
import { belegt } from './auen';
import { standHoehe } from './bruecke';
import { naechsteStelle, type Stelle } from './geschichtsort';
import { uferZ } from './muehle';
import { WASSER_Y } from './relief';
import type { Welt } from './welt';

export const AUFTRAG_REICHWEITE = 1.5;
/** Kennung der Stelle, an der die Figur steht, die den Auftrag vergibt. */
export const GEBER = 'geber';

/** So weit (Meter) wird höchstens nach einem freien Platz gesucht. */
const SUCHRADIUS = 9;

export interface AuftragsBau {
  daten: AuftragsDaten;
  /** Wo man steht (auch die Figur des Gebers). */
  stationen: Readonly<Record<string, Stelle>>;
  /** Wo ein Fund im Wasser liegt (nur beim Suchen). */
  funde: Readonly<Record<string, Stelle>>;
}

/** Himmelsrichtung vom Brunnen aus in Grad (0: Norden, 90: Osten). */
export const peilung = (x: number, z: number): number => ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360;

/** Ringe um den Wunschplatz, der Wunsch selbst zuerst. */
function* ringe([x, z]: Ortspunkt): Generator<Ortspunkt> {
  yield [x, z];
  for (let r = 1; r <= SUCHRADIUS; r += 1) for (let i = 0; i < 12; i += 1) yield [x + Math.cos((i * Math.PI) / 6) * r, z + Math.sin((i * Math.PI) / 6) * r];
}

export function auftragsBau(welt: Welt, daten: AuftragsDaten): AuftragsBau | null {
  const { relief } = welt;
  // Was Spielende gebaut oder gesetzt haben, dazu Stände und Zierde der Stadt; feste Körper prüft die Kollision der Welt.
  const gebaut = belegt({ ...welt, teile: welt.teile.filter((t) => t.from === 'bau' || t.from === 'streu' || t.from === 'markt' || t.from === 'schmuck'), blocker: [] }, { x0: -32, z0: -20, x1: 140, z1: 285 });
  const frei = (x: number, z: number) =>
    !welt.kollision.blockedAt(x, z, 0.45, standHoehe(relief, x, z)) && !gebaut.blocked(x, z, 0.6) && !relief.boden?.(x, z) && !relief.bearbeitet?.(x - 0.6, z - 0.6, x + 0.6, z + 0.6);
  const stationen: Record<string, Stelle> = {};
  const funde: Record<string, Stelle> = {};
  const setze = (id: string, wunsch: Ortspunkt, passt: (x: number, z: number) => boolean = () => true): boolean => {
    for (const [x, z] of ringe(wunsch)) {
      if (!frei(x, z) || !passt(x, z) || Object.values(stationen).some((s) => Math.hypot(s.x - x, s.z - z) < 1.8)) continue;
      stationen[id] = { x, y: standHoehe(relief, x, z), z };
      return true;
    }
    return false;
  };
  const { mechanik } = daten;
  if (!setze(GEBER, daten.geber.platz)) return null;
  if (mechanik.art === 'suchen') {
    for (const f of mechanik.funde) {
      // Am Ufer: gestanden wird an Land, der Laich liegt davor im flachen Wasser.
      const x = [0, 2, -2, 4, -4].map((d) => f.platz[0] + d).find((c) => {
        const u = uferZ(welt, c);
        return u !== null && frei(c, u - 0.9) && !relief.bearbeitet?.(c - 1, u, c + 1, u + 2);
      });
      if (x === undefined) return null;
      const u = uferZ(welt, x)!;
      stationen[f.id] = { x, y: standHoehe(relief, x, u - 0.9), z: u - 0.9 };
      funde[f.id] = { x, y: WASSER_Y, z: u + 0.55 };
    }
    return { daten, stationen, funde };
  }
  for (const d of mechanik.dinge) if (!setze(d.id, d.platz)) return null;
  for (const z of mechanik.art === 'laden' ? [mechanik.ziel] : mechanik.ziele) {
    // Ein Ausweichplatz bleibt in seiner Himmelsrichtung.
    const soll = z.richtung ? peilung(...z.platz) : null;
    if (!setze(z.id, z.platz, soll === null ? undefined : (x, y) => Math.abs(((peilung(x, y) - soll + 540) % 360) - 180) <= 10)) return null;
  }
  return { daten, stationen, funde };
}

export interface Lage {
  /** Was man gerade trägt (Kennung eines Dings). */
  traegt: string | null;
  /** Säcke auf dem Karren, der oberste zuletzt. */
  karren: readonly string[];
}

export const LEERE_LAGE: Lage = { traegt: null, karren: [] };

export type AuftragsAktion = { art: 'nehmen'; ding: string } | { art: 'ablegen'; ziel: string } | { art: 'zuruecklegen' } | { art: 'abladen' } | { art: 'zaehlen'; fund: string; alsBallen: boolean };

export interface AuftragsTafel {
  titel: string;
  text: string;
  knoepfe: readonly { label: string; aktion: AuftragsAktion }[];
}

/** Die offene Fuhre (nur beim Beladen). */
export function fuhre(daten: AuftragsDaten, erledigt: ReadonlySet<string>): { teil: string; kg: number; saecke?: number; nr: number } | null {
  if (daten.mechanik.art !== 'laden') return null;
  const nr = daten.mechanik.fuhren.findIndex((f) => !erledigt.has(f.teil));
  return nr < 0 ? null : { ...daten.mechanik.fuhren[nr]!, nr: nr + 1 };
}

export function ladung(daten: AuftragsDaten, lage: Lage): number {
  const m = daten.mechanik;
  return m.art === 'laden' ? lage.karren.reduce((summe, id) => summe + (m.dinge.find((d) => d.id === id)?.kg ?? 0), 0) : 0;
}

/** Alle Teile der Tat eines Auftrags (dieselben Kennungen wie `deed.parts` im Kapitel). */
export function auftragsTeile(daten: AuftragsDaten): string[] {
  const m = daten.mechanik;
  if (m.art === 'laden') return m.fuhren.map((f) => f.teil);
  return m.art === 'sortieren' ? m.dinge.map((d) => d.id) : m.funde.flatMap((f) => (f.teil ? [f.teil] : []));
}

export const dingName = (daten: AuftragsDaten, id: string): string => {
  const m = daten.mechanik;
  return (m.art === 'suchen' ? m.funde : m.dinge).find((d) => d.id === id)?.name ?? id;
};

/** Stellen (ohne den Geber), an denen es während der Tat etwas zu tun gibt. */
export function aktiveStellen(daten: AuftragsDaten, erledigt: ReadonlySet<string>, lage: Lage): string[] {
  const m = daten.mechanik;
  if (m.art === 'suchen') return m.funde.filter((f) => !f.teil || !erledigt.has(f.teil)).map((f) => f.id);
  if (m.art === 'laden') return [...m.dinge.filter((d) => !lage.karren.includes(d.id)).map((d) => d.id), m.ziel.id];
  return [...m.dinge.filter((d) => !erledigt.has(d.id)).map((d) => d.id), ...m.ziele.map((z) => z.id)];
}

/** Was die Stelle sagt und anbietet; `null`: nichts. */
export function auftragsTafel(daten: AuftragsDaten, erledigt: ReadonlySet<string>, lage: Lage, station: string): AuftragsTafel | null {
  const m = daten.mechanik;
  if (!aktiveStellen(daten, erledigt, lage).includes(station)) return null;
  if (m.art === 'suchen') {
    const f = m.funde.find((x) => x.id === station)!;
    return {
      titel: f.name,
      text: f.text,
      knoepfe: [
        { label: 'Ein Laichballen', aktion: { art: 'zaehlen', fund: f.id, alsBallen: true } },
        { label: 'Laichschnüre', aktion: { art: 'zaehlen', fund: f.id, alsBallen: false } },
      ],
    };
  }
  const ding = m.dinge.find((d) => d.id === station);
  if (ding) {
    if (lage.traegt === ding.id) return { titel: ding.name, text: 'Hier stand das, was du trägst.', knoepfe: [{ label: 'Zurücklegen', aktion: { art: 'zuruecklegen' } }] };
    if (lage.traegt) return { titel: ding.name, text: `Du trägst schon etwas: ${dingName(daten, lage.traegt)}.`, knoepfe: [] };
    return { titel: ding.name, text: m.art === 'laden' ? 'Zum Karren tragen?' : (ding as { text: string }).text, knoepfe: [{ label: 'Aufheben', aktion: { art: 'nehmen', ding: ding.id } }] };
  }
  if (m.art === 'laden') {
    const f = fuhre(daten, erledigt);
    if (!f) return null;
    const stand = `Fuhre ${f.nr}: ${ladung(daten, lage)} kg liegen auf dem Karren, ${f.saecke ? `gewünscht sind genau ${f.kg === 100 ? '0,1 t' : `${f.kg} kg`} mit ${f.saecke} Säcken` : `gewünscht sind genau ${f.kg} kg`}.`;
    const knoepfe: AuftragsTafel['knoepfe'][number][] = [];
    if (lage.traegt) knoepfe.push({ label: 'Sack auflegen', aktion: { art: 'ablegen', ziel: station } });
    else if (lage.karren.length > 0) knoepfe.push({ label: 'Obersten Sack nehmen', aktion: { art: 'abladen' } });
    return { titel: m.ziel.name, text: lage.traegt || lage.karren.length > 0 ? stand : `${stand} Die Säcke liegen nebenan.`, knoepfe };
  }
  const ziel = m.ziele.find((z) => z.id === station)!;
  return {
    titel: ziel.name,
    text: lage.traegt ? `Du trägst: ${dingName(daten, lage.traegt)}.` : ziel.richtung ? 'Hol dir zuerst einen Brief.' : 'Bring mir eine passende Kiste.',
    knoepfe: lage.traegt ? [{ label: ziel.richtung ? 'Brief einwerfen' : 'Hier abstellen', aktion: { art: 'ablegen', ziel: station } }] : [],
  };
}

/** Führt eine Aktion aus. `teil`: Damit ist ein Teil der Tat erledigt. */
export function auftragsTun(daten: AuftragsDaten, erledigt: ReadonlySet<string>, lage: Lage, aktion: AuftragsAktion): { lage: Lage; meldung?: string; teil?: string } {
  const m = daten.mechanik;
  switch (aktion.art) {
    case 'nehmen':
      return m.art !== 'suchen' && !lage.traegt && !lage.karren.includes(aktion.ding) && m.dinge.some((d) => d.id === aktion.ding) ? { lage: { ...lage, traegt: aktion.ding } } : { lage };
    case 'zuruecklegen':
      return { lage: { ...lage, traegt: null } };
    case 'abladen':
      return lage.traegt || lage.karren.length === 0 ? { lage } : { lage: { traegt: lage.karren.at(-1)!, karren: lage.karren.slice(0, -1) } };
    case 'zaehlen': {
      if (m.art !== 'suchen') return { lage };
      const f = m.funde.find((x) => x.id === aktion.fund);
      if (!f) return { lage };
      if (f.art === 'schnur') return { lage, meldung: aktion.alsBallen ? 'Schau genau: Das sind lange Schnüre. So laicht die Erdkröte.' : 'Richtig, das ist Krötenlaich. Wir zählen heute nur die Ballen.' };
      if (!aktion.alsBallen) return { lage, meldung: 'Schau genau: Das ist ein runder Klumpen, keine Schnur.' };
      return { lage, teil: f.teil!, meldung: 'Gezählt: ein Laichballen vom Grasfrosch.' };
    }
    case 'ablegen': {
      const id = lage.traegt;
      if (!id) return { lage };
      if (m.art === 'laden') {
        const f = fuhre(daten, erledigt);
        if (!f) return { lage };
        const neu: Lage = { traegt: null, karren: [...lage.karren, id] };
        const kg = ladung(daten, neu);
        const stimmt = kg === f.kg && (!f.saecke || neu.karren.length === f.saecke);
        if (stimmt) return { lage: LEERE_LAGE, teil: f.teil, meldung: `Genau ${f.kg} kg: Die Fuhre ${f.nr} rollt los!` };
        if (kg > f.kg) return { lage: neu, meldung: `${kg} kg sind mehr als ${f.kg} kg. Nimm einen Sack wieder herunter.` };
        if (kg === f.kg) return { lage: neu, meldung: `Das Gewicht stimmt, aber es sollen ${f.saecke} Säcke sein. Probier eine andere Mischung.` };
        return { lage: neu, meldung: `${kg} kg auf dem Karren.` };
      }
      if (m.art !== 'sortieren') return { lage };
      const ding = m.dinge.find((d) => d.id === id)!;
      const ziel = m.ziele.find((z) => z.id === aktion.ziel);
      if (!ziel) return { lage };
      if (ding.ziel !== ziel.id) return { lage, meldung: ziel.richtung ? `Dieser Kasten steht im ${ziel.richtung} vom Brunnen. ${ding.falsch}` : `Hier passt „${ding.schild}“ nicht. ${ding.falsch}` };
      return { lage: { ...lage, traegt: null }, teil: ding.id, meldung: ziel.richtung ? `Zugestellt an ${ding.schild}!` : `„${ding.schild}“ steht richtig.` };
    }
  }
}

/** Die Stelle in Reichweite, die gerade etwas zu sagen hat (der Geber immer). */
export function auftragsStationAn(bau: AuftragsBau, aktiv: readonly string[], x: number, z: number): string | null {
  return naechsteStelle([GEBER, ...aktiv], bau.stationen, x, z, AUFTRAG_REICHWEITE);
}
