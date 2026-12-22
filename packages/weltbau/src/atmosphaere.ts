/*
 * Atmosphäre (#2116, Etappe 2 des Ausbaus): Tageszeit und Wetter für die ganze Stadt und gesetzte Wirkungen (Punkt mit
 * Radius: Regen oder Schnee an einem Ort, Nebel, Schmetterlinge, Rauch, Licht, Klänge). Gespeichert wird nur die Absicht;
 * gezeichnet wird in `welt3d/atmosphaere`. Rein, ohne three und DOM. Kein Gewitter, kein Blitz, die Nacht bleibt lesbar.
 */
import type { WeltBau } from './types';

export const TAGESZEITEN = { tag: 'Tag', morgen: 'Morgen', abend: 'Abend', nacht: 'Nacht', lauf: 'Laufend (Tag und Nacht wechseln)' } as const;
export type Tageszeit = keyof typeof TAGESZEITEN;
export const WETTERLAGEN = { klar: 'Klar', bewoelkt: 'Bewölkt', nebel: 'Neblig', regen: 'Regen', schnee: 'Schnee' } as const;
export type Wetter = keyof typeof WETTERLAGEN;

export interface Stimmung {
  zeit: Tageszeit;
  wetter: Wetter;
}
export const STIMMUNG_STANDARD: Stimmung = { zeit: 'tag', wetter: 'klar' };

interface WirkArtInfo {
  name: string;
  /** Vorschlag, kleinster und größter Radius in Metern. */
  radius: [number, number, number];
  /** Punkte im Baubudget der Zone. */
  kosten: number;
  /** Klang aus dem Katalog mit Pause in Sekunden (von, bis). */
  klang?: { name: WirkKlangName; pause: [number, number]; laut: number };
}

export type WirkKlangName = 'umgebung-voegel' | 'umgebung-grillen' | 'umgebung-froesche' | 'wasser-bach' | 'wetter-regen';

export const WIRKUNGEN = {
  schmetterlinge: { name: 'Schmetterlinge', radius: [6, 2, 20], kosten: 8 },
  gluehwuermchen: { name: 'Glühwürmchen', radius: [6, 2, 20], kosten: 8 },
  blaetter: { name: 'Fallende Blätter', radius: [8, 3, 24], kosten: 10 },
  rauch: { name: 'Rauch', radius: [1, 0.5, 3], kosten: 6 },
  licht: { name: 'Licht', radius: [3, 1, 10], kosten: 4 },
  regen: { name: 'Regen hier', radius: [20, 6, 80], kosten: 4, klang: { name: 'wetter-regen', pause: [3, 5], laut: 0.3 } },
  schnee: { name: 'Schnee hier', radius: [20, 6, 80], kosten: 4 },
  nebel: { name: 'Nebel hier', radius: [20, 6, 80], kosten: 4 },
  voegel: { name: 'Vogelstimmen', radius: [15, 4, 50], kosten: 2, klang: { name: 'umgebung-voegel', pause: [6, 14], laut: 0.3 } },
  grillen: { name: 'Grillen', radius: [15, 4, 50], kosten: 2, klang: { name: 'umgebung-grillen', pause: [4, 10], laut: 0.3 } },
  froesche: { name: 'Frösche', radius: [12, 4, 40], kosten: 2, klang: { name: 'umgebung-froesche', pause: [5, 12], laut: 0.35 } },
  bach: { name: 'Plätschern', radius: [10, 3, 30], kosten: 2, klang: { name: 'wasser-bach', pause: [7, 12], laut: 0.4 } },
} as const satisfies Record<string, WirkArtInfo>;
export type WirkArt = keyof typeof WIRKUNGEN;

export interface Wirkung {
  id: string;
  a: WirkArt;
  p: [number, number, number];
  r: number;
}

export const WIRKUNGEN_MAX = 200;

export const istWirkArt = (v: unknown): v is WirkArt => typeof v === 'string' && Object.hasOwn(WIRKUNGEN, v);
export const istTageszeit = (v: unknown): v is Tageszeit => typeof v === 'string' && Object.hasOwn(TAGESZEITEN, v);
export const istWetter = (v: unknown): v is Wetter => typeof v === 'string' && Object.hasOwn(WETTERLAGEN, v);
export const wirkKlang = (a: WirkArt): WirkArtInfo['klang'] => (WIRKUNGEN[a] as WirkArtInfo).klang;

export function wirkRadius(a: WirkArt, r: number): number {
  const [vor, min, max] = WIRKUNGEN[a].radius;
  return Number.isFinite(r) ? Math.round(Math.min(max, Math.max(min, r)) * 10) / 10 : vor;
}

