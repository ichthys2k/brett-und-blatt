/*
 * VR-Teil von `@brett-und-blatt/hud` (HUD H3 #1806): Tafeln im Raum, Leiste als Handfächer, Zielrahmen, Strahl und
 * direktes Antippen mit Vibration. Braucht three und @react-three/fiber; nur in einer laufenden XR-Sitzung laden
 * (`React.lazy`, Leitplanke 10). Die Rechnung (Aufstellung, Prüfregeln, Fächer, Geste) liegt ohne three unter `./light`.
 */
export { XrHud, XR_BUTTONS, measureHud, type XrHudProps, type XrWindow } from './XrHud';
export { HudPanel3D, XrCarrierContext, XrHudContext, headPoseOf, usePanelPose, useXrPointerHub, type HudPanel3DProps, type XrCarrier } from './HudPanel3D';
export { HandBar, type HandBarButton, type HandBarProps } from './HandBar';
export { MapPanel3D, type XrMapData } from './MapPanel3D';
export { TargetMarker, type TargetMarkerProps } from './TargetMarker';
export { InfoPanel3D, WindowPanel3D, XR_CLOSE, XR_WINDOW_COLUMNS, type XrInfo, type XrTile } from './panels';
export { XrPointerHub, XR_RAY_LENGTH, XR_TOUCH_DEPTH, XR_TOUCH_REARM, xrPulse, type XrHand, type XrTarget } from './pointer';
export { PanelSurface, XR_COLORS, XR_MAX_PX, XR_PX_PER_M, type Region } from './surface';
export { OrtTafel3D, type OrtTafelProps } from './OrtTafel3D';
