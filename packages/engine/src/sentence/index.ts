/* Im Satz markieren (Notiztyp „Brett & Blatt: Satz“, #2006); Beschreibung in `docs/spiele/werkzeuge-satz.md`. */
export { SENTENCE_GROUPS, SENTENCE_TASKS, type SentenceGroup, type SentenceLabel } from './labels';
export { gapLabel, isWord, MARK_CLOSE, MARK_OPEN, markSentence, parseSentence, rangeLabel, SENTENCE_MAX, SentenceError, type ParsedSentence, type SentenceToken } from './markup';
export { QUESTIONS_PER_SENTENCE, sentenceCard, sentenceProblem, sentenceQuestions, type SentenceQuestion, type SentenceSource } from './questions';
export {
  buildSentenceTask,
  orderSentence,
  reviewSentence,
  SENTENCE_MODES,
  sentenceAnswer,
  sentenceCode,
  sentenceCodeMatches,
  sentenceSolution,
  sentenceSubmit,
  sentenceTargets,
  sentenceToolCode,
  type PlaceState,
  type SentenceMode,
  type SentenceTask,
} from './tool';
