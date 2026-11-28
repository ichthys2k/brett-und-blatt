import type { FestId } from './calendar';

/*
 * Die Feste im Detail (#929 ff.): Name, Text und die Fundstücke jedes Festes. Eine Sammlung je Fest bleibt für immer (wie das
 * Weihnachtsgebäck), jeder Fund lässt alle Gebäude dauerhaft ein wenig mehr backen. Verlieren kann man nichts.
 */

/** Jeder Fund in einem Fest lässt alle Gebäude so viel Prozent mehr backen. */
export const FEST_PERCENT = 1;

export interface FestItem {
  id: string;
  name: string;
  emoji: string;
  /** Wie man es findet. */
  hint: string;
}

export interface Festival {
  id: FestId;
  name: string;
  emoji: string;
  /** Der Ablauf des Festes in zwei Sätzen. */
  text: string;
  /** Wie die Fundstücke heißen (Plural), z. B. „Eier“. */
  noun: string;
  items: readonly FestItem[];
}

/** Zünfte in fester Reihenfolge (für Zunft-Eier und Zunftschilder). */
export const FEST_GUILDS = ['baker', 'miller', 'merchant', 'innkeeper', 'monastery', 'court'] as const;
export const FEST_GUILD_NAMES: Readonly<Record<(typeof FEST_GUILDS)[number], string>> = {
  baker: 'Bäcker',
  miller: 'Müller und Salzsieder',
  merchant: 'Krämer',
  innkeeper: 'Wirtsleute',
  monastery: 'Kloster',
  court: 'Hof',
};

const EGG_COLORS = ['Goldenes', 'Grünes', 'Blaues', 'Rotes', 'Violettes', 'Rosafarbenes'];

const OSTERN_ITEMS: FestItem[] = [
  ...FEST_GUILDS.map((g, i): FestItem => ({ id: `ei-${g}`, name: `${EGG_COLORS[i]} Ei der ${FEST_GUILD_NAMES[g]}`, emoji: '🥚', hint: `Spiel in der Osterzeit ein Spiel der Zunft ${FEST_GUILD_NAMES[g]}.` })),
  ...['Das goldene Ei', 'Gesprenkeltes Ei', 'Nest-Ei', 'Mohn-Ei', 'Zucker-Ei', 'Brezel-Ei', 'Sorbisches Ei', 'Hasen-Ei'].map((name, i): FestItem => ({ id: `suche-${i}`, name, emoji: i === 0 ? '🥇' : '🐣', hint: 'Such im Dorfbild: jeden Tag liegen zwei Eier versteckt.' })),
];

const MAI_ITEMS: FestItem[] = [
  ...FEST_GUILDS.map((g): FestItem => ({ id: `schild-${g}`, name: `Schild der ${FEST_GUILD_NAMES[g]}`, emoji: '🪧', hint: `Spiel in diesem Fest 3 Partien der Zunft ${FEST_GUILD_NAMES[g]}.` })),
  ...FEST_GUILDS.map((g): FestItem => ({ id: `gold-${g}`, name: `Vergoldetes Schild der ${FEST_GUILD_NAMES[g]}`, emoji: '🏅', hint: `Spiel in diesem Fest 9 Partien der Zunft ${FEST_GUILD_NAMES[g]}.` })),
];

const ERNTE_ITEMS: FestItem[] = [
  { id: 'weizen', name: 'Weizen', emoji: '🌾', hint: 'Bau 5 Mühlen am Bach und bring die Gabe ein.' },
  { id: 'honig', name: 'Honig', emoji: '🍯', hint: 'Bau 5 Bienenhäuser und bring die Gabe ein.' },
  { id: 'salz', name: 'Salz', emoji: '🧂', hint: 'Bau 5 Salzsiedereien und bring die Gabe ein.' },
  { id: 'aepfel', name: 'Äpfel', emoji: '🍎', hint: 'Bau 3 Klöster und bring die Gabe ein.' },
  { id: 'kuerbis', name: 'Kürbis', emoji: '🎃', hint: 'Bau 5 Marktstände und bring die Gabe ein.' },
];

export const FESTIVALS: Readonly<Record<FestId, Festival>> = {
  ostern: {
    id: 'ostern',
    name: 'Ostern',
    emoji: '🐣',
    text: 'Von Palmsonntag bis Ostermontag: Sechs Zunft-Eier gibt es für Partien, acht weitere liegen im Dorf versteckt – jeden Tag zwei, überall dieselben.',
    noun: 'Eier',
    items: OSTERN_ITEMS,
  },
  mai: {
    id: 'mai',
    name: 'Maibaum',
    emoji: '🌳',
    text: 'Vom 25. April bis zum 15. Mai hängen die Zünfte ihre Schilder an den Maibaum: Je Zunft eines nach 3 Partien, ein vergoldetes nach 9.',
    noun: 'Schilder',
    items: MAI_ITEMS,
  },
  erntedank: {
    id: 'erntedank',
    name: 'Erntedank',
    emoji: '🌾',
    text: 'Eine Woche vor und nach dem ersten Oktobersonntag bringen deine Gebäude Erntegaben ein: Weizen, Honig, Salz, Äpfel und Kürbis.',
    noun: 'Gaben',
    items: ERNTE_ITEMS,
  },
};

/** Gebäudeart und Mindestzahl für die Gaben des Erntedanks (Reihenfolge wie `ERNTE_ITEMS`). */
export const HARVEST_NEEDS: readonly { item: string; building: string; count: number }[] = [
  { item: 'weizen', building: 'mill', count: 5 },
  { item: 'honig', building: 'beehive', count: 5 },
  { item: 'salz', building: 'saltworks', count: 5 },
  { item: 'aepfel', building: 'monastery', count: 3 },
  { item: 'kuerbis', building: 'market-stall', count: 5 },
];

/** Partien einer Zunft, ab denen im Maifest das Schild bzw. das vergoldete Schild gilt. */
export const MAY_THRESHOLDS = [3, 9] as const;

/** Zwei Plätze, an denen heute Eier versteckt liegen (aus Fest-Tag und Spielzeit des Festes, überall gleich). */
export function huntSpots(dayOfFest: number, spots = 8): [number, number] {
  const a = ((dayOfFest - 1) * 2) % spots;
  return [a, (a + 1) % spots];
}
