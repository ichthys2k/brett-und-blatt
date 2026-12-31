import { KnsButton, KnsDialog, KnsField, useInputIntent } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { AmountBar } from './AmountBar';
import { Hotbar } from './Hotbar';
import { useHud } from './HudRoot';
import { InventoryGrid, type InventoryGridProps } from './InventoryGrid';
import { useDragItems, type DragSource, type DragTarget } from './useDragItems';
import { BULK_LABELS, bindingsFor, bulkIntents, defOf, half, collectSlot, moveSlot, shiftSlot, slotContainer, HOTBAR_SIZE, transferTargets, type Container, type ContainerId, type HudIntent, type HudSpec, type ItemDef, type ItemId, type ItemStack, type ResolvedSlot, type SlotRef, playHudSound, type BulkAction, type SlotLayout, type SlotPrefer } from './light';

/*
 * Behälterfenster (Abschnitt 5, `ContainerWindow`): ein oder zwei Behälter mit Reitern (Kategorien) und Suche, darunter die
 * Leiste als Ablageziel. Verschieben in zwei Schritten (aufnehmen, ablegen), Teilen über die Mengenleiste, Schnellverschieben
 * über Umschalt-Klick, Doppeltippen oder den Knopf am aufgenommenen Stapel. „In der Hand“ ist nur eine Auswahl der Oberfläche:
 * Schließen legt nichts ab und verliert nichts. Auf dem Handy kommt das Fenster als Blatt von unten (`KnsDialog` im Hochformat).
 *
 * Controller (H2 #1805): Steuerkreuz bewegt den Fokus über die Plätze, A nimmt auf und legt ab, LB/RB wechseln die Reiter,
 * LT/RT ändern die Menge in der Hand, Y verschiebt schnell, X zeigt die Großansicht, B schließt. Der Fokus startet auf dem
 * zuletzt benutzten Platz (sonst dem ersten belegten); eine Tastenzeile unten nennt die Belegung.
 *
 * Handhabung wie in Minecraft und Hytale: Plätze der Leiste lassen sich aufnehmen, tauschen und herausziehen; Ziffer 1–9
 * über einem Gegenstand legt ihn auf diesen Platz (oder tauscht); Umschalt-Klick legt in die Leiste bzw. nimmt heraus;
 * `Q` legt eins ab (`Strg`/Umschalt: den Stapel), wo Ablegen erlaubt ist. Mit zweitem Behälter nimmt der Rechtsklick (X am
 * Controller) die Hälfte oder legt eins ab, das Mausrad bei gehaltener rechter Taste ändert die Menge.
 */

export interface ContainerWindowHotbar {
  slots: readonly ResolvedSlot[];
  label: string;
  selected: number;
  onSelect: (index: number) => void;
  /** Ein aufgenommener Gegenstand wird auf einen Platz gelegt (nur bei `Hotbar.editable`). */
  onAssign?: (index: number, item: ItemId) => void;
  /** Zwei Plätze tauschen (auch mit einem leeren Platz). */
  onSwap?: (from: number, to: number) => void;
  /** Gegenstand aus der Leiste nehmen; er bleibt im Beutel. */
  onClear?: (index: number) => void;
  hideCounts?: boolean;
}

/**
 * Echte Plätze mit Stapeln für den ersten Behälter (einen Zählbeutel): Das Fenster zeigt Beutel und Leiste als Plätze. Züge
 * im Beutel ändern nur die Aufteilung; Züge nach draußen gehen wie bisher als Züge auf den Zählbeutel an die Welt.
 */
export interface ContainerWindowSlots {
  layout: SlotLayout;
  onChange: (layout: SlotLayout) => void;
  /** Vor einem Zug nach draußen oder herein: von welchem Platz genommen, wohin gelegt wird. */
  onPrefer: (prefer: SlotPrefer) => void;
  selected: number;
  /** `false`: nur Beutelplätze, ohne Leistenreihe darunter (die Leiste der Welt zeigt dann etwas anderes). */
  bar?: boolean;
}

