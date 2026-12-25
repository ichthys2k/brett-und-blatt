import {
  AUSWAHL_KANTE,
  AUSWAHL_KANTE_RAUM,
  BAU_MAX_BLOECKE,
  BLOCK_TABLE,
  BLOCK_WERKBANK,
  BLOCK_BRENNOFEN,
  BLOCK_BACKOFEN,
  VOXEL_BLOCK_DEFS,
  auswahlAnzahl,
  auswahlAus,
  auswahlMasse,
  isContainerBlock,
  kopiere,
  planeEinfuegen,
  planeErsetzen,
  planeFuellen,
  planeHuelle,
  planeLeeren,
  rahmenUm,
  shapeOf,
  spiegele,
  vorlageInWelt,
  type Auswahl,
  type BauLeser,
  type BauOptionen,
  type BauPunkt,
  type BauWert,
  type BauZelle,
  type Vorlage,
} from '@brett-und-blatt/welt3d/light';

/*
 * Bauwerkzeuge im Klötzchenland (Welten-Ausbau 3.E, #1845): Auswahlrahmen aus zwei Ecken, Füllen, Hülle, Leeren,
 * Ersetzen, Kopieren, Einfügen (mit Drehen und Spiegeln), Rückgängig und Wiederholen der eigenen Schritte. Reine Logik
 * ohne three, React und DOM; die Rechnung der Zellen liegt in `@brett-und-blatt/welt3d/light` (`bauwerkzeuge.ts`).
 *
 * Regeln:
 * - Schalter zuerst: seit 19.12.2026 standardmäßig an; aus mit `?bauen=0` oder gespeichert `0` unter `brett-und-blatt:bauwerkzeuge`.
 * - Bau-Rechte in drei Stufen: schauen, bauen (einzelne Blöcke und Vorlagen), großbauen (Bauwerkzeuge). Allein und für die
 *   Raumleitung immer großbauen; Gäste standardmäßig „bauen“, die Raumleitung kann die Werkzeuge freigeben.
 * - Obergrenzen: Rahmen allein 16 × 16 × 16, im Raum (jeder Raum zählt als Kinderraum) 8 × 8 × 8; höchstens 4 096 Blöcke je
 *   Vorgang; das Tempo im Netz begrenzt die Bühne (Stapel zu 64, 120 Blöcke je Sekunde) und der Server.
 * - Kostenfrei wie die Bauvorlagen: nur im Modus „Großbauen“, nichts aus dem Beutel, keine Funde beim Leeren.
 * - Nichts geht verloren: Spieltisch, Türen und Kisten mit Inhalt bleiben stehen; Rückgängig setzt nur zurück, was seither
 *   niemand anderes geändert hat.
 */

export const BAUWERKZEUGE_SWITCH_KEY = 'brett-und-blatt:bauwerkzeuge';

export function bauwerkzeugeEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('bauen');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v !== '0' && v !== 'aus';
}

/** Bau-Rechte der Gäste im Raum. */
export type KloetzchenBuildLevel = 'schauen' | 'bauen' | 'grossbauen';
export const BUILD_LEVELS: readonly KloetzchenBuildLevel[] = ['schauen', 'bauen', 'grossbauen'];
export const BUILD_LEVEL_LABELS: Readonly<Record<KloetzchenBuildLevel, string>> = {
  schauen: 'Gäste: nur schauen',
  bauen: 'Gäste: bauen erlaubt',
  grossbauen: 'Gäste: Bauwerkzeuge erlaubt',
};
export const BUILD_LEVEL_NOTICES: Readonly<Record<KloetzchenBuildLevel, string>> = {
  schauen: 'Nur Tischleitung darf jetzt bauen.',
  bauen: 'Gäste dürfen jetzt mitbauen.',
  grossbauen: 'Gäste dürfen jetzt auch die Bauwerkzeuge benutzen.',
};

/** Stufe aus den beiden Rechten des Dokuments (`guestTools` zählt nur, wenn Gäste überhaupt bauen dürfen). */
export function buildLevelOf(rights: { allowGuestsBuild: boolean; guestTools?: boolean }): KloetzchenBuildLevel {
  if (!rights.allowGuestsBuild) return 'schauen';
  return rights.guestTools ? 'grossbauen' : 'bauen';
}

/** Nächste Stufe beim Umschalten durch die Raumleitung; ohne Bauwerkzeuge (Schalter aus) nur schauen ⇄ bauen. */
export function nextBuildLevel(level: KloetzchenBuildLevel, withTools: boolean): KloetzchenBuildLevel {
  if (!withTools) return level === 'schauen' ? 'bauen' : 'schauen';
  return BUILD_LEVELS[(BUILD_LEVELS.indexOf(level) + 1) % BUILD_LEVELS.length]!;
}

