/*
 * Wann welches Sieb der neuen Stadt gilt (#2945). Die Sehstrahlen einer Standzelle zu rechnen dauert so lange, dass es
 * beim Laufen ruckelt; deshalb rechnet ein Arbeitsfaden, und hier steht, was er als Nächstes rechnet und ab wann das
 * Ergebnis gilt. Rein, ohne three und DOM.
 */
import type { Kasten, Zelle } from '../stadtNeu/sicht';
import { SIEB_ZELLE, zellenName } from '../stadtNeu/sicht';

/** Anfrage an den Arbeitsfaden: Welche dieser Kästen (ab Nummer `ab`) sieht man von der Zelle aus nicht? */
export interface SiebFrage {
  zelle: Zelle;
  ab: number;
  kaesten: Kasten[];
}

export interface SiebAntwort {
  zelle: Zelle;
  ab: number;
  verdeckt: boolean[];
}

export class SiebPlan {
  /** Steigt, sobald `verdeckt` andere Antworten gibt. */
  version = 0;
  private readonly nummern = new Map<Kasten, number>();
  private readonly kaesten: Kasten[] = [];
  private readonly zellen = new Map<string, boolean[]>();
  private zeigt: string | null = null;
  private soll: Zelle | null = null;
  private voraus: Zelle | null = null;
  private unterwegs = false;
  private readonly frage: (frage: SiebFrage) => void;

  constructor(frage: (frage: SiebFrage) => void) {
    this.frage = frage;
  }

  /**
   * Ist der Kasten von der gezeigten Zelle aus verdeckt? Unbekanntes wird gezeichnet und für die nächste Frage gemerkt.
   */
  readonly verdeckt = (kasten: Kasten): boolean => {
    let nummer = this.nummern.get(kasten);
    if (nummer === undefined) {
      this.nummern.set(kasten, (nummer = this.kaesten.push(kasten) - 1));
    }
    return this.zeigt === null ? false : (this.zellen.get(this.zeigt)![nummer] ?? false);
  };

  /**
   * Je Bild: wo das Auge steht (`null`: alles zeichnen) und wohin es gleich kommt. Bis die neue Zelle fertig gerechnet ist,
   * gilt die alte weiter; nach einem Sprung wird sofort alles gezeichnet.
   */
  stehe(jetzt: Zelle | null, gleich: Zelle | null): void {
    this.soll = jetzt;
    this.voraus = gleich;
    const zeigt = this.zeigt === null ? null : this.zeigt.split(',').map(Number);
    if (zeigt && (!jetzt || Math.max(Math.abs(jetzt.i - zeigt[0]!), Math.abs(jetzt.k - zeigt[1]!)) * SIEB_ZELLE > 2 * SIEB_ZELLE)) this.zeige(null);
    this.weiter();
  }

  antwort({ zelle, ab, verdeckt }: SiebAntwort): void {
    this.unterwegs = false;
    const name = zellenName(zelle);
    const liste = this.zellen.get(name) ?? [];
    this.zellen.set(name, liste);
    verdeckt.forEach((v, n) => (liste[ab + n] = v));
    // Neu dazugekommene Kästen der gezeigten Zelle: Das Sieb ändert sich.
    if (name === this.zeigt && verdeckt.some(Boolean)) this.version += 1;
    this.weiter();
  }

  private zeige(name: string | null): void {
    if (name === this.zeigt) return;
    this.zeigt = name;
    this.version += 1;
  }

  private weiter(): void {
    for (const zelle of [this.soll, this.voraus]) {
      if (!zelle) continue;
      const liste = this.zellen.get(zellenName(zelle));
      const fertig = liste !== undefined && liste.length >= this.kaesten.length;
      if (zelle === this.soll && liste !== undefined) this.zeige(zellenName(zelle));
      if (fertig || this.kaesten.length === 0) continue;
      if (!this.unterwegs) {
        const ab = liste?.length ?? 0;
        this.unterwegs = true;
        this.frage({ zelle, ab, kaesten: this.kaesten.slice(ab) });
      }
      return;
    }
  }
}
