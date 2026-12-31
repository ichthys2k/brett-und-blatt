/*
 * Fuhren (#2577, Plan `docs/plaene/fabrik/traeger-anlieferung.md`, P1): Träger und Lasttiere holen Waren und Erde und bringen sie
 * dorthin, wo sie gebraucht werden. Orte sind Rasterpunkte der Welt wie in `TerrainOrder`, keine Bauplätze.
 *
 * Nur ganze Zahlen und feste Reihenfolgen, keine Uhr, kein Zufall: Jedes Gerät verteilt gleich, egal in wie großen Schritten es
 * rechnet. Quelle + unterwegs + Ziel bleibt immer gleich viel. `Fuhrwerk` ist reines JSON. Rein, ohne `Hill`, React, three und DOM.
 */
import { TICKS_PER_SECOND, VEHICLE_LOADS, WARE, WARES, type Tick, type WareId, type WareKey } from '@brett-und-blatt/fabrik';
import { CELL_M, TILE_CELLS, UNITS_PER_WARE, isMaterial, type MaterialId, type TerrainOrder } from '@brett-und-blatt/gelaende';

/** Rasterpunkt der Welt (2 m). */
export interface Ort {
  readonly i: number;
  readonly j: number;
}

/** Mengen sind immer Einheiten, 25 = 1 Ware. Von einer Ware gibt es nur ganze, Erde hat keine Ware und geht als Stoff. */
export type Last = { readonly ware: WareId } | { readonly material: MaterialId };

export interface Stufe {
  name: string;
  /** Waren je Fuhre. */
  ladung: number;
  /** Takte je Rasterschritt. Straßen kennt der Zuteiler noch nicht, er rechnet überall mit der Wiese. */
  wiese: number;
  weg: number;
  /** Takte zum Be- und Entladen, zählen zur Fahrt mit Last. */
  laden: number;
  /** Was das Aufwerten auf diese Stufe kostet, in ganzen Waren. */
  preis?: Waren;
}

const handling = (key: string): number => VEHICLE_LOADS.find((v) => v.key === key)!.handling;

/**
 * Startwerte. Die Nummern stehen im Spielstand: nie umsortieren. 2, 5, 7, 8, 9 und 10 sind freigehalten. Eine neue Nummer braucht eine
 * neue Fassung (`FORMAT` im Rechenkern), sonst verwirft eine ältere App alle Fuhren (`readFuhrwerk`).
 */
export const STUFEN = {
  1: { name: 'Träger', ladung: 5, wiese: 12, weg: 12, laden: handling('porter') },
  3: { name: 'Esel', ladung: 10, wiese: 12, weg: 8, laden: handling('donkey') },
  4: { name: 'Esel mit Anhänger', ladung: 20, wiese: 16, weg: 8, laden: 100, preis: { board: 20, 'wooden-gear': 4 } },
  6: { name: 'Ochsenkarren', ladung: 40, wiese: 24, weg: 16, laden: handling('ox-cart'), preis: { ashlar: 20, 'wooden-gear': 8 } },
} as const satisfies Record<number, Stufe>;
export type StufeNr = keyof typeof STUFEN;

/** Lasttiere vom ersten bis zum stärksten; aufgewertet wird immer um einen Schritt. Träger bleiben Träger. */
export const LASTTIERE: readonly StufeNr[] = [3, 4, 6];
export const istLasttier = ({ stufe }: Pick<Arbeiter, 'stufe'>): boolean => LASTTIERE.includes(stufe);
/** Worauf sich ein Lasttier als Nächstes aufwerten lässt; `null` beim stärksten und bei Trägern. */
export const naechsteStufe = (stufe: StufeNr): StufeNr | null => (LASTTIERE.includes(stufe) ? LASTTIERE[LASTTIERE.indexOf(stufe) + 1] ?? null : null);

/** So weit vom eigenen Standplatz nimmt ein Arbeiter Aufträge an (Rasterschritte, 128 m). */
export const REICHWEITE = 128 / CELL_M;
/** So lange dauert ein Stich oder eine Schüttung (Takte, Startwert). */
export const ARBEIT_TAKTE = 40;

