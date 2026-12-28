import { useInspect } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { HudIconView } from './HudIconView';
import { itemInspect } from './ItemInspect';
import { useHud } from './HudRoot';
import { defOf, meterSpeech, playHudSound, type HudIcon, type HudSpec, type ItemDef, type ResolvedSlot, type SlotMeter } from './light';

/*
 * Schnellleiste (Abschnitt 5, `Hotbar`): höchstens neun Plätze, gewählter Platz mit Rahmen und `aria-pressed`, Ziffer oben
 * links bei Tastatur und Maus, Anzahl unten rechts, Name des gewählten Gegenstands darüber. Im Spiel nimmt die Leiste keinen
 * DOM-Fokus (Leertaste und Enter gehören der Welt, Abschnitt 4.3); passt sie nicht ganz, wird der Rest gewischt.
 * Am Fernseher mit Controller stehen „LB“ und „RB“ an den Enden (H2 #1805, Abschnitt 3.4; Platz rechnet `placeWidgets` ein).
 */

export interface HotbarProps {
  slots: readonly ResolvedSlot[];
  selected: number;
  onSelect: (index: number) => void;
  /** Vorleser-Name der Leiste ('Blockauswahl'). */
  label: string;
  /** Ziffern 1–9 zeigen; Standard: bei Tastatur und Maus. */
  showKeys?: boolean;
  /** Sichtbare Plätze; Standard: was `placeWidgets` errechnet hat. */
  visible?: number;
  /** Im Fenster fokussierbar und Ablageziel für einen aufgenommenen Stapel. */
  inWindow?: boolean;
  /** Ein Gegenstand liegt in der Hand: Plätze nehmen ihn auf (nur mit `inWindow`). */
  dropTarget?: boolean;
  /** Platz, dessen Gegenstand gerade in der Hand liegt (nur im Fenster). */
  lifted?: number | null;
  /** Umschalt-Klick auf einen Platz (nur im Fenster). */
  onShift?: (index: number) => void;
  /** Für die Großansicht. */
  items?: readonly ItemDef[];
  categories?: HudSpec['categories'];
  /** Anzahlen ausblenden (z. B. ohne Beutel). */
  hideCounts?: boolean;
  /**
   * Werkzeug in der Hand (G4 #1969), rechts in der Namenszeile über der Leiste: Symbol und Zustandsbalken, das Wort der Stufe
   * steht im Vorleser-Text und im Hinweis. Nur Anzeige; die Plätze der Leiste bleiben bei höchstens neun.
   */
  held?: HotbarHeld | null;
  /** Kurzer Hinweis über der Leiste (angeheftetes Rezept). */
  note?: string | null;
}

export interface HotbarHeld {
  label: string;
  icon: HudIcon | null;
  meter: SlotMeter;
}

