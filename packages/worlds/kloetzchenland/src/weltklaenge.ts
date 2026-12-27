/*
 * Weltklänge für Klötzchenland (Welten-Ausbau 3.H, #1851): reine Logik ohne Browser, Audio und three.
 * Sie wählt aus dem Block (Schlüssel `VoxelBlockDef.key`), WELCHER der neuen Klänge passt: Schritte je Untergrund,
 * Schlag und Bruch beim Abbauen, weiches oder hartes Setzen. Dazu der Schrittakt nach zurückgelegter Strecke und ein Filter, der
 * bei ausgeschaltetem Schalter die neuen Namen auf die früheren Klänge zurückführt bzw. verwirft.
 * Standardmäßig an; aus mit `?weltklaenge=0`, gespeichert `0` unter `brett-und-blatt:weltklaenge` oder dem Schalter
 * „Schritte und Weltklänge“ in den Welt-Einstellungen. Alles leise und kurz.
 */

export const WELTKLAENGE_SWITCH_KEY = 'brett-und-blatt:weltklaenge';

export function weltklaengeEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('weltklaenge');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v !== '0' && v !== 'aus';
}

export type SchrittKlangName = 'schritt-gras' | 'schritt-stein' | 'schritt-holz' | 'schritt-sand' | 'schritt-schnee';
export type WeltKlangName =
  | SchrittKlangName
  | AbbauKlangName
  | 'block-setzen'
  | 'basteln-fertig'
  | 'tuer-auf'
  | 'tuer-zu'
  | 'kiste-auf'
  | 'kiste-zu'
  | 'angeln-wurf'
  | 'angeln-biss'
  | 'angeln-fang'
  | 'parcours-start'
  | 'parcours-stups'
  | 'parcours-ziel';

export type AbbauStoff = 'stein' | 'holz' | 'erde' | 'sand' | 'laub' | 'glas' | 'erz';
export type AbbauArt = 'schlag' | 'bruch';

/** Ausgewählte Varianten je Material (Klang-Repo, `abbau_<art>_<stoff>_<n>.mp3`). */
export const ABBAU_VARIANTEN = {
  schlag: { stein: ['b', 'c'], holz: ['a', 'b', 'c'], erde: ['a'], sand: ['a', 'b', 'c'], laub: ['a', 'b', 'c'], glas: ['a', 'b', 'c'], erz: ['a', 'b', 'c'] },
  bruch: { stein: ['a', 'b', 'c'], holz: ['a', 'b', 'c'], erde: ['a', 'b', 'c'], sand: ['a', 'b', 'c'], laub: ['a', 'b', 'c'], glas: ['a', 'b', 'c'], erz: ['a', 'b', 'c'] },
} as const satisfies Record<AbbauArt, Record<AbbauStoff, readonly string[]>>;

/** Katalognamen ohne Ziffern: a, b, c entsprechen den Dateien `_1`, `_2`, `_3`. */
export type AbbauKlangName = Exclude<`abbau-${AbbauArt}-${AbbauStoff}-${'a' | 'b' | 'c'}`, 'abbau-schlag-stein-a' | 'abbau-schlag-erde-b' | 'abbau-schlag-erde-c'>;

export type Untergrund = 'gras' | 'erde' | 'stein' | 'holz' | 'sand' | 'schnee';

const STEIN_KEYS = new Set(['stein', 'pflaster', 'dachziegel', 'backstein', 'erz', 'marmor', 'eis', 'glas', 'laterne', 'leuchtstein']);
const HOLZ_KEYS = new Set(['holz', 'planken', 'dunkelholz', 'fachwerk', 'tisch', 'werkbank', 'kiste', 'zaun-holz', 'zauntor-holz', 'tuer-holz', 'falltuer-holz', 'leiter', 'schild', 'wegweiser', 'kerze', 'stroh']);
const ERDE_KEYS = new Set(['erde', 'lehm']);

