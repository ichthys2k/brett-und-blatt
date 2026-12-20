import { everGuildDay, stageNow, sourdoughActive, totalClicks, type BrezelbachState } from './state';
import { GUILDS } from './buildings';

/*
 * Der Entdeckungsbaum (#941, Vorbild: der Entdeckungsbaum von Anno 117): Drei Äste – Backstube, Dorf, Zünfte – mit
 * Ebenen, Voraussetzungen und Toren („Inspirationen“). Bezahlt wird mit **Wissen** 📜: eine Minute erspielte Backzeit
 * bringt eine Einheit, die Schreibstube im Kloster forscht langsam mit, und jeder Siegel des Stadtrechts ist 50 Wissen wert.
 * Keine Entweder-oder-Falle (am Ende ist alles erreichbar), nichts verfällt, nichts über der Tagesration.
 *
 * Hier nur die Daten; Besitz, Wissen und Wirkungen stehen in `state.ts`. Die sechs früheren Privilegien sind Teil des
 * Baums geblieben (gleiche Kennungen, Preis = Siegel × 50 Wissen), gekaufte gelten weiter als entdeckt.
 */

export type Branch = 'bakery' | 'village' | 'guilds';

export const BRANCHES: readonly { id: Branch; name: string; text: string }[] = [
  { id: 'bakery', name: 'Backstube', text: 'Hände, Öfen und die goldene Mutschel.' },
  { id: 'village', name: 'Dorf', text: 'Holz für die Öfen, Sauerteig und Schreibstube.' },
  { id: 'guilds', name: 'Zünfte', text: 'Zunfttage, Synergien und Feste.' },
];

/** Ein Tor („Inspiration“): eine Bedingung aus dem Dorf oder aus Brett & Blatt, die erfüllt sein muss. */
export interface Gate {
  text: string;
  met(state: BrezelbachState): boolean;
}

export interface Discovery {
  id: string;
  branch: Branch;
  /** Ebene im Ast, 1 = oben. */
  tier: number;
  name: string;
  text: string;
  /** Preis in Wissen; bei wiederholbaren der Preis der ersten Stufe. */
  cost: number;
  /** Diese Entdeckungen müssen vorher entdeckt sein. */
  requires: string[];
  gate?: Gate;
  /** Wiederholbar am Ende eines Astes: jede Stufe kostet `REPEAT_GROWTH` mal so viel. */
  repeatable?: boolean;
}

/** Jede weitere Stufe einer wiederholbaren Entdeckung kostet so viel mehr. */
export const REPEAT_GROWTH = 1.4;
/** Höchste Stufe einer wiederholbaren Entdeckung (damit die Zahlen endlich bleiben). */
export const REPEAT_MAX = 100;
/** So viel Wissen ist ein Siegel des Stadtrechts wert. */
export const KNOWLEDGE_PER_SEAL = 50;
/** Wissen je Minute erspielter Backzeit. */
export const KNOWLEDGE_PER_MINUTE = 1;
/** Wissen, das die Schreibstube je Stunde und Kloster forscht. */
export const SCRIPTORIUM_PER_HOUR = 0.25;
/** So viele Klöster forschen in der Schreibstube mit (mehr bringen nur Ertrag, kein Wissen). */
export const SCRIPTORIUM_MAX_MONASTERIES = 2;
/** Entdeckungen kosten so viel mehr als ihr Grundpreis (Variante E). */
export const COST_FACTOR = 1.5;

const rank = (n: number, name: string): Gate => ({ text: `Stadtrecht: ${name}`, met: (s) => stageNow(s) >= n });

