/*
 * Auswahl, Kontrollgruppen und Minikarte (HUD H5 #1808, Abschnitt 5 und 6 „Echtzeitstrategie“): reine Rechnungen ohne
 * React, three und DOM. Die Welt projiziert ihre Einheiten selbst auf den Bildschirm (`SelectableUnit.x/y` in px) und
 * ruft diese Funktionen mit Rahmen (Maus), Lasso oder Kreis (Finger, Controller) auf. Befehle sind Sache der Welt (bei
 * geteilten Einheiten Ereignisse der Raumleitung); hier wird nur ausgewählt. Strikt gewaltfrei: Einheiten werden
 * geschickt (sammeln, bringen, hingehen), nie gegeneinander.
 */

/** Höchstzahl der Kontrollgruppen (Ziffern 1–9). */
export const MAX_CONTROL_GROUPS = 9;
/** Ab so viel Weg (px) ist ein Zug ein Rahmen bzw. Lasso statt eines Antippens. */
export const SELECT_DRAG_MIN = 10;
/** Antippen trifft eine Einheit bis zu diesem Abstand (px; Finger ≥ 22 px Halbmesser, Leitplanke 1). */
export const SELECT_TAP_RADIUS = 28;
/** Ein Lasso mit weniger Fläche als ein Kreis dieses Halbmessers (px) gilt als Kreis um seinen Mittelpunkt. */
export const LASSO_MIN_RADIUS = 24;

/** Auswahl einer Welt (Abschnitt 6, Echtzeitstrategie): wer ausgewählt wird und wie viele Kontrollgruppen es gibt. */
export interface SelectionDef {
  /** Vorleser und Kopf der Auswahlanzeige: 'Helfer'. */
  label: string;
  /** Einzahl einer Einheit für Ansagen: 'Helfer', 'Bot'. */
  unit: string;
  /** Kontrollgruppen (0–9; Ziffern 1 … `groups` rufen sie auf, Umschalt+Ziffer belegt sie). */
  groups: number;
  /** Halbmesser der Kreisauswahl am Controller (in Welteinheiten, um die eigene Figur). */
  circleRadius: number;
  /** Nur in diesen Modi wird ausgewählt (z. B. `befehlen`); fehlt es, in allen. */
  modes?: readonly string[];
}

/** Eine auswählbare Einheit, wie sie gerade auf dem Bildschirm steht. */
export interface SelectableUnit {
  id: string;
  name: string;
  /** Bildschirm (px, relativ zur Bühne); `null` = gerade nicht zu sehen. */
  x: number | null;
  y: number | null;
}

export interface SelectionState {
  /** Ausgewählte Kennungen in Auswahlreihenfolge. */
  selected: readonly string[];
  /** Kontrollgruppen; Index 0 = Gruppe 1. */
  groups: readonly (readonly string[])[];
}

export type SelectMode = 'replace' | 'add' | 'toggle';

export interface ScreenPoint {
  x: number;
  y: number;
}

export function createSelection(groups: number): SelectionState {
  const n = Math.max(0, Math.min(MAX_CONTROL_GROUPS, Math.trunc(groups)));
  return { selected: [], groups: Array.from({ length: n }, () => []) };
}

const uniq = (ids: readonly string[]): string[] => [...new Set(ids)];

/** Kennungen auswählen: ersetzen, dazunehmen oder umschalten (Umschalt-Klick). */
export function selectIds(state: SelectionState, ids: readonly string[], mode: SelectMode = 'replace'): SelectionState {
  if (mode === 'replace') return { ...state, selected: uniq(ids) };
  if (mode === 'add') return { ...state, selected: uniq([...state.selected, ...ids]) };
  const set = new Set(state.selected);
  const out = [...state.selected];
  for (const id of uniq(ids)) {
    if (set.has(id)) out.splice(out.indexOf(id), 1);
    else out.push(id);
  }
  return { ...state, selected: out };
}

/** Kontrollgruppe `index` (0-basiert) mit der aktuellen Auswahl belegen (leere Auswahl leert die Gruppe). */
export function storeGroup(state: SelectionState, index: number): SelectionState {
  if (!Number.isInteger(index) || index < 0 || index >= state.groups.length) return state;
  const groups = state.groups.map((g, i) => (i === index ? [...state.selected] : g));
  return { ...state, groups };
}

