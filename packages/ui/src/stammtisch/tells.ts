/**
 * Marotten des Märchenstammtischs (#1069, F3): Gesten, mit denen eine Figur ihre Handstärke verrät – nicht immer
 * zuverlässig (Standard 75 %). Die Stärke kommt aus der Sicht der Figur selbst (`GameUi.figureStrength`), nie aus
 * fremden Karten. Gesten stehen zwischen *Sternchen* und werden kursiv gezeigt, nicht gesprochen.
 * Grundlage: Abschnitt 4 im Konzept `docs/spiele/maerchenstammtisch.md`.
 */
export interface FigureTells {
  /** Gesten bei starker Hand. */
  strong: readonly string[];
  /** Gesten bei schwacher Hand. */
  weak: readonly string[];
  /** Kurze Erklärung für den Steckbrief (Lernhilfe). */
  hint: string;
}

export const FIGURE_TELLS: Readonly<Record<string, FigureTells>> = {
  muenchhausen: {
    strong: ['*erzählt eine besonders unglaubliche Geschichte*', '*setzt zu einer Geschichte über den Mond an*'],
    weak: ['*erzählt eine ganz gewöhnliche Geschichte*', '*zwirbelt nachdenklich den Bart*'],
    hint: 'Je unglaublicher seine Geschichte, desto besser seine Karten.',
  },
  rotkaeppchen: {
    strong: ['*stellt den Korb auf den Tisch*', '*schiebt den Korb ein Stück nach vorn*'],
    weak: ['*hält den Korb fest*', '*drückt den Korb an sich*'],
    hint: 'Steht der Korb auf dem Tisch, ist sie stark; hält sie ihn fest, eher nicht.',
  },
  wolf: {
    strong: ['*leckt sich die Lefzen*', '*leckt sich genüsslich das Maul*'],
    weak: ['*der Magen knurrt*', '*der Magen knurrt laut*'],
    hint: 'Leckt er sich die Lefzen, hat er etwas; knurrt der Magen, eher nicht.',
  },
  rumpelstilzchen: {
    strong: ['*hüpft auf dem Stuhl*', '*hüpft und kichert*'],
    weak: ['*sitzt ganz still*', '*zupft am Bart und murmelt*'],
    hint: 'Hüpft er auf dem Stuhl, sind seine Karten gut.',
  },
  schulz: {
    strong: ['*stützt sich lässig auf den Spieß*', '*lehnt sich entspannt an den Spieß*'],
    weak: ['*umklammert den Spieß*', '*hält den Spieß ganz fest*'],
    hint: 'Stützt er sich lässig auf den Spieß, ist er stark; umklammert er ihn, schwach.',
  },
  seehas: {
    strong: ['*stellt die Ohren auf*', '*Ohren nach oben, Nase wackelt*'],
    weak: ['*wackelt mit der Nase*', '*Ohren flach, Nase wackelt*'],
    hint: 'Die Nase wackelt immer. Stellt er die Ohren auf, ist er stark.',
  },
  eulenspiegel: {
    strong: ['*betrachtet sich zufrieden im Spiegel*', '*zwinkert seinem Spiegelbild zu*'],
    weak: ['*hält den Spiegel der Eule hin*', '*dreht den Spiegel zur Wand*'],
    hint: 'Sieht er sich selbst im Spiegel an, ist er mit seinen Karten zufrieden.',
  },
  frauholle: {
    strong: ['*schüttelt das Kissen kräftig – draußen schneit es dicht*', '*schüttelt die Betten, dass die Federn fliegen*'],
    weak: ['*klopft das Kissen nur sacht*', '*streicht das Kissen glatt*'],
    hint: 'Je fester sie das Kissen schüttelt, desto besser ihre Karten.',
  },
  kater: {
    strong: ['*schnurrt zufrieden*', '*streicht sich elegant über die Schnurrhaare*'],
    weak: ['*putzt seine Stiefel*', '*poliert eifrig die Stiefelspitze*'],
    hint: 'Putzt er die Stiefel, blufft er meistens.',
  },
  mephisto: {
    strong: ['*der Pudel unterm Tisch schläft friedlich*', '*rollt den Vertrag zufrieden zusammen*'],
    weak: ['*der Pudel unterm Tisch knurrt*', '*der Pudel knurrt leise*'],
    hint: 'Knurrt der Pudel unterm Tisch, blufft Mephisto („des Pudels Kern“).',
  },
  faust: {
    strong: ['*murmelt Formeln*', '*rechnet leise und nickt*'],
    weak: ['*seufzt: „Habe nun, ach!“*', '*schließt seufzend das Buch*'],
    hint: 'Murmelt er Formeln, ist er stark; seufzt er „Habe nun, ach!“, eher nicht.',
  },
};

/** Wie oft eine Marotte stimmt. */
export const TELL_RELIABILITY = 0.75;
/** Wie oft eine Figur am Zug eine Marotte zeigt: gewöhnlich bzw. nach einem Kakao beim Wirt. */
export const TELL_CHANCE = { normal: 0.4, cocoa: 0.8 } as const;

/**
 * Wählt die Geste einer Figur für eine Handstärke zwischen 0 und 1: nur bei deutlich starker (ab 0,62) oder schwacher
 * Hand (bis 0,38), sonst `null`. Mit Wahrscheinlichkeit `1 − reliability` zeigt die Figur das Gegenteil.
 */
export function pickTell(figure: string, strength: number, random: () => number = Math.random, reliability = TELL_RELIABILITY): string | null {
  const tells = FIGURE_TELLS[figure];
  if (!tells || !Number.isFinite(strength)) return null;
  const truth = strength >= 0.62 ? 'strong' : strength <= 0.38 ? 'weak' : null;
  if (!truth) return null;
  const shown = random() < reliability ? truth : truth === 'strong' ? 'weak' : 'strong';
  const pool = tells[shown];
  return pool[Math.floor(random() * pool.length)] ?? null;
}

/** Zerlegt eine Zeile in Text und Gesten (`*…*`) für die kursive Darstellung. */
export function chatParts(text: string): { text: string; gesture: boolean }[] {
  return text
    .split(/(\*[^*]+\*)/g)
    .filter((part) => part !== '')
    .map((part) => (part.startsWith('*') && part.endsWith('*') && part.length > 2 ? { text: part.slice(1, -1), gesture: true } : { text: part, gesture: false }));
}
