/*
 * Gemeinsames Bauen (#2116): Das Änderungsdokument als Liste einzelner Einträge. Wer baut, schickt nur die Einträge, die
 * sich geändert haben; die Baustelle ordnet sie und schickt das Ergebnis an alle. Gelände wird punktweise zusammengeführt,
 * damit zwei Personen im selben 32-m-Block formen können; alles andere gilt je Eintrag („der letzte Schritt zählt“).
 * Rein, ohne DOM, für Browser und Server.
 */
import type { Stimmung, Wirkung } from './atmosphaere';
import type { Flaeche } from './flaechen';
import type { Wesen } from './wesen';
import type { WeltAuftrag } from './auftraege';
import { blockAusPunkten, blockPunkte, type GelaendeBlockDoc } from './gelaende';
import { leeresBau, type BauGruppe, type BauTeil, type BewegtTeil, type WeltBau } from './types';

/** `t:` neues Teil, `w:` entferntes erzeugtes Teil, `b:` verändertes erzeugtes Teil, `g:` Gruppe, `c:` Geländeblock, `f:` Gebietszelle, `a:stadt` Tageszeit und Wetter, `e:` Wirkung, `l:` Lebewesen, `q:` Auftrag, `h:` Zelle mit Bestandsschutz. */
export type Eintrag = BauTeil | true | BewegtTeil | BauGruppe | GelaendeBlockDoc | Flaeche | Stimmung | Wirkung | Wesen | WeltAuftrag;
export type Stand = ReadonlyMap<string, Eintrag>;

/** Ein Schritt an einem Eintrag: von `alt` nach `v` (`null` = gibt es nicht). */
export interface Schritt {
  k: string;
  v: Eintrag | null;
  alt: Eintrag | null;
}

export function zerlegen(doc: WeltBau): Map<string, Eintrag> {
  const m = new Map<string, Eintrag>();
  for (const t of doc.neu) m.set(`t:${t.id}`, t);
  for (const id of doc.weg) m.set(`w:${id}`, true);
  for (const b of doc.bewegt) m.set(`b:${b.id}`, b);
  for (const g of doc.gruppen) m.set(`g:${g.id}`, g);
  for (const c of doc.gelaende?.bloecke ?? []) m.set(`c:${c.c[0]},${c.c[1]}`, c);
  for (const f of doc.flaechen ?? []) m.set(`f:${f.c[0]},${f.c[1]}`, f);
  for (const c of doc.alt ?? []) m.set(`h:${c[0]},${c[1]}`, true);
  for (const c of doc.altKranz ?? []) m.set(`k:${c[0]},${c[1]}`, true);
  if (doc.stimmung) m.set('a:stadt', doc.stimmung);
  for (const w of doc.wirkungen ?? []) m.set(`e:${w.id}`, w);
  for (const w of doc.wesen ?? []) m.set(`l:${w.id}`, w);
  for (const q of doc.auftraege ?? []) m.set(`q:${q.id}`, q);
  return m;
}

export function zusammensetzen(stand: Stand, welt: string, basis: string): WeltBau {
  const doc = leeresBau(welt, basis);
  const bloecke: GelaendeBlockDoc[] = [];
  const flaechen: Flaeche[] = [];
  const alt: [number, number][] = [];
  const altKranz: [number, number][] = [];
  const wirkungen: Wirkung[] = [];
  const wesen: Wesen[] = [];
  const auftraege: WeltAuftrag[] = [];
  for (const [k, v] of stand) {
    if (k.startsWith('t:')) doc.neu.push(v as BauTeil);
    else if (k.startsWith('w:')) doc.weg.push(k.slice(2));
    else if (k.startsWith('b:')) doc.bewegt.push(v as BewegtTeil);
    else if (k.startsWith('g:')) doc.gruppen.push(v as BauGruppe);
    else if (k.startsWith('c:')) bloecke.push(v as GelaendeBlockDoc);
    else if (k.startsWith('f:')) flaechen.push(v as Flaeche);
    else if (k.startsWith('h:')) alt.push(k.slice(2).split(',').map(Number) as [number, number]);
    else if (k.startsWith('k:')) altKranz.push(k.slice(2).split(',').map(Number) as [number, number]);
    else if (k === 'a:stadt') doc.stimmung = v as Stimmung;
    else if (k.startsWith('e:')) wirkungen.push(v as Wirkung);
    else if (k.startsWith('l:')) wesen.push(v as Wesen);
    else if (k.startsWith('q:')) auftraege.push(v as WeltAuftrag);
  }
  if (bloecke.length > 0) doc.gelaende = { k: 1, bloecke };
  if (flaechen.length > 0) doc.flaechen = flaechen;
  if (wirkungen.length > 0) doc.wirkungen = wirkungen;
  if (alt.length > 0) doc.alt = alt;
  if (altKranz.length > 0) doc.altKranz = altKranz;
  if (wesen.length > 0) doc.wesen = wesen;
  if (auftraege.length > 0) doc.auftraege = auftraege;
  return doc;
}

