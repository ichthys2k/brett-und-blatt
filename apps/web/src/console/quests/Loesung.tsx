import { TASK_WAYS, type StoryTask } from '@brett-und-blatt/quests';
import { KnsButton, MathText } from '@brett-und-blatt/ui';
import { t } from '../../i18n';

/*
 * Wer feststeckt: nach dem zweiten Fehlversuch ein stärkerer Tipp, nach dem dritten ein Knopf „Lösung zeigen“ mit dem
 * Rechenweg. So hängt niemand fest; die Versuche werden nirgends gespeichert.
 */

/** Der stärkere Tipp: bei Auswahl fällt eine falsche Antwort weg, sonst Anfang und Länge der Lösung. */
export function staerkererTipp(task: StoryTask): string {
  if (task.options) return t('story.tipOption');
  const wort = /[a-zäöüß]/i.test(task.answer);
  const n = task.answer.replace(/[^\p{L}\p{N}]/gu, '').length;
  // Bei nur einem Zeichen wäre der Anfang schon die ganze Lösung.
  if (n === 1) return t(wort ? 'story.tipOneLetter' : 'story.tipOneDigit');
  return t(wort ? 'story.tipWord' : 'story.tipNumber', { first: task.answer.slice(0, 1), n });
}

/** Die falsche Antwort, die beim stärkeren Tipp wegfällt. */
export function weggenommen(task: StoryTask): string | undefined {
  return task.options && task.options.length > 2 ? task.options.find((o) => o.value !== task.answer)?.value : undefined;
}

export function Loesung({ task, onDone }: { task: StoryTask; onDone: () => void }) {
  const richtig = task.options?.find((o) => o.value === task.answer)?.label ?? task.answer;
  const weg = TASK_WAYS[task.prompt];
  return (
    <div className="kns-story-solution" role="status">
      <p>
        <MathText text={weg ?? t('story.solutionIs', { answer: richtig })} />
      </p>
      <KnsButton variant="primary" size="l" onClick={onDone}>
        {t('story.solutionDone')} ›
      </KnsButton>
    </div>
  );
}