/** Kontrollgruppe `index` aufrufen; eine leere Gruppe ändert nichts. */
export function recallGroup(state: SelectionState, index: number, mode: SelectMode = 'replace'): SelectionState {
  const group = state.groups[index];
  if (!group || group.length === 0) return state;
  return selectIds(state, group, mode);
}

/**
 * Taste oder Knopf einer Gruppe: belegt eine leere Gruppe mit der Auswahl, ruft sonst die Gruppe auf (Umschalt bzw.
 * „Gruppe merken“ belegt immer neu). Ohne Halten und ohne Doppeltippen bedienbar (Leitplanke 6).
 */
export function pressGroup(state: SelectionState, index: number, store = false): { state: SelectionState; stored: boolean } {
  const group = state.groups[index];
  if (!group) return { state, stored: false };
  if (store || (group.length === 0 && state.selected.length > 0)) return { state: storeGroup(state, index), stored: true };
  return { state: recallGroup(state, index), stored: false };
}

/** Kennungen, die es nicht mehr gibt, fallen aus Auswahl und Gruppen (z. B. nach einer neuen Runde). */
export function pruneSelection(state: SelectionState, alive: readonly string[]): SelectionState {
  const ok = new Set(alive);
  const selected = state.selected.filter((id) => ok.has(id));
  const groups = state.groups.map((g) => g.filter((id) => ok.has(id)));
  const same = selected.length === state.selected.length && groups.every((g, i) => g.length === state.groups[i]!.length);
  return same ? state : { selected, groups };
}

