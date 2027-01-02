/*
 * Die Hand in der Bauansicht: Werkzeug, angefangene Bahn, Geisterbild und Meldung. Ohne DOM und three, damit Finger, Maus,
 * Tastatur und Controller denselben Weg gehen und die Tests auch. Gesten wie auf dem Brett der Tüftelwerkstatt.
 */
import { BUILDING, BUILDINGS, WARE, WARES, foldArea, neighbour, unfoldArea, type Dir, type Plot } from '@brett-und-blatt/fabrik';
import { dragPath, extendPath, planBelt, plotAfter, shortestPath, wayBlocked, beltEdit, type BeltParts, type BeltPlan, type PlanCell } from '@brett-und-blatt/fabrik/plan';
import type { InputSourceMode } from '@brett-und-blatt/ui';
import { HILFE } from './bedienung';
import { inhalt, kopiere, lage, planPreis, type Bauplan, type HelferTeil } from '@brett-und-blatt/fabrik-gelaende/echazwerk/bauplan';
import type { Hand } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { FALT_GRUENDE, STROKES, aenderungFuer, amBock, bretterZahl, leistung, wasEsTut, type Zug } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';

export type Werkzeug =
  /** Ansicht schieben und nachsehen, was steht. */
  | { art: 'schauen' }
  | { art: 'bahn' }
  | { art: 'drehen' }
  | { art: 'abreissen' }
  | { art: 'haus'; type: number; ware: number }
  /** Nur in der Stufe: selbst holen und bringen. */
  | { art: 'tragen' }
  /** Ab Stufe 5: Rahmen ziehen, als Bauplan kopieren und woanders setzen. */
  | { art: 'kopieren' }
  /** Ab Stufe 6: Rahmen um eine Kette ziehen, sie wird ein Haus. Ein gefaltetes Haus antippen, es geht wieder auf. */
  | { art: 'falten' }
  /** Ab Stufe 6: neue schnelle Bahn ziehen oder eine liegende antippen, dann wird sie schnell. */
  | { art: 'schnell' }
  /** Ab Stufe 2: erst das Haus zum Holen antippen, dann das zum Bringen. */
  | { art: 'esel' };

/** Was die Bühne über dem Bau zeichnet. */
export interface Vorschau {
  bahn: readonly PlanCell[];
  /** Gebäude im Geisterbild, auch Weichen, die beim Bahnbau entstehen. */
  haeuser: readonly { type: number; at: number; geht: boolean }[];
  /** Felder des Wegs, die nicht gehen. */
  falsch: readonly number[];
  weg: readonly number[];
  anfang: number | null;
  zeiger: number | null;
  /** Rahmen beim Kopieren oder um den Bauplan, in Feldern. */
  rahmen?: { x: number; y: number; breite: number; hoehe: number };
}

interface Druck {
  bewegt: boolean;
  weg: readonly number[];
  felder: Set<number>;
  /** Beim Ziehen eines Plans: Abstand des Fingers zu dessen Ecke. */
  griff?: [number, number];
}

const NICHTS: Vorschau = { bahn: [], haeuser: [], falsch: [], weg: [], anfang: null, zeiger: null };

