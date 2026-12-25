import type { HudPanel3D, HudSpec, HudWidgetKind, XrView } from './layout';

/*
 * VR-Tafeln (Abschnitt 3.5, HUD H3 #1806): Grundaufstellung `DEFAULT_PANELS` für Ego/Verfolger und das Tisch-Diorama,
 * die Lage-Rechnung `panelPose` und die Prüfregeln für Punkt 8 von `hudContractChecks` (Abstände, Winkelgrößen,
 * Auslösegeste, Zeichenaufrufe). Ohne three, React und DOM; gezeichnet wird unter `@brett-und-blatt/hud/xr`.
 */

/** Strahl: Ziele zwischen 0,8 und 3 m (Meta-Richtwerte). */
export const XR_RAY_RANGE = [0.8, 3] as const;
/** Direktes Antippen nur zwischen 0,42 und 0,46 m vom Auge. */
export const XR_DIRECT_RANGE = [0.42, 0.46] as const;
/** Kleinste Winkelgröße eines Ziels für den Strahl (Grad). */
export const XR_MIN_TARGET_DEG = 2.5;
/** Kleinste Größe eines Ziels zum direkten Antippen (m). */
export const XR_MIN_DIRECT_SLOT = 0.032;
/** Kleinster Abstand zwischen zwei Zielen (m). */
export const XR_MIN_GAP = 0.012;
/** Grad unter der Augenlinie: Tafeln liegen nie mittig im Blick und nie tiefer als bequem. */
export const XR_BELOW_RANGE = [10, 35] as const;
/** Grad seitlich. */
export const XR_SIDE_MAX = 45;
/** Kein HUD-Element liegt näher am Auge (m). */
export const XR_NEAREST = 0.4;
/** Mitlaufende Tafeln folgen erst, wenn man sich so weit entfernt (m) oder so weit wegdreht (Grad). */
export const XR_FOLLOW = { distance: 1.5, turnDeg: 60, seconds: 0.3 } as const;
/** HUD-Anteil je Auge (Leitplanke 8): Zeichenaufrufe, Dreiecke, Lichter. */
export const XR_HUD_BUDGET = { calls: 8, triangles: 2000, lights: 0 } as const;

/** Bausteine, die in VR als Tafel erscheinen; Knöpfe (Beutel, Modus, Reaktionen) sitzen am Fächer, das Fadenkreuz wird zum `TargetMarker`. */
export const XR_PANEL_WIDGETS: readonly (HudWidgetKind | 'containerWindow')[] = ['hotbar', 'goal', 'status', 'feed', 'containerWindow', 'commandCard', 'minimap', 'selection'];

/**
 * Grundaufstellung. Ego/Verfolger: Leiste als Fächer an der Haltehand (Handflächen-Geste, direkt antippen), Ziel und Status
 * mitlaufend am Rand des Blickfelds, Behälterfenster auf Knopfdruck vor dem Körper. Diorama: zusätzlich liegt die Leiste
 * raumfest an der vorderen Tischkante, solange die Hand unten ist (wie der Kartenfächer der Taverne: an der Hand, sonst am
 * Tisch); Ziel ebenso. Die Kante liegt 0,8 m vom Auge statt 0,5–0,7 m, damit sie im Strahlbereich bleibt (Abweichung, H3).
 */
