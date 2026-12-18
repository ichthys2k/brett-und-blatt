import { countOf } from './containers';
import { defOf, type ActionId, type ContainerId, type Containers, type HudIcon, type ItemDef, type ItemId, type SlotRef } from './items';
import type { HudSpec, HudWidgetKind } from './layout';

/*
 * Leiste, Aktionen, Eingaben und Modi (Abschnitt 2.3) mit der Grundbelegung aus Abschnitt 4.2.
 * Jede Bedienung ist eine `ActionDef`; Tasten, Knöpfe und VR-Gesten sind nur Bindungen darauf.
 */

/** Zwei Arten von Plätzen (wie in Factorio): echt = dort liegt der Stapel; virtuell = Verweis oder Knopf. */
export type SlotKind = 'real' | 'virtual';

export type HotbarSlot = { kind: 'real'; ref: SlotRef } | { kind: 'item'; item: ItemId } | { kind: 'action'; action: ActionId } | null;

export interface Hotbar {
  id: string;
  /** Vorleser: 'Blockauswahl'. */
  label: string;
  /** 1..9 Plätze. */
  slots: HotbarSlot[];
  /** Behälter, aus denen 'item'-Plätze zählen und verbrauchen. */
  counts?: readonly ContainerId[];
  /** Darf das Kind Plätze selbst belegen? */
  editable: boolean;
}

export interface ActionDef {
  id: ActionId;
  /** 'Beutel', 'Setzen', 'Sammeln gehen'. */
  label: string;
  /** Tastenleiste, höchstens 12 Zeichen. */
  verb: string;
  icon: HudIcon;
  group: 'use' | 'build' | 'command' | 'inventory' | 'view' | 'social' | 'menu';
  /** Reicht die Aktion als `WorldInput`-Feld durch statt als Ereignis (halten möglich). */
  worldInput?: 'primary' | 'secondary' | 'jump' | 'sprint';
  /** Wirkt, solange gehalten (Schürfen). */
  hold?: boolean;
  /** Fragt über `askConfirm` nach. */
  danger?: boolean;
}

export type InputDevice = 'keyboard' | 'mouse' | 'touch' | 'gamepad' | 'xr-controller' | 'xr-hand';
export const INPUT_DEVICES: readonly InputDevice[] = ['keyboard', 'mouse', 'touch', 'gamepad', 'xr-controller', 'xr-hand'];

export interface InputBinding {
  action: ActionId;
  device: InputDevice;
  /** 'key:KeyB' · 'mouse:left' · 'wheel:up' · 'pad:rt' · 'xr:right-trigger' · 'hand:pinch-right' · 'touch:slot-2' */
  input: string;
  /** Standard 'press'. */
  gesture?: 'press' | 'hold' | 'double';
  /** Nur in diesen Modi; sonst überall. */
  modes?: readonly string[];
}

export interface HudMode {
  /** 'laufen', 'bauen', 'befehlen'. */
  id: string;
  label: string;
  /** Welche Leiste unten liegt. */
  hotbar?: string;
  /** Welche Befehlskarte rechts liegt. */
  commandCard?: string;
  /** Daumenknöpfe, höchstens `MAX_TOUCH_ACTIONS`. */
  touchActions: readonly ActionId[];
  /** Mausfang (Ego) oder freier Zeiger (Bauen, Strategie). */
  pointer: 'locked' | 'free';
  crosshair: 'none' | 'dot' | 'target';
  /** Steuerkreuz bewegt die Figur oder bedient das HUD. */
  dpad: 'move' | 'hud';
}

/** Höchstens drei Aktionsknöpfe im Daumenbereich (wie `MAX_TOUCH_ACTIONS` in welt3d). */
export const MAX_TOUCH_ACTIONS = 3;
/** Höchstens neun Plätze je Leiste. */
export const MAX_HOTBAR_SLOTS = 9;

