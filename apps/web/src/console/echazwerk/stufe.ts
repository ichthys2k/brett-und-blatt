/*
 * Die Spielstufen des Echazwerks (Etappen A4 und A6, #2577): tragen und bauen, ab Stufe 2 Bretter, Weichen, Lager und Esel,
 * ab Stufe 3 Wasserrad und Wellen, ab Stufe 4 Färberei,
 * Sortierweiche und die Zunftaufträge, ab Stufe 5 Druck, Baupläne und Bauhelfer, ab Stufe 6 Falten und schnelle Bahn. Rein, ohne DOM und three: `Stufe` läuft im Arbeitsfaden, `auftrag` (`auftrag.ts`) sagt der
 * Oberfläche, was als Nächstes dran ist. Eine Fabrik für alle Stufen: Weiter geht es mit dem, was steht.
 */
import { BUILDING, BUILDINGS, RECIPES, TICKS_PER_MINUTE, WARE, WARES, changeStock, giveToMachine, laneTier, needOf, takeFromMachine, type BuildingKey, type BuildingNode, type Node, type Site, type Strand, type WareKey } from '@brett-und-blatt/fabrik';
import type { Esel, Hand, StadtStand, StufenStand } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { BAHNSTUFE, ENINGEN, OHNE_FLUSS, PFULLINGEN, amBock, bretterZahl, stufenSpec } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';

export interface Epoche {
  name: string;
  /** So viele je Spielminute müssen am Ziel ankommen, alle zugleich. */
  ziele: readonly (readonly [WareKey, number])[];
  /** Was in dieser Stufe neu in die Häuserauswahl kommt. */
  neu: readonly BuildingKey[];
  /** Ab dieser Stufe gibt es Baupläne und den Bauhelfer. */
  bauplaene?: boolean;
  /** Neuaufbau: `ziele` gilt je Haus, und es zählt alles, was je ankam. Es eilt nicht. */
  haeuser?: number;
  /** So viele Zunftaufträge (`ZUENFTE`) nach Wahl gehören dazu. */
  zuenfte?: number;
  /** Fabrikstadt: So viel Wolle, Garn oder Tuch muss die Güterbahn aus Eningen gebracht haben. */
  fracht?: number;
}

/** Ein Zunftauftrag: einmal in einer Spielminute so viel ans Ziel liefern, dann gibt es das Siegel. */
export interface Zunft {
  key: string;
  name: string;
  ware: WareKey;
  soll: number;
  /** Erzählt, nicht nachgewiesen. */
  satz: string;
}

export const ZUENFTE: readonly Zunft[] = [
  { key: 'baecker', name: 'Bäckerzunft', ware: 'mutschel', soll: 18, satz: 'Die Bäcker planen ein großes Mutschelfest.' },
  { key: 'schreiner', name: 'Schreinerzunft', ware: 'game-board', soll: 6, satz: 'Die Schreiner brauchen Spielbretter für die Gaststuben.' },
  { key: 'drechsler', name: 'Drechslerzunft', ware: 'figure', soll: 24, satz: 'Die Drechsler wünschen sich Figuren zum Spielen.' },
  { key: 'saeckler', name: 'Säcklerzunft', ware: 'pouch', soll: 12, satz: 'Die Säckler nähen Beutel für den Markttag.' },
  { key: 'ziegler', name: 'Zieglerzunft', ware: 'brick', soll: 15, satz: 'Die Ziegler wollen ein neues Dach fürs Rathaus.' },
];

export const EPOCHEN: readonly Epoche[] = [
  { name: 'Burgsiedlung', ziele: [['mutschel', 6]], neu: ['field', 'mill', 'kneading-room', 'well', 'oven', 'woodlot', 'target'] },
  { name: 'Marktrecht', ziele: [['mutschel', 12], ['jug', 10]], neu: ['clay-pit', 'pottery', 'kiln', 'store', 'sawmill', 'yard'] },
  { name: 'Reichsstädtchen', ziele: [['cloth', 6]], neu: ['pasture', 'spinning-room', 'loom', 'water-wheel', 'shaft'] },
  { name: 'Zunftstadt', ziele: [['red-cloth', 6]], neu: ['madder-garden', 'dye-works', 'sorter', 'joinery', 'lathe', 'sewing-room', 'brickworks'], zuenfte: 3 },
  { name: 'Reformationsstadt', ziele: [['leaflet', 15]], neu: ['rag-collector', 'paper-mill', 'print-shop'], bauplaene: true },
  { name: 'Neuaufbau', ziele: [['brick', 120], ['board', 60]], neu: [], bauplaene: true, haeuser: 12 },
  { name: 'Fabrikstadt', ziele: [['cloth', 24]], neu: [], bauplaene: true, fracht: 300 },
];

