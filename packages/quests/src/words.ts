/*
 * Englische Wörter zum Kennenlernen: Vor einer Abfrage sieht man jedes Wort einmal mit Bild, Bedeutung und Aussprache.
 * `picture` ist der Name eines Bildes oder `uhr:<Stunde>:<Minute>`; beides zeichnet die Oberfläche selbst (`WordCards.tsx`).
 */
export interface StoryWord {
  en: string;
  de: string;
  picture: string;
}

/** Schlüssel `<Kapitel>:<Schritt>`: Dort stehen die Wörter vor der ersten Aufgabe oder Tat. */
export const STORY_WORDS: Readonly<Record<string, readonly StoryWord[]>> = {
  'botschaft:finale': [
    { en: 'bell', de: 'Glocke', picture: 'glocke' },
    { en: 'bridge', de: 'Brücke', picture: 'bruecke' },
    { en: 'tower', de: 'Turm', picture: 'turm' },
  ],
  'wegweisung:auftrag': [
    { en: 'turn left', de: 'nach links', picture: 'links' },
    { en: 'turn right', de: 'nach rechts', picture: 'rechts' },
    { en: 'go straight on', de: 'geradeaus', picture: 'geradeaus' },
  ],
  'turmuhr:auftrag': [
    { en: 'quarter past two', de: 'Viertel nach zwei', picture: 'uhr:2:15' },
    { en: 'half past two', de: 'halb drei', picture: 'uhr:2:30' },
    { en: 'quarter to three', de: 'Viertel vor drei', picture: 'uhr:2:45' },
  ],
  'rucksack:auftrag': [
    { en: 'sun', de: 'Sonne', picture: 'sonne' },
    { en: 'cold', de: 'kalt', picture: 'kalt' },
    { en: 'food', de: 'Essen', picture: 'essen' },
    { en: 'gloves', de: 'Handschuhe', picture: 'handschuhe' },
    { en: 'hiking boots', de: 'Wanderschuhe', picture: 'schuhe' },
    { en: 'warm jacket', de: 'warme Jacke', picture: 'jacke' },
  ],
};

/** Bild neben der Frage, Schlüssel `<Kapitel>:<Aufgabe>`. */
export const TASK_PICTURES: Readonly<Record<string, string>> = {
  'botschaft:bell': 'glocke',
  'botschaft:bridge': 'bruecke',
  'botschaft:tower': 'turm',
  'wegweisung:straight': 'geradeaus',
  'wegweisung:left': 'links',
  'rucksack:gloves': 'handschuhe',
  'rucksack:boots': 'schuhe',
  'rucksack:warm': 'jacke',
};