/** Rechteck aus zwei Ecken eines Rahmens. */
export function boxFromDrag(a: ScreenPoint, b: ScreenPoint): { x: number; y: number; width: number; height: number } {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

const visible = (u: SelectableUnit): u is SelectableUnit & { x: number; y: number } => typeof u.x === 'number' && typeof u.y === 'number' && Number.isFinite(u.x) && Number.isFinite(u.y);

/** Einheiten im Rahmen (Maus). */
export function unitsInRect(units: readonly SelectableUnit[], rect: { x: number; y: number; width: number; height: number }): string[] {
  return units.filter(visible).filter((u) => u.x >= rect.x && u.x <= rect.x + rect.width && u.y >= rect.y && u.y <= rect.y + rect.height).map((u) => u.id);
}

/** Einheiten im Kreis (Bildschirm oder Welt, je nach Einheiten der Punkte). */
export function unitsInCircle(units: readonly SelectableUnit[], cx: number, cy: number, r: number): string[] {
  return units.filter(visible).filter((u) => Math.hypot(u.x - cx, u.y - cy) <= r).map((u) => u.id);
}

/** Fläche eines geschlossenen Zuges (Gaußsche Trapezformel, Betrag). */
export function polygonArea(points: readonly ScreenPoint[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function insidePolygon(points: readonly ScreenPoint[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i]!;
    const b = points[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y || 1e-9) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * Lasso oder Kreis (Finger): Der gezeichnete Zug wird geschlossen. Umschließt er kaum Fläche (ein Strich), gilt ein Kreis
 * um seinen Mittelpunkt mit dem halben Strich als Halbmesser – so wählt auch ein kurzer Wisch über eine Gruppe aus.
 */
export function unitsInLasso(units: readonly SelectableUnit[], points: readonly ScreenPoint[]): string[] {
  if (points.length === 0) return [];
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  if (points.length < 3 || polygonArea(points) < Math.PI * LASSO_MIN_RADIUS * LASSO_MIN_RADIUS) {
    const reach = Math.max(LASSO_MIN_RADIUS, ...points.map((p) => Math.hypot(p.x - cx, p.y - cy)));
    return unitsInCircle(units, cx, cy, reach);
  }
  return units.filter(visible).filter((u) => insidePolygon(points, u.x, u.y)).map((u) => u.id);
}

/** Nächste Einheit am Punkt (Antippen, Klick) bis `radius`; sonst `null`. */
export function unitAt(units: readonly SelectableUnit[], x: number, y: number, radius = SELECT_TAP_RADIUS): string | null {
  let best: { id: string; d: number } | null = null;
  for (const u of units.filter(visible)) {
    const d = Math.hypot(u.x - x, u.y - y);
    if (d <= radius && (!best || d < best.d - 1e-9 || (Math.abs(d - best.d) < 1e-9 && u.id < best.id))) best = { id: u.id, d };
  }
  return best?.id ?? null;
}

/** Controller: die nächste bzw. vorige Einheit allein auswählen (Reihenfolge = `order`). */
export function cycleSelection(state: SelectionState, order: readonly string[], delta: -1 | 1): SelectionState {
  if (order.length === 0) return state;
  const current = state.selected.length === 1 ? order.indexOf(state.selected[0]!) : -1;
  const next = current < 0 ? (delta > 0 ? 0 : order.length - 1) : (current + delta + order.length) % order.length;
  return { ...state, selected: [order[next]!] };
}

/** Vorleser-Text einer Auswahl: „Bot 1 ausgewählt“, „Bot 1 und Bot 2 ausgewählt“, „4 Helfer ausgewählt“, „Keine Auswahl“. */
export function selectionSpeech(names: readonly string[], unit: string): string {
  if (names.length === 0) return 'Keine Auswahl';
  if (names.length === 1) return `${names[0]} ausgewählt`;
  if (names.length === 2) return `${names[0]} und ${names[1]} ausgewählt`;
  return `${names.length} ${unit} ausgewählt`;
}

// ---------------------------------------------------------------------------
// Minikarte (`Minimap`): Welt-Ausschnitt in der Draufsicht auf ein Quadrat abbilden.

export interface MinimapBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type MinimapKind = 'self' | 'player' | 'unit' | 'selected' | 'item' | 'goal' | 'target' | 'friend';

export interface MinimapPoint {
  id: string;
  kind: MinimapKind;
  x: number;
  z: number;
}

/** Weltpunkt (x, z) → Punkt auf einer quadratischen Karte mit Kantenlänge `size` px (Norden = −z oben, Seitenverhältnis bleibt). */
export function minimapProject(bounds: MinimapBounds, size: number, x: number, z: number): ScreenPoint {
  const spanX = Math.max(1e-6, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1e-6, bounds.maxZ - bounds.minZ);
  const span = Math.max(spanX, spanZ);
  const ox = (span - spanX) / 2;
  const oz = (span - spanZ) / 2;
  const clamp = (v: number) => Math.max(0, Math.min(size, v));
  return { x: clamp(((x - bounds.minX + ox) / span) * size), y: clamp(((z - bounds.minZ + oz) / span) * size) };
}

/** Punkt auf der Karte → Weltpunkt (Umkehrung von `minimapProject`, für „Befehl am Ziel“ über die Karte). */
export function minimapUnproject(bounds: MinimapBounds, size: number, px: number, py: number): { x: number; z: number } {
  const spanX = Math.max(1e-6, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1e-6, bounds.maxZ - bounds.minZ);
  const span = Math.max(spanX, spanZ);
  const ox = (span - spanX) / 2;
  const oz = (span - spanZ) / 2;
  const s = Math.max(1, size);
  return { x: (px / s) * span + bounds.minX - ox, z: (py / s) * span + bounds.minZ - oz };
}

/** Vorleser-Text der Minikarte: zählt die Arten, nennt keine Koordinaten. */
export function minimapSpeech(points: readonly MinimapPoint[], names: Partial<Record<MinimapKind, string>> = {}): string {
  const counts = new Map<MinimapKind, number>();
  for (const p of points) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
  const label: Record<MinimapKind, string> = { self: 'du', player: 'Mitspieler', unit: 'Helfer', selected: 'ausgewählt', item: 'Sammelstücke', goal: 'Ziel', target: 'Befehlsziel', friend: 'Party', ...names };
  const parts = [...counts.entries()].filter(([kind]) => kind !== 'self').map(([kind, n]) => `${n} ${label[kind]}`);
  return parts.length > 0 ? `Karte: ${parts.join(', ')}` : 'Karte';
}