/** Welcher Untergrund steckt hinter einem Blockschlüssel? Unbekanntes und Luft zählen als Gras. */
export function untergrundOf(key: string | null | undefined): Untergrund {
  if (!key) return 'gras';
  if (key === 'sand') return 'sand';
  if (key === 'schnee') return 'schnee';
  if (ERDE_KEYS.has(key)) return 'erde';
  if (key.startsWith('halbstufe-') || key.startsWith('treppe-')) {
    const stoff = key.slice(key.indexOf('-') + 1);
    return STEIN_KEYS.has(stoff) ? 'stein' : 'holz';
  }
  if (STEIN_KEYS.has(key)) return 'stein';
  if (HOLZ_KEYS.has(key) || key.startsWith('band-')) return 'holz';
  return 'gras';
}

/** Schritt je Untergrund; Erde klingt wie Gras (Rest → Gras). */
export function schrittKlangOf(key: string | null | undefined): SchrittKlangName {
  const u = untergrundOf(key);
  return u === 'stein' ? 'schritt-stein' : u === 'holz' ? 'schritt-holz' : u === 'sand' ? 'schritt-sand' : u === 'schnee' ? 'schritt-schnee' : 'schritt-gras';
}

const GLAS_KEYS = new Set(['glas', 'eis', 'laterne', 'leuchtstein']);
const LAUB_KEYS = new Set(['laub', 'stroh']);

/** Aus welchem Material klingt ein Block beim Abbauen? */
export function abbauStoffOf(key: string | null | undefined): AbbauStoff {
  if (key === 'erz') return 'erz';
  if (key && GLAS_KEYS.has(key)) return 'glas';
  if (key && (LAUB_KEYS.has(key) || key.startsWith('wolle-') || key.startsWith('laub'))) return 'laub';
  const u = untergrundOf(key);
  if (u === 'stein' || u === 'holz') return u;
  return u === 'sand' || u === 'schnee' ? 'sand' : 'erde';
}

/** Ein Schlag oder der Bruch: eine der Varianten des Materials. */
export function abbauKlangOf(key: string | null | undefined, art: AbbauArt, rnd: () => number = Math.random): AbbauKlangName {
  const stoff = abbauStoffOf(key);
  const liste: readonly string[] = ABBAU_VARIANTEN[art][stoff];
  return `abbau-${art}-${stoff}-${liste[Math.min(liste.length - 1, Math.floor(rnd() * liste.length))]!}` as AbbauKlangName;
}

/** Erz in Folge: jeder weitere Bruch innerhalb der Frist klingt ein Stück höher. */
export const ERZ_FOLGE_MS = 6000;
export class ErzFolge {
  private anzahl = 0;
  private letzterMs = -1e9;

  /** Abspieltempo für diesen Bruch; anderes Gestein bleibt bei 1 und lässt die Folge bestehen. */
  bruch(key: string | null | undefined, jetztMs: number): number {
    if (key !== 'erz') return 1;
    this.anzahl = jetztMs - this.letzterMs <= ERZ_FOLGE_MS ? this.anzahl + 1 : 0;
    this.letzterMs = jetztMs;
    return 1 + 0.07 * Math.min(this.anzahl, 5);
  }
}

/** Setzen: Stein behält `stein-setzen`, alles Weiche (Holz, Erde, Gras, Sand, Schnee, Laub …) bekommt `block-setzen`. */
export function setzKlangOf(key: string | null | undefined): 'stein-setzen' | 'block-setzen' {
  return untergrundOf(key) === 'stein' ? 'stein-setzen' : 'block-setzen';
}

/** Öffnen oder Schließen einer Tür, eines Zauntors oder einer Falltür. */
export function tuerKlangOf(oeffnet: boolean): 'tuer-auf' | 'tuer-zu' {
  return oeffnet ? 'tuer-auf' : 'tuer-zu';
}

const ABBAU_ALT = Object.fromEntries(
  (['schlag', 'bruch'] as const).flatMap((art) =>
    Object.entries(ABBAU_VARIANTEN[art]).flatMap(([stoff, liste]) => liste.map((n) => [`abbau-${art}-${stoff}-${n}`, art === 'schlag' ? 'stein-setzen' : 'stein-fallen'])),
  ),
) as Record<AbbauKlangName, string>;