/** Stufen der Angestellten (Kette „Holz für die Öfen“): Kosten in Wissen und Tore. */
const OVEN: { name: string; text: string; cost: number; gate?: Gate }[] = [
  { name: 'Lehrbub mit dem Holzkorb', text: 'Die Öfen glühen ohne dich 30 Minuten voll.', cost: 40 },
  { name: 'Holzträgerin', text: 'Die Öfen glühen ohne dich 1 Stunde voll.', cost: 80 },
  { name: 'Ofenknecht', text: 'Die Öfen glühen ohne dich 2 Stunden voll.', cost: 140 },
  { name: 'Holzfuhre vom Köhler', text: 'Die Öfen glühen ohne dich 4 Stunden voll.', cost: 220 },
  { name: 'Zwei Ofenknechte im Wechsel', text: 'Die Öfen glühen ohne dich 8 Stunden voll.', cost: 350, gate: rank(1, 'Städtchen') },
  { name: 'Nachtbäcker', text: 'Die Öfen glühen ohne dich 12 Stunden voll.', cost: 500, gate: rank(2, 'Stadt') },
  { name: 'Eigenes Holzlager', text: 'Die Öfen glühen ohne dich 24 Stunden voll.', cost: 750, gate: rank(3, 'Reichsstadt') },
  { name: 'Hofholzmeister des Königs', text: 'Die Öfen glühen ohne dich 48 Stunden voll.', cost: 1100, gate: rank(4, 'Residenzstadt') },
];

