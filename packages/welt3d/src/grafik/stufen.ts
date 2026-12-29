/*
 * Detailstufen aller 3D-Welten und die Regel, nach der „Automatisch“ sie wählt: Ziel sind 60 Bilder je Sekunde am Rechner
 * und 30 am Handy. Schwache Geräte und heiß gewordene Handys zeichnen gleichmäßig höchstens 30 Bilder je Sekunde.
 * Rein, ohne DOM und ohne three.
 */

export type GrafikWahl = 'auto' | 'sparsam' | 'voll';

export const GRAFIK_WAHLEN: readonly GrafikWahl[] = ['auto', 'sparsam', 'voll'];

export const liesWahl = (roh: string | null | undefined): GrafikWahl => (roh === 'sparsam' || roh === 'voll' ? roh : 'auto');

export const naechsteWahl = (wahl: GrafikWahl): GrafikWahl => GRAFIK_WAHLEN[(GRAFIK_WAHLEN.indexOf(wahl) + 1) % GRAFIK_WAHLEN.length]!;

export type Stufe = 0 | 1 | 2 | 3 | 4;

export interface Stufenwerte {
  /** Faktor auf die Sichtweiten für Häuser, Bewuchs, Gelände und Bodenstruktur. */
  weite: number;
  /** Anisotrope Filterung: je höher, desto schärfer bleiben Texturen in der Ferne. */
  aniso: number;
  /** Höchste Pixeldichte, mit der gezeichnet wird. */
  dprMax: number;
  /** Mehr Bildpunkte als der Bildschirm hat (Kantenglättung und Schärfe in der Ferne). */
  uebersampeln: number;
}

export const STUFEN: readonly Stufenwerte[] = [
  { weite: 1, aniso: 2, dprMax: 1, uebersampeln: 1 },
  { weite: 1, aniso: 4, dprMax: 1.25, uebersampeln: 1 },
  { weite: 1, aniso: 8, dprMax: 1.5, uebersampeln: 1 },
  { weite: 1.5, aniso: 16, dprMax: 2, uebersampeln: 1 },
  { weite: 2, aniso: 16, dprMax: 2, uebersampeln: 1.25 },
];

/** Fire-Tablets rechnen an den Bildpunkten: So viel Auflösung bekommt die 3D-Ansicht dort (Knöpfe und Schrift bleiben scharf). */
export const SPAR_DPR = 0.75;

export const dprFuer = (stufe: Stufe, geraeteDpr: number, sparen = false): number => {
  if (sparen) return SPAR_DPR;
  const s = STUFEN[stufe]!;
  return Math.min(s.dprMax, Math.max(1, geraeteDpr * s.uebersampeln));
};

export interface Geraet {
  /** Handy oder Tablet (Finger statt Maus). */
  handy: boolean;
  /** Wenig Kerne oder Speicher laut Browser. */
  schwach: boolean;
  /** Einfaches Tablet oder Handy, das bei Dauerlast warm wird (siehe `istSparGeraet`). */
  sparen?: boolean;
}

/**
 * Fire-Tablets (Silk oder Modellkennung `KF…`) und Geräte mit höchstens 4 GB Arbeitsspeicher. Die Zahl der Kerne zählt
 * nicht: Auch starke iPhones melden nur vier.
 */
export const istSparGeraet = (kennung: string, speicherGb: number | undefined): boolean => /\bSilk\/|\bKF[A-Z]{2,6}\b/.test(kennung) || (speicherGb ?? 8) <= 4;

/** Gleichmäßige Grenze der sparsamen Geräte in Bildern je Sekunde. */
export const SPAR_TAKT = 30;

export interface Ziel {
  /** Höchste Stufe, die die Automatik auf diesem Gerät nimmt. */
  max: Stufe;
  /** Stufe beim allerersten Besuch. */
  start: Stufe;
  /** Darunter wird es eine Stufe sparsamer. */
  runterUnter: number;
  /** Ab hier ist Luft für mehr. */
  raufAb: number;
  /** Feste Grenze in Bildern je Sekunde (0 = keine). */
  takt: number;
  /** Bleibt das Bild länger darunter, wird für den Rest der Sitzung auf `SPAR_TAKT` begrenzt (0 = nie). */
  drosselUnter: number;
}

export const zielFuer = (g: Geraet): Ziel =>
  !g.handy
    ? { max: 4, start: g.schwach ? 2 : 3, runterUnter: 52, raufAb: 57, takt: 0, drosselUnter: 0 }
    : g.sparen
      ? { max: 1, start: 0, runterUnter: 27, raufAb: 45, takt: SPAR_TAKT, drosselUnter: 0 }
      : { max: 3, start: g.schwach ? 1 : 2, runterUnter: 27, raufAb: 45, takt: 0, drosselUnter: 45 };

