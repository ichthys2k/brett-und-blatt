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

/** Brezeln beim Wettschlingen (30 Sekunden) für Bronze, Silber und Gold. */
export const RACE_MEDALS = [60, 100, 140] as const;
export const RACE_SECONDS = 30;

const EGG_COLORS = ['Goldenes', 'Grünes', 'Blaues', 'Rotes', 'Violettes', 'Rosafarbenes'];

const OSTERN_ITEMS: FestItem[] = [
  ...FEST_GUILDS.map((g, i): FestItem => ({ id: `ei-${g}`, name: `${EGG_COLORS[i]} Ei der ${FEST_GUILD_NAMES[g]}`, emoji: '🥚', hint: `Spiel in der Osterzeit ein Spiel der Zunft ${FEST_GUILD_NAMES[g]}.` })),
  ...['Das goldene Ei', 'Gesprenkeltes Ei', 'Nest-Ei', 'Mohn-Ei', 'Zucker-Ei', 'Mutschel-Ei', 'Sorbisches Ei', 'Hasen-Ei'].map((name, i): FestItem => ({ id: `suche-${i}`, name, emoji: i === 0 ? '🥇' : '🐣', hint: 'Such im Dorfbild: jeden Tag liegen zwei Eier versteckt.' })),
];

const MAI_ITEMS: FestItem[] = [
  ...FEST_GUILDS.map((g): FestItem => ({ id: `schild-${g}`, name: `Schild der ${FEST_GUILD_NAMES[g]}`, emoji: '🪧', hint: `Spiel in diesem Fest 3 Partien der Zunft ${FEST_GUILD_NAMES[g]}.` })),
  ...FEST_GUILDS.map((g): FestItem => ({ id: `gold-${g}`, name: `Vergoldetes Schild der ${FEST_GUILD_NAMES[g]}`, emoji: '🏅', hint: `Spiel in diesem Fest 9 Partien der Zunft ${FEST_GUILD_NAMES[g]}.` })),
];

const ERNTE_ITEMS: FestItem[] = [
  { id: 'weizen', name: 'Weizen', emoji: '🌾', hint: 'Bau 5 Mühlen am Bach und bring die Gabe ein (je 5 Mühlen eine).' },
  { id: 'honig', name: 'Honig', emoji: '🍯', hint: 'Bau 5 Bienenhäuser und bring die Gabe ein (je 5 Bienenhäuser eine).' },
  { id: 'salz', name: 'Salz', emoji: '🧂', hint: 'Bau 5 Salzsiedereien und bring die Gabe ein (je 5 Salzsiedereien eine).' },
  { id: 'aepfel', name: 'Äpfel', emoji: '🍎', hint: 'Bau 3 Klöster und bring die Gabe ein (je 3 Klöster eine).' },
  { id: 'kuerbis', name: 'Kürbis', emoji: '🎃', hint: 'Bau 5 Marktstände und bring die Gabe ein (je 5 Marktstände eine).' },
  ...['Erste Garbe', 'Honigband', 'Salzband', 'Apfelband', 'Das große Band'].map((name, i): FestItem => ({ id: `krone-${i + 1}`, name: `Erntekrone: ${name}`, emoji: '👑', hint: `Binde im Erntedank das ${i + 1}. Band der Erntekrone (Rezept in der Erntekrone).` })),
  { id: 'teilen', name: 'Teilen macht reich', emoji: '🤝', hint: 'Leg 5 Gaben in den Erntetisch des Klosters.' },
];

const FASCHING_ITEMS: FestItem[] = ['Hexe', 'Narro', 'Weißnarr', 'Schantle', 'Federahannes', 'Spättle-Hansel', 'Fleckles-Narr'].map((name, i): FestItem => ({ id: `maske-${i + 1}`, name: `Maske: ${name}`, emoji: '🎭', hint: `Spiel am ${i + 1}. Tag des Faschings eine Partie.` }));

const ORDER_THRESHOLDS = [3, 6, 10, 15, 21] as const;
const UMZUG_ITEMS: FestItem[] = ['Banner der Bäcker', 'Fahne des Klosters', 'Wagen der Müller', 'Spielmannszug', 'Der ganze Mutschelsonntag-Umzug'].map((name, i): FestItem => ({ id: `umzug-${ORDER_THRESHOLDS[i]}`, name, emoji: '🎺', hint: `Liefere in der Mutschelwoche ${ORDER_THRESHOLDS[i]} Bestellungen.` }));

