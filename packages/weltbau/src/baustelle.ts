/*
 * Die gemeinsame Baustelle (#2116) ohne Anbieterbindung: Nachrichten, Prüfung und Grenzen. Der Server ist nur ein dünner
 * Adapter darum. Es gibt keinen Freitext: Namen an den Zeigern sind die selbst gewählten Passnamen und werden nie
 * gespeichert.
 */
import { WIRKUNGEN, WIRKUNGEN_MAX, type Wirkung } from './atmosphaere';
import { wesenKosten, WESEN_MAX, type Wesen } from './wesen';
import { AUFTRAEGE_MAX, STATION_KOSTEN, type WeltAuftrag } from './auftraege';
import { flaechenKosten, FLAECHE_ZELLE, type Flaeche } from './flaechen';
import { blockAusPunkten, blockPunkte, G_BLOCK, G_MAX_BLOECKE, type GelaendeBlockDoc } from './gelaende';
import { ALT_MAX } from './grund';
import { ergebnis, gleich, ruecknahme, type Eintrag, type Schritt, type Stand } from './live';
import { lesen } from './regeln';
import { LIMITS, type BasisBlocker, type BauGruppe, type BauTeil, type BewegtTeil } from './types';
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { teilKosten, ZONE_BUDGET, zoneVon } from './zonen';

export const BAUSTELLE_WELT = 'mutschelbach';
export const BAUSTELLE_PROTOKOLL = 1;
/** Höchstens so viele Schritte je Nachricht (größere Änderungen werden geteilt). */
export const SCHRITTE_JE_NACHRICHT = 500;
/** Höchstens so viele Verbindungen gleichzeitig. */
export const BAUSTELLE_PLAETZE = 24;

export interface Zeiger {
  x: number;
  y: number;
  z: number;
}

export interface Mitbauer {
  id: string;
  name: string;
  zeiger?: Zeiger;
}

export type VomBauer =
  /**
   * Erste Nachricht; ohne gültige Einladung darf man nur zusehen. `grund: 2`: Der Client zeigt den neuen Boden (#2249);
   * sonst bekommt, was er baut, Bestandsschutz. `kranz: 1`: ebenso für den Umbau Klimakranz.
   */
  | { t: 'hallo'; einladung?: string; name?: string; grund?: 2; kranz?: 1 }
  | { t: 'schritte'; nr: number; schritte: Schritt[] }
  | { t: 'zeiger'; zeiger: Zeiger | null };

export type AnBauer =
  /** `person` ist die Nummer der Einladung (`null` = nur zusehen), `praefix` die Vorsilbe für neue Kennungen. */
  | { t: 'hallo'; ich: string; person: string | null; praefix: string; stand: [string, Eintrag][]; leute: Mitbauer[]; stopp: boolean }
  /** `von` und `nr` nennen den Absender und seine Nachricht; `abgelehnt` sieht nur der Absender. */
  | { t: 'schritte'; von: string; nr: number; werte: [string, Eintrag | null][]; abgelehnt?: Ablehnung }
  | { t: 'leute'; leute: Mitbauer[] }
  | { t: 'zeiger'; von: string; zeiger: Zeiger | null }
  | { t: 'stopp'; stopp: boolean }
  /** Der ganze Stand wurde ersetzt (Leeren oder Zurücksetzen durch den Betreiber). */
  | { t: 'neu'; stand: [string, Eintrag][] };

export type Ablehnung = 'stopp' | 'budget' | 'voll' | 'ungueltig' | 'sperre';

/** Geschützte Flächen (Startplatz, Portale, Tore): keine festen Teile, kein Geländebau, damit niemand eingesperrt wird. */
export type Sperre = Pick<BasisBlocker, 'x0' | 'z0' | 'x1' | 'z1'> & {
  /** Hier kommt gar nichts dazu, auch keine lose Zierde, gemalte Fläche, Wirkung und kein Lebewesen. Wegnehmen geht immer. */
  ganz?: boolean;
};

