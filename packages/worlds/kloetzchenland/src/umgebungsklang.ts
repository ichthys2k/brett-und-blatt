/*
 * Umgebungsklänge für Klötzchenland (Welten-Ausbau 3.H, #1849/#1851): reine Logik ohne Browser, Audio und three.
 * Sie wählt aus Biom, Tageszeit, Wasser in der Nähe und nahen Tieren, WANN welcher der dreizehn im Katalog stehenden
 * Klänge leise erklingt. Zufall kommt als Funktion `rnd` (0..1) von außen, die Uhr als `jetztMs`; so ist alles testbar.
 * Standardmäßig an (seit 19.12.2026), aus mit `?umgebung=0`, gespeichert `0` unter `brett-und-blatt:umgebung` oder der
 * Schalter „Umgebungsklänge“ in den Welt-Einstellungen. Nichts Schreckhaftes, nie laut, höchstens zwei Klänge zugleich.
 */

export const UMGEBUNG_SWITCH_KEY = 'brett-und-blatt:umgebung';

export function umgebungEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('umgebung');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v !== '0' && v !== 'aus';
}

/** Die dreizehn Katalognamen, die diese Datei kennt. */
export type UmgebungsKlangName =
  | 'umgebung-grillen'
  | 'umgebung-grillen-kurz'
  | 'umgebung-froesche'
  | 'umgebung-wind-wueste'
  | 'wasser-bach'
  | 'wasser-platschen'
  | 'tier-kuh'
  | 'tier-ente'
  | 'tier-ziege'
  | 'tier-hahn'
  | 'umgebung-voegel'
  | 'wetter-regen';

export type UmgebungBiom = 'wiese' | 'wald' | 'wueste' | 'schnee' | 'sumpf';

/** Höchstens so viele Umgebungsklänge zugleich; ein Klang gilt als so lange „läuft noch“. */
export const UMGEBUNG_MAX_GLEICHZEITIG = 2;
export const UMGEBUNG_KLANG_DAUER_MS = 4000;
/** Höchste Lautstärke eines Aufrufs (Anteil an der eingestellten Lautstärke). */
export const UMGEBUNG_MAX_LAUTSTAERKE = 0.5;
/** Wasser zählt „in der Nähe“ bis zu diesem Abstand (Blöcke); Tiere bis `UMGEBUNG_TIER_RADIUS`. */
export const UMGEBUNG_WASSER_RADIUS = 6;
export const UMGEBUNG_TIER_RADIUS = 8;
/** Wasser und Tiere höchstens so oft prüfen (Millisekunden). */
export const UMGEBUNG_PRUEF_MS = 400;

/** Abstände (Millisekunden) je Kanal: [kürzester, längster]. */
export const UMGEBUNG_ABSTAND_MS = {
  grillen: [4000, 10_000],
  frosch: [5000, 12_000],
  wind: [8000, 16_000],
  bach: [7000, 12_000],
  tier: [12_000, 25_000],
  voegel: [6000, 14_000],
  regen: [3000, 5000],
  /** Hahn am Morgen: gelegentlich, auch ohne Tier in der Nähe. */
  hahnMorgen: [40_000, 90_000],
} as const satisfies Record<string, readonly [number, number]>;

/** Regen unter dieser Stärke (0..1) bleibt still; darüber folgt die Lautstärke der Stärke. */
export const REGEN_MIN_STAERKE = 0.15;

/** Wie oft die Grillen statt langem Zirpen nur kurz zirpen. */
export const GRILLEN_KURZ_ANTEIL = 0.3;

export interface UmgebungEingang {
  jetztMs: number;
  /** Schalter an. */
  an: boolean;
  /** Pausiert, Menü oder Fenster offen, Reiter unsichtbar: dann still. */
  still: boolean;
  biom: UmgebungBiom;
  nacht: boolean;
  /** Abstand zum nächsten Wasserblock in Blöcken, `null` ohne Wasser im Umkreis. */
  wasserAbstand: number | null;
  /** Die Figur steht im Wasser. */
  imWasser: boolean;
  /** Es ist früher Morgen (Sonnenaufgang bis Vormittag): der Hahn kräht gelegentlich. Fehlt: nein. */
  morgen?: boolean;
  /** Regenstärke 0..1 aus dem Wetterzustand (0 ohne Regen, auch bei Schnee). Fehlt: kein Regen. */
  regen?: number;
  /** Sichtbare Tiere (nur wenn Tiere aktiv sind, sonst leer) mit Abstand in Blöcken. */
  tiere: readonly { art: string; abstand: number }[];
}