export interface Tragen {
  id: number;
  art: 'tragen';
  /** `null`: aus der ersten Quelle, die etwas hat (`Quellen.orte`). */
  von: Ort | null;
  nach: Ort;
  last: Last;
  menge: number;
  /** Davon schon angekommen. */
  da: number;
  /** 2 = zuerst. */
  prio: TerrainOrder['prio'];
  /** Gehört zu dieser Bestellung: Das Gelieferte bleibt hier, bis sie zurückgezogen wird. 0 = zu keiner. */
  bestellung: number;
}
/** Ein Eintrag aus `openWork`: Jemand geht hin, verweilt und führt ihn aus. */
export interface Arbeiten {
  id: number;
  art: 'arbeiten';
  nach: Ort;
  prio: TerrainOrder['prio'];
}
export type Auftrag = Tragen | Arbeiten;

export interface Fuhre {
  auftrag: number;
  /** `holen`: leer zur Quelle, `bringen`: mit der Last zum Ziel, `arbeiten`: zum Arbeitsort samt Verweilen. */
  phase: 'holen' | 'bringen' | 'arbeiten';
  /** Quelle; beim Arbeiten der Ort, an dem es losging. */
  von: Ort;
  /** Wohin es in dieser Phase geht. */
  zu: Ort;
  /** Beim Holen vorgemerkt, beim Bringen wirklich dabei, beim Arbeiten 0. */
  menge: number;
  ab: Tick;
  an: Tick;
}

export interface Arbeiter {
  id: number;
  stufe: StufeNr;
  /** Standplatz, um den herum er arbeitet. */
  heim: Ort;
  /** Wo er steht oder zuletzt losging. */
  ort: Ort;
  fuhre: Fuhre | null;
}

export interface Fuhrwerk {
  /** Bis hierher ist gerechnet. */
  tick: Tick;
  /** Nächste freie Nummer für Aufträge, Bestellungen und Arbeiter. */
  naechste: number;
  auftraege: Auftrag[];
  arbeiter: Arbeiter[];
}

/** Woher geholt wird. An einem Rasterpunkt liegt höchstens eine Quelle. */
export interface Quellen {
  /** Woraus dieser Auftrag holen darf, in der Reihenfolge, in der geleert wird. Wie weit weg das sein darf, bestimmt der Aufrufer. */
  orte(auftrag: Tragen): readonly Ort[];
  /** Was dort für diesen Auftrag liegt. */
  vorrat(ort: Ort, last: Last, auftrag: Tragen): number;
  /** Nimmt genau so viel weg; nie mehr als `vorrat`. */
  nimm(ort: Ort, last: Last, menge: number, auftrag: Tragen): void;
  /** Ein abgebrochener Auftrag bringt zurück, was unterwegs ist. Muss alles annehmen, auch wenn dort nichts mehr steht. */
  gib(ort: Ort, last: Last, menge: number): void;
  /** Aus wessen Anteil dieser Auftrag holt; ohne Angabe teilen sich alle denselben Vorrat. */
  wem?(auftrag: Tragen): string;
}

/** Wohin es geht, wenn der Auftrag zu keiner Bestellung gehört. */
export interface Ziele {
  /** Muss alles annehmen. */
  gib(auftrag: Tragen, menge: number): void;
  /** Das Verweilen ist um: Stich oder Schüttung ausführen. Der Auftrag ist damit erledigt. */
  arbeite(auftrag: Arbeiten): void;
}

export const neuesFuhrwerk = (tick: Tick): Fuhrwerk => ({ tick, naechste: 1, auftraege: [], arbeiter: [] });

/** Weg in Rasterschritten, schräg zählt anderthalb. */
export function wegLaenge(a: Ort, b: Ort): number {
  const [di, dj] = [Math.abs(a.i - b.i), Math.abs(a.j - b.j)];
  return Math.max(di, dj) + Math.floor(Math.min(di, dj) / 2);
}

/** Nimmt ein Arbeiter mit diesem Standplatz dort Aufträge an? Gemessen wie beim Bezahlen (`around` in `shared/cost.ts`): der größere Abstand der Kachelecken. */
export function erreicht(heim: Ort, ziel: Ort): boolean {
  const kacheln = (a: number, b: number): number => Math.abs(Math.floor(a / TILE_CELLS) - Math.floor(b / TILE_CELLS));
  return Math.max(kacheln(heim.i, ziel.i), kacheln(heim.j, ziel.j)) * TILE_CELLS <= REICHWEITE;
}

