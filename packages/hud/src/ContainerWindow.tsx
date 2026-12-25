import { KnsButton, KnsDialog, KnsField, useInputIntent } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { AmountBar } from './AmountBar';
import { Hotbar } from './Hotbar';
import { useHud } from './HudRoot';
import { InventoryGrid, type InventoryGridProps } from './InventoryGrid';
import { useDragItems, type DragTarget } from './useDragItems';
import { BULK_LABELS, bindingsFor, bulkIntents, defOf, transferTargets, type Container, type ContainerId, type HudIntent, type HudSpec, type ItemDef, type ItemId, type ItemStack, type ResolvedSlot, type SlotRef, playHudSound, type BulkAction } from './light';

/*
 * Behälterfenster (Abschnitt 5, `ContainerWindow`): ein oder zwei Behälter mit Reitern (Kategorien) und Suche, darunter die
 * Leiste als Ablageziel. Verschieben in zwei Schritten (aufnehmen, ablegen), Teilen über die Mengenleiste, Schnellverschieben
 * über Umschalt-Klick, Doppeltippen oder den Knopf am aufgenommenen Stapel. „In der Hand“ ist nur eine Auswahl der Oberfläche:
 * Schließen legt nichts ab und verliert nichts. Auf dem Handy kommt das Fenster als Blatt von unten (`KnsDialog` im Hochformat).
 *
 * Controller (H2 #1805): Steuerkreuz bewegt den Fokus über die Plätze, A nimmt auf und legt ab, LB/RB wechseln die Reiter,
 * LT/RT ändern die Menge in der Hand, Y verschiebt schnell, X zeigt die Großansicht, B schließt. Der Fokus startet auf dem
 * zuletzt benutzten Platz (sonst dem ersten belegten); eine Tastenzeile unten nennt die Belegung.
 */

export interface ContainerWindowHotbar {
  slots: readonly ResolvedSlot[];
  label: string;
  selected: number;
  onSelect: (index: number) => void;
  /** Ein aufgenommener Gegenstand wird auf einen Platz gelegt (nur bei `Hotbar.editable`). */
  onAssign?: (index: number, item: ItemId) => void;
  hideCounts?: boolean;
}

