import { useEffect, useRef, type CSSProperties } from 'react';
import { HudIconView } from './HudIconView';
import { RADIAL_MAX_ITEMS, radialLayout, type HudIcon } from './light';

/*
 * Radialmenü (`RadialMenu`, H2 #1805, Abschnitt 5): vier bis acht Einträge im Kreis (z. B. die Reaktionen des eigenen Rads).
 * Öffnen mit `G`, Steuerkreuz runter oder dem Knopf; wählen durch Antippen, Ziffern 1–8, Steuerkreuz/Pfeile und A bzw. Enter;
 * schließen mit B, Esc, dem Knopf in der Mitte oder Tippen daneben. Nichts muss gehalten werden (Leitplanke 6). Das Rad ist
 * ein Fenster (`aria-modal`), damit Fokus, B und Rückkehr des Fokus wie bei jedem Konsolen-Fenster laufen.
 */

export interface RadialItem {
  id: string;
  label: string;
  icon?: HudIcon;
  disabled?: boolean;
  /** Zusatz für Vorleser und Großansicht, z. B. warum gesperrt. */
  note?: string;
}

export interface RadialMenuProps {
  title: string;
  items: readonly RadialItem[];
  onPick: (id: string) => void;
  onClose: () => void;
}

export function RadialMenu({ title, items, onPick, onClose }: RadialMenuProps) {
  const shown = items.slice(0, RADIAL_MAX_ITEMS);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 400;
  const geo = radialLayout(shown.length, narrow ? 72 : 88);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const el = ref.current;
      if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  // Das Rad wird mit der Maus gewählt: eine gefangene Maus wird dafür freigegeben.
  useEffect(() => {
    if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();
  }, []);

  return (
    <div className="hud-radial-layer">
      <div className="hud-radial-shade" aria-hidden="true" onClick={onClose} />
      <div
        ref={ref}
        className="hud-radial bub-game-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-hud-radial=""
        style={{ width: geo.size, height: geo.size } as CSSProperties}
        onKeyDown={(event) => {
          if (event.ctrlKey || event.metaKey || event.altKey) return;
          if (event.key === 'Escape' || event.code === 'KeyG') {
            event.preventDefault();
            event.stopPropagation();
            onClose();
            return;
          }
          const digit = /^Digit([1-8])$/.exec(event.code);
          const item = digit ? shown[Number(digit[1]) - 1] : undefined;
          if (item && !item.disabled) {
            event.preventDefault();
            onPick(item.id);
          }
        }}
      >
        {shown.map((item, i) => {
          const p = geo.points[i]!;
          const style: CSSProperties = { left: geo.size / 2 + p.x - geo.item.width / 2, top: geo.size / 2 + p.y - geo.item.height / 2, width: geo.item.width, minHeight: geo.item.height };
          return (
            <button
              key={`${i}-${item.id}`}
              type="button"
              className="hud-radial-item bub-game-button"
              data-hud-radial-item={item.id}
              data-bub-autofocus={i === 0 ? '' : undefined}
              disabled={item.disabled}
              aria-label={`${i + 1}: ${item.label}${item.note ? `, ${item.note}` : ''}`}
              style={style}
              onClick={() => onPick(item.id)}
            >
              <span className="hud-radial-key" aria-hidden="true">
                {i + 1}
              </span>
              {item.icon && <HudIconView icon={item.icon} />}
              <span className="hud-radial-label">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          className="hud-radial-close bub-game-button"
          aria-label="Schließen"
          style={{ left: geo.size / 2 - geo.center / 2, top: geo.size / 2 - geo.center / 2, width: geo.center, height: geo.center }}
          onClick={onClose}
        >
          ×
        </button>
      </div>
    </div>
  );
}
