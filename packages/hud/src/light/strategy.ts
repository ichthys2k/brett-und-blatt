/*
 * Reine Rechnungen und Typen der Bausteine für die Strategie-Spiele Farbenland und Schneeball-Arena (21.12.2026,
 * docs/spiele/strategie-ui.md). Ohne React, three und DOM. Die Bausteine lesen keinen Weltzustand.
 */
import type { HudIcon } from './items';

// ---------------------------------------------------------------------------
// Fähigkeiten

export interface AbilityView {
  id: string;
  name: string;
  icon: HudIcon;
  /** Beschriftung der Taste, z. B. „Q“. */
  key?: string;
  hint: string;
  /** Restliche Abklingzeit in Sekunden (0 = bereit). */
  cooldown: number;
  cooldownMax: number;
  cost?: number;
  ready: boolean;
  active?: boolean;
  rank?: number;
  maxRank?: number;
  canLevel?: boolean;
  /** Sperrgrund in Worten, wenn nicht bereit. */
  reason?: string;
}

/** Ab so viel Zugweg (px) wird aus einem Antippen ein Zielen. */
export const AIM_START_PX = 12;
/** So nah an der Mitte (px) bricht Loslassen ab. */
export const AIM_DEADZONE_PX = 18;
/** Zugweg (px), bei dem die volle Weite erreicht ist. */
export const AIM_RADIUS_PX = 80;

export interface AimState {
  /** Richtung als Einheitsvektor in Bildschirmrichtung (y nach unten); 0/0 in der Mitte. */
  dx: number;
  dy: number;
  /** Weite 0 bis 1. */
  dist: number;
  /** In der Mitte: Loslassen bricht ab. */
  cancel: boolean;
}

/** Zielvektor aus dem Zugweg eines Daumens. */
export function aimFromDrag(x: number, y: number, radius = AIM_RADIUS_PX, deadzone = AIM_DEADZONE_PX): AimState {
  const len = Math.hypot(x, y);
  if (!(len > 0)) return { dx: 0, dy: 0, dist: 0, cancel: true };
  return { dx: x / len, dy: y / len, dist: Math.max(0, Math.min(1, len / Math.max(1, radius))), cancel: len < deadzone };
}

/** Anteil der verbliebenen Abklingzeit (0 bis 1). */
export function cooldownShare(cooldown: number, max: number): number {
  if (!(cooldown > 0)) return 0;
  return Math.max(0, Math.min(1, cooldown / (max > 0 ? max : cooldown)));
}

/** Restzeit zum Anzeigen: unter 10 s mit Zehnteln, sonst ganze Sekunden (aufgerundet). */
export function cooldownText(cooldown: number): string {
  if (!(cooldown > 0)) return '';
  return cooldown < 3 ? cooldown.toFixed(1).replace('.', ',') : String(Math.ceil(cooldown));
}

export function abilitySpeech(a: AbilityView): string {
  return [
    a.name,
    a.hint,
    a.cost ? `Kosten ${a.cost}` : '',
    a.maxRank ? `Stufe ${a.rank ?? 0} von ${a.maxRank}` : '',
    a.cooldown > 0 ? `noch ${Math.ceil(a.cooldown)} Sekunden` : '',
    !a.ready && a.reason ? a.reason : '',
    a.active ? 'aktiv' : '',
  ]
    .filter(Boolean)
    .join('. ');
}

/**
 * Lage der Knöpfe im Daumenbogen (Handy unten rechts): Mittelpunkte relativ zur Mitte des Hauptknopfs, x nach links
 * und y nach oben positiv. Der Bogen reicht von links (0°) bis oben (90°).
 */
export function arcPositions(count: number, size = 60, minRadius = 134): { radius: number; points: { x: number; y: number }[] } {
  if (count <= 0) return { radius: minRadius, points: [] };
  const step = count === 1 ? 0 : 90 / (count - 1);
  const needed = count === 1 ? 0 : (size + 4) / (2 * Math.sin((step * Math.PI) / 360));
  const radius = Math.ceil(Math.max(minRadius, needed));
  const points = Array.from({ length: count }, (_, i) => {
    const a = ((count === 1 ? 45 : i * step) * Math.PI) / 180;
    return { x: Math.round(Math.cos(a) * radius), y: Math.round(Math.sin(a) * radius) };
  });
  return { radius, points };
}

// ---------------------------------------------------------------------------
// Vorräte, Spielstand, Zeit

export interface ResourceItem {
  id: string;
  label: string;
  icon: HudIcon;
  value: number;
  max?: number;
  /** Zuwachs je Zeiteinheit, als „+8“ gezeigt. */
  gain?: number;
  /** Wird knapp (mit Ausrufezeichen, nicht nur Farbe). */
  low?: boolean;
}

