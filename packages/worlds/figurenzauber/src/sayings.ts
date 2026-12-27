/**
 * Feste Sätze und Gesten am Tisch (`docs/jugendschutz.md`): eine geschlossene Liste, im Netz geht nur die Nummer, nie
 * Text. Neue Einträge nur ANHÄNGEN, damit die Nummern stabil bleiben. Kein Eintrag nennt oder verrät eine Rolle.
 */
export type FzSayGroup = 'zusammen' | 'gesehen' | 'winde' | 'nett' | 'geste';

export interface FzSaying {
  /** Kennung für Regeln und Computerspieler. */
  id: string;
  group: FzSayGroup;
  /** Text der Sprechblase. */
  text: string;
  /** Nur Gesten: Kennung des Emotes der Welten (`welt3d/sozial/emotes`). */
  gesture?: string;
}

export const FZ_SAY_GROUPS: readonly { id: FzSayGroup; label: string }[] = [
  { id: 'zusammen', label: 'Gruppe' },
  { id: 'gesehen', label: 'Gesehen' },
  { id: 'winde', label: 'Winde und Tor' },
  { id: 'nett', label: 'Nett' },
  { id: 'geste', label: 'Gesten' },
];

export const FZ_SAYINGS: readonly FzSaying[] = [
  { id: 'komm', group: 'zusammen', text: 'Komm mit!' },
  { id: 'zusammen', group: 'zusammen', text: 'Bleibt zusammen!' },
  { id: 'warte', group: 'zusammen', text: 'Warte auf mich!' },
  { id: 'hierlang', group: 'zusammen', text: 'Hier entlang!' },
  { id: 'folge', group: 'zusammen', text: 'Ich komme mit.' },
  { id: 'gesehen', group: 'gesehen', text: 'Ich habe etwas gesehen!' },
  { id: 'siegel', group: 'gesehen', text: 'Hier ist ein Siegel.' },
  { id: 'laterne', group: 'gesehen', text: 'Hier liegt eine Laterne.' },
  { id: 'vorsicht', group: 'gesehen', text: 'Vorsicht!' },
  { id: 'leer', group: 'gesehen', text: 'Hier war ich schon.' },
  { id: 'hilfwinde', group: 'winde', text: 'Hilf mir an der Winde!' },
  { id: 'anwinde', group: 'winde', text: 'Ich gehe zur Winde.' },
  { id: 'tor', group: 'winde', text: 'Das Tor ist offen!' },
  { id: 'weissnicht', group: 'winde', text: 'Ich weiß nicht weiter.' },
  { id: 'hallo', group: 'nett', text: 'Hallo!' },
  { id: 'danke', group: 'nett', text: 'Danke!' },
  { id: 'gutgemacht', group: 'nett', text: 'Gut gemacht!' },
  { id: 'ja', group: 'nett', text: 'Ja.' },
  { id: 'nein', group: 'nett', text: 'Nein.' },
  { id: 'winken', group: 'geste', text: 'winkt', gesture: 'winken' },
  { id: 'zeigen', group: 'geste', text: 'zeigt etwas', gesture: 'zeigen' },
  { id: 'hilfe', group: 'geste', text: 'braucht Hilfe', gesture: 'hilfe' },
  { id: 'jubeln', group: 'geste', text: 'jubelt', gesture: 'jubeln' },
  { id: 'klatschen', group: 'geste', text: 'klatscht', gesture: 'klatschen' },
  { id: 'verbeugen', group: 'geste', text: 'verbeugt sich', gesture: 'verbeugen' },
  { id: 'tanzen', group: 'geste', text: 'tanzt', gesture: 'tanzen' },
];

export const fzSaying = (say: number): FzSaying | null => (Number.isInteger(say) && say >= 0 ? (FZ_SAYINGS[say] ?? null) : null);
export const fzSayText = (say: number): string | null => fzSaying(say)?.text ?? null;
export const fzSayId = (id: string): number => FZ_SAYINGS.findIndex((s) => s.id === id);
