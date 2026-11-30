/*
 * KI-Erstellung von Lernkarten (#1053): Schema, Anweisung und Einlesen liegen seit P4 (#1055) im gemeinsamen Paket
 * (`packages/engine/src/anki/aiLearnGen.ts`), damit der Spieleserver beim Plattform-Schlüssel denselben Auftrag baut.
 */
export { AI_KIND_SPECS, AI_LEARN_KINDS, AI_MAX_CARDS, AI_TOPIC_MAX, cardSummary, learnPrompt, learnSchema, parseLearnCards, type AiLearnKind, type LearnRequest, type ParsedCards } from '@brett-und-blatt/engine';
