import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { HudIconView } from './HudIconView';
import { IconTip } from './IconTip';
import { AIM_RADIUS_PX, AIM_START_PX, abilitySpeech, aimFromDrag, arcPositions, cooldownShare, cooldownText, type AbilityView } from './light';

/*
 * Fähigkeitenleiste (Farbenland, Schneeball-Arena; docs/spiele/strategie-ui.md): runde Knöpfe mit Abklingkranz, Taste,
 * Rangpunkten und „+“ zum Verbessern. Auf dem Touchscreen zielt Drücken und Ziehen wie mit einem kleinen Stick;
 * Zurückziehen in die Mitte oder auf „Abbrechen“ verwirft, ein einfaches Antippen löst `onPress` aus. Die Leiste liest
 * keinen Weltzustand und nimmt dem Spiel nie den Fokus.
 */
export interface AbilityBarProps {
  abilities: readonly AbilityView[];
  onPress: (id: string) => void;
  onAimStart?: (id: string, event: ReactPointerEvent<HTMLButtonElement>) => void;
  /** Richtung (Einheitsvektor, Bildschirmrichtung) und Weite 0 bis 1. */
  onAimMove?: (id: string, dx: number, dy: number, dist: number) => void;
  onAimEnd?: (id: string, cast: boolean) => void;
  onLevel?: (id: string) => void;
  /** Daumenbogen unten rechts auf dem Handy. */
  compact?: boolean;
  /** Großer Hauptknopf in der Ecke des Daumenbogens (bzw. vorn in der Reihe). */
  main?: AbilityView;
  onMain?: () => void;
}

interface Aim {
  id: string;
  dx: number;
  dy: number;
  dist: number;
  cancel: boolean;
}

interface Drag {
  pointer: number;
  id: string;
  x: number;
  y: number;
  aiming: boolean;
  cancel: boolean;
}