/** So viel nimmt ein Zug mit, und so lange fährt er: 430 m bei 8 m je Sekunde. */
export const ZUG_LADUNG = 100;
export const FAHRT_TAKTE = 54 * 20;
/** Diese Waren zählen für das Ziel der Fabrikstadt. */
const FRACHT: readonly number[] = [WARE.wool, WARE.yarn, WARE.cloth];

/** So viele Häuser baut die Stadt in Stufe 6. */
export const HAEUSER = 12;
/** Ab dieser Stufe gibt es Falten und die schnelle Bahn. */
export const FALTEN_AB = 6;

export const epoche = (nummer: number): Epoche => EPOCHEN[nummer - 1]!;

/** Die Häuser, die es in dieser Stufe gibt: Frühere bleiben. In Eningen steht die Albweide statt allem, was einen Fluss braucht. */
export const bauten = (nummer: number, ort = PFULLINGEN): readonly number[] => {
  const alle = EPOCHEN.slice(0, nummer).flatMap((e) => e.neu).map((key) => BUILDING[key]);
  return ort === ENINGEN ? [BUILDING['hill-pasture'], ...alle.filter((t) => !OHNE_FLUSS.includes(t))] : alle;
};
export const BAUTEN = bauten(1);

/** Mehr passt nicht in die Arme. */
export const TRAGEN_MAX = 2;
/** Mit so vielen Brettern beginnt Stufe 2. */
export const START_BRETTER = 40;
/** So viele sägt ein Druck auf den Sägebock. */
export const SAEGE_BRETTER = 5;
/** Höher stapelt der Sägebock nicht. */
export const STAPEL_MAX = 200;

/** So viel trägt der Esel. */
export const ESEL_LAST = 4;
/** Takte je Feld Weg, Rast am Ende und Geduld, wenn es nichts zu tun gibt. */
const ESEL_SCHRITT = 6;
const ESEL_RAST = 60;
const ESEL_WARTE = 20;
/** So lange sammelt er höchstens für eine volle Ladung. */
const ESEL_LADEZEIT = 200;

interface Gemerkt {
  epoche: number;
  hand: Hand | null;
  korn: number;
  mehl: number;
  geschafft: boolean;
  /** Ankünfte der letzten Minute als `[Takt, Zahl, Ware]`; alte Stände ohne Ware meinen Mutscheln. */
  verlauf: [number, number, number][];
  /** Bis hierhin am Ziel gezählt, je Ware. */
  gezaehlt: number[];
  esel: Esel | null;
  /** Ab Stufe 4: Das rote Tuch kam schon einmal schnell genug an, erhaltene Siegel und der gewählte Auftrag. */
  rot: boolean;
  siegel: string[];
  wahl: string | null;
  /** Neuaufbau: was je Ziel schon ankam. */
  gebracht: number[];
  gefaltet: boolean;
  schnell: boolean;
  /** Fabrikstadt: der Ort, den man gerade ansieht. */
  ort: number;
  /** Mit der Güterbahn angekommen, die Abfahrt des letzten gezählten Zugs und was noch fährt. */
  fracht: number;
  zugBis: number;
  unterwegs: [an: number, n: number][];
}

const zunft = (key: unknown): Zunft | undefined => ZUENFTE.find((z) => z.key === key);

const zahl = (n: unknown): number => (Number.isInteger(n) && (n as number) >= 0 ? (n as number) : 0);
const PHASEN: readonly string[] = ['holen', 'bringen', 'rast', 'zurueck'];

export class Stufe {
  private g: Gemerkt;
  /** Nummer des Hauses, das beim letzten `zaehle` fertig wurde, sonst 0. */
  neuesHaus = 0;

