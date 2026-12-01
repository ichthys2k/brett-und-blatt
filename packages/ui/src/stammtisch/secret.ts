/**
 * Das Geheimnis des Gastgebers (#1069, F6; Entscheidungen Cornelius 1.12.2026): Jeder gewonnene Abend am
 * Märchenstammtisch zählt. Nach 1, 3, 6, 10 und 15 Siegen verrät der Gastgeber ein Stück mehr; die ersten vier Schritte
 * öffnen je einen Raum, der letzte lüftet seinen Namen. Bis dahin heißt er am Tisch nur „Der Gastgeber“.
 */
export interface Room {
  id: string;
  name: string;
}

/** Räume des Stammtischs; der Gewölbekeller ist immer offen. */
export const ROOMS: readonly Room[] = [
  { id: 'keller', name: 'Gewölbekeller' },
  { id: 'maerchenwald', name: 'Märchenwald' },
  { id: 'hexenkueche', name: 'Hexenküche' },
  { id: 'kyffhaeuser', name: 'Kyffhäuser' },
  { id: 'rheinfelsen', name: 'Rheinfelsen' },
];

export interface SecretStep {
  /** So viele gewonnene Abende braucht der Schritt. */
  wins: number;
  /** Was der Gastgeber dann sagt. */
  line: string;
  /** Raum, den der Schritt öffnet. */
  room?: string;
  /** Der Gastgeber nennt seinen Namen. */
  reveal?: boolean;
}

export const SECRET_STEPS: readonly SecretStep[] = [
  { wins: 1, room: 'maerchenwald', line: 'Ihr fragt, wer ich bin? Ein Gastgeber. Mehr müsst Ihr nicht wissen. Noch nicht. Beim nächsten Mal decke ich den Tisch im Märchenwald – wenn Ihr wollt.' },
  { wins: 3, room: 'hexenkueche', line: 'Habt Ihr Euch nie gefragt, warum ich so gern zähle? Chips, Augen, Würfel. Alles muss gezählt werden. Die Hexenküche steht Euch jetzt offen. Sie ist aus Lebkuchen.' },
  { wins: 6, room: 'kyffhaeuser', line: 'Einst hat mich eine Prinzessin hereingelegt. Sie ließ mich Rüben zählen und lief davon. Seitdem zähle ich genauer. Im Kyffhäuser schläft ein alter Freund – dort dürft Ihr nun auch spielen.' },
  { wins: 10, room: 'rheinfelsen', line: 'Ich komme aus den Bergen, aus dem Riesengebirge. Dort kennt man mich unter einem Namen, den ich nicht gern höre. Der Rheinfelsen ist jetzt Euer – grüßt die Dame mit dem goldenen Kamm.' },
  { wins: 15, reveal: true, line: 'Nun gut. Ihr habt es Euch verdient. Man nennt mich Rübezahl. Sagt es nicht weiter – und kommt wieder, wenn die Kerzen brennen.' },
];

/** Der Schritt, der mit genau dieser Zahl von Siegen erreicht wird, sonst `null`. */
export const secretStepAt = (wins: number): SecretStep | null => SECRET_STEPS.find((s) => s.wins === wins) ?? null;

/** Wie viele Schritte erreicht sind. */
export const secretStepsReached = (wins: number): number => SECRET_STEPS.filter((s) => wins >= s.wins).length;

/** Siege bis zum nächsten Schritt, `null` wenn alles gelüftet ist. */
export function winsToNextStep(wins: number): number | null {
  const next = SECRET_STEPS.find((s) => wins < s.wins);
  return next ? next.wins - wins : null;
}

/** Räume, die offen sind. */
export function unlockedRooms(wins: number): string[] {
  return ['keller', ...SECRET_STEPS.filter((s) => s.room && wins >= s.wins).map((s) => s.room!)];
}

/** So heißt der Gastgeber am Tisch. */
export const hostName = (wins: number): string => (SECRET_STEPS.some((s) => s.reveal && wins >= s.wins) ? 'Rübezahl' : 'Der Gastgeber');
