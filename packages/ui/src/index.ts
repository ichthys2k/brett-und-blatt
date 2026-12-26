export type { AlbumItem, AlbumSpec, BoardProps, GameUi, QuietTable, QuietTableFigure } from './types';
export * from './stammtisch';
export { GameMenuProvider, GameMenuSection, useGameMenu } from './gameMenu';
export { DrawOfferBar, type DrawOfferBarProps } from './DrawOfferBar';
export { FitBox } from './FitBox';
export { RoundClock } from './RoundClock';
export { SharedGoalBar } from './SharedGoalBar';
export { loadKatex, math, MathText, renderTex, useKatex, type MathTextProps } from './math/MathText';
export { registerSpeech, registerSpeechSequence, registerSpeechTask, speakUiSequence, speakUiTask, speakUiText, speechMode, type SpeakFn, type SpeakSequenceFn, type SpeakTaskFn } from './speech';
export { SpeakButton, answerPartKind, answerSpeechParts, optionOfPart, questionSpeechParts, useSpokenParts } from './SpeakButton';
export { isMathFigure, LearnFigure, type LearnFigureProps } from './math/LearnFigure';
export { QuestionMedia, QuestionStem, type QuestionMediaProps, type QuestionStemProps } from './QuestionStem';
export * from './QuestionAnswer';
export { GridBoard, type GridBoardProps } from './GridBoard';
export {
  AVATAR_FRAMES,
  AVATAR_FRAME_IDS,
  avatarImageOf,
  frameImageOf,
  frameScale,
  isAvatarFrame,
  renderAvatar,
  setAvatarImageResolver,
  setAvatarRenderer,
  setFrameImageResolver,
  type AvatarFrameId,
} from './avatarRenderer';
export { paperChess, paperDuck, paperHare, paperMarble, paperMole, paperTurnip, paperPawn, paperSvg, paperUri, type PaperChessType } from './pieces/paper';
export { TintFilter, TintFilters, tintFilter, tintId } from './pieces/tint';
export {
  BOARD_3D_DEFAULT_ON,
  BOARD_3D_GAMES,
  prefersReducedMotion,
  setBoard3D,
  setBoard3DUnavailable,
  setTable3DFigureSet,
  useBoard3D,
  useBoard3DUnavailable,
  usePhysics3DActive,
  usePrefersReducedMotion,
  useTable3DFigureSet,
  type Table3DFigureSet,
} from './pieces/board3d';
export { BOARD_STYLE_GAMES, BOARD_STYLE_IDS, BOARD_STYLE_LABELS, DEFAULT_BOARD_STYLE, reloadBoardStyle, resolveBoardStyle, setBoardStyle, useBoardStyle, type BoardStyleId } from './pieces/boardStyle';
export { PIECE_SET_DEFAULTS, PIECE_SET_IDS, PIECE_SET_LABELS, chosenPieceSet, reloadPieceSets, resolvePieceSet, setPieceImageResolver, setPieceSet, usePieceSet, type PieceSetId } from './pieces/pieceSets';
export { ClockRing, PlayerChip, formatClock, type PlayerChipProps } from './PlayerChip';
export { clockTone, type ClockTone } from './clockTone';
export { PlayerShield, SHIELD_MAX_PORTRAIT, shieldWidth, type PlayerShieldProps } from './PlayerShield';
export { NetBoard, type NetBoardProps } from './NetBoard';
export { useElementSize } from './useElementSize';
export { SEAT_SHIELD_SIZE, SeatRingScaleContext, ownSeatScale, seatRingScale, useSeatRingScale, type SeatRingScale } from './SeatRingScale';
export { SEAT_RING_POKER_CROWDED_MIN_WIDTH, SEAT_RING_POKER_MIN_WIDTH, SEAT_RING_WIDE_MAX_SEATS, SeatRing, seatRingFits, seatRingPosition, type SeatRingFitOptions, type SeatRingProps } from './SeatRing';
export { COMPACT_SHORT_SIDE, TABLE_BAR_HEIGHT, sideBarWidth, sideShieldSize, tableLayout, type TableLayout, type TableLayoutInput, type TableMode } from './tableLayout';
export { useCallDeadline } from './useCallDeadline';
export { LastTrickButton, type LastTrickButtonProps, type LastTrickPlay } from './cards/LastTrick';
export { cardSuitColor, PlayingCard, SuitShape, type DeckStyle, type PlayingCardProps } from './cards/PlayingCard';
export {
  CardBack,
  DEFAULT_CREST_SPEC,
  type CardBackId,
  type CardBackProps,
  type CardSize,
  type PlayerCrestData,
} from './cards/CardBack';
export {
  resolveSharedCardBack,
  type SharedCardBackOptions,
} from './cards/sharedCardBack';
export {
  CardCosmeticsProvider,
  cardOverrideOf,
  DEFAULT_CARD_COSMETICS,
  getNoteField,
  useCardCosmetics,
  useCardOverride,
  type CardCosmetics,
  type CardCosmeticsProviderProps,
} from './cards/CardCosmeticsContext';
export {
  GameCard,
  type GameCardAnkiSide,
  type GameCardBadge,
  type GameCardProps,
  type GameCardRuntimeBadge,
} from './cards/GameCard';
export { setCardPortraits, useCardPortraits } from './cards/portraits';
export { isPaintedCardBack, PAINTED_CARD_BACK_IDS, paintedCardBackFile, paintedCardBackUrl, type PaintedCardBackId } from './cards/paintedBacks';
export { RoundFrame, RoundStandings, RoundWall, type RoundFrameProps } from './classroom/RoundFrame';
export { TRICK_HAND_MIN_STEP, TrickTable, trickHandCardWidth, useTrickDisplay, type TrickTableProps, type TrickTableSlot } from './cards/TrickTable';
export { CardFan, fanLayout, type CardFanProps, type FanLayout } from './cards/CardFan';
export { applyManualOrder, arrangeTap, HAND_SORT_LABELS, HAND_SORTS, moveBefore, moveTo, type HandItem, type HandSort } from './cards/handOrder';
export { HandSortBar, type HandSortBarProps } from './cards/HandSortBar';
export { arrangeLabel, useHandOrder, useMovedFocus, type UseHandOrderOptions } from './cards/useHandOrder';
export { useTrickHand, TrickHandSortBar } from './cards/TrickHandSort';
export { ContentCard, type ContentCardProps } from './cards/ContentCard';
export { usePointerDrag } from './dnd/usePointerDrag';
export { svgDelta } from './dnd/svgDelta';
export { dragTilt } from './dnd/dragTilt';
export { useSpawnAnimation, type SpawnAnimationOptions } from './dnd/useSpawnAnimation';
export { useGridMoveAnimation, type UseGridMoveAnimationOptions, type MoveAnimationItem, type CellSlideProps, type ActiveSlide } from './dnd/useGridMoveAnimation';
export type { DragState, Point, PointerDragControls, UsePointerDragOptions } from './dnd/types';
export {
  DEFAULT_SOUND_SETTINGS,
  SoundPlayer,
  soundCatalog,
  soundDuration,
  soundFiles,
  soundsForEvents,
  soundsToPreload,
  hapticsForEvents,
  type HapticMap,
  type HapticPattern,
  type SoundMap,
  type SoundName,
  type SoundSettings,
  type SpeechMode,
  soundSettingsFrom,
  type SoundSpec,
  eventsOfSeats,
} from './audio/sound';
export { playTones, stopTones } from './audio/tones';
export {
  DEFAULT_MUSIC_PREFS,
  defaultPlaylist,
  MusicPlayer,
  musicTracks,
  pickTrack,
  playableTracks,
  playlists,
  seasonPlaylists,
  seasonTracks,
  playlistTracks,
  variantPlaylist,
  lobbyTracks,
  placeTracks,
  LOBBY_PLAYLIST,
  inPlaylist,
  type MusicPrefs,
  type MusicTrack,
  type Playlist,
} from './audio/music';
export * from './audio/ambience';
export { DIE_ROLL_MS, Die3D, useRollCounter, type Die3DProps } from './dice/Die3D';
export { WordInput, type WordInputProps } from './words/WordInput';
export { ScorePop, useEventCounter, useLatestEvent, type ScorePopProps } from './effects/ScorePop';
export { PlayerCrest, CREST_ORNAMENT_MIN_SIZE, type PlayerCrestProps } from './crest/PlayerCrest';
export { PackPicker, LIBRARY_KEY, LEARN_KEY, setImportedPairsSource, importedDeckName, type ImportedPairs } from './packs/PackPicker';
export { TypedAnswer } from './packs/TypedAnswer';
export { OwnContentLockContext, useOwnContentLocked } from './packs/ownContent';
export * from './answerTools';
export { classifyLearnItem, compareTopics, filterLevel, learnTopics, LEARN_LEVELS, levelsOf, NO_SUBJECT, topicChoiceItems, topicGroup, topicLabel, topicSources, type LearnLevel, type LearnTopic, type TopicInfo, type TopicPart } from './packs/learnTopics';
export { LearnPicker, setLearnSources, setLearnCatalog, type LearnCatalog, learnChoiceItems, loadLearnMappings, saveLearnMappings, setPendingLearnChoice, pendingChoice, learnSampleNote, LEARN_MAPPING_KEY, type LearnSource } from './packs/LearnPicker';
export {
  RoundSummary,
  calculateRanks,
  type RoundSummaryPlayer,
  type RoundSummaryProps,
} from './RoundSummary';
export { LastScoreButton, ScoreSheet, signed, type ScoreRow, type ScoreSection } from './ScoreSheet';
export { useLongPress } from './dnd/useLongPress';
export {
  CardInspectProvider,
  INSPECT_FLOAT_MIN_WIDTH,
  INSPECT_HOVER_DELAY_MS,
  INSPECT_PRESS_MS,
  InspectBody,
  useInspect,
  useInspectProps,
  type InspectApi,
  type InspectContent,
  type InspectExtraProps,
  type InspectImage,
  type InspectKeyword,
  type InspectOptions,
  type InspectSource,
  type InspectStat,
} from './inspect/CardInspect';
export { INSPECT_EDGE, inspectPosition, type InspectPlacement, type InspectRect } from './inspect/inspectPosition';
export {
  applyDeadzone,
  createRepeatTracker,
  keyboardEventToIntent,
  readGamepadRawState,
  type ControlMode,
  type GamepadSnapshot,
  type InputIntent,
  type InputSourceMode,
  type RawGamepadState,
  type RepeatTracker,
} from './input/gamepadMapping';
export {
  findNextFocusTarget,
  pickZoneEntryTarget,
  type FocusCandidate,
  type NavDirection,
  type NavOptions,
  type NavRect,
} from './input/spatialNav';
export { stepCarousel, type MoveCarouselItem } from './input/moveCarousel';
export {
  INITIAL_SCAN_STATE,
  stepScanAdvance,
  stepScanBack,
  stepScanSelect,
  type ScanState,
} from './input/scanEngine';
export { triggerGamepadHaptic } from './input/gamepadHaptics';
export {
  DEFAULT_INPUT_SETTINGS,
  InputProvider,
  useDirectGamepad,
  useInputContext,
  useInputIntent,
  useInputSource,
  useWorldIntentGuard,
  type DirectGamepadHandler,
  type DirectGamepadSample,
  type HotSeatControllerMode,
  type InputIntentHandler,
  type InputProviderProps,
  type InputSettings,
} from './input/InputContext';
export { FocusZone, GlobalSpatialNavigator, collectFocusableCandidates, type FocusZoneProps } from './input/FocusZone';
export { ButtonPrompt, DEFAULT_PROMPTS, PromptProvider, usePromptItems, type ButtonPromptProps, type PromptItem } from './input/ButtonPrompt';
export { pushPrompt, removePrompt, topPrompt, type PromptEntry } from './input/promptStack';
export { ScanOverlay } from './input/ScanOverlay';
export { ModalFocusManager, topModal } from './input/ModalFocus';
export { isCloseLabel, pickModalEntry } from './input/modalFocus';
export { VirtualKeyboard } from './input/VirtualKeyboard';
export { SoftCursor } from './input/SoftCursor';
export { MoveCarouselBar, type MoveCarouselBarProps } from './input/MoveCarouselBar';

