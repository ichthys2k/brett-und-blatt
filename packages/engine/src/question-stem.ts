import type { ChoiceItem } from './anki/learnItems';
import { isTextImage } from './anki/learnItems';
import { toolField } from './math/latex';
import type { TypingRule } from './math/textAnswer';

/*
 * Der gemeinsame Fragenkopf (#2216): alles, was zum Zeigen einer Lernfrage gehört (und später zum Tippen bzw. für Antwort-Werkzeuge).
 * Die Quiz-Hülle und alle Quizspiele bauen ihre Fragen daraus, damit nirgends Bild, Zeichnung oder Werkzeug verloren gehen.
 * Achtung Sicht: `info`, `aliases` und `traps` verraten die Lösung und gehören vor der Auflösung nie in eine Sicht.
 */
export interface QuestionStem {
  id: string;
  question: string;
  /** Emoji, Dateiname eines Bildes oder erzeugte Zeichnung (`figur:…`). */
  image?: string;
  info?: string;
  /** Antwort-Werkzeug (#1775) mit eingesetzten Zahlen. Keine Lösung darin. */
  tool?: string;
  /** Antwortform in Worten (Hinweisstufe 1). */
  form?: string;
  /** Hinweis zum Ansatz (Hinweisstufe 2), ohne die Lösung. */
  hint?: string;
  /** Strenge Prüfung getippter Antworten dieser Karte. */
  typing?: TypingRule;
  /** Getippte Antwort muss wie die Lösung geschrieben sein (#1129). */
  strict?: boolean;
  /** Alternativen aus „Auch richtig“, die getippt auch zählen. */
  aliases?: string[];
  /** Sprechbare Teile einer Aufgabe aus einer Vorlage (#1505). */
  speech?: string[];
  /** Fehlerregel je Antwort (#1128), in der Reihenfolge der Antworten des Spiels; „-“ für keine. */
  traps?: string[];
}

/** Der Fragenkopf eines Lerneintrags. `traps` setzt das Spiel selbst, weil es die Antworten mischt. */
export function stemFromChoice(item: ChoiceItem): QuestionStem {
  return {
    id: item.id,
    question: item.question,
    ...(item.image ? { image: item.image } : {}),
    ...(item.info ? { info: item.info } : {}),
    ...toolField(item.tool, item.correct),
    ...(item.form ? { form: item.form } : {}),
    ...(item.hint ? { hint: item.hint } : {}),
    ...(item.typing ? { typing: item.typing } : {}),
    ...(item.strict ? { strict: true } : {}),
    ...(item.aliases?.length ? { aliases: item.aliases } : {}),
    ...(item.speech ? { speech: item.speech } : {}),
  };
}

/**
 * Zeile zum Bild für reine Textflächen (3D-Schild, VR-Tafel): Emoji stehen selbst da, Zeichnungen und Bilddateien
 * lassen sich dort nicht zeigen, ein Hinweis sagt, wo sie zu sehen sind.
 */
export function signImageLines(image: string | undefined): string[] {
  if (!image) return [];
  return [isTextImage(image) ? image : '🖼️ Frage mit Bild – zu sehen in der flachen Ansicht'];
}