  constructor(nummer = 1) {
    this.g = { epoche: nummer, hand: null, korn: 0, mehl: 0, geschafft: false, verlauf: [], gezaehlt: [], esel: null, rot: false, siegel: [], wahl: null, gebracht: [], gefaltet: false, schnell: false, ort: PFULLINGEN, fracht: 0, zugBis: 0, unterwegs: [] };
  }

  /** Leere Fläche in derselben Stufe. Was die Stadt schon verbaut hat, bleibt, solange das Ziel offen ist. */
  vonVorn(): Stufe {
    const neu = new Stufe(this.g.epoche);
    if (!this.g.geschafft) Object.assign(neu.g, { gebracht: [...this.g.gebracht], fracht: this.g.fracht });
    neu.g.ort = this.g.ort;
    return neu;
  }

  /** Welche Stufe ein gesicherter Text meint; wichtig vor dem Laden der Fabrik, denn die Regeln hängen daran. */
  static epocheIn(text: string | undefined): number {
    try {
      const n = (JSON.parse(text ?? '') as { epoche?: unknown }).epoche;
      return Number.isInteger(n) && EPOCHEN[(n as number) - 1] ? (n as number) : 1;
    } catch {
      return 1;
    }
  }

  static laden(text: string | undefined, site: Site): Stufe {
    const stufe = new Stufe(Stufe.epocheIn(text));
    try {
      const g = JSON.parse(text ?? '') as Record<string, unknown>;
      const h = g.hand as Hand | null;
      const hand = h && WARES[h.ware] && h.n >= 1 && h.n <= TRAGEN_MAX ? h : null;
      const verlauf = (Array.isArray(g.verlauf) ? (g.verlauf as number[][]) : [])
        .filter((e) => Array.isArray(e) && zahl(e[0]) <= site.tick)
        .map((e): [number, number, number] => [zahl(e[0]), zahl(e[1]), WARES[e[2]!] ? e[2]! : WARE.mutschel]);
      // Stufe 1 hat früher nur eine Zahl gemerkt, die für Mutscheln.
      const gezaehlt: number[] = [...site.delivered];
      if (typeof g.gezaehlt === 'number') gezaehlt[WARE.mutschel] = zahl(g.gezaehlt);
      else if (Array.isArray(g.gezaehlt)) g.gezaehlt.forEach((n, w) => (gezaehlt[w] = zahl(n)));
      const e = g.esel as Esel | null | undefined;
      const esel = e && PHASEN.includes(e.phase) && WARES[e.ware] !== undefined
        ? { von: zahl(e.von), nach: zahl(e.nach), phase: e.phase, seit: zahl(e.seit), bis: zahl(e.bis), ware: e.ware, n: Math.min(zahl(e.n), ESEL_LAST) }
        : null;
      const siegel = ZUENFTE.map((z) => z.key).filter((key) => Array.isArray(g.siegel) && g.siegel.includes(key));
      const wahl = zunft(g.wahl) && !siegel.includes(g.wahl as string) ? (g.wahl as string) : null;
      stufe.g = { epoche: stufe.g.epoche, hand, korn: zahl(g.korn), mehl: zahl(g.mehl), geschafft: g.geschafft === true, verlauf, gezaehlt, esel, rot: g.rot === true, siegel, wahl, gebracht: Array.isArray(g.gebracht) ? g.gebracht.map(zahl) : [], gefaltet: g.gefaltet === true, schnell: g.schnell === true,
        ort: stufe.g.epoche >= BAHNSTUFE && g.ort === ENINGEN ? ENINGEN : PFULLINGEN, fracht: zahl(g.fracht), zugBis: zahl(g.zugBis),
        unterwegs: (Array.isArray(g.unterwegs) ? (g.unterwegs as unknown[]) : []).filter(Array.isArray).map((e): [number, number] => [zahl((e as number[])[0]), Math.min(zahl((e as number[])[1]), ZUG_LADUNG)]) };
    } catch {
      stufe.g.gezaehlt = [...site.delivered];
    }
    return stufe;
  }

  /**
   * `helfer`: Häuser, auf die der Bauhelfer wartet (`bauplan.ts`), in Pfullingen und in Eningen; beim Laden liest sie
   * `helferAus`.
   */
  sichern(helfer: readonly unknown[] = [], helfer2: readonly unknown[] = []): string {
    return JSON.stringify({ ...this.g, ...(helfer.length > 0 ? { helfer } : {}), ...(helfer2.length > 0 ? { helfer2 } : {}) });
  }

