/*
 * Die Mechaniken der Aufträge (#2452): suchen, tragen und ablegen, beladen. Reine Logik ohne three und DOM. Die Welt kennt kein
 * Quest-Paket: Sie bekommt, welche Teile schon erledigt sind, und meldet neu erledigte. Was man gerade in der Hand hat oder
 * was auf dem Karren liegt (`Lage`), lebt nur, solange man in der Welt ist. Stellen weichen Gebautem; ist rundum alles
 * verbaut, fehlt der Auftrag in der Welt (das Quest-Buch bietet dann einen Weg ohne die Welt).
 */
import { schneiden, type Grundflaeche } from './fremdbauten';
import { nach, type AuftragsDaten, type AuftragsMechanik, type Fuhre, type Ortspunkt } from './auftragsDaten';
import { handgriffAktiv, handgriffBau, handgriffPlaetze, handgriffTafel, handgriffTeile, handgriffTun, istHandgriff, handgriffHinweis } from './handgriffe';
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

/** So lang liegt ein 1-m-Stamm in der Welt: gestreckt, damit man auch 1/8 m Unterschied sieht. */
export const STAMM_JE_METER = 2.4;

/** Länge eines Stamms in der Welt; `achtel` ist sein Wert in Achtelmetern. */
export const stammLaenge = (achtel: number): number => (achtel / 8) * STAMM_JE_METER;

/**
 * Abgelegte Stämme Ende an Ende: je Stamm Mitte und Länge in x, gemessen von der Mitte des Dammstücks. Die Reihe beginnt am
 * linken Pfosten (`-stammLaenge(ziel) / 2`); passt die Summe, endet sie am rechten, zu lange ragt darüber hinaus.
 */
export function stammReihe(werte: readonly number[], ziel: number): { x: number; laenge: number }[] {
  let ende = -stammLaenge(ziel) / 2;
  return werte.map((wert) => {
    const laenge = stammLaenge(wert);
    ende += laenge;
    return { x: ende - laenge / 2, laenge };
  });
}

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

/** Alle Wunschplätze eines Auftrags (ohne die Funde im Wasser, die am Ufer liegen). */
function plaetze(daten: AuftragsDaten): Ortspunkt[] {
  const m = daten.mechanik;
  if (istHandgriff(m)) return handgriffPlaetze(m);
  switch (m.art) {
    case 'laden':
      return [...m.dinge.map((d) => d.platz), m.ziel.platz];
    case 'sortieren':
      return [...m.dinge.map((d) => d.platz), ...m.ziele.map((z) => z.platz)];
    case 'suchen':
      return m.funde.map((f) => [f.platz[0], 275] as Ortspunkt);
    case 'bestimmen':
      return m.funde.map((f) => f.platz);
    case 'reihenfolge':
      return m.stationen.map((s) => s.platz);
    case 'messen':
      return m.strecken.flatMap((s) => [s.start, s.ziel]);
    case 'ernte':
      return [...m.beete.map((b) => b.platz), m.waage.platz];
    case 'extern':
      return m.boden?.map((b) => b.platz) ?? [];
  }
}

/** So weit (Meter) zieht ein ganzer Auftrag höchstens um, wenn an seinem Platz etwas gebaut wurde. */
const UMZUEGE = [12, 18, 24, 30, 40, 50, 60, 75, 90];

/** Der Platz, den ein Auftrag braucht: Person und Stellen samt etwas Rand. */
export function auftragsFlaeche(daten: AuftragsDaten): Grundflaeche {
  const punkte = [daten.geber.platz, ...plaetze(daten)];
  const xs = punkte.map((p) => p[0]);
  const zs = punkte.map((p) => p[1]);
  return { x0: Math.min(...xs) - 1.5, z0: Math.min(...zs) - 1.5, x1: Math.max(...xs) + 1.5, z1: Math.max(...zs) + 1.5 };
}

/** Steht Gebautes (`welt.fremd`) auf dem Platz, den der Auftrag braucht? */
function ueberbaut(welt: Welt, daten: AuftragsDaten): boolean {
  if (!welt.fremd?.length) return false;
  const platz = auftragsFlaeche(daten);
  return welt.fremd.some((f) => schneiden(f, platz));
}