/** Rasterpunkt, an dem er gerade ist. */
export function standort({ ort, fuhre }: Arbeiter, tick: Tick): Ort {
  if (!fuhre || fuhre.an <= fuhre.ab) return ort;
  const [done, all] = [Math.min(Math.max(tick - fuhre.ab, 0), fuhre.an - fuhre.ab), fuhre.an - fuhre.ab];
  const zwischen = (a: number, b: number): number => a + Math.trunc(((b - a) * done) / all);
  return { i: zwischen(ort.i, fuhre.zu.i), j: zwischen(ort.j, fuhre.zu.j) };
}

// ---------------------------------------------------------------- Aufträge

const istOrt = ({ i, j }: Ort): boolean => Number.isInteger(i) && Number.isInteger(j);
const istMenge = (last: Last, menge: number): boolean => Number.isInteger(menge) && menge > 0
  && ('ware' in last ? WARES[last.ware] !== undefined && menge % UNITS_PER_WARE === 0 : isMaterial(last.material));

export function stelleEin(werk: Fuhrwerk, stufe: StufeNr, heim: Ort): number {
  if (!istOrt(heim)) throw new Error('Ungültiger Standplatz');
  const id = werk.naechste++;
  werk.arbeiter.push({ id, stufe, heim, ort: heim, fuhre: null });
  return id;
}

/** Eine einzelne Last von hier nach dort. */
export function trage(werk: Fuhrwerk, von: Ort | null, nach: Ort, last: Last, menge: number, prio: Tragen['prio'] = 1): number {
  if ((von && !istOrt(von)) || !istOrt(nach) || !istMenge(last, menge)) throw new Error('Ungültige Fuhre');
  const id = werk.naechste++;
  werk.auftraege.push({ id, art: 'tragen', von, nach, last, menge, da: 0, prio, bestellung: 0 });
  return id;
}

export function arbeiteAn(werk: Fuhrwerk, nach: Ort, prio: Arbeiten['prio'] = 1): number {
  if (!istOrt(nach)) throw new Error('Ungültiger Arbeitsort');
  const id = werk.naechste++;
  werk.auftraege.push({ id, art: 'arbeiten', nach, prio });
  return id;
}

/** Lässt alle frei, die an diesen Aufträgen sind, und meldet, was sie dabeihatten. */
function lassFrei(werk: Fuhrwerk, betrifft: (auftrag: number) => boolean, dabei: (fuhre: Fuhre) => void): void {
  for (const a of werk.arbeiter) {
    const { fuhre } = a;
    if (!fuhre || !betrifft(fuhre.auftrag)) continue;
    if (fuhre.phase === 'bringen') dabei(fuhre);
    a.ort = standort(a, werk.tick);
    a.fuhre = null;
  }
}

/**
 * Bricht einen einzelnen Auftrag ab: Was unterwegs ist, liegt wieder an seiner Quelle; was schon ankam, bleibt am Ziel. `false`, wenn
 * es ihn nicht (mehr) gibt oder er zu einer Bestellung gehört (`ziehZurueck`).
 */
export function brichAb(werk: Fuhrwerk, id: number, quellen: Quellen): boolean {
  const auftrag = werk.auftraege.find((a) => a.id === id);
  if (!auftrag || (auftrag.art === 'tragen' && auftrag.bestellung !== 0)) return false;
  lassFrei(werk, (n) => n === id, ({ von, menge }) => {
    if (auftrag.art === 'tragen') quellen.gib(von, auftrag.last, menge);
  });
  werk.auftraege = werk.auftraege.filter((a) => a !== auftrag);
  return true;
}

// ---------------------------------------------------------------- Bestellungen

export type Waren = Partial<Record<WareKey, number>>;

const teile = (werk: Fuhrwerk, id: number): (Tragen & { last: { ware: WareId } })[] =>
  werk.auftraege.filter((a): a is Tragen & { last: { ware: WareId } } => a.art === 'tragen' && id !== 0 && a.bestellung === id);