export const DEFAULT_PANELS: readonly HudPanel3D[] = [
  { widget: 'hotbar', mount: 'hand', distance: 0.44, below: 30, side: -15, slotSize: 0.04, gap: 0.012, trigger: 'palm' },
  { widget: 'goal', mount: 'body', distance: 1.6, below: 10, side: 22, slotSize: 0.075, view: 'ego', trigger: 'always' },
  { widget: 'status', mount: 'body', distance: 1.6, below: 10, side: 22, slotSize: 0.075, view: 'ego', trigger: 'always' },
  { widget: 'feed', mount: 'body', distance: 1.6, below: 10, side: 22, slotSize: 0.075, view: 'ego', trigger: 'always' },
  { widget: 'containerWindow', mount: 'body', distance: 1.2, below: 15, side: 0, slotSize: 0.06, gap: 0.012, trigger: 'button' },
  { widget: 'commandCard', mount: 'body', distance: 1.2, below: 22, side: 28, slotSize: 0.06, gap: 0.012, view: 'ego', trigger: 'always' },
  { widget: 'minimap', mount: 'body', distance: 1.6, below: 12, side: -24, slotSize: 0.075, view: 'ego', trigger: 'always' },
  { widget: 'selection', mount: 'body', distance: 1.4, below: 25, side: -20, slotSize: 0.065, view: 'ego', trigger: 'always' },
  { widget: 'hotbar', mount: 'diorama-edge', distance: 0.8, below: 33, side: 0, slotSize: 0.045, gap: 0.012, view: 'diorama', trigger: 'always', tilt: 35 },
  { widget: 'goal', mount: 'diorama-edge', distance: 0.85, below: 24, side: 30, slotSize: 0.045, view: 'diorama', trigger: 'always', tilt: 35 },
  { widget: 'status', mount: 'diorama-edge', distance: 0.85, below: 24, side: 30, slotSize: 0.045, view: 'diorama', trigger: 'always', tilt: 35 },
  { widget: 'feed', mount: 'diorama-edge', distance: 0.85, below: 24, side: 30, slotSize: 0.045, view: 'diorama', trigger: 'always', tilt: 35 },
  { widget: 'commandCard', mount: 'diorama-edge', distance: 0.85, below: 24, side: -30, slotSize: 0.045, gap: 0.012, view: 'diorama', trigger: 'always', tilt: 35 },
  { widget: 'minimap', mount: 'body', distance: 1.6, below: 12, side: -24, slotSize: 0.075, view: 'diorama', trigger: 'always' },
  { widget: 'selection', mount: 'diorama-edge', distance: 0.85, below: 24, side: -30, slotSize: 0.045, view: 'diorama', trigger: 'always', tilt: 35 },
];

/**
 * Tafel „Jemand klopft an“ (#2467): kein Baustein der `HudSpec`, sondern von `XrHud` in jeder Welt gezeigt, solange die
 * Raumleitung noch nicht geantwortet hat. Links vom Behälterfenster, mit dem Strahl zu bedienen.
 */
export const XR_KNOCK_PANEL: HudPanel3D = { widget: 'feed', mount: 'body', distance: 1.2, below: 20, side: -30, slotSize: 0.075, gap: 0.02, trigger: 'always' };

const key = (p: HudPanel3D) => `${p.widget}|${p.mount}`;

/** Wirksame Tafeln einer Ansicht: Grundaufstellung, ersetzt durch die Abweichungen der Welt (gleicher Baustein und gleiche Befestigung). */
export function panelsFor(spec: Pick<HudSpec, 'panels'>, view: XrView): HudPanel3D[] {
  const inView = (p: HudPanel3D) => !p.view || p.view === view;
  const own = (spec.panels ?? []).filter(inView);
  const replaced = new Set(own.map(key));
  return [...DEFAULT_PANELS.filter((p) => inView(p) && !replaced.has(key(p))), ...own];
}

/** Bausteine einer Welt, die in VR eine Tafel brauchen (Behälterfenster, sobald es Behälter gibt). */
export function xrWidgetsOf(spec: Pick<HudSpec, 'widgets' | 'containers'>): (HudWidgetKind | 'containerWindow')[] {
  const out: (HudWidgetKind | 'containerWindow')[] = spec.widgets.filter((w) => XR_PANEL_WIDGETS.includes(w));
  if (spec.containers.length > 0) out.push('containerWindow');
  return out;
}

/** Winkelgröße (Grad) eines Ziels der Größe `size` (m) in `distance` (m). */
export function angularSize(size: number, distance: number): number {
  return (2 * Math.atan(size / 2 / distance) * 180) / Math.PI;
}

