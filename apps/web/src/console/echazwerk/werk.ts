/*
 * Die Fabrik aus Sicht der Seite: ein Arbeitsfaden je Platz, der die ganze Sitzung lebt. Bauansicht und offene Welt nehmen
 * denselben, darum zeigen beide immer denselben Stand. Ohne Zuschauer und im Hintergrund sichert er und ruht.
 */
import { TICKS_PER_SECOND } from '@brett-und-blatt/fabrik';
import type { AnWerk, Bau, Hinweis, Lauf, Platz, Puls, Rueckkehr, StufenStand, VomWerk } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import type { Zug } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';

/** So weit bleibt das Bild hinter der Rechnung, damit zwischen zwei Nachrichten nichts fehlt. */
const RUECKSTAND = 2;

export interface WerkStand {
  bau: Bau | null;
  puls: Puls | null;
  hinweis: Hinweis | null;
  /** Nur in der Stufe. */
  stufe: StufenStand | null;
  /** Warum der letzte Umbau nicht ging oder was beim Tragen geschah; je Meldung ein neues Ding. */
  abgelehnt: { grund: string } | null;
  /** Was in der Abwesenheit geschah, bis die Meldung weggeklickt ist. */
  rueckkehr: Rueckkehr | null;
  /** Takt der letzten Sicherung. */
  gesichert: number | null;
  /** Millisekunden vom letzten Umbau-Knopf bis zum neuen Bau. */
  umbauMs: number | null;
}

export class Werk {
  stand: WerkStand = { bau: null, puls: null, hinweis: null, abgelehnt: null, gesichert: null, umbauMs: null, stufe: null, rueckkehr: null };
  lauf: Lauf | null = null;
  private readonly faden: Worker;
  private readonly hoerer = new Set<() => void>();
  private nutzer = 0;
  private takt = 0;
  private empfangen = 0;
  private bild = 0;
  private bildAm = 0;
  private sicht = '';
  private umbauAb = 0;

  constructor(platz: Platz) {
    this.faden = new Worker(new URL('./echazwerk.worker.ts', import.meta.url), { type: 'module' });
    this.faden.onmessage = (e: MessageEvent<VomWerk>) => this.empfange(e.data);
    this.sende({ art: 'start', platz });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.sende({ art: 'sichern' });
      this.sende({ art: 'ruhe', an: document.hidden || this.nutzer === 0 });
    });
  }

  private sende(m: AnWerk): void {
    this.faden.postMessage(m);
  }

  private setze(neu: Partial<WerkStand>): void {
    this.stand = { ...this.stand, ...neu };
    for (const h of this.hoerer) h();
  }

  private empfange(m: VomWerk): void {
    const setze = (neu: Partial<WerkStand>): void => this.setze(neu);
    switch (m.art) {
      case 'bau':
        setze({ bau: m.bau, ...(this.umbauAb ? { umbauMs: performance.now() - this.umbauAb } : {}) });
        this.umbauAb = 0;
        return;
      case 'lauf':
        this.lauf = m.lauf;
        return this.stelle(m.lauf.takt);
      case 'uhr':
        return this.stelle(m.takt);
      case 'puls':
        return setze({ puls: m.puls });
      case 'abgelehnt':
        this.umbauAb = 0;
        return setze({ abgelehnt: { grund: m.grund } });
      case 'meldung':
        return setze({ abgelehnt: { grund: m.text } });
      case 'stufe':
        return setze({ stufe: m.stufe });
      case 'gesichert':
        return setze({ gesichert: m.takt });
      case 'rueckkehr':
        return setze({ rueckkehr: m.rueckkehr });
      case 'hinweis':
        return setze({ hinweis: m.hinweis });
    }
  }

  private stelle(takt: number): void {
    this.takt = takt;
    this.empfangen = performance.now();
  }

  /** Takt fürs Bild, mit Nachkommastellen: läuft gleichmäßig und nie über die Rechnung hinaus. */
  bildTakt(): number {
    const jetzt = performance.now();
    const sekunden = Math.min(0.25, (jetzt - this.bildAm) / 1000);
    this.bildAm = jetzt;
    const ziel = Math.min(this.takt, this.takt - RUECKSTAND + ((jetzt - this.empfangen) / 1000) * TICKS_PER_SECOND);
    const abstand = ziel - this.bild;
    if (Math.abs(abstand) > 10) this.bild = ziel;
    else this.bild = Math.max(this.bild, Math.min(this.takt, this.bild + sekunden * TICKS_PER_SECOND * (1 + abstand * 0.15)));
    return this.bild;
  }

  /** Stücke, deren Waren einzeln zu sehen sind. */
  setzeSicht(stuecke: number[]): void {
    const neu = stuecke.join();
    if (neu === this.sicht) return;
    this.sicht = neu;
    this.sende({ art: 'sicht', stuecke });
  }

  baue(zug: Zug): void {
    this.umbau({ art: 'baue', zug });
  }

  zurueck(): void {
    this.umbau({ art: 'zurueck' });
  }

  vor(): void {
    this.umbau({ art: 'vor' });
  }

  trage(feld: number): void {
    this.sende({ art: 'hand', feld });
  }

  saege(): void {
    this.sende({ art: 'saege' });
  }

  esel(von: number, nach: number): void {
    this.sende({ art: 'esel', von, nach });
  }

  weiter(): void {
    this.sende({ art: 'weiter' });
  }

  /** Ab Stufe 7: den anderen Werkort ansehen; das Werkzeug in der Hand bleibt. */
  wechsle(ort: number): void {
    this.sende({ art: 'ort', ort });
  }

  gueter(ware: number): void {
    this.sende({ art: 'gueter', ware });
  }

  zunft(key: string | null): void {
    this.sende({ art: 'zunft', key });
  }

  abbestellen(): void {
    this.sende({ art: 'abbestellen' });
  }

  /** Die Meldung nach der Rückkehr ist gelesen. */
  begruesst(): void {
    if (this.stand.rueckkehr) this.setze({ rueckkehr: null });
  }

  neu(): void {
    this.begruesst();
    this.sende({ art: 'neu' });
  }

  private umbau(m: AnWerk): void {
    this.umbauAb = performance.now();
    this.sende(m);
  }

  abonniere = (h: () => void): (() => void) => {
    this.hoerer.add(h);
    return () => void this.hoerer.delete(h);
  };

  /** Solange jemand zusieht, läuft die Fabrik. */
  nutze(): () => void {
    this.nutzer++;
    this.sende({ art: 'ruhe', an: document.hidden });
    return () => {
      this.nutzer--;
      if (this.nutzer > 0) return;
      this.setzeSicht([]);
      this.sende({ art: 'sichern' });
      this.sende({ art: 'ruhe', an: true });
    };
  }
}

const werke = new Map<Platz, Werk>();

export function holeWerk(platz: Platz): Werk {
  let werk = werke.get(platz);
  if (!werk) werke.set(platz, (werk = new Werk(platz)));
  return werk;
}