export function rightsOfLevel(level: KloetzchenBuildLevel): { allowGuestsBuild: boolean; guestTools: boolean } {
  return { allowGuestsBuild: level !== 'schauen', guestTools: level === 'grossbauen' };
}

/** Darf `actorId` die Bauwerkzeuge benutzen? Allein (ohne Raumleitung) und als Raumleitung immer. */
export function hasKloetzchenToolPermission(
  rights: { allowGuestsBuild: boolean; guestTools?: boolean },
  actorId: string,
  hostMemberId: string | null,
): boolean {
  if (hostMemberId === null || actorId === hostMemberId) return true;
  return buildLevelOf(rights) === 'grossbauen';
}

/** Größte Kante des Rahmens: im Raum 8, allein 16. */
export function selectionEdgeFor(inRoom: boolean): number {
  return inRoom ? AUSWAHL_KANTE_RAUM : AUSWAHL_KANTE;
}

/** Höchstens so viele Blöcke je Vorgang (Rahmen hoch drei, nie über 4 096). */
export function maxBlocksFor(inRoom: boolean): number {
  return Math.min(BAU_MAX_BLOECKE, selectionEdgeFor(inRoom) ** 3);
}

/**
 * Zellen, die kein Werkzeug anfasst: Spieltisch, Türen (zweiteilig, setzt man einzeln) und Kisten mit Inhalt
 * („Erst ausräumen“). `hasContent` fragt den Kisteninhalt am Ort.
 */
export function bauSchutz(hasContent: (x: number, y: number, z: number) => boolean): NonNullable<BauOptionen['geschuetzt']> {
  return (x, y, z, [block]) => block === BLOCK_TABLE || shapeOf(block) === 'door' || ((isContainerBlock(block) || isStationBlock(block)) && hasContent(x, y, z));
}

/** Ofen oder Werkbank (#1802): mit Aufträgen bzw. Ausbau bleiben sie stehen. */
export const isStationBlock = (block: number): boolean => block === BLOCK_WERKBANK || block === BLOCK_BRENNOFEN || block === BLOCK_BACKOFEN;

/** Blöcke, mit denen ein Werkzeug füllen kann: setzbar, keine Tür, keine Kiste (beides setzt man einzeln). */
export function canFillWith(block: number): boolean {
  const def = VOXEL_BLOCK_DEFS[block];
  return Boolean(def && def.placeable && shapeOf(block) !== 'door' && !isContainerBlock(block) && block !== BLOCK_TABLE);
}

export type BauWerkzeug = 'fuellen' | 'huelle' | 'leeren' | 'ersetzen' | 'kopieren' | 'einfuegen' | 'drehen' | 'spiegeln';

/** Werkzeuge im Rad (höchstens acht, wie `RADIAL_MAX_ITEMS`). */
export const BAU_WERKZEUGE: readonly { id: BauWerkzeug; label: string; note: string }[] = [
  { id: 'fuellen', label: 'Füllen', note: 'Füllt den Rahmen mit dem gewählten Block.' },
  { id: 'huelle', label: 'Hülle', note: 'Baut nur Wände, Boden und Decke.' },
  { id: 'leeren', label: 'Leeren', note: 'Räumt den Rahmen leer.' },
  { id: 'ersetzen', label: 'Ersetzen', note: 'Tauscht die Blockart der ersten Ecke gegen den gewählten Block.' },
  { id: 'kopieren', label: 'Kopieren', note: 'Merkt sich, was im Rahmen steht.' },
  { id: 'einfuegen', label: 'Einfügen', note: 'Setzt die Kopie dort ein, wohin du schaust.' },
  { id: 'drehen', label: 'Kopie drehen', note: 'Dreht die Kopie um eine Vierteldrehung.' },
  { id: 'spiegeln', label: 'Kopie spiegeln', note: 'Spiegelt die Kopie von links nach rechts.' },
];

/** „1 Block“, „5 Blöcke“. */
export const bloeckeText = (n: number): string => (n === 1 ? '1 Block' : `${n} Blöcke`);

const blockName = (block: number): string => VOXEL_BLOCK_DEFS[block]?.name ?? 'Block';

