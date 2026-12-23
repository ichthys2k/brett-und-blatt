import type { OptionSpec } from '@brett-und-blatt/engine';
import { ownWordsCount } from '@brett-und-blatt/engine';
import { useState } from 'react';
import { KnsButton } from './KnsButton';
import { KnsField } from './page';

/**
 * Schnelleingabe (#2346): eigene Wörter, eines je Zeile. Gemeldet wird nur ein gültiger Wert (genug Zeilen) oder „leer“.
 * `value` ist der gespeicherte Text; in der Lobby steht dort nur die verdeckte Anzahl.
 */
export function OwnWordsField({ spec, value, onChange }: { spec: OptionSpec; value: string; onChange: (value: string) => void }) {
  const words = spec.words!;
  const hidden = value.startsWith('{"c":');
  const [text, setText] = useState(hidden ? '' : value);
  const count = ownWordsCount(text, words);
  const saved = ownWordsCount(value, words);
  const status = text.trim()
    ? count >= words.min
      ? `${count} übernommen. Sie ersetzen die gewählte Liste.`
      : `Noch ${words.min - count} – mindestens ${words.min}.`
    : saved > 0
      ? `${saved} übernommen. Neu eintippen ersetzt sie.`
      : words.hint;
  return (
    <div className="kns-own-words">
      <KnsField label={spec.label} hint={status}>
        <textarea
          className="kns-input"
          rows={4}
          value={text}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            const valid = ownWordsCount(next, words) >= words.min ? next : '';
            if (valid !== value) onChange(valid);
          }}
        />
      </KnsField>
      {(text || saved > 0) && (
        <KnsButton
          variant="quiet"
          onClick={() => {
            setText('');
            onChange('');
          }}
        >
          Eigene Wörter löschen
        </KnsButton>
      )}
    </div>
  );
}