  get ort(): number {
    return this.g.ort;
  }

  /** Geht an den anderen Werkort. Was man trägt, bleibt im Vorrat des Orts, den man verlässt. */
  reise(von: Site, ort: number): void {
    if (this.g.epoche < BAHNSTUFE || ort === this.g.ort) return;
    if (this.g.hand) changeStock(von, this.g.hand.ware, this.g.hand.n);
    this.g.hand = null;
    this.g.ort = ort;
  }

  get epoche(): number {
    return this.g.epoche;
  }

  get geschafft(): boolean {
    return this.g.geschafft;
  }

  /** So viele dieser Ware kamen in der letzten Minute am Ziel an. */
  private rate(key: WareKey): number {
    return this.g.verlauf.reduce((summe, [, n, w]) => summe + (w === WARE[key] ? n : 0), 0);
  }

  private raten(tick: number): number[] {
    this.g.verlauf = this.g.verlauf.filter(([t]) => t > tick - TICKS_PER_MINUTE);
    const { ziele, haeuser } = epoche(this.g.epoche);
    return ziele.map(([key], i) => (haeuser ? this.g.gebracht[i] ?? 0 : this.rate(key)));
  }

  /** Zählt, was neu am Ziel ankam. `true` genau in dem Moment, in dem ein Siegel dazukommt oder die Stufe geschafft ist. */
  zaehle(site: Site): boolean {
    const { ziele, zuenfte, haeuser, fracht } = epoche(this.g.epoche);
    this.neuesHaus = 0;
    if (fracht) this.zaehleFracht(site);
    if (haeuser) return this.zaehleHaeuser(site, haeuser);
    for (const key of [...ziele.map(([ware]) => ware), ...(zuenfte ? ZUENFTE.map((z) => z.ware) : [])]) {
      const w = WARE[key];
      const jetzt = site.delivered[w]!;
      const bisher = this.g.gezaehlt[w] ?? 0;
      if (jetzt > bisher) this.g.verlauf.push([site.tick, jetzt - bisher, w]);
      this.g.gezaehlt[w] = jetzt;
    }
    const raten = this.raten(site.tick);
    const erreicht = ziele.every(([, soll], i) => raten[i]! >= soll) && this.g.fracht >= (fracht ?? 0);
    let neu = false;
    if (zuenfte) {
      // Was einmal gelang, bleibt: So darf man für den nächsten Auftrag umbauen.
      this.g.rot ||= erreicht;
      for (const z of ZUENFTE) {
        if (this.g.siegel.includes(z.key) || this.rate(z.ware) < z.soll) continue;
        this.g.siegel.push(z.key);
        if (this.g.wahl === z.key) this.g.wahl = null;
        neu = true;
      }
      // Immer in der Reihenfolge der Zünfte, wie nach dem Laden.
      if (neu) this.g.siegel = ZUENFTE.map((z) => z.key).filter((key) => this.g.siegel.includes(key));
    }
    if (this.g.geschafft || !(zuenfte ? this.g.rot && this.g.siegel.length >= zuenfte : erreicht)) return neu;
    this.g.geschafft = true;
    return true;
  }

  /** Merkt sich jeden Zug, der aus Eningen losfährt, und zählt seine Ladung, sobald er da ist. */
  private zaehleFracht(site: Site): void {
    const { g } = this;
    const kommen = [...site.inbox, ...site.waiting].filter((m) => m.kind === 'cargo' && m.owner !== site.id && m.depart > g.zugBis).sort((a, b) => a.depart - b.depart);
    for (const m of kommen) {
      if (FRACHT.includes(m.ware)) g.unterwegs.push([m.arrive, m.load]);
      g.zugBis = m.depart;
    }
    g.unterwegs = g.unterwegs.filter(([an, n]) => {
      if (an > site.tick) return true;
      g.fracht += n;
      return false;
    });
  }

