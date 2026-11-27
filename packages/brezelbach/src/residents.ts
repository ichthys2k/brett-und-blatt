import type { BuildingId } from './buildings';
import { ledgersOf, owned, totalClicks, type BrezelbachState } from './state';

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

const has = (id: BuildingId) => (state: BrezelbachState) => owned(state, id) > 0;

export const RESIDENTS: readonly Resident[] = [
  { id: 'herald', name: 'Der Ausrufer', emoji: '📯', text: 'Verkündet die Hofnachrichten auf dem Markt – und dass in Brezelbach wieder gebacken wird.', hint: 'Schling deine erste Brezel.', arrived: (s) => totalClicks(s) > 0 },
  { id: 'gans', name: 'Bäckerin Gans', emoji: '🪿', text: 'Schlingt die schönsten Brezeln weit und breit und zeigt dir jeden Handgriff.', hint: 'Bau eine Brezelstube.', arrived: has('pretzel-shop') },
  { id: 'dachs', name: 'Müller Dachs', emoji: '🦡', text: 'Mahlt das Mehl am Bach und hat immer ein wenig davon auf der Nase.', hint: 'Bau die Mühle am Bach.', arrived: has('mill') },
  { id: 'eule', name: 'Schreiberin Eule', emoji: '🦉', text: 'Schreibt jeden Zunfttag in die Dorfchronik – mit Feder und Brille.', hint: 'Feiere deinen ersten Zunfttag.', arrived: (s) => ledgersOf(s).some((l) => Object.keys(l.guildUntil ?? {}).length > 0) },
  { id: 'igel', name: 'Imker Igel', emoji: '🦔', text: 'Hütet die Bienen und bringt Honig für die süßen Brezeln.', hint: 'Bau ein Bienenhaus.', arrived: has('beehive') },
  { id: 'fuchs', name: 'Krämerin Fuchs', emoji: '🦊', text: 'Wiegt, rechnet und verkauft – keine Brezel verlässt ihren Stand ungezählt.', hint: 'Bau einen Marktstand.', arrived: has('market-stall') },
  { id: 'abbot', name: 'Der Abt', emoji: '🫏', text: 'Erzählt die Legende, nach der die Brezel an zum Gebet verschränkte Arme erinnert.', hint: 'Bau das Kloster.', arrived: has('monastery') },
  { id: 'biber', name: 'Baumeister Biber', emoji: '🦫', text: 'Baut Brücken, über die das Mehl schneller in die Backstube kommt.', hint: 'Bau die Brücke.', arrived: has('bridge') },
  { id: 'jester', name: 'Der Hofnarr', emoji: '🃏', text: 'Kommt mit dem Jahrmarkt und jongliert mit Brezeln – meistens fängt er sie.', hint: 'Bau den Jahrmarkt.', arrived: has('fair') },
  { id: 'drache', name: 'Der Ofendrache', emoji: '🐉', text: 'Heizt den größten Ofen des Landes und ist dabei ganz sanft.', hint: 'Bau den Drachenofen.', arrived: has('dragon-oven') },
  { id: 'king', name: 'König Nobel', emoji: '🦁', text: 'Hat Brezelbach das Marktrecht verliehen und lässt sich die Hofbrezeln bringen.', hint: 'Bau die Königliche Hofbäckerei.', arrived: has('royal-bakery') },
];

/** Kennungen aller eingezogenen Bewohner. */
export function arrivedResidents(state: BrezelbachState): string[] {
  return RESIDENTS.filter((r) => r.arrived(state)).map((r) => r.id);
}

