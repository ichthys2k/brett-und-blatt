/*
 * Atmosphäre (#2116, Etappe 2 des Ausbaus): Tageszeit und Wetter für die ganze Stadt und gesetzte Wirkungen (Punkt mit
 * Radius: Regen oder Schnee an einem Ort, Nebel, Schmetterlinge, Rauch, Licht, Klänge). Gespeichert wird nur die Absicht;
 * gezeichnet wird in `welt3d/atmosphaere`. Rein, ohne three und DOM. Kein Gewitter, kein Blitz, die Nacht bleibt lesbar.
 */
import type { DonnerKlang } from './landwetter';
import type { WeltBau } from './types';

export const TAGESZEITEN = { tag: 'Tag', morgen: 'Morgen', abend: 'Abend', nacht: 'Nacht', lauf: 'Laufend (Tag und Nacht wechseln)' } as const;
export type Tageszeit = keyof typeof TAGESZEITEN;
export const WETTERLAGEN = { klar: 'Klar', bewoelkt: 'Bewölkt', nebel: 'Neblig', regen: 'Regen', schnee: 'Schnee' } as const;
export type Wetter = keyof typeof WETTERLAGEN;

export interface Stimmung {
  zeit: Tageszeit;
  wetter: Wetter;
}
/** Ohne Festlegung im Welt-Editor wechseln Tag und Nacht von selbst. */
export const STIMMUNG_STANDARD: Stimmung = { zeit: 'lauf', wetter: 'klar' };
/** Fester, heller Tag: für Nebenwelten und zum Bauen. */
export const STIMMUNG_TAG: Stimmung = { zeit: 'tag', wetter: 'klar' };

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
  /** Anteil Tag (1 = heller Tag, 0 = Morgen, Abend oder Nacht): so weit dürfen Landschaften Licht und Farbe ändern. */
  tag: number;
  /** Anteil tiefe Nacht; was zwischen `tag` und `nacht` fehlt, ist Dämmerung. */
  nacht: number;
  /** Faktor auf die Wolkenmenge (1 = gewöhnlich). */
  wolkig: number;
  /** Faktor je Kanal auf die Horizontfarbe für die Farbe am Zenit. */
  zenit: [number, number, number];
  /** Schein um die Sonne als RGB 0..255. */
  schein: [number, number, number];
  /** Sichtbarkeit der Sterne 0..1. */
  sterne: number;
  /** Richtung zur Sonne und zum Mond (Einheitsvektoren; y < 0 = unter dem Horizont). */
  sonnenOrt: [number, number, number];
  mondOrt: [number, number, number];
}

type Tripel = readonly [number, number, number];
interface Stufe {
  rgb: Tripel;
  hemi: number;
  sonne: number;
  tag: number;
  nacht: number;
  zenit: Tripel;
  schein: Tripel;
  sterne: number;
}
const NACHT: Stufe = { rgb: [0x2a, 0x35, 0x63], hemi: 0.55, sonne: 0.35, tag: 0, nacht: 1, zenit: [0.3, 0.36, 0.6], schein: [0, 0, 0], sterne: 1 };
const TAG: Stufe = { rgb: [0xbf, 0xe3, 0xf2], hemi: 1.0, sonne: 1.9, tag: 1, nacht: 0, zenit: [0.42, 0.66, 1], schein: [0xff, 0xf2, 0xcc], sterne: 0 };
const MORGEN: Stufe = { rgb: [0xf4, 0xc4, 0xa0], hemi: 0.85, sonne: 1.2, tag: 0, nacht: 0, zenit: [0.48, 0.72, 1.22], schein: [0xff, 0xc8, 0x78], sterne: 0 };
const ABEND: Stufe = { rgb: [0xef, 0x9d, 0x76], hemi: 0.8, sonne: 1.0, tag: 0, nacht: 0, zenit: [0.42, 0.62, 1.3], schein: [0xff, 0x9a, 0x50], sterne: 0.15 };
/** Verlauf im Wechsel: kurze Nacht, Morgen, langer Tag, Abend. */
const LAUF: readonly (readonly [number, Stufe])[] = [
  [0, NACHT],
  [0.07, NACHT],
  [0.15, MORGEN],
  [0.25, TAG],
  [0.74, TAG],
  [0.84, ABEND],
  [0.93, NACHT],
  [1, NACHT],
];

