import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { KnsIconButton } from '@brett-und-blatt/ui';
import { HudIconView } from './HudIconView';
import { IconTip } from './IconTip';
import { HOTGRID_SIZE, deckSpeech, hotgridLabels, hotgridPress, type DeckCommand, type DeckSpec, type KeyLayoutMap } from './light';

/*
 * Fußleiste der Strategie-Oberfläche (Strategie-UI S1 #2127; Plan docs/spiele/strategie-ui.md): links die Karte, in der
 * Mitte die Auswahl, rechts das Raster aus neun Symbolknöpfen. Der Modus wechselt den Inhalt des Rasters, nie die Lage.
 * Tasten nach Position (`hotgrid`). Die Leiste liest keinen Weltzustand und meldet nur Wünsche (`onCommand`).
 */
export interface CommandDeckProps {
  spec: DeckSpec;
  mode: string;
  onMode?: (id: string) => void;
  onCommand: (modeId: string, command: DeckCommand) => void;
  /** Gesperrter Befehl gedrückt (Taste oder Knopf): Die Welt kann den Grund (`command.reason`) deutlich zeigen. */
  onBlocked?: (modeId: string, command: DeckCommand) => void;
  /** Minikarte samt Ebenenknöpfen (`Minimap`). */
  map?: ReactNode;
  /** Auswahlfeld (`SelectionPanel`) bzw. Palette. */
  selection?: ReactNode;
  /** Tasten des Rasters ausliefern (nur, wenn die Welt Tasten an die Leiste gibt). */
  keysActive?: boolean;
}

/** Layout-Karte der Tastatur, wo der Browser sie hergibt (Chromium); sonst `null` und QWERTZ-Beschriftung. */
function useKeyLayout(): KeyLayoutMap | null {
  const [layout, setLayout] = useState<KeyLayoutMap | null>(null);
  useEffect(() => {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap?: () => Promise<KeyLayoutMap> } }).keyboard;
    let live = true;
    kb?.getLayoutMap?.().then((m) => live && setLayout(m)).catch(() => undefined);
    return () => void (live = false);
  }, []);
  return layout;
}

export function CommandDeck({ spec, mode, onMode, onCommand, onBlocked, map, selection, keysActive = true }: CommandDeckProps) {
  const current = spec.modes.find((m) => m.id === mode) ?? spec.modes[0];
  const labels = useMemo(() => hotgridLabels(), []);
  const layout = useKeyLayout();
  const keyLabels = layout ? hotgridLabels(layout) : labels;
  // Der Rückruf steht in einem Ref: Der Tastenhörer hängt so nur an `current` und wird nicht bei jedem Bild neu angelegt.
  const commandRef = useRef(onCommand);
  commandRef.current = onCommand;
  const blockedRef = useRef(onBlocked);
  blockedRef.current = onBlocked;
  useEffect(() => {
    if (!keysActive || !current) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const slot = hotgridPress(e);
      if (slot === null) return;
      const c = current.grid[slot];
      if (!c) return;
      e.preventDefault();
      if (!c.disabled) commandRef.current(current.id, c);
      else blockedRef.current?.(current.id, c);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keysActive, current]);
  if (!current) return null;
  return (
    <div className="hud-deck bub-game-panel" role="group" aria-label="Fußleiste" data-hud-deck={current.id}>
      <div className="hud-deck-map" data-hud-deck-map="">{map}</div>
      <div className="hud-deck-selection" data-hud-deck-selection="">{selection}</div>
      <div className="hud-deck-commands">
        {spec.modes.length > 1 && (
          <div className="hud-deck-modes" role="group" aria-label="Modus">
            {spec.modes.map((m) => (
              <KnsIconButton key={m.id} icon={<HudIconView icon={m.icon} />} label={m.label} pressed={m.id === current.id} className="hud-deck-mode bub-game-button" onClick={() => onMode?.(m.id)} data-hud-mode={m.id} />
            ))}
          </div>
        )}
        <div className="hud-deck-grid" role="group" aria-label={current.label} data-hud-grid="">
          {Array.from({ length: HOTGRID_SIZE }, (_, i) => {
            const c = current.grid[i] ?? null;
            if (!c) return <span key={i} className="hud-deck-empty" aria-hidden="true" />;
            const cost = c.cost ? Object.entries(c.cost).map(([k, n]) => `${n} ${k}`).join(', ') : undefined;
            return (
              <div key={c.id} className="hud-command" data-hud-command={c.id}>
                <IconTip name={c.label} keyLabel={keyLabels[i]} hint={c.hint} cost={cost} why={c.disabled ? c.reason : undefined}>
                  <KnsIconButton
                    icon={<HudIconView icon={c.icon} />}
                    label={deckSpeech(c)}
                    pressed={c.pressed}
                    aria-disabled={c.disabled || undefined}
                    className="hud-command-button bub-game-button"
                    onClick={() => (c.disabled ? onBlocked?.(current.id, c) : onCommand(current.id, c))}
                  />
                </IconTip>
                <kbd className="hud-command-key" aria-hidden="true">{keyLabels[i]}</kbd>
                {c.price && c.price.length > 0 && (
                  <span className="hud-command-price" aria-hidden="true">
                    {c.price.map((n, k) => (
                      <i key={k} data-short={n.short ? '' : undefined} style={{ '--hud-price': n.color } as CSSProperties}>{n.value}</i>
                    ))}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
