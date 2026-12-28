import { countOf } from './containers';
import { defOf, type ActionId, type ContainerId, type Containers, type HudIcon, type ItemDef, type ItemId, type SlotRef } from './items';
import type { HudSpec, HudWidgetKind } from './layout';
import { meterSpeech, type SlotMeter } from './meter';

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
  /** Am Handy hochkant in mehrere Reihen brechen, wenn nicht alle Plätze nebeneinander passen, statt zu wischen. */
  wrap?: boolean;
}

export interface ActionDef {
  id: ActionId;
  /** 'Beutel', 'Setzen', 'Sammeln gehen'. */
  label: string;
  /** Tastenleiste, höchstens 12 Zeichen. */
  verb: string;
  icon: HudIcon;
  group: 'use' | 'build' | 'command' | 'inventory' | 'view' | 'social' | 'menu';
  /** Reicht die Aktion als `WorldInput`-Feld durch statt als Ereignis (halten möglich); `action` ist der Hecht (M3 #1762). */
  worldInput?: 'primary' | 'secondary' | 'jump' | 'sprint' | 'action';
  /** Wirkt, solange gehalten (Schürfen). */
  hold?: boolean;
  /** Fragt über `askConfirm` nach. */
  danger?: boolean;
  /**
   * Erscheint als Knopf im Ereignisband, sobald sie möglich ist (z. B. „Spielen“ am Spieltisch, „Rätsel lösen“ am Tor).
   * Zählt damit als sichtbarer Knopf (Punkt 5 von `hudContractChecks`), wenn die Welt den Baustein `feed` benutzt.
   */
  prompt?: boolean;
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
  /**
   * LT bleibt in diesem Modus Sekundär (z. B. Setzen der Ecken im Großbauen), auch wenn die Welt die Kontexttaste `benutzen`
   * führt. Ohne diesen Haken ist LT dort „Benutzen“ und setzt nur, wenn nichts zu benutzen ist.
   */
  noContext?: boolean;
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
  hecht: 'hecht',
  bag: 'bag',
  mode: 'mode',
  radial: 'radial',
  /** Kontexttaste „Benutzen“ (am Controller LT): Tür, Hinsetzen, Tischspiel, Truhe, Bewohner, Reiten … (Abschnitt 4.2, Controller-Belegung #1964). */
  benutzen: 'benutzen',
  map: 'map',
  menu: 'menu',
} as const;

const b = (action: ActionId, device: InputDevice, input: string, gesture?: InputBinding['gesture']): InputBinding => (gesture ? { action, device, input, gesture } : { action, device, input });

/**
 * Grundbelegung (Abschnitt 4.2); Welten ergänzen nur. Menü der Welt liegt auf dem sichtbaren Knopf, Esc und Start gehören der Plattform.
 * Controller wie bei Minecraft Bedrock (einheitlich in allen Welten, #1964): A Springen, B Ducken (keine Aktion; Menü: Zurück),
 * X Hecht, Y Beutel, RT Haupthandlung (Abbauen), LT Kontexttaste „Benutzen“ (fällt ohne Anlass auf Sekundär/Setzen zurück),
 * L3 Sprint, R3 Zeiger, Steuerkreuz hoch Modus, runter Reaktionen, Select Karte, Start Weltmenü.
 * X gehört auf Tastatur und Gamepad dem Hecht (Bewegungskern, #1762/#1822); die Haupthandlung liegt am Controller deshalb auf RT.
 */