export interface UmgebungKlang {
  name: UmgebungsKlangName;
  /** Anteil an der eingestellten Lautstärke, höchstens `UMGEBUNG_MAX_LAUTSTAERKE`. */
  volume: number;
}

const clampVol = (v: number): number => Math.min(UMGEBUNG_MAX_LAUTSTAERKE, Math.max(0.05, v));

/** Welcher Dauerkanal (Biom, Zeit) gilt hier? `null`: keiner. */
export function dauerKanal(biom: UmgebungBiom, nacht: boolean): 'grillen' | 'voegel' | 'frosch' | 'wind' | null {
  if (biom === 'sumpf') return 'frosch';
  if (biom === 'wueste') return 'wind';
  if (biom === 'wiese' || biom === 'wald') return nacht ? 'grillen' : 'voegel';
  return null;
}

/** Nächster Block, für den `istWasser` gilt, innerhalb von `radius` (Würfel, Abstand euklidisch); `null`, wenn keiner. */
export function naechsteWasserDistanz(
  pos: readonly [number, number, number],
  istWasser: (x: number, y: number, z: number) => boolean,
  radius = UMGEBUNG_WASSER_RADIUS,
): number | null {
  const cx = Math.floor(pos[0]);
  const cy = Math.floor(pos[1]);
  const cz = Math.floor(pos[2]);
  let best = Infinity;
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dz = -radius; dz <= radius; dz += 1) {
      const flat = dx * dx + dz * dz;
      if (flat >= best * best || flat > radius * radius) continue;
      for (let dy = -3; dy <= 3; dy += 1) {
        const d = Math.sqrt(flat + dy * dy);
        if (d < best && d <= radius && istWasser(cx + dx, cy + dy, cz + dz)) best = d;
      }
    }
  }
  return best === Infinity ? null : best;
}

type Kanal = 'dauer' | 'bach' | 'kuh' | 'ente' | 'ziege' | 'hahn';

/** Zeitplan der Umgebungsklänge: ein Aufruf je Bild genügt, er gibt meist eine leere Liste zurück. */
export class Umgebungsklang {
  private faellig = new Map<string, number>();
  private laufend: number[] = [];
  private warImWasser = false;
  private letzterDauer: string | null = null;

  reset(): void {
    this.faellig.clear();
    this.laufend = [];
    this.warImWasser = false;
    this.letzterDauer = null;
  }

  private abstand(a: readonly [number, number], rnd: () => number): number {
    return a[0] + (a[1] - a[0]) * rnd();
  }

  /** Setzt den Zeitplan eines Kanals; beim ersten Sehen erst nach einem Abstand, nie sofort. Gibt zurück, ob jetzt fällig. */
  private tick(key: string, an: boolean, jetztMs: number, a: readonly [number, number], rnd: () => number): boolean {
    if (!an) {
      this.faellig.delete(key);
      return false;
    }
    const due = this.faellig.get(key);
    if (due === undefined) {
      this.faellig.set(key, jetztMs + this.abstand(a, rnd));
      return false;
    }
    return jetztMs >= due;
  }

  private plane(key: string, jetztMs: number, a: readonly [number, number], rnd: () => number): void {
    this.faellig.set(key, jetztMs + this.abstand(a, rnd));
  }