/** Richtung aus Himmelsrichtung (0 = Osten, π = Westen) und Höhe im Bogenmaß. */
const richtung = (seite: number, hoehe: number): [number, number, number] => [Math.cos(seite) * Math.cos(hoehe), Math.sin(hoehe), Math.sin(seite) * Math.cos(hoehe) * 0.8 - Math.cos(hoehe) * 0.2];
const einheit = ([x, y, z]: Tripel): [number, number, number] => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
/** Sonne und Mond auf ihrem Bogen; `p` wie im Verlauf, Aufgang bei 0.11, Untergang bei 0.89. */
function bahn(p: number): Pick<Himmel, 'sonnenOrt' | 'mondOrt'> {
  const t = (p - 0.11) / 0.78;
  const n = ((p - 0.89 + 1) % 1) / 0.22;
  const sonnenOrt = t >= 0 && t <= 1 ? richtung(Math.PI * t, Math.sin(Math.PI * t) * 0.65) : richtung(0, -0.5);
  const mondOrt = n <= 1 ? richtung(Math.PI * (0.2 + 0.6 * n), 0.2 + Math.sin(Math.PI * n) * 0.3) : richtung(0, -0.5);
  return { sonnenOrt: einheit(sonnenOrt), mondOrt: einheit(mondOrt) };
}
/** Stand der Gestirne zu den festen Tageszeiten. */
const FEST_PHASE = { morgen: 0.17, tag: 0.33, abend: 0.83, nacht: 0 } as const;

const zahl = (a: number, b: number, k: number) => a + (b - a) * k;
const drei = (a: Tripel, b: Tripel, k: number): [number, number, number] => [zahl(a[0], b[0], k), zahl(a[1], b[1], k), zahl(a[2], b[2], k)];

const mischung = (a: Stufe, b: Stufe, k: number, p: number): Himmel => ({
  farbe: drei(a.rgb, b.rgb, k),
  hemi: zahl(a.hemi, b.hemi, k),
  sonne: zahl(a.sonne, b.sonne, k),
  sicht: 1,
  tag: zahl(a.tag, b.tag, k),
  nacht: zahl(a.nacht, b.nacht, k),
  wolkig: 1,
  zenit: drei(a.zenit, b.zenit, k),
  schein: drei(a.schein, b.schein, k),
  sterne: zahl(a.sterne, b.sterne, k),
  ...bahn(p),
});

function grundHimmel(zeit: Tageszeit, jetztMs: number): Himmel {
  if (zeit !== 'lauf') {
    const s = zeit === 'nacht' ? NACHT : zeit === 'morgen' ? MORGEN : zeit === 'abend' ? ABEND : TAG;
    return mischung(s, s, 0, FEST_PHASE[zeit]);
  }
  const p = (((jetztMs % LAUF_TAG_MS) + LAUF_TAG_MS) % LAUF_TAG_MS) / LAUF_TAG_MS;
  let i = 0;
  while (i < LAUF.length - 2 && p >= LAUF[i + 1]![0]) i += 1;
  const [a, b] = [LAUF[i]!, LAUF[i + 1]!];
  return mischung(a[1], b[1], (p - a[0]) / (b[0] - a[0] || 1), p);
}

export interface WetterStaerke {
  wolken: number;
  regen: number;
  schnee: number;
  nebel: number;
  /** Sandschleier: nur als Wetter eines Landes. */
  sand: number;
}

/** Wetter am Ort: das der Stadt, verstärkt durch nahe Wirkungen (im Randviertel weich auslaufend). */
export function wetterAm(stimmung: Stimmung | undefined, wirkungen: readonly Wirkung[] | undefined, x: number, z: number): WetterStaerke {
  const art = stimmung?.wetter ?? 'klar';
  const w: WetterStaerke = { wolken: art === 'klar' ? 0 : 1, regen: art === 'regen' ? 1 : 0, schnee: art === 'schnee' ? 1 : 0, nebel: art === 'nebel' ? 1 : 0, sand: 0 };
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
  return mitWetter(grundHimmel(zeit, jetztMs), wetter);
}

/** Legt ein Wetter über einen Himmel: grauer (oder sandfarben), dunkler, kürzere Sicht. */
export function mitWetter(h: Himmel, wetter: WetterStaerke): Himmel {
  const grauAnteil = Math.max(wetter.wolken * 0.55, wetter.nebel * 0.75);
  const hell = (h.farbe[0] + h.farbe[1] + h.farbe[2]) / 3;
  const grau = [hell * 0.95, hell, hell * 1.03];
  const klar = 1 - Math.max(wetter.wolken, wetter.nebel, wetter.sand);
  // Sandschleier: Farbe zum warmen Sand, so hell wie die Tageszeit.
  const sand = [hell * 1.12, hell * 0.9, hell * 0.64];
  const farbe = h.farbe.map((v, i) => {
    const g = v + (grau[i]! - v) * grauAnteil;
    return Math.round(Math.min(255, g + (sand[i]! - g) * 0.7 * wetter.sand));
  }) as [number, number, number];
  return {
    ...h,
    schein: h.schein.map((v) => v * klar) as [number, number, number],
    sterne: h.sterne * klar,
    farbe,
    hemi: h.hemi * (1 - 0.12 * wetter.wolken),
    sonne: h.sonne * (1 - 0.55 * wetter.wolken),
    sicht: h.sicht * (1 - Math.max(0.8 * wetter.nebel, 0.35 * wetter.regen, 0.45 * wetter.schnee, 0.6 * wetter.sand)),
  };
}

// ---------- Klänge ----------

export interface KlangRuf {
  name: WirkKlangName | DonnerKlang;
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
