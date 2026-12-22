/**
 * Zustandsmaschine für den Maus-Fang (Pointer Lock) der 3D-Welt (#1677).
 *
 * Zustände: `frei` (nichts gewünscht), `angefragt` (Anfrage läuft), `gefangen`,
 * `bereit` (Fang ging verloren, z. B. durch Esc – ein Klick ins Spiel fängt neu),
 * `fehler` (Browser hat verweigert; Meldung steht in `meldung`).
 * Esc und der Knopf geben immer frei; die Logik hängt nur an einem kleinen Dokument-Ersatz und ist
 * deshalb ohne Browser testbar.
 */
export type FangZustand = 'frei' | 'angefragt' | 'gefangen' | 'bereit' | 'fehler';

export interface LockCanvas {
  requestPointerLock?: () => Promise<void> | void;
}
export interface LockDoc {
  pointerLockElement: unknown;
  exitPointerLock: () => void;
}
export interface FangDeps {
  doc: LockDoc;
  canvas: () => (LockCanvas & object) | null;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

/** Chrome lehnt eine neue Anfrage kurz nach Esc ab (~1,25 s); wir wiederholen einmal danach. */
export const FANG_WIEDERHOLUNG_MS = 1300;
/** Safari meldet manchmal weder Erfolg noch Fehler: nach dieser Zeit gilt die Anfrage als gescheitert. */
export const FANG_TIMEOUT_MS = 2500;

export class MausFang {
  zustand: FangZustand = 'frei';
  meldung = '';
  /** Ein Fenster hat die gefangene Maus freigegeben: Sie kommt zurück, sobald kein Fenster mehr offen ist (#2211). */
  kehrtZurueck = false;
  private leise = false;
  private retried = false;
  private timer: unknown = null;
  private listeners = new Set<() => void>();
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (id: unknown) => void;

  constructor(private readonly deps: FangDeps) {
    this.setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(zustand: FangZustand, meldung = ''): void {
    if (this.zustand === zustand && this.meldung === meldung) return;
    this.zustand = zustand;
    this.meldung = meldung;
    for (const l of this.listeners) l();
  }

  private stopTimer(): void {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
  }

  private locked(): boolean {
    const c = this.deps.canvas();
    return Boolean(c && this.deps.doc.pointerLockElement === c);
  }

  /** Muss aus einer Benutzergeste (Klick) kommen. */
  fangen(): void {
    this.stopTimer();
    this.retried = false;
    this.leise = false;
    this.kehrtZurueck = false;
    if (this.locked()) return this.set('gefangen');
    this.anfragen();
  }

  /**
   * Das letzte Fenster ist zu: Maus ohne Klick wieder fangen. Der Browser erlaubt das, weil die Seite selbst sie freigegeben hat
   * (`exitPointerLock`), nicht Esc. Lehnt er doch ab, bleibt es still beim Klick ins Spiel.
   */
  zurueckholen(): void {
    if (!this.kehrtZurueck) return;
    this.kehrtZurueck = false;
    if (this.zustand !== 'bereit') return;
    this.leise = true;
    this.anfragen();
  }

  private anfragen(): void {
    const c = this.deps.canvas();
    if (!c || typeof c.requestPointerLock !== 'function') {
      this.set('fehler', 'Maus fangen geht hier nicht.');
      return;
    }
    this.set('angefragt');
    this.stopTimer();
    this.timer = this.setTimer(() => this.fehlgeschlagen(), FANG_TIMEOUT_MS);
    try {
      void Promise.resolve(c.requestPointerLock()).catch(() => this.fehlgeschlagen());
    } catch {
      this.fehlgeschlagen();
    }
  }

  /** `pointerlockerror`, abgelehntes Promise oder Zeitüberschreitung. */
  fehlgeschlagen(): void {
    if (this.zustand !== 'angefragt') return;
    this.stopTimer();
    if (this.leise) {
      this.leise = false;
      this.set('bereit');
      return;
    }
    if (!this.retried) {
      this.retried = true;
      this.timer = this.setTimer(() => {
        this.timer = null;
        if (this.zustand === 'angefragt') this.anfragen();
      }, FANG_WIEDERHOLUNG_MS);
      return;
    }
    this.set('fehler', 'Der Browser hat die Maus nicht freigegeben. Bitte noch einmal klicken.');
  }

  /** Standardzustand beim Start: noch nichts gefangen, der erste Klick ins Spiel fängt (Browser verlangen eine Geste). */
  bereitStellen(): void {
    if (this.zustand === 'frei') this.set('bereit');
  }

  /** Knopf „Maus freigeben“ oder Wunsch, die Maus nicht mehr zu fangen. */
  freigeben(): void {
    this.stopTimer();
    this.retried = false;
    this.kehrtZurueck = false;
    if (this.locked()) this.deps.doc.exitPointerLock();
    this.set('frei');
  }

  /**
   * `pointerlockchange`. Verlust (Esc, Vollbildwechsel, Fokus) führt zu `bereit`, nie zu hängendem Fang. `fensterOffen`: ein Fenster
   * der Seite hat die Maus freigegeben, dann merkt sich der Fang die Rückkehr.
   */
  lockGeaendert(fensterOffen = false): void {
    if (this.locked()) {
      this.stopTimer();
      this.leise = false;
      this.set('gefangen');
    } else if (this.zustand === 'gefangen') {
      this.kehrtZurueck = fensterOffen;
      this.set('bereit');
    }
  }

  /** Fokus wandert in ein Eingabefeld, Fenster verliert den Fokus, Tab wird verdeckt, Dialog geht auf. */
  unterbrechen(): void {
    if (this.locked()) this.deps.doc.exitPointerLock();
    else if (this.zustand === 'angefragt') {
      this.stopTimer();
      this.set('bereit');
    }
  }

  /** Klick aufs Spielfeld. Liefert `true`, wenn er das Neu-Fangen auslöste und nicht als Aktion zählen soll. */
  klickAufsFeld(): boolean {
    if (this.zustand === 'bereit' || this.zustand === 'fehler') {
      this.fangen();
      return true;
    }
    return false;
  }

  /** Beim Verlassen des Bildschirms. */
  dispose(): void {
    this.stopTimer();
    if (this.locked()) this.deps.doc.exitPointerLock();
    this.listeners.clear();
  }
}
