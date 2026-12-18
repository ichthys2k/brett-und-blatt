import { KnsIconButton } from '@brett-und-blatt/ui';
import { useInspect } from '@brett-und-blatt/ui';
import { HudIconView } from './HudIconView';
import { useHud } from './HudRoot';
import { MAX_CARD_COMMANDS, type ActionId, type HudIcon } from './light';

/*
 * Befehlskarte (Abschnitt 5, H4 #1807): höchstens neun Befehle im Raster 3 × 3 aus `KnsIconButton` (Ziele ab 44 px), bei
 * mehreren Seiten mit einer Kopfzeile zum Blättern (‹ Seite ›). Die Namen stehen im Vorleser-Text, im Hinweis beim Schweben
 * und in der Großansicht; den gewählten Befehl nennt die Welt im Klartext (z. B. im Ereignisband), weil 44–72 px große
 * Knöpfe keinen lesbaren Namen in Mindestschriftgröße tragen. Ziffern 1–9 wählen den Platz (die Welt ruft dafür
 * `onCommand`), am Controller wandert die Auswahl mit LB/RB (`selected`). Gesperrte Befehle nennen den Grund im
 * Vorleser-Text und in der Großansicht („Kostet 6 Sterne, du hast 2“). Die Karte liest keinen Weltzustand.
 */

export interface CardCommand {
  action: ActionId;
  label: string;
  icon: HudIcon;
  disabled?: boolean;
  /** Grund für `disabled` bzw. kurzer Zusatz („3 Sterne“, „frei“). */
  reason?: string;
  note?: string;
  pressed?: boolean;
  /** Zusätzliche `data-`-Merkmale für Proben (ohne Präfix). */
  data?: Readonly<Record<string, string>>;
}

export interface CommandCardProps {
  label: string;
  commands: readonly CardCommand[];
  onCommand: (action: ActionId) => void;
  /** Seiten der Karte (Reiter); ab zwei erscheint die Kopfzeile zum Blättern. */
  pages?: readonly { id: string; label: string }[];
  page?: string;
  onPage?: (id: string) => void;
  /** Platz unter der Controller-Auswahl (0-basiert). */
  selected?: number | null;
  /** Ziffern an den Plätzen zeigen (Tastatur). */
  showKeys?: boolean;
}

function CommandButton({ command, index, selected, showKeys, onCommand }: { command: CardCommand; index: number; selected: boolean; showKeys: boolean; onCommand: (a: ActionId) => void }) {
  const text = [command.label, command.note, command.disabled && command.reason ? command.reason : null].filter(Boolean).join(', ');
  const inspect = useInspect().props(() => ({ title: command.label, lines: [command.note, command.reason].filter((x): x is string => Boolean(x)) }));
  return (
    <div className={`hud-command${selected ? ' hud-command-selected' : ''}`} data-hud-command={command.action} {...Object.fromEntries(Object.entries(command.data ?? {}).map(([k, v]) => [`data-${k}`, v]))}>
      <KnsIconButton
        {...inspect}
        icon={<HudIconView icon={command.icon} />}
        label={text}
        pressed={command.pressed}
        disabled={command.disabled}
        className="hud-command-button bub-game-button"
        onClick={() => onCommand(command.action)}
      />
      {showKeys && index < 9 && (
        <kbd className="hud-command-key" aria-hidden="true">
          {index + 1}
        </kbd>
      )}
    </div>
  );
}

export function CommandCard({ label, commands, onCommand, pages = [], page, onPage, selected = null, showKeys }: CommandCardProps) {
  const hud = useHud();
  const keys = showKeys ?? (hud.device === 'keyboard' || hud.device === 'mouse');
  const shown = commands.slice(0, MAX_CARD_COMMANDS);
  const index = pages.findIndex((p) => p.id === page);
  const step = (d: number) => {
    if (pages.length < 2 || !onPage) return;
    onPage(pages[(index + d + pages.length) % pages.length]!.id);
  };
  return (
    <div className="hud-card bub-game-panel" role="group" aria-label={label} data-hud-card="">
      {pages.length > 1 && (
        <div className="hud-card-head">
          <button type="button" className="hud-card-step bub-game-button" aria-label="Vorige Seite" onClick={() => step(-1)} data-hud-card-step="-1">
            ‹
          </button>
          <span className="hud-card-page" aria-live="polite" data-hud-card-page={page}>
            {pages[index]?.label ?? ''}
          </span>
          <button type="button" className="hud-card-step bub-game-button" aria-label="Nächste Seite" onClick={() => step(1)} data-hud-card-step="1">
            ›
          </button>
        </div>
      )}
      <div className="hud-card-grid">
        {shown.map((command, i) => (
          <CommandButton key={command.action} command={command} index={i} selected={selected === i} showKeys={keys} onCommand={onCommand} />
        ))}
      </div>
    </div>
  );
}
