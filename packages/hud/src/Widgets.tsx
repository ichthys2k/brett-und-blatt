import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useInspect } from '@brett-und-blatt/ui';
import { HudIconView } from './HudIconView';
import { useHud } from './HudRoot';
import { bindingsFor, inputShortLabel, type ActionDef, type HudSpec, type InputDevice } from './light';

/*
 * Kleine Bausteine des HUD (Abschnitt 5): Ereignisband, Statusleisten, Zielanzeige, Fadenkreuz und die Knöpfe für Beutel,
 * Modus und Menü. Alle nehmen fertige Daten und melden nur Wünsche; keiner liest den Weltzustand.
 */

export type FeedTone = 'info' | 'success' | 'warning';

export interface FeedAction {
  label: string;
  onPress: () => void;
  /** Zusätzliche `data-`-Merkmale für Tests (ohne Präfix), z. B. `{ 'dorf-tisch': 'muehle' }`. */
  data?: Readonly<Record<string, string>>;
}

export interface FeedLine {
  id: string;
  text: string;
  tone?: FeedTone;
  /** Höchstens zwei Knöpfe (z. B. „Rätsel lösen“); sie nehmen nie selbst den Fokus. */
  actions?: readonly FeedAction[];
  /** Kleines Vorschaubild vor dem Text (z. B. das Ziel eines Portals); rein schmückend, der Text sagt alles. */
  image?: string;
  /** Angeheftet (`pin`): steht vor kurzen Meldungen und bleibt bei wenig Platz sichtbar. */
  pinned?: boolean;
}

/** Sichtbare Zeilen des Ereignisbands. */
export const FEED_MAX_LINES = 3;
/** Standzeit einer Meldung. */
export const FEED_LINE_MS = 4000;

/**
 * Ereignisband (`EventFeed`): höchstens drei Zeilen, neueste unten, nimmt nie den Fokus. Das Band sagt sich selbst über
 * `role="status"` an; Ablehnungen tragen den Ton `warning` (Text, nie nur Farbe).
 */