  /** Neuaufbau: Jedes Stück bleibt verbaut. `true`, wenn ein Haus fertig wurde. */
  private zaehleHaeuser(site: Site, haeuser: number): boolean {
    const vorher = fertigeHaeuser(this.g.gebracht);
    epoche(this.g.epoche).ziele.forEach(([key], i) => {
      const w = WARE[key];
      this.g.gebracht[i] = (this.g.gebracht[i] ?? 0) + Math.max(0, site.delivered[w]! - (this.g.gezaehlt[w] ?? 0));
      this.g.gezaehlt[w] = site.delivered[w]!;
    });
    const jetzt = fertigeHaeuser(this.g.gebracht);
    if (this.g.geschafft || jetzt === vorher) return false;
    this.neuesHaus = jetzt;
    this.g.geschafft = jetzt >= haeuser;
    return true;
  }

  /** Welchem Zunftauftrag die Anleitung gerade hilft. */
  waehle(key: string | null): void {
    if (epoche(this.g.epoche).zuenfte) this.g.wahl = zunft(key) && !this.g.siegel.includes(key!) ? key : null;
  }

  /**
   * Nach dem Nachholen: Was in der Abwesenheit ankam, zählt nicht fürs Ziel je Minute, sie beginnt neu. Beim Neuaufbau zählt
   * es: Verbaut ist verbaut, das nächste `zaehle` nimmt es mit.
   */
  ueberspringe(site: Site): void {
    if (epoche(this.g.epoche).haeuser) return;
    // Ein wartender Zug trägt nach dem Nachholen neue Zeitstempel; er zählt nicht ein zweites Mal.
    for (const m of site.waiting) this.g.zugBis = Math.max(this.g.zugBis, m.depart);
    this.g.verlauf = [];
    this.g.gezaehlt = [...site.delivered];
  }

  /** In die nächste Stufe, sobald die jetzige geschafft ist. Die Fabrik bleibt stehen. */
  weiter(site: Site): boolean {
    if (!this.g.geschafft || this.g.epoche >= EPOCHEN.length) return false;
    this.g.epoche++;
    this.g.geschafft = false;
    this.g.verlauf = [];
    this.g.gezaehlt = [...site.delivered];
    if (this.g.epoche === 2) changeStock(site, WARE.board, START_BRETTER);
    return true;
  }

  /** `site`: der Ort, den man ansieht. `orte`: alle, in der Fabrikstadt zwei. */
  stand(site: Site, orte: readonly Site[] = [site]): StufenStand {
    const { epoche: nummer, hand, korn, mehl, geschafft, esel } = this.g;
    const { verbunden, getrennt, gemischt } = verknuepfungen(site);
    const raten = this.raten(site.tick);
    const { rot, siegel, wahl } = this.g;
    // Einmal gezeigt, bleibt der Schritt der Anleitung erledigt.
    this.g.gefaltet ||= [...site.buildings.values()].some((b) => b.fold);
    this.g.schnell ||= nummer >= FALTEN_AB && site.lanes.some((wert) => wert > 0 && laneTier(wert) === 2);
    return {
      ...(epoche(nummer).zuenfte ? { zunft: { rot, siegel: [...siegel], wahl, raten: ZUENFTE.map((z) => this.rate(z.ware)), gemischt } } : {}),
      epoche: nummer, hand: hand && { ...hand }, korn, mehl, geschafft, raten, gefaltet: this.g.gefaltet, schnell: this.g.schnell, verbunden, getrennt,
      bretter: site.stock[WARE.board]!,
      ort: site.id,
      angetrieben: [...site.buildings.values()].filter((b) => b.powered).map((b) => b.at),
      esel: esel && site.id === PFULLINGEN ? this.eselBild(site, esel) : null,
      ...(nummer >= BAHNSTUFE ? { stadt: stadtStand(orte, this.g.fracht) } : {}),
    };
  }

  /** Ein Druck auf den Sägebock. Er geht immer, so kann man sich nie arm bauen. */
  saege(site: Site): string {
    const da = site.stock[WARE.board]!;
    if (da >= STAPEL_MAX) return `Der Stapel ist voll: ${da} Bretter.`;
    const n = Math.min(SAEGE_BRETTER, STAPEL_MAX - da);
    changeStock(site, WARE.board, n);
    return `Ratsch, ratsch: ${bretterZahl(n)}. Du hast ${da + n}.`;
  }

  // ---------------------------------------------------------------- Esel

