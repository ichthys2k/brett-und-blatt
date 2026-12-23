/** Regelkern von „Der Weg zum Drachenei“ (#2184): Begegnung und Lauf für 1 bis 4 Personen. */
export * from './types';
export { CARDS, cardDef, isUpgraded, UPGRADE_MARK } from './cards';
export { HEROES } from './heroes';
export { OPPONENTS, GROUPS } from './opponents';
export { applyMove, canPay, createEncounter, foeMove, legalMoves, modified, reserveCap, result, HAND_LIMIT, HAND_SIZE, MAX_ROUNDS, RETURN_COURAGE } from './encounter';
export { playerView, sampleHidden } from './view';
export { rewardOffer } from './rewards';
export { cardText, describeMove, foeName, intentEffects, intentText, snackText, STATUS_NAMES, TYPE_NAMES } from './text';
export { stageActions, type StageAction } from './stage';
export { botMove } from './bot';
export { KEEPSAKES, keepsakeDef, SNACKS, snackDef, SNACK_SLOTS } from './items';
export { EVENTS, type Boon, type EventDef, type EventOption } from './events';
export { MAP_ROWS, NODE_NAMES, type MapNode, type NodeType } from './map';
export { ACTS, BALANCE, FIGHTS, FIGHTS_ACT2, FIGHTS_ACT3, GUARDIANS, type FightKind } from './balance';
export {
  createRun, loadRun, openNodes, nodeById, currentSeats, fightKind, sampleRunHidden, MAX_PLAYERS, RUN_RULES_VERSION,
  legalMoves as runLegalMoves, applyMove as runApplyMove, playerView as runPlayerView, result as runResult,
  type Offer, type Shop, type RunConfig, type RunEvent, type RunMove, type RunPhase, type RunPhaseView, type RunPlayer, type RunSource, type RunState, type RunStep, type RunView,
} from './run';
export { describeRunMove } from './runText';
export { runBotMove } from './runBot';
export * from './tower';
