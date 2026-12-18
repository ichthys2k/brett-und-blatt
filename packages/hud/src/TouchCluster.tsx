import { useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { HudIconView } from './HudIconView';
import { MAX_TOUCH_ACTIONS, thumbCluster, type ActionDef } from './light';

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
}

export function TouchCluster({ actions, onPress, mirrored = false, factor = 1 }: TouchClusterProps) {
  const shown = actions.slice(0, MAX_TOUCH_ACTIONS);
  const geo = thumbCluster(shown.length, factor);
  const held = useRef(new Set<string>());
  const release = (action: ActionDef, el: HTMLElement) => {
    el.classList.remove('hud-thumb-pressed');
    if (!held.current.delete(action.id)) return;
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
              onPress(action, true);
            }}
            onPointerUp={(e) => release(action, e.currentTarget)}
            onPointerCancel={(e) => release(action, e.currentTarget)}
            onLostPointerCapture={(e) => release(action, e.currentTarget)}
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
    </div>
  );
}