export function EventFeed({ lines, max }: { lines: readonly FeedLine[]; max?: number }) {
  // Zeilenzahl aus der Aufstellung (quer oder bei großer Schrift weniger); angeheftete Zeilen gehen vor, sonst die neuesten.
  const placed = useHud().rects.feed?.lines;
  const limit = Math.max(1, max ?? placed ?? FEED_MAX_LINES);
  const pinned = lines.filter((l) => l.pinned).slice(0, limit);
  const rest = limit - pinned.length;
  const shown = [...pinned, ...(rest > 0 ? lines.filter((l) => !l.pinned).slice(-rest) : [])];
  return (
    <div className="hud-feed" role="status" aria-live="polite">
      {shown.map((line) => (
        <div key={line.id} className={`hud-feed-line hud-feed-${line.tone ?? 'info'}`} data-hud-feed={line.id}>
          {line.tone === 'warning' && <span className="hud-feed-mark" aria-hidden="true">!</span>}
          {line.image && <img className="hud-feed-image" src={line.image} alt="" width={64} height={36} loading="lazy" decoding="async" />}
          <span className="hud-feed-text">{line.text}</span>
          {line.actions?.slice(0, 2).map((a) => (
            <button
              key={a.label}
              type="button"
              className="hud-feed-action bub-game-button bub-game-button-primary"
              onClick={a.onPress}
              {...Object.fromEntries(Object.entries(a.data ?? {}).map(([k, v]) => [`data-${k}`, v]))}
            >
              {a.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Zeilen des Ereignisbands verwalten: `push` für kurze Meldungen (4 s), `pin` für Zeilen, die stehen bleiben, solange der
 * Anlass besteht (z. B. ein Rätseltor in der Nähe); `pin(id, null)` nimmt sie weg.
 */
export function useEventFeed(): { lines: FeedLine[]; push: (text: string, tone?: FeedTone, ms?: number) => void; pin: (id: string, line: Omit<FeedLine, 'id'> | null) => void } {
  const [timed, setTimed] = useState<FeedLine[]>([]);
  const [pinned, setPinned] = useState<FeedLine[]>([]);
  const counter = useRef(0);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const t of all) window.clearTimeout(t);
    };
  }, []);
  const push = useCallback((text: string, tone: FeedTone = 'info', ms = FEED_LINE_MS) => {
    counter.current += 1;
    const id = `m${counter.current}`;
    // Dieselbe Meldung zweimal hintereinander ersetzt die alte statt zu stapeln.
    setTimed((prev) => [...prev.filter((l) => l.text !== text), { id, text, tone }].slice(-FEED_MAX_LINES));
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setTimed((prev) => prev.filter((l) => l.id !== id));
    }, ms);
    timers.current.add(timer);
  }, []);
  const pin = useCallback((id: string, line: Omit<FeedLine, 'id'> | null) => {
    setPinned((prev) => {
      const rest = prev.filter((l) => l.id !== id);
      return line ? [...rest, { ...line, id, pinned: true }] : rest.length === prev.length ? prev : rest;
    });
  }, []);
  return { lines: [...pinned, ...timed], push, pin };
}

export interface StatusBar {
  id: string;
  label: string;
  value: number;
  max: number;
  tone?: 'neutral' | 'good' | 'water' | 'paint';
}

/** Statusleisten (`StatusBars`): höchstens drei, je `role="meter"` mit Zahl daneben (Farbe ist nie das einzige Merkmal). */
export function StatusBars({ bars }: { bars: readonly StatusBar[] }) {
  return (
    <div className="hud-status">
      {bars.slice(0, 3).map((bar) => {
        const max = Math.max(1, bar.max);
        const value = Math.max(0, Math.min(max, bar.value));
        return (
          <div key={bar.id} className={`hud-bar hud-bar-${bar.tone ?? 'neutral'}`} role="meter" aria-label={bar.label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={`${bar.label}: ${value} von ${max}`}>
            <span className="hud-bar-label">{bar.label}</span>
            <span className="hud-bar-track" aria-hidden="true">
              <span className="hud-bar-fill" style={{ width: `${(value / max) * 100}%` }} />
            </span>
            <span className="hud-bar-value" aria-hidden="true">
              {value}/{max}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export interface GoalLine {
  label: string;
  have: number;
  need: number;
}

/** Zielanzeige (`GoalChip`, Form von `GoalStatus` der Quests): Titel, Fortschritt je Zeile, ggf. eine Notiz. */
export function GoalChip({ title, lines = [], note }: { title: string; lines?: readonly GoalLine[]; note?: string }) {
  const progress = lines.map((l) => `${l.label} ${Math.min(l.have, l.need)}/${l.need}`);
  const speech = [title, ...progress, note].filter(Boolean).join(', ');
  // Großansicht zeigt den ganzen Text, falls die Anzeige ihn kürzen muss.
  const inspect = useInspect().props(() => ({ title, lines: [...progress, ...(note ? [note] : [])] }), { className: 'hud-goal', role: 'group', 'aria-label': speech });
  return (
    <div {...inspect}>
      <span className="hud-goal-title">{title}</span>
      {(lines.length > 0 || note) && (
        <span className="hud-goal-lines" aria-hidden="true">
          {lines.map((l) => (
            <span key={l.label} className={`hud-goal-line${l.have >= l.need ? ' hud-goal-done' : ''}`}>
              {l.label} {Math.min(l.have, l.need)}/{l.need}
            </span>
          ))}
          {note && <span className="hud-goal-note">{note}</span>}
        </span>
      )}
    </div>
  );
}

/** Fadenkreuz (`Crosshair`): Punkt oder Zielrahmen, mit dem Namen des Ziels als Text daneben. */
export function Crosshair({ kind = 'dot', active = false, label }: { kind?: 'dot' | 'target'; active?: boolean; label?: string | null }) {
  return (
    <div className={`hud-crosshair hud-crosshair-${kind}${active ? ' hud-crosshair-active' : ''}`} aria-hidden="true">
      <span className="hud-crosshair-mark" />
      {label && <span className="hud-crosshair-label">{label}</span>}
    </div>
  );
}

/** Zeichen der Taste für eine Aktion nach der zuletzt benutzten Eingabe ('B', 'Y'); auf dem Handy keins. */
export function keyHint(spec: Pick<HudSpec, 'actions' | 'bindings'>, mode: string, action: string, device: InputDevice): string | null {
  const dev: InputDevice | null = device === 'mouse' ? 'keyboard' : device === 'touch' ? null : device;
  if (!dev) return null;
  const binding = bindingsFor(spec, mode, dev).find((b) => b.action === action && !b.input.startsWith('touch:'));
  return binding ? inputShortLabel(binding.input) : null;
}

/**
 * Knopf für eine Aktion im HUD (`bagButton`, `modeButton`, `menuButton`): auf dem Handy nur das Symbol mit Vorleser-Namen,
 * sonst Symbol, Wort und das Tastenzeichen der zuletzt benutzten Eingabe.
 */
export function HudActionButton({ spec, mode, action, onPress, pressed, label, children }: { spec: HudSpec; mode: string; action: ActionDef | undefined; onPress: () => void; pressed?: boolean; label?: string; children?: ReactNode }) {
  const hud = useHud();
  if (!action) return null;
  const compact = hud.form === 'phone-portrait' || hud.form === 'phone-landscape';
  const key = keyHint(spec, mode, action.id, hud.device);
  const name = label ?? action.label;
  return (
    <button
      type="button"
      className={`hud-action bub-game-button${compact ? ' hud-action-compact' : ''}`}
      data-hud-action={action.id}
      aria-label={key ? `${name} (${key})` : name}
      title={compact ? name : undefined}
      {...(pressed !== undefined ? { 'aria-pressed': pressed } : {})}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
    >
      <HudIconView icon={action.icon} />
      {!compact && <span className="hud-action-label">{children ?? name}</span>}
      {key && (
        <kbd className={`hud-key${compact ? ' hud-key-corner' : ''}`} aria-hidden="true">
          {key}
        </kbd>
      )}
    </button>
  );
}
