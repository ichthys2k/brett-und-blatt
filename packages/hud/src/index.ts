/*
 * React-Teil von `@brett-und-blatt/hud` (HUD-Vorhaben #1802, H1 #1804): Bausteine aus Abschnitt 5 der Spezifikation
 * (docs/spiele/hud-inventar.md). Wird nur mit einer Welt (bzw. lazy von der Schauseite) geladen; der leichte Teil liegt
 * unter `./light` und kommt ohne React aus.
 */
import './hud.css';

export { HudRoot, HUD_ANNOUNCE_GAP_MS, useHud, useInputDevice, type HudContextValue, type HudPlacement, type HudRootProps } from './HudRoot';
export { Hotbar, type HotbarHeld, type HotbarProps } from './Hotbar';
export { InventoryGrid, HUD_DOUBLE_TAP_MS, type InventoryGridProps } from './InventoryGrid';
export { ContainerWindow, type ContainerWindowHotbar, type ContainerWindowProps } from './ContainerWindow';
export { AmountBar, type AmountBarProps } from './AmountBar';
export { RecipeBook, craftableTimes, recipeBlocker, type RecipeBookProps } from './RecipeBook';
export { CommandCard, type CardCommand, type CommandCardProps } from './CommandCard';
export { itemInspect } from './ItemInspect';
export { HudIconView } from './HudIconView';
export {
  Crosshair,
  EventFeed,
  FEED_LINE_MS,
  FEED_MAX_LINES,
  GoalChip,
  HudActionButton,
  StatusBars,
  keyHint,
  useEventFeed,
  type FeedAction,
  type FeedLine,
  type FeedTone,
  type GoalLine,
  type StatusBar,
} from './Widgets';
export { useHudKeys, type HudKeyOptions } from './useHudKeys';
export { TouchCluster, type TouchClusterProps } from './TouchCluster';
export { RadialMenu, type RadialItem, type RadialMenuProps } from './RadialMenu';
export { LayoutPicker } from './LayoutPicker';
export { KeyLegend } from './KeyLegend';
export { useHudPad, modalOpen, type HudPadOptions } from './useHudPad';
export { loadHudPrefs, saveHudPrefs, useHudPrefs } from './prefsStore';
export { SelectionPanel, type SelectionPanelProps, type SelectionUnitView } from './SelectionPanel';
export { Minimap, MinimapWindow, drawMapMarker, type MinimapArea, type MinimapProps, type MinimapWindowProps } from './Minimap';
export { SelectionLayer, TargetTag, type SelectionLayerProps } from './SelectionLayer';
export { WorldMenu, WorldMenuDialog, type WorldMenuDialogProps, type WorldMenuItem, type WorldMenuPage, type WorldMenuProps, type WorldMenuSection } from './WorldMenu';
export { PeopleBand, useThrottledValue, type PeopleBandAction, type PeopleBandProps } from './PeopleBand';
export { WorldChip, type WorldChipProps } from './WorldChip';
export { InfoCard, type InfoCardProps } from './InfoCard';
export { QuestChip, type QuestChipProps } from './QuestChip';
export { CollectionBook, type CollectionBookProps } from './CollectionBook';
export { loadCollectionBook, markCollected, useCollected } from './collectionStore';
export { RunTrack, type RunTrackProps } from './RunTrack';
export { ResultCard, type ResultCardProps } from './ResultCard';
export { loadBestBook, saveBestTime, useBestTime } from './bestTimesStore';
export { technikOn } from './technik';
export { IconTip, ICON_TIP_LONG_PRESS_MS, type IconTipProps } from './IconTip';
export { CommandDeck, type CommandDeckProps } from './CommandDeck';
export { QuickRing, type QuickRingItem, type QuickRingProps } from './QuickRing';
export { MapLayers, type MapLayersProps } from './MapLayers';
export { QuickBar, QUICK_BAR_MAX, type QuickBarProps } from './QuickBar';
export { StatSpark, sparkPoints, type StatSparkProps } from './StatSpark';
export { Palette, paletteFilter, type PaletteEntry, type PaletteProps } from './Palette';
export { Inspector, type InspectorField, type InspectorProps } from './Inspector';
export { AbilityBar, type AbilityBarProps } from './AbilityBar';
export { ResourceBar, type ResourceBarProps } from './ResourceBar';
export { ScoreBar, type ScoreBarProps } from './ScoreBar';
export { ProductionPanel, type ProductionPanelProps } from './ProductionPanel';
export { UnitCards, type UnitCardsProps } from './UnitCards';
export { ControlGroups, type ControlGroupsProps } from './ControlGroups';
export { AlertStrip, type AlertStripProps } from './AlertStrip';
export { TerrainMap, drawSelfArrow, mapColors, type TerrainMapProps, type TerrainMarker } from './TerrainMap';
export { TerrainFullMap, MapIcon, type TerrainFullMapProps } from './FullMap';
export { useWaypoints, type Waypoints } from './waypointStore';
export { TerrainTileBook } from './terrainStore';
export { useTerrainPrefs } from './terrainPrefsStore';
export { CaveBook } from './caveStore';
export { caveSheet, surfaceSheet, type MapSheet } from './mapSheet';
export { LayerControl, LayerPanel, layerName, type LayerState } from './LayerControl';
export { StrategyMap, type StrategyMapGrid, type StrategyMapProps } from './StrategyMap';
export { PhraseWheel, type PhraseWheelProps } from './PhraseWheel';
export { TeamBoard, type TeamBoardProps } from './TeamBoard';
export { ShopWindow, type ShopWindowProps } from './ShopWindow';
export { StratFrame, useStratForm, type StratFrameProps } from './StratFrame';
export { TeamMark } from './TeamMark';