  step(e: UmgebungEingang, rnd: () => number): UmgebungKlang[] {
    const out: UmgebungKlang[] = [];
    const jetzt = e.jetztMs;
    this.laufend = this.laufend.filter((ende) => ende > jetzt);
    const frei = (): boolean => this.laufend.length < UMGEBUNG_MAX_GLEICHZEITIG;
    const spiele = (name: UmgebungsKlangName, volume: number): void => {
      out.push({ name, volume: clampVol(volume) });
      this.laufend.push(jetzt + UMGEBUNG_KLANG_DAUER_MS);
    };

    if (!e.an) {
      this.reset();
      return out;
    }
    // Bei Stille (Menü, Pause) laufen die Zeitpläne weiter, aber nichts erklingt; Übergänge werden trotzdem verfolgt.
    const erlaubt = !e.still;

    // Eintauchen ins Wasser: einmal Platschen.
    if (e.imWasser && !this.warImWasser && erlaubt && frei()) spiele('wasser-platschen', 0.4);
    this.warImWasser = e.imWasser;

    // Dauerkanal je Biom und Tageszeit.
    const regen = e.regen ?? 0;
    const regnet = regen >= REGEN_MIN_STAERKE;
    // Bei Regen schweigen die Vögel.
    let dauer = dauerKanal(e.biom, e.nacht);
    if (dauer === 'voegel' && regnet) dauer = null;
    if (dauer !== this.letzterDauer) {
      for (const k of ['grillen', 'voegel', 'frosch', 'wind']) this.faellig.delete(k);
      this.letzterDauer = dauer;
    }
    if (dauer && this.tick(dauer, true, jetzt, UMGEBUNG_ABSTAND_MS[dauer], rnd)) {
      this.plane(dauer, jetzt, UMGEBUNG_ABSTAND_MS[dauer], rnd);
      if (erlaubt && frei()) {
        if (dauer === 'grillen') spiele(rnd() < GRILLEN_KURZ_ANTEIL ? 'umgebung-grillen-kurz' : 'umgebung-grillen', 0.3);
        else if (dauer === 'voegel') spiele('umgebung-voegel', 0.3);
        else if (dauer === 'frosch') spiele('umgebung-froesche', 0.35);
        else spiele('umgebung-wind-wueste', 0.15);
      }
    }

    // Regen: ein leiser Klang alle paar Sekunden, die Stärke steuert die Lautstärke; ohne Regen still.
    if (this.tick('regen', regnet, jetzt, UMGEBUNG_ABSTAND_MS.regen, rnd)) {
      this.plane('regen', jetzt, UMGEBUNG_ABSTAND_MS.regen, rnd);
      if (erlaubt && frei()) spiele('wetter-regen', 0.1 + 0.25 * Math.min(1, regen));
    }

    // Hahn am Morgen: gelegentlich, nur unter freiem Himmel in Wiese und Wald, nicht bei Regen.
    const hahnMorgen = e.morgen === true && !regnet && (e.biom === 'wiese' || e.biom === 'wald');
    if (this.tick('hahnMorgen', hahnMorgen, jetzt, UMGEBUNG_ABSTAND_MS.hahnMorgen, rnd)) {
      this.plane('hahnMorgen', jetzt, UMGEBUNG_ABSTAND_MS.hahnMorgen, rnd);
      if (erlaubt && frei()) spiele('tier-hahn', 0.25);
    }

    // Bach: leise, je näher desto lauter.
    const w = e.wasserAbstand;
    const nah = w !== null && w <= UMGEBUNG_WASSER_RADIUS && !e.imWasser;
    if (this.tick('bach', nah, jetzt, UMGEBUNG_ABSTAND_MS.bach, rnd)) {
      this.plane('bach', jetzt, UMGEBUNG_ABSTAND_MS.bach, rnd);
      if (erlaubt && frei() && w !== null) spiele('wasser-bach', 0.4 * (1 - w / (UMGEBUNG_WASSER_RADIUS + 1)) + 0.05);
    }

    // Tiere: Kuh, Ente und Ziege, nur wenn eines der Art nah genug ist.
    const arten: [Kanal, string, UmgebungsKlangName][] = [
      ['kuh', 'kuh', 'tier-kuh'],
      ['ente', 'ente', 'tier-ente'],
      ['ziege', 'ziege', 'tier-ziege'],
      ['hahn', 'hahn', 'tier-hahn'],
    ];
    for (const [key, art, name] of arten) {
      let d: number | null = null;
      for (const t of e.tiere) if (t.art === art && t.abstand <= UMGEBUNG_TIER_RADIUS && (d === null || t.abstand < d)) d = t.abstand;
      if (this.tick(key, d !== null, jetzt, UMGEBUNG_ABSTAND_MS.tier, rnd)) {
        this.plane(key, jetzt, UMGEBUNG_ABSTAND_MS.tier, rnd);
        if (erlaubt && frei() && d !== null) spiele(name, 0.4 * (1 - d / (UMGEBUNG_TIER_RADIUS + 1)) + 0.05);
      }
    }
    return out;
  }
}

/** Früher Morgen der Tageszeit (0..1): vom Sonnenaufgang bis zum Vormittag, Phase 0,22 bis 0,4. */
export function istMorgen(phase: number): boolean {
  const p = ((phase % 1) + 1) % 1;
  return p >= 0.22 && p < 0.4;
}