/** Was eine Operation tun würde, bevor man sie ausführt (Vorschau mit Text). */
export interface BauVorhaben {
  werkzeug: BauWerkzeug;
  zellen: BauZelle[];
  text: string;
  /** Rahmen der Vorschau (beim Einfügen der Ort der Kopie). */
  rahmen: Auswahl;
}

export type BauPlan = { ok: true; vorhaben: BauVorhaben } | { ok: false; reason: string };

export interface BauKontext {
  read: BauLeser;
  /** Gewählter Block (Leiste) und sein Zustand beim Setzen. */
  block: number;
  meta: number;
  inRoom: boolean;
  schutz: NonNullable<BauOptionen['geschuetzt']>;
  /** Ziel zum Einfügen (Zelle vor dem anvisierten Block); fehlt = kein Ziel. */
  ziel?: BauPunkt | null;
}

/**
 * Zustand der Bauwerkzeuge eines Spielers: Ecken, gewähltes Werkzeug, Kopie (lokal, im Format `Vorlage`), Drehung und
 * das wartende Vorhaben (Vorschau). Der Verlauf (`BauVerlauf`) liegt daneben, weil die Bühne ihn füllt.
 */
export class BauSitzung {
  ecke1: BauPunkt | null = null;
  ecke2: BauPunkt | null = null;
  /** Blockart der ersten Ecke (für „Ersetzen“). */
  eckBlock = 0;
  werkzeug: BauWerkzeug = 'fuellen';
  ablage: Vorlage | null = null;
  viertel = 0;
  vorhaben: BauVorhaben | null = null;

  /** Setzt die nächste Ecke (erst 1, dann 2, danach wieder neu 1); Rückgabe ist die Meldung. */
  setzeEcke(p: BauPunkt, block: number, inRoom: boolean): string {
    this.vorhaben = null;
    if (!this.ecke1 || this.ecke2) {
      this.ecke1 = p;
      this.ecke2 = null;
      this.eckBlock = block;
      return 'Ecke 1 gesetzt. Jetzt die gegenüberliegende Ecke setzen.';
    }
    const { auswahl, begrenzt } = auswahlAus(this.ecke1, p, selectionEdgeFor(inRoom));
    // Die zweite Ecke ist die von Ecke 1 abgewandte Ecke des (ggf. verkleinerten) Rahmens.
    this.ecke2 = [
      auswahl.min[0] === this.ecke1[0] ? auswahl.max[0] : auswahl.min[0],
      auswahl.min[1] === this.ecke1[1] ? auswahl.max[1] : auswahl.min[1],
      auswahl.min[2] === this.ecke1[2] ? auswahl.max[2] : auswahl.min[2],
    ];
    const [w, h, d] = auswahlMasse(auswahl);
    const kante = selectionEdgeFor(inRoom);
    return begrenzt ? `Rahmen ${w} × ${h} × ${d} (höchstens ${kante} je Seite).` : `Rahmen ${w} × ${h} × ${d} gewählt.`;
  }

  /** Aktueller Rahmen (beide Ecken gesetzt) oder `null`. */
  auswahl(inRoom: boolean): Auswahl | null {
    if (!this.ecke1 || !this.ecke2) return null;
    return auswahlAus(this.ecke1, this.ecke2, selectionEdgeFor(inRoom)).auswahl;
  }

  /** Rahmen für die Anzeige: Vorschau, sonst Auswahl, sonst die erste Ecke allein. */
  anzeige(inRoom: boolean): Auswahl | null {
    if (this.vorhaben) return this.vorhaben.rahmen;
    const s = this.auswahl(inRoom);
    if (s) return s;
    return this.ecke1 ? { min: this.ecke1, max: this.ecke1 } : null;
  }

  aufheben(): void {
    this.ecke1 = null;
    this.ecke2 = null;
    this.vorhaben = null;
  }

  /** Kopie drehen bzw. spiegeln (wirkt sofort, nichts in der Welt). */
  dreheAblage(): string {
    if (!this.ablage) return 'Erst etwas kopieren.';
    this.viertel = (this.viertel + 1) % 4;
    this.vorhaben = null;
    return `Kopie gedreht: ${this.viertel * 90}°.`;
  }

  spiegeleAblage(): string {
    if (!this.ablage) return 'Erst etwas kopieren.';
    // Spiegeln quer zur aktuellen Drehung, damit es für das Kind immer „links ↔ rechts“ ist.
    this.ablage = spiegele(this.ablage, this.viertel % 2 === 0 ? 'x' : 'z');
    this.vorhaben = null;
    return 'Kopie gespiegelt.';
  }