/**
 * Kennungen der Standardaktionen. Eine Welt bekommt deren Grundbelegung, sobald sie eine `ActionDef` mit dieser Kennung führt.
 * Bewegen und Umsehen bleiben bei `WorldInputManager`; Plätze wählen (Ziffern, Mausrad, LB/RB) ist keine Aktion.
 */
export const STANDARD_ACTIONS = {
  use: 'use',
  secondary: 'secondary',
  jump: 'jump',
  bag: 'bag',
  mode: 'mode',
  radial: 'radial',
  map: 'map',
  menu: 'menu',
} as const;

const b = (action: ActionId, device: InputDevice, input: string, gesture?: InputBinding['gesture']): InputBinding => (gesture ? { action, device, input, gesture } : { action, device, input });

/** Grundbelegung (Abschnitt 4.2); Welten ergänzen nur. Menü der Welt liegt auf dem sichtbaren Knopf, Esc und Start gehören der Plattform. */
export const DEFAULT_BINDINGS: readonly InputBinding[] = [
  b('use', 'keyboard', 'key:KeyF'),
  b('use', 'keyboard', 'key:Enter'),
  b('use', 'mouse', 'mouse:left'),
  b('use', 'touch', 'touch:action-a'),
  b('use', 'gamepad', 'pad:x'),
  b('use', 'gamepad', 'pad:rt'),
  b('use', 'xr-controller', 'xr:right-trigger'),
  b('use', 'xr-hand', 'hand:pinch-right'),
  b('secondary', 'keyboard', 'key:KeyR'),
  b('secondary', 'mouse', 'mouse:right'),
  b('secondary', 'touch', 'touch:action-b'),
  b('secondary', 'gamepad', 'pad:b'),
  b('secondary', 'gamepad', 'pad:lt'),
  b('secondary', 'xr-controller', 'xr:right-grip'),
  b('secondary', 'xr-hand', 'hand:pinch-left'),
  b('jump', 'keyboard', 'key:Space'),
  b('jump', 'touch', 'touch:jump'),
  b('jump', 'gamepad', 'pad:a'),
  b('jump', 'xr-controller', 'xr:a'),
  b('bag', 'keyboard', 'key:KeyB'),
  b('bag', 'touch', 'touch:bag'),
  b('bag', 'gamepad', 'pad:y'),
  b('bag', 'xr-controller', 'xr:y'),
  b('bag', 'xr-hand', 'hand:palm-face'),
  b('mode', 'keyboard', 'key:KeyC'),
  b('mode', 'touch', 'touch:mode'),
  b('mode', 'gamepad', 'pad:dpad-up'),
  b('mode', 'xr-controller', 'xr:x'),
  b('mode', 'xr-hand', 'hand:fan-mode'),
  b('radial', 'keyboard', 'key:KeyG', 'hold'),
  b('radial', 'touch', 'touch:radial'),
  b('radial', 'gamepad', 'pad:dpad-down', 'hold'),
  b('radial', 'xr-controller', 'xr:left-stick-press'),
  b('map', 'keyboard', 'key:KeyM'),
  b('map', 'touch', 'touch:minimap'),
  b('map', 'gamepad', 'pad:select'),
  b('menu', 'touch', 'touch:menu'),
  b('menu', 'xr-controller', 'xr:menu'),
  b('menu', 'xr-hand', 'hand:panel-menu'),
];

/** Eingaben, die der Plattform gehören (Esc, Start, `i`, Tab, F-Tasten, alles mit Strg/Alt/Meta) und keine Welt belegen darf. */
export function isReservedInput(input: string): boolean {
  if (/^key:.*(?:Control|Ctrl|Alt|Meta|Shift\+|\+)/.test(input)) return true;
  return /^key:(?:Escape|Tab|KeyI|F\d{1,2})$/.test(input) || input === 'pad:start' || input === 'pad:home';
}

