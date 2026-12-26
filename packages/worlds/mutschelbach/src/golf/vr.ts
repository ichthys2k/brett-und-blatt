/*
 * Minigolf in der VR-Brille (#2161), reine Rechnung ohne three, React und DOM: Schläger an der Hand, Erkennen des Schwungs,
 * Standplatz am Ball und die Ergebniskarte als Tafel. VR liefert nur dieselben Eingaben wie Maus und Finger (Richtung und
 * Kraft); Ball, Regeln und Netz bleiben, wie sie sind.
 */
import type { TafelModel, TafelRow } from '@brett-und-blatt/hud/light';
import type { RollVec } from '@brett-und-blatt/physik3d/roll';
import { BAHNEN, PAR_GESAMT, bahn } from './bahnen';
import { gespielt, kartenZeilen, parBisher, parText, rundeFertig, summe, type KartenZeile, type Runde } from './runde';
import type { GolfStand } from './spiel';
import { KRAFT_MAX, tempo } from './schlag';

export type SchlagHand = 'left' | 'right';

/** So weit (waagrecht, in m) steht man neben dem Ball. */
export const STAND_ABSTAND = 0.45;
/** Trefferkreis um den Ball: Ball und halber Schlägerkopf. */
export const TREFF_RADIUS = 0.15;
/** Langsamer (m/s) ist kein Schlag, sondern nur Ansetzen. */
export const SCHWUNG_MIN = 0.4;
/** So weit muss der Kopf erst vom Ball weg sein, bevor ein Schlag zählt. */
const SCHARF_ABSTAND = TREFF_RADIUS + 0.03;
/** Ein Schwung zählt nur, wenn er höchstens so weit (etwa 80°) von der gezeigten Richtung abweicht. */
const RICHTUNG_MIN = 0.17;

/**
 * Wo der Schlägerkopf liegt: unter der Hand, leicht in Zeigerichtung geneigt, immer auf Höhe des Balls (der Schläger ist
 * „ausziehbar“, so reicht er im Sitzen und im Stehen bis zum Boden). `null`, wenn die Hand dafür zu tief oder zu hoch ist.
 */
export function schlaegerKopf(hand: RollVec, zeige: RollVec, ballY: number): RollVec | null {
  const hoch = hand[1] - ballY;
  if (hoch < 0.2 || hoch > 2) return null;
  return [hand[0] + zeige[0] * 0.5 * hoch, ballY, hand[2] + zeige[2] * 0.5 * hoch];
}

/** Kraft (1–100) zum Tempo des Schlägerkopfs: Der Ball wird etwas schneller als der Schläger (`tempo` umgekehrt). */
export function kraftAusSchwung(kopfTempo: number): number {
  const v = Math.max(0, kopfTempo) * 1.6;
  if (v >= tempo(KRAFT_MAX)) return KRAFT_MAX;
  const p = (-4.6 + Math.sqrt(Math.max(0, 4.6 * 4.6 + 28 * (v - 0.4)))) / 14;
  return Math.max(1, Math.min(KRAFT_MAX, Math.round(p * KRAFT_MAX)));
}

interface Probe {
  t: number;
  x: number;
  z: number;
}

export interface Schwung {
  proben: Probe[];
  /** Der Kopf war schon einmal frei vom Ball. */
  scharf: boolean;
}

export const neuerSchwung = (): Schwung => ({ proben: [], scharf: false });

export interface Treffer {
  dx: number;
  dz: number;
  kraft: number;
}

/**
 * Nimmt eine Lage des Schlägerkopfs auf (Zeit in Sekunden) und meldet, wenn er den Ball getroffen hat. `ziel` ist die
 * gezeigte Richtung (Länge 1). Sprünge der Ortung (Versetzen, verlorene Hand) zählen nie.
 */
export function schwungSchritt(s: Schwung, t: number, kopf: RollVec, ball: RollVec, ziel: readonly [number, number]): Treffer | null {
  const davor = s.proben[s.proben.length - 1];
  const jetzt = { t, x: kopf[0], z: kopf[2] };
  if (davor) {
    const dt = t - davor.t;
    const weg = Math.hypot(jetzt.x - davor.x, jetzt.z - davor.z);
    if (dt <= 0) return null;
    if (dt > 0.35 || weg > 0.9 || weg / dt > 15) {
      s.proben = [jetzt];
      s.scharf = false;
      return null;
    }
  }
  s.proben.push(jetzt);
  // Nur die letzten 90 ms (mindestens zwei Lagen) bestimmen Tempo und Richtung.
  while (s.proben.length > 2 && t - s.proben[0]!.t > 0.09) s.proben.shift();
  const weit = Math.hypot(jetzt.x - ball[0], jetzt.z - ball[2]);
  if (!davor || !s.scharf) {
    if (weit > SCHARF_ABSTAND) s.scharf = true;
    return null;
  }
  // Kürzester Abstand der zurückgelegten Strecke zum Ball: So rutscht auch ein schneller Schlag nicht hindurch.
  const [ux, uz] = [jetzt.x - davor.x, jetzt.z - davor.z];
  const l2 = ux * ux + uz * uz;
  const f = l2 > 0 ? Math.max(0, Math.min(1, ((ball[0] - davor.x) * ux + (ball[2] - davor.z) * uz) / l2)) : 0;
  if (Math.hypot(davor.x + ux * f - ball[0], davor.z + uz * f - ball[2]) > TREFF_RADIUS) return null;
  // Berührt: Ob Schlag oder nicht, erst nach dem Wegnehmen zählt der Kopf wieder.
  s.scharf = false;
  const erste = s.proben[0]!;
  const dauer = t - erste.t;
  const [vx, vz] = [(jetzt.x - erste.x) / dauer, (jetzt.z - erste.z) / dauer];
  const v = Math.hypot(vx, vz);
  if (v < SCHWUNG_MIN) return null;
  const [dx, dz] = [vx / v, vz / v];
  if (dx * ziel[0] + dz * ziel[1] < RICHTUNG_MIN) return null;
  return { dx, dz, kraft: kraftAusSchwung(v) };
}

