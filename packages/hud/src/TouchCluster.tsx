import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { HudIconView } from './HudIconView';
import { MAX_TOUCH_ACTIONS, thumbCluster, type ActionDef, type ActionId } from './light';

/*
 * Daumenknöpfe (`TouchCluster`, H2 #1805, Abschnitt 5): höchstens drei Knöpfe als Gruppe in der unteren Ecke – der erste
 * (meist Springen) groß in der Ecke, der zweite daneben, der dritte darüber (`thumbCluster`), alle innerhalb von 200 px um
 * die Ecke. Erweitert `WorldTouchControls` aus welt3d (dort als `cluster` eingesetzt): Halten wirkt wie eine gehaltene
 * Taste (`onPress(action, true|false)`). Ohne Zeiger (Schalterbedienung, Vorleser) löst ein Klick Drücken und Loslassen aus.
 * Die Knöpfe zeigen nur das Symbol (wie die HUD-Knöpfe am Handy); der Name steht im Vorleser-Text und im Hinweis.
 */

export interface TouchClusterProps {
  actions: readonly ActionDef[];
  onPress: (action: ActionDef, down: boolean) => void;
  /** Linkshänder: Gruppe in der linken Ecke, zweiter Knopf rechts daneben. */
  mirrored?: boolean;
  /** Faktor der Größe (klein 0,85, mittel 1, groß 1,2). */
  factor?: number;
  /** Ziehen auf einem Knopf dreht die Kamera (CSS-Pixel seit der letzten Meldung). */
  onLook?: (dx: number, dy: number) => void;
  /**
   * Knopf, der erst beim Loslassen auslöst (Werfen): halten und ziehen zielt, auf „Abbrechen“ loslassen bricht ab. Kurz
   * tippen wirkt wie ein gewöhnlicher Knopf.
   */
  aim?: ActionId;
}

/** Bis so weit (px) ist es ein Tippen, erst danach dreht die Kamera. */
const LOOK_SLOP = 6;
/** Ab so weit (px) gibt es das Abbrechfeld. */
const CANCEL_AFTER = 24;

export function TouchCluster({ actions, onPress, mirrored = false, factor = 1, onLook, aim }: TouchClusterProps) {
  const shown = actions.slice(0, MAX_TOUCH_ACTIONS);
  const geo = thumbCluster(shown.length, factor);
  const held = useRef(new Set<string>());
  const drags = useRef(new Map<number, { x: number; y: number; fromX: number; fromY: number; looking: boolean }>());
  const cancel = useRef<HTMLSpanElement>(null);
  const [aiming, setAiming] = useState(false);
  const overCancel = (x: number, y: number) => {
    const r = cancel.current?.getBoundingClientRect();
    return Boolean(r && x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8);
  };
  const drag = (e: ReactPointerEvent<HTMLButtonElement>, action: ActionDef) => {
    const d = drags.current.get(e.pointerId);
    if (!d) return;
    const far = Math.hypot(e.clientX - d.fromX, e.clientY - d.fromY);
    d.looking ||= far > LOOK_SLOP;
    if (d.looking) onLook?.(e.clientX - d.x, e.clientY - d.y);
    d.x = e.clientX;
    d.y = e.clientY;
    if (action.id !== aim) return;
    if (far > CANCEL_AFTER) setAiming(true);
    cancel.current?.classList.toggle('hud-aim-cancel-over', overCancel(e.clientX, e.clientY));
  };
  /** `fire`: Der Finger wurde gehoben (nicht vom System genommen). */
  const release = (action: ActionDef, e: ReactPointerEvent<HTMLButtonElement>, fire = false) => {
    e.currentTarget.classList.remove('hud-thumb-pressed');
    drags.current.delete(e.pointerId);
    const dropped = action.id === aim && overCancel(e.clientX, e.clientY);
    if (action.id === aim) setAiming(false);
    if (!held.current.delete(action.id)) return;
    if (action.id !== aim) return onPress(action, false);
    if (!fire || dropped) return;
    onPress(action, true);
    onPress(action, false);
  };
  return (
    <div className="hud-thumbs" role="group" aria-label="Daumenknöpfe" data-mirrored={mirrored ? '1' : undefined} style={{ width: geo.width, height: geo.height }}>
      {shown.map((action, i) => {
        const b = geo.buttons[i]!;
        const style: CSSProperties = { width: 2 * b.r, height: 2 * b.r, bottom: b.cy - b.r, [mirrored ? 'left' : 'right']: b.cx - b.r };
        return (
          <button
            key={action.id}
            type="button"
            className={`hud-thumb bub-game-button${i === 0 ? ' hud-thumb-main' : ''}`}
            data-hud-thumb={action.id}
            aria-label={action.label}
            title={action.label}
            style={style}
            onPointerDown={(e: ReactPointerEvent<HTMLButtonElement>) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              e.currentTarget.classList.add('hud-thumb-pressed');
              held.current.add(action.id);
              drags.current.set(e.pointerId, { x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY, looking: false });
              if (action.id !== aim) onPress(action, true);
            }}
            onPointerMove={(e) => drag(e, action)}
            onPointerUp={(e) => release(action, e, true)}
            onPointerCancel={(e) => release(action, e)}
            onLostPointerCapture={(e) => release(action, e)}
            onClick={(e) => {
              // Klick ohne Zeiger (Tastatur, Schalter, Vorleser): kurz drücken und loslassen.
              if (e.detail !== 0) return;
              onPress(action, true);
              window.setTimeout(() => onPress(action, false), 120);
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <HudIconView icon={action.icon} />
          </button>
        );
      })}
      {aim && (
        <span ref={cancel} className="hud-aim-cancel" hidden={!aiming} aria-hidden="true">
          ✕
        </span>
      )}
    </div>
  );
}
