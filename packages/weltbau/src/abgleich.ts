/*
 * Die Seite der Bauenden (#2116): bestätigter Stand vom Server plus die eigenen, noch unbestätigten Schritte. So sieht man
 * Eigenes sofort und alle landen am Ende beim selben Stand. Editor und Spielansicht nutzen dasselbe. Rein, ohne Netz.
 */
import { SCHRITTE_JE_NACHRICHT, type AnBauer, type VomBauer } from './baustelle';
import { anwendenSchritte, ruecknahme, type Eintrag, type Schritt, type Stand } from './live';

/** Größte Nachricht in Zeichen (Geländeblöcke sind groß). */
const NACHRICHT_ZEICHEN = 300_000;
/** So viele eigene Bauschritte lassen sich zurücknehmen. */
const EIGEN_MAX = 100;

export class Abgleich {
  private bestaetigt = new Map<string, Eintrag>();
  private offen: { nr: number; schritte: Schritt[] }[] = [];
  private nr = 0;
  private zurueckListe: Schritt[][] = [];
  private vorListe: Schritt[][] = [];
  private sicht: Stand | null = null;

  constructor(private sende: (m: VomBauer) => void) {}

  /** Bestätigter Stand samt eigener offener Schritte. */
  ansicht(): Stand {
    this.sicht ??= anwendenSchritte(this.bestaetigt, this.offen.flatMap((o) => o.schritte));
    return this.sicht;
  }

  get kannZurueck(): boolean {
    return this.zurueckListe.length > 0;
  }

  get kannVor(): boolean {
    return this.vorListe.length > 0;
  }

  get unbestaetigt(): number {
    return this.offen.length;
  }

  private schicke(schritte: Schritt[]): void {
    let paket: Schritt[] = [];
    let zeichen = 0;
    const los = () => {
      if (paket.length === 0) return;
      this.nr += 1;
      this.offen.push({ nr: this.nr, schritte: paket });
      this.sende({ t: 'schritte', nr: this.nr, schritte: paket });
      paket = [];
      zeichen = 0;
    };
    // Bestandsschutz (`h:`) wird nie zurückgenommen, sonst sackte Gebautes ab.
    for (const s of schritte.filter((x) => x.v !== null || !x.k.startsWith('h:'))) {
      const n = JSON.stringify(s).length;
      if (paket.length >= SCHRITTE_JE_NACHRICHT || zeichen + n > NACHRICHT_ZEICHEN) los();
      paket.push(s);
      zeichen += n;
    }
    los();
    this.sicht = null;
  }

  /** Ein eigener Bauschritt. */
  baue(schritte: Schritt[]): void {
    if (schritte.length === 0) return;
    this.zurueckListe = [...this.zurueckListe, schritte].slice(-EIGEN_MAX);
    this.vorListe = [];
    this.schicke(schritte);
  }

  zurueck(): void {
    const letzte = this.zurueckListe.pop();
    if (!letzte) return;
    const s = ruecknahme(this.ansicht(), letzte);
    if (s.length > 0) this.vorListe.push(s);
    this.schicke(s);
  }

  vor(): void {
    const letzte = this.vorListe.pop();
    if (!letzte) return;
    const s = ruecknahme(this.ansicht(), letzte);
    if (s.length > 0) this.zurueckListe.push(s);
    this.schicke(s);
  }

  /** Nach dem Wiederverbinden: Unbestätigtes noch einmal schicken. */
  wiederhole(): void {
    for (const o of this.offen) this.sende({ t: 'schritte', nr: o.nr, schritte: o.schritte });
  }

  /** Verarbeitet eine Nachricht; `true`, wenn sich der Stand geändert haben kann. */
  empfange(m: AnBauer, ich: string): boolean {
    if (m.t === 'hallo' || m.t === 'neu') this.bestaetigt = new Map(m.stand);
    else if (m.t === 'schritte') {
      for (const [k, v] of m.werte) {
        if (v === null) this.bestaetigt.delete(k);
        else this.bestaetigt.set(k, v);
      }
      if (m.von === ich) this.offen = this.offen.filter((o) => o.nr !== m.nr);
    } else return false;
    this.sicht = null;
    return true;
  }
}