/** Die ersten Sekunden zählen nicht (Modelle und Gelände werden noch gebaut); nach jedem Wechsel erneut, kürzer. */
export const ANLAUF_S = 8;
export const RUHE_S = 4;
export const FENSTER_S = 4;
/** So viele Fenster nacheinander müssen zu langsam bzw. flüssig sein. */
export const LANGSAME_FENSTER = 2;
export const SCHNELLE_FENSTER = 3;
export const DROSSEL_FENSTER = 3;
/** Längere Pausen (Tab im Hintergrund, Ladehänger) zählen nicht. */
const PAUSE_S = 2;

export interface Regler {
  stufe: Stufe;
  /** Nach dem ersten Zurückschalten geht es nicht mehr darüber, damit nichts hin und her springt. */
  decke: Stufe;
  anlauf: number;
  zeit: number;
  bilder: number;
  langsam: number;
  schnell: number;
  /** Fenster nacheinander unter `drosselUnter`. */
  heiss: number;
  /** Das Gerät hält die Bildrate nicht: ab jetzt höchstens `SPAR_TAKT`. */
  gedrosselt: boolean;
  /** Zuletzt gemessene Bilder je Sekunde (0 = noch keine). */
  fps: number;
}

export const neuerRegler = (ziel: Ziel, gemerkt: Stufe | null = null): Regler => ({
  // Feste Grenze (sparsames Gerät): Eine früher gemerkte höhere Stufe gilt nicht mehr.
  stufe: Math.min(ziel.max, ziel.takt ? ziel.start : (gemerkt ?? ziel.start)) as Stufe,
  decke: ziel.max,
  anlauf: ANLAUF_S,
  zeit: 0,
  bilder: 0,
  langsam: 0,
  schnell: 0,
  heiss: 0,
  gedrosselt: false,
  fps: 0,
});

/** Zählt ein Bild mit seiner Dauer in Sekunden; `true`, wenn sich die Stufe oder die Drosselung geändert hat. Ändert `r`. */
export function zaehleBild(r: Regler, ziel: Ziel, dt: number): boolean {
  if (!(dt > 0) || dt > PAUSE_S) return false;
  if (r.anlauf > 0) {
    r.anlauf -= dt;
    return false;
  }
  r.zeit += dt;
  r.bilder += 1;
  if (r.zeit < FENSTER_S) return false;
  r.fps = r.bilder / r.zeit;
  r.zeit = 0;
  r.bilder = 0;
  r.langsam = r.fps < ziel.runterUnter ? r.langsam + 1 : 0;
  r.schnell = r.fps >= ziel.raufAb ? r.schnell + 1 : 0;
  r.heiss = r.fps < ziel.drosselUnter ? r.heiss + 1 : 0;
  const drosseln = !r.gedrosselt && r.heiss >= DROSSEL_FENSTER;
  if (drosseln) r.gedrosselt = true;
  let neu: number = r.stufe;
  if (r.langsam >= LANGSAME_FENSTER && r.stufe > 0) {
    // Weit unter dem Ziel: gleich zwei Stufen.
    neu = Math.max(0, r.stufe - (r.fps < ziel.runterUnter * 0.6 ? 2 : 1));
    r.decke = neu as Stufe;
  } else if (r.schnell >= SCHNELLE_FENSTER && r.stufe < r.decke) neu = r.stufe + 1;
  if (neu === r.stufe && !drosseln) return false;
  r.stufe = neu as Stufe;
  r.anlauf = RUHE_S;
  r.langsam = 0;
  r.schnell = 0;
  return true;
}

/** Wie viele Bilder je Sekunde höchstens gezeichnet werden (0 = so viele, wie der Bildschirm zeigt). */
export function taktFuer(wahl: GrafikWahl, geraet: Geraet, ziel: Ziel, gedrosselt: boolean): number {
  if (wahl === 'voll') return 0;
  if (wahl === 'sparsam') return geraet.handy ? SPAR_TAKT : 0;
  return ziel.takt || (gedrosselt ? SPAR_TAKT : 0);
}

/** So viel früher darf ein Bild kommen: Bildschirme melden sich nicht auf die Millisekunde genau. */
const TOLERANZ_MS = 4;

/**
 * Begrenzt die Bildrate: Ist zum Zeitpunkt `jetzt` (ms) das nächste Bild fällig, kommt der Zeitpunkt für das
 * übernächste zurück, sonst `null`.
 */
export function naechsterTakt(faellig: number, jetzt: number, takt: number): number | null {
  if (jetzt + TOLERANZ_MS < faellig) return null;
  return Math.max(faellig + 1000 / takt, jetzt);
}
