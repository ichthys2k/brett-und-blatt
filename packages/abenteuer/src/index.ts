/** Regelkern von „Der Weg zum Drachenei“ (#2184): eine Begegnung für 1 bis 4 Personen. */
export * from './types';
export { CARDS, cardDef } from './cards';
export { HEROES } from './heroes';
export { OPPONENTS, GROUPS } from './opponents';
export { applyMove, canPay, createEncounter, foeMove, legalMoves, modified, result, HAND_LIMIT, HAND_SIZE, MAX_ROUNDS, RETURN_COURAGE } from './encounter';
export { playerView } from './view';
export { rewardOffer } from './rewards';
export { cardText, describeMove, foeName, intentEffects, intentText, STATUS_NAMES, TYPE_NAMES } from './text';
export { stageActions, type StageAction } from './stage';
export { botMove } from './bot';
