import { totalClicks, withLedger, type BrezelbachState } from './state';

/*
 * Gebäckwahl (#2215): Welches Gebäck man antippt und wie die Währung heißt. Reine Darstellung – Preise, Gebäude,
 * Stadtrecht und Produktion hängen nicht davon ab. Alles zu den Sorten steht in `PASTRIES`; neue Sorten kommen nur
 * dort dazu (mit Bild `apps/web/src/assets/brezelbach/<image>.webp`).
 */

export type PastryId = 'mutschel' | 'brezel' | 'keks' | 'lebkuchen' | 'hefezopf' | 'berliner';

export interface Pastry {
  id: PastryId;
  /** Einzahl („Keks“). */
  one: string;
  /** Mehrzahl („Kekse“). */
  many: string;
  /** Mehrzahl im Dativ („mit Keksen“). */
  manyDative: string;
  /** Genitiv der Einzahl („des Kekses“). */
  oneGenitive: string;
  /** Vorderteil zusammengesetzter Wörter („Keks|regen“). */
  stem: string;
  gender: 'f' | 'm';
  /** Was man beim Antippen tut: Grundform und Partizip. */
  verb: string;
  participle: string;
  /** Motiv des Bilds; `mutschel` kommt aus `assets/mutschel`, alles andere aus `assets/brezelbach`. */
  image: string;
  /** Eigenes Bild in der Weihnachtssaison; ohne bleibt das normale. */
  festiveImage?: string;
  /** Frei ab so vielen Gebäcken von Hand (alle Geräte, auch vor Aufstiegen); 0 = von Anfang an. */
  clicks: number;
}

export const PASTRIES: readonly Pastry[] = [
  { id: 'mutschel', one: 'Mutschel', many: 'Mutscheln', manyDative: 'Mutscheln', oneGenitive: 'Mutschel', stem: 'Mutschel', gender: 'f', verb: 'schlingen', participle: 'geschlungen', image: 'mutschel', festiveImage: 'mutschel-weihnacht', clicks: 0 },
  { id: 'brezel', one: 'Brezel', many: 'Brezeln', manyDative: 'Brezeln', oneGenitive: 'Brezel', stem: 'Brezel', gender: 'f', verb: 'schlingen', participle: 'geschlungen', image: 'klick-brezel', festiveImage: 'klick-brezel-weihnacht', clicks: 0 },
  { id: 'keks', one: 'Keks', many: 'Kekse', manyDative: 'Keksen', oneGenitive: 'Kekses', stem: 'Keks', gender: 'm', verb: 'ausstechen', participle: 'ausgestochen', image: 'klick-keks', clicks: 100 },
  { id: 'lebkuchen', one: 'Lebkuchen', many: 'Lebkuchen', manyDative: 'Lebkuchen', oneGenitive: 'Lebkuchens', stem: 'Lebkuchen', gender: 'm', verb: 'backen', participle: 'gebacken', image: 'klick-lebkuchen', clicks: 500 },
  { id: 'hefezopf', one: 'Hefezopf', many: 'Hefezöpfe', manyDative: 'Hefezöpfen', oneGenitive: 'Hefezopfs', stem: 'Hefezopf', gender: 'm', verb: 'flechten', participle: 'geflochten', image: 'klick-hefezopf', clicks: 1_000 },
  { id: 'berliner', one: 'Berliner', many: 'Berliner', manyDative: 'Berlinern', oneGenitive: 'Berliners', stem: 'Berliner', gender: 'm', verb: 'füllen', participle: 'gefüllt', image: 'klick-berliner', clicks: 2_500 },
];

export const DEFAULT_PASTRY: Pastry = PASTRIES[0]!;

export const isPastryId = (id: unknown): id is PastryId => PASTRIES.some((p) => p.id === id);

export const pastryById = (id: string): Pastry => PASTRIES.find((p) => p.id === id) ?? DEFAULT_PASTRY;

export const pastryUnlocked = (state: BrezelbachState, pastry: Pastry): boolean => totalClicks(state) >= pastry.clicks;

/** Die Freischaltbedingung in Worten. */
export function pastryCondition(state: BrezelbachState, pastry: Pastry): string {
  if (pastry.clicks === 0) return 'Von Anfang an dabei.';
  if (pastryUnlocked(state, pastry)) return 'Freigespielt.';
  const n = (value: number) => value.toLocaleString('de-DE');
  return `Wird frei, wenn du ${n(pastry.clicks)}-mal von Hand getippt hast (bisher ${n(Math.floor(totalClicks(state)))}).`;
}

/** Die Wahl über alle Geräte: die jüngste gilt (bei gleichem Zeitpunkt die größere Kennung, unabhängig von der Reihenfolge). */
export function chosenPastry(state: BrezelbachState): Pastry {
  let best: { id: string; at: number } | null = null;
  for (const l of Object.values(state.devices)) {
    const c = l.pastry;
    if (c && (!best || c.at > best.at || (c.at === best.at && c.id > best.id))) best = c;
  }
  return best ? pastryById(best.id) : DEFAULT_PASTRY;
}

/** Das Gebäck, das gerade gezeigt wird: die Wahl, sonst die Mutschel. */
export function activePastry(state: BrezelbachState): Pastry {
  const chosen = chosenPastry(state);
  return pastryUnlocked(state, chosen) ? chosen : DEFAULT_PASTRY;
}