  /** Gebäude an einem Feld, sonst für die Anzeige nur die Kennung. */
  private eselBild(site: Site, e: Esel): Esel {
    return { ...e, von: site.buildings.get(e.von)?.at ?? 0, nach: site.buildings.get(e.nach)?.at ?? 0 };
  }

  /** Legt fest, wo der Esel holt und wohin er bringt. Gibt den Satz für die Anzeige. */
  eselWeg(site: Site, vonFeld: number, nachFeld: number): string {
    const von = site.buildings.get(site.owner[vonFeld] ?? 0);
    const nach = site.buildings.get(site.owner[nachFeld] ?? 0);
    if (!von || !nach) return 'Der Esel braucht zwei Häuser.';
    if (von === nach) {
      this.eselHeim(site);
      return 'Der Esel macht Pause auf der Weide.';
    }
    if (von.type.kind !== 'machine' || nach.type.kind !== 'machine') return 'Der Esel läuft nur zwischen Quellen und Werkstätten. Ins Ziel kommt alles über Bahnen.';
    // Ein gefaltetes Haus kann zwei Waren herstellen: Er nimmt die, die drüben gebraucht wird.
    const waren = von.recipe!.outputs.map(([w]) => w);
    const ware = waren.find((w) => nach.recipe!.inputs.some(([x]) => x === w)) ?? waren[0]!;
    if (!nach.recipe!.inputs.some(([w]) => w === ware)) return `${nach.type.name} braucht kein ${WARES[ware]!.name}.`;
    this.eselHeim(site);
    this.g.esel = { von: von.id, nach: nach.id, phase: 'holen', seit: site.tick, bis: site.tick, ware, n: 0 };
    return `Der Esel trägt jetzt ${WARES[ware]!.name}: ${von.type.name} → ${nach.type.name}.`;
  }

  /** Was er trägt, kommt in den Vorrat des Orts: Nichts geht verloren. */
  private eselHeim(site: Site): void {
    const e = this.g.esel;
    if (e && e.n > 0) changeStock(site, e.ware, e.n);
    this.g.esel = null;
  }

  /** Lässt den Esel weiterlaufen. `true`, wenn sich etwas Sichtbares geändert hat. */
  eselSchritt(site: Site): boolean {
    const e = this.g.esel;
    if (!e) return false;
    const von = site.buildings.get(e.von);
    const nach = site.buildings.get(e.nach);
    if (!von || !nach) {
      this.eselHeim(site);
      return true;
    }
    if (site.tick < e.bis) return false;
    const weg = Math.max(40, (Math.abs((von.at % site.width) - (nach.at % site.width)) + Math.abs(Math.floor(von.at / site.width) - Math.floor(nach.at / site.width))) * ESEL_SCHRITT);
    const gehe = (phase: Esel['phase'], dauer: number): boolean => {
      Object.assign(e, { phase, seit: site.tick, bis: site.tick + dauer });
      return true;
    };
    const warte = (): boolean => {
      e.bis = site.tick + ESEL_WARTE;
      return false;
    };
    switch (e.phase) {
      case 'holen': {
        e.n += takeFromMachine(site, e.von, ESEL_LAST - e.n, e.ware)?.n ?? 0;
        return e.n >= ESEL_LAST || (e.n > 0 && site.tick - e.seit >= ESEL_LADEZEIT) ? gehe('bringen', weg) : warte();
      }
      case 'bringen': {
        const da = giveToMachine(site, e.nach, e.ware, e.n);
        e.n -= da;
        return e.n === 0 ? gehe('rast', ESEL_RAST) : warte() || da > 0;
      }
      case 'rast':
        return gehe('zurueck', weg);
      case 'zurueck':
        return gehe('holen', 0);
    }
  }

  // ---------------------------------------------------------------- Tragen

