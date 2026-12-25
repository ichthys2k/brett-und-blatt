/*
 * Die Bewegungen des Greifs (#2409): aus der Flugbewegung (Tempo, Steigen, Kurven, Höhe über Boden) wird je Bild die
 * Haltung aller Gelenke. Reine Rechnung; gilt ebenso für die Greife der Mitspieler, von denen nur Posen ankommen.
 * Vorbild sind die großen Adler aus den Mittelerde-Filmen: wenige, tiefe Schläge, lange Gleitbögen, und zum Landen
 * bäumt sich der Greif auf, bremst mit den Schwingen, streckt die Fänge vor und faltet die Flügel erst nach einer Weile.
 */
import type { Gelenk } from './greifModell';

export interface GreifLage {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Neigung (positiv: Schnabel hoch). */
  neigung: number;
  fliegt: boolean;
}

export interface Zustand {
  /** Laufende Zeit je Greif in Sekunden (mit Versatz, damit nicht alle im Gleichtakt atmen). */
  t: number;
  /** Takt des Flügelschlags (Bogenmaß). */
  schlag: number;
  /** 0 angelegt … 1 ausgebreitet. */
  offen: number;
  /** 0 … 1: kräftiger Schlag (Steigen, Abfangen) statt Gleiten. */
  kraft: number;
  /** 0 … 1: kurz vor dem Boden, abfangen und Beine vor. */
  abfangen: number;
  /** Kurvenlage (positiv hebt die linke Seite). */
  rolle: number;
  neigung: number;
  /** 0 … 1: Nase hoch beim Landen; sinkt kurz über dem Boden wieder auf null. */
  baeumen: number;
  /** Sekunden seit dem Aufsetzen (`Infinity`: nicht gerade gelandet). */
  gesetzt: number;
  /** Höhe über dem Boden (m). */
  hoehe: number;
  /** Zuletzt gesehene Lage, für Tempo und Drehrate. */
  letzte: { x: number; y: number; z: number; yaw: number } | null;
  tempo: number;
  steigen: number;
  dreh: number;
  /** 0 … 1: jemand steht beim wartenden Greif. */
  neugier: number;
}

export function neuerZustand(versatz: number, fliegt = false): Zustand {
  return { t: versatz, schlag: versatz, offen: fliegt ? 1 : 0, kraft: 0, abfangen: 0, baeumen: 0, gesetzt: Infinity, hoehe: fliegt ? 20 : 0, rolle: 0, neigung: 0, letzte: null, tempo: 0, steigen: 0, dreh: 0, neugier: 0 };
}

const zu = (a: number, b: number, rate: number, dt: number): number => a + (b - a) * (1 - Math.exp(-rate * dt));
const klemm = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const weich = (v: number): number => {
  const u = klemm(v, 0, 1);
  return u * u * (3 - 2 * u);
};

/** So hoch beginnt das Abfangen (m). */
const ABFANG_HOEHE = 13;
/** So weit (Bogenmaß) bäumt sich der Greif beim Landen auf. */
const BAEUMEN = 0.72;
/** In der Brille nur angedeutet: Hals und Kopf schwängen sonst durch die Augen des Reiters. */
export const BAEUMEN_BRILLE = 0.12;
/** So lange bleiben die Schwingen nach dem Aufsetzen offen (s). */
const NACHSCHWINGEN = 1.1;

/** Der Greif setzt auf: Er federt ein, hält die Schwingen noch oben und faltet sie dann langsam. */
export function aufsetzen(z: Zustand): void {
  z.gesetzt = 0;
}

/** Der Greif hebt ab: Der erste Schlag beginnt oben. */
export function abheben(z: Zustand): void {
  z.gesetzt = Infinity;
  z.schlag = Math.PI / 2;
}