export * from './konsole';
export * from './RoundSeries';
export { ChargeBody, type ChargeBodyProps } from './learn/ChargeBody';
export { ChargeDialog } from './learn/ChargeDialog';
export { withQuizUi, QuizDock, QuizPanel, feedbackTexts } from './packs/withQuizUi';
export * from './icons';
export { figureReduced, setFigureCalm } from './figure/calm';
export { PlayerFigure, clampFigureRate, clipKeyframes, mountedClip, playedClip, playFigureClip, scheduleFigureEvents, settleFigure, settleTracks, showKeyframes, type PlayerFigureProps } from './figure/PlayerFigure';
export { gazeOffset, GAZE_MAX } from './figure/gaze';
export { SeatCompanion } from './figure/SeatCompanion';
export { nextIdleClip, useFigureIdle, type FigureIdleOptions, type FigureIdleState } from './figure/useFigureIdle';
export { useFigureWalk, walkPlan, type FigureWalkOptions, type FigureWalkState, type WalkPlan, type WalkPoint } from './figure/useFigureWalk';
export { figureSvg, FIGURE_VIEWS, type FigureView, type FigureSvgOptions } from './figure/figureSvg';
export { buildTopicCatalog, displayVariant, type CatalogTopic, type DisplayVariant } from './packs/learnTopics';
export { ClassLevelChooser, RiddleVoice, loadClassRiddles, setClassLevel, useClassLevel, useRiddleStock, type RiddleStock } from './classLevel';