export class Bauer {
  werkzeug: Werkzeug = { art: 'schauen' };
  /** Überstrichene Felder einer Bahn, die noch nicht gebaut ist. */
  entwurf: readonly number[] | null = null;
  zeiger: number | null = null;
  vorschau: Vorschau = NICHTS;
  text: string | null = null;
  /** Finger oder Maus zieht gerade. */
  zieht = false;
  /** Am Touchscreen schon einmal mit zwei Fingern dazugekommen; dann braucht es den Hinweis nicht mehr. */
  zweiFinger = false;
  /** Zählt mit, wenn sich etwas Sichtbares ändert. */
  stand = 0;
  private quelle: InputSourceMode = 'pointer';
  private hand: Hand | null = null;
  private plot: Plot | null = null;
  private plan: BeltPlan | null = null;
  private meldung: string | null = null;
  /** Warum das Haus im Geisterbild nicht passt. */
  private hausGrund: string | null = null;
  /** Feld, auf dem eben selbst ein Haus entstanden ist. */
  private fertig: number | null = null;
  private druck: Druck | null = null;
  /** Feld, an dem der Esel holen soll, solange das Ziel noch fehlt. */
  private eselVon: number | null = null;
  private angetrieben: ReadonlySet<number> = new Set();
  private voll: ReadonlySet<number> = new Set();
  /** Der zuletzt kopierte Plan. */
  muster: Bauplan | null = null;
  /** Ecke oben links, solange der Plan als Geisterbild hängt. */
  setzt: { x: number; y: number } | null = null;
  /** Erste Ecke des Rahmens. */
  ecke: number | null = null;
  private rest: readonly HelferTeil[] = [];
  /** Warum der Plan hier nicht passt. */
  private planGrund: string | null = null;
  /** Mitte der Ansicht in Feldern; dort erscheint ein kopierter Plan zuerst. */
  mitte: () => readonly [number, number] = () => [0, 0];
  /** Im Gelände: Die angefangene Bahn soll am Rand des Platzes weiter (`feld` = ihr letztes Feld); `null`, wenn doch nicht. */
  hinaus: (feld: number | null) => void = () => {};
  private readonly hoerer = new Set<() => void>();

  /** `trage`, `weichen` und `esel` brauchen nur die Stufen: dort trägt man selbst, Weichen gibt es erst ab Stufe 2. */
  constructor(
    private readonly baue: (zug: Zug) => void,
    private readonly trage: (feld: number) => void = () => {},
    public weichen = true,
    private readonly esel: (von: number, nach: number) => void = () => {},
  ) {}

  setzeAngetrieben(felder: readonly number[]): void {
    this.angetrieben = new Set(felder);
  }

  /** Gefaltete Häuser, die warten, weil ein Produkt nicht abfließt. */
  setzeVoll(ids: readonly number[]): void {
    this.voll = new Set(ids);
  }

  setzeHand(hand: Hand | null): void {
    if (hand?.ware === this.hand?.ware && hand?.n === this.hand?.n) return;
    this.hand = hand;
    this.neu();
  }

  setzeHelfer(rest: readonly HelferTeil[]): void {
    if (rest.length === this.rest.length && rest.every((t, i) => t.at === this.rest[i]!.at)) return;
    this.rest = rest;
    this.neu();
  }

  abonniere = (h: () => void): (() => void) => {
    this.hoerer.add(h);
    return () => void this.hoerer.delete(h);
  };

  /** Neuer Bau aus dem Arbeitsfaden: Der Entwurf bleibt und wird neu geprüft. */
  setzePlot(plot: Plot): void {
    if (plot === this.plot) return;
    this.plot = plot;
    this.neu();
  }

  /** Womit gerade gespielt wird; danach richten sich die Hilfesätze. */
  setzeQuelle(quelle: InputSourceMode): void {
    if (quelle === this.quelle) return;
    this.quelle = quelle;
    this.neu();
  }

  /** Der eigene Bau auf dem Feld steht. Bleibt der Zeiger dort, meldet er nicht „kein Platz“, als wäre er gescheitert. */
  steht(feld: number): void {
    this.fertig = feld;
    this.neu();
  }

  get ebenGebaut(): boolean {
    return this.fertig !== null && this.fertig === this.zeiger;
  }

  nimm(werkzeug: Werkzeug): void {
    this.werkzeug = werkzeug;
    this.verwirf();
  }

  melde(text: string | null): void {
    this.meldung = text;
    this.neu();
  }

  /** Der angefangene Weg einer Bahn, auch wenn erst sein Anfang gedrückt ist. */
  get weg(): readonly number[] | null {
    return this.ziehtBahn ? this.entwurf ?? this.druck?.weg ?? null : null;
  }