/** Fordert Waren an einen Ort an (Baustelle, Bahn, Großprojekt). Mengen in ganzen Waren. */
export function bestelle(werk: Fuhrwerk, ziel: Ort, waren: Waren, prio: Tragen['prio'] = 1): number {
  // Nach Warennummer, damit die Reihenfolge der Schlüssel nichts ändert.
  const liste = (Object.entries(waren) as [WareKey, number][])
    .map(([key, n]) => ({ last: { ware: WARE[key] }, menge: n * UNITS_PER_WARE }))
    .filter(({ menge }) => menge !== 0)
    .sort((a, b) => a.last.ware - b.last.ware);
  if (!istOrt(ziel) || liste.length === 0 || !liste.every(({ last, menge }) => istMenge(last, menge))) throw new Error('Ungültige Bestellung');
  const bestellung = werk.naechste++;
  for (const { last, menge } of liste) {
    werk.auftraege.push({ id: werk.naechste++, art: 'tragen', von: null, nach: ziel, last, menge, da: 0, prio, bestellung });
  }
  return bestellung;
}

/** Legt gleich nach dem Bestellen hin, was `nimm` hergibt; nur der Rest wird gebracht. */
export function legeHin(werk: Fuhrwerk, id: number, nimm: (key: WareKey, n: number) => number): void {
  for (const teil of teile(werk, id)) teil.da += nimm(WARES[teil.last.ware]!.key, (teil.menge - teil.da) / UNITS_PER_WARE) * UNITS_PER_WARE;
}

/** Was von der Bestellung schon da ist, in ganzen Waren; leer, wenn es sie nicht gibt. */
export const geliefert = (werk: Fuhrwerk, id: number): Waren =>
  Object.fromEntries(teile(werk, id).map(({ last, da }) => [WARES[last.ware]!.key, da / UNITS_PER_WARE]));

/** Was die Bestellung insgesamt bringen soll, in ganzen Waren. */
export const bestellt = (werk: Fuhrwerk, id: number): Waren =>
  Object.fromEntries(teile(werk, id).map(({ last, menge }) => [WARES[last.ware]!.key, menge / UNITS_PER_WARE]));

/**
 * Löst die Bestellung auf und gibt heraus, was geliefert oder unterwegs ist, in ganzen Waren. Wer abbricht, legt es ins Baulager; wer
 * fertig ist (alles geliefert), verbaut es.
 */
export function ziehZurueck(werk: Fuhrwerk, id: number): Waren {
  const alle = new Map(teile(werk, id).map((t) => [t.id, t]));
  const menge = new Map([...alle.values()].map((t) => [t.id, t.da]));
  lassFrei(werk, (n) => alle.has(n), (fuhre) => menge.set(fuhre.auftrag, menge.get(fuhre.auftrag)! + fuhre.menge));
  werk.auftraege = werk.auftraege.filter((a) => !alle.has(a.id));
  return Object.fromEntries([...alle.values()].map((t) => [WARES[t.last.ware]!.key, menge.get(t.id)! / UNITS_PER_WARE]));
}

/** Die Bestellung kommt vor den anderen dran. Wer schon unterwegs ist, bringt erst zu Ende. */
export function zuerst(werk: Fuhrwerk, id: number): void {
  for (const teil of teile(werk, id)) teil.prio = 2;
}

// ---------------------------------------------------------------- Zuteiler

/**
 * Rechnet bis `tick`. Angekommen und verteilt wird zu jeder vollen Sekunde. Ändern sich Quellen, Aufträge oder Arbeiter, muss vorher
 * bis zu diesem Takt gerechnet sein; laufen die Quellen von selbst weiter, ruft man es jede volle Sekunde auf.
 */
export function verteile(werk: Fuhrwerk, tick: Tick, quellen: Quellen, ziele: Ziele): void {
  if (tick <= werk.tick) return;
  for (let t = (Math.floor(werk.tick / TICKS_PER_SECOND) + 1) * TICKS_PER_SECOND; t <= tick && werk.auftraege.length > 0; t += TICKS_PER_SECOND) {
    werk.tick = t;
    komme(werk, quellen, ziele);
    schicke(werk, quellen);
  }
  werk.tick = tick;
}

/** Erst der höchste Vorrang, dann die kleinste Nummer. */
const nachVorrang = (a: Auftrag, b: Auftrag): number => b.prio - a.prio || a.id - b.id;

/**
 * Nach einer langen Pause: Jede Bestellung, für die alles da ist, ist sofort vollständig geliefert, ohne Wege. Reicht es nicht für die
 * ganze, bleibt sie, wie sie ist, und die nächste kommt dran.
 */
