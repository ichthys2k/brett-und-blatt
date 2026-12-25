/*
 * Rückmeldungen der Bühne: Staub, Funken, Konfetti, Kamerastoß, Rütteln und die passenden Klänge aus dem Katalog. Hält auch
 * fest, welche Sprungfeder zuletzt auslöste (für das Stauchen der Feder). Ohne React.
 */
import type { SoundName } from '@brett-und-blatt/ui';
import { EffektVorrat, ruettle, type EffektPunkt } from '@brett-und-blatt/welt3d/effekte';
import { announce } from '@brett-und-blatt/ui/announcer';

export type SoundSink = (name: SoundName, opts?: { volume?: number; rate?: number }) => void;

/** Tonstufen rasch hintereinander eingesammelter Sterne. */
const STEPS = [1, 1.12, 1.26, 1.5, 1.68, 2];

export class Erlebnis {
  readonly vorrat: EffektVorrat;
  sound: SoundSink | undefined;
  /** Kennung der Feder → Zeit (`performance.now()`), zu der sie auslöste. */
  readonly springs = new Map<string, number>();
  private starAt = 0;
  private starStep = 0;
  private stepRest = 0;

  constructor(calm: boolean) {
    this.vorrat = new EffektVorrat({ ruhig: calm });
  }

  star(at: EffektPunkt): void {
    const now = performance.now();
    this.starStep = now - this.starAt < 4000 ? Math.min(STEPS.length - 1, this.starStep + 1) : 0;
    this.starAt = now;
    this.sound?.('paar', { rate: STEPS[this.starStep] });
    this.vorrat.funken(at, { staerke: 1.6 });
    this.vorrat.funken(at, { staerke: 1, farbe: 0xffffff });
    ruettle('tipp');
  }

  checkpoint(at: EffektPunkt): void {
    this.sound?.('stein-heraus');
    announce('rastplatz');
    this.vorrat.konfetti([at[0], at[1] + 1.6, at[2]], 34);
    ruettle('tipp');
  }

  spring(id: string, at: EffektPunkt): void {
    this.springs.set(id, performance.now());
    this.sound?.('muehle');
    this.vorrat.staub(at, { staerke: 1.5, farbe: 0xffffff });
    ruettle('stoss');
  }

  land(at: EffektPunkt, fall: number): void {
    const hard = Math.min(1, (fall - 5) / 12);
    this.sound?.('kenney-landen', { volume: 0.5 + hard * 0.5 });
    this.vorrat.staub(at, { staerke: 0.8 + hard });
    if (hard > 0.55) {
      this.vorrat.stoss(0.05 * hard);
      ruettle('tipp');
    }
  }

  /** Kleine Staubwölkchen beim Rennen am Boden. */
  run(at: EffektPunkt, speed: number, dt: number): void {
    this.stepRest -= dt * speed;
    if (this.stepRest > 0) return;
    this.stepRest = 2.6;
    this.vorrat.staub(at, { staerke: 0.35, groesse: 0.06 });
  }

  stomp(at: EffektPunkt): void {
    this.sound?.('treffer');
    this.vorrat.staub(at, { staerke: 1.4, farbe: 0xb7d98a });
    this.vorrat.stoss(0.05);
    ruettle('stoss');
  }

  /** Von Kugel, Balken oder Gegner gestoßen. */
  hit(at: EffektPunkt, kind: 'fass' | 'schnee' | 'balken'): void {
    this.sound?.(kind === 'schnee' ? 'kenney-aufprall-weich' : 'kenney-aufprall-holz');
    this.sound?.('parcours-stups', { volume: 0.6 });
    if (kind === 'schnee') this.vorrat.staub(at, { staerke: 2.4, farbe: 0xffffff, groesse: 0.13 });
    else this.vorrat.funken(at, { staerke: 1.4 });
    this.vorrat.stoss(0.14);
    ruettle('wumms');
  }

  fall(at: EffektPunkt, water: boolean): void {
    this.sound?.(water ? 'wasser-platschen' : 'leben-weg');
    announce('abgestuerzt');
    if (water) this.vorrat.spritzer(at);
    else this.vorrat.staub(at, { staerke: 1.6 });
    ruettle('stoss');
  }

  goal(at: EffektPunkt): void {
    for (const dx of [-1.6, 0, 1.6]) this.vorrat.konfetti([at[0] + dx, at[1] + 1.4, at[2]], 60);
    ruettle('jubel');
  }
}