  /** Verwirft alles Angefangene; `true`, wenn es etwas zu verwerfen gab. */
  verwirf(): boolean {
    const offen = this.entwurf !== null || this.druck !== null || this.ecke !== null || this.setzt !== null;
    this.entwurf = null;
    this.ecke = null;
    this.setzt = null;
    this.eselVon = null;
    this.meldung = null;
    this.druck = null;
    this.zieht = false;
    this.hinaus(null);
    this.neu();
    return offen;
  }

  setzeZeiger(feld: number | null): void {
    if (feld === this.zeiger) return;
    this.zeiger = feld;
    // Eine Meldung gilt für das Feld, auf dem sie entstand.
    if (!this.druck && this.entwurf === null) this.meldung = null;
    this.neu();
  }

  /** Zielen ohne Drücken: Eine angefangene Bahn läuft als Vorschau bis dorthin. Ohne Weg bleibt der Entwurf. */
  ziele(feld: number): void {
    // Wird laufend gerufen; den Weg nur suchen, wenn das Ziel das Feld wechselt.
    if (feld === this.zeiger) return;
    const { plot, entwurf } = this;
    if (plot && entwurf && this.ziehtBahn) {
      const weg = shortestPath(plot, entwurf[0]!, feld);
      if (weg) {
        this.entwurf = weg;
        this.meldung = null;
      }
    }
    this.setzeZeiger(feld);
  }

  /** Ein zweiter Finger oder ein Abbruch: Angefangenes fällt weg, ein hängender Bauplan bleibt. */
  brich(): void {
    if (!this.setzt) return void this.verwirf();
    this.druck = null;
    this.zieht = false;
    this.neu();
  }

  merkeZweiFinger(): void {
    if (this.zweiFinger) return;
    this.zweiFinger = true;
    this.neu();
  }

  // ---------------------------------------------------------------- Bauplan

  /** Die Bretter für den hängenden Plan und was davon fehlt. */
  planKosten(): { bretter: number; fehlen: number; geht: boolean } | null {
    const { setzt, muster, plot } = this;
    if (!setzt || !muster || !plot) return null;
    const bretter = plot.spec.charged ? planPreis(muster) : 0;
    return { bretter, fehlen: Math.max(0, bretter - plot.stock[WARE.board]!), geht: this.planGrund === null };
  }