/** Wird die Tafel direkt angetippt (statt mit dem Strahl)? */
export function isDirectPanel(panel: HudPanel3D): boolean {
  return panel.distance < XR_RAY_RANGE[0];
}

/** Prüfregeln für eine Tafel (leer = in Ordnung): Abstand, Winkelgröße, Lage im Blickfeld, Auslösegeste. */
export function panelProblems(panel: HudPanel3D): string[] {
  const out: string[] = [];
  const name = `VR-Tafel ${panel.widget} (${panel.mount}${panel.view ? `, ${panel.view}` : ''})`;
  const direct = isDirectPanel(panel);
  const range = direct ? XR_DIRECT_RANGE : XR_RAY_RANGE;
  if (!(panel.distance >= range[0] - 1e-9 && panel.distance <= range[1] + 1e-9)) {
    out.push(`${name}: Abstand ${panel.distance} m liegt weder im Strahlbereich (0,8–3 m) noch im Bereich zum Antippen (0,42–0,46 m)`);
  }
  if (panel.distance < XR_NEAREST) out.push(`${name}: näher als ${XR_NEAREST} m am Auge`);
  if (!(panel.below >= XR_BELOW_RANGE[0] && panel.below <= XR_BELOW_RANGE[1])) out.push(`${name}: ${panel.below}° unter der Augenlinie (erlaubt 10–35°)`);
  if (Math.abs(panel.side) > XR_SIDE_MAX) out.push(`${name}: ${panel.side}° seitlich (höchstens 45°)`);
  if (!(panel.slotSize > 0)) out.push(`${name}: Platzgröße fehlt`);
  else if (direct) {
    if (panel.slotSize < XR_MIN_DIRECT_SLOT - 1e-9) out.push(`${name}: Platz ${Math.round(panel.slotSize * 1000) / 10} cm kleiner als 3,2 cm zum Antippen`);
  } else if (angularSize(panel.slotSize, panel.distance) < XR_MIN_TARGET_DEG - 1e-9) {
    out.push(`${name}: Platz nur ${angularSize(panel.slotSize, panel.distance).toFixed(2)}° groß (mindestens 2,5°)`);
  }
  if ((panel.gap ?? XR_MIN_GAP) < XR_MIN_GAP - 1e-9) out.push(`${name}: Abstand zwischen Zielen ${(panel.gap ?? 0) * 1000} mm (mindestens 12 mm)`);
  if (panel.mount === 'hand') {
    if (!panel.trigger || panel.trigger === 'always') out.push(`${name}: Tafel an der Hand ohne Auslösegeste (klebt sonst am Handgelenk)`);
    if (!direct) out.push(`${name}: Tafel an der Hand muss im Bereich zum Antippen liegen`);
  }
  if (panel.tilt !== undefined && !(panel.tilt >= 0 && panel.tilt <= 60)) out.push(`${name}: Neigung ${panel.tilt}° (0–60°)`);
  return out;
}

/** Geschätzter HUD-Anteil je Auge: je Tafel ein Zeichenaufruf (eine Canvas-Textur), Strahlen und Zielrahmen als Linien. */
export function xrHudDrawEstimate(spec: Pick<HudSpec, 'widgets' | 'containers' | 'hotbars'>, view: XrView): { calls: number; triangles: number } {
  const widgets = new Set(xrWidgetsOf(spec));
  let calls = 0;
  let triangles = 0;
  if (widgets.has('hotbar')) {
    // Fächer mit bis zu neun Plätzen und drei Knöpfen als eine Geometrie; im Diorama wandert dieselbe Geometrie an die Kante.
    const slots = Math.max(0, ...spec.hotbars.map((h) => h.slots.length));
    calls += 1;
    triangles += 2 * (slots + 3);
  }
  // Ziel, Status und Ereignisband teilen sich eine Tafel; Behälterfenster und Reaktionen teilen sich die Fenster-Tafel.
  if (widgets.has('goal') || widgets.has('status') || widgets.has('feed')) {
    calls += 1;
    triangles += 2;
  }
  calls += 1; // Fenster-Tafel (Beutel, Reaktionen)
  triangles += 2;
  for (const w of ['commandCard', 'minimap', 'selection'] as const) {
    if (widgets.has(w)) {
      calls += 1;
      triangles += 2;
    }
  }
  calls += 2; // Strahlen beider Controller (Linien)
  if (spec.widgets.includes('crosshair')) calls += 2; // Zielrahmen (Linien) und Name des Ziels
  // Knopf „Menü“: mit Zielrahmen ist er bei offenem Fenster weg (dann ersetzt ihn die Fenster-Tafel).
  else {
    calls += 1;
    triangles += 2;
  }
  void view;
  return { calls, triangles };
}

