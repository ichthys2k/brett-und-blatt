import type { BuildingId } from './buildings';
import { HINZE_ARRIVES } from './hinze';
import { bookStampCount, everGuildDay, everOwned, totalClicks, type BrezelbachState } from './state';

/*
 * Bewohner von Brezelbach (#836, Plan Abschnitt 4): Mit dem Wachsen des Dorfs ziehen Tiere ein. Jeder Bewohner ist
 * ein Platz im Sammelalbum (Kapitel „brezelbach“). Wer eingezogen ist, ergibt sich allein aus dem Dorfstand – es
 * wird nichts zusätzlich gespeichert, keine Zufallskisten, nichts kann wieder ausziehen.
 */

export interface Resident {
  id: string;
  name: string;
  /** Rolle im Dorf in einem Satz. */
  text: string;
  /** Emoji für Album und Texte. */
  emoji: string;
  /** Wann zieht er ein? (für die Anzeige) */
  hint: string;
  arrived(state: BrezelbachState): boolean;
}

const has = (id: BuildingId) => (state: BrezelbachState) => everOwned(state, id) > 0;

export const RESIDENTS: readonly Resident[] = [
  { id: 'herald', name: 'Der Ausrufer', emoji: '📯', text: 'Verkündet die Hofnachrichten auf dem Markt – und dass in Brezelbach wieder gebacken wird.', hint: 'Schling deine erste Brezel.', arrived: (s) => totalClicks(s) > 0 },
  { id: 'gans', name: 'Bäckerin Gans', emoji: '🪿', text: 'Schlingt die schönsten Brezeln weit und breit und zeigt dir jeden Handgriff.', hint: 'Bau eine Brezelstube.', arrived: has('pretzel-shop') },
  { id: 'dachs', name: 'Müller Dachs', emoji: '🦡', text: 'Mahlt das Mehl am Bach und hat immer ein wenig davon auf der Nase.', hint: 'Bau die Mühle am Bach.', arrived: has('mill') },
  { id: 'eule', name: 'Schreiberin Eule', emoji: '🦉', text: 'Schreibt jeden Zunfttag in die Dorfchronik – mit Feder und Brille.', hint: 'Feiere deinen ersten Zunfttag.', arrived: (s) => everGuildDay(s) },
  { id: 'igel', name: 'Imker Igel', emoji: '🦔', text: 'Hütet die Bienen und bringt Honig für die süßen Brezeln.', hint: 'Bau ein Bienenhaus.', arrived: has('beehive') },
  { id: 'fuchs', name: 'Krämerin Fuchs', emoji: '🦊', text: 'Wiegt, rechnet und verkauft – keine Brezel verlässt ihren Stand ungezählt.', hint: 'Bau einen Marktstand.', arrived: has('market-stall') },
  { id: 'abbot', name: 'Der Abt', emoji: '🫏', text: 'Erzählt die Legende, nach der die Brezel an zum Gebet verschränkte Arme erinnert.', hint: 'Bau das Kloster.', arrived: has('monastery') },
  { id: 'biber', name: 'Baumeister Biber', emoji: '🦫', text: 'Baut Brücken, über die das Mehl schneller in die Backstube kommt.', hint: 'Bau die Brücke.', arrived: has('bridge') },
  { id: 'jester', name: 'Der Hofnarr', emoji: '🃏', text: 'Kommt mit dem Jahrmarkt und jongliert mit Brezeln – meistens fängt er sie.', hint: 'Bau den Jahrmarkt.', arrived: has('fair') },
  { id: 'drache', name: 'Der Ofendrache', emoji: '🐉', text: 'Heizt den größten Ofen des Landes und ist dabei ganz sanft.', hint: 'Bau den Drachenofen.', arrived: has('dragon-oven') },
  { id: 'hinze', name: 'Hinze der Kater', emoji: '🐈', text: 'Der Hofkater aus der Tierwelt von Reineke Fuchs hütet das Mehl vor den Mäusen – und zählt jeden Stempel in deinem Stempelbuch mit.', hint: 'Fülle zehn Striche im Stempelbuch.', arrived: (s) => bookStampCount(s) >= HINZE_ARRIVES },
  { id: 'king', name: 'König Nobel', emoji: '🦁', text: 'Hat Brezelbach das Marktrecht verliehen und lässt sich die Hofbrezeln bringen.', hint: 'Bau die Königliche Hofbäckerei.', arrived: has('royal-bakery') },
];

/** Kennungen aller eingezogenen Bewohner. */
export function arrivedResidents(state: BrezelbachState): string[] {
  return RESIDENTS.filter((r) => r.arrived(state)).map((r) => r.id);
}


/**
 * Wintersprüche der Bewohner (W7, #892): In der Weihnachtsbäckerei sagt jeder einen Satz zur Jahreszeit. Kulturell
 * gehalten (Schnee, Backen, Wärme), ohne religiöse Aussagen.
 */
export const WINTER_SAYINGS: Readonly<Record<string, string>> = {
  herald: 'Hört, hört! Im Ofen backen die Plätzchen und draußen fällt der Schnee!',
  gans: 'Die Brezeln bekommen heute Zuckerguss – aber bitte nicht naschen, bevor sie fertig sind!',
  dachs: 'Das Mehl ist eingefroren, aber der Bach rauscht unterm Eis weiter.',
  eule: 'In der langen Winternacht schreibe ich am besten – bei Kerzenschein und mit warmem Tee.',
  igel: 'Der Honig fürs Lebkuchenbacken ist schon gerührt, die Bienen schlafen.',
  fuchs: 'Zimt, Nelken, Anis: Die Gewürze sind knapp, aber für euch finde ich immer welche.',
  abbot: 'Im Winter rückt man zusammen, und das Teilen schmeckt am besten.',
  biber: 'Die Brücke trägt den Schnee, das habe ich zweimal nachgerechnet.',
  hinze: 'Miau – am Ofen ist es im Winter am schönsten, und die Mäuse bleiben im Warmen draußen.',
  jester: 'Ich jongliere mit Schneebällen – manchmal landet einer auf dem König.',
  drache: 'Heute heize ich besonders sanft: Die Plätzchen sollen goldgelb werden, nicht schwarz.',
  king: 'Der Winter ist die Zeit der Brezeln. Bringt mir bitte eine mit Zuckerguss!',
};

/** Der Spruch eines Bewohners in der Weihnachtsbäckerei; ohne eigenen Spruch sein gewöhnlicher Text. */
export const winterSaying = (resident: Resident): string => WINTER_SAYINGS[resident.id] ?? resident.text;