/** Schreitet den Zustand um `dt` fort. `hoehe` ist der Abstand zum Boden, `nah` ein Zuschauer beim wartenden Greif. */
export function schritt(z: Zustand, lage: GreifLage, dt: number, hoehe: number, nah = false, baeumen = BAEUMEN): void {
  z.t += dt;
  const l = z.letzte;
  if (l && dt > 1e-4) {
    const d = Math.hypot(lage.x - l.x, lage.y - l.y, lage.z - l.z) / dt;
    // Sprünge (Posen der Mitspieler nach einer Pause) zählen nicht als Tempo.
    if (d < 80) {
      z.tempo = zu(z.tempo, d, 6, dt);
      z.steigen = zu(z.steigen, (lage.y - l.y) / dt, 4, dt);
      const w = Math.atan2(Math.sin(lage.yaw - l.yaw), Math.cos(lage.yaw - l.yaw));
      z.dreh = zu(z.dreh, klemm(w / dt, -2, 2), 4, dt);
    }
  }
  z.letzte = { x: lage.x, y: lage.y, z: lage.z, yaw: lage.yaw };
  const fliegt = lage.fliegt;
  if (!fliegt) z.gesetzt += dt;
  const nachschwingen = !fliegt && z.gesetzt < NACHSCHWINGEN;
  // Auf geht es rasch, zusammen nur gemächlich (nach der Landung noch langsamer).
  z.offen = zu(z.offen, fliegt || nachschwingen ? 1 : 0, fliegt ? 5 : z.gesetzt < 4 ? 1.8 : 2.5, dt);
  z.hoehe = fliegt ? hoehe : 0;
  const tief = fliegt && hoehe < ABFANG_HOEHE;
  const landet = tief && z.steigen < -0.6;
  z.abfangen = zu(z.abfangen, landet ? 1 : 0, landet ? 3.5 : 5, dt);
  // Kurz über dem Boden kommt der Rumpf wieder waagrecht, damit die Hinterpranken zuerst und ohne Ruck aufsetzen.
  z.baeumen = zu(z.baeumen, z.abfangen * weich(hoehe / 2.4), 6, dt);
  // Kräftig schlagen beim Abheben, Steigen und Abfangen; unterwegs ein paar tiefe Schläge und dann lange gleiten.
  const rhythmus = (z.t + 0.7) % 9.5 < 3.4 ? 0.7 : 0;
  const kraft = nachschwingen || !fliegt ? 0 : landet || (tief && z.tempo < 18) || z.steigen > 3 ? 1 : z.steigen < -4 ? 0 : rhythmus;
  z.kraft = zu(z.kraft, kraft, 2.5, dt);
  // Große Tiere schlagen langsam; nur beim Bremsen etwas rascher.
  z.schlag += dt * Math.PI * 2 * (0.42 + z.kraft * 0.2 + z.abfangen * 0.22);
  // Kurvenlage aus Tempo und Drehrate; weit und gemächlich in die Kurve gelegt.
  z.rolle = zu(z.rolle, fliegt ? klemm(-Math.atan((z.tempo * z.dreh) / 24), -0.75, 0.75) * (1 - z.abfangen) : 0, 2.4, dt);
  // Beim Abfangen ersetzt das Aufbäumen die Neigung der Bahn (die zeigte steil nach unten).
  // Abwärts senkt er die Nase nur halb so tief wie die Bahn: Er sinkt auf offenen Schwingen, statt zu stürzen.
  z.neigung = zu(z.neigung, fliegt ? (lage.neigung < 0 ? lage.neigung * 0.5 : lage.neigung) * (1 - z.abfangen) + z.baeumen * baeumen : 0, 5, dt);
  z.neugier = zu(z.neugier, !fliegt && nah ? 1 : 0, 3, dt);
}

export type Haltung = Partial<Record<Gelenk, readonly [number, number, number]>> & {
  /** Heben des Rumpfs (m). */
  wippen: number;
  /** Heben des ganzen Greifs, damit beim Aufbäumen die Hinterpranken nicht im Boden stecken (m). */
  heben: number;
  /** Anteil der angelegten Flügelform. */
  gefaltet: number;
};

