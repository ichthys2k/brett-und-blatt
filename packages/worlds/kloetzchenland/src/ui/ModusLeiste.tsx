import type { WorldModeInfo } from '@brett-und-blatt/online';
import { KnsButton } from '@brett-und-blatt/ui';
import { WORLD_MODE_NAMES } from '../ueberleben';

/** Offene Abstimmung über den Spielmodus (#2230): Frage, Zwischenstand in Zahlen, Ja und Nein. Wer wie stimmt, sieht niemand. */
export function ModusLeiste({ info, own, nameOf, voted, onVote }: { info: WorldModeInfo | undefined; own: string | null; nameOf: (id: string) => string; voted: boolean | null; onVote: (yes: boolean) => void }) {
  const b = info?.ballot;
  if (!b) return null;
  const mine = b.by === own;
  const question = `${mine ? 'Du fragst' : `${nameOf(b.by)} fragt`}: Modus „${WORLD_MODE_NAMES[b.want]}“?`;
  return (
    <div className="kzl-einladungen kzl-modus" role="region" aria-label="Abstimmung über den Spielmodus" data-kzl-modus="">
      <div className="kzl-einladung" role="group" aria-label={question}>
        <span>
          {question} <span aria-live="polite">Ja {b.yes}, Nein {b.no}, von {b.of}</span>
        </span>
        <KnsButton variant={voted === true ? 'primary' : 'secondary'} aria-pressed={voted === true} data-action="modus-ja" onClick={() => onVote(true)}>Ja</KnsButton>
        <KnsButton variant={voted === false ? 'primary' : 'secondary'} aria-pressed={voted === false} data-action="modus-nein" onClick={() => onVote(false)}>Nein</KnsButton>
      </div>
    </div>
  );
}