export const DEFAULT_BINDINGS: readonly InputBinding[] = [
  b('use', 'keyboard', 'key:KeyF'),
  b('use', 'keyboard', 'key:Enter'),
  b('use', 'mouse', 'mouse:left'),
  b('use', 'touch', 'touch:action-a'),
  b('use', 'gamepad', 'pad:rt'),
  b('use', 'xr-controller', 'xr:right-trigger'),
  b('use', 'xr-hand', 'hand:pinch-right'),
  b('secondary', 'keyboard', 'key:KeyR'),
  b('secondary', 'mouse', 'mouse:right'),
  b('secondary', 'touch', 'touch:action-b'),
  // LT: Sekundär (Setzen). Führt die Welt die Kontexttaste `benutzen`, liegt LT dort darauf und setzt nur, wenn nichts zu benutzen ist
  // (`bindingsFor` ersetzt die Bindung). B ist nur noch Ducken (Menü: Zurück).
  b('secondary', 'gamepad', 'pad:lt'),
  b('benutzen', 'gamepad', 'pad:lt'),
  // VR (H3 #1806): Sekundär auf B rechts, damit der Griff rechts dem Hecht gehört.
  b('secondary', 'xr-controller', 'xr:b'),
  b('secondary', 'xr-hand', 'hand:pinch-left'),
  b('jump', 'keyboard', 'key:Space'),
  b('jump', 'touch', 'touch:jump'),
  b('jump', 'gamepad', 'pad:a'),
  b('jump', 'xr-controller', 'xr:a'),
  // Hecht (Aktionsknopf der Bewegung): `X` (Welten ohne Modus-Aktion nehmen auch `C`), Daumenknopf „Hecht“, Gamepad X,
  // VR-Controller Griff rechts (H3 #1806). Mit VR-Händen gibt es keinen (Teleport statt Springen, Sprinten und Hecht).
  b('hecht', 'keyboard', 'key:KeyX'),
  b('hecht', 'touch', 'touch:hecht'),
  b('hecht', 'gamepad', 'pad:x'),
  b('hecht', 'xr-controller', 'xr:right-grip'),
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
  // Radialmenü: Drücken öffnet, Drücken oder Wahl schließt (ohne Halten, Leitplanke 6; H2 #1805).
  b('radial', 'keyboard', 'key:KeyG'),
  b('radial', 'touch', 'touch:radial'),
  b('radial', 'gamepad', 'pad:dpad-down'),
  b('radial', 'xr-controller', 'xr:left-stick-press'),
  b('map', 'keyboard', 'key:KeyM'),
  b('map', 'touch', 'touch:minimap'),
  b('map', 'gamepad', 'pad:select'),
  b('menu', 'touch', 'touch:menu'),
  b('menu', 'xr-controller', 'xr:menu'),
  b('menu', 'xr-hand', 'hand:panel-menu'),
];

/**
 * Tasten des Standard-Gamepads (W3C „standard“) als Eingabe-Namen der Bindungen, Index = Tastennummer. Start und Home
 * gehören der Plattform; R3 schaltet seit H2 (#1805) den Zeiger der Konsole ein und aus (früher L3, das jetzt Sprint ist).
 */
export const PAD_INPUTS: readonly string[] = [
  'pad:a',
  'pad:b',
  'pad:x',
  'pad:y',
  'pad:lb',
  'pad:rb',
  'pad:lt',
  'pad:rt',
  'pad:select',
  'pad:start',
  'pad:l3',
  'pad:r3',
  'pad:dpad-up',
  'pad:dpad-down',
  'pad:dpad-left',
  'pad:dpad-right',
];

/** Eingaben, die der Plattform gehören (Esc, Start, R3 = Zeiger, `i`, Tab, F-Tasten, alles mit Strg/Alt/Meta) und keine Welt belegen darf. */
export function isReservedInput(input: string): boolean {
  if (/^key:.*(?:Control|Ctrl|Alt|Meta|Shift\+|\+)/.test(input)) return true;
  // KeyP ist die Sprechtaste der Räume (RoomVoice, G0 #1965).
  return /^key:(?:Escape|Tab|KeyI|KeyP|F\d{1,2})$/.test(input) || input === 'pad:start' || input === 'pad:home' || input === 'pad:r3';
}

/** Baustein, der einen festen Touch-Knopf der Grundbelegung zeigt. */
export const TOUCH_WIDGETS: Readonly<Record<string, HudWidgetKind>> = {
  'touch:action-a': 'touchActions',
  'touch:action-b': 'touchActions',
  'touch:jump': 'touchActions',
  'touch:hecht': 'touchActions',
  'touch:radial': 'radialButton',
  'touch:bag': 'bagButton',
  'touch:mode': 'modeButton',
  'touch:menu': 'menuButton',
  'touch:minimap': 'minimap',
};

function inMode(binding: InputBinding, mode: string): boolean {
  return !binding.modes || binding.modes.includes(mode);
}

