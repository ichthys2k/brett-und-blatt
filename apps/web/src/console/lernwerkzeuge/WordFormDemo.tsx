import { checkExactText, readWordForms, wordFormTables, type WordFormSource } from '@brett-und-blatt/engine';
import { AnswerInput, KnsBanner, KnsButton, KnsSection, WordFormTable } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';

/** Beispiele für die Formentabelle auf der Demoseite: Felder wie in der Notiz „Wortformen“. */
export const WORD_FORM_EXAMPLES: readonly (WordFormSource & { id: string; label: string })[] = [
  { id: 'amica', label: 'Latein: amica', word: 'amica', language: 'la', paradigm: 'nomen-a', stems: 'amica, amicae, f', meaning: 'Freundin' },
  { id: 'laudare', label: 'Latein: laudare', word: 'laudare', language: 'la', paradigm: 'verb-a', stems: 'laudare, laudo, laudavi, laudatum', meaning: 'loben', rows: 'präsens; perfekt' },
  { id: 'preferer', label: 'Französisch: préférer', word: 'préférer', language: 'fr', paradigm: 'verbe-er', stems: '', meaning: 'vorziehen', rows: 'présent; passé composé' },
  { id: 'go', label: 'Englisch: go', word: 'go', language: 'en', paradigm: 'verb-irr', stems: '', meaning: 'gehen' },
  { id: 'hund', label: 'Deutsch: der Hund', word: 'der Hund', language: 'de', paradigm: 'nomen', stems: 'der Hund, des Hundes, die Hunde', rows: 'bestimmt' },
];

/** Wortformen (#2006): Tabelle zum Ausfüllen und Eingabe mit Sonderzeichen-Leiste. */
export function WordFormDemo() {
  const [id, setId] = useState(WORD_FORM_EXAMPLES[0]!.id);
  const [answer, setAnswer] = useState<string | null>(null);
  const example = WORD_FORM_EXAMPLES.find((e) => e.id === id) ?? WORD_FORM_EXAMPLES[0]!;
  const tables = useMemo(() => wordFormTables(readWordForms(example).cells), [example]);
  const right = answer !== null && checkExactText(answer, 'préfère', 'akzente');
  return (
    <>
      <KnsSection title="Formentabelle ausfüllen" hint="Jede Zelle wird beim Verlassen oder mit Enter geprüft. Falsche Zellen lassen sich ändern oder auflösen.">
        <div className="kns-demo-presets" role="group" aria-label="Beispiele für Formentabellen">
          {WORD_FORM_EXAMPLES.map((e) => (
            <KnsButton key={e.id} variant={e.id === example.id ? 'primary' : 'secondary'} onClick={() => setId(e.id)}>
              {e.label}
            </KnsButton>
          ))}
        </div>
        <WordFormTable key={example.id} tables={tables} language={example.language} />
      </KnsSection>
      <KnsSection title="é Wörter mit Sonderzeichen" hint="Aufruf zeichen(fr): Textfeld mit Zeichenleiste, auf Wunsch mit allen Buchstaben für den Controller.">
        <p>il … (préférer; présent)</p>
        <AnswerInput tool="zeichen(fr)" onSubmit={setAnswer} />
        {answer !== null && <KnsBanner tone={right ? 'success' : 'warning'}>{right ? 'Richtig: préfère' : `Noch nicht: du hast „${answer}“, erwartet war „préfère“.`}</KnsBanner>}
      </KnsSection>
    </>
  );
}
