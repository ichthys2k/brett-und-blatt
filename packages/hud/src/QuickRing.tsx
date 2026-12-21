import { useEffect, useState } from 'react';
import { HudIconView } from './HudIconView';
import { QUICK_RING_MAX, ringIndexAt, ringPoints, ringRelease, type HudIcon } from './light';

/*
 * Schnellring (Strategie-UI S3 #2129): Sechs Befehle am Zeiger. Maus: Rechtsklick halten, in Richtung ziehen, loslassen;
 * lässt man in der Mitte los, bleibt der Ring offen und man tippt an. Der Aufrufer öffnet den Ring (`center` gesetzt) und
 * reicht die Zeigerbewegung bei gehaltener Taste als `pointer` herein; die Wahl kommt als `onPick`. Namen stehen im Tipp
 * (`aria-label`), sichtbar sind nur Symbole.
 */
export interface QuickRingItem {
  id: string;
  label: string;
  icon: HudIcon;
  disabled?: boolean;
  reason?: string;
}
export interface QuickRingProps {
  title: string;
  items: readonly QuickRingItem[];
  /** Mittelpunkt in px relativ zum Elternelement; `null` = geschlossen. */
  center: { x: number; y: number } | null;
  /** Zeiger bei gehaltener Taste (px, gleiche Bezugsfläche); `null`, wenn nichts gehalten wird. */
  pointer?: { x: number; y: number } | null;
  /** Taste wurde losgelassen. */
  released?: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
}

export function QuickRing({ title, items, center, pointer = null, released = false, onPick, onClose }: QuickRingProps) {
  const shown = items.slice(0, QUICK_RING_MAX);
  const [sticky, setSticky] = useState(false);
  const holding = !!pointer && !released && !sticky;
  const hi = holding && center ? ringIndexAt(pointer.x - center.x, pointer.y - center.y, shown.length) : -1;
  useEffect(() => setSticky(false), [center?.x, center?.y]);
  useEffect(() => {
    if (!center || !released || sticky) return;
    const last = pointer && center ? ringIndexAt(pointer.x - center.x, pointer.y - center.y, shown.length) : -1;
    const r = ringRelease(last, shown.map((s) => !!s.disabled));
    if (r.kind === 'pick') {
      onPick(shown[r.index]!.id);
      onClose();
    } else setSticky(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [released]);
  useEffect(() => {
    if (!center) return;
    const key = (e: KeyboardEvent) => e.code === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [center, onClose]);
  if (!center) return null;
  const pts = ringPoints(shown.length);
  return (
    <div className="hud-qring" role="menu" aria-label={title} style={{ left: center.x, top: center.y }} data-hud-qring="">
      <span className="hud-qring-mid" aria-hidden="true" />
      {shown.map((it, i) => (
        <button
          key={it.id}
          type="button"
          role="menuitem"
          className={`hud-qring-item bub-game-button${hi === i ? ' hud-qring-hi' : ''}`}
          style={{ left: pts[i]!.x, top: pts[i]!.y }}
          aria-label={[it.label, it.disabled ? it.reason : ''].filter(Boolean).join('. ')}
          aria-disabled={it.disabled || undefined}
          onClick={() => {
            if (it.disabled) return;
            onPick(it.id);
            onClose();
          }}
        >
          <HudIconView icon={it.icon} />
        </button>
      ))}
    </div>
  );
}
