import type { WorldModeInfo } from '@brett-und-blatt/online';
import { KnsButton } from '@brett-und-blatt/ui';
import { WORLD_MODE_NAMES } from '../ueberleben';

interface ModusLeisteProps {
  info: WorldModeInfo | undefined;
  own: string | null;
  /** Name der fragenden Person; `null` in öffentlichen Welten, dort steht nur „Jemand“. */
  nameOf: ((id: string) => string) | null;
  voted: boolean | null;
  onVote: (yes: boolean) => void;
  /** Eben in eine Welt gekommen, in der schon „Überleben“ gilt. */
  hint: boolean;
  onHintDone: () => void;
}

/** Offene Abstimmung über den Spielmodus (#2230): Frage, Zwischenstand in Zahlen, Ja und Nein. Wer wie stimmt, sieht niemand. */
export function ModusLeiste({ info, own, nameOf, voted, onVote, hint, onHintDone }: ModusLeisteProps) {
  const b = info?.ballot;
  if (!b && !hint) return null;
  const question = b ? `${b.by === own ? 'Du fragst' : `${nameOf ? nameOf(b.by) : 'Jemand'} fragt`}: Modus „${WORLD_MODE_NAMES[b.want]}“?` : '';
  return (
    <div className="kzl-einladungen kzl-modus" role="region" aria-label="Spielmodus" data-kzl-modus="">
      {hint && (
        <div className="kzl-einladung" role="status" data-kzl-modus-hinweis="">
          <span>Hier gilt „{WORLD_MODE_NAMES.ueberleben}“: Im Dunkeln schubsen die Klötzchen-Wesen, Licht hält sie fern. Verloren geht nichts. Zurück auf „{WORLD_MODE_NAMES.friedlich}“ fragst du im Weltmenü.</span>
          <KnsButton variant="secondary" data-action="modus-verstanden" onClick={onHintDone}>Verstanden</KnsButton>
        </div>
      )}
      {b && (
        <div className="kzl-einladung" role="group" aria-label={question}>
          <span>
            {question} <span aria-live="polite">Ja {b.yes}, Nein {b.no}, von {b.of}</span>
          </span>
          <KnsButton variant={voted === true ? 'primary' : 'secondary'} aria-pressed={voted === true} data-action="modus-ja" onClick={() => onVote(true)}>Ja</KnsButton>
          <KnsButton variant={voted === false ? 'primary' : 'secondary'} aria-pressed={voted === false} data-action="modus-nein" onClick={() => onVote(false)}>Nein</KnsButton>
        </div>
      )}
    </div>
  );
}
