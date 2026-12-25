/*
 * Wann die Ambiente-Musik der 3D-Welt spielt: selten. Nach der Ankunft an einem Ort vergehen 30 bis 90 Sekunden,
 * nach einem Stück 4 bis 8 Minuten Stille. Ein Ortswechsel zählt erst nach 20 Sekunden, damit ein Abstecher über
 * die Grenze nichts abschneidet. Reine Ablaufsteuerung; abgespielt wird über die Rückrufe.
 */
export const AMBIENCE = {
  /** So lange muss ein neuer Ort gelten (s). */
  settle: 20,
  /** Erstes Stück nach der Ankunft (s), einschließlich `settle`. */
  first: [30, 90],
  /** Stille nach einem ganzen Stück (s). */
  silence: [240, 480],
  /** Mindestpause nach einem abgebrochenen Stück (s). */
  interrupted: 60,
} as const;

export interface AmbienceHost {
  /** Ein Stück des Orts abspielen; `false`, wenn es dort keine Stücke gibt. */
  play(place: string): boolean;
  /** Das laufende Stück ausblenden. */
  stop(): void;
  now?: () => number;
  random?: () => number;
}

export class AmbientSchedule {
  private place: string | null = null;
  private next: string | null = null;
  private muted = false;
  private playing = false;
  /** Frühester Beginn des nächsten Stücks (ms). */
  private allowedAt = 0;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private playTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly host: AmbienceHost) {}

  setPlace(place: string | null): void {
    if (place === this.next) return;
    this.next = place;
    clearTimeout(this.settleTimer);
    if (place === this.place) return;
    this.settleTimer = setTimeout(() => this.arrive(place), AMBIENCE.settle * 1000);
  }

  /** Still, solange gesprochen oder gespielt wird. */
  setMuted(muted: boolean): void {
    if (muted === this.muted) return;
    this.muted = muted;
    if (muted) this.interrupt();
    else this.schedule(0);
  }

  /** Das Stück ist zu Ende gelaufen. */
  ended(): void {
    this.playing = false;
    this.allowedAt = this.now() + this.between(AMBIENCE.silence) * 1000;
    this.schedule(0);
  }

  dispose(): void {
    clearTimeout(this.settleTimer);
    clearTimeout(this.playTimer);
    if (this.playing) this.host.stop();
    this.playing = false;
  }

  private arrive(place: string | null): void {
    this.place = place;
    this.interrupt();
    this.schedule(Math.max(0, this.between(AMBIENCE.first) - AMBIENCE.settle) * 1000);
  }

  private interrupt(): void {
    clearTimeout(this.playTimer);
    if (!this.playing) return;
    this.playing = false;
    this.allowedAt = this.now() + AMBIENCE.interrupted * 1000;
    this.host.stop();
  }

  private schedule(atLeast: number): void {
    clearTimeout(this.playTimer);
    if (this.muted || this.playing || this.place === null) return;
    const wait = Math.max(atLeast, this.allowedAt - this.now());
    this.playTimer = setTimeout(() => {
      if (this.place !== null) this.playing = this.host.play(this.place);
    }, wait);
  }

  private between([min, max]: readonly [number, number]): number {
    return min + (this.host.random ?? Math.random)() * (max - min);
  }

  private now(): number {
    return (this.host.now ?? Date.now)();
  }
}

/**
 * Stück an Stück, bis der Rückgabewert aufgerufen wird (Flug auf dem Greif). Der Neustart kommt mit Abstand,
 * damit fehlende Dateien keine Endlosschleife ergeben. `once` spielt ein Stück und meldet sein Ende.
 */
export function playLoop(once: (onEnd: () => void) => void, stop: () => void, pauseMs = 1500): () => void {
  let again: ReturnType<typeof setTimeout> | undefined;
  let done = false;
  const next = () =>
    once(() => {
      if (!done) again = setTimeout(next, pauseMs);
    });
  next();
  return () => {
    done = true;
    clearTimeout(again);
    stop();
  };
}
