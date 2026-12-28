import { KnsEmpty, useInspect } from '@brett-und-blatt/ui';
import { useRef, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import { HudIconView } from './HudIconView';
import { itemInspect } from './ItemInspect';
import { defOf, type Container, type HudSpec, type ItemDef, type ItemId, type ItemStack, type SlotMeter, type SlotRef } from './light';

/*
 * Plätze eines Behälters (Abschnitt 5, `InventoryGrid`): Antippen nimmt auf bzw. legt ab (zwei Schritte, Abschnitt 4.1),
 * Umschalt-Klick und Doppeltippen verschieben schnell. Pfeiltasten bewegen den Fokus räumlich wie in der Konsole; jeder
 * Platz hat einen Vorleser-Text mit Name und Anzahl. Ein Zählbeutel (`pouch`) zeigt nur, was er enthält.
 */

/** Zwei Tipps auf denselben Platz innerhalb dieser Zeit gelten als Doppeltippen. */
export const HUD_DOUBLE_TAP_MS = 350;

export interface InventoryGridProps {
  container: Container;
  items: readonly ItemDef[];
  categories?: HudSpec['categories'];
  /** Nur diese Plätze zeigen (von, bis ausschließlich): Beutel und Leiste eines Behälters mit echten Plätzen. */
  range?: readonly [number, number];
  /** Echte Plätze in neun Spalten: Reiter und Suche dämpfen nur, die Lage bleibt. */
  slotted?: boolean;
  /** Ziffern auf den ersten neun Plätzen (Leiste). */
  keys?: boolean;
  /** Gewählter Platz der Leiste. */
  selected?: number;
  /** Doppelklick bzw. Doppeltippen (gleiche Stapel sammeln); geht dem Schnellverschieben vor. */
  onDouble?: (ref: SlotRef) => void;
  /** Vorleser-Name ('Beutel'). */
  label: string;
  /** Aufgenommener Platz (liegt „in der Hand“). */
  held: SlotRef | null;
  onSlot: (ref: SlotRef) => void;
  /** Schnellverschieben (Umschalt-Klick, Doppeltippen); fehlt es, gibt es keins. */
  onQuick?: (ref: SlotRef) => void;
  /** Rechtsklick mit der Maus wie in Minecraft (Hälfte nehmen, eins ablegen); fehlt es, öffnet er die Großansicht. */
  onAlt?: (ref: SlotRef) => void;
  /** Nur passende Stapel zeigen (Reiter, Suche). */
  filter?: (stack: ItemStack, def: ItemDef | undefined) => boolean;
  /** Text, wenn nichts zu sehen ist. */
  emptyText?: string;
  /** Anzahlen ausblenden (Baukasten ohne Vorrat). */
  hideCounts?: boolean;
  /** Zustandsbalken je Gegenstand (Abnutzung). */
  meterOf?: (item: ItemId) => SlotMeter | null;
  /** Startziel des Fensters (`data-bub-autofocus`): dieser Platz, sonst der erste belegte. */
  autoFocus?: boolean | number;
}

/** Nächster Platz in Pfeilrichtung nach Lage auf dem Bildschirm (räumliche Navigation). */
export function neighbour(from: HTMLElement, key: string, selector = '.hud-cell'): HTMLElement | null {
  const root = from.closest('.hud-window-body') ?? from.parentElement;
  const list = root ? [...root.querySelectorAll<HTMLElement>(selector)] : [];
  const a = from.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const el of list) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - ax;
    const dy = b.top + b.height / 2 - ay;
    const ok = key === 'ArrowRight' ? dx > 1 && Math.abs(dy) < a.height / 2 : key === 'ArrowLeft' ? dx < -1 && Math.abs(dy) < a.height / 2 : key === 'ArrowDown' ? dy > 1 : dy < -1;
    if (!ok) continue;
    const score = key === 'ArrowLeft' || key === 'ArrowRight' ? Math.abs(dx) : Math.abs(dy) * 4 + Math.abs(dx);
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

export function InventoryGrid({ container, items, categories, label, held, onSlot, onQuick, onAlt, filter, emptyText = 'Hier liegt nichts.', hideCounts = false, meterOf, autoFocus = false, range, slotted = false, keys = false, selected, onDouble }: InventoryGridProps) {
  const inspect = useInspect();
  const lastTap = useRef<{ index: number; at: number } | null>(null);
  const lastPointer = useRef('');
  const cells = container.slots
    .map((stack, index) => ({ stack, index }))
    .filter(({ stack }) => (container.form === 'pouch' ? stack !== null : true))
    .filter(({ index }) => !range || (index >= range[0] && index < range[1]))
    .filter(({ stack }) => slotted || !stack || !filter || filter(stack, defOf(items, stack.item)));

  if (cells.length === 0 || (container.form === 'pouch' && cells.every((c) => !c.stack))) {
    return <KnsEmpty className="hud-grid-empty" title={emptyText} />;
  }

  // Startziel für Steuerkreuz und Tastatur: der zuletzt benutzte Platz, sonst der erste belegte (H2 #1805).
  const startIndex =
    autoFocus === false ? -1 : typeof autoFocus === 'number' && cells.some((c) => c.index === autoFocus) ? autoFocus : (cells.find((c) => c.stack)?.index ?? cells[0]!.index);

  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!event.key.startsWith('Arrow')) return;
    const next = neighbour(event.currentTarget, event.key);
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <div className={`hud-grid${slotted ? ' hud-grid-slots' : ''}`} role="group" aria-label={label}>
      {cells.map(({ stack, index }) => {
        const ref: SlotRef = { container: container.id, index };
        const def = stack ? defOf(items, stack.item) : undefined;
        const isHeld = held !== null && held.container === container.id && held.index === index;
        const meter = stack && meterOf ? meterOf(stack.item) : null;
        const name = stack ? (def?.name ?? stack.item) : '';
        const speech = stack ? `${name}${hideCounts ? '' : `, ${stack.count} Stück`}${isHeld ? ', aufgenommen' : ''}` : `Platz ${index + 1}: leer`;
        const click = (event: MouseEvent<HTMLButtonElement>) => {
          const now = Date.now();
          const pointer = (event.nativeEvent as PointerEvent).pointerType;
          const tap = lastTap.current;
          lastTap.current = { index, at: now };
          const double = tap?.index === index && now - tap.at < HUD_DOUBLE_TAP_MS;
          // Controller und Tastatur drücken schnell hintereinander, das ist kein Doppelklick.
          if (onDouble && double && !event.shiftKey && (pointer === 'mouse' || pointer === 'touch')) {
            lastTap.current = null;
            onDouble(ref);
            return;
          }
          if (onQuick && stack && (event.shiftKey || (pointer === 'touch' && double))) {
            lastTap.current = null;
            onQuick(ref);
            return;
          }
          onSlot(ref);
        };
        const props = inspect.props(stack ? () => itemInspect(def, hideCounts ? null : stack.count, categories) : undefined, {
          className: `hud-cell${isHeld ? ' hud-cell-held' : ''}${stack ? '' : ' hud-cell-free'}${selected === index ? ' hud-cell-selected' : ''}${slotted && stack && filter && !filter(stack, def) ? ' hud-cell-dim' : ''}`,
          onKeyDown: keyDown,
          // Wie in Minecraft wirkt die rechte Taste schon beim Drücken (dann zählt auch das Mausrad bei gehaltener Taste).
          onPointerDown: (event) => {
            lastPointer.current = event.pointerType;
            if (onAlt && event.button === 2 && event.pointerType === 'mouse') onAlt(ref);
          },
          // Nur die Maus: Langes Drücken mit dem Finger bleibt die Großansicht.
          onContextMenu: (event) => {
            if (onAlt && event.button === 2 && lastPointer.current === 'mouse') event.preventDefault();
          },
        });
        return (
          <button
            key={index}
            type="button"
            {...props}
            {...(index === startIndex ? { 'data-bub-autofocus': '' } : {})}
            data-hud-cell={String(index)}
            data-hud-container={container.id}
            data-item={stack?.item}
            {...(def?.accent ? { style: { '--hud-cell-accent': def.accent } as CSSProperties } : {})}
            aria-label={meter?.label ? `${speech}, ${meter.label}` : speech}
            aria-pressed={isHeld}
            onClick={click}
          >
            {keys && index < 9 && (
              <span className="hud-slot-key" aria-hidden="true">
                {index + 1}
              </span>
            )}
            {stack && <HudIconView icon={def?.icon} />}
            {stack && !slotted && <span className="hud-cell-name">{name}</span>}
            {meter && (
              <span className="hud-slot-meter" data-hud-meter={meter.kind} aria-hidden="true">
                {Array.from({ length: meter.segments }, (_, i) => (
                  <span key={i} className={i < meter.filled ? 'hud-meter-on' : 'hud-meter-off'} />
                ))}
              </span>
            )}
            {stack && !hideCounts && (
              <span className="hud-cell-count" aria-hidden="true">
                {stack.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