/** Kopf im Raum: Position und Drehung um die Hochachse (rad, three-Konvention: Blick nach −z bei 0). */
export interface HeadPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Lage einer Tafel im Raum: Mitte, Drehung um die Hochachse (Vorderseite +z zum Kopf) und Neigung um die Querachse. */
export interface PanelPose {
  position: [number, number, number];
  yaw: number;
  pitch: number;
}

const RAD = Math.PI / 180;

/**
 * Lage einer Tafel aus Abstand, Winkel unter der Augenlinie und seitlichem Winkel, bezogen auf eine Kopflage (für raumfeste
 * und mitlaufende Tafeln die zuletzt gemerkte, nie die laufende: kein kopffestes Element). Die Tafel schaut zum Auge
 * (`pitch` = −Winkel unter der Linie) oder ist um `tilt` geneigt.
 */
export function panelPose(panel: Pick<HudPanel3D, 'distance' | 'below' | 'side' | 'tilt'>, head: HeadPose): PanelPose {
  const dir = head.yaw - panel.side * RAD;
  const below = panel.below * RAD;
  const flat = Math.cos(below) * panel.distance;
  return {
    position: [head.x - Math.sin(dir) * flat, head.y - Math.sin(below) * panel.distance, head.z - Math.cos(dir) * flat],
    yaw: dir,
    pitch: -(panel.tilt ?? panel.below) * RAD,
  };
}

/** Kürzester Winkel zwischen zwei Richtungen (rad), Ergebnis in [0, π]. */
export function yawDistance(a: number, b: number): number {
  const d = Math.abs((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
  return d;
}

/** Muss eine mitlaufende Tafel nachziehen? Erst bei mehr als 1,5 m Weg oder 60° Drehung seit der gemerkten Kopflage. */
export function needsFollow(anchor: HeadPose, head: HeadPose, rule: { distance: number; turnDeg: number } = XR_FOLLOW): boolean {
  return Math.hypot(head.x - anchor.x, head.z - anchor.z) > rule.distance || yawDistance(anchor.yaw, head.yaw) > rule.turnDeg * RAD;
}

/** Problemliste der VR-Tafeln einer Welt in einer Ansicht (Punkt 8 von `hudContractChecks`). */
export function xrPanelProblems(spec: Pick<HudSpec, 'widgets' | 'containers' | 'hotbars' | 'panels'>, view: XrView): string[] {
  const out: string[] = [];
  const panels = panelsFor(spec, view);
  for (const widget of xrWidgetsOf(spec)) {
    const own = panels.filter((p) => p.widget === widget);
    if (own.length === 0) out.push(`VR (${view}): keine Tafel für ${widget}`);
    for (const p of own) out.push(...panelProblems(p));
  }
  const estimate = xrHudDrawEstimate(spec, view);
  if (estimate.calls > XR_HUD_BUDGET.calls) out.push(`VR (${view}): ${estimate.calls} Zeichenaufrufe je Auge für das HUD (höchstens ${XR_HUD_BUDGET.calls})`);
  if (estimate.triangles > XR_HUD_BUDGET.triangles) out.push(`VR (${view}): ${estimate.triangles} Dreiecke je Auge für das HUD (höchstens ${XR_HUD_BUDGET.triangles})`);
  return out;
}
