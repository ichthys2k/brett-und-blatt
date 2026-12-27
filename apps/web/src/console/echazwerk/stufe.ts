/*
 * Erste Spielstufe des Echazwerks (Etappe A4, #2577): tragen, die Mutschelkette bauen, 6 Mutscheln je Minute. Rein, ohne DOM
 * und three: `Stufe` läuft im Arbeitsfaden, `auftrag` sagt der Oberfläche, was als Nächstes dran ist.
 */
import { BUILDING, BUILDINGS, RECIPES, TICKS_PER_MINUTE, WARE, WARES, defaultRecipe, giveToMachine, takeFromMachine, type BuildingKey, type BuildingNode, type Node, type Site } from '@brett-und-blatt/fabrik';
import type { Hand, StufenStand } from './protokoll';

/** So viele Mutscheln je Spielminute sind das Ziel. */
export const ZIEL_RATE = 6;
/** Mehr passt nicht in die Arme. */
export const TRAGEN_MAX = 2;

/** Diese Häuser gibt es in der Stufe. */
export const BAUTEN: readonly number[] = (['field', 'mill', 'kneading-room', 'well', 'oven', 'woodlot', 'target'] as const).map((key) => BUILDING[key]);

interface Gemerkt {
  hand: Hand | null;
  korn: number;
  mehl: number;
  geschafft: boolean;
  /** Ankünfte der letzten Minute als `[Takt, Zahl]`. */
  verlauf: [number, number][];
  /** Bis hierhin gezählte Mutscheln am Ziel. */
  gezaehlt: number;
}

const LEER = (): Gemerkt => ({ hand: null, korn: 0, mehl: 0, geschafft: false, verlauf: [], gezaehlt: 0 });

const zahl = (n: unknown): number => (Number.isInteger(n) && (n as number) >= 0 ? (n as number) : 0);

export class Stufe {
  private g: Gemerkt = LEER();

  static laden(text: string | undefined, site: Site): Stufe {
    const stufe = new Stufe();
    try {
      const g = JSON.parse(text ?? '') as Partial<Gemerkt>;
      const hand = g.hand && WARES[g.hand.ware] && g.hand.n >= 1 && g.hand.n <= TRAGEN_MAX ? g.hand : null;
      const verlauf = (Array.isArray(g.verlauf) ? g.verlauf : []).filter((e) => Array.isArray(e) && zahl(e[0]) <= site.tick);
      stufe.g = { hand, korn: zahl(g.korn), mehl: zahl(g.mehl), geschafft: g.geschafft === true, verlauf, gezaehlt: zahl(g.gezaehlt) };
    } catch {
      stufe.g.gezaehlt = site.delivered[WARE.mutschel]!;
    }
    return stufe;
  }

  sichern(): string {
    return JSON.stringify(this.g);
  }

  private rate(tick: number): number {
    this.g.verlauf = this.g.verlauf.filter(([t]) => t > tick - TICKS_PER_MINUTE);
    return this.g.verlauf.reduce((summe, [, n]) => summe + n, 0);
  }

  /** Zählt neue Mutscheln am Ziel. `true` genau in dem Moment, in dem die Stufe geschafft ist. */
  zaehle(site: Site): boolean {
    const jetzt = site.delivered[WARE.mutschel]!;
    if (jetzt > this.g.gezaehlt) this.g.verlauf.push([site.tick, jetzt - this.g.gezaehlt]);
    this.g.gezaehlt = jetzt;
    if (this.g.geschafft || this.rate(site.tick) < ZIEL_RATE) return false;
    this.g.geschafft = true;
    return true;
  }

  /** Nach dem Nachholen: Was in der Abwesenheit ankam, zählt nicht fürs Ziel. Die Minute beginnt neu. */
  ueberspringe(site: Site): void {
    this.g.verlauf = [];
    this.g.gezaehlt = site.delivered[WARE.mutschel]!;
  }

  get geschafft(): boolean {
    return this.g.geschafft;
  }

  stand(site: Site): StufenStand {
    const { hand, korn, mehl, geschafft } = this.g;
    return { hand: hand && { ...hand }, korn, mehl, geschafft, rate: this.rate(site.tick), verbunden: verbindungen(site) };
  }

  /** Holt, bringt oder legt ab, je nachdem, was auf dem Feld steht. Gibt den Satz für die Anzeige. */
  trage(site: Site, feld: number): string {
    const { g } = this;
    const id = site.owner[feld] ?? 0;
    const b = site.buildings.get(id);
    const name = (ware: number): string => WARES[ware]!.name;
    if (!b) {
      if (!g.hand) return 'Tippe auf eine Quelle, um etwas zu holen.';
      const { ware } = g.hand;
      g.hand = null;
      return `Du legst ${name(ware)} wieder ab.`;
    }
    if (b.type.kind !== 'machine') return 'Ins Ziel kommen Mutscheln nur über eine Bahn.';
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
    const fertig = b.recipe!.outputs[0]![0];
    if (g.hand && g.hand.ware !== fertig) return `Du trägst noch ${name(g.hand.ware)}. Tippe auf freie Wiese, um es abzulegen.`;
    const platz = TRAGEN_MAX - (g.hand?.n ?? 0);
    if (platz <= 0) return `Mehr kannst du nicht tragen. Bring ${name(fertig)} zu einer Werkstatt.`;
    const geholt = takeFromMachine(site, id, platz);
    if (!geholt) return fehlt(b) ?? `Noch kein ${name(fertig)} fertig. Warte kurz.`;
    g.hand = { ware: geholt.ware, n: (g.hand?.n ?? 0) + geholt.n };
    return `Du trägst ${g.hand.n} ${name(geholt.ware)}.`;
  }
}