export function bringeOhneWege(werk: Fuhrwerk, quellen: Quellen): void {
  const reihe = new Set([...werk.auftraege].sort(nachVorrang).flatMap((o) => (o.art === 'tragen' && o.bestellung !== 0 ? [o.bestellung] : [])));
  for (const id of reihe) {
    const alle = teile(werk, id);
    const griffe: [ort: Ort, last: Last, menge: number, auftrag: Tragen][] = [];
    const reicht = alle.every((t) => {
      let fehlt = t.menge - t.da;
      for (const { fuhre } of werk.arbeiter) if (fuhre?.auftrag === t.id && fuhre.phase === 'bringen') fehlt -= fuhre.menge;
      for (const ort of quellen.orte(t)) {
        const menge = Math.min(fehlt, inGanzen(t.last, Math.max(0, quellen.vorrat(ort, t.last, t))));
        if (menge > 0) griffe.push([ort, t.last, menge, t]);
        fehlt -= menge;
      }
      return fehlt === 0;
    });
    if (!reicht) continue;
    for (const griff of griffe) quellen.nimm(...griff);
    lassFrei(werk, (n) => alle.some((t) => t.id === n), () => {});
    for (const t of alle) t.da = t.menge;
  }
}

const inGanzen = (last: Last, menge: number): number => ('ware' in last ? menge - (menge % UNITS_PER_WARE) : menge);

/** Wer am Ende seines Wegs ist, lädt auf, lädt ab oder führt seine Arbeit aus. */
function komme(werk: Fuhrwerk, quellen: Quellen, ziele: Ziele): void {
  for (const a of werk.arbeiter) {
    const { fuhre } = a;
    if (!fuhre || fuhre.an > werk.tick) continue;
    const auftrag = werk.auftraege.find((o) => o.id === fuhre.auftrag)!;
    a.ort = fuhre.zu;
    a.fuhre = null;
    if (auftrag.art === 'arbeiten') {
      werk.auftraege = werk.auftraege.filter((o) => o !== auftrag);
      ziele.arbeite(auftrag);
    } else if (fuhre.phase === 'holen') {
      // Inzwischen kann eine Linie oder ein Bau dort etwas genommen haben.
      const menge = Math.min(fuhre.menge, inGanzen(auftrag.last, Math.max(0, quellen.vorrat(fuhre.von, auftrag.last, auftrag))));
      if (menge === 0) continue;
      quellen.nimm(fuhre.von, auftrag.last, menge, auftrag);
      a.fuhre = { ...fuhre, phase: 'bringen', zu: auftrag.nach, menge, ab: werk.tick, an: werk.tick + dauer(a, auftrag.nach) + STUFEN[a.stufe].laden };
    } else {
      auftrag.da += fuhre.menge;
      if (auftrag.bestellung !== 0) continue;
      if (auftrag.da === auftrag.menge) werk.auftraege = werk.auftraege.filter((o) => o !== auftrag);
      ziele.gib(auftrag, fuhre.menge);
    }
  }
}

const dauer = (a: Arbeiter, zu: Ort): Tick => wegLaenge(a.ort, zu) * STUFEN[a.stufe].wiese;

const stelle = ({ i, j }: Ort, last: Last, wem: string): string => `${i},${j},${'ware' in last ? `w${last.ware}` : `m${last.material}`},${wem}`;

