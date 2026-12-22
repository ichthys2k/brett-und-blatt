import { useLayoutEffect, useRef, useState } from 'react';
import { CharacterKeys } from './CharacterKeys';
import { keyIntoField } from './insertKey';

export interface CharacterInputProps {
  onSubmit: (text: string) => void;
  /** Sprache des Aufrufs `zeichen(fr)`. */
  language: string;
  disabled?: boolean;
  maxLength?: number;
  label?: string;
}

/** Antwort als Wort tippen (#2006): Textfeld mit Sonderzeichen-Leiste statt Ziffernblock (Eingabeform `zeichen(fr)`). */
export function CharacterInput({ onSubmit, language, disabled = false, maxLength = 40, label = 'Deine Antwort' }: CharacterInputProps) {
  const [text, setText] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  // Nach einer Taste steht der Cursor hinter dem Zeichen, nicht am Ende.
  useLayoutEffect(() => {
    if (caret.current !== null) field.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [text]);
  return (
    <form
      className="bub-typed bub-zt"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim() || disabled) return;
        onSubmit(text.trim());
        setText('');
      }}
    >
      <label className="bub-typed-label">
        {label}
        <input
          ref={field}
          className="bub-typed-input"
          value={text}
          maxLength={maxLength}
          lang={language}
          inputMode="text"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <CharacterKeys
        language={language}
        disabled={disabled}
        onKey={(key) => {
          const next = keyIntoField(field.current, text, key, maxLength);
          caret.current = next.caret;
          setText(next.text);
        }}
      />
      <button type="submit" className="bub-game-button bub-game-primary bub-typed-send" disabled={disabled || !text.trim()}>
        Antworten
      </button>
    </form>
  );
}