  /** Holt, bringt oder legt ab, je nachdem, was auf dem Feld steht. Gibt den Satz für die Anzeige. */
  trage(site: Site, feld: number): string {
    const { g } = this;
    // Ein altes Haus aus Stufe 1 auf diesem Fleck bleibt ein Haus.
    if (!site.owner[feld] && amBock(stufenSpec(g.epoche), feld)) return this.saege(site);
    const id = site.owner[feld] ?? 0;
    const b = site.buildings.get(id);
    const name = (ware: number): string => WARES[ware]!.name;
    if (!b) {
      if (!g.hand) return 'Tippe auf eine Quelle, um etwas zu holen.';
      const { ware } = g.hand;
      g.hand = null;
      return `Du legst ${name(ware)} wieder ab.`;
    }
    if (b.type.kind !== 'machine') return b.type.kind === 'target' ? 'Ins Ziel kommt alles nur über eine Bahn.' : 'Hier gibt es nichts zu tragen.';
    if (g.hand) {
      const { ware, n } = g.hand;
      const da = giveToMachine(site, id, ware, n);
      if (da > 0) {
        g.hand = da < n ? { ware, n: n - da } : null;
        if (b.type.key === 'mill' && ware === WARE.grain) g.korn += da;
        if (b.type.key === 'kneading-room' && ware === WARE.flour) g.mehl += da;
        return `${da} ${name(ware)} gebracht: ${b.type.name}.`;
      }
      if (b.recipe!.inputs.some(([w]) => w === ware)) return `${b.type.name}: Von ${name(ware)} ist schon genug da.`;
    }
    const waren = b.recipe!.outputs.map(([ware]) => ware);
    const fertig = waren.find((ware) => ware === g.hand?.ware) ?? waren.find((_, i) => b.output[i]! > 0) ?? waren[0]!;
    if (g.hand && g.hand.ware !== fertig) return `Du trägst noch ${name(g.hand.ware)}. Tippe auf freie Wiese, um es abzulegen.`;
    const platz = TRAGEN_MAX - (g.hand?.n ?? 0);
    if (platz <= 0) return `Mehr kannst du nicht tragen. Bring ${name(fertig)} zu einer Werkstatt.`;
    const geholt = takeFromMachine(site, id, platz, fertig);
    if (!geholt) return fehlt(b) ?? `Noch kein ${name(fertig)} fertig. Warte kurz.`;
    g.hand = { ware: geholt.ware, n: (g.hand?.n ?? 0) + geholt.n };
    return `Du trägst ${g.hand.n} ${name(geholt.ware)}.`;
  }
}

/** Was in der Fabrikstadt an beiden Orten steht und welche Züge gerade unterwegs sind. */
function stadtStand(orte: readonly Site[], fracht: number): StadtStand {
  return {
    fracht,
    orte: orte.map((s) => {
      const haeuser = [...s.buildings.values()];
      const { verbunden, getrennt } = verknuepfungen(s);
      const route = [...s.routes.values()].find((r) => !r.closed);
      return {
        ort: s.id, verbunden, getrennt,
        typen: haeuser.flatMap((b) => (b.fold ? b.fold.buildings.map((t) => t.type) : [b.type.id])),
        hoefe: haeuser.filter((b) => b.type.key === 'yard' && b.filter >= 0).map((b) => b.filter),
        bestand: [...s.stock],
        ware: route?.ware ?? -1,
      };
    }),
    zuege: orte.flatMap((s) => [...s.inbox.map((m) => ({ m, wartet: false })), ...s.waiting.map((m) => ({ m, wartet: true }))])
      .map(({ m, wartet }) => ({ von: m.owner, nach: m.to, ware: m.ware, load: m.kind === 'cargo' ? m.load : 0, leer: m.kind === 'return', wartet, ab: m.depart, an: m.arrive })),
  };
}

/** So viele Häuser stehen mit dem, was ankam. */
export function fertigeHaeuser(gebracht: readonly number[]): number {
  const { ziele, haeuser = 0 } = EPOCHEN[FALTEN_AB - 1]!;
  return Math.min(haeuser, ...ziele.map(([, n], i) => Math.floor((gebracht[i] ?? 0) / n)));
}

/** „Mühle: Es fehlt Korn.“, solange eine Werkstatt nicht arbeiten kann. */
function fehlt(b: BuildingNode): string | null {
  if (b.busyUntil >= 0) return null;
  const ohne = b.recipe!.inputs.filter((_, i) => b.input[i]! < needOf(b, i)).map(([ware]) => WARES[ware]!.name);
  return ohne.length > 0 ? `${b.type.name}: Es fehlt ${ohne.join(' und ')}.` : null;
}