/** Die Haltung zum Zustand: Drehungen je Gelenk (x nicken, y drehen, z rollen) in Modellachsen. */
export function haltung(z: Zustand): Haltung {
  const { t, offen, kraft, abfangen } = z;
  // Abschlag langsam und wuchtig, Aufschlag rascher: die Phase leicht verzerren.
  const p = z.schlag - Math.sin(z.schlag) * 0.3;
  const s = Math.sin(p);
  // Die Welle läuft vom Körper zur Spitze: Unterarm und Hand folgen dem Arm.
  const nach = Math.sin(p - 0.75);
  const spitze = Math.sin(p - 1.5);
  // Aufwärts (0 … 1): der Flügel knickt ein und die Schwungfedern schleifen nach.
  const auf = Math.max(0, Math.cos(p)) * kraft;
  // Nach dem Aufsetzen bleiben die Schwingen kurz hoch und weit.
  const nachhall = z.gesetzt < 3 ? weich(1 - z.gesetzt / 3) : 0;
  const hoch = Math.max(abfangen, nachhall);
  const weit = kraft * (0.58 - abfangen * 0.1) * (1 - nachhall);
  // Gleiten: Flügel fast still in flachem V, die Spitzen unter der Last nach oben gebogen.
  const ruhig = (1 - kraft) * (1 - hoch);
  const spiel = Math.sin(t * 1.3) * 0.025 * ruhig;
  // Beim Bremsen und nahe dem Boden schlägt er oben, damit die Schwingen nicht in die Erde tauchen.
  // Im Sinkflug hebt er die Schwingen zum hohen V.
  const sinken = weich(-z.steigen / 8) * (1 - hoch) * (offen > 0.5 ? 1 : 0);
  const mitte = 0.05 + hoch * 0.42 + sinken * 0.24;
  const arm = (mitte + ruhig * 0.06 + s * weit + spiel) * offen;
  const unter = (ruhig * 0.05 + nach * weit * 0.62 + hoch * 0.08) * offen;
  const hand = (ruhig * 0.2 + spitze * weit * 0.72 + hoch * 0.12 + sinken * 0.14 + spiel) * offen;
  // Zurück beim Aufschlag, nach vorn beim Bremsen.
  const pfeil = (0.04 + auf * 0.14 - abfangen * 0.34 - nachhall * 0.1) * offen;
  // Verwinden: im Abschlag die Vorderkante nach unten, im Aufschlag nach oben.
  const dreh = Math.cos(p) * weit * -0.28 * offen;

  // Wartend: atmen, umschauen, ab und zu strecken und rufen; wer herantritt, wird angeschaut.
  const ruhe = 1 - offen;
  const atmen = Math.sin(t * 1.8);
  const runde = t % 13;
  const strecken = runde > 9 && runde < 11.4 ? Math.sin(((runde - 9) / 2.4) * Math.PI) : 0;
  const umschauen = (Math.sin(t * 0.47) * 0.55 + Math.sin(t * 0.19 + 2) * 0.35) * ruhe * (1 - z.neugier);
  const ruf = runde > 4 && runde < 4.9 ? Math.sin(((runde - 4) / 0.9) * Math.PI) * ruhe : 0;
  const nicken = z.neugier * (0.12 + Math.max(0, Math.sin(t * 3.2)) * 0.14);

  // Aufsetzen: tief in die Läufe federn und wieder hoch.
  const federn = z.gesetzt < 1.4 ? Math.sin((z.gesetzt / 1.4) * Math.PI) * (1 - z.gesetzt / 2.8) : 0;
  const h: Haltung = {
    // Der Rumpf hebt sich mit jedem Abschlag.
    wippen: offen * -nach * (0.02 + kraft * 0.17) * (1 - nachhall) + ruhe * atmen * 0.012 - federn * 0.26,
    heben: Math.max(0, Math.sin(z.neigung)) * 0.85 * weich(1 - z.hoehe / 3) * offen,
    gefaltet: 1 - offen,
  };
  const beide = (links: Gelenk, rechts: Gelenk, x: number, y: number, rz: number) => {
    h[links] = [x, y, rz];
    h[rechts] = [x, -y, -rz];
  };
  beide('armL', 'armR', dreh, pfeil, arm);
  beide('unterarmL', 'unterarmR', dreh * 0.7, pfeil * 0.4 + auf * 0.3 * offen, unter);
  beide('handL', 'handR', dreh, (auf * 0.55 - abfangen * 0.12) * offen, hand);
  // Im Flug: Vorderläufe angezogen, Hinterläufe nach hinten; beim Abfangen die Fänge weit voraus.
  const flug = offen * (1 - hoch);
  const fang = offen * abfangen * weich(z.hoehe / 1.5);
  const baumeln = nach * 0.09 * offen * kraft;
  beide('vornL', 'vornR', -0.85 * flug - 1.25 * fang + baumeln - federn * 0.45, 0, fang * 0.12);
  beide('vornUntenL', 'vornUntenR', 1.9 * flug + 0.15 * fang + federn * 0.9, 0, 0);
  beide('hintenL', 'hintenR', 1.05 * flug - 0.95 * fang + baumeln - federn * 0.5, 0, 0);
  beide('hintenUntenL', 'hintenUntenR', 0.35 * flug + 0.3 * fang + federn * 0.8, 0, 0);
  // Schweif: eine Welle, die nach hinten läuft.
  const welle = (i: number): readonly [number, number, number] => [
    offen * (Math.sin(z.schlag * 0.5 - i * 0.9) * 0.12 + 0.06 - hoch * 0.22) + ruhe * (i === 1 ? -0.25 : 0.2),
    Math.sin(t * 1.6 - i * 0.9) * (0.1 + ruhe * 0.22) - z.rolle * 0.25,
    0,
  ];
  h.schweif1 = welle(1);
  h.schweif2 = welle(2);
  h.schweif3 = welle(3);
  // Hals und Kopf: im Flug gestreckt nach vorn, in Kurven blickt er hinein; gegen die Kurvenlage gehalten.
  const blick = klemm(z.dreh * 0.45, -0.5, 0.5) * offen;
  h.hals1 = [0.34 * flug - 0.42 * fang + ruhe * atmen * 0.02 + nicken * 0.4, umschauen * 0.35 + blick * 0.5, 0];
  h.hals2 = [0.08 * flug + nicken * 0.3, umschauen * 0.35 + blick * 0.5, -z.rolle * 0.25];
  h.kopf = [-0.34 * flug + 0.45 * fang + nicken * 0.5 - ruf * 0.45 + nach * 0.05 * kraft * offen, umschauen * 0.4 + blick * 0.3, -z.rolle * 0.35 + Math.sin(t * 0.9) * 0.05 * ruhe];
  // Beim Aufsetzen ein Ruf.
  h.kiefer = [Math.max(ruf, federn) * 0.55, 0, 0];
  h.rumpf = [-strecken * 0.08 * ruhe, 0, 0];
  if (strecken > 0 && ruhe > 0.5 && z.gesetzt > 8) {
    // Flügel kurz ausbreiten.
    const a = strecken * ruhe;
    h.gefaltet = 1 - a;
    beide('armL', 'armR', 0, 0.1, a * 0.75 - (1 - a) * 0.1);
    beide('unterarmL', 'unterarmR', 0, 0, a * 0.2);
    beide('handL', 'handR', 0, 0, a * 0.15);
  }
  return h;
}