/** Stimmung der ganzen Stadt setzen; die Voreinstellung wird nicht gespeichert. */
export function setzeStimmung(doc: WeltBau, s: Stimmung): WeltBau {
  const next = { ...doc };
  if (s.zeit === STIMMUNG_STANDARD.zeit && s.wetter === STIMMUNG_STANDARD.wetter) delete next.stimmung;
  else next.stimmung = { zeit: s.zeit, wetter: s.wetter };
  return next;
}

/** Neue Wirkung; `null`, wenn die Obergrenze erreicht ist. */
export function setzeWirkung(doc: WeltBau, a: WirkArt, p: [number, number, number], r: number): WeltBau | null {
  const liste = doc.wirkungen ?? [];
  if (liste.length >= WIRKUNGEN_MAX) return null;
  const vor = doc.praefix ? `${doc.praefix}-e` : 'e';
  let max = 0;
  for (const w of liste) {
    const rest = w.id.startsWith(vor) ? w.id.slice(vor.length) : '';
    if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
  }
  const rund = (v: number) => Math.round(v * 100) / 100;
  return { ...doc, wirkungen: [...liste, { id: `${vor}${max + 1}`, a, p: [rund(p[0]), rund(p[1]), rund(p[2])], r: wirkRadius(a, r) }] };
}

/** Die Wirkung, deren Mittelpunkt dem Ort am nächsten liegt (höchstens `abstand` Meter). */
export function wirkungBei(doc: Pick<WeltBau, 'wirkungen'>, x: number, z: number, abstand = 4): Wirkung | null {
  let beste: Wirkung | null = null;
  let weit = abstand;
  for (const w of doc.wirkungen ?? []) {
    const d = Math.hypot(w.p[0] - x, w.p[2] - z);
    if (d <= weit) [beste, weit] = [w, d];
  }
  return beste;
}

export function entferneWirkung(doc: WeltBau, id: string): WeltBau {
  const rest = (doc.wirkungen ?? []).filter((w) => w.id !== id);
  const next = { ...doc };
  if (rest.length > 0) next.wirkungen = rest;
  else delete next.wirkungen;
  return next;
}

// ---------- Himmel und Wetter ----------

/** Ein ganzer Tag im laufenden Wechsel (Millisekunden). Alle Geräte rechnen ihn aus der Uhr. */
export const LAUF_TAG_MS = 12 * 60 * 1000;

export interface Himmel {
  /** Himmels- und Nebelfarbe als RGB 0..255. */
  farbe: [number, number, number];
  /** Stärke des Himmelslichts und der Sonne. */
  hemi: number;
  sonne: number;
  /** Faktor auf die Nebelweite (1 = klare Sicht). */
  sicht: number;
}

type Stufe = readonly [phase: number, rgb: readonly [number, number, number], hemi: number, sonne: number];
const NACHT: Stufe = [0, [0x2a, 0x35, 0x63], 0.55, 0.35];
const TAG: Stufe = [0, [0xbf, 0xe3, 0xf2], 1.0, 1.9];
const MORGEN: Stufe = [0, [0xf4, 0xc4, 0xa0], 0.85, 1.2];
const ABEND: Stufe = [0, [0xef, 0x9d, 0x76], 0.8, 1.0];
/** Verlauf im Wechsel: Nacht, Morgen, langer Tag, Abend, Nacht. */
const LAUF: readonly (readonly [number, Stufe])[] = [
  [0, NACHT],
  [0.16, NACHT],
  [0.24, MORGEN],
  [0.34, TAG],
  [0.68, TAG],
  [0.77, ABEND],
  [0.85, NACHT],
  [1, NACHT],
];

const mischung = (a: Stufe, b: Stufe, k: number): Himmel => ({
  farbe: [0, 1, 2].map((i) => a[1][i]! + (b[1][i]! - a[1][i]!) * k) as [number, number, number],
  hemi: a[2] + (b[2] - a[2]) * k,
  sonne: a[3] + (b[3] - a[3]) * k,
  sicht: 1,
});

function grundHimmel(zeit: Tageszeit, jetztMs: number): Himmel {
  if (zeit !== 'lauf') {
    const s = zeit === 'nacht' ? NACHT : zeit === 'morgen' ? MORGEN : zeit === 'abend' ? ABEND : TAG;
    return mischung(s, s, 0);
  }
  const p = (((jetztMs % LAUF_TAG_MS) + LAUF_TAG_MS) % LAUF_TAG_MS) / LAUF_TAG_MS;
  let i = 0;
  while (i < LAUF.length - 2 && p >= LAUF[i + 1]![0]) i += 1;
  const [a, b] = [LAUF[i]!, LAUF[i + 1]!];
  return mischung(a[1], b[1], (p - a[0]) / (b[0] - a[0] || 1));
}