  /** Den letzten Plan noch einmal hängen. */
  nochmal(): void {
    const { muster, plot } = this;
    if (!muster || !plot) return;
    this.verwirf();
    this.werkzeug = { art: 'kopieren' };
    const [mx, my] = this.mitte();
    const [x0, y0] = [Math.round(mx - muster.breite / 2), Math.round(my - muster.hoehe / 2)];
    // Die nächste freie Stelle um die Mitte der Ansicht, sonst die Mitte selbst.
    let ort = { x: x0, y: y0 };
    suche: for (let r = 0; r <= 40; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r) {
          if (lage(plot, muster, x0 + dx, y0 + dy, this.rest).grund) continue;
          ort = { x: x0 + dx, y: y0 + dy };
          break suche;
        }
      }
    }
    this.schiebe(ort.x, ort.y);
  }

  /** Der Knopf „Bauen“. */
  baueBauplan(): void {
    const { setzt, muster, plot } = this;
    if (!setzt || !muster || !plot) return;
    const { grund } = lage(plot, muster, setzt.x, setzt.y, this.rest);
    if (grund) return this.melde(grund);
    this.werkzeug = { art: 'schauen' };
    this.schicke({ art: 'bauplan', plan: muster, x: setzt.x, y: setzt.y });
  }

  /** Faltet, was zwischen den Ecken steht. Ohne Erfolg bleibt das Werkzeug in der Hand. */
  private falteRahmen(a: number, b: number): boolean {
    this.ecke = null;
    return this.versuche({ art: 'falten', a, b });
  }

  private kopiereRahmen(a: number, b: number): boolean {
    const r = kopiere(this.plot!, a, b);
    this.ecke = null;
    if ('grund' in r) {
      this.melde(r.grund);
      return false;
    }
    this.muster = r.plan;
    this.nochmal();
    if (r.halb > 0) this.melde('Was nur halb im Rahmen stand, ist nicht dabei.');
    return true;
  }

  private schiebe(x: number, y: number): boolean {
    const { plot, muster } = this;
    if (!plot || !muster) return false;
    const nx = Math.max(0, Math.min(plot.width - muster.breite, x));
    const ny = Math.max(0, Math.min(plot.height - muster.hoehe, y));
    const neu = this.setzt?.x !== nx || this.setzt.y !== ny;
    this.setzt = { x: nx, y: ny };
    this.zeiger = (ny + (muster.hoehe >> 1)) * plot.width + nx + (muster.breite >> 1);
    this.meldung = null;
    this.neu();
    return neu;
  }

  // ---------------------------------------------------------------- Finger und Maus

  druecke(feld: number): void {
    const { entwurf } = this;
    const weiter = this.ziehtBahn && entwurf && entwurf.length > 1 && entwurf[entwurf.length - 1] === feld;
    this.druck = { bewegt: false, weg: weiter ? entwurf : [feld], felder: new Set([feld]) };
    const { setzt, plot } = this;
    if (setzt && plot) this.druck.griff = [(feld % plot.width) - setzt.x, Math.floor(feld / plot.width) - setzt.y];
  }

  /** `x` und `y` in Feldern mit Nachkommastellen. */
  ziehe(feld: number, x: number, y: number): void {
    const { druck, plot } = this;
    if (!druck || !plot) return;
    if (!druck.bewegt) {
      if (druck.felder.has(feld)) return;
      druck.bewegt = true;
      this.zieht = true;
      this.meldung = null;
    }
    switch (this.werkzeug.art) {
      case 'falten':
      case 'kopieren':
        if (druck.griff) {
          // Wer neben dem Plan zieht, zieht ihn auch: Er behält seinen Abstand zum Finger.
          this.schiebe((feld % plot.width) - druck.griff[0], Math.floor(feld / plot.width) - druck.griff[1]);
          return;
        }
        this.ecke ??= [...druck.felder][0]!;
        this.zeiger = feld;
        break;
      case 'haus':
        if (STROKES.includes(this.werkzeug.type)) {
          // Ein Zug Wellen: jedes überstrichene Feld, ohne Lücken.
          wandere(druck.felder, this.zeiger ?? [...druck.felder][0]!, feld, plot.width);
        }
        this.zeiger = feld;
        break;
      case 'schnell':
      case 'bahn': {
        const weg = dragPath(druck.weg, x, y, plot.width, plot.height);
        if (weg === druck.weg && this.entwurf) return;
        druck.weg = this.entwurf = weg;
        this.zeiger = weg[weg.length - 1]!;
        break;
      }
      case 'abreissen':
        if (druck.felder.has(feld)) return;
        druck.felder.add(feld);
        this.zeiger = feld;
        break;
      default:
        if (feld === this.zeiger) return;
        this.zeiger = feld;
    }
    this.neu();
  }

  lasseLos(feld: number): void {
    const { druck } = this;
    if (!druck) return;
    this.druck = null;
    this.zieht = false;
    if (!druck.bewegt) return void this.tippe(feld);
    if (this.werkzeug.art === 'kopieren') {
      if (this.setzt) return this.neu();
      return void this.kopiereRahmen(this.ecke!, feld);
    }
    if (this.werkzeug.art === 'falten') return void this.falteRahmen(this.ecke!, feld);
    if (this.ziehtBahn) {
      if (druck.weg.length > 1) this.baueWeg(druck.weg);
      else this.verwirf();
    } else if (this.werkzeug.art === 'abreissen') {
      const felder = [...druck.felder].filter((f) => this.belegt(f));
      if (felder.length > 0) this.schicke({ art: 'abreissen', felder });
      else this.neu();
    } else if (this.werkzeug.art === 'haus' && STROKES.includes(this.werkzeug.type)) this.schicke({ art: 'wellen', type: this.werkzeug.type, felder: [...druck.felder] });
    else this.tippe(feld);
  }

  // ---------------------------------------------------------------- Antippen, A und Enter

  /** Tut, was das Werkzeug auf dem Feld tut. `false`, wenn nichts daraus wurde. */
  tippe(feld: number): boolean {
    const { plot, werkzeug } = this;
    if (!plot) return false;
    switch (werkzeug.art) {
      case 'schauen': {
        const b = plot.buildings.get(plot.owner[feld]!);
        const kraft = b && this.angetrieben.has(b.at) ? ' Läuft mit Wasserkraft, doppelt so schnell.' : '';
        const { filter = -1 } = (b ?? {}) as { filter?: number };
        const wartet = b && this.voll.has(b.id) ? ' Es wartet: Etwas Fertiges kann nicht hinaus. Bring alles mit einer Bahn weg.' : '';
        this.melde(b ? `${hausName({ type: b.type.id, ware: filter })}: ${wasEsTut(b.type.id, b.fold)}.${b.fold ? '' : kraft}${wartet}` : amBock(plot.spec, feld) ? 'Der Sägebock: Mit „Tragen“ sägst du hier Bretter.' : null);
        return b !== undefined;
      }
      case 'esel': {
        if (!plot.owner[feld]) {
          this.melde(this.eselVon === null ? 'Tippe auf das Haus, an dem der Esel holen soll.' : 'Tippe auf das Haus, zu dem er bringen soll.');
          return false;
        }
        if (this.eselVon === null) {
          this.eselVon = feld;
          this.melde('Und wohin? Tippe auf eine Werkstatt. Dasselbe Haus noch einmal: Der Esel ruht.');
        } else {
          this.esel(this.eselVon, feld);
          this.verwirf();
        }
        return true;
      }
      case 'tragen': {
        if (!plot.owner[feld] && !this.hand && !amBock(plot.spec, feld)) {
          this.melde('Tippe auf eine Quelle, um etwas zu holen.');
          return false;
        }
        this.meldung = null;
        this.trage(feld);
        return true;
      }
      case 'kopieren': {
        const { muster } = this;
        if (this.setzt) return this.schiebe((feld % plot.width) - (muster!.breite >> 1), Math.floor(feld / plot.width) - (muster!.hoehe >> 1));
        this.zeiger = feld;
        if (this.ecke !== null) return this.kopiereRahmen(this.ecke, feld);
        this.ecke = feld;
        this.melde(null);
        return true;
      }
      case 'falten': {
        if (this.ecke !== null) return this.falteRahmen(this.ecke, feld);
        if (plot.buildings.get(plot.owner[feld]!)?.fold) return this.versuche({ art: 'entfalten', feld });
        this.zeiger = feld;
        this.ecke = feld;
        this.melde(null);
        return true;
      }
      case 'schnell':
        if (!this.entwurf && plot.lanes[feld * 2]) return this.versuche({ art: 'tempo', feld });
        return this.tippeBahn(plot, feld);
      case 'haus':
        return this.versuche({ art: 'haus', type: werkzeug.type, feld, ware: werkzeug.ware });
      case 'abreissen':
        return this.versuche({ art: 'abreissen', felder: [feld] });
      case 'drehen':
        return this.versuche({ art: 'drehen', feld });
      case 'bahn':
        return this.tippeBahn(plot, feld);
    }
  }

  private tippeBahn(plot: Plot, feld: number): boolean {
    const { entwurf } = this;
    if (!entwurf) {
      const grund = this.plane(plot, [feld]).reason;
      if (!grund) this.entwurf = [feld];
      this.melde(grund);
      return !grund;
    }
    const ende = entwurf[entwurf.length - 1]!;
    if (feld === ende || (plot.owner[feld] !== 0 && plot.owner[feld] === plot.owner[ende])) {
      if (entwurf.length > 1) this.baueWeg(entwurf);
      else this.verwirf();
      return entwurf.length > 1;
    }
    const weg = shortestPath(plot, entwurf[0]!, feld);
    if (weg) this.entwurf = weg;
    this.melde(weg ? null : `Da führt kein freier Weg hin. ${wayBlocked(plot, entwurf[0]!, feld)}`);
    return weg !== null;
  }

  /** Mit Tasten oder Steuerkreuz ein Feld weiter; eine angefangene Bahn wächst mit. */
  schritt(dir: Dir): void {
    const { plot, entwurf, setzt } = this;
    if (!plot || this.zeiger === null) return;
    if (setzt) return void this.schiebe(setzt.x + [1, 0, -1, 0][dir]!, setzt.y + [0, 1, 0, -1][dir]!);
    const feld = neighbour(entwurf ? entwurf[entwurf.length - 1]! : this.zeiger, dir, plot.width, plot.height);
    if (feld < 0) {
      if (entwurf) this.hinaus(entwurf[entwurf.length - 1]!);
      return;
    }
    this.hinaus(null);
    if (entwurf) this.entwurf = extendPath(entwurf, feld);
    this.meldung = null;
    this.zeiger = feld;
    this.neu();
  }

  /** Baut den Entwurf, soweit er geht (Knopf „Bauen“). */
  baueEntwurf(): void {
    if (this.plan?.belt) this.schicke(this.bahnZug(this.plan.belt));
  }

  // ---------------------------------------------------------------- Innen

  private get ziehtBahn(): boolean {
    return this.werkzeug.art === 'bahn' || this.werkzeug.art === 'schnell';
  }

  private bahnZug(teile: BeltParts): Zug {
    return { art: 'bahn', teile, ...(this.werkzeug.art === 'schnell' ? { schnell: true as const } : {}) };
  }

  private baueWeg(weg: readonly number[]): void {
    const plan = this.plane(this.plot!, weg);
    if (plan.belt && !plan.reason) return this.schicke(this.bahnZug(plan.belt));
    // Der gültige Teil bleibt als Geisterbild stehen.
    this.entwurf = plan.belt ? weg.slice(0, plan.valid) : null;
    if (this.entwurf) this.zeiger = this.entwurf[this.entwurf.length - 1]!;
    this.melde(plan.reason);
  }

  private versuche(zug: Zug): boolean {
    const { grund } = aenderungFuer(this.plot!, zug);
    if (grund) this.melde(grund);
    else this.schicke(zug);
    return !grund;
  }

  private schicke(zug: Zug): void {
    this.verwirf();
    this.baue(zug);
  }

  private belegt(feld: number): boolean {
    const { owner, lanes } = this.plot!;
    return Boolean(owner[feld] || lanes[feld * 2] || lanes[feld * 2 + 1]);
  }

  private plane(plot: Plot, weg: readonly number[]): BeltPlan {
    return planBelt(plot, {
      allowed: () => this.weichen,
      build: (teile) => {
        const danach = plotAfter(plot, beltEdit(plot, teile));
        return typeof danach === 'string' ? null : danach;
      },
    }, weg);
  }

  private neu(): void {
    const { plot, entwurf, werkzeug, zeiger, druck } = this;
    this.plan = plot && entwurf && entwurf.length > 1 ? this.plane(plot, entwurf) : null;
    this.hausGrund = null;
    if (zeiger !== this.fertig) this.fertig = null;
    if (plot) {
      const teile = this.plan?.belt;
      const haeuser: { type: number; at: number; geht: boolean }[] = (teile?.routers ?? []).map((r) => ({ type: BUILDINGS.findIndex((b) => b.key === r.part), at: r.at, geht: true }));
      if (werkzeug.art === 'haus' && zeiger !== null && !this.ebenGebaut) {
        const { edit, grund } = aenderungFuer(plot, { art: 'haus', type: werkzeug.type, feld: zeiger, ware: werkzeug.ware });
        this.hausGrund = grund;
        haeuser.push({ type: werkzeug.type, at: edit?.addBuildings![0]!.at ?? amRand(plot, werkzeug.type, zeiger), geht: edit !== null });
      }
      this.vorschau = {
        bahn: teile?.cells ?? [],
        haeuser,
        falsch: entwurf && this.plan?.reason ? entwurf.slice(this.plan.valid) : [],
        weg: werkzeug.art === 'abreissen' ? this.umfang(plot, druck?.bewegt ? [...druck.felder] : zeiger !== null ? [zeiger] : []) : [],
        anfang: entwurf?.[0] ?? null,
        zeiger,
      };
      if (werkzeug.art === 'kopieren' || werkzeug.art === 'falten') this.vorschau = this.planVorschau(plot);
    }
    this.text = this.meldung ?? this.hilfe();
    this.stand++;
    for (const h of this.hoerer) h();
  }

  private planVorschau(plot: Plot): Vorschau {
    const { setzt, muster, ecke, zeiger } = this;
    const w = plot.width;
    this.planGrund = null;
    if (setzt && muster) {
      const { grund, haeuser, falsch } = lage(plot, muster, setzt.x, setzt.y, this.rest);
      this.planGrund = grund;
      return {
        ...NICHTS,
        bahn: muster.bahnen.map((s) => ({ at: (setzt.y + s.y) * w + setzt.x + s.x, dir: ((s.wert - 1) & 3) as Dir, ...(s.oben ? { bridge: true as const } : {}) })),
        haeuser: muster.haeuser.map((h, i) => ({ type: h.type, at: (setzt.y + h.y) * w + setzt.x + h.x, geht: haeuser[i]! })),
        falsch,
        rahmen: { ...setzt, breite: muster.breite, hoehe: muster.hoehe },
      };
    }
    const haus = zeiger === null || this.werkzeug.art !== 'falten' ? undefined : plot.buildings.get(plot.owner[zeiger]!);
    if (ecke === null && haus?.fold) {
      // So viel Platz braucht das Innere; was fremd im Weg steht, ist rot.
      const platz = unfoldArea(plot, haus.id);
      if (!platz) return { ...NICHTS, zeiger, falsch: this.umfang(plot, [haus.at]) };
      const felder = Array.from({ length: platz.width * platz.height }, (_, i) => (platz.y + Math.floor(i / platz.width)) * w + platz.x + (i % platz.width));
      const { edit } = aenderungFuer(plot, { art: 'entfalten', feld: zeiger! });
      return { ...NICHTS, zeiger, falsch: edit ? [] : felder.filter((f) => plot.owner[f] && plot.owner[f] !== haus.id), rahmen: { x: platz.x, y: platz.y, breite: platz.width, hoehe: platz.height } };
    }
    if (ecke === null || zeiger === null) return { ...NICHTS, zeiger };
    const [x, y] = [Math.min(ecke % w, zeiger % w), Math.min(Math.floor(ecke / w), Math.floor(zeiger / w))];
    return { ...NICHTS, zeiger, rahmen: { x, y, breite: Math.abs((ecke % w) - (zeiger % w)) + 1, hoehe: Math.abs(Math.floor(ecke / w) - Math.floor(zeiger / w)) + 1 } };
  }

  /** Belegte Felder samt den ganzen Gebäuden, die mit verschwinden. */
  private umfang(plot: Plot, felder: readonly number[]): number[] {
    const alle = new Set<number>();
    for (const f of felder) {
      const b = plot.buildings.get(plot.owner[f]!);
      if (!b) {
        if (this.belegt(f)) alle.add(f);
      } else for (let y = 0; y < b.type.height; y++) for (let x = 0; x < b.type.width; x++) alle.add(b.at + y * plot.width + x);
    }
    return [...alle];
  }

  private hilfe(): string | null {
    const { entwurf, werkzeug: w, zieht } = this;
    const hilfe = HILFE[this.quelle];
    if (entwurf) {
      if (entwurf.length === 1) return hilfe.weiter;
      return this.plan?.reason ?? (zieht ? 'Loslassen baut.' : hilfe.ende);
    }
    switch (w.art) {
      case 'schauen': return null;
      case 'kopieren': {
        const kosten = this.planKosten();
        if (!kosten) return this.ecke === null ? hilfe.rahmen : hilfe.ecke;
        if (this.planGrund) return this.planGrund;
        const fehlt = kosten.fehlen ? ` Es ${kosten.fehlen === 1 ? 'fehlt' : 'fehlen'} ${bretterZahl(kosten.fehlen)}: Den Rest baut der Bauhelfer später.` : '';
        return `Bauplan: ${inhalt(this.muster!)}${kosten.bretter ? `, ${bretterZahl(kosten.bretter)}` : ''}.${fehlt} ${hilfe.plan}`;
      }
      case 'falten': {
        const { plot, ecke, zeiger } = this;
        const haus = plot && zeiger !== null && ecke === null ? plot.buildings.get(plot.owner[zeiger]!) : undefined;
        if (haus?.fold) return `${leistung(haus.fold)}. ${hilfe.entfalten}`;
        if (!plot || ecke === null || zeiger === null || ecke === zeiger) return ecke === null ? hilfe.falten : hilfe.ecke;
        const im = foldArea(plot, ecke, zeiger);
        return typeof im === 'string' ? FALT_GRUENDE[im] : `${im.workshops} Werkstätten im Rahmen. ${zieht ? 'Loslassen faltet sie zu einem Haus.' : hilfe.gegenueber}`;
      }
      case 'schnell': return hilfe.schnell;
      // Wer schon eine Bahn gebaut hat, weiß wie; dann gehört die Zeile wieder der Stufe.
      case 'bahn': return this.plot?.lanes.some((wert) => wert > 0) ? null : hilfe.bahn;
      case 'drehen': return hilfe.drehen;
      case 'abreissen': return hilfe.abreissen;
      case 'esel': return this.eselVon === null ? hilfe.esel : 'Und wohin?';
      case 'tragen': return this.hand ? `Du trägst ${this.hand.n} ${WARES[this.hand.ware]!.name}. Wohin damit?` : hilfe.tragen;
      case 'haus': return this.hausGrund ?? `${hausName(w)}: ${wasEsTut(w.type)}. Wohin damit?`;
    }
  }
}

/** Alle Felder von `von` bis `nach`, erst waagrecht, dann senkrecht. */
function wandere(felder: Set<number>, von: number, nach: number, breite: number): void {
  let [x, y] = [von % breite, Math.floor(von / breite)];
  const [zx, zy] = [nach % breite, Math.floor(nach / breite)];
  while (x !== zx || y !== zy) {
    if (x !== zx) x += Math.sign(zx - x);
    else y += Math.sign(zy - y);
    felder.add(y * breite + x);
  }
}

export const hausName = (w: { type: number; ware: number }): string => BUILDINGS[w.type]!.name + (w.ware >= 0 ? ` für ${WARES[w.ware]!.name}` : '');

/** Rückt ein Gebäude am Rand so weit herein, dass das rote Geisterbild auf der Fläche bleibt. */
function amRand(plot: Plot, type: number, feld: number): number {
  const { width, height } = BUILDINGS[type]!;
  return Math.min(feld % plot.width, plot.width - width) + Math.min(Math.floor(feld / plot.width), plot.height - height) * plot.width;
}
