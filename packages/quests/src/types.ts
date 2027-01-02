// Datenmodell des Questsystems (Vorhaben #1648, Plan: docs/spiele/quests.md).
// Bewusst ohne Felder für Serien, Strafen, Verfall von Belohnungen, Zufall oder Kauf.

/** Ein Ereignis, das Quests zählen lassen. Quests lesen nie den Zustand eines Spiels. */
export type QuestEvent =
  | {
      kind: 'gameFinished';
      at: number;
      gameId: string;
      mode: 'solo' | 'bots' | 'hotseat' | 'online' | 'tournament';
      outcome: 'win' | 'draw' | 'loss';
      rated: boolean;
      botLevel?: 'easy' | 'medium' | 'hard';
    }
  /** `topic`: Schlüssel des Themas aus `topicKey` (nie der Stoff selbst, nie die Frage oder Antwort). */
  | { kind: 'answerCorrect'; at: number; packId?: string; topic?: string; gameId?: string }
  | { kind: 'worldEvent'; at: number; worldId: string; name: string; count?: number }
  | { kind: 'familyConfirmed'; at: number; questId: string }
  /** Ein Schloss einer Rätselkette ist aufgegangen (#1770); `lock` zählt ab 1. Nie ein Fehlversuch, nie eine Zeit. */
  | { kind: 'lockOpened'; at: number; chainId: string; lock: number }
  /** Eine Kundin oder ein Kunde am Brezelstand wurde richtig bedient (#1769): Summe und Wechselgeld stimmen. Nie ein Fehlversuch, nie eine Zeit. */
  | { kind: 'customerServed'; at: number; stand: string }
  /** Ein Tier ist auf die Stillarbeits-Wiese gekommen (#1771). Nie Lautstärke, nie Zeit, nie ein Kind. */
  | { kind: 'animalCame'; at: number; meadow: string };

export type BotLevel = 'easy' | 'medium' | 'hard';

/** Welche Ereignisse für ein Ziel zählen. */
export type GoalMatch =
  | {
      kind: 'gameFinished';
      gameIds?: string[];
      modes?: string[];
      outcome?: 'win';
      rated?: true;
      /** Mindeststufe des Bots: `medium` erfüllen medium und hard. */
      minBotLevel?: 'medium' | 'hard';
    }
  | { kind: 'answerCorrect'; packId?: string; topic?: string; /** Eines dieser Themen. */ topics?: string[]; /** Nur in diesen Spielen (der Karteikasten hat keines). */ gameIds?: string[] }
  | { kind: 'worldEvent'; worldId?: string; name: string }
  | { kind: 'familyConfirmed' }
  | { kind: 'lockOpened'; chainId: string; lock?: number }
  | { kind: 'customerServed'; stand: string }
  | { kind: 'animalCame'; meadow: string };

export interface QuestGoal {
  /** Eindeutig innerhalb der Quest. */
  id: string;
  /** Anzeigetext, z. B. „Spiele 3 verschiedene Spiele“. */
  text: string;
  match: GoalMatch;
  /** Soll, mindestens 1. */
  target: number;
  /** Nur verschiedene Spiele zählen. */
  /** Nur verschiedene Spiele (`gameId`) bzw. Themen (`topic`, nur bei `answerCorrect`) zählen. */
  distinct?: 'gameId' | 'topic';
}

export type QuestReward =
  | { kind: 'backzeit'; minutes: number } // 1–60, gegen die Tagesration
  | { kind: 'figurePart'; part: string } // Teil-ID aus dem Laden
  | { kind: 'stamp'; name: string }; // reine Anzeige

export interface QuestDef {
  /** Muster `/^[a-z0-9:-]{1,60}$/`. */
  id: string;
  title: string;
  text: string;
  /** Auftraggeber, z. B. „Der Ausrufer“. */
  giver?: string;
  source: 'builtin' | 'herald' | 'class' | 'family' | 'honor' | 'custom';
  /** Verbindlich vergeben und gekennzeichnet („von der Lehrkraft“, „von zu Hause“). */
  binding?: { by: 'teacher' | 'family'; label: string };
  /** Alle Ziele müssen erfüllt sein. */
  goals: QuestGoal[];
  order?: 'any' | 'sequence';
  /** Nur ein Angebot, nie ein Verlust; abgeschlossene Quests bleiben. */
  window?: { from?: number; until?: number };
  /** Quest-IDs, die vorher fertig sein müssen. */
  requires?: string[];
  /** Gemeinsame Quest (Q6, #1658): das Soll gilt für die Gruppe (Summe der Beiträge); angezeigt wird nur die Summe, nie ein Beitrag je Kind. */
  coop?: { scope: 'class' | 'family' };
  /** Eine Belohnung oder eine Auswahl. */
  rewards?: QuestReward[];
  /** `true`: Das Kind wählt genau eine aus `rewards` (2–3 Stück). */
  rewardChoice?: boolean;
}

export interface GoalProgress {
  n: number;
  /** Bereits gezählte Spiele bzw. Themen-Schlüssel bei `distinct` (höchstens 100). */
  seen?: string[];
}

/** Quest-Stand je Pass. Zähler wachsen nur. */
export interface QuestState {
  version: 1;
  /** questId → goalId → Zähler */
  progress: Record<string, Record<string, GoalProgress>>;
  /** questId → Zeitpunkt des Abschlusses (bleibt). */
  done: Record<string, number>;
  /** questId → Index der gewählten Belohnung. */
  claimed: Record<string, number>;
  /** questId → Zeitpunkt, zu dem die Backzeit-Belohnung gebucht wurde (Q2.3); fehlt, solange nichts gebucht ist. */
  paid?: Record<string, number>;
  /** Quest-Buch ausgeblendet. */
  hidden?: boolean;
}

export type QuestStatus = 'locked' | 'open' | 'done' | 'expired-offer';

export interface QuestGoalView {
  id: string;
  text: string;
  n: number;
  target: number;
}

export interface QuestView {
  status: QuestStatus;
  goals: QuestGoalView[];
}