export function AbilityBar({ abilities, onPress, onAimStart, onAimMove, onAimEnd, onLevel, compact = false, main, onMain }: AbilityBarProps) {
  const [aim, setAim] = useState<Aim | null>(null);
  const drag = useRef<Drag | null>(null);
  const touched = useRef(false);
  const badge = useRef<HTMLDivElement>(null);
  const endRef = useRef(onAimEnd);
  endRef.current = onAimEnd;
  // Verschwindet die Leiste mitten im Zielen, erfährt das Spiel vom Abbruch.
  useEffect(
    () => () => {
      if (drag.current?.aiming) endRef.current?.(drag.current.id, false);
    },
    [],
  );

  const arc = compact ? arcPositions(abilities.length) : null;
  const aimable = !!(onAimStart || onAimMove || onAimEnd);

  const button = (a: AbilityView, isMain: boolean) => {
    const press = () => {
      if (!a.ready && !a.active) return;
      if (isMain) onMain?.();
      else onPress(a.id);
    };
    const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
      touched.current = e.pointerType !== 'mouse';
      if (!touched.current || drag.current) return;
      drag.current = { pointer: e.pointerId, id: a.id, x: e.clientX, y: e.clientY, aiming: false, cancel: true };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    };
    const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
      const d = drag.current;
      if (!d || d.pointer !== e.pointerId) return;
      const x = e.clientX - d.x;
      const y = e.clientY - d.y;
      if (!d.aiming) {
        if (isMain || !aimable || !a.ready || Math.hypot(x, y) < AIM_START_PX) return;
        d.aiming = true;
        onAimStart?.(d.id, e);
      }
      const state = aimFromDrag(x, y, AIM_RADIUS_PX);
      const r = badge.current?.getBoundingClientRect();
      const over = !!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      d.cancel = state.cancel || over;
      setAim({ id: d.id, ...state, cancel: d.cancel });
      onAimMove?.(d.id, state.dx, state.dy, state.dist);
    };
    const finish = (e: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
      const d = drag.current;
      if (!d || d.pointer !== e.pointerId) return;
      drag.current = null;
      if (d.aiming) {
        setAim(null);
        onAimEnd?.(d.id, !cancelled && !d.cancel);
      } else if (!cancelled) {
        // Berührung selbst auswerten: Ein zweiter Finger (neben dem Laufstick) löst keinen Klick aus.
        press();
      }
    };
    const click = (e: ReactMouseEvent) => {
      if (touched.current && e.detail !== 0) return;
      press();
    };
    const share = cooldownShare(a.cooldown, a.cooldownMax);
    const aiming = aim?.id === a.id ? aim : null;
    const cls = ['hud-ability', 'bub-game-button'];
    if (isMain) cls.push('hud-ability-main');
    if (!a.ready) cls.push('hud-ability-off');
    if (a.active) cls.push('hud-ability-active');
    if (aiming) cls.push('hud-ability-aiming');
    return (
      <>
        <IconTip name={a.name} {...(a.key ? { keyLabel: a.key } : {})} hint={a.hint} {...(a.cost ? { cost: String(a.cost) } : {})} {...(!a.ready && a.reason ? { why: a.reason } : {})}>
          <button
            type="button"
            className={cls.join(' ')}
            data-hud-ability={a.id}
            aria-label={abilitySpeech(a) + (a.key ? ` (Taste ${a.key})` : '')}
            aria-disabled={(!a.ready && !a.active) || undefined}
            aria-pressed={a.active ? true : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={(e) => finish(e, false)}
            onPointerCancel={(e) => finish(e, true)}
            onClick={click}
          >
            <HudIconView icon={a.icon} />
            {share > 0 && <span className="hud-ability-sweep" style={{ '--hud-cd': share } as CSSProperties} aria-hidden="true" />}
            {share > 0 && (
              <span className="hud-ability-rest" aria-hidden="true">
                {cooldownText(a.cooldown)}
              </span>
            )}
            {aiming && !aiming.cancel && <span className="hud-ability-knob" style={{ transform: `translate(${aiming.dx * aiming.dist * 26}px, ${aiming.dy * aiming.dist * 26}px)` }} aria-hidden="true" />}
          </button>
        </IconTip>
        {a.key && (
          <kbd className="hud-ability-key" aria-hidden="true">
            {a.key}
          </kbd>
        )}
        {!!a.cost && (
          <span className="hud-ability-cost" aria-hidden="true">
            {a.cost}
          </span>
        )}
        {!!a.maxRank && (
          <span className="hud-ability-pips" aria-hidden="true">
            {Array.from({ length: a.maxRank }, (_, i) => (
              <span key={i} className={i < (a.rank ?? 0) ? 'hud-pip hud-pip-on' : 'hud-pip'} />
            ))}
          </span>
        )}
        {a.canLevel && onLevel && (
          <button type="button" className="hud-ability-level bub-game-button" data-hud-level={a.id} aria-label={`${a.name} verbessern`} onMouseDown={(e) => e.preventDefault()} onClick={() => onLevel(a.id)}>
            +
          </button>
        )}
      </>
    );
  };

  const arcStyle = (p: { x: number; y: number }): CSSProperties => ({ '--hud-x': `${p.x}px`, '--hud-y': `${p.y}px` }) as CSSProperties;
  return (
    <div
      className={`hud-abilities ${compact ? 'hud-abilities-arc' : 'hud-abilities-row'}`}
      role="group"
      aria-label="Fähigkeiten"
      data-hud-abilities=""
      style={arc ? ({ '--hud-arc': `${arc.radius}px` } as CSSProperties) : undefined}
    >
      {aim && (
        <div ref={badge} className={`hud-aim-cancel${aim.cancel ? ' hud-aim-cancel-over' : ''}`} data-hud-aim-cancel="">
          <span aria-hidden="true">✕</span> {aim.cancel ? 'Loslassen: abbrechen' : 'Abbrechen'}
        </div>
      )}
      {main && <div className="hud-ability-slot hud-ability-slot-main">{button(main, true)}</div>}
      {abilities.map((a, i) => (
        <div key={a.id} className="hud-ability-slot" style={arc ? arcStyle(arc.points[i]!) : undefined}>
          {button(a, false)}
        </div>
      ))}
    </div>
  );
}