export const DISCOVERIES: readonly Discovery[] = [
  // --- Backstube ---
  { id: 'royal-hand', branch: 'bakery', tier: 1, name: 'Königliche Hand', text: 'Jeder Klick bringt zusätzlich 2 % deiner Produktion.', cost: 150, requires: [] },
  { id: 'starter-kit', branch: 'bakery', tier: 1, name: 'Grundausstattung', text: 'Jeder Abschnitt beginnt mit 10 Teigschüsseln und 5 Backöfen.', cost: 100, requires: [] },
  { id: 'apprentices', branch: 'bakery', tier: 2, name: 'Fleißige Lehrlinge', text: 'Verbesserungen kosten 10 % weniger.', cost: 200, requires: ['royal-hand'] },
  { id: 'golden-long', branch: 'bakery', tier: 2, name: 'Glühende Teller', text: 'Ofenglut und Flinke Hände der goldenen Mutschel dauern um die Hälfte länger.', cost: 180, requires: ['royal-hand'] },
  { id: 'click-master', branch: 'bakery', tier: 3, name: 'Klickmeisterin', text: 'Jeder Klick bringt zusätzlich 3 % deiner Produktion.', cost: 300, requires: ['apprentices'], gate: { text: '10.000 Mutscheln von Hand geschlungen', met: (s) => totalClicks(s) >= 10_000 } },
  { id: 'starter-kit-2', branch: 'bakery', tier: 3, name: 'Grundausstattung II', text: 'Jeder Abschnitt beginnt zusätzlich mit 5 Mutschelstuben und 5 Mühlen am Bach.', cost: 400, requires: ['starter-kit'], gate: rank(1, 'Städtchen') },
  { id: 'slot-1', branch: 'bakery', tier: 2, name: 'Ehrenplatz I', text: 'Eine gekaufte Klick- oder Gebäude-Verbesserung bleibt dauerhaft, auch nach jedem Aufstieg.', cost: 250, requires: ['royal-hand'] },
  { id: 'slot-2', branch: 'bakery', tier: 3, name: 'Ehrenplatz II', text: 'Ein zweiter Platz für eine Verbesserung, die jeden Aufstieg überdauert.', cost: 450, requires: ['slot-1'], gate: rank(1, 'Städtchen') },
  { id: 'slot-3', branch: 'bakery', tier: 4, name: 'Ehrenplatz III', text: 'Ein dritter Platz für eine Verbesserung, die jeden Aufstieg überdauert.', cost: 700, requires: ['slot-2'], gate: rank(2, 'Stadt') },
  { id: 'meister-bakery', branch: 'bakery', tier: 4, name: 'Meisterbrief der Backstube', text: 'Alle Gebäude backen je Stufe 1 % mehr.', cost: 300, requires: ['golden-long', 'click-master'], repeatable: true },
  // --- Zünfte ---
  { id: 'long-guild-day', branch: 'guilds', tier: 1, name: 'Langer Zunfttag', text: 'Zunfttage dauern 45 statt 30 Minuten.', cost: 100, requires: [] },
  { id: 'guild-league', branch: 'guilds', tier: 2, name: 'Zunftbund', text: 'Synergien wirken doppelt.', cost: 150, requires: ['long-guild-day'] },
  { id: 'guild-day-plus', branch: 'guilds', tier: 2, name: 'Zunftmeisterin', text: 'Zunfttage dauern 15 Minuten länger.', cost: 250, requires: ['long-guild-day'], gate: { text: 'Jede Zunft hat einen Zunfttag gefeiert', met: (s) => GUILDS.filter((g) => g.id !== 'baker').every((g) => everGuildDay(s, g.id)) } },
  { id: 'long-fest', branch: 'guilds', tier: 3, name: 'Großes Mutschelfest', text: 'Das Mutschelfest beim Aufstieg dauert 60 statt 30 Minuten.', cost: 250, requires: ['guild-league'] },
  { id: 'guild-cap', branch: 'guilds', tier: 3, name: 'Zunftkasse', text: 'Zunfttage lassen sich bis zu 3 statt 2 Stunden vorausbuchen.', cost: 350, requires: ['guild-day-plus'] },
  { id: 'meister-guilds', branch: 'guilds', tier: 4, name: 'Meisterbrief der Zünfte', text: 'Zunfttage dauern je Stufe 2 Minuten länger.', cost: 300, requires: ['long-fest', 'guild-cap'], repeatable: true },
  // --- Dorf ---
  ...OVEN.map(
    (o, i): Discovery => ({
      id: `oven-${i + 1}`,
      branch: 'village',
      tier: i + 1,
      name: o.name,
      text: o.text,
      cost: o.cost,
      requires: i === 0 ? [] : [`oven-${i}`],
      ...(o.gate ? { gate: o.gate } : {}),
    }),
  ),
  { id: 'scriptorium-plus', branch: 'village', tier: 2, name: 'Fleißige Schreibstube', text: 'Die Schreibstube im Kloster forscht doppelt so schnell.', cost: 200, requires: [] },
  { id: 'sourdough-jar', branch: 'village', tier: 3, name: 'Größerer Steinguttopf', text: 'Im Topf warten bis zu fünf reife Sauerteig-Ansätze.', cost: 250, requires: ['scriptorium-plus'], gate: { text: 'Der Sauerteig ist angestellt', met: (s) => sourdoughActive(s) } },
  { id: 'warm-ovens', branch: 'village', tier: 3, name: 'Warme Öfen', text: 'Wer nach mindestens einer Stunde zurückkommt, bekommt eine Minute Ofenglut.', cost: 300, requires: ['oven-2'] },
  { id: 'night-watch', branch: 'village', tier: 4, name: 'Nachtwächter', text: 'Zunfttage laufen in der Abwesenheit voll mit, auch wenn die Öfen abkühlen.', cost: 400, requires: ['oven-3'] },
  { id: 'meister-village', branch: 'village', tier: 5, name: 'Meisterbrief des Dorfs', text: 'Backzeit bringt je Stufe 2 % mehr Wissen.', cost: 300, requires: ['sourdough-jar', 'night-watch'], repeatable: true },
];

const BY_ID = new Map(DISCOVERIES.map((d) => [d.id, d]));
export const discoveryById = (id: string): Discovery | undefined => BY_ID.get(id);
export const isDiscoveryId = (id: string): boolean => BY_ID.has(id);

/** Preis der Stufe `level` (1, 2, …) einer Entdeckung; einmalige kosten immer `cost`. */
export function discoveryCost(d: Discovery, level = 1): number {
  return Math.round(d.cost * COST_FACTOR * (d.repeatable ? REPEAT_GROWTH ** (Math.max(1, level) - 1) : 1));
}