export interface ContainerWindowProps {
  title: string;
  spec: Pick<HudSpec, 'items' | 'categories' | 'transfer'>;
  containers: readonly { container: Container; label: string; emptyText?: string; hideCounts?: boolean }[];
  onIntent: (intent: HudIntent) => void;
  onClose: () => void;
  hotbar?: ContainerWindowHotbar;
  slots?: ContainerWindowSlots;
  /** Eigenes Schnellverschieben (z. B. „in die Leiste“), sonst nach `spec.transfer`. */
  quick?: { label: string; run: (ref: SlotRef, count: number) => void };
  /**
   * Ablegen in die Welt (Item-System B): zeigt neben „Rüberlegen“ einen Knopf, der die in der Hand gewählte Menge ablegt
   * (nur wo `allowed` es für diesen Platz erlaubt). Gleiche Mengenleiste, kein eigener Tastendruck.
   */
  drop?: {
    label?: string;
    allowed: (ref: SlotRef) => boolean;
    run: (ref: SlotRef, count: number) => void;
    /** Auch wer einen Stapel aus dem Fenster zieht, legt ihn ab. */
    pull?: boolean;
  };
  /**
   * Sammelknöpfe zwischen Beutel und Kiste (Etappe 4). `actions`: nur was diese Kiste kann (Standard: alle drei); `limit`:
   * höchstens so viele Züge je Knopfdruck. Jeder Zug geht einzeln über `onIntent`.
   */
  bulk?: { bag: ContainerId; chest: ContainerId; actions?: readonly BulkAction[]; limit?: number };
  /** Meldet einen Satz für die Ansage (Aufnehmen, Ablegen). */
  announce?: (text: string) => void;
  /** Zustandsbalken in den Plätzen (Abnutzung). */
  meterOf?: InventoryGridProps['meterOf'];
  /** Zweite Spalte (Basteln); auf schmalen Fenstern ein eigener Reiter neben `title`. */
  side?: { label: string; node: ReactNode; start?: boolean };
  /** Weiteres unter den Plätzen (z. B. Basteln bis zum Rezeptbuch in H4). */
  children?: ReactNode;
}

interface Held {
  ref: SlotRef;
  count: number;
}

const ALL = 'alle';

/** Zuletzt benutzter Platz je Behälter (Startziel beim nächsten Öffnen, nur für diese Sitzung). */
const lastSlot = new Map<ContainerId, number>();

/** Platz unter dem Fokus (Steuerkreuz) als `SlotRef`. */
function focusedSlot(): SlotRef | null {
  if (typeof document === 'undefined') return null;
  const el = document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>('[data-hud-cell]') : null;
  const container = el?.dataset.hudContainer;
  const index = Number(el?.dataset.hudCell);
  return el && container && Number.isInteger(index) ? { container, index } : null;
}

function stackAt(containers: ContainerWindowProps['containers'], ref: SlotRef): ItemStack | null {
  return containers.find((c) => c.container.id === ref.container)?.container.slots[ref.index] ?? null;
}

