/*
 * Uhr-Synchronisation für Hindernisse als Funktion der Serverzeit (#1764, M5).
 * Frei von three.js, React, Rapier, DOM und WebRTC.
 *
 * Aus Ping/Pong (`{type:'ping'}` -> `{type:'pong', serverNow}`) schätzt jeder Client den Versatz `Serverzeit - Eigenzeit`.
 * Eine Probe: Versatz = serverNow + RTT/2 - Empfangszeit. Die Proben mit der kürzesten Laufzeit sind am genauesten
 * (NTP-Prinzip); Ausreißer werden verworfen, die Schätzung wandert nur langsam (geglättet), damit Plattformen nicht ruckeln.
 */

export interface ServerClockConfig {
  /** Anzahl der gemerkten Proben. */
  window: number;
  /** Proben mit längerer Laufzeit (ms) werden ignoriert. */
  maxRttMs: number;
  /** Ausreißer: weicht eine Probe um mehr als dieses Maß (ms) vom Schätzwert ab, zählt sie nicht (außer sie wiederholt sich). */
  outlierMs: number;
  /** So viele aufeinanderfolgende Ausreißer in dieselbe Richtung gelten als echte Uhrverstellung. */
  outlierRunToAccept: number;
  /** Anteil der Abweichung, den ein neuer Wert je Probe nachzieht (Glättung). */
  smoothing: number;
}

export const DEFAULT_SERVER_CLOCK_CONFIG: Readonly<ServerClockConfig> = {
  window: 16,
  maxRttMs: 2000,
  outlierMs: 80,
  outlierRunToAccept: 4,
  smoothing: 0.25,
};

interface Sample {
  offsetMs: number;
  rttMs: number;
}

export class ServerClock {
  private samples: Sample[] = [];
  private estimate: number | null = null;
  private outlierRun = 0;
  private bestRtt = Infinity;
  readonly config: Readonly<ServerClockConfig>;

  constructor(config: Partial<ServerClockConfig> = {}) {
    this.config = { ...DEFAULT_SERVER_CLOCK_CONFIG, ...config };
  }

  /** `true`, sobald mindestens eine brauchbare Probe vorliegt. */
  get synced(): boolean {
    return this.estimate !== null;
  }

  /** Geschätzter Versatz `Serverzeit - Eigenzeit` in ms (0 ohne Probe). */
  get offsetMs(): number {
    return this.estimate ?? 0;
  }

  /** Kleinste gesehene Laufzeit (ms): obere Schranke des Fehlers ist etwa die Hälfte davon. */
  get bestRttMs(): number {
    return this.bestRtt;
  }

  /**
   * Nimmt eine Ping/Pong-Probe auf. `sentAtMs`/`receivedAtMs` sind Eigenzeit, `serverNowMs` die Serverzeit der Antwort.
   * Gibt `false` zurück, wenn die Probe unbrauchbar war (kaputt, zu langsam, Ausreißer).
   */
  addSample(sentAtMs: number, serverNowMs: number, receivedAtMs: number): boolean {
    const cfg = this.config;
    if (![sentAtMs, serverNowMs, receivedAtMs].every(Number.isFinite)) return false;
    const rttMs = receivedAtMs - sentAtMs;
    if (rttMs < 0 || rttMs > cfg.maxRttMs) return false;
    const offsetMs = serverNowMs + rttMs / 2 - receivedAtMs;
    this.bestRtt = Math.min(this.bestRtt, rttMs);

    if (this.estimate !== null) {
      const dev = offsetMs - this.estimate;
      if (Math.abs(dev) > cfg.outlierMs) {
        // Einzelner Ausreißer (Paketstau): verwerfen. Wiederholt er sich, hat sich die Uhr wirklich verstellt:
        // dann beginnt die Schätzung mit den neuen Proben von vorn.
        this.outlierRun += 1;
        if (this.outlierRun < cfg.outlierRunToAccept) return false;
        this.samples = [];
        this.estimate = null;
      }
    }
    this.outlierRun = 0;
    this.samples.push({ offsetMs, rttMs });
    if (this.samples.length > cfg.window) this.samples.shift();

    const target = this.bestOffset();
    if (this.estimate === null) this.estimate = target;
    else this.estimate += (target - this.estimate) * cfg.smoothing;
    return true;
  }

  /** Mittel der Offsets der schnellsten Hälfte der gemerkten Proben (Median bei Gleichstand der Laufzeit). */
  private bestOffset(): number {
    // Bei gleicher Laufzeit zählen die neueren Proben zuerst.
    const sorted = this.samples.map((s, i) => ({ ...s, i })).sort((a, b) => a.rttMs - b.rttMs || b.i - a.i);
    const best = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2)));
    const offsets = best.map((s) => s.offsetMs).sort((a, b) => a - b);
    const mid = Math.floor(offsets.length / 2);
    return offsets.length % 2 === 1 ? offsets[mid]! : (offsets[mid - 1]! + offsets[mid]!) / 2;
  }

  /** Geschätzte Serverzeit (ms) zur Eigenzeit `clientNowMs`. Ohne Probe gilt die Eigenzeit. */
  serverTimeMs(clientNowMs: number): number {
    return clientNowMs + this.offsetMs;
  }

  /** Setzt die Schätzung zurück (neue Verbindung). */
  reset(): void {
    this.samples = [];
    this.estimate = null;
    this.outlierRun = 0;
    this.bestRtt = Infinity;
  }
}