  /**
   * Plant das gewählte Werkzeug (Vorschau). Kopieren wirkt sofort (nur die Zwischenablage, nichts in der Welt) und
   * liefert dann `vorhaben` mit leerer Zellliste.
   */
  plane(ctx: BauKontext): BauPlan {
    const max = maxBlocksFor(ctx.inRoom);
    const opts: BauOptionen = { geschuetzt: ctx.schutz };
    if (this.werkzeug === 'drehen' || this.werkzeug === 'spiegeln') {
      return { ok: false, reason: 'Drehen und Spiegeln wirken sofort auf die Kopie.' };
    }
    if (this.werkzeug === 'einfuegen') {
      if (!this.ablage) return { ok: false, reason: 'Erst etwas kopieren.' };
      if (!ctx.ziel) return { ok: false, reason: 'Schau auf die Stelle, an die die Kopie soll.' };
      const bloecke = vorlageInWelt(this.ablage, this.viertel, ctx.ziel[0], ctx.ziel[1], ctx.ziel[2]);
      if (bloecke.length > max) return { ok: false, reason: `Zu groß: höchstens ${max} Blöcke auf einmal.` };
      const rahmen = rahmenUm(bloecke)!;
      const zellen = planeEinfuegen(bloecke, ctx.read, opts);
      if (zellen.length === 0) return { ok: false, reason: 'Hier steht die Kopie schon.' };
      return this.merke({ werkzeug: 'einfuegen', zellen, rahmen, text: `Fügt die Kopie ein: ${bloeckeText(zellen.length)}.` });
    }
    const s = this.auswahl(ctx.inRoom);
    if (!s) return { ok: false, reason: this.ecke1 ? 'Jetzt die zweite Ecke setzen.' : 'Erst zwei Ecken setzen.' };
    if (auswahlAnzahl(s) > max) return { ok: false, reason: `Zu groß: höchstens ${max} Blöcke auf einmal.` };
    if (this.werkzeug === 'kopieren') {
      const kopie = kopiere(s, ctx.read, { auslassen: ([block]: BauWert) => block === BLOCK_TABLE });
      if (!kopie) return { ok: false, reason: 'Im Rahmen steht nichts zum Kopieren.' };
      this.ablage = kopie;
      this.viertel = 0;
      this.vorhaben = null;
      return { ok: true, vorhaben: { werkzeug: 'kopieren', zellen: [], rahmen: s, text: `Kopiert: ${bloeckeText(kopie.bloecke.length)}.` } };
    }
    if (this.werkzeug === 'leeren') {
      const zellen = planeLeeren(s, ctx.read, opts);
      if (zellen.length === 0) return { ok: false, reason: 'Der Rahmen ist schon leer.' };
      return this.merke({ werkzeug: 'leeren', zellen, rahmen: s, text: `Räumt ${bloeckeText(zellen.length)} weg.` });
    }
    if (!canFillWith(ctx.block)) return { ok: false, reason: 'Mit diesem Block geht das nicht – Türen und Kisten setzt du einzeln.' };
    const name = blockName(ctx.block);
    if (this.werkzeug === 'ersetzen') {
      if (this.eckBlock === 0) return { ok: false, reason: 'Ersetzen braucht einen Block an der ersten Ecke.' };
      if (this.eckBlock === ctx.block) return { ok: false, reason: `Im Rahmen ist schon alles aus ${name}.` };
      const zellen = planeErsetzen(s, this.eckBlock, ctx.block, ctx.meta, ctx.read, opts);
      if (zellen.length === 0) return { ok: false, reason: `Im Rahmen ist kein ${blockName(this.eckBlock)}.` };
      return this.merke({ werkzeug: 'ersetzen', zellen, rahmen: s, text: `Ersetzt ${zellen.length} × ${blockName(this.eckBlock)} durch ${name}.` });
    }
    const zellen = this.werkzeug === 'huelle' ? planeHuelle(s, ctx.block, ctx.meta, ctx.read, opts) : planeFuellen(s, ctx.block, ctx.meta, ctx.read, opts);
    if (zellen.length === 0) return { ok: false, reason: `Hier ist schon alles aus ${name}.` };
    const text = this.werkzeug === 'huelle' ? `Baut eine Hülle aus ${name}: ${bloeckeText(zellen.length)}.` : `Füllt ${bloeckeText(zellen.length)} mit ${name}.`;
    return this.merke({ werkzeug: this.werkzeug, zellen, rahmen: s, text });
  }

  private merke(v: BauVorhaben): BauPlan {
    this.vorhaben = v;
    return { ok: true, vorhaben: v };
  }
}