/** Baustein, der einen festen Touch-Knopf der Grundbelegung zeigt. */
export const TOUCH_WIDGETS: Readonly<Record<string, HudWidgetKind>> = {
  'touch:action-a': 'touchActions',
  'touch:action-b': 'touchActions',
  'touch:jump': 'touchActions',
  'touch:radial': 'touchActions',
  'touch:bag': 'bagButton',
  'touch:mode': 'modeButton',
  'touch:menu': 'menuButton',
  'touch:minimap': 'minimap',
};

function inMode(binding: InputBinding, mode: string): boolean {
  return !binding.modes || binding.modes.includes(mode);
}

/**
 * Wirksame Belegung eines Modus auf einem Gerät: Grundbelegung der Aktionen, die die Welt führt, dann ihre eigenen Bindungen.
 * Belegt die Welt eine Eingabe selbst, ersetzt das die Grundbelegung dieser Eingabe (z. B. `R` = Vorlage drehen im Modus „bauen“).
 */
export function bindingsFor(spec: Pick<HudSpec, 'actions' | 'bindings'> & Partial<Pick<HudSpec, 'widgets'>>, mode: string, device: InputDevice): InputBinding[] {
  const known = new Set(spec.actions.map((a) => a.id));
  const own = spec.bindings.filter((x) => x.device === device && inMode(x, mode) && known.has(x.action));
  const taken = new Set(own.map((x) => x.input));
  // Feste Touch-Knöpfe gibt es nur, wenn die Welt den Baustein dazu benutzt.
  const shown = (x: InputBinding) => !spec.widgets || !TOUCH_WIDGETS[x.input] || spec.widgets.includes(TOUCH_WIDGETS[x.input]!);
  const defaults = DEFAULT_BINDINGS.filter((x) => x.device === device && known.has(x.action) && !taken.has(x.input) && shown(x));
  return [...defaults, ...own];
}

const KEY_NAMES: Readonly<Record<string, string>> = {
  Space: 'Leertaste',
  Enter: 'Enter',
  Backspace: 'Rücktaste',
  Escape: 'Esc',
  ArrowUp: 'Pfeil hoch',
  ArrowDown: 'Pfeil runter',
  ArrowLeft: 'Pfeil links',
  ArrowRight: 'Pfeil rechts',
  ShiftLeft: 'Umschalt',
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '−',
  Equal: '+',
};

const OTHER_NAMES: Readonly<Record<string, string>> = {
  'mouse:left': 'Linksklick',
  'mouse:right': 'Rechtsklick',
  'mouse:middle': 'Mausrad-Klick',
  'wheel:up': 'Mausrad hoch',
  'wheel:down': 'Mausrad runter',
  'pad:lt': 'LT',
  'pad:rt': 'RT',
  'pad:lb': 'LB',
  'pad:rb': 'RB',
  'pad:l3': 'L3',
  'pad:r3': 'R3',
  'pad:select': 'Select',
  'pad:dpad-up': 'Steuerkreuz hoch',
  'pad:dpad-down': 'Steuerkreuz runter',
  'pad:dpad-left': 'Steuerkreuz links',
  'pad:dpad-right': 'Steuerkreuz rechts',
  'xr:right-trigger': 'Abzug rechts',
  'xr:left-trigger': 'Abzug links',
  'xr:right-grip': 'Griff rechts',
  'xr:left-grip': 'Griff links',
  'xr:left-stick-press': 'Stick links drücken',
  'xr:right-stick-press': 'Stick rechts drücken',
  'xr:menu': 'Menütaste',
  'hand:pinch-right': 'Kneifen rechts',
  'hand:pinch-left': 'Kneifen links',
  'hand:palm-face': 'Handfläche zum Gesicht',
};

