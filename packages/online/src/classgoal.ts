/*
 * Gemeinsames Klassenziel von Brezelbach (#857, Plan `docs/spiele/brezelbach.md` Phase 4): Jede Partie und Lernrunde eines
 * Mitglieds trägt Backzeit zu einem Fortschrittsbalken der Klasse bei – kooperativ statt Wettbewerb. Der Server kennt nur
 * eine Summe in Sekunden und je Mitglied einen nur wachsenden Beitrag (Datenschutz-Entscheidungen: Plan Abschnitt 7a).
 */

export interface ClassGoalDef {
  id: string;
  name: string;
  emoji: string;
  /** Satz für Anzeige und Feier. */
  text: string;
  /** So viel Backzeit (Sekunden) braucht das Ziel je Mitglied der Klasse. */
  perMemberSeconds: number;
}

export const CLASS_GOALS: readonly ClassGoalDef[] = [
  { id: 'hofbaeckerei', name: 'Die Hofbäckerei', emoji: '👑', text: 'Unsere Klasse baut die Königliche Hofbäckerei.', perMemberSeconds: 2 * 3600 },
  { id: 'dorffest', name: 'Das Dorffest', emoji: '🎪', text: 'Unsere Klasse richtet das große Dorffest von Mutschelland aus.', perMemberSeconds: 4 * 3600 },
  { id: 'drachenofen', name: 'Der Drachenofen', emoji: '🐉', text: 'Unsere Klasse heizt dem Ofendrachen den größten Ofen des Landes ein.', perMemberSeconds: 8 * 3600 },
];

export const classGoalById = (id: unknown): ClassGoalDef | undefined => CLASS_GOALS.find((goal) => goal.id === id);

/** Ein Beitrag darf höchstens so viel Backzeit auf einmal bringen (eine Partie bringt höchstens knapp 30 Minuten). */
export const CLASS_GOAL_MAX_STEP_SECONDS = 30 * 60;

/** Ein Mitglied kann an einem Tag (UTC) höchstens so viel beitragen: die Tagesration von Brezelbach. */
export const CLASS_GOAL_MAX_DAY_SECONDS = 3 * 3600;

/** Das Ziel einer Klasse in der Sicht eines Mitglieds. */
export interface ClassGoalView {
  id: string;
  /** Beitrag der ganzen Klasse (Sekunden). */
  sum: number;
  /** So viel braucht das Ziel (Sekunden, nach Zahl der Mitglieder). */
  target: number;
  /** Wann es erreicht wurde (ms), sonst fehlt der Wert. */
  reachedAt?: number;
  /** Mein eigener Beitrag (Sekunden). */
  mine: number;
}