export function ContainerWindow({ title, spec, containers: counted, onIntent: send, onClose, slots: slotted, hotbar: links, quick, drop, bulk, announce, meterOf, side, children }: ContainerWindowProps) {
  const hud = useHud();
  const say = announce ?? hud.announce;
  const bagId = counted[0]!.container.id;
  // Mit echten Plätzen zeigt der erste Behälter die Aufteilung statt des Zählbeutels; die Leiste ist Teil davon.
  const containers = useMemo(() => (slotted ? counted.map((c, i) => (i === 0 ? { ...c, container: slotContainer(c.container.id, slotted.layout) } : c)) : counted), [counted, slotted]);
  const hotbar = slotted ? undefined : links;
  /** Platz im Zählbeutel und Menge zu einem Platz der Aufteilung. */
  const counterOf = (ref: SlotRef, count?: number): { ref: SlotRef; count: number } | null => {
    const stack = slotted?.layout[ref.index];
    if (!stack) return null;
    const index = counted[0]!.container.slots.findIndex((s) => s?.item === stack.item);
    return index < 0 ? null : { ref: { container: bagId, index }, count: Math.min(count ?? stack.count, stack.count) };
  };
  const onIntent = (intent: HudIntent) => {
    if (!slotted || (intent.type !== 'move' && intent.type !== 'quick')) return send(intent);
    if (intent.from.container === bagId) {
      if (intent.type === 'move' && intent.to.container === bagId) {
        const next = moveSlot(slotted.layout, spec.items, intent.from.index, intent.to.index, intent.count);
        if (next) slotted.onChange(next);
        return;
      }
      const out = counterOf(intent.from, intent.count);
      if (!out) return;
      slotted.onPrefer({ take: intent.from.index });
      send({ ...intent, from: out.ref, count: out.count });
      return;
    }
    if (intent.type === 'move' && intent.to.container === bagId) slotted.onPrefer({ put: intent.to.index });
    send(intent);
  };
  const [tab, setTab] = useState<string>(ALL);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [page, setPage] = useState<'main' | 'side'>(side?.start ? 'side' : 'main');
  const [held, setHeld] = useState<Held | null>(null);
  // Platz der Leiste, dessen Gegenstand in der Hand liegt (nie zugleich mit `held`).
  const [heldSlot, setHeldSlot] = useState<number | null>(null);

  // Klang beim Öffnen und Schließen des Fensters (Beutel bzw. Kiste).
  useEffect(() => {
    playHudSound('bag-open');
    return () => playHudSound('bag-close');
  }, []);

  // Verschwindet der aufgenommene Stapel (Abgleich, Verbrauch), ist nichts mehr in der Hand.
  const heldStack = held ? stackAt(containers, held.ref) : null;
  useEffect(() => {
    if (held && (!heldStack || held.count > heldStack.count)) setHeld(heldStack ? { ...held, count: heldStack.count } : null);
  }, [held, heldStack]);

  const tabs = useMemo(() => [{ id: ALL, label: 'Alle' }, ...spec.categories], [spec.categories]);
  const needle = search.trim().toLowerCase();
  const filter = (stack: ItemStack, def: ItemDef | undefined) => (tab === ALL || def?.category === tab) && (!needle || (def?.name ?? stack.item).toLowerCase().includes(needle));

  const nameOf = (item: ItemId) => defOf(spec.items, item)?.name ?? item;
  // Ohne zweiten Behälter geht Schnellverschieben in die Leiste (Minecraft: Umschalt-Klick).
  const toHotbar = !quick && containers.length === 1 && Boolean(hotbar?.onAssign);
  const bar = Boolean(slotted) && slotted!.bar !== false;
  const within = bar && containers.length === 1;
  const two = containers.length > 1;
  // Zählen Mengen (zweiter Behälter oder echte Plätze), wirken Rechtsklick und X wie in Minecraft.
  const amounts = two || Boolean(slotted);
  const canQuick = (ref: SlotRef) => Boolean(quick) || toHotbar || within || Boolean(transferTargets(spec, ref.container));
  const slotItem = (index: number): ItemId | undefined => hotbar?.slots[index]?.item;

  const assign = (index: number, item: ItemId) => {
    hotbar?.onAssign?.(index, item);
    say(`${nameOf(item)} liegt jetzt auf Platz ${index + 1}`);
  };
  const swapSlots = (from: number, to: number) => {
    if (!hotbar?.onSwap || from === to) return false;
    hotbar.onSwap(from, to);
    say(`Platz ${from + 1} und ${to + 1} getauscht`);
    return true;
  };
  const clearSlot = (index: number) => {
    const item = slotItem(index);
    setHeldSlot(null);
    if (!hotbar?.onClear || !item) return false;
    hotbar.onClear(index);
    say(`${nameOf(item)} aus der Leiste genommen`);
    return true;
  };
  /** Freier Platz, sonst ein leergebrauchter, sonst der gewählte; liegt der Gegenstand schon dort, bleibt er. */
  const stow = (item: ItemId) => {
    if (!hotbar) return;
    const at = hotbar.slots.findIndex((s) => s.item === item);
    if (at >= 0) {
      // Schon in der Leiste: Platz wählen, dann liegt es in der Hand.
      hotbar.onSelect(at);
      say(`${nameOf(item)} liegt auf Platz ${at + 1}`);
      return;
    }
    const free = hotbar.slots.findIndex((s) => s.kind === 'empty');
    const spent = hotbar.slots.findIndex((s) => s.count === 0);
    assign(free >= 0 ? free : spent >= 0 ? spent : hotbar.selected, item);
  };

  const runQuick = (ref: SlotRef, count?: number) => {
    const stack = stackAt(containers, ref);
    if (!stack) return;
    const n = count ?? stack.count;
    setHeldSlot(null);
    if (within) slotted!.onChange(shiftSlot(slotted!.layout, spec.items, ref.index));
    else if (quick) quick.run(ref, n);
    else if (toHotbar) stow(stack.item);
    else onIntent(n >= stack.count ? { type: 'quick', from: ref } : { type: 'quick', from: ref, count: n });
    setHeld(null);
  };

  const onSlot = (ref: SlotRef) => {
    lastSlot.set(ref.container, ref.index);
    const stack = stackAt(containers, ref);
    const form = containers.find((c) => c.container.id === ref.container)?.container.form;
    if (heldSlot !== null) {
      // Gegenstand aus der Leiste in der Hand: auf einen anderen legen tauscht ihn hinein, sonst wandert er zurück.
      if (stack && stack.item !== slotItem(heldSlot)) assign(heldSlot, stack.item);
      else clearSlot(heldSlot);
      setHeldSlot(null);
      return;
    }
    if (!held) {
      if (!stack) return;
      setHeld({ ref, count: stack.count });
      say(`${nameOf(stack.item)}, ${stack.count} Stück, aufgenommen`);
      return;
    }
    if (held.ref.container === ref.container && held.ref.index === ref.index) {
      setHeld(null);
      say('Zurückgelegt');
      return;
    }
    // Im Zählbeutel gibt es keine Plätze zum Umsortieren: der neue Stapel kommt in die Hand.
    if (held.ref.container === ref.container && form === 'pouch') {
      if (stack) {
        setHeld({ ref, count: stack.count });
        say(`${nameOf(stack.item)}, ${stack.count} Stück, aufgenommen`);
      }
      return;
    }
    const from = stackAt(containers, held.ref);
    if (!from) {
      setHeld(null);
      return;
    }
    onIntent(held.count >= from.count ? { type: 'move', from: held.ref, to: ref } : { type: 'move', from: held.ref, to: ref, count: held.count });
    say(`${nameOf(from.item)} abgelegt`);
    setHeld(null);
  };

  /** Ablegen in die Welt: mit echten Plätzen über den Zählbeutel. */
  const dropStack = (ref: SlotRef, count: number) => {
    if (!drop) return;
    if (!slotted || ref.container !== bagId) return drop.run(ref, count);
    const out = counterOf(ref, count);
    if (!out) return;
    slotted.onPrefer({ take: ref.index });
    drop.run(out.ref, out.count);
  };

  // Sammelknöpfe rechnen mit dem Zählbeutel (ihre Züge gehen unverändert an die Welt).
  const bulkBag = bulk ? counted.find((c) => c.container.id === bulk.bag)?.container : undefined;
  const bulkChest = bulk ? counted.find((c) => c.container.id === bulk.chest)?.container : undefined;
  const bulkButtons =
    bulk && bulkBag && bulkChest
      ? (bulk.actions ?? (['takeAll', 'deposit', 'sort'] as const)).map((action) => ({ action, intents: bulkIntents(action, bulkBag, bulkChest, spec.items, bulk.limit) }))
      : [];
  const runBulk = (action: BulkAction, intents: readonly HudIntent[]) => {
    setHeld(null);
    if (intents.length === 0) {
      say(`${BULK_LABELS[action]}: gerade nichts zu tun`);
      return;
    }
    for (const intent of intents) send(intent);
    say(BULK_LABELS[action]);
  };

  const onHotbar = (index: number) => {
    if (!hotbar) return;
    const stack = held ? stackAt(containers, held.ref) : null;
    if (stack && hotbar.onAssign) {
      assign(index, stack.item);
      setHeld(null);
      return;
    }
    if (heldSlot !== null) {
      if (!swapSlots(heldSlot, index)) say('Zurückgelegt');
      setHeldSlot(null);
      return;
    }
    hotbar.onSelect(index);
    const item = slotItem(index);
    if (item && (hotbar.onSwap || hotbar.onClear)) {
      setHeldSlot(index);
      say(`${nameOf(item)} aus Platz ${index + 1} aufgenommen`);
    }
  };

  /** Rechtsklick bzw. X wie in Minecraft, nur mit zweitem Behälter (dort zählen Mengen). */
  const onAlt = (ref: SlotRef) => {
    const stack = stackAt(containers, ref);
    if (heldSlot !== null) {
      onSlot(ref);
      return;
    }
    if (!held) {
      if (!stack) return;
      const count = half(stack.count);
      setHeld({ ref, count });
      say(`${nameOf(stack.item)}, ${count} Stück, aufgenommen`);
      return;
    }
    const from = stackAt(containers, held.ref);
    if (!from) return;
    const form = containers.find((c) => c.container.id === ref.container)?.container.form;
    if (ref.container === held.ref.container && (ref.index === held.ref.index || form === 'pouch')) {
      setHeld(null);
      say('Zurückgelegt');
      return;
    }
    onIntent({ type: 'move', from: held.ref, to: ref, count: 1 });
    say(`Ein ${nameOf(from.item)} abgelegt`);
    setHeld(held.count > 1 ? { ...held, count: held.count - 1 } : null);
  };

  // Ziehen (Etappe 2): dieselben Zugvorschläge wie Aufnehmen und Ablegen, immer mit dem ganzen Stapel.
  const body = useRef<HTMLDivElement>(null);
  useDragItems(body, (source: DragSource, to: DragTarget | null) => {
    setHeldSlot(null);
    if (source.kind === 'hotbar') {
      if (to?.kind === 'hotbar') {
        if (!swapSlots(source.index, to.index)) return false;
      } else {
        // Auf einen Gegenstand im Beutel gezogen: tauschen; irgendwo anders hin: aus der Leiste nehmen.
        const other = to && to.ref.index >= 0 ? stackAt(containers, to.ref) : null;
        if (other && other.item !== slotItem(source.index) && hotbar?.onAssign) assign(source.index, other.item);
        else if (!clearSlot(source.index)) return false;
      }
      playHudSound('move');
      setHeld(null);
      return true;
    }
    const from = source.ref;
    const stack = stackAt(containers, from);
    if (!stack || !to) return false;
    if (to.kind === 'hotbar') {
      if (!hotbar?.onAssign) return false;
      assign(to.index, stack.item);
      playHudSound('move');
      setHeld(null);
      return true;
    }
    if (to.ref.container === from.container) {
      const form = containers.find((c) => c.container.id === from.container)?.container.form;
      if (form === 'pouch' || to.ref.index < 0 || to.ref.index === from.index) return false;
      onIntent({ type: 'move', from, to: to.ref });
    } else if (to.ref.index < 0) {
      // Auf die freie Fläche des anderen Behälters: derselbe Weg wie „Rüberlegen“.
      if (!canQuick(from)) return false;
      runQuick(from, stack.count);
      return true;
    } else {
      onIntent({ type: 'move', from, to: to.ref });
    }
    say(`${nameOf(stack.item)} abgelegt`);
    setHeld(null);
    return true;
  }, drop?.pull ? (from: SlotRef) => {
    const stack = stackAt(containers, from);
    if (!stack || !drop.allowed(from)) return false;
    dropStack(from, stack.count);
    setHeld(null);
    say(`${nameOf(stack.item)} abgelegt`);
    return true;
  } : undefined);

  /** Platz unter Zeiger oder Fokus, je nachdem, was zuletzt berührt wurde (Ziffern und `Q`). */
  const pointed = useRef<HTMLElement | null>(null);
  const point = (event: { target: EventTarget }) => {
    pointed.current = (event.target as HTMLElement).closest<HTMLElement>('[data-hud-cell], [data-hud-slot]');
  };

  // Mausrad bei gehaltener rechter Taste ändert die Menge in der Hand (Hytale).
  const wheel = useRef<(event: WheelEvent) => void>(() => undefined);
  wheel.current = (event) => {
    if (!(event.buttons & 2) || !held || !heldStack || event.deltaY === 0) return;
    event.preventDefault();
    const step = (event.deltaY < 0 ? 1 : -1) * (event.shiftKey ? 5 : 1);
    setHeld({ ...held, count: Math.max(1, Math.min(heldStack.count, held.count + step)) });
  };
  useEffect(() => {
    const el = body.current;
    const onWheel = (event: WheelEvent) => wheel.current(event);
    el?.addEventListener('wheel', onWheel, { passive: false });
    return () => el?.removeEventListener('wheel', onWheel);
  }, []);

  const stepTab = (step: number) => {
    const i = tabs.findIndex((t) => t.id === tab);
    setTab(tabs[(i + step + tabs.length) % tabs.length]!.id);
    // Verschwindet der Platz unter dem Fokus (anderer Reiter), steht der Fokus danach auf dem ersten Platz.
    requestAnimationFrame(() => {
      const active = document.activeElement;
      const win = document.querySelector<HTMLElement>('[data-hud-window]');
      if (!win || (active instanceof HTMLElement && active !== win && win.contains(active))) return;
      (win.querySelector<HTMLElement>('[data-hud-cell]') ?? win.querySelector<HTMLElement>('[data-hud-tab][aria-selected="true"]'))?.focus({ preventScroll: true });
    });
  };

  // X wie in Minecraft Bedrock: Hälfte nehmen bzw. eins ablegen. Vor der Großansicht (18), sonst bliebe sie auf X.
  useInputIntent((intent, source) => {
    if (intent !== 'inspect' || source !== 'gamepad' || !amounts) return false;
    const ref = focusedSlot();
    if (!ref || (!held && !stackAt(containers, ref))) return false;
    onAlt(ref);
    return true;
  }, 19);

  // Controller im Fenster: Reiter, Menge und Schnellverschieben (Fokus, A und B macht die Plattform).
  useInputIntent((intent, source) => {
    if (source !== 'gamepad') return false;
    if (intent === 'zonePrev' || intent === 'zoneNext') {
      stepTab(intent === 'zonePrev' ? -1 : 1);
      return true;
    }
    if (intent === 'scrollUp' || intent === 'scrollDown') {
      if (!held || !heldStack) return false;
      const max = containers.find((c) => c.container.id === held.ref.container)?.hideCounts ? 1 : heldStack.count;
      setHeld({ ...held, count: Math.max(1, Math.min(max, held.count + (intent === 'scrollDown' ? 1 : -1))) });
      return true;
    }
    if (intent === 'secondary') {
      // Y auf einem Platz der Leiste nimmt ihn heraus.
      const slot = document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>('[data-hud-slot]') : null;
      if (slot) {
        clearSlot(Number(slot.dataset.hudSlot) - 1);
        return true;
      }
      const ref = focusedSlot() ?? held?.ref ?? null;
      if (!ref || !stackAt(containers, ref) || !canQuick(ref)) return true;
      runQuick(ref, held && held.ref.container === ref.container && held.ref.index === ref.index ? held.count : undefined);
      return true;
    }
    return false;
  }, 10);

  const bagKeys = hud.spec?.actions.some((a) => a.id === 'bag') ? bindingsFor(hud.spec, hud.mode ?? '', 'keyboard').flatMap((b) => (b.action === 'bag' ? [b.input.replace(/^key:/, '')] : [])) : ['KeyB'];
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
    if (inField || event.metaKey || event.altKey) return;
    const at = pointed.current?.isConnected ? pointed.current : null;
    const atSlot = at?.dataset.hudSlot ? Number(at.dataset.hudSlot) - 1 : null;
    const atRef: SlotRef | null = at?.dataset.hudContainer ? { container: at.dataset.hudContainer, index: Number(at.dataset.hudCell) } : null;
    if (event.code === 'KeyQ' && drop && atRef && drop.allowed(atRef)) {
      const stack = stackAt(containers, atRef);
      if (!stack) return;
      event.preventDefault();
      dropStack(atRef, event.ctrlKey || event.shiftKey ? stack.count : 1);
      setHeld(null);
      say(`${nameOf(stack.item)} abgelegt`);
      return;
    }
    if (event.ctrlKey) return;
    const digit = /^Digit([1-9])$/.exec(event.code);
    if (digit && bar && atRef) {
      const target: SlotRef = { container: bagId, index: Number(digit[1]) - 1 };
      event.preventDefault();
      // Leerer Platz unter dem Zeiger: Der Stapel kommt von der Leiste hierher.
      if (stackAt(containers, atRef)) onIntent({ type: 'move', from: atRef, to: target });
      else if (stackAt(containers, target)) onIntent({ type: 'move', from: target, to: atRef });
      setHeld(null);
      return;
    }
    if (digit && hotbar) {
      const index = Number(digit[1]) - 1;
      if (index >= hotbar.slots.length) return;
      if (atSlot !== null) {
        event.preventDefault();
        swapSlots(atSlot, index);
        setHeldSlot(null);
        return;
      }
      const stack = atRef ? stackAt(containers, atRef) : null;
      if (!stack || !atRef || !hotbar.onAssign) return;
      event.preventDefault();
      // Aus der Kiste: erst in den Beutel, dann auf den Platz.
      if (containers.length > 1 && atRef.container !== containers[0]!.container.id) runQuick(atRef);
      assign(index, stack.item);
      setHeld(null);
      return;
    }
    // Dieselbe Taste, die den Beutel öffnet, schließt ihn (je Welt, sonst `B`).
    if (bagKeys.includes(event.code)) {
      event.preventDefault();
      onClose();
      return;
    }
    const step = event.key === '[' || event.key === 'PageUp' ? -1 : event.key === ']' || event.key === 'PageDown' ? 1 : 0;
    if (step !== 0) {
      event.preventDefault();
      stepTab(step);
      return;
    }
    if (held && heldStack && (event.key === '-' || event.key === '+')) {
      event.preventDefault();
      setHeld({ ...held, count: Math.max(1, Math.min(heldStack.count, held.count + (event.key === '+' ? 1 : -1))) });
    }
  };

  // Startziel für Steuerkreuz und Tastatur: der zuletzt benutzte Platz; ist im Beutel nichts, die Leiste.
  const last = lastSlot.get(bagId);
  const startInBar = bar && (last !== undefined ? last < HOTBAR_SIZE : !slotted!.layout.slice(HOTBAR_SIZE).some(Boolean));

  /** Doppelklick auf echte Plätze: gleiche Stapel auf diesen sammeln. */
  const collect = (ref: SlotRef) => {
    if (!slotted || !stackAt(containers, ref)) return;
    slotted.onChange(collectSlot(slotted.layout, spec.items, ref.index));
    setHeld(null);
  };
  /** Eigenschaften der Plätze des ersten Behälters mit echten Plätzen (Beutel und Leiste). */
  const slotGrid = (from: number, to: number) => ({
    container: containers[0]!.container,
    items: spec.items,
    categories: spec.categories,
    held: held?.ref ?? null,
    onSlot,
    ...(bar || two || quick ? { onQuick: (ref: SlotRef) => runQuick(ref) } : {}),
    onAlt,
    onDouble: collect,
    filter,
    slotted: true,
    range: [from, to] as const,
    hideCounts: false,
    ...(meterOf ? { meterOf } : {}),
  });

  return (
    <KnsDialog title={title} onClose={onClose} size={two || side ? 'l' : 'm'} className={`hud-window bub-game-panel${side ? ' hud-window-craft' : ''}${slotted ? ' hud-window-slots' : ''}`} layerClassName="hud-window-layer" onKeyDown={keyDown} data-hud-window="">
      <div ref={body} className="hud-window-body" onPointerOver={point} onFocus={point}>
      {side && (
        <div className="hud-pages" role="group" aria-label="Ansicht">
          <button type="button" className="hud-tab" aria-pressed={page === 'main'} onClick={() => setPage('main')}>
            {title}
          </button>
          <button type="button" className="hud-tab" aria-pressed={page === 'side'} onClick={() => setPage('side')}>
            {side.label}
          </button>
        </div>
      )}
      <div className="hud-columns" data-hud-page={page}>
      <div className="hud-column hud-column-main">
      <div className="hud-window-tools">
        <div className="hud-tabs" role="tablist" aria-label="Reiter">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" className="hud-tab" aria-selected={t.id === tab} data-hud-tab={t.id} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="hud-tab hud-search-toggle"
          aria-expanded={searching}
          onClick={() => {
            setSearching((on) => !on);
            setSearch('');
          }}
        >
          Suchen
        </button>
        {searching && (
          <KnsField label="Name" className="hud-search">
            <input type="search" className="kns-input" value={search} autoFocus onChange={(event) => setSearch(event.target.value)} />
          </KnsField>
        )}
      </div>
      {bulkButtons.length > 0 && (
        <div className="hud-bulk" role="group" aria-label="Kiste">
          {bulkButtons.map(({ action, intents }) => (
            // `aria-disabled` statt `disabled`: Der Fokus des Steuerkreuzes bleibt nach dem Leeren auf dem Knopf.
            <KnsButton key={action} data-hud-bulk={action} aria-disabled={intents.length === 0} onClick={() => runBulk(action, intents)}>
              {BULK_LABELS[action]}
            </KnsButton>
          ))}
        </div>
      )}
      <div className={`hud-window-grids${two ? ' hud-window-two' : ''}`}>
        {containers.map(({ container, label, emptyText, hideCounts }, part) => (
          <section
            key={container.id}
            className="hud-window-part"
            aria-label={label}
            data-hud-part={container.id}
            // Freie Fläche: nimmt den Gegenstand aus der Leiste zurück.
            onClick={(event) => {
              if (heldSlot !== null && !(event.target as HTMLElement).closest('[data-hud-cell]')) clearSlot(heldSlot);
            }}
          >
            {two && <h3 className="hud-window-part-title">{label}</h3>}
            {slotted && part === 0 ? (
              <InventoryGrid {...slotGrid(bar ? HOTBAR_SIZE : 0, slotted.layout.length)} label={label} autoFocus={startInBar ? false : (lastSlot.get(container.id) ?? true)} />
            ) : (
            <InventoryGrid
              container={container}
              items={spec.items}
              categories={spec.categories}
              label={label}
              held={held?.ref ?? null}
              onSlot={onSlot}
              {...(canQuick({ container: container.id, index: 0 }) ? { onQuick: (ref: SlotRef) => runQuick(ref) } : {})}
              {...(amounts ? { onAlt } : {})}
              filter={filter}
              hideCounts={hideCounts ?? false}
              {...(meterOf ? { meterOf } : {})}
              autoFocus={part === 0 ? (lastSlot.get(container.id) ?? true) : false}
              emptyText={needle || tab !== ALL ? 'Nichts gefunden.' : (emptyText ?? 'Hier liegt nichts.')}
            />
            )}
          </section>
        ))}
      </div>
      {held && heldStack && (
        <div className="hud-held" role="group" aria-label="In der Hand">
          <p className="hud-held-text">
            In der Hand: {nameOf(heldStack.item)}{containers.find((c) => c.container.id === held.ref.container)?.hideCounts ? '' : `, ${held.count} Stück`}. {hotbar?.onAssign ? 'Tippe auf einen Platz der Leiste.' : 'Tippe auf einen Platz.'}
          </p>
          <AmountBar max={containers.find((c) => c.container.id === held.ref.container)?.hideCounts ? 1 : heldStack.count} value={held.count} onChange={(count) => setHeld({ ...held, count })} />
          <div className="hud-held-actions">
            {canQuick(held.ref) && (
              <KnsButton variant="primary" data-hud-quick="" onClick={() => runQuick(held.ref, held.count)}>
                {quick?.label ?? (toHotbar ? 'In die Leiste' : within ? (held.ref.index < HOTBAR_SIZE ? 'In den Beutel' : 'In die Leiste') : 'Rüberlegen')}
              </KnsButton>
            )}
            {drop && drop.allowed(held.ref) && (
              <KnsButton
                data-hud-drop=""
                onClick={() => {
                  dropStack(held.ref, held.count);
                  setHeld(null);
                  say(`${nameOf(heldStack.item)} abgelegt`);
                }}
              >
                {drop.label ?? 'Ablegen'}
              </KnsButton>
            )}
            <KnsButton
              onClick={() => {
                setHeld(null);
                say('Zurückgelegt');
              }}
            >
              Zurücklegen
            </KnsButton>
          </div>
        </div>
      )}
      {heldSlot !== null && slotItem(heldSlot) && (
        <div className="hud-held" role="group" aria-label="In der Hand">
          <p className="hud-held-text">
            In der Hand: {nameOf(slotItem(heldSlot)!)} (Platz {heldSlot + 1})
          </p>
          <div className="hud-held-actions">
            {hotbar?.onClear && (
              <KnsButton variant="primary" data-hud-clear="" onClick={() => clearSlot(heldSlot)}>
                Aus der Leiste nehmen
              </KnsButton>
            )}
            <KnsButton
              onClick={() => {
                setHeldSlot(null);
                say('Zurückgelegt');
              }}
            >
              Zurücklegen
            </KnsButton>
          </div>
        </div>
      )}
      {children}
      </div>
      {side && <div className="hud-column hud-column-side">{side.node}</div>}
      </div>
      {slotted && bar && (
        <div className="hud-window-hotbar">
          <InventoryGrid {...slotGrid(0, HOTBAR_SIZE)} label="Leiste" keys selected={slotted.selected} autoFocus={startInBar ? (lastSlot.get(bagId) ?? true) : false} />
        </div>
      )}
      {hotbar && (
        <div className="hud-window-hotbar">
          <Hotbar
            slots={hotbar.slots}
            selected={hotbar.selected}
            onSelect={onHotbar}
            label={hotbar.label}
            visible={hotbar.slots.length}
            inWindow
            dropTarget={Boolean(held && hotbar.onAssign) || heldSlot !== null}
            lifted={heldSlot}
            {...(hotbar.onClear ? { onShift: clearSlot } : {})}
            items={spec.items}
            categories={spec.categories}
            hideCounts={hotbar.hideCounts ?? false}
          />
        </div>
      )}
      </div>
      {hud.device === 'gamepad' && (
        <p className="hud-window-legend" aria-hidden="true">
          {[
            ['A', held || heldSlot !== null ? 'Ablegen' : 'Aufnehmen'],
            ...(slotted && !bar && !two && !quick ? [] : [['Y', 'Schnell']]),
            ['LB/RB', 'Reiter'],
            ['X', amounts ? (held ? 'Eins ablegen' : 'Hälfte') : 'Ansehen'],
            ...(held ? [['LT/RT', 'Menge']] : []),
            ['B', 'Schließen'],
          ].map(([key, verb]) => (
            <span key={key} className="hud-legend-item">
              <kbd className="hud-key">{key}</kbd> <span className="hud-legend-verb">{verb}</span>
            </span>
          ))}
        </p>
      )}
    </KnsDialog>
  );
}

export type { ContainerId };