/** Wählt ein Gebäck; gesperrte Sorten und die schon gewählte lassen den Stand unverändert. */
export function choosePastry(state: BrezelbachState, deviceId: string, id: PastryId, now: number): BrezelbachState {
  const pastry = PASTRIES.find((p) => p.id === id);
  if (!pastry || !pastryUnlocked(state, pastry) || chosenPastry(state).id === id) return state;
  const newest = Object.values(state.devices).reduce((max, l) => Math.max(max, l.pastry?.at ?? 0), 0);
  const { next, ledger } = withLedger(state, deviceId);
  // Immer jünger als jede bekannte Wahl, auch wenn die Uhr eines anderen Geräts vorgeht.
  ledger.pastry = { id, at: Math.max(Math.floor(now), newest + 1) };
  return next;
}

/**
 * Passt einen für die Mutschel geschriebenen Satz an das gewählte Gebäck an. Orts- und Festnamen (Mutschelland,
 * Mutschelstube, Mutscheltag, Mutschelstern …) bleiben, weil nur ganze Wörter und die unten genannten
 * Zusammensetzungen getroffen werden. Nur auf feste Texte anwenden, nie auf Namen von Spielern oder Fundstücken.
 */
export function pastryText(text: string, p: Pastry): string {
  if (p.id === 'mutschel') return text;
  const m = p.gender === 'm';
  const g = (female: string, male: string) => (m ? male : female);
  const lower = (s: string) => s.toLocaleLowerCase('de-DE');
  const rules: [RegExp, string][] = [
    // Zusammensetzungen
    [/\bFestmutscheln\b/g, `Fest${lower(p.many)}`],
    [/\bFestmutschel\b/g, `Fest${lower(p.one)}`],
    [/\bMutschel(?=(meister|million|milliarde|billion|billiarde|trillion|regen)\b)/g, p.stem],
    // „goldene Mutschel“ mit Artikel und Fall
    [/\bDie erste goldene Mutschel gefunden/g, g(`Die erste goldene ${p.one} gefunden`, `Den ersten goldenen ${p.one} gefunden`)],
    [/\bder goldenen Mutschel\b/g, g(`der goldenen ${p.one}`, `des goldenen ${p.oneGenitive}`)],
    [/\bwenn eine goldene Mutschel\b/g, g(`wenn eine goldene ${p.one}`, `wenn ein goldener ${p.one}`)],
    [/\bEine goldene Mutschel\b/g, g(`Eine goldene ${p.one}`, `Ein goldener ${p.one}`)],
    [/\beine goldene Mutschel\b/g, g(`eine goldene ${p.one}`, `ein goldener ${p.one}`)],
    [/\bDie goldene Mutschel\b/g, g(`Die goldene ${p.one}`, `Der goldene ${p.one}`)],
    [/\bdie goldene Mutschel\b/g, g(`die goldene ${p.one}`, `der goldene ${p.one}`)],
    [/\bGoldene Mutschel\b/g, g(`Goldene ${p.one}`, `Goldener ${p.one}`)],
    // Fürwörter, die zur goldenen Mutschel gehören
    [/\bAb und zu liegt eine in\b/g, `Ab und zu liegt ${g('eine', 'einer')} in`],
    [/\bWas sie bewirken\b/g, `Was ${g('sie', 'er')} bewirken`],
    [/\bWelche Wirkung sie hat\b/g, `Welche Wirkung ${g('sie', 'er')} hat`],
    [/\bWer eine verpasst\b/g, `Wer ${g('eine', 'einen')} verpasst`],
    [/\bdamit du sie auch hörst\b/g, `damit du ${g('sie', 'ihn')} auch hörst`],
    [/\bnimm sie mit\b/g, `nimm ${g('sie', 'ihn')} mit`],
    // Antippen und Zählen
    [/\bDie erste Mutschel geschlungen/g, g(`Die erste ${p.one} ${p.participle}`, `Den ersten ${p.one} ${p.participle}`)],
    [/\bErste Mutschel\b/g, g(`Erste ${p.one}`, `Erster ${p.one}`)],
    [/\bJede geschlungene Mutschel\b/g, `${g('Jede', 'Jeder')} ${p.participle}e ${p.one}`],
    [/\bjede geschlungene Mutschel\b/g, `${g('jede', 'jeder')} ${p.participle}e ${p.one}`],
    [/\bjede Mutschel\b/g, `${g('jede', 'jeder')} ${p.one}`],
    [/\beine Mutschel mehr\b/g, `${g('eine', 'ein')} ${p.one} mehr`],
    [/\bMutscheln von Hand geschlungen/g, `${p.many} von Hand ${p.participle}`],
    [/\bMutscheln geschlungen/g, `${p.many} ${p.participle}`],
    [/\bMutschel geschlungen/g, `${p.one} ${p.participle}`],
    [/\bVon Hand geschlungen/g, `Von Hand ${p.participle}`],
    [/\bschling Mutscheln\b/g, p.verb === 'schlingen' ? `schling ${p.many}` : `sammle ${p.many}`],
    [/\bMutschel schlingen\b/g, `${p.one} ${p.verb}`],
    [/\bgebackenen Mutscheln\b/g, `gebackenen ${p.manyDative}`],
    // Rest
    [/\bMutscheln\b/g, p.many],
    [/\bMutschel\b/g, p.one],
  ];
  // Namen mit Bindestrich („Mutschel-Ei“, „Bratapfel-Mutschel“) bleiben.
  const protectedText = text.replace(/Mutschel(?=-)|(?<=-)Mutschel/g, '\u0000');
  return rules.reduce((out, [from, to]) => out.replace(from, to), protectedText).replaceAll('\u0000', 'Mutschel');
}