/** Steuerkreuz-Eingabe? Sie wirkt nur in Modi mit `dpad: 'hud'`; bei `dpad: 'move'` läuft die Figur damit. */
export function isDpadInput(input: string): boolean {
  return input.startsWith('pad:dpad-');
}

/**
 * Wirksame Belegung eines Modus auf einem Gerät: Grundbelegung der Aktionen, die die Welt führt, dann ihre eigenen Bindungen.
 * Belegt die Welt eine Eingabe selbst, ersetzt das die Grundbelegung dieser Eingabe (z. B. `V` = Vorlage drehen im Modus „bauen“).
 * In Modi mit `dpad: 'move'` entfallen alle Steuerkreuz-Bindungen (dort bewegt das Steuerkreuz die Figur).
 */
export function bindingsFor(spec: Pick<HudSpec, 'actions' | 'bindings'> & Partial<Pick<HudSpec, 'widgets' | 'modes' | 'deck' | 'withoutDefaults'>>, mode: string, device: InputDevice): InputBinding[] {
  const known = new Set(spec.actions.map((a) => a.id));
  const dpadMoves = spec.modes?.find((m) => m.id === mode)?.dpad === 'move';
  const usable = (x: InputBinding) => !(dpadMoves && isDpadInput(x.input));
  const own = spec.bindings.filter((x) => x.device === device && inMode(x, mode) && known.has(x.action) && usable(x));
  const taken = new Set(own.map((x) => x.input));
  // Feste Touch-Knöpfe gibt es nur, wenn die Welt den Baustein dazu benutzt.
  const shown = (x: InputBinding) => !spec.widgets || !TOUCH_WIDGETS[x.input] || spec.widgets.includes(TOUCH_WIDGETS[x.input]!);
  // LT (Controller): mit Kontexttaste `benutzen` liegt sie dort, im Modus mit `noContext` bleibt sie Sekundär.
  const modeDef = spec.modes?.find((m) => m.id === mode);
  const contextOnLt = known.has('benutzen') && !modeDef?.noContext;
  const ltOk = (x: InputBinding) => x.input !== 'pad:lt' || (x.action === 'benutzen' ? contextOnLt : x.action !== 'secondary' || !contextOnLt);
  const defaults = DEFAULT_BINDINGS.filter((x) => x.device === device && known.has(x.action) && !taken.has(x.input) && !spec.withoutDefaults?.includes(x.input) && shown(x) && usable(x) && ltOk(x));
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
  'xr:a': 'A',
  'xr:b': 'B',
  'xr:x': 'X',
  'xr:y': 'Y',
  'xr:right-stick-y': 'Stick rechts hoch und runter',
  'hand:pinch-right': 'Kneifen rechts',
  'hand:pinch-left': 'Kneifen links',
  'hand:palm-face': 'Handfläche zum Gesicht',
};

/** Lesbarer Name einer Eingabe ('key:KeyB' → 'B', 'pad:rt' → 'RT'). */
/**
 * Kurzes Tastenzeichen für Knöpfe und die Tastenleiste (H2 #1805): Steuerkreuz als Pfeil (`↓`), sonst wie `inputLabel`.
 * Ganze Sätze („Drücke Steuerkreuz runter“) bleiben bei `hintFor`.
 */
export function inputShortLabel(input: string): string {
  return input.startsWith('pad:dpad-') ? LEGEND_NAMES[input]! : inputLabel(input);
}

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
  // Anlässe im Ereignisband (Tür, Hinsetzen, Tischspiel …) laufen am Controller über die Kontexttaste (LT, #1964).
  if (!binding && def?.prompt && action !== 'benutzen' && (device === 'gamepad' || device === 'keyboard')) {
    const ctx = bindingsFor(spec, modeId, device).find((x) => x.action === 'benutzen' && !x.input.startsWith('touch:'));
    if (ctx) return `Drücke ${inputLabel(ctx.input)}, wenn „${label}“ im Ereignisband steht`;
  }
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

/** Kurze Tastennamen für die Tastenleiste (`KeyLegend`). */
const LEGEND_NAMES: Readonly<Record<string, string>> = {
  'pad:dpad-up': '↑',
  'pad:dpad-down': '↓',
  'pad:dpad-left': '←',
  'pad:dpad-right': '→',
  'mouse:left': 'Linksklick',
  'mouse:right': 'Rechtsklick',
};