export interface ScoreSide {
  name: string;
  /** Anteil 0 bis 1. */
  share: number;
  color: string;
  /** Zeichen neben der Farbe: `karo`, `blatt` (Strichsymbol) oder ein kurzes Schriftzeichen. */
  mark: string;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function percent(share: number): number {
  return Math.round(Math.max(0, Math.min(1, Number.isFinite(share) ? share : 0)) * 100);
}

export function scoreSpeech(left: ScoreSide, right: ScoreSide, timeLeft: number, leftText?: string, rightText?: string): string {
  const side = (t: ScoreSide, text?: string) => `${t.name} ${text ?? `${percent(t.share)} Prozent`}`;
  const s = Math.max(0, Math.ceil(timeLeft));
  return `${side(left, leftText)}, ${side(right, rightText)}. Noch ${Math.floor(s / 60)} Minuten ${s % 60} Sekunden`;
}

// ---------------------------------------------------------------------------
// Produktion, Figurenkarten, Kontrollgruppen

export interface QueueEntry {
  key: string;
  icon: HudIcon;
  label: string;
  progress?: number;
}

export interface UnitCardView {
  id: string;
  name: string;
  icon: HudIcon;
  /** Trockenheit 0 bis 1 (0 = nass). */
  dry: number;
  /** Art zum Gruppieren; fehlt sie, gilt der Name. */
  kind?: string;
  count?: number;
  note?: string;
}

export type UnitPickMode = 'only' | 'drop' | 'kind';

export interface UnitCardGroup {
  key: string;
  /** Erste Kennung der Gruppe (für `onPick`). */
  id: string;
  ids: string[];
  name: string;
  icon: HudIcon;
  /** Mittlere Trockenheit. */
  dry: number;
  count: number;
  note?: string;
}

/** Unter diesem Wert gilt eine Figur als „wird nass“ (Schraffur und Tropfen). */
export const DRY_LOW = 0.35;

export const UNIT_CARDS_MAX = 12;

/** Bis `max` Karten einzeln, darüber je Art eine Karte mit Anzahl (Reihenfolge des ersten Auftretens). */
export function unitCardGroups(units: readonly UnitCardView[], max = UNIT_CARDS_MAX): UnitCardGroup[] {
  const single = (u: UnitCardView): UnitCardGroup => ({ key: u.id, id: u.id, ids: [u.id], name: u.name, icon: u.icon, dry: u.dry, count: u.count ?? 1, ...(u.note ? { note: u.note } : {}) });
  if (units.length <= max) return units.map(single);
  const byKind = new Map<string, UnitCardView[]>();
  for (const u of units) {
    const k = u.kind ?? u.name;
    byKind.set(k, [...(byKind.get(k) ?? []), u]);
  }
  return [...byKind.entries()].map(([key, list]) => {
    const first = list[0]!;
    const count = list.reduce((s, u) => s + (u.count ?? 1), 0);
    return { key, id: first.id, ids: list.map((u) => u.id), name: first.kind ?? first.name, icon: first.icon, count, dry: list.reduce((s, u) => s + u.dry * (u.count ?? 1), 0) / Math.max(1, count) };
  });
}

export interface ControlGroupView {
  count: number;
  icon?: HudIcon;
}

// ---------------------------------------------------------------------------
// Meldungen

export type AlertTone = 'info' | 'warn' | 'good';

export interface HudAlert {
  id: string;
  text: string;
  icon?: HudIcon;
  tone: AlertTone;
  onGo?: () => void;
  /** Art für die Sperrzeit; fehlt sie, gilt die Kennung. */
  kind?: string;
  /** Zeitpunkt in ms; setzt `pushAlert`. */
  at?: number;
  ttlMs?: number;
  cooldownMs?: number;
  /** Schon weg, aber noch für die Sperrzeit gemerkt. */
  gone?: boolean;
}

export const ALERT_MAX = 4;
export const ALERT_TTL_MS = 6000;
export const ALERT_COOLDOWN_MS = 8000;

const kindOf = (a: HudAlert) => a.kind ?? a.id;
const cooling = (a: HudAlert, now: number) => now - (a.at ?? now) < (a.cooldownMs ?? ALERT_COOLDOWN_MS);

/** Die sichtbaren Meldungen, älteste zuerst. */
export function visibleAlerts(list: readonly HudAlert[]): HudAlert[] {
  return list.filter((a) => !a.gone);
}

/** Meldung anhängen: dieselbe Art erst nach der Sperrzeit wieder, höchstens vier sichtbar (die älteste weicht). */
export function pushAlert(list: readonly HudAlert[], alert: HudAlert, now: number): readonly HudAlert[] {
  if (list.some((a) => kindOf(a) === kindOf(alert) && cooling(a, now))) return list;
  let next: HudAlert[] = [...list.filter((a) => kindOf(a) !== kindOf(alert) && a.id !== alert.id), { ...alert, at: now, gone: false }];
  let over = visibleAlerts(next).length - ALERT_MAX;
  if (over > 0) next = next.map((a) => (!a.gone && over-- > 0 ? { ...a, gone: true } : a));
  return next;
}

export function dismissAlert(list: readonly HudAlert[], id: string): readonly HudAlert[] {
  return list.some((a) => a.id === id && !a.gone) ? list.map((a) => (a.id === id ? { ...a, gone: true } : a)) : list;
}

/** Abgelaufene ausblenden und vergessen, sobald auch die Sperrzeit vorbei ist. Ohne Änderung dieselbe Liste. */
export function expireAlerts(list: readonly HudAlert[], now: number): readonly HudAlert[] {
  let changed = false;
  const next: HudAlert[] = [];
  for (const a of list) {
    const gone = a.gone || now - (a.at ?? now) >= (a.ttlMs ?? ALERT_TTL_MS);
    if (gone && !cooling(a, now)) {
      changed = true;
      continue;
    }
    if (gone !== !!a.gone) changed = true;
    next.push(gone === !!a.gone ? a : { ...a, gone });
  }
  return changed ? next : list;
}

// ---------------------------------------------------------------------------
// Strategie-Karte

export type StrategyShape = 'dot' | 'square' | 'diamond' | 'star' | 'flag' | 'ring';

export interface StrategyMapPoint {
  id: string;
  x: number;
  z: number;
  shape: StrategyShape;
  color: string;
  /** Halbmesser in px bei 200 px Kartenbreite (Standard 3). */
  size?: number;
}

export interface StrategyMapPing {
  id: string;
  x: number;
  z: number;
  /** `hierhin`, `achtung`, `hilfe`, `danke`; Unbekanntes wird als Ring gezeigt. */
  kind: string;
  /** 0 (neu) bis 1 (verschwindet). */
  age: number;
}

export type Rgba = readonly [number, number, number, number];

/** `#rgb` oder `#rrggbb` in Farbwerte; anderes wird grau. */
export function hexRgba(color: string, alpha = 255): Rgba {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return [128, 128, 128, alpha];
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), alpha];
}