export function Hotbar({ slots, selected, onSelect, label, showKeys, visible, inWindow = false, dropTarget = false, lifted = null, onShift, items = [], categories, hideCounts = false, held = null, note = null }: HotbarProps) {
  const hud = useHud();
  const inspect = useInspect();
  const track = useRef<HTMLDivElement>(null);
  const shown = Math.max(1, Math.min(slots.length, visible ?? hud.rects.hotbar?.slots ?? slots.length));
  const keys = showKeys ?? (hud.device === 'keyboard' || hud.device === 'mouse');
  const current = slots[selected];
  // Umgebrochen (`Hotbar.wrap`): alle Plätze als Raster, nichts zu wischen.
  const columns = !inWindow && visible === undefined ? hud.rects.hotbar?.columns : undefined;
  const shoulders = !inWindow && hud.form === 'tv' && hud.device === 'gamepad';

  // Gewählten Platz in den sichtbaren Bereich schieben (ohne die Seite zu rollen).
  useEffect(() => {
    const el = track.current;
    const btn = el?.children[selected] as HTMLElement | undefined;
    if (!el || !btn) return;
    const left = btn.offsetLeft - el.offsetLeft;
    if (left < el.scrollLeft) el.scrollLeft = left;
    else if (left + btn.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = left + btn.offsetWidth - el.clientWidth;
  }, [selected, shown]);

  // Wechsel des gewählten Platzes ansagen (gedrosselt über HudRoot), nicht beim ersten Zeichnen.
  const spoken = useRef<number | null>(null);
  const speech = current ? (current.kind === 'empty' ? `Platz ${selected + 1}, leer` : `Platz ${selected + 1}, ${current.label}${current.count !== null && !hideCounts ? `, ${current.count} Stück` : ''}${meterSpeech(current.meter)}`) : '';
  useEffect(() => {
    if (inWindow) return;
    if (spoken.current !== null && spoken.current !== selected) {
      playHudSound('slot');
      if (speech) hud.announce(speech);
    }
    spoken.current = selected;
  }, [selected, speech, inWindow, hud]);

  // Zuwachs (Fund, Basteln): Das Ding fliegt in seinen Platz, die Zahl hüpft (Etappe 2).
  const counts = useRef<Map<string, number> | null>(null);
  const [gained, setGained] = useState<Readonly<Record<number, { by: number; at: number }>>>({});
  const stamp = useRef(0);
  useEffect(() => {
    if (inWindow || hideCounts) return;
    const before = counts.current;
    counts.current = new Map(slots.flatMap((s) => (s.item && s.count !== null ? [[s.item, s.count] as const] : [])));
    if (!before) return;
    const next: Record<number, { by: number; at: number }> = {};
    for (const s of slots) {
      const by = s.item && s.count !== null && before.has(s.item) ? s.count - before.get(s.item)! : 0;
      if (by > 0) next[s.index] = { by, at: ++stamp.current };
    }
    if (Object.keys(next).length > 0) setGained(next);
  }, [slots, inWindow, hideCounts]);

  const baseName = current && current.kind !== 'empty' ? (current.count !== null && !hideCounts ? `${current.label} · ${current.count}` : current.label) : '';
  // Zustand des Werkzeugs steht mit Wort im Namen über der Leiste (G4 #1969), nicht nur im Balken.
  const name = baseName && current?.meter?.label ? `${baseName} · ${current.meter.label}` : baseName;
  return (
    <div className={`hud-hotbar${inWindow ? ' hud-hotbar-window' : ''}${dropTarget ? ' hud-hotbar-target' : ''}`} role="group" aria-label={label}>
      {!inWindow && (
        <div className="hud-hotbar-nameline">
          {note && (
            <div className="hud-hotbar-note" role="status" data-hud-note="">
              {note}
            </div>
          )}
          <div className="hud-hotbar-name" aria-hidden="true">
            {name}
          </div>
          {held && (
            <div className="hud-hotbar-held" role="img" aria-label={`In der Hand: ${held.label}${meterSpeech(held.meter)}`} title={`${held.label}${meterSpeech(held.meter)}`} data-hud-held="">
              <HudIconView icon={held.icon} />
              <span className="hud-slot-meter hud-held-meter" data-hud-meter={held.meter.kind} data-hud-meter-filled={held.meter.filled} data-hud-meter-stage={held.meter.segments - held.meter.filled} aria-hidden="true">
                {Array.from({ length: held.meter.segments }, (_, i) => (
                  <span key={i} className={i < held.meter.filled ? 'hud-meter-on' : 'hud-meter-off'} />
                ))}
              </span>
            </div>
          )}
        </div>
      )}
      <div className="hud-hotbar-row">
      {shoulders && (
        <kbd className="hud-key hud-hotbar-shoulder" aria-hidden="true">
          LB
        </kbd>
      )}
      <div ref={track} className={`hud-hotbar-track${columns ? ' hud-hotbar-wrap' : ''}`} style={{ '--hud-visible': shown, ...(columns ? { '--hud-columns': columns } : {}) } as CSSProperties} data-hud-visible={shown}>
        {slots.map((slot) => {
          const def = slot.item ? defOf(items, slot.item) : undefined;
          const speech = hideCounts && slot.kind === 'item' ? `Platz ${slot.index + 1}: ${slot.label}` : slot.speech;
          const props = inspect.props(() => itemInspect(def, hideCounts ? null : slot.count, categories), {
            className: `hud-slot${slot.index === selected ? ' hud-slot-selected' : ''}${slot.disabled && !hideCounts ? ' hud-slot-empty' : ''}${slot.index === lifted ? ' hud-slot-lifted' : ''}`,
          });
          return (
            <button
              key={slot.index}
              type="button"
              {...props}
              data-hud-slot={String(slot.index + 1)}
              data-item={inWindow ? slot.item : undefined}
              aria-pressed={slot.index === selected}
              aria-label={dropTarget ? `${speech}, hier ablegen` : speech}
              tabIndex={inWindow ? 0 : -1}
              // Im Spiel bleibt der Fokus bei der Welt.
              onMouseDown={inWindow ? undefined : (event) => event.preventDefault()}
              onClick={(event) => (event.shiftKey && onShift ? onShift(slot.index) : onSelect(slot.index))}
            >
              {keys && slot.index < 9 && (
                <span className="hud-slot-key" aria-hidden="true">
                  {slot.index + 1}
                </span>
              )}
              <HudIconView icon={slot.icon} />
              {gained[slot.index] && (
                <span key={gained[slot.index]!.at} className="hud-gain" aria-hidden="true">
                  <span className="hud-gain-fly">
                    <HudIconView icon={slot.icon} />
                  </span>
                  <span className="hud-gain-count">+{gained[slot.index]!.by}</span>
                </span>
              )}
              {slot.meter && (
                <span className="hud-slot-meter" data-hud-meter={slot.meter.kind} data-hud-meter-filled={slot.meter.filled} data-hud-meter-stage={slot.meter.segments - slot.meter.filled} title={slot.meter.label} aria-hidden="true">
                  {Array.from({ length: slot.meter.segments }, (_, i) => (
                    <span key={i} className={i < slot.meter!.filled ? 'hud-meter-on' : 'hud-meter-off'} />
                  ))}
                </span>
              )}
              {slot.count !== null && !hideCounts && (
                <span className="hud-slot-count" aria-hidden="true">
                  {slot.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {shoulders && (
        <kbd className="hud-key hud-hotbar-shoulder" aria-hidden="true">
          RB
        </kbd>
      )}
      </div>
    </div>
  );
}
