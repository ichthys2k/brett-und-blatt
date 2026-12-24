import type { GameInfo } from '@brett-und-blatt/engine';
import type { HeraldToday } from './heraldToday';
// Reine Datei ohne Abhängigkeiten: die Web-App führt die Welten nicht als Paket.
import { STAND_KATEGORIEN } from '../../../../packages/worlds/dorf/src/karte';

/*
 * Marktplatz-Leben im Dorf (D4 #1905), reine Logik ohne Oberfläche: der „Marktrufer“ (Zeilen „Heute“ für Panel und
 * Schwarzes Brett) und die Auskunft zu den Orten (Spiegel, Rathaus, Brett, Marktstände). Nur lesen und öffnen;
 * an den Ständen öffnet sich der Figurenladen (Kauf mit Backzeit zu festen Preisen); Handel unter Spielern gibt es nicht (Entscheidung 19.12.: nur Händler an den Ständen).
 */

export interface HeuteQuellen {
  /** Tagesauftrag des Ausrufers oder `null`, solange er nicht freigeschaltet ist. */
  herald: Pick<HeraldToday, 'order' | 'paid'> | null;
  /** Neueste Spiele (höchstens drei, neueste zuerst). */
  neu: readonly string[];
  /** Tische von heute: „Mühle (Brettspiele)“. */
  tische: readonly string[];
  /** Portale von heute (Namen der Ziele). */
  portale: readonly string[];
  /** Termin des wöchentlichen Spielabends (nur in der Stadt, `spielabend.ts`). */
  spielabend?: string;
}

export interface HeuteZeile {
  id: 'spielabend' | 'auftrag' | 'neu' | 'tische' | 'portale';
  label: string;
  text: string;
}

/** Die Zeilen „Heute im Dorf“; leere Quellen entfallen. */
export function heuteZeilen(q: HeuteQuellen): HeuteZeile[] {
  const out: HeuteZeile[] = [];
  if (q.spielabend) out.push({ id: 'spielabend', label: 'Spielabend', text: q.spielabend });
  if (q.herald) out.push({ id: 'auftrag', label: 'Tagesauftrag', text: q.herald.paid ? 'Heute schon erledigt, danke!' : q.herald.order.task });
  if (q.neu.length > 0) out.push({ id: 'neu', label: 'Neue Spiele', text: q.neu.join(', ') });
  if (q.tische.length > 0) out.push({ id: 'tische', label: 'An den Tischen', text: q.tische.join(', ') });
  if (q.portale.length > 0) out.push({ id: 'portale', label: 'Portale', text: q.portale.join(', ') });
  return out;
}

/** Die drei jüngsten fertigen, angebotenen Spiele nach `releaseDates.json` (ohne Datum: nicht dabei). */
export function neuesteSpiele(infos: readonly Pick<GameInfo, 'id' | 'name' | 'draft' | 'unlisted'>[], dates: Readonly<Record<string, string>>, n = 3): string[] {
  return infos
    .filter((g) => !g.draft && !g.unlisted && dates[g.id])
    .sort((a, b) => dates[b.id]!.localeCompare(dates[a.id]!) || a.name.localeCompare(b.name, 'de'))
    .slice(0, n)
    .map((g) => g.name);
}

/** Eine Zeile fürs Schild („Heute: Tagesauftrag … · Neu: …“). */
export function heuteKurz(zeilen: readonly HeuteZeile[]): string {
  const t = zeilen.filter((z) => z.id === 'auftrag' || z.id === 'neu').map((z) => `${z.id === 'neu' ? 'Neu' : z.label}: ${z.text}`);
  return t.length > 0 ? `Heute – ${t.join(' · ')}` : 'Heute gibt es keine Neuigkeiten.';
}

export interface OrtAuskunft {
  text?: string;
  actions: readonly { id: string; label: string }[];
}

/** Auskunft zu einem Ort; `null` für Orte, die nur die Bühne selbst betreffen (Podest). */
export function ortAuskunft(placeId: string, zeilen: readonly HeuteZeile[], klasse: { leitung: boolean } | null = null): OrtAuskunft | null {
  // Turnierbühne (D5 #1906): im Klassendorf öffnet die Leitung hier den Turnier- und Spieleabend-Modus, sonst nur ein Hinweis.
  if (placeId === 'turnierbuehne') {
    if (!klasse) return { text: 'Turnierbühne: Turniere und Spieleabende leitet eine Klasse in ihrem Klassendorf.', actions: [] };
    return klasse.leitung
      ? { text: 'Turnierbühne: Hier öffnest du als Leitung Turniere und den Spieleabend für die Klasse.', actions: [{ id: 'turnier', label: 'Turniere und Spieleabend' }] }
      : { text: 'Turnierbühne: Hier leitet die Lehrkraft Turniere und den Spieleabend.', actions: [] };
  }
  if (placeId === 'spiegel') return { text: 'Spiegel: So sehen dich die anderen. Nur für dich, es wird nichts gesendet.', actions: [{ id: 'spiegel', label: 'Mich ansehen' }] };
  if (placeId === 'rathaus') return { text: 'Rathaus: Hier steht dein Quest- und Stempelbuch.', actions: [{ id: 'questbuch', label: 'Quest- und Stempelbuch' }] };
  if (placeId === 'brett') return { text: `Schwarzes Brett: ${heuteKurz(zeilen)}`, actions: [{ id: 'heute', label: 'Heute lesen' }] };
  if (placeId.startsWith('stand-')) {
    const k = STAND_KATEGORIEN[placeId.slice('stand-'.length)];
    if (!k) return null;
    return { text: `Auslage: ${k.name} – hier kaufst du mit deiner Backzeit zum festen Preis (nur beim Stand, einen Tausch unter Spielern gibt es nicht)`, actions: [{ id: `laden:${k.slot}`, label: `${k.name} ansehen und kaufen` }] };
  }
  return null;
}