/**
 * Der Ort eines Auftrags. Steht dort eine Fabrik, zieht der ganze Auftrag auf den nächsten freien Platz (`bau.daten` sagt,
 * wohin). Passt er nirgends am Stück, weichen die Stellen einzeln aus; geht auch das nicht, fehlt er in der Welt, der Fortschritt bleibt und das Quest-Buch bietet den Weg ohne Welt.
 */
export function auftragsBau(welt: Welt, daten: AuftragsDaten): AuftragsBau | null {
  if (!ueberbaut(welt, daten)) return bauAm(welt, daten);
  const [x, z] = daten.geber.platz;
  for (const weit of UMZUEGE) {
    for (let i = 0; i < 8; i += 1) {
      const neu = nach(Math.round(x + Math.cos((i * Math.PI) / 4) * weit), Math.round(z + Math.sin((i * Math.PI) / 4) * weit), daten);
      if (ueberbaut(welt, neu)) continue;
      const bau = bauAm(welt, neu);
      if (bau) return bau;
    }
  }
  // Weit Auseinanderliegendes (Messstrecken, Tafeln) findet keinen neuen Platz am Stück: Dann weicht jede Stelle für sich aus.
  return bauAm(welt, daten);
}

function bauAm(welt: Welt, daten: AuftragsDaten): AuftragsBau | null {
  const { relief } = welt;
  // Was Spielende gebaut oder gesetzt haben, dazu Stände und Zierde der Stadt; feste Körper prüft die Kollision der Welt.
  const punkte = [daten.geber.platz, ...plaetze(daten)];
  const gebiet = {
    x0: Math.min(...punkte.map((p) => p[0])) - SUCHRADIUS - 2,
    z0: Math.min(...punkte.map((p) => p[1])) - SUCHRADIUS - 2,
    x1: Math.max(...punkte.map((p) => p[0])) + SUCHRADIUS + 2,
    z1: Math.max(...punkte.map((p) => p[1])) + SUCHRADIUS + 2,
  };
  const gebaut = belegt({ ...welt, teile: welt.teile.filter((t) => t.from === 'bau' || t.from === 'streu' || t.from === 'markt' || t.from === 'schmuck'), blocker: [] }, gebiet);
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
  if (istHandgriff(mechanik)) return handgriffBau(welt, mechanik, { stationen, funde, frei, setze }) ? { daten, stationen, funde } : null;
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
  if (mechanik.art === 'extern') {
    for (const b of mechanik.boden ?? []) if (!setze(b.id, b.platz)) return null;
    return { daten, stationen, funde };
  }
  if (mechanik.art === 'bestimmen' || mechanik.art === 'reihenfolge') {
    for (const f of mechanik.art === 'bestimmen' ? mechanik.funde : mechanik.stationen) if (!setze(f.id, f.platz)) return null;
    return { daten, stationen, funde };
  }
  if (mechanik.art === 'messen') {
    for (const s of mechanik.strecken) if (!setze(`${s.teil}a`, s.start) || !setze(`${s.teil}b`, s.ziel)) return null;
    return { daten, stationen, funde };
  }
  if (mechanik.art === 'ernte') {
    for (const b of mechanik.beete) if (!setze(b.id, b.platz)) return null;
    if (!setze(mechanik.waage.id, mechanik.waage.platz)) return null;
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
  /** Säcke bzw. Stämme auf dem Ziel, das oberste zuletzt. */
  karren: readonly string[];
  /** Strecke, deren Schritte man gerade zählt (Teil der Strecke). */
  strecke?: string;
  /** Stand der Beete: 1 gesät, 2 reif. */
  beete?: Readonly<Record<string, 1 | 2>>;
  /** Gewählt und noch nicht getan: Korb, Gewicht oder Antwort (Zählstand, „Anderes“ zählt weiter). */
  wahl?: number;
  /** Zuletzt geworfen: fürs Fliegen des Säckchens. */
  wurf?: { teil: string; korb: number; treffer: boolean; lauf: number };
  /** Fisch am Haken (Nummer in der Liste) und wo die Angel als Nächstes sucht. */
  fisch?: number | null;
  zug?: number;
  /** Gewichte in Gramm auf der rechten Waagschale. */
  gewichte?: readonly number[];
  /** Glocken, die in dieser Runde schon geklungen haben (Stationen, in Reihenfolge). */
  gelaeutet?: readonly string[];
  /** Schritte auf der laufenden Wegstrecke (gesetzt, sobald man am Stein steht). */
  schritt?: number;
  /** Planquadrate, in denen schon gegraben wurde. */
  gegraben?: readonly string[];
  /** Steine, die auf dem Männchen liegen (Nummern in der Runde, unten zuerst). */
  gestapelt?: readonly number[];
  /** Eingestellte Temperatur in °C. */
  grad?: number;
  /** Stellung der Turmuhr. */
  uhr?: { stunde: number; minute: number };
  /** Spiegel, die man gegenüber dem Anfang gedreht hat. */
  gedreht?: readonly string[];
}

export const LEERE_LAGE: Lage = { traegt: null, karren: [] };

export type AuftragsAktion =
  | { art: 'nehmen'; ding: string }
  | { art: 'ablegen'; ziel: string }
  | { art: 'zuruecklegen' }
  | { art: 'abladen' }
  | { art: 'zaehlen'; fund: string; alsBallen: boolean }
  | { art: 'bestimmen'; fund: string; wahl: number }
  | { art: 'eintragen'; station: string }
  | { art: 'einsammeln'; station: string }
  | { art: 'losgehen'; strecke: string }
  | { art: 'messen'; strecke: string; wahl: number }
  | { art: 'saeen' | 'giessen' | 'ernten'; beet: string }
  | { art: 'wiegen'; wahl: number }
  /* Handgriffe der zweiten Welle: überall tut der erste Knopf etwas, der zweite wählt etwas anderes. */
  | { art: 'weiter' }
  | { art: 'werfen' }
  | { art: 'auswerfen' }
  | { art: 'fang'; behalten: boolean }
  | { art: 'auflegen' }
  | { art: 'antworten' }
  | { art: 'drehen'; spiegel: string }
  | { art: 'betreten'; station: string }
  | { art: 'pflegen'; topf: string }
  | { art: 'laeuten'; glocke: string }
  | { art: 'graben'; feld: string }
  | { art: 'trennen' }
  | { art: 'stellen' }
  /* Die Berg-Handgriffe der Hochalb (`handgriffe3.ts`). */
  | { art: 'stapeln'; stein: number }
  | { art: 'peilen' }
  | { art: 'temperieren'; posten: string };

/** Ein Schritt ist 50 cm lang, der Plan hat den Maßstab 1:200 (1 cm sind 2 m). */
export const SCHRITT_M = 0.5;
export const PLAN_M_JE_CM = 2;

const komma = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');

/** Achtelmeter als Bruch mit Einheit: 12 → „1 1/2 m“. */
export function meterText(achtel: number): string {
  const ganze = Math.floor(achtel / 8);
  let z = achtel % 8;
  let n = 8;
  while (z > 0 && z % 2 === 0) [z, n] = [z / 2, n / 2];
  return `${[ganze || '', z ? `${z}/${n}` : ''].filter(Boolean).join(' ') || '0'} m`;
}

/** Was die Ladung sagt: „45 kg“, „0,1 t“ (nur als Wunsch) oder „1 1/2 m“. */
export const mengeText = (einheit: 'kg' | 'm8', wert: number): string => (einheit === 'm8' ? meterText(wert) : `${wert} kg`);

export interface Messung {
  /** Länge in ganzen Metern, aus den Stellen in der Welt. */
  meter: number;
  schritte: number;
  /** Planlängen zur Wahl (cm) und die richtige. */
  wahl: readonly number[];
  cm: number;
}

/** Was beim Abschreiten einer Strecke herauskommt; die Zahlen kommen aus den Stellen, so stimmen sie auch nach einem Ausweichen. */
export function messung(bau: Pick<AuftragsBau, 'stationen' | 'daten'>, teil: string): Messung {
  const m = bau.daten.mechanik;
  if (m.art !== 'messen') throw new Error(`${bau.daten.id} misst nicht`);
  const a = bau.stationen[`${teil}a`]!;
  const b = bau.stationen[`${teil}b`]!;
  const meter = Math.round(Math.hypot(a.x - b.x, a.z - b.z));
  const cm = meter / PLAN_M_JE_CM;
  // Die Ablenker: Meter statt Zentimeter und Schritte statt Meter. Die Reihenfolge dreht sich je Strecke.
  const alle = [cm, meter, meter / SCHRITT_M];
  const dreh = m.strecken.findIndex((s) => s.teil === teil) % alle.length;
  return { meter, schritte: meter / SCHRITT_M, wahl: [...alle.slice(dreh), ...alle.slice(0, dreh)], cm };
}

/** Summe der Ernte und die Antworten an der Waage (Ablenker: an den Kommas vorbei addiert). */
export function abrechnung(m: Extract<AuftragsMechanik, { art: 'ernte' }>): { kg: number; wahl: readonly number[] } {
  const hundertstel = (n: number) => Math.round(n * 100);
  const kg = m.beete.reduce((s, b) => s + hundertstel(b.kg), 0) / 100;
  // Der typische Fehler: die Ziffern ohne Komma addiert (125 + 8 + 24 + 175).
  const falsch = m.beete.reduce((s, b) => s + Number(String(b.kg).replace('.', '')), 0) / 100;
  return { kg, wahl: [falsch, kg, kg - 0.18] };
}

export interface ExternEreignis {
  art: 'boot' | 'rast' | 'bahn' | 'pferd';
  /** Rastplatz-Nummer beim Glockenlauf. */
  index?: number;
  /** Was mit dem Pferd geschafft ist (z. B. `trab`, `sprung`). */
  teil?: string;
}

/** Welchen Teil ein anderes System mit diesem Ereignis erledigt (`null`: keinen oder schon erledigt). */
export function externerTeil(daten: AuftragsDaten, erledigt: ReadonlySet<string>, ereignis: ExternEreignis): { teil: string; meldung: string } | null {
  const m = daten.mechanik;
  if (m.art === 'bestimmen') {
    const e = m.extern?.find((x) => x.ausloeser === ereignis.art && !erledigt.has(x.teil));
    return e ? { teil: e.teil, meldung: `${daten.titel}: Bahn gespielt!` } : null;
  }
  if (m.art !== 'extern' || m.ausloeser !== ereignis.art) return null;
  if (ereignis.art === 'pferd') {
    // „sprung“ erledigt den nächsten offenen der Teile „sprung-1“, „sprung-2“ …
    const offen = m.teile.find((t) => (t === ereignis.teil || t.startsWith(`${ereignis.teil}-`)) && !erledigt.has(t));
    return offen ? { teil: offen, meldung: `${daten.titel}: geschafft!` } : null;
  }
  const nr = ereignis.art === 'rast' ? (ereignis.index ?? 0) - 1 : 0;
  const teil = m.teile[nr];
  if (!teil || erledigt.has(teil)) return null;
  return { teil, meldung: m.buchstaben ? `Buchstabe „${m.buchstaben[nr]}“ eingesammelt!` : `${daten.titel}: angekommen!` };
}

/** Zeile unter dem Ortsnamen, solange man mittendrin ist. */
export function lageHinweis(daten: AuftragsDaten, lage: Lage, erledigt?: ReadonlySet<string>): string | null {
  const m = daten.mechanik;
  if (istHandgriff(m)) return handgriffHinweis(m, lage, erledigt);
  if (m.art === 'reihenfolge') return 'Von der Quelle immer weiter flussabwärts.';
  if (lage.traegt) {
    // Wohin der Brief gehört und wie viele Stücke die Fuhre braucht, steht sonst nur an der Stelle selbst.
    let dazu = '';
    if (m.art === 'sortieren') {
      const ding = m.dinge.find((d) => d.id === lage.traegt);
      const richtung = m.ziele.find((z) => z.id === ding?.ziel)?.richtung;
      if (richtung) dazu = ` · nach ${richtung}`;
    }
    if (m.art === 'laden') {
      const anzahl = fuhre(daten, erledigt ?? new Set())?.anzahl;
      if (anzahl) dazu = ` · die Fuhre braucht genau ${anzahl} Stücke`;
    }
    return `Du trägst: ${dingName(daten, lage.traegt)}${dazu}`;
  }
  if (m.art === 'messen' && lage.strecke) return `Du zählst Schritte: ${m.strecken.find((s) => s.teil === lage.strecke)!.name}`;
  return null;
}

export interface AuftragsTafel {
  titel: string;
  text: string;
  knoepfe: readonly { label: string; aktion: AuftragsAktion }[];
}

/** Die offene Fuhre (nur beim Beladen). */
export function fuhre(daten: AuftragsDaten, erledigt: ReadonlySet<string>): (Fuhre & { nr: number }) | null {
  if (daten.mechanik.art !== 'laden') return null;
  const nr = daten.mechanik.fuhren.findIndex((f) => !erledigt.has(f.teil));
  return nr < 0 ? null : { ...daten.mechanik.fuhren[nr]!, nr: nr + 1 };
}

export function ladung(daten: AuftragsDaten, lage: Lage): number {
  const m = daten.mechanik;
  return m.art === 'laden' ? lage.karren.reduce((summe, id) => summe + (m.dinge.find((d) => d.id === id)?.wert ?? 0), 0) : 0;
}

/** Alle Teile der Tat eines Auftrags (dieselben Kennungen wie `deed.parts` im Kapitel). */
export function auftragsTeile(daten: AuftragsDaten): string[] {
  const m = daten.mechanik;
  if (istHandgriff(m)) return handgriffTeile(m);
  switch (m.art) {
    case 'laden':
      return m.fuhren.map((f) => f.teil);
    case 'sortieren':
      return m.dinge.map((d) => d.id);
    case 'suchen':
      return m.funde.flatMap((f) => (f.teil ? [f.teil] : []));
    case 'bestimmen':
      return [...(m.extern?.map((e) => e.teil) ?? []), ...m.funde.map((f) => f.teil)];
    case 'reihenfolge':
      return m.stationen.map((s) => s.teil);
    case 'messen':
      return m.strecken.map((s) => s.teil);
    case 'ernte':
      return [...m.beete.map((b) => b.teil), m.teil];
    case 'extern':
      return [...m.teile];
  }
}

export const dingName = (daten: AuftragsDaten, id: string): string => {
  const m = daten.mechanik;
  return (m.art === 'suchen' ? m.funde : m.art === 'laden' || m.art === 'sortieren' ? m.dinge : []).find((d) => d.id === id)?.name ?? id;
};

/** Stellen (ohne den Geber), an denen es während der Tat etwas zu tun gibt. */
export function aktiveStellen(daten: AuftragsDaten, erledigt: ReadonlySet<string>, lage: Lage): string[] {
  const m = daten.mechanik;
  if (istHandgriff(m)) return handgriffAktiv(m, erledigt);
  switch (m.art) {
    case 'suchen':
      return m.funde.filter((f) => !f.teil || !erledigt.has(f.teil)).map((f) => f.id);
    case 'laden':
      return [...m.dinge.filter((d) => !lage.karren.includes(d.id)).map((d) => d.id), m.ziel.id];
    case 'sortieren':
      return [...m.dinge.filter((d) => !erledigt.has(d.id)).map((d) => d.id), ...m.ziele.map((z) => z.id)];
    case 'bestimmen':
      return m.funde.filter((f) => !erledigt.has(f.teil)).map((f) => f.id);
    case 'reihenfolge':
      return m.stationen.filter((s) => !erledigt.has(s.teil)).map((s) => s.id);
    case 'messen':
      return m.strecken.filter((s) => !erledigt.has(s.teil)).flatMap((s) => [`${s.teil}a`, `${s.teil}b`]);
    case 'ernte':
      return [...m.beete.filter((b) => !erledigt.has(b.teil)).map((b) => b.id), ...(erledigt.has(m.teil) ? [] : [m.waage.id])];
    case 'extern':
      return m.boden?.filter((b) => !erledigt.has(b.teil)).map((b) => b.id) ?? [];
  }
}

/** Was die Stelle sagt und anbietet; `null`: nichts. */
export function auftragsTafel(daten: AuftragsDaten, erledigt: ReadonlySet<string>, lage: Lage, station: string, stationen?: AuftragsBau['stationen']): AuftragsTafel | null {
  const m = daten.mechanik;
  if (!aktiveStellen(daten, erledigt, lage).includes(station)) return null;
  if (istHandgriff(m)) return handgriffTafel(m, erledigt, lage, station);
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
  if (m.art === 'bestimmen') {
    const f = m.funde.find((x) => x.id === station)!;
    return { titel: f.name, text: f.text, knoepfe: f.antworten.map((a, i) => ({ label: a.label, aktion: { art: 'bestimmen', fund: f.id, wahl: i } })) };
  }
  if (m.art === 'reihenfolge') {
    const o = m.stationen.find((x) => x.id === station)!;
    return { titel: o.name, text: o.text, knoepfe: [{ label: 'Hier eintragen', aktion: { art: 'eintragen', station: o.id } }] };
  }
  if (m.art === 'messen') {
    const teil = station.slice(0, -1);
    const s = m.strecken.find((x) => x.teil === teil)!;
    if (station.endsWith('a')) {
      return lage.strecke === teil
        ? { titel: `${s.name}: Start`, text: 'Du zählst schon. Geh zur Stange „Ziel“.', knoepfe: [] }
        : { titel: `${s.name}: Start`, text: 'Hier beginnen, dann zur Stange „Ziel“ gehen und die Schritte zählen.', knoepfe: [{ label: 'Schritte zählen', aktion: { art: 'losgehen', strecke: teil } }] };
    }
    if (lage.strecke !== teil) return { titel: `${s.name}: Ziel`, text: 'Beginne beim Start dieser Strecke, damit du richtig zählst.', knoepfe: [] };
    const e = messung({ daten, stationen: stationen! }, teil);
    return {
      titel: `${s.name}: Ziel`,
      text: `Du hast ${e.schritte} Schritte gezählt, jeder ist 50 cm lang. Wie viele Zentimeter zeichnest du auf den Plan (1:200)?`,
      knoepfe: e.wahl.map((cm, i) => ({ label: `${komma(cm)} cm`, aktion: { art: 'messen', strecke: teil, wahl: i } })),
    };
  }
  if (m.art === 'ernte') {
    if (station === m.waage.id) {
      const offen = m.beete.filter((b) => !erledigt.has(b.teil)).length;
      if (offen > 0) return { titel: m.waage.name, text: `Erst alle Beete ernten. Es fehlen noch ${offen}.`, knoepfe: [] };
      const { wahl } = abrechnung(m);
      return {
        titel: m.waage.name,
        text: `Auf der Waage liegen ${m.beete.map((b) => `${komma(b.kg)} kg ${b.pflanze}`).join(', ')}. Wie viel ist das zusammen?`,
        knoepfe: wahl.map((kg, i) => ({ label: `${komma(kg)} kg`, aktion: { art: 'wiegen', wahl: i } })),
      };
    }
    const b = m.beete.find((x) => x.id === station)!;
    const stand = lage.beete?.[b.id];
    const titel = b.name;
    if (stand === 2) return { titel, text: `${b.pflanze} ist reif.`, knoepfe: [{ label: 'Ernten', aktion: { art: 'ernten', beet: b.id } }] };
    if (stand === 1) return { titel, text: 'Gesät. Jetzt braucht es Wasser.', knoepfe: [{ label: 'Gießen', aktion: { art: 'giessen', beet: b.id } }] };
    return { titel, text: 'Das Beet ist frei.', knoepfe: [{ label: `${b.pflanze} säen`, aktion: { art: 'saeen', beet: b.id } }] };
  }
  if (m.art === 'extern') {
    const b = m.boden!.find((x) => x.id === station)!;
    const buchstabe = m.buchstaben![m.teile.indexOf(b.teil)]!;
    return {
      titel: `Buchstabe „${buchstabe}“`,
      text: 'Denselben Buchstaben gibt es auch auf dem Parcours. Du suchst dir aus, wo du ihn holst.',
      knoepfe: [{ label: 'Einsammeln', aktion: { art: 'einsammeln', station: b.id } }],
    };
  }
  const ding = m.dinge.find((d) => d.id === station);
  if (ding) {
    if (lage.traegt === ding.id) return { titel: ding.name, text: 'Hier stand das, was du trägst.', knoepfe: [{ label: 'Zurücklegen', aktion: { art: 'zuruecklegen' } }] };
    if (lage.traegt) return { titel: ding.name, text: `Du trägst schon etwas: ${dingName(daten, lage.traegt)}.`, knoepfe: [] };
    return { titel: ding.name, text: m.art === 'laden' ? (m.look === 'stamm' ? 'Zum Dammstück tragen?' : 'Zum Karren tragen?') : (ding as { text: string }).text, knoepfe: [{ label: 'Aufheben', aktion: { art: 'nehmen', ding: ding.id } }] };
  }
  if (m.art === 'laden') {
    const f = fuhre(daten, erledigt);
    if (!f) return null;
    const holz = m.look === 'stamm';
    const nr = holz ? `${m.teilName ?? 'Dammstück'} ${f.nr}` : `Fuhre ${f.nr}`;
    // Das zweite Mehlziel steht in Tonnen, so wie der Müller es sagt.
    const wunsch = m.einheit === 'kg' && f.wert === 100 ? '0,1 t' : mengeText(m.einheit, f.wert);
    const anzahl = f.anzahl ? ` mit ${f.anzahl} ${holz ? 'Stämmen' : 'Säcken'}` : '';
    const stand = `${nr}: ${mengeText(m.einheit, ladung(daten, lage))} ${holz ? 'liegen hier' : 'liegen auf dem Karren'}, gewünscht sind genau ${wunsch}${anzahl}.`;
    const knoepfe: AuftragsTafel['knoepfe'][number][] = [];
    if (lage.traegt) knoepfe.push({ label: holz ? 'Stamm einlegen' : 'Sack auflegen', aktion: { art: 'ablegen', ziel: station } });
    else if (lage.karren.length > 0) knoepfe.push({ label: holz ? 'Obersten Stamm nehmen' : 'Obersten Sack nehmen', aktion: { art: 'abladen' } });
    return { titel: m.ziel.name, text: lage.traegt || lage.karren.length > 0 ? stand : `${stand} ${holz ? 'Die Stämme' : 'Die Säcke'} liegen nebenan.`, knoepfe };
  }
  const ziel = m.ziele.find((z) => z.id === station)!;
  return {
    titel: ziel.name,
    text: lage.traegt ? `Du trägst: ${dingName(daten, lage.traegt)}.` : ziel.richtung ? 'Hol dir zuerst einen Brief.' : 'Bring mir eine passende Kiste.',
    knoepfe: lage.traegt ? [{ label: ziel.richtung ? 'Brief einwerfen' : 'Hier abstellen', aktion: { art: 'ablegen', ziel: station } }] : [],
  };
}

/** Führt eine Aktion aus. `teil`: Damit ist ein Teil der Tat erledigt. */
export function auftragsTun(daten: AuftragsDaten, erledigt: ReadonlySet<string>, lage: Lage, aktion: AuftragsAktion, stationen?: AuftragsBau['stationen']): { lage: Lage; meldung?: string; teil?: string } {
  const m = daten.mechanik;
  if (istHandgriff(m)) return handgriffTun(m, erledigt, lage, aktion);
  switch (aktion.art) {
    case 'nehmen':
      return (m.art === 'laden' || m.art === 'sortieren') && !lage.traegt && !lage.karren.includes(aktion.ding) && m.dinge.some((d) => d.id === aktion.ding) ? { lage: { ...lage, traegt: aktion.ding } } : { lage };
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
    case 'bestimmen': {
      if (m.art !== 'bestimmen') return { lage };
      const f = m.funde.find((x) => x.id === aktion.fund);
      const a = f?.antworten[aktion.wahl];
      if (!f || !a || erledigt.has(f.teil)) return { lage };
      return a.richtig ? { lage, teil: f.teil, meldung: f.lob } : { lage, meldung: a.hinweis! };
    }
    case 'eintragen': {
      if (m.art !== 'reihenfolge') return { lage };
      const nr = m.stationen.findIndex((x) => x.id === aktion.station);
      const o = m.stationen[nr];
      if (!o || erledigt.has(o.teil)) return { lage };
      // Erst alles flussaufwärts, dann dieser Ort.
      if (m.stationen.slice(0, nr).some((x) => !erledigt.has(x.teil))) return { lage, meldung: 'Noch nicht: Weiter flussaufwärts liegt ein Ort, den du noch nicht eingetragen hast. Beginne an der Quelle.' };
      return { lage, teil: o.teil, meldung: `Eingetragen als Nummer ${nr + 1}.` };
    }
    case 'losgehen':
      return m.art === 'messen' && !erledigt.has(aktion.strecke) ? { lage: { ...lage, strecke: aktion.strecke }, meldung: 'Start! Geh zur Stange „Ziel“.' } : { lage };
    case 'messen': {
      if (m.art !== 'messen' || lage.strecke !== aktion.strecke || erledigt.has(aktion.strecke)) return { lage };
      const e = messung({ daten, stationen: stationen! }, aktion.strecke);
      const cm = e.wahl[aktion.wahl];
      if (cm === e.cm) return { lage: { traegt: null, karren: [] }, teil: aktion.strecke, meldung: `${e.schritte} Schritte sind ${e.meter} m, auf dem Plan ${komma(e.cm)} cm.` };
      return { lage, meldung: cm === e.meter ? `Das sind die Meter in Wirklichkeit. Auf dem Plan sind 2 m nur 1 cm.` : 'Rechne erst die Schritte in Meter um (2 Schritte sind 1 m), dann teile durch 2.' };
    }
    case 'saeen':
    case 'giessen':
    case 'ernten': {
      if (m.art !== 'ernte') return { lage };
      const b = m.beete.find((x) => x.id === aktion.beet);
      if (!b || erledigt.has(b.teil)) return { lage };
      const stand = lage.beete?.[b.id];
      if (aktion.art === 'saeen' && !stand) return { lage: { ...lage, beete: { ...lage.beete, [b.id]: 1 } } };
      if (aktion.art === 'giessen' && stand === 1) return { lage: { ...lage, beete: { ...lage.beete, [b.id]: 2 } }, meldung: `${b.pflanze} ist schon reif.` };
      if (aktion.art !== 'ernten' || stand !== 2) return { lage };
      return { lage, teil: b.teil, meldung: `Geerntet: ${komma(b.kg)} kg ${b.pflanze}.` };
    }
    case 'wiegen': {
      if (m.art !== 'ernte' || erledigt.has(m.teil) || m.beete.some((b) => !erledigt.has(b.teil))) return { lage };
      const a = abrechnung(m);
      if (a.wahl[aktion.wahl] === a.kg) return { lage, teil: m.teil, meldung: `Genau: ${komma(a.kg)} kg.` };
      return { lage, meldung: 'Schreib die Zahlen so untereinander, dass Komma unter Komma steht.' };
    }
    case 'einsammeln': {
      if (m.art !== 'extern') return { lage };
      const b = m.boden?.find((x) => x.id === aktion.station);
      if (!b || erledigt.has(b.teil)) return { lage };
      return { lage, teil: b.teil, meldung: `Buchstabe „${m.buchstaben![m.teile.indexOf(b.teil)]}“ eingesammelt!` };
    }
    case 'weiter':
    case 'werfen':
    case 'auswerfen':
    case 'fang':
    case 'auflegen':
    case 'antworten':
    case 'drehen':
    case 'betreten':
    case 'pflegen':
    case 'laeuten':
    case 'graben':
    case 'trennen':
    case 'stellen':
    case 'stapeln':
    case 'peilen':
    case 'temperieren':
      return { lage };
    case 'ablegen': {
      const id = lage.traegt;
      if (!id) return { lage };
      if (m.art === 'laden') {
        const f = fuhre(daten, erledigt);
        if (!f) return { lage };
        const neu: Lage = { traegt: null, karren: [...lage.karren, id] };
        const holz = m.look === 'stamm';
        const summe = ladung(daten, neu);
        const [ist, soll] = [mengeText(m.einheit, summe), mengeText(m.einheit, f.wert)];
        const stimmt = summe === f.wert && (!f.anzahl || neu.karren.length === f.anzahl);
        if (stimmt) return { lage: LEERE_LAGE, teil: f.teil, meldung: holz ? `Genau ${soll}: Das ${m.teilName ?? 'Dammstück'} ${f.nr} passt!` : `Genau ${soll}: Die Fuhre ${f.nr} rollt los!` };
        if (summe > f.wert) return { lage: neu, meldung: `${ist} sind mehr als ${soll}. Nimm ${holz ? 'einen Stamm' : 'einen Sack'} wieder herunter.` };
        if (summe === f.wert) return { lage: neu, meldung: `${holz ? 'Die Länge' : 'Das Gewicht'} stimmt, aber es sollen ${f.anzahl} ${holz ? 'Stämme' : 'Säcke'} sein. Probier eine andere Mischung.` };
        return { lage: neu, meldung: `${ist} ${holz ? 'liegen hier' : 'auf dem Karren'}.` };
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