/** Wie beim echten Putten: Ist der Kopf hinter dem Ball, zeigt die Linie von ihm durch den Ball (höchstens 70° neben der Bahn). */
export function ansetzRichtung(kopf: RollVec, ball: RollVec, bahnRichtung: readonly [number, number]): [number, number] | null {
  const [x, z] = [ball[0] - kopf[0], ball[2] - kopf[2]];
  const d = Math.hypot(x, z);
  if (d < SCHARF_ABSTAND || d > 0.6) return null;
  return (x * bahnRichtung[0] + z * bahnRichtung[1]) / d < 0.34 ? null : [x / d, z / d];
}

/** Dreht eine Richtung; positiv = nach rechts (wie ein Stick nach rechts). */
export function drehRichtung(r: readonly [number, number], winkel: number): [number, number] {
  const [c, s] = [Math.cos(winkel), Math.sin(winkel)];
  return [r[0] * c - r[1] * s, r[0] * s + r[1] * c];
}

/**
 * Standplatz neben dem Ball, Blick auf ihn: Mit der rechten Hand liegt das Ziel links (wie beim Golf), mit der linken
 * rechts. `blick` ist die Blickrichtung (waagrecht, Länge 1).
 */
export function standPlatz(ball: RollVec, ziel: readonly [number, number], hand: SchlagHand): { x: number; z: number; blick: [number, number] } {
  const seite = hand === 'right' ? 1 : -1;
  const blick: [number, number] = [-ziel[1] * seite, ziel[0] * seite];
  return { x: ball[0] - blick[0] * STAND_ABSTAND, z: ball[2] - blick[1] * STAND_ABSTAND, blick };
}

/** Bahn, Par, Schläge und Kraft für die Anzeige-Tafel in der Brille. */
export function golfAnzeige(runde: Runde, stand: GolfStand): { title: string; note: string } {
  const b = runde.bahn === null ? undefined : bahn(runde.bahn);
  if (!b) return { title: 'Minigolf', note: '' };
  const n = runde.schlaege;
  // Die Tafel hat nur eine schmale Zeile: die Kraft erst, wenn es eine gibt.
  const was = stand.phase === 'zielen' ? '' : ` · Kraft ${stand.kraft}`;
  return { title: `Bahn ${b.plan.nr}: ${b.plan.name}`, note: `Par ${b.plan.par} · ${n === 1 ? '1 Schlag' : `${n} Schläge`}${was}` };
}

/** Ergebniskarte als VR-Tafel. Kennungen: `golf:zu`, `golf:neu`. */
export function golfKartenTafel(zeilen: readonly KartenZeile[], best: number | null): TafelModel {
  const eigene = zeilen.find((z) => z.ich)?.karte ?? [];
  const fertig = rundeFertig(eigene);
  const stand = fertig
    ? `Alle neun Bahnen mit ${summe(eigene)} Schlägen, ${parText(summe(eigene), PAR_GESAMT)}.`
    : gespielt(eigene) === 0
      ? 'Noch keine Bahn gespielt.'
      : `${gespielt(eigene)} von neun Bahnen, ${parText(summe(eigene), parBisher(eigene))}.`;
  const werte = (k: readonly number[]) => k.map((n) => n || '–').join(' · ');
  const rows: TafelRow[] = [
    { kind: 'text', text: stand },
    ...(best !== null ? [{ kind: 'text', text: `Deine beste Runde auf diesem Gerät: ${best}.` } as const] : []),
    { kind: 'text', text: `Bahn: ${BAHNEN.map((b) => b.nr).join(' · ')}` },
    { kind: 'text', text: `Par: ${werte(BAHNEN.map((b) => b.par))} = ${PAR_GESAMT}` },
    // Mehr Zeilen passen nicht auf die Tafel; die eigene steht immer oben.
    ...kartenZeilen(zeilen)
      .slice(0, 6)
      .map((z) => ({ kind: 'text', text: `${z.name}: ${werte(z.karte)} = ${summe(z.karte) || '–'}` }) as const),
    { kind: 'gap' },
    {
      kind: 'buttons',
      buttons: [{ id: 'golf:zu', label: 'Weiter' }, ...(gespielt(eigene) > 0 ? [{ id: 'golf:neu', label: 'Neue Runde' }] : [])],
    },
  ];
  return { id: 'golfkarte', title: fertig ? 'Runde geschafft!' : 'Ergebniskarte', rows };
}