export function gleich(a: Eintrag | null, b: Eintrag | null): boolean {
  return a === b || (a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b));
}

/** Schritte, die aus dem Stand `vorher` den Stand `nachher` machen. */
export function unterschied(vorher: Stand, nachher: Stand): Schritt[] {
  const out: Schritt[] = [];
  for (const [k, v] of nachher) {
    const alt = vorher.get(k) ?? null;
    if (!gleich(alt, v)) out.push({ k, v, alt });
  }
  for (const [k, alt] of vorher) if (!nachher.has(k)) out.push({ k, v: null, alt });
  return out;
}

/** Je Punkt: wo `nimm` zutrifft, gilt `v`, sonst `jetzt`; `nimm` bekommt Index und Feld (0 Höhe, 1 Boden). */
function punkte(jetzt: Eintrag | null, alt: Eintrag | null, v: Eintrag | null, c: [number, number], nimm: (cur: number, alt: number, neu: number) => number): Eintrag | null {
  const a = blockPunkte(alt as GelaendeBlockDoc | null);
  const n = blockPunkte(v as GelaendeBlockDoc | null);
  const j = blockPunkte(jetzt as GelaendeBlockDoc | null);
  j.h.forEach((cur, i) => (j.h[i] = nimm(cur, a.h[i]!, n.h[i]!)));
  j.b.forEach((cur, i) => (j.b[i] = nimm(cur, a.b[i]!, n.b[i]!)));
  return blockAusPunkten(c, j.h, j.b);
}

function blockOrt(k: string): [number, number] {
  const [x, z] = k.slice(2).split(',').map(Number) as [number, number];
  return [x, z];
}

/** Wert nach dem Schritt, ausgehend vom jetzigen Wert. Gelände: nur die Punkte, die der Schritt ändert. */
export function ergebnis(jetzt: Eintrag | null, s: Schritt): Eintrag | null {
  if (!s.k.startsWith('c:')) return s.v;
  return punkte(jetzt, s.alt, s.v, blockOrt(s.k), (cur, a, n) => (a === n ? cur : n));
}

export function anwendenSchritte(stand: Stand, schritte: readonly Schritt[]): Map<string, Eintrag> {
  const m = new Map(stand);
  for (const s of schritte) {
    const v = ergebnis(m.get(s.k) ?? null, s);
    if (v === null) m.delete(s.k);
    else m.set(s.k, v);
  }
  return m;
}

/**
 * Eigenes Rückgängig: nimmt nur zurück, was noch so dasteht, wie man es hinterlassen hat. Hat jemand anderes den Eintrag
 * (bei Gelände: den Punkt) inzwischen geändert, bleibt er. Ergibt Schritte vom jetzigen Stand aus.
 */
export function ruecknahme(stand: Stand, gemacht: readonly Schritt[]): Schritt[] {
  const jetzt = new Map<string, Eintrag | null>();
  // Rückwärts und fortlaufend: mehrere eigene Änderungen am selben Eintrag werden Schritt für Schritt zurückgenommen.
  for (let i = gemacht.length - 1; i >= 0; i -= 1) {
    const s = gemacht[i]!;
    const cur = jetzt.has(s.k) ? jetzt.get(s.k)! : (stand.get(s.k) ?? null);
    let v: Eintrag | null;
    if (s.k.startsWith('c:')) v = punkte(cur, s.alt, s.v, blockOrt(s.k), (c, a, n) => (a !== n && c === n ? a : c));
    else v = gleich(cur, s.v) ? s.alt : cur;
    jetzt.set(s.k, v);
  }
  const out: Schritt[] = [];
  for (const [k, v] of jetzt) {
    const alt = stand.get(k) ?? null;
    if (!gleich(alt, v)) out.push({ k, v, alt });
  }
  return out;
}
