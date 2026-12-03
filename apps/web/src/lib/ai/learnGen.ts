/*
 * KI-Erstellung von Lernkarten (#1053): Schema, Anweisung und Einlesen liegen seit P4 (#1055) im gemeinsamen Paket
 * (`packages/engine/src/anki/aiLearnGen.ts`), damit der Spieleserver beim Plattform-Schlüssel denselben Auftrag baut.
 */
export {
  AI_CONVERSIONS,
  AI_DEFAULT_MIX,
  AI_KIND_SPECS,
  AI_LEARN_KINDS,
  AI_MAX_CARDS,
  AI_TOPIC_MAX,
  addAiCards,
  arithmeticWarning,
  cardSummary,
  convertAiCard,
  learnJob,
  learnPrompt,
  learnSchema,
  mixCounts,
  parseLearnAnswer,
  parseLearnCards,
  type AiCard,
  type AiLearnKind,
  type AiMix,
  type AiMode,
  type LearnRequest,
  type ParsedCards,
} from '@brett-und-blatt/engine';