const SOMMER_ITEMS: FestItem[] = [
  ...['Mutschel mit Butter', 'Laugenstange', 'Hefezopf', 'Apfelstrudel', 'Käsemutschel', 'Kirschkuchen', 'Kakao und Schorle'].map((name, i): FestItem => ({ id: `gericht-${i + 1}`, name, emoji: '🍽️', hint: `Tisch am ${i + 1}. Tag der Festwoche das Gericht des Tages im Festzelt auf.` })),
  ...['Bronzene Mutschel', 'Silberne Mutschel', 'Goldene Mutschel-Medaille'].map((name, i): FestItem => ({ id: `medaille-${i + 1}`, name, emoji: '🏅', hint: `Schling beim Wettschlingen (30 Sekunden) mindestens ${RACE_MEDALS[i]} Mutscheln.` })),
];

const MARTIN_ITEMS: FestItem[] = [
  ...['Laternengestell', 'Laternenpapier', 'Laternenbild', 'Laternenlicht', 'Laternenhenkel', 'Laternenstab'].map((name, i): FestItem => ({ id: `laterne-${FEST_GUILDS[i]}`, name, emoji: '🏮', hint: `Spiel in diesem Fest eine Partie der Zunft ${FEST_GUILD_NAMES[FEST_GUILDS[i]!]}.` })),
  { id: 'geteilt', name: 'Geteilte Martinsmutschel', emoji: '✴', hint: `Teile am 10. oder 11. November die Martinsmutschel mit dem Abt.` },
];

/** Achtzackiger Stern als Zeichen für die Mutschel (U+2734, bewusst als Escape: kein Emoji im Quelltext). */
const MUTSCHEL_ZEICHEN = '\u2734';

const MUTSCHELTAG_ITEMS: FestItem[] = [
  ...['Erste', 'Zweite', 'Dritte', 'Vierte', 'Fünfte', 'Sechste'].map((name, i): FestItem => ({ id: `zacke-${FEST_GUILDS[i]}`, name: `${name} Mutschelzacke`, emoji: MUTSCHEL_ZEICHEN, hint: `Spiel am Mutscheltag eine Partie der Zunft ${FEST_GUILD_NAMES[FEST_GUILDS[i]!]}.` })),
  { id: 'ganze', name: 'Die ganze Mutschel', emoji: MUTSCHEL_ZEICHEN, hint: 'Finde alle sechs Zacken, dann gehört dir die ganze Mutschel.' },
];

export const DRAGON_THRESHOLDS = [1, 3, 6, 10, 15, 21] as const;
const HERBST_ITEMS: FestItem[] = ['Drachenstab', 'Drachensegel', 'Drachenschwanz', 'Drachenschleifen', 'Drachenleine', 'Drachengriff'].map((name, i): FestItem => ({ id: `drache-${i + 1}`, name, emoji: '🪁', hint: `Spiel in diesem Fest ${DRAGON_THRESHOLDS[i]} Partien, jede frischt den Wind auf.` }));

export const BIRTHDAY_WISHES: readonly { id: string; name: string; hint: string }[] = [
  { id: 'wunsch-1', name: 'Eine Partie am Geburtstag', hint: 'Spiel in der Geburtstagswoche eine Partie.' },
  { id: 'wunsch-2', name: 'Das älteste Spiel', hint: 'Spiel in der Geburtstagswoche das Spiel, das du am längsten nicht gespielt hast (der Ausrufer nennt es dir).' },
  { id: 'wunsch-3', name: 'Eine neue Zunft', hint: 'Spiel in der Geburtstagswoche ein Spiel einer Zunft, die du noch nie besucht hast (der Ausrufer nennt sie dir).' },
  { id: 'wunsch-4', name: 'Alle sechs Zünfte', hint: 'Spiel in der Geburtstagswoche Spiele aus allen sechs Zünften.' },
  { id: 'wunsch-5', name: 'Zehn Partien', hint: 'Spiel in der Geburtstagswoche zehn Partien.' },
];
const GEBURTSTAG_ITEMS: FestItem[] = BIRTHDAY_WISHES.map((w): FestItem => ({ id: w.id, name: `Kerze: ${w.name}`, emoji: '🕯️', hint: w.hint }));