export interface ContainerWindowProps {
  title: string;
  spec: Pick<HudSpec, 'items' | 'categories' | 'transfer'>;
  containers: readonly { container: Container; label: string; emptyText?: string; hideCounts?: boolean }[];
  onIntent: (intent: HudIntent) => void;
  onClose: () => void;
  hotbar?: ContainerWindowHotbar;
  /** Eigenes Schnellverschieben (z. B. „in die Leiste“), sonst nach `spec.transfer`. */
  quick?: { label: string; run: (ref: SlotRef, count: number) => void };
  /**
   * Ablegen in die Welt (Item-System B): zeigt neben „Rüberlegen“ einen Knopf, der die in der Hand gewählte Menge ablegt
   * (nur wo `allowed` es für diesen Platz erlaubt). Gleiche Mengenleiste, kein eigener Tastendruck.
   */
  drop?: { label?: string; allowed: (ref: SlotRef) => boolean; run: (ref: SlotRef, count: number) => void };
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

export function ContainerWindow({ title, spec, containers, onIntent, onClose, hotbar, quick, drop, bulk, announce, meterOf, side, children }: ContainerWindowProps) {
  const hud = useHud();
  const say = announce ?? hud.announce;
  const [tab, setTab] = useState<string>(ALL);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [page, setPage] = useState<'main' | 'side'>(side?.start ? 'side' : 'main');
  const [held, setHeld] = useState<Held | null>(null);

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
  const canQuick = (ref: SlotRef) => Boolean(quick) || Boolean(transferTargets(spec, ref.container));

  const runQuick = (ref: SlotRef, count?: number) => {
    const stack = stackAt(containers, ref);
    if (!stack) return;
    const n = count ?? stack.count;
    if (quick) quick.run(ref, n);
    else onIntent(n >= stack.count ? { type: 'quick', from: ref } : { type: 'quick', from: ref, count: n });
    setHeld(null);
  };

  const onSlot = (ref: SlotRef) => {
    lastSlot.set(ref.container, ref.index);
    const stack = stackAt(containers, ref);
    const form = containers.find((c) => c.container.id === ref.container)?.container.form;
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

  const bulkBag = bulk ? containers.find((c) => c.container.id === bulk.bag)?.container : undefined;
  const bulkChest = bulk ? containers.find((c) => c.container.id === bulk.chest)?.container : undefined;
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
    for (const intent of intents) onIntent(intent);
    say(BULK_LABELS[action]);
  };

  const onHotbar = (index: number) => {
    if (!hotbar) return;
    const stack = held ? stackAt(containers, held.ref) : null;
    if (stack && hotbar.onAssign) {
      hotbar.onAssign(index, stack.item);
      say(`${nameOf(stack.item)} liegt jetzt auf Platz ${index + 1}`);
      setHeld(null);
      return;
    }
    hotbar.onSelect(index);
  };

  // Ziehen (Etappe 2): dieselben Zugvorschläge wie Aufnehmen und Ablegen, immer mit dem ganzen Stapel.
  const body = useRef<HTMLDivElement>(null);
  useDragItems(body, (from: SlotRef, to: DragTarget) => {
    const stack = stackAt(containers, from);
    if (!stack) return false;
    if (to.kind === 'hotbar') {
      if (!hotbar?.onAssign) return false;
      hotbar.onAssign(to.index, stack.item);
      say(`${nameOf(stack.item)} liegt jetzt auf Platz ${to.index + 1}`);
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
  });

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

  // Controller im Fenster: Reiter, Menge und Schnellverschieben (Fokus, A, X und B macht die Plattform).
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
    if (inField || event.ctrlKey || event.metaKey || event.altKey) return;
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

  const two = containers.length > 1;
  return (
    <KnsDialog title={title} onClose={onClose} size={two || side ? 'l' : 'm'} className={`hud-window bub-game-panel${side ? ' hud-window-craft' : ''}`} layerClassName="hud-window-layer" onKeyDown={keyDown} data-hud-window="">
      <div ref={body} className="hud-window-body">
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
          <section key={container.id} className="hud-window-part" aria-label={label} data-hud-part={container.id}>
            {two && <h3 className="hud-window-part-title">{label}</h3>}
            <InventoryGrid
              container={container}
              items={spec.items}
              categories={spec.categories}
              label={label}
              held={held?.ref ?? null}
              onSlot={onSlot}
              {...(canQuick({ container: container.id, index: 0 }) ? { onQuick: (ref: SlotRef) => runQuick(ref) } : {})}
              filter={filter}
              hideCounts={hideCounts ?? false}
              {...(meterOf ? { meterOf } : {})}
              autoFocus={part === 0 ? (lastSlot.get(container.id) ?? true) : false}
              emptyText={needle || tab !== ALL ? 'Nichts gefunden.' : (emptyText ?? 'Hier liegt nichts.')}
            />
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
                {quick?.label ?? 'Rüberlegen'}
              </KnsButton>
            )}
            {drop && drop.allowed(held.ref) && (
              <KnsButton
                data-hud-drop=""
                onClick={() => {
                  drop.run(held.ref, held.count);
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
      {children}
      </div>
      {side && <div className="hud-column hud-column-side">{side.node}</div>}
      </div>
      {hotbar && (
        <div className="hud-window-hotbar">
          <Hotbar
            slots={hotbar.slots}
            selected={hotbar.selected}
            onSelect={onHotbar}
            label={hotbar.label}
            visible={hotbar.slots.length}
            inWindow
            dropTarget={Boolean(held && hotbar.onAssign)}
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
            ['A', held ? 'Ablegen' : 'Aufnehmen'],
            ['Y', 'Schnell'],
            ['LB/RB', 'Reiter'],
            ...(held ? [['LT/RT', 'Menge']] : [['X', 'Ansehen']]),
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