const NEU_ZU_ALT: Record<WeltKlangName, string | null> = {
  ...ABBAU_ALT,
  'schritt-gras': null,
  'schritt-stein': null,
  'schritt-holz': null,
  'schritt-sand': null,
  'schritt-schnee': null,
  'block-setzen': 'stein-setzen',
  'basteln-fertig': 'stein-setzen',
  'tuer-auf': 'stein-setzen',
  'tuer-zu': 'stein-setzen',
  'kiste-auf': null,
  'kiste-zu': null,
  'angeln-wurf': null,
  'angeln-biss': null,
  'angeln-fang': null,
  'parcours-start': null,
  'parcours-stups': null,
  'parcours-ziel': null,
};

/**
 * Filter für den Schalter: an → der Name bleibt; aus → die neuen Namen werden auf den früheren Klang (`stein-setzen`)
 * zurückgeführt (Brüche auf `stein-fallen`), Schritte, `kiste-auf` und `kiste-zu` entfallen (`null`). Fremde Namen gehen immer durch.
 */
export function weltKlangFilter<T extends string>(name: T, an: boolean): T | 'stein-setzen' | 'stein-fallen' | null {
  if (an || !Object.hasOwn(NEU_ZU_ALT, name)) return name;
  return NEU_ZU_ALT[name as unknown as WeltKlangName] as 'stein-setzen' | 'stein-fallen' | null;
}

/** Schrittlänge in Blöcken; kürzester Abstand zweier Schritte in Millisekunden; Lautstärke (Anteil). */
export const SCHRITT_STRECKE = 2.1;
export const SCHRITT_MIN_MS = 220;
export const SCHRITT_LAUTSTAERKE = 0.22;
/** Ein Sprung größer als dies (Blöcke je Bild) gilt als Versetzen (Teleport) und zählt nicht als Strecke. */
export const SCHRITT_SPRUNG = 3;

export interface SchrittEingang {
  jetztMs: number;
  an: boolean;
  /** Menü oder Fenster offen, Reiter unsichtbar. */
  still: boolean;
  pos: readonly [number, number, number];
  /** Auf festem Boden (nicht in der Luft). */
  grounded: boolean;
  imWasser: boolean;
  /** Sitzt, reitet oder ist sonst nicht zu Fuß unterwegs. */
  traegt?: boolean;
}

export interface SchrittKlang {
  /** Welcher Untergrund gilt, gibt der Aufrufer über `key` des Blocks unter den Füßen an. */
  volume: number;
}

/** Schrittakt nach Strecke: ein Aufruf je Bild; gibt `true`, wenn jetzt ein Schritt fällig ist (Untergrund wählt der Aufrufer). */
export class Schritte {
  private letzte: readonly [number, number, number] | null = null;
  private strecke = 0;
  private letzterMs = -1e9;

  reset(): void {
    this.letzte = null;
    this.strecke = 0;
    this.letzterMs = -1e9;
  }

  step(e: SchrittEingang, rnd: () => number = () => 0.5): SchrittKlang | null {
    const vorher = this.letzte;
    this.letzte = e.pos;
    if (!e.an) {
      this.strecke = 0;
      return null;
    }
    if (!vorher) return null;
    const d = Math.hypot(e.pos[0] - vorher[0], e.pos[2] - vorher[2]);
    // Luft, Wasser, Reiten und Versetzen zählen nicht; wer steht, legt keine Strecke zurück.
    if (!e.grounded || e.imWasser || e.traegt || d > SCHRITT_SPRUNG) {
      this.strecke = 0;
      return null;
    }
    this.strecke += d;
    if (this.strecke < SCHRITT_STRECKE) return null;
    this.strecke -= SCHRITT_STRECKE;
    if (this.strecke > SCHRITT_STRECKE) this.strecke = 0;
    if (e.jetztMs - this.letzterMs < SCHRITT_MIN_MS) return null;
    this.letzterMs = e.jetztMs;
    if (e.still) return null;
    return { volume: SCHRITT_LAUTSTAERKE * (0.8 + 0.4 * rnd()) };
  }
}
