/*
 * Die Bewegungen des Greifs (#2409): aus der Flugbewegung (Tempo, Steigen, Kurven, Höhe über Boden) wird je Bild die
 * Haltung aller Gelenke. Reine Rechnung; gilt ebenso für die Greife der Mitspieler, von denen nur Posen ankommen.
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
  /** Zuletzt gesehene Lage, für Tempo und Drehrate. */
  letzte: { x: number; y: number; z: number; yaw: number } | null;
  tempo: number;
  steigen: number;
  dreh: number;
  /** 0 … 1: jemand steht beim wartenden Greif. */
  neugier: number;
}

export function neuerZustand(versatz: number, fliegt = false): Zustand {
  return { t: versatz, schlag: versatz, offen: fliegt ? 1 : 0, kraft: 0, abfangen: 0, rolle: 0, neigung: 0, letzte: null, tempo: 0, steigen: 0, dreh: 0, neugier: 0 };
}

const zu = (a: number, b: number, rate: number, dt: number): number => a + (b - a) * (1 - Math.exp(-rate * dt));
const klemm = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Schreitet den Zustand um `dt` fort. `hoehe` ist der Abstand zum Boden, `nah` ein Zuschauer beim wartenden Greif. */
export function schritt(z: Zustand, lage: GreifLage, dt: number, hoehe: number, nah = false): void {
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
  z.offen = zu(z.offen, fliegt ? 1 : 0, fliegt ? 5 : 2.5, dt);
  const tief = fliegt && hoehe < 7;
  const landet = tief && z.steigen < -1;
  z.abfangen = zu(z.abfangen, landet ? 1 : 0, 4, dt);
  // Kräftig schlagen beim Abheben, Steigen und Abfangen; sonst abwechselnd ein paar Schläge und Gleiten.
  const rhythmus = ((z.t + 0.7) % 5.2) < 1.9 ? 0.6 : 0;
  const kraft = !fliegt ? 0 : landet || (tief && z.tempo < 18) || z.steigen > 3 ? 1 : z.steigen < -4 ? 0 : rhythmus;
  z.kraft = zu(z.kraft, kraft, 3, dt);
  z.schlag += dt * Math.PI * 2 * (0.75 + z.kraft * 0.65);
  // Kurvenlage aus Tempo und Drehrate; in die Kurve neigt sich die innere Seite.
  z.rolle = zu(z.rolle, fliegt ? klemm(-Math.atan((z.tempo * z.dreh) / 30), -0.62, 0.62) : 0, 3.5, dt);
  z.neigung = zu(z.neigung, fliegt ? lage.neigung + z.abfangen * 0.38 : 0, 4, dt);
  z.neugier = zu(z.neugier, !fliegt && nah ? 1 : 0, 3, dt);
}

export type Haltung = Partial<Record<Gelenk, readonly [number, number, number]>> & {
  /** Heben des Rumpfs (m). */
  wippen: number;
  /** Anteil der angelegten Flügelform. */
  gefaltet: number;
};