export interface LegendEntry {
  /** Tastenzeichen: 'B', 'Leertaste', 'RT'. */
  key: string;
  /** Verb der Aktion (höchstens 12 Zeichen). */
  verb: string;
  action: ActionId | null;
}

/** Höchstens so viele Einträge zeigt die Tastenleiste (Styleguide Abschnitt 5). */
export const KEY_LEGEND_MAX = 5;

/** Vorrang an Tastatur und Maus: Der Beutel steht vorn, seinen Knopf kann eine gefangene Maus nicht anklicken (#2211). */
const LEGEND_ORDER_KEYS = ['jump', 'use', 'bag', 'benutzen', 'hecht', 'secondary', 'mode', 'radial'];

/** Vorrang in der Tastenleiste am Controller: Springen, Hecht, Benutzen, Sekundär, Beutel, Modus, Radialmenü, dann die übrigen. */
const LEGEND_ORDER = ['jump', 'hecht', 'use', 'benutzen', 'secondary', 'bag', 'mode', 'radial'];

/**
 * Einträge der Tastenleiste (`KeyLegend`) aus der Belegung des Modus für die zuletzt benutzte Eingabe: am Gamepad die
 * wichtigsten Aktionen und „Start Menü“, an Tastatur und Maus „WASD Laufen“ und die wichtigsten Aktionen; am Handy keine.
 */
export function legendEntries(spec: Pick<HudSpec, 'actions' | 'bindings'> & Partial<Pick<HudSpec, 'widgets' | 'modes' | 'deck'>>, mode: string, device: InputDevice, max = KEY_LEGEND_MAX): LegendEntry[] {
  if (device === 'touch' || device === 'xr-controller' || device === 'xr-hand') return [];
  const pad = device === 'gamepad';
  const dev: InputDevice = pad ? 'gamepad' : 'keyboard';
  const out: LegendEntry[] = pad ? [] : [{ key: spec.deck?.modes.some((m) => m.id === mode) ? 'Pfeile' : 'WASD', verb: 'Laufen', action: null }];
  const order = pad ? LEGEND_ORDER : LEGEND_ORDER_KEYS;
  const rank = (id: ActionId) => (order.includes(id) ? order.indexOf(id) : order.length);
  const actions = [...spec.actions].sort((a, b) => rank(a.id) - rank(b.id));
  const room = Math.max(0, max - (pad ? 1 : 0));
  for (const a of actions) {
    if (out.length >= room) break;
    // An der Tastatur zählt die Maus mit (Linksklick benutzt), wenn die Taste fehlt.
    const all = [...bindingsFor(spec, mode, dev), ...(pad ? [] : bindingsFor(spec, mode, 'mouse'))];
    const binding = all.find((x) => x.action === a.id && !x.input.startsWith('touch:'));
    if (!binding) continue;
    out.push({ key: LEGEND_NAMES[binding.input] ?? inputLabel(binding.input), verb: a.verb, action: a.id });
  }
  if (pad) out.push({ key: 'Start', verb: 'Menü', action: null });
  return out.slice(0, max);
}

/**
 * Einheitliche Controller-Belegung (#1964): Diese Eingaben bedeuten in jeder Welt dasselbe, damit Kinder die Tasten richtig raten.
 * Die Liste nennt je Eingabe die Aktionen, die sie tragen darf (B hat keine: Ducken, im Menü Zurück). Alles andere ist eine Abweichung
 * und braucht einen Eintrag in `PAD_EXCEPTIONS` (`hudContractChecks` Punkt 12).
 */
export const PAD_CORE: Readonly<Record<string, readonly string[]>> = {
  'pad:a': ['jump'],
  'pad:b': [],
  'pad:y': ['bag'],
  'pad:select': ['map'],
  'pad:dpad-down': ['radial'],
};

export interface PadException {
  world: string;
  /** Modus, in dem die Abweichung gilt. */
  mode: string;
  input: string;
  action: ActionId;
  /** Warum die Grundbelegung hier nicht passt. */
  why: string;
}

const MOVING_DPAD = 'Das Steuerkreuz bewegt hier die Figur und der Beutel fehlt, darum liegen die Reaktionen auf Y.';
const COMMAND_MODE = 'Eigener Modus „Befehlen“: Die Befehle liegen auf den Gesichtstasten und dem Steuerkreuz (Befehlskarte).';
const BUILD_MODE = 'Eigener Modus „Großbauen“ mit eigener Steuerkreuz- und Select-Belegung; B hebt den Rahmen auf (Zurück-Bedeutung).';