/** Freie Arbeiter nehmen der Nummer nach den offenen Auftrag mit dem höchsten Vorrang, dann der kleinsten Nummer. */
function schicke(werk: Fuhrwerk, quellen: Quellen): void {
  const freie = werk.arbeiter.filter((a) => !a.fuhre).sort((a, b) => a.id - b.id);
  if (freie.length === 0) return;
  const auftraege = new Map(werk.auftraege.map((o) => [o.id, o]));
  /** Je Auftrag, was schon jemand übernommen hat, und je Quelle, was dort jemand abholen will. */
  const vergeben = new Map<number, number>();
  const vorgemerkt = new Map<string, number>();
  const wem = (o: Tragen): string => quellen.wem?.(o) ?? '';
  const merke = (o: Auftrag, { phase, von, menge }: Fuhre): void => {
    vergeben.set(o.id, (vergeben.get(o.id) ?? 0) + menge);
    if (o.art !== 'tragen' || phase !== 'holen') return;
    const dort = stelle(von, o.last, wem(o));
    vorgemerkt.set(dort, (vorgemerkt.get(dort) ?? 0) + menge);
  };
  for (const { fuhre } of werk.arbeiter) if (fuhre) merke(auftraege.get(fuhre.auftrag)!, fuhre);

  const reihe = werk.auftraege.filter((o) => (o.art === 'tragen' ? o.da < o.menge : true)).sort(nachVorrang);
  const fuhreFuer = (a: Arbeiter, o: Auftrag): Fuhre | null => {
    if (!erreicht(a.heim, o.nach)) return null;
    const ab = werk.tick;
    if (o.art === 'arbeiten') {
      return vergeben.has(o.id) ? null : { auftrag: o.id, phase: 'arbeiten', von: a.ort, zu: o.nach, menge: 0, ab, an: ab + dauer(a, o.nach) + ARBEIT_TAKTE };
    }
    const rest = Math.min(o.menge - o.da - (vergeben.get(o.id) ?? 0), STUFEN[a.stufe].ladung * UNITS_PER_WARE);
    if (rest <= 0) return null;
    for (const von of o.von ? [o.von] : quellen.orte(o)) {
      const menge = Math.min(rest, inGanzen(o.last, Math.max(0, quellen.vorrat(von, o.last, o) - (vorgemerkt.get(stelle(von, o.last, wem(o))) ?? 0))));
      if (menge > 0) return { auftrag: o.id, phase: 'holen', von, zu: von, menge, ab, an: ab + dauer(a, von) };
    }
    return null;
  };
  for (const a of freie) for (const o of reihe) {
    const fuhre = fuhreFuer(a, o);
    if (!fuhre) continue;
    a.fuhre = fuhre;
    merke(o, fuhre);
    break;
  }
}

// ---------------------------------------------------------------- Speichern

const istZahl = (v: number): boolean => Number.isSafeInteger(v) && v >= 0;

function istAuftrag(o: Auftrag): boolean {
  if (![0, 1, 2].includes(o.prio) || !istOrt(o.nach)) return false;
  if (o.art !== 'tragen') return o.art === 'arbeiten';
  return (o.von === null || istOrt(o.von)) && istMenge(o.last, o.menge) && (o.da === 0 || istMenge(o.last, o.da)) && istZahl(o.bestellung);
}

function istArbeiter({ stufe, heim, ort, fuhre }: Arbeiter, auftraege: ReadonlyMap<number, Auftrag>): boolean {
  if (!Object.hasOwn(STUFEN, stufe) || !istOrt(heim) || !istOrt(ort)) return false;
  if (fuhre === null) return true;
  const o = auftraege.get(fuhre.auftrag);
  return o !== undefined && istOrt(fuhre.von) && istOrt(fuhre.zu) && istZahl(fuhre.ab) && istZahl(fuhre.an)
    && (o.art === 'arbeiten' ? fuhre.phase === 'arbeiten' : (fuhre.phase === 'holen' || fuhre.phase === 'bringen') && istMenge(o.last, fuhre.menge));
}

/** Das gesicherte Fuhrwerk (`JSON.stringify`), Zeichen für Zeichen dasselbe. `null`, wenn etwas daran nicht zusammenpasst. */
export function readFuhrwerk(text: string | undefined): Fuhrwerk | null {
  try {
    const werk = JSON.parse(text ?? 'null') as Fuhrwerk;
    const { tick, naechste, auftraege, arbeiter } = werk;
    const nummern = [...auftraege, ...arbeiter].map(({ id }) => id);
    const nach = new Map(auftraege.map((o) => [o.id, o]));
    const passt = istZahl(tick) && istZahl(naechste) && new Set(nummern).size === nummern.length && nummern.every((id) => istZahl(id) && id > 0 && id < naechste)
      && auftraege.every((o) => istAuftrag(o) && (o.art !== 'tragen' || o.bestellung < naechste)) && arbeiter.every((a) => istArbeiter(a, nach))
      // Nie mehr geliefert und unterwegs als bestellt.
      && auftraege.every((o) => o.art !== 'tragen' || arbeiter.reduce((n, { fuhre }) => n + (fuhre?.auftrag === o.id ? fuhre.menge : 0), o.da) <= o.menge);
    return passt ? werk : null;
  } catch {
    return null;
  }
}