/** Die Haltung zum Zustand: Drehungen je Gelenk (x nicken, y drehen, z rollen) in Modellachsen. */
export function haltung(z: Zustand): Haltung {
  const { t, offen, kraft, abfangen } = z;
  const s = Math.sin(z.schlag);
  const nach = Math.sin(z.schlag - 0.7);
  const spitze = Math.sin(z.schlag - 1.4);
  const weit = 0.1 + kraft * 0.6;
  // Gleiten: Flügel leicht V-förmig mit sanftem Spielen der Spitzen.
  const ruhig = (1 - kraft) * 0.1 + Math.sin(t * 1.7) * 0.02;
  const arm = (ruhig + s * weit + 0.06) * offen;
  const unter = (ruhig * 0.6 + nach * weit * 0.7) * offen;
  const hand = (ruhig * 0.8 + spitze * weit * 0.75) * offen;
  // Beim Aufschlag zieht die Flügelspitze etwas zurück, beim Abfangen stehen die Flügel nach vorn.
  const zurueck = Math.max(0, Math.cos(z.schlag)) * kraft * 0.35;
  const pfeil = (0.05 - abfangen * 0.3) * offen;

  // Wartend: atmen, umschauen, ab und zu strecken und rufen; wer herantritt, wird angeschaut.
  const ruhe = 1 - offen;
  const atmen = Math.sin(t * 1.8);
  const runde = t % 13;
  const strecken = runde > 9 && runde < 11.4 ? Math.sin(((runde - 9) / 2.4) * Math.PI) : 0;
  const umschauen = (Math.sin(t * 0.47) * 0.55 + Math.sin(t * 0.19 + 2) * 0.35) * ruhe * (1 - z.neugier);
  const ruf = runde > 4 && runde < 4.9 ? Math.sin(((runde - 4) / 0.9) * Math.PI) * ruhe : 0;
  const nicken = z.neugier * (0.12 + Math.max(0, Math.sin(t * 3.2)) * 0.14);

  const h: Haltung = { wippen: offen * -s * (0.03 + kraft * 0.12) + ruhe * atmen * 0.012, gefaltet: 1 - offen };
  const beide = (links: Gelenk, rechts: Gelenk, x: number, y: number, rz: number) => {
    h[links] = [x, y, rz];
    h[rechts] = [x, -y, -rz];
  };
  beide('armL', 'armR', 0, pfeil, arm);
  beide('unterarmL', 'unterarmR', 0, pfeil * 0.5 + zurueck * 0.5 * offen, unter);
  beide('handL', 'handR', 0, zurueck * offen, hand);
  // Im Flug: Vorderläufe angezogen, Hinterläufe nach hinten; beim Abfangen alles nach vorn.
  const flug = offen * (1 - abfangen);
  const fang = offen * abfangen;
  const baumeln = Math.sin(z.schlag - 1) * 0.07 * offen;
  beide('vornL', 'vornR', -0.75 * flug - 0.55 * fang + baumeln, 0, 0);
  beide('vornUntenL', 'vornUntenR', 1.75 * flug + 0.1 * fang, 0, 0);
  beide('hintenL', 'hintenR', 0.95 * flug - 0.6 * fang + baumeln, 0, 0);
  beide('hintenUntenL', 'hintenUntenR', 0.35 * flug + 0.25 * fang, 0, 0);
  // Schweif: eine Welle, die nach hinten läuft.
  const welle = (i: number): readonly [number, number, number] => [
    offen * (Math.sin(z.schlag * 0.5 - i * 0.9) * 0.12 + 0.06) + ruhe * (i === 1 ? -0.25 : 0.2),
    Math.sin(t * 1.6 - i * 0.9) * (0.1 + ruhe * 0.22) - z.rolle * 0.25,
    0,
  ];
  h.schweif1 = welle(1);
  h.schweif2 = welle(2);
  h.schweif3 = welle(3);
  // Hals und Kopf: im Flug gestreckt nach vorn, in Kurven blickt er hinein; gegen die Kurvenlage gehalten.
  const blick = klemm(z.dreh * 0.45, -0.5, 0.5) * offen;
  h.hals1 = [0.34 * flug - 0.18 * fang + ruhe * atmen * 0.02 + nicken * 0.4, umschauen * 0.35 + blick * 0.5, 0];
  h.hals2 = [0.08 * flug + nicken * 0.3, umschauen * 0.35 + blick * 0.5, -z.rolle * 0.25];
  h.kopf = [-0.34 * flug + 0.25 * fang + nicken * 0.5 - ruf * 0.45 + Math.sin(z.schlag + 1) * 0.04 * offen, umschauen * 0.4 + blick * 0.3, -z.rolle * 0.35 + Math.sin(t * 0.9) * 0.05 * ruhe];
  h.kiefer = [ruf * 0.55, 0, 0];
  h.rumpf = [-strecken * 0.08 * ruhe, 0, 0];
  if (strecken > 0 && ruhe > 0.5) {
    // Flügel kurz ausbreiten.
    const a = strecken * ruhe;
    h.gefaltet = 1 - a;
    beide('armL', 'armR', 0, 0.1, a * 0.75 - (1 - a) * 0.1);
    beide('unterarmL', 'unterarmR', 0, 0, a * 0.2);
    beide('handL', 'handR', 0, 0, a * 0.15);
  }
  return h;
}
