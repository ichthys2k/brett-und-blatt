import { WELT_ID, WELT_SEED } from '@brett-und-blatt/world-mutschelbach';
import { Abgleich, unterschied, zerlegen, zusammensetzen, type Ablehnung, type AnBauer, type Mitbauer, type VomBauer, type WeltBau, type Zeiger } from '@brett-und-blatt/weltbau';
import { GAME_SERVER } from './server';
import { storage } from './storage';

/*
 * Verbindung zur gemeinsamen Baustelle (#2116): ohne Einladung sieht man nur zu, mit Einladung baut man mit. Der Einladungslink
 * bleibt auf dem Gerät gespeichert und geht nur in der ersten Nachricht an den Server.
 */

const EINLADUNG_KEY = 'brett-und-blatt:baustelle';

export function ladeEinladung(): string | null {
  try {
    return localStorage.getItem(EINLADUNG_KEY);
  } catch {
    return null;
  }
}

export function merkeEinladung(token: string | null): void {
  try {
    if (token) localStorage.setItem(EINLADUNG_KEY, token);
    else localStorage.removeItem(EINLADUNG_KEY);
  } catch {
    /* ohne Speicher gilt die Einladung nur, solange der Link in der Adresse steht */
  }
}

export interface BaustellenStand {
  /** `getrennt` heißt: gerade keine Verbindung, es wird neu versucht. */
  status: 'verbinde' | 'live' | 'getrennt';
  doc: WeltBau;
  /** Nummer der Einladung; `null` = nur zusehen. */
  person: string | null;
  leute: readonly Mitbauer[];
  stopp: boolean;
  abgelehnt: { grund: Ablehnung; z: number } | null;
  kannZurueck: boolean;
  kannVor: boolean;
}

export class BaustellenVerbindung {
  private ws: WebSocket | null = null;
  private ich = '';
  private praefix = '';
  private versuche = 0;
  private wieder: ReturnType<typeof setTimeout> | undefined;
  private beendet = false;
  private gehalten = false;
  private abgleich = new Abgleich((m) => this.schicke(m));
  private letztesGelaende: WeltBau['gelaende'];
  private gebaut: WeltBau = zusammensetzen(new Map(), WELT_ID, WELT_SEED);
  private leute = new Map<string, Mitbauer>();
  private person: string | null = null;
  private stopp = false;
  private status: BaustellenStand['status'] = 'verbinde';
  private abgelehnt: BaustellenStand['abgelehnt'] = null;
  private zeigerZuletzt = 0;
  /** Ist schon einmal ein Stand angekommen? */
  geladen = false;

  constructor(
    private einladung: string | null,
    private melde: (s: BaustellenStand) => void,
  ) {
    this.verbinde();
  }

  private verbinde(): void {
    if (this.beendet || !GAME_SERVER) return;
    const ws = new WebSocket(`${GAME_SERVER.replace(/^http/, 'ws')}/baustelle`);
    this.ws = ws;
    // Wer nur zusieht, nennt keinen Namen.
    ws.onopen = () => this.schicke({ t: 'hallo', grund: 2, kranz: 1, ...(this.einladung ? { einladung: this.einladung } : {}), name: this.einladung ? (storage.loadProfile()?.name ?? '') : '' });
    ws.onmessage = (e) => {
      try {
        this.empfange(JSON.parse(String(e.data)) as AnBauer);
      } catch {
        /* unlesbare Nachricht */
      }
    };
    ws.onclose = () => {
      if (this.beendet) return;
      this.status = 'getrennt';
      this.leute.clear();
      this.veroeffentliche();
      this.versuche += 1;
      this.wieder = setTimeout(() => this.verbinde(), Math.min(30_000, 1000 * 2 ** Math.min(this.versuche, 5)));
    };
  }

  private schicke(m: VomBauer): void {
    // Vor `hallo` und ohne Verbindung bleibt Unbestätigtes im Abgleich und wird danach wiederholt.
    if (this.ws?.readyState === WebSocket.OPEN && (m.t === 'hallo' || this.status === 'live')) this.ws.send(JSON.stringify(m));
  }

  private empfange(m: AnBauer): void {
    if (m.t === 'leute') this.leute = new Map(m.leute.filter((l) => l.id !== this.ich).map((l) => [l.id, l]));
    else if (m.t === 'zeiger') {
      const l = this.leute.get(m.von);
      if (l) this.leute.set(m.von, { id: l.id, name: l.name, ...(m.zeiger ? { zeiger: m.zeiger } : {}) });
    } else if (m.t === 'stopp') this.stopp = m.stopp;
    else {
      if (m.t === 'hallo') {
        this.ich = m.ich;
        this.person = m.person;
        this.praefix = m.praefix;
        this.stopp = m.stopp;
        this.leute = new Map(m.leute.filter((l) => l.id !== m.ich).map((l) => [l.id, l]));
        this.status = 'live';
        this.versuche = 0;
        this.geladen = true;
      }
      if (m.t === 'schritte' && m.von === this.ich && m.abgelehnt) this.abgelehnt = { grund: m.abgelehnt, z: Date.now() };
      this.abgleich.empfange(m, this.ich);
      if (m.t === 'hallo' && m.person) this.abgleich.wiederhole();
    }
    this.veroeffentliche();
  }

  /** Aus dem Stand das Dokument; das Gelände bleibt dasselbe Objekt, solange sich kein Block ändert. */
  private dokument(): WeltBau {
    const doc = zusammensetzen(this.abgleich.ansicht(), WELT_ID, WELT_SEED);
    const alt = this.letztesGelaende?.bloecke;
    const neu = doc.gelaende?.bloecke;
    if (alt && neu && alt.length === neu.length && neu.every((b, i) => b === alt[i])) doc.gelaende = this.letztesGelaende;
    this.letztesGelaende = doc.gelaende;
    if (this.praefix) doc.praefix = this.praefix;
    return doc;
  }

  private veroeffentliche(): void {
    // Während eines Strichs oder Ziehens bleibt das Dokument stehen, damit nichts unter der Hand wegspringt.
    if (!this.gehalten) this.gebaut = this.dokument();
    this.melde({
      status: this.status,
      doc: this.gebaut,
      person: this.person,
      leute: [...this.leute.values()],
      stopp: this.stopp,
      abgelehnt: this.abgelehnt,
      kannZurueck: this.abgleich.kannZurueck,
      kannVor: this.abgleich.kannVor,
    });
  }

  halte(an: boolean): void {
    if (this.gehalten === an) return;
    this.gehalten = an;
    if (!an) this.veroeffentliche();
  }

  /** Eine Änderung am zuletzt gemeldeten Dokument; geschickt wird nur der Unterschied zu diesem. */
  setze(next: WeltBau): void {
    if (!this.person) return;
    const schritte = unterschied(zerlegen(this.gebaut), zerlegen(next));
    this.gebaut = next;
    this.abgleich.baue(schritte);
    this.veroeffentliche();
  }

  zurueck(): void {
    this.abgleich.zurueck();
    this.veroeffentliche();
  }

  vor(): void {
    this.abgleich.vor();
    this.veroeffentliche();
  }

  /** Den eigenen Zeiger zeigen (höchstens etwa sechsmal je Sekunde). */
  zeiger(z: Zeiger): void {
    const jetzt = Date.now();
    if (!this.person || jetzt - this.zeigerZuletzt < 160) return;
    this.zeigerZuletzt = jetzt;
    this.schicke({ t: 'zeiger', zeiger: z });
  }

  beende(): void {
    this.beendet = true;
    clearTimeout(this.wieder);
    this.ws?.close();
  }
}