/** Lesbarer Name einer Eingabe ('key:KeyB' → 'B', 'pad:rt' → 'RT'). */
export function inputLabel(input: string): string {
  if (OTHER_NAMES[input]) return OTHER_NAMES[input];
  const [kind, rest = ''] = input.split(':', 2) as [string, string | undefined];
  if (kind === 'key') {
    if (/^Key[A-Z]$/.test(rest)) return rest.slice(3);
    if (/^Digit\d$/.test(rest)) return rest.slice(5);
    return KEY_NAMES[rest] ?? rest;
  }
  if (kind === 'pad' || kind === 'xr') return rest.toUpperCase();
  return rest;
}

/** Hinweistext für eine Aktion nach der zuletzt benutzten Eingabe, z. B. „Drücke B“ oder „Tippe auf „Beutel““. */
export function hintFor(spec: Pick<HudSpec, 'actions' | 'bindings' | 'modes'>, action: ActionId, device: InputDevice, mode?: string): string {
  const def = spec.actions.find((a) => a.id === action);
  const label = def?.label ?? action;
  const modeId = mode ?? spec.modes[0]?.id ?? '';
  const binding = bindingsFor(spec, modeId, device).find((x) => x.action === action);
  if (!binding || binding.input.startsWith('touch:')) {
    if (device === 'touch') return `Tippe auf „${label}“`;
    if (device === 'mouse') return `Klicke auf „${label}“`;
    if (device === 'xr-controller' || device === 'xr-hand') return `Wähle „${label}“ auf der Tafel`;
    return `„${label}“ im Menü`;
  }
  const name = inputLabel(binding.input);
  if (binding.gesture === 'hold') return `Halte ${name}`;
  if (binding.gesture === 'double') return `${name} zweimal`;
  if (device === 'mouse' || device === 'xr-hand') return name;
  return `Drücke ${name}`;
}

export interface ResolvedSlot {
  index: number;
  kind: 'real' | 'item' | 'action' | 'empty';
  item?: ItemId;
  action?: ActionId;
  icon: HudIcon | null;
  label: string;
  /** Anzahl bei Gegenständen, sonst `null`. */
  count: number | null;
  /** Anzahl 0 oder unbekannter Verweis. */
  disabled: boolean;
  /** Vorleser-Text: „Platz 3: Holz, 12 Stück“. */
  speech: string;
}

/** Je Platz: Symbol, Anzahl, `disabled` (Anzahl 0) und Vorleser-Text. */
export function resolveHotbar(hotbar: Hotbar, containers: Containers, defs: readonly ItemDef[], actions: readonly ActionDef[] = []): ResolvedSlot[] {
  const counting = (hotbar.counts ?? []).map((id) => containers[id]).filter((c) => c !== undefined);
  return hotbar.slots.map((slot, index): ResolvedSlot => {
    const place = `Platz ${index + 1}`;
    if (!slot) return { index, kind: 'empty', icon: null, label: '', count: null, disabled: true, speech: `${place}: leer` };
    if (slot.kind === 'action') {
      const a = actions.find((x) => x.id === slot.action);
      const label = a?.label ?? slot.action;
      return { index, kind: 'action', action: slot.action, icon: a?.icon ?? null, label, count: null, disabled: !a, speech: `${place}: ${label}` };
    }
    if (slot.kind === 'item') {
      const def = defOf(defs, slot.item);
      const label = def?.name ?? slot.item;
      const count = countOf(counting, slot.item);
      return { index, kind: 'item', item: slot.item, icon: def?.icon ?? null, label, count, disabled: count === 0 || !def, speech: `${place}: ${label}, ${count} Stück` };
    }
    const stack = containers[slot.ref.container]?.slots[slot.ref.index] ?? null;
    if (!stack) return { index, kind: 'real', icon: null, label: '', count: 0, disabled: true, speech: `${place}: leer` };
    const def = defOf(defs, stack.item);
    const label = def?.name ?? stack.item;
    return { index, kind: 'real', item: stack.item, icon: def?.icon ?? null, label, count: stack.count, disabled: false, speech: `${place}: ${label}, ${stack.count} Stück` };
  });
}