/** „Mühle: Es fehlt Korn.“, solange eine Werkstatt nicht arbeiten kann. */
function fehlt(b: BuildingNode): string | null {
  if (b.busyUntil >= 0) return null;
  const ohne = b.recipe!.inputs.filter(([, n], i) => b.input[i]! < n).map(([ware]) => WARES[ware]!.name);
  return ohne.length > 0 ? `${b.type.name}: Es fehlt ${ohne.join(' und ')}.` : null;
}

/** Welches Gebäude über Bahnen welches beliefert. */
export function verbindungen(site: Site): string[] {
  const alle = new Set<string>();
  const ist = (node: Node | null): node is BuildingNode => node?.kind === 'building';
  for (const strang of site.strands.values()) {
    if (!ist(strang.from)) continue;
    let ende = strang;
    // Ein langer Weg ist in mehrere Stränge geteilt.
    for (let i = 0; i < site.strands.size && ende.to && !ist(ende.to) && ende.to.outs[0]; i++) ende = ende.to.outs[0];
    if (ist(ende.to)) alle.add(`${strang.from.type.key}>${ende.to.type.key}`);
  }
  return [...alle].sort();
}

export interface Auftrag {
  nummer: number;
  von: number;
  text: string;
  /** Dieses Haus ist als Nächstes zu bauen. */
  bau: number | null;
}

/** Der erste Schritt der Anleitung, der noch offen ist. `gebaut` sind die Gebäudearten auf der Fläche. */
export function auftrag(stand: StufenStand, gebaut: ReadonlySet<number>): Auftrag {
  const hat = (key: BuildingKey): boolean => gebaut.has(BUILDING[key]);
  const bahn = (von: BuildingKey, nach: BuildingKey): boolean => stand.verbunden.includes(`${von}>${nach}`);
  const name = (key: BuildingKey): string => BUILDINGS[BUILDING[key]]!.name;
  const ware = (key: BuildingKey): string => WARES[RECIPES[defaultRecipe(BUILDING[key])]!.outputs[0]![0]]!.name;
  type Schritt = [fertig: boolean, text: string, bau?: BuildingKey];
  const baue = (key: BuildingKey, text: string): Schritt => [hat(key), text, key];
  const verbinde = (von: BuildingKey, nach: BuildingKey, text: string): Schritt => [bahn(von, nach), text];
  const beides = (von: BuildingKey, nach: BuildingKey, warum: string, weg: string): Schritt =>
    hat(von)
      ? [bahn(von, nach), `Nimm „Bahn“ und zieh sie ${weg}.`]
      : [bahn(von, nach), `${warum} Nimm „Häuser“ und baue: ${name(von)}. Danach kommt eine Bahn ${weg}.`, von];
  const schritte: Schritt[] = [
    baue('field', 'Nimm „Häuser“ und baue einen Acker auf die Wiese. Er gibt dir Korn.'),
    baue('mill', 'Baue eine Mühle in die Nähe, mit ein paar Feldern Abstand. Sie macht aus Korn Mehl.'),
    [stand.korn >= 2 || bahn('field', 'mill'), `Trag selbst: Nimm „Tragen“, tippe auf den Acker und dann auf die Mühle. Die Mühle braucht 2 ${ware('field')}.`],
    baue('kneading-room', 'Baue eine Knetstube. Sie macht aus Mehl und Wasser Teig.'),
    [stand.mehl >= 1 || bahn('mill', 'kneading-room'), `Hol das ${ware('mill')} an der Mühle ab und bring es zur Knetstube.`],
    verbinde('field', 'mill', 'Puh, Tragen ist mühsam. Nimm „Bahn“ und zieh sie vom Acker zur Mühle.'),
    verbinde('mill', 'kneading-room', 'Zieh eine Bahn von der Mühle zur Knetstube.'),
    beides('well', 'kneading-room', 'Der Teig braucht Wasser.', 'vom Brunnen zur Knetstube'),
    baue('oven', 'Baue einen Backofen. Er backt aus Teig und Holz Mutscheln.'),
    verbinde('kneading-room', 'oven', 'Zieh eine Bahn von der Knetstube zum Backofen.'),
    beides('woodlot', 'oven', 'Der Ofen braucht Holz.', 'vom Holzplatz zum Backofen'),
    hat('target')
      ? verbinde('oven', 'target', 'Zieh eine Bahn vom Backofen zum Ziel.')
      : [bahn('oven', 'target'), 'Baue das Ziel. Dorthin sollen die Mutscheln.', 'target'],
    [stand.geschafft, `Jetzt läuft die Kette. Warte, bis in einer Minute ${ZIEL_RATE} Mutscheln ankommen.`],
  ];
  const offen = stand.geschafft ? -1 : schritte.findIndex(([fertig]) => !fertig);
  if (offen < 0) return { nummer: schritte.length, von: schritte.length, text: 'Geschafft! Du kannst weiterbauen oder neu anfangen.', bau: null };
  const [, text, bau] = schritte[offen]!;
  return { nummer: offen + 1, von: schritte.length, text, bau: bau && !hat(bau) ? BUILDING[bau] : null };
}