export const FESTIVALS: Readonly<Record<FestId, Festival>> = {
  fasching: {
    id: 'fasching',
    name: 'Fasching',
    emoji: '🎭',
    text: 'Vom Schmotzigen Donnerstag bis Aschermittwoch übernimmt der Hofnarr das Dorf. Jeder Tag hat seine Narrenregel, die etwas besser macht, nie schlechter – dazu eine Maske für jeden Tag, an dem du spielst.',
    noun: 'Masken',
    items: FASCHING_ITEMS,
  },
  brezelsonntag: {
    id: 'brezelsonntag',
    name: 'Mutschelsonntag',
    emoji: '🎺',
    text: 'In der Woche vor dem Sonntag Laetare hängen am Brett jeden Tag drei Bestellungen der Dorfleute. Wer liefert, bekommt einen Zunfttag; je mehr geliefert ist, desto länger wird der Umzug.',
    noun: 'Umzugsteile',
    items: UMZUG_ITEMS,
  },
  sommer: {
    id: 'sommer',
    name: 'Sommer-Mutschelfest',
    emoji: '🎪',
    text: 'Eine Festwoche im Juli: Im Festzelt wird jeden Tag ein Gericht aufgetischt, und beim Wettschlingen zählt nur die eigene Bestleistung. Im Zelt gibt es Kakao und Schorle.',
    noun: 'Festgaben',
    items: SOMMER_ITEMS,
  },
  herbst: {
    id: 'herbst',
    name: 'Herbstwind',
    emoji: '🪁',
    text: 'In den Herbstferien weht Wind über Mutschelland: Jede Partie lässt ihn auffrischen, und aus sechs Teilen entsteht dein Drache, der immer höher steigt.',
    noun: 'Drachenteile',
    items: HERBST_ITEMS,
  },
  martin: {
    id: 'martin',
    name: 'Martinstag',
    emoji: '🏮',
    text: 'Vom 1. bis 11. November werden Laternen gebastelt: ein Teil je Zunft. Am 10. und 11. wird die Martinsmutschel geteilt, nach der Legende vom Mantel.',
    noun: 'Laternenteile',
    items: MARTIN_ITEMS,
  },
  mutscheltag: {
    id: 'mutscheltag',
    name: 'Mutscheltag',
    emoji: MUTSCHEL_ZEICHEN,
    text: 'Am ersten Donnerstag nach Dreikönig würfeln die Reutlinger um Mutscheln. Vier Tage lang gibt es für jede Zunft eine Zacke, und mit allen sechs gehört dir die ganze Mutschel.',
    noun: 'Mutschelzacken',
    items: MUTSCHELTAG_ITEMS,
  },
  geburtstag: {
    id: 'geburtstag',
    name: 'Dorfgeburtstag',
    emoji: '🎂',
    text: 'Am Jahrestag deiner ersten Mutschel feiert dein Dorf Geburtstag. Der Ausrufer blickt zurück, und fünf Wünsche der Bewohner wollen erfüllt sein. Die Woche gilt nur für dich.',
    noun: 'Kerzen',
    items: GEBURTSTAG_ITEMS,
  },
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
    text: 'Eine Woche vor und nach dem ersten Oktobersonntag bringen deine Gebäude Erntegaben ein: Weizen, Honig, Salz, Äpfel und Kürbis. Aus den Gaben bindest du die Erntekrone; was du übrig hast, kannst du im Erntetisch des Klosters teilen.',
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

/** Wissenswertes zu jeder Gabe, wenn sie gefunden ist (kurz, sachlich). */
export const HARVEST_FACTS: Readonly<Record<string, string>> = {
  weizen: 'Weizen wird zu Mehl gemahlen. Die Mühle am Bach treibt der Bach an: Das Wasserrad dreht die Mühlsteine.',
  honig: 'Bienen sammeln Nektar und machen daraus Honig. Ein Bienenvolk fliegt dafür viele tausend Mal aus.',
  salz: 'Salz wird in der Saline aus Sole gesiedet: Das Wasser verdampft, das Salz bleibt zurück – auch auf der Mutschel.',
  aepfel: 'Äpfel reifen im Herbst. Im Klostergarten gab es früher oft alte Sorten, die man noch heute kennt.',
  kuerbis: 'Kürbisse gehören zu den größten Früchten, die in einem Sommer wachsen; man kann sie lange lagern.',
};

/** Ein Band der Erntekrone: Rezept aus Gaben, die Zunft, der es zugutekommt (+5 % für ihre Gebäude), Name. */
export interface CrownBand {
  id: string;
  name: string;
  recipe: Readonly<Record<string, number>>;
  guild: (typeof FEST_GUILDS)[number];
}

/** Fünf Bänder; jedes bleibt für immer und lässt die Gebäude seiner Zunft dauerhaft `CROWN_PERCENT` % mehr backen. */
export const CROWN_BANDS: readonly CrownBand[] = [
  { id: 'krone-1', name: 'Erste Garbe', recipe: { weizen: 3, honig: 1 }, guild: 'miller' },
  { id: 'krone-2', name: 'Honigband', recipe: { honig: 2, salz: 2 }, guild: 'monastery' },
  { id: 'krone-3', name: 'Salzband', recipe: { salz: 3, aepfel: 1 }, guild: 'baker' },
  { id: 'krone-4', name: 'Apfelband', recipe: { aepfel: 2, kuerbis: 2 }, guild: 'merchant' },
  { id: 'krone-5', name: 'Das große Band', recipe: { weizen: 1, honig: 1, salz: 1, aepfel: 1, kuerbis: 1 }, guild: 'court' },
];
export const CROWN_PERCENT = 5;
/** Gaben im Erntetisch, ab denen „Teilen macht reich“ gilt. */
export const SHARE_NEEDED = 5;

/** Maibaum (#956): fertig mit allen sechs Zunftschildern, +3 % auf alle Gebäude. */
export const MAIBAUM_PERCENT = 3;
/** Tag des Maifestes (1 = 25. April), an dem die Spitze „versteckt“ ist: der 30. April. */
export const MAIBAUM_SPITZE_DAY = 6;

/** Partien einer Zunft, ab denen im Maifest das Schild bzw. das vergoldete Schild gilt. */
export const MAY_THRESHOLDS = [3, 9] as const;

/** Zwei Plätze, an denen heute Eier versteckt liegen (aus Fest-Tag und Spielzeit des Festes, überall gleich). */
export function huntSpots(dayOfFest: number, spots = 8): [number, number] {
  const a = ((dayOfFest - 1) * 2) % spots;
  return [a, (a + 1) % spots];
}

/** Narrenregeln des Faschings, eine je Tag (Schmotziger Donnerstag bis Aschermittwoch). Jede macht etwas besser, keine schlechter. */
export interface FoolRule {
  id: string;
  name: string;
  text: string;
}

export const FOOL_RULES: readonly FoolRule[] = [
  { id: 'klick-wiegt', name: 'Klicken wiegt', text: 'Jeder Klick bringt 10 % deiner Produktion zusätzlich.' },
  { id: 'narrenfreiheit', name: 'Narrenfreiheit', text: 'Alle Gebäude backen heute 25 % mehr.' },
  { id: 'zunft-trubel', name: 'Zunft-Trubel', text: 'Zunfttage, die heute beginnen, dauern doppelt so lange.' },
  { id: 'goldener-tag', name: 'Goldener Tag', text: 'Heute dürfen zwei goldene Mutscheln mehr erscheinen.' },
  { id: 'ofenfest', name: 'Ofenfest', text: 'Ofenglut und Flinke Hände der goldenen Mutschel dauern heute doppelt so lange.' },
  { id: 'sauerteig-eile', name: 'Sauerteig-Eile', text: 'Die erste Partie füttert den Sauerteig heute 8 statt 4 Stunden.' },
  { id: 'wissens-tag', name: 'Wissens-Tag', text: 'Backzeit bringt heute doppelt so viel Wissen.' },
];

/** Wer wünscht sich was am Brett des Brezelsonntags: Bestellende in fester Reihenfolge, mit der Zunft, die ihre Lieferung feiert. */
export const ORDERERS: readonly { id: string; name: string; guild: (typeof FEST_GUILDS)[number]; wish: string }[] = [
  { id: 'abbot', name: 'Der Abt', guild: 'monastery', wish: 'Fastenmutscheln fürs Kloster' },
  { id: 'gans', name: 'Bäckerin Gans', guild: 'baker', wish: 'Mutscheln für den Umzug' },
  { id: 'dachs', name: 'Müller Dachs', guild: 'miller', wish: 'Mutscheln für die Mühlknechte' },
  { id: 'fuchs', name: 'Krämerin Fuchs', guild: 'merchant', wish: 'Mutscheln für den Marktstand' },
  { id: 'igel', name: 'Imker Igel', guild: 'innkeeper', wish: 'Mutscheln für die Spielstube' },
  { id: 'king', name: 'König Nobel', guild: 'court', wish: 'Hofmutscheln für die Tafel' },
];

/** Minuten der eigenen Produktion, die die drei Bestellungen eines Tages kosten. */
export const ORDER_MINUTES = [10, 20, 30] as const;
export const ORDER_MIN_COST = 100;
export const ORDER_THRESHOLDS_ALL = ORDER_THRESHOLDS;