/** Ausdrücklich eigene Modi und Welten, die von der Grundbelegung abweichen (je mit Begründung). */
export const PAD_EXCEPTIONS: readonly PadException[] = [
  { world: 'kloetzchenland', mode: 'werkzeuge', input: 'pad:select', action: 'wiederholen', why: BUILD_MODE },
  { world: 'kloetzchenland', mode: 'werkzeuge', input: 'pad:b', action: 'aufheben', why: BUILD_MODE },
  { world: 'kloetzchenland', mode: 'werkzeuge', input: 'pad:dpad-down', action: 'werkzeug', why: BUILD_MODE },
  { world: 'mutschelbach', mode: 'parcours', input: 'pad:b', action: 'ducken', why: 'B ist Ducken; im Glockenlauf steht das so in der Tastenleiste.' },
  { world: 'mutschelbach', mode: 'schwimmen', input: 'pad:b', action: 'tauchen', why: 'B ist Ducken; im Wasser taucht man damit ab und der Knopf heißt darum „Tauchen“.' },
  { world: 'figurenzauber', mode: 'geist', input: 'pad:b', action: 'sinken', why: 'B ist Ducken; als schwebender Geist geht es damit abwärts und der Knopf heißt darum „Tiefer“.' },
  ...['warten', 'gast', 'waechter', 'verwandler'].map((mode) => ({ world: 'figurenzauber', mode, input: 'pad:b', action: 'ducken', why: 'B ist Ducken; die Burg hat Kriechgänge und der Knopf heißt darum „Ducken“.' })),
  { world: 'brezelbach-3d', mode: 'bauen', input: 'pad:y', action: 'radial', why: MOVING_DPAD },
  { world: 'brezelbach-3d', mode: 'spazieren', input: 'pad:y', action: 'radial', why: MOVING_DPAD },
  { world: 'gipfelhuepfer', mode: 'laufen', input: 'pad:y', action: 'radial', why: MOVING_DPAD },
  { world: 'sammelfieber', mode: 'laufen', input: 'pad:y', action: 'radial', why: MOVING_DPAD },
  { world: 'sammelfieber', mode: 'befehlen', input: 'pad:y', action: 'sammeln', why: COMMAND_MODE },
  { world: 'sammelfieber', mode: 'befehlen', input: 'pad:b', action: 'korb', why: COMMAND_MODE },
  { world: 'sammelfieber', mode: 'befehlen', input: 'pad:dpad-down', action: 'hierher', why: COMMAND_MODE },
];

/** Abweichungen einer Welt von der Grundbelegung am Gamepad (leer = in Ordnung), je Modus aus der wirksamen Belegung. */
export function padCoreProblems(spec: Pick<HudSpec, 'world' | 'actions' | 'bindings' | 'modes'> & Partial<Pick<HudSpec, 'widgets'>>, exceptions: readonly PadException[] = PAD_EXCEPTIONS): string[] {
  const problems: string[] = [];
  for (const m of spec.modes) {
    for (const x of bindingsFor(spec, m.id, 'gamepad')) {
      const core = PAD_CORE[x.input];
      if (!core || core.includes(x.action)) continue;
      if (exceptions.some((e) => e.world === spec.world && e.mode === m.id && e.input === x.input && e.action === x.action)) continue;
      problems.push(`Modus ${m.id}: ${inputLabel(x.input)} gehört in allen Welten ${core.length > 0 ? `„${core.join('“ oder „')}“` : 'dem Ducken bzw. Zurück'}, nicht „${x.action}“ (eigener Modus? dann Eintrag in PAD_EXCEPTIONS mit Begründung)`);
    }
  }
  return problems;
}

/** Eine Zeile der Seite „Tasten“ im Weltmenü. */
export interface PadRow {
  key: string;
  verb: string;
}

const PAD_ROW_ORDER = ['pad:a', 'pad:b', 'pad:x', 'pad:y', 'pad:lt', 'pad:rt', 'pad:lb', 'pad:rb', 'pad:l3', 'pad:r3', 'pad:select', 'pad:dpad-up', 'pad:dpad-down', 'pad:dpad-left', 'pad:dpad-right', 'pad:start'];