const durch = ['router', 'sorter', 'store'];
const istHaus = (node: Node | null): node is BuildingNode => node?.kind === 'building';

/**
 * Welche Werkstätten welche Häuser über Bahnen erreichen, auch durch Weichen und Lager hindurch. Eine Sortierweiche lässt
 * ihre Ware nur geradeaus weiter und alles andere nur zur Seite. `gemischt`: Durch eine Sortierweiche fahren zwei Waren.
 */
function links(site: Site): { liste: [von: BuildingNode, nach: BuildingNode, ware: number][]; gemischt: boolean } {
  const liste: [BuildingNode, BuildingNode, number][] = [];
  const sortiert = new Map<number, Set<number>>();
  for (const von of site.buildings.values()) for (const [ware] of von.recipe?.outputs ?? []) {
    const todo: Strand[] = [...von.outs];
    const gesehen = new Set<Strand>(todo);
    const ziele = new Set<BuildingNode>();
    while (todo.length > 0) {
      const strang = todo.pop()!;
      const node = strang.to;
      if (!node) continue;
      if (istHaus(node) && !durch.includes(node.type.kind)) {
        ziele.add(node);
        continue;
      }
      let outs = node.outs;
      if (istHaus(node) && node.type.kind === 'sorter') {
        let waren = sortiert.get(node.id);
        if (!waren) sortiert.set(node.id, (waren = new Set()));
        waren.add(ware);
        if (node.filter >= 0) outs = outs.filter((s) => (s.fromPort >> 3 === strang.endDir) === (ware === node.filter));
      }
      for (const s of outs) {
        if (gesehen.has(s)) continue;
        gesehen.add(s);
        todo.push(s);
      }
    }
    for (const nach of ziele) liste.push([von, nach, ware]);
  }
  return { liste, gemischt: [...sortiert.values()].some((waren) => waren.size > 1) };
}

interface Teil {
  key: string;
  id: string;
  gibt: number[];
  nimmt: number[];
}
/** Das Haus selbst oder die Werkstätten in einem gefalteten. */
function teile(b: BuildingNode): Teil[] {
  if (!b.fold) return [{ key: b.type.key, id: String(b.id), gibt: [], nimmt: [] }];
  return b.fold.buildings.flatMap(({ type, id, recipe }) => {
    const r = RECIPES[recipe];
    return r ? [{ key: BUILDINGS[type]!.key, id: `${b.id}/${id}`, gibt: r.outputs.map(([w]) => w), nimmt: r.inputs.map(([w]) => w) }] : [];
  });
}

/**
 * `verbunden` nennt jede Verbindung als `von>nach` mit Gebäudeschlüsseln. `getrennt` zählt je Art, wie viele verschiedene
 * Häuser auf der Seite „von“ und auf der Seite „nach“ beteiligt sind.
 */
export function verknuepfungen(site: Site): { verbunden: string[]; getrennt: Record<string, [number, number]>; gemischt: boolean } {
  const je = new Map<string, [Set<string>, Set<string>]>();
  const { liste, gemischt } = links(site);
  const merke = (von: Teil, nach: Teil): void => {
    const key = `${von.key}>${nach.key}`;
    let mengen = je.get(key);
    if (!mengen) je.set(key, (mengen = [new Set(), new Set()]));
    mengen[0].add(von.id);
    mengen[1].add(nach.id);
  };
  // Ein gefaltetes Haus zählt in der Anleitung als die Werkstätten, die darin stecken.
  for (const [von, nach, ware] of liste) {
    for (const v of teile(von).filter((t) => !von.fold || t.gibt.includes(ware))) {
      for (const n of teile(nach).filter((t) => !nach.fold || t.nimmt.includes(ware))) merke(v, n);
    }
  }
  for (const b of site.buildings.values()) {
    if (!b.fold) continue;
    const drin = teile(b);
    for (const v of drin) for (const n of drin) if (v !== n && v.gibt.some((ware) => n.nimmt.includes(ware))) merke(v, n);
  }
  const verbunden = [...je.keys()].sort();
  return { gemischt, verbunden, getrennt: Object.fromEntries(verbunden.map((k) => [k, [je.get(k)![0].size, je.get(k)![1].size]])) };
}

export const verbindungen = (site: Site): string[] => verknuepfungen(site).verbunden;