export interface WetterStaerke {
  wolken: number;
  regen: number;
  schnee: number;
  nebel: number;
}

/** Wetter am Ort: das der Stadt, verstärkt durch nahe Wirkungen (im Randviertel weich auslaufend). */
export function wetterAm(stimmung: Stimmung | undefined, wirkungen: readonly Wirkung[] | undefined, x: number, z: number): WetterStaerke {
  const art = stimmung?.wetter ?? 'klar';
  const w: WetterStaerke = { wolken: art === 'klar' ? 0 : 1, regen: art === 'regen' ? 1 : 0, schnee: art === 'schnee' ? 1 : 0, nebel: art === 'nebel' ? 1 : 0 };
  for (const e of wirkungen ?? []) {
    if (e.a !== 'regen' && e.a !== 'schnee' && e.a !== 'nebel') continue;
    const k = Math.min(1, Math.max(0, (e.r - Math.hypot(e.p[0] - x, e.p[2] - z)) / (e.r * 0.25)));
    w[e.a] = Math.max(w[e.a], k);
    if (e.a !== 'nebel') w.wolken = Math.max(w.wolken, k * 0.7);
  }
  return w;
}

/** Himmel und Licht zur Zeit und zum Wetter am Ort. */
export function himmelBei(zeit: Tageszeit, wetter: WetterStaerke, jetztMs: number): Himmel {
  const h = grundHimmel(zeit, jetztMs);
  const grauAnteil = Math.max(wetter.wolken * 0.55, wetter.nebel * 0.75);
  const hell = (h.farbe[0] + h.farbe[1] + h.farbe[2]) / 3;
  const grau = [hell * 0.95, hell, hell * 1.03];
  return {
    farbe: h.farbe.map((v, i) => Math.round(Math.min(255, v + (grau[i]! - v) * grauAnteil))) as [number, number, number],
    hemi: h.hemi * (1 - 0.12 * wetter.wolken),
    sonne: h.sonne * (1 - 0.55 * wetter.wolken),
    sicht: 1 - Math.max(0.8 * wetter.nebel, 0.35 * wetter.regen, 0.45 * wetter.schnee),
  };
}

// ---------- Klänge ----------

export interface KlangRuf {
  name: WirkKlangName;
  volume: number;
}

/** Zeitplan der Klänge: ein Aufruf je Bild genügt, meist kommt nichts. Höchstens zwei Klänge zugleich. */
export class KlangPlan {
  private faellig = new Map<WirkKlangName, number>();
  private laufend: number[] = [];

  step(jetztMs: number, x: number, z: number, stimmung: Stimmung | undefined, wirkungen: readonly Wirkung[] | undefined, zufall: () => number): KlangRuf[] {
    // Je Klang zählt die nächste Quelle.
    const nah = new Map<WirkKlangName, { pause: [number, number]; volume: number }>();
    const merke = (a: WirkArt, anteil: number) => {
      const k = wirkKlang(a);
      if (!k || anteil <= 0) return;
      const volume = k.laut * anteil;
      if ((nah.get(k.name)?.volume ?? 0) < volume) nah.set(k.name, { pause: k.pause, volume });
    };
    if (stimmung?.wetter === 'regen') merke('regen', 0.8);
    for (const w of wirkungen ?? []) merke(w.a, Math.min(1, 2 * (1 - Math.hypot(w.p[0] - x, w.p[2] - z) / w.r)));

    this.laufend = this.laufend.filter((e) => e > jetztMs);
    for (const name of this.faellig.keys()) if (!nah.has(name)) this.faellig.delete(name);
    const rufe: KlangRuf[] = [];
    for (const [name, { pause, volume }] of nah) {
      const due = this.faellig.get(name);
      // Beim ersten Hören bald, aber nicht im selben Bild.
      if (due !== undefined && jetztMs < due) continue;
      this.faellig.set(name, jetztMs + (due === undefined ? 600 : (pause[0] + (pause[1] - pause[0]) * zufall()) * 1000));
      if (due === undefined || this.laufend.length >= 2) continue;
      this.laufend.push(jetztMs + 4000);
      rufe.push({ name, volume: Math.min(0.5, Math.max(0.05, volume)) });
    }
    return rufe;
  }
}