/** Raster (Zeile für Zeile, z zuerst) in RGBA-Bildpunkte; Werte ohne Farbe bleiben durchsichtig. */
export function gridPixels(grid: Uint8Array, cells: number, colors: readonly (Rgba | null | undefined)[]): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(cells * cells * 4);
  const n = Math.min(grid.length, cells * cells);
  for (let i = 0; i < n; i += 1) {
    const c = colors[grid[i]!];
    if (c) out.set(c, i * 4);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Teamtafel und Laden

export interface TeamBoardMember {
  id: string;
  name: string;
  icon: HudIcon;
  level?: number;
  /** Zustand in Worten, z. B. „sammelt“, „trocknet“. */
  state: string;
  dry?: number;
  mine?: boolean;
}

export interface TeamBoardTeam {
  name: string;
  color: string;
  mark: string;
  /** Teamwert, z. B. „2 Fahnen“. */
  total: string;
  members: readonly TeamBoardMember[];
}

export interface ShopItem {
  id: string;
  name: string;
  icon: HudIcon;
  cost: number;
  text: string;
  owned?: number;
  afford: boolean;
  /** Sperrgrund in Worten (z. B. „Alle Plätze belegt“). */
  blocked?: string;
  recommended?: boolean;
}

export interface ShopSlot {
  id?: string;
  name?: string;
  icon?: HudIcon;
}

export interface ShopPurse {
  icon: HudIcon;
  label: string;
  value: number;
}

/** Sperrgrund eines Ladenangebots in Worten oder `null`, wenn gekauft werden kann. */
export function shopBlock(item: Pick<ShopItem, 'afford' | 'blocked' | 'cost'>, purse: Pick<ShopPurse, 'label' | 'value'>): string | null {
  if (item.blocked) return item.blocked;
  if (item.afford) return null;
  const missing = item.cost - purse.value;
  return missing > 0 ? `Es fehlen ${missing} ${purse.label}` : `Zu wenig ${purse.label}`;
}

// ---------------------------------------------------------------------------
// Aufstellung

export type StratFormKind = 'desktop' | 'phone-landscape' | 'phone-portrait';

/** Aufstellung aus der Größe der Spielfläche (px). Unbekannte Größe gilt als Desktop. */
export function stratForm(width: number, height: number): StratFormKind {
  if (!(width > 0) || !(height > 0)) return 'desktop';
  if (width < height && width < 900) return 'phone-portrait';
  if (height < 560 || width < 900) return 'phone-landscape';
  return 'desktop';
}

/** Passende Kantenlänge der Karte je Aufstellung. */
export function stratMapSize(form: StratFormKind): number {
  return form === 'desktop' ? 200 : 112;
}