const SCHLUESSEL = /^(?:[twbgelq]:[A-Za-z0-9:#_-]{1,40}|[cfhk]:-?\d{1,3},-?\d{1,3}|a:stadt)$/;

/** Prüft einen Wert mit denselben Regeln wie ein ganzes Dokument; Unbekanntes wird nie gespeichert. `undefined` = ungültig. */
export function pruefeWert(k: unknown, v: unknown): Eintrag | null | undefined {
  if (typeof k !== 'string' || !SCHLUESSEL.test(k)) return undefined;
  if (v === null) return null;
  const art = k[0]!;
  const id = k.slice(2);
  const roh: Record<string, unknown> = { v: 1, welt: BAUSTELLE_WELT, grund: 2, kranz: 1, neu: [], weg: [], bewegt: [], gruppen: [] };
  if (art === 'w' || art === 'h' || art === 'k') return v === true ? true : undefined;
  if (typeof v !== 'object') return undefined;
  if (art === 't') roh.neu = [v];
  else if (art === 'b') roh.bewegt = [v];
  else if (art === 'g') roh.gruppen = [v];
  else if (art === 'f') roh.flaechen = [v];
  else if (art === 'a') roh.stimmung = v;
  else if (art === 'e') roh.wirkungen = [v];
  else if (art === 'l') roh.wesen = [v];
  else if (art === 'q') roh.auftraege = [v];
  else roh.gelaende = { k: 1, bloecke: [v] };
  const { doc, verworfen } = lesen(roh, BAUSTELLE_WELT, '');
  if (verworfen > 0) return undefined;
  if (art === 't') return doc.neu[0]?.id === id ? doc.neu[0] : undefined;
  if (art === 'b') return doc.bewegt[0]?.id === id ? doc.bewegt[0] : undefined;
  if (art === 'g') return doc.gruppen[0]?.id === id ? doc.gruppen[0] : undefined;
  if (art === 'f') {
    const f = doc.flaechen?.[0];
    return f && `${f.c[0]},${f.c[1]}` === id ? f : undefined;
  }
  if (art === 'a') return doc.stimmung;
  if (art === 'e') return doc.wirkungen?.[0]?.id === id ? doc.wirkungen[0] : undefined;
  if (art === 'l') return doc.wesen?.[0]?.id === id ? doc.wesen[0] : undefined;
  if (art === 'q') return doc.auftraege?.[0]?.id === id ? doc.auftraege[0] : undefined;
  const c = doc.gelaende?.bloecke[0];
  return c && `${c.c[0]},${c.c[1]}` === id ? c : undefined;
}

const GRENZE: Record<string, number> = { t: LIMITS.neu, w: LIMITS.weg, b: LIMITS.bewegt, g: LIMITS.gruppen, c: G_MAX_BLOECKE, f: LIMITS.flaechen, a: 1, e: WIRKUNGEN_MAX, l: WESEN_MAX, q: AUFTRAEGE_MAX, h: ALT_MAX, k: ALT_MAX };

/** Schlüssel des Bestandsschutzes: `h:` (schwimmbare Echaz) und `k:` (Klimakranz). Sie werden nie weggenommen. */
export const istSchutz = (k: string): boolean => k.startsWith('h:') || k.startsWith('k:');

export interface Angenommen {
  stand: Map<string, Eintrag>;
  /** Neue Werte der berührten Einträge, so wie sie jetzt gelten (auch für abgelehnte: der alte Wert, zum Zurückdrehen). */
  werte: [string, Eintrag | null][];
  /** Tatsächlich geänderte Schlüssel (zum Speichern). */
  geaendert: string[];
  /** Was wirklich geschah (vorher, nachher), für den Verlauf je Person. */
  gemacht: Schritt[];
  abgelehnt?: Ablehnung;
}

/** Wendet die Schritte einer Nachricht auf den Stand an, soweit Regeln, Obergrenzen und Zonenbudget es erlauben. */
export function annehmen(stand: Stand, schritte: unknown, stopp: boolean, sperren: readonly Sperre[] = []): Angenommen {
  const neu = new Map(stand);
  const werte = new Map<string, Eintrag | null>();
  const geaendert = new Set<string>();
  const gemacht: Schritt[] = [];
  let abgelehnt: Ablehnung | undefined;
  const liste = Array.isArray(schritte) ? schritte.slice(0, SCHRITTE_JE_NACHRICHT) : [];
  const anzahl: Record<string, number> = { t: 0, w: 0, b: 0, g: 0, c: 0, f: 0, a: 0, e: 0, l: 0, q: 0, h: 0, k: 0 };
  const zonen = new Map<string, number>();
  const buche = (t: BauTeil, vorzeichen: 1 | -1) => {
    const z = zoneVon(t.pos[0], t.pos[2]);
    zonen.set(z, (zonen.get(z) ?? 0) + vorzeichen * teilKosten(t));
  };
  const ortF = (f: Flaeche) => zoneVon(f.c[0] * FLAECHE_ZELLE, f.c[1] * FLAECHE_ZELLE);
  /** Punkte-Einträge (Wirkung, Lebewesen, Auftrag): was sie in welcher Zone kosten. */
  const punkte = (art: string, v: Eintrag): [string, number][] => {
    if (art === 'q') return (v as WeltAuftrag).s.map((p) => [zoneVon(p[0], p[2]), STATION_KOSTEN]);
    const w = v as Wirkung | Wesen;
    return [[zoneVon(w.p[0], w.p[2]), art === 'e' ? WIRKUNGEN[(w as Wirkung).a].kosten : wesenKosten(w as Wesen)]];
  };
  const buchePunkte = (art: string, v: Eintrag, vorzeichen: 1 | -1) => {
    for (const [z, n] of punkte(art, v)) zonen.set(z, (zonen.get(z) ?? 0) + vorzeichen * n);
  };
  for (const [k, v] of neu) {
    anzahl[k[0]!]! += 1;
    if (k.startsWith('t:')) buche(v as BauTeil, 1);
    else if (k.startsWith('f:')) zonen.set(ortF(v as Flaeche), (zonen.get(ortF(v as Flaeche)) ?? 0) + flaechenKosten(v as Flaeche));
    else if (k.startsWith('e:') || k.startsWith('l:') || k.startsWith('q:')) buchePunkte(k[0]!, v, 1);
  }
  // Erst alles Wegfallende: so passt ein Umbau innerhalb einer vollen Zone auch in einer Nachricht.
  const sortiert = [...liste].sort((a, b) => Number((a as Schritt | null)?.v !== null) - Number((b as Schritt | null)?.v !== null));
  for (const roh of sortiert) {
    const s = (roh ?? {}) as { k?: unknown; v?: unknown; alt?: unknown };
    const v = pruefeWert(s.k, s.v);
    const alt = pruefeWert(s.k, s.alt);
    if (v === undefined || alt === undefined) {
      abgelehnt ??= 'ungueltig';
      if (typeof s.k === 'string' && SCHLUESSEL.test(s.k)) werte.set(s.k, neu.get(s.k) ?? null);
      continue;
    }
    const k = s.k as string;
    const jetzt = neu.get(k) ?? null;
    let wert = ergebnis(jetzt, { k, v, alt });
    werte.set(k, jetzt);
    if (stopp) {
      abgelehnt = 'stopp';
      continue;
    }
    const art = k[0]!;
    // Bestandsschutz kommt nur dazu (etwa beim Einlesen eines alten Baus); wegnehmen kann ihn niemand beim Bauen.
    if ((art === 'h' || art === 'k') && wert === null) continue;
    if (art === 'c' && sperren.length > 0) {
      const frei = ohneSperrpunkte(k, jetzt, wert, sperren);
      if (!gleich(frei, wert)) abgelehnt ??= 'sperre';
      wert = frei;
    }
    if (gleich(jetzt, wert)) continue;
    if (wert !== null && versperrt(art, wert, sperren)) {
      abgelehnt ??= 'sperre';
      continue;
    }
    if (jetzt === null && anzahl[art]! >= GRENZE[art]!) {
      abgelehnt ??= 'voll';
      continue;
    }
    // Neue Teile ändert man in ihrem eigenen Eintrag; nur dort greifen Schutzflächen und Budget.
    if (wert !== null && ((art === 'b' && neu.has(`t:${k.slice(2)}`)) || (art === 't' && jetzt === null && neu.has(`b:${k.slice(2)}`)))) {
      abgelehnt ??= 'ungueltig';
      continue;
    }
    // Es gibt keinen Freitext: Gruppen heißen im gemeinsamen Stand alle gleich.
    if (art === 'g' && wert !== null) wert = { ...(wert as BauGruppe), name: 'Gruppe' };
    if (art === 't') {
      const vorher = jetzt as BauTeil | null;
      const nachher = wert as BauTeil | null;
      if (vorher) buche(vorher, -1);
      if (nachher) {
        const z = zoneVon(nachher.pos[0], nachher.pos[2]);
        const bisher = (zonen.get(z) ?? 0) + (vorher && zoneVon(vorher.pos[0], vorher.pos[2]) === z ? teilKosten(vorher) : 0);
        const dann = (zonen.get(z) ?? 0) + teilKosten(nachher);
        if (dann > ZONE_BUDGET && dann > bisher) {
          if (vorher) buche(vorher, 1);
          abgelehnt ??= 'budget';
          continue;
        }
        buche(nachher, 1);
      }
    }
    if (art === 'f') {
      const z = ortF((wert ?? jetzt) as Flaeche);
      const bisher = zonen.get(z) ?? 0;
      const dann = bisher - (jetzt ? flaechenKosten(jetzt as Flaeche) : 0) + (wert ? flaechenKosten(wert as Flaeche) : 0);
      if (dann > ZONE_BUDGET && dann > bisher) {
        abgelehnt ??= 'budget';
        continue;
      }
      zonen.set(z, dann);
    }
    if (art === 'e' || art === 'l' || art === 'q') {
      const vorher = jetzt as Eintrag | null;
      const nachher = wert as Eintrag | null;
      if (vorher) buchePunkte(art, vorher, -1);
      if (nachher) {
        const je = (liste: [string, number][]) => liste.reduce((m, [z, n]) => m.set(z, (m.get(z) ?? 0) + n), new Map<string, number>());
        const alte = vorher ? je(punkte(art, vorher)) : new Map<string, number>();
        // In einer übervollen Zone darf man noch ändern, was dort nicht teurer wird.
        const zuviel = [...je(punkte(art, nachher))].some(([z, n]) => (zonen.get(z) ?? 0) + n > ZONE_BUDGET && n > (alte.get(z) ?? 0));
        if (zuviel) {
          if (vorher) buchePunkte(art, vorher, 1);
          abgelehnt ??= 'budget';
          continue;
        }
        buchePunkte(art, nachher, 1);
      }
    }
    if (jetzt === null) anzahl[art]! += 1;
    if (wert === null) {
      anzahl[art]! -= 1;
      neu.delete(k);
    } else neu.set(k, wert);
    werte.set(k, wert);
    geaendert.add(k);
    gemacht.push({ k, v: wert, alt: jetzt });
  }
  return { stand: neu, werte: [...werte], geaendert: [...geaendert], gemacht, abgelehnt };
}

/** Ein festes oder verschobenes Teil in einer geschützten Fläche? */
function versperrt(art: string, wert: Eintrag, sperren: readonly Sperre[]): boolean {
  const trifft = (x0: number, z0: number, x1: number, z1: number) => sperren.some((r) => x0 < r.x1 && x1 > r.x0 && z0 < r.z1 && z1 > r.z0);
  const ganz = sperren.filter((r) => r.ganz);
  const inGanz = (x0: number, z0: number, x1: number, z1: number) => ganz.some((r) => x0 < r.x1 && x1 > r.x0 && z0 < r.z1 && z1 > r.z0);
  if (art === 't') {
    const t = wert as BauTeil;
    if (!hasKenneyModel(t)) return false;
    const b = placementBox(t);
    return (t.solid ? trifft : inGanz)(b.min[0], b.min[2], b.max[0], b.max[2]);
  }
  if (ganz.length > 0) {
    if (art === 'f') {
      const [x, z] = (wert as Flaeche).c.map((c) => c * FLAECHE_ZELLE) as [number, number];
      return inGanz(x, z, x + FLAECHE_ZELLE, z + FLAECHE_ZELLE);
    }
    if (art === 'e' || art === 'l') {
      const p = (wert as Wirkung | Wesen).p;
      return inGanz(p[0], p[2], p[0], p[2]);
    }
    if (art === 'q') return (wert as WeltAuftrag).s.some((p) => inGanz(p[0], p[2], p[0], p[2]));
  }
  if (art === 'b') {
    // Ob ein erzeugtes Teil fest ist, weiß der Server nicht: in die Fläche hinein darf keines verschoben werden.
    const p = (wert as BewegtTeil).pos;
    return !!p && trifft(p[0] - 0.5, p[2] - 0.5, p[0] + 0.5, p[2] + 0.5);
  }
  return false;
}

/** Geländepunkte in geschützten Flächen behalten ihren Wert. */
function ohneSperrpunkte(k: string, jetzt: Eintrag | null, wert: Eintrag | null, sperren: readonly Sperre[]): Eintrag | null {
  const c = k.slice(2).split(',').map(Number) as [number, number];
  const [x0, z0] = [c[0] * G_BLOCK, c[1] * G_BLOCK];
  const hier = sperren.filter((r) => r.x0 < x0 + G_BLOCK && r.x1 >= x0 && r.z0 < z0 + G_BLOCK && r.z1 >= z0);
  if (hier.length === 0) return wert;
  const alt = blockPunkte(jetzt as GelaendeBlockDoc | null);
  const neu = blockPunkte(wert as GelaendeBlockDoc | null);
  for (let i = 0; i < neu.h.length; i += 1) {
    const x = x0 + (i % G_BLOCK);
    const z = z0 + Math.floor(i / G_BLOCK);
    if (!hier.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)) continue;
    neu.h[i] = alt.h[i]!;
    neu.b[i] = alt.b[i]!;
  }
  return blockAusPunkten(c, neu.h, neu.b);
}

// ---------- Verlauf je Person ----------

/** Der Verlauf wird so lange aufbewahrt (nur Nummer der Einladung, Zeit und Änderung). */
export const VERLAUF_TAGE = 30;
export const VERLAUF_EINTRAEGE_MAX = 40_000;

export interface Verlaufseintrag extends Schritt {
  /** Zeitpunkt in Millisekunden. */
  z: number;
  /** Nummer der Einladung (`e3`) oder `leitung`. */
  p: string;
}

export interface Ruecknahme {
  /** Schritte vom jetzigen Stand aus. */
  schritte: Schritt[];
  /** Vorschau: neu Gebautes, das verschwindet; Gelöschtes oder Geändertes, das zurückkommt; von anderen Weiterbearbeitetes, das bleibt. */
  entfernt: number;
  wiederhergestellt: number;
  behalten: number;
}

/**
 * Alles zurücknehmen, was eine Person zwischen `von` und `bis` getan hat. `verlauf` ist zeitlich sortiert.
 * Von ihr neu Gebautes verschwindet ganz, auch wenn andere es seither verschoben haben. Bestehendes, das andere nach ihr
 * geändert haben, bleibt in deren Fassung (beim Gelände punktweise).
 */
export function ruecknahmePerson(stand: Stand, verlauf: readonly Verlaufseintrag[], p: string, von: number, bis: number): Ruecknahme {
  const eigene = verlauf.filter((e) => e.p === p && e.z >= von && e.z <= bis);
  const neuGebaut = new Set<string>();
  const gesehen = new Set<string>();
  for (const e of eigene) {
    if (!gesehen.has(e.k) && e.alt === null && (e.k.startsWith('t:') || e.k.startsWith('g:') || e.k.startsWith('e:') || e.k.startsWith('l:') || e.k.startsWith('q:'))) neuGebaut.add(e.k);
    gesehen.add(e.k);
  }
  // Bestandsschutz (`h:`, `k:`) bleibt.
  const schritte = ruecknahme(stand, eigene.filter((e) => !neuGebaut.has(e.k) && !istSchutz(e.k)));
  for (const k of neuGebaut) {
    const alt = stand.get(k);
    if (alt !== undefined) schritte.push({ k, v: null, alt });
  }
  const beruehrt = new Set(schritte.map((s) => s.k));
  let behalten = 0;
  for (const k of gesehen) {
    const zuletzt = [...verlauf].reverse().find((e) => e.k === k);
    if (!beruehrt.has(k) && zuletzt && zuletzt.p !== p && stand.has(k)) behalten += 1;
  }
  const entfernt = schritte.filter((s) => neuGebaut.has(s.k)).length;
  return { schritte, entfernt, wiederhergestellt: schritte.length - entfernt, behalten };
}

/** Name am Zeiger: kurz und ohne Steuerzeichen. */
export function sichererName(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/[\p{C}<>]/gu, '').trim().slice(0, 24) : '';
  return s || 'Gast';
}

export function sichererZeiger(v: unknown): Zeiger | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const n = [o.x, o.y, o.z];
  if (!n.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= LIMITS.radius)) return null;
  return { x: n[0] as number, y: n[1] as number, z: n[2] as number };
}