/**
 * Zeilen der Seite „Tasten“ im Weltmenü: die wirksame Controller-Belegung des Modus aus der `HudSpec` (Gesichtstasten,
 * Schultertasten, Steuerkreuz, Select, Start) plus Sticks, Sprint, Ducken, Zeiger. Gleiche Tastennamen wie die Hinweise im Spiel.
 */
export function padKeyRows(spec: Pick<HudSpec, 'actions' | 'bindings' | 'modes'> & Partial<Pick<HudSpec, 'widgets' | 'crouch' | 'dive'>>, mode: string): PadRow[] {
  const modeDef = spec.modes.find((m) => m.id === mode) ?? spec.modes[0];
  const id = modeDef?.id ?? mode;
  const rows = new Map<string, string>();
  const labelOf = (action: ActionId) => spec.actions.find((a) => a.id === action)?.label ?? action;
  for (const x of bindingsFor(spec, id, 'gamepad')) {
    if (x.gesture === 'hold' || !PAD_ROW_ORDER.includes(x.input) || rows.has(x.input)) continue;
    rows.set(x.input, x.action === 'benutzen' ? 'Benutzen (was im Ereignisband steht)' : labelOf(x.action));
  }
  if (modeDef?.hotbar && !rows.has('pad:lb') && !rows.has('pad:rb')) {
    rows.set('pad:lb', 'Vorheriger Platz');
    rows.set('pad:rb', 'Nächster Platz');
  }
  else if (modeDef?.hotbar && !rows.has('pad:lb')) rows.set('pad:lb', 'Nächster Platz');
  if (spec.dive && !rows.has('pad:x')) rows.set('pad:x', 'Hechtsprung');
  if (!rows.has('pad:b')) rows.set('pad:b', spec.crouch ? 'Ducken (in Fenstern: Zurück)' : 'Zurück (in Fenstern)');
  if (!rows.has('pad:l3')) rows.set('pad:l3', 'Sprinten');
  rows.set('pad:r3', 'Zeiger ein und aus');
  rows.set('pad:start', 'Weltmenü');
  const list: PadRow[] = [
    { key: 'Linker Stick', verb: 'Laufen' },
    { key: 'Rechter Stick', verb: 'Umsehen' },
    ...PAD_ROW_ORDER.filter((i) => rows.has(i)).map((i) => ({ key: i === 'pad:start' ? 'Start' : inputLabel(i), verb: rows.get(i)! })),
  ];
  if (modeDef?.dpad === 'move') list.splice(2, 0, { key: 'Steuerkreuz', verb: 'Laufen' });
  return list;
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
  /** Zustandsbalken (G4 #1969), z. B. Abnutzung eines Werkzeugs; nur gesetzt, wenn die Welt ihn für den Gegenstand liefert. */
  meter?: SlotMeter;
}

/** Je Platz: Symbol, Anzahl, `disabled` (Anzahl 0) und Vorleser-Text. */
export function resolveHotbar(hotbar: Hotbar, containers: Containers, defs: readonly ItemDef[], actions: readonly ActionDef[] = [], meterOf?: (item: ItemId) => SlotMeter | null): ResolvedSlot[] {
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
      const meter = meterOf?.(slot.item) ?? null;
      return { index, kind: 'item', item: slot.item, icon: def?.icon ?? null, label, count, disabled: count === 0 || !def, speech: `${place}: ${label}, ${count} Stück${meterSpeech(meter)}`, ...(meter ? { meter } : {}) };
    }
    const stack = containers[slot.ref.container]?.slots[slot.ref.index] ?? null;
    if (!stack) return { index, kind: 'real', icon: null, label: '', count: 0, disabled: true, speech: `${place}: leer` };
    const def = defOf(defs, stack.item);
    const label = def?.name ?? stack.item;
    const meter = meterOf?.(stack.item) ?? null;
    return { index, kind: 'real', item: stack.item, icon: def?.icon ?? null, label, count: stack.count, disabled: false, speech: `${place}: ${label}, ${stack.count} Stück${meterSpeech(meter)}`, ...(meter ? { meter } : {}) };
  });
}
