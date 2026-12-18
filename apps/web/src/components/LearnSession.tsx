import { ANSWER_LABELS, CARD_SCOPE, outcomes, renderCard, unsupportedHints, type Answer, type ApkgCard } from '@brett-und-blatt/engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_BASE_CSS } from './CardPreview';
import { CardHtml } from './CardHtml';
import { Button } from './controls';
import { bakeNoteFor, creditLearningRound, type BakeResult } from '../lib/brezelbachReward';
import { dueInfo, type Learner } from '../lib/learner';
import { speakMathHtml, stopSpeech } from '../lib/vorleser';
import { useSoundSettings } from '../lib/sound';
import { countKarteikastenAnswer } from '../lib/questLearning';

/** Die Lernrunde (Karte, Antwort, Bewertung); auch in der Konsole unverändert, wie eine Partie (#649). */
export function Session({ learner, media, deck, now, refreshNow, practice, onStop }: { learner: Learner; media: (name: string) => string | null; deck: number | 'all'; now: number; refreshNow: () => void; practice: ApkgCard[] | null; onStop: () => void }) {
  const info = dueInfo(learner, now, deck);
  const [done, setDone] = useState(0);
  const [leechNote, setLeechNote] = useState(false);
  // Üben einer Auswahl: feste Reihenfolge, nichts am Plan ändern; sonst die Warteschlange von heute.
  const current: ApkgCard | undefined = practice ? practice[done] : info.queue[0];
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState('');
  const since = useRef(Date.now());
  // Backzeit fürs Lernen (#845): Eine Runde zählt ab fünf gewussten Karten, einmal, beim Ende oder Verlassen.
  const round = useRef({ id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, startedAt: Date.now(), known: 0, paid: false });
  const [bake, setBake] = useState<BakeResult | null>(null);
  const payRound = useCallback((): BakeResult | null => {
    const r = round.current;
    if (r.paid) return null;
    const result = creditLearningRound(r.id, r.known, Date.now() - r.startedAt);
    if (r.known >= 5) r.paid = true;
    return result;
  }, []);
  useEffect(() => () => void payRound(), [payRound]);
  const noteOf = useMemo(() => new Map(learner.collection.notes.map((n) => [n.id, n])), [learner.collection]);
  const note = current ? noteOf.get(current.nid) : undefined;

  useEffect(() => {
    since.current = Date.now();
    setShown(false);
    setTyped('');
  }, [current?.id, current?.reps]);

  const rendered = useMemo(() => (current && note ? renderCard(learner.collection, note, current.ord, { media, typed: shown ? typed : undefined }) : null), [current, note, learner.collection, media, shown, typed]);
  const soundSettings = useSoundSettings();
  const speakSide = useCallback((force = false) => {
    if (!rendered) return false;
    return speakMathHtml(shown ? rendered.answer : rendered.question, { force });
  }, [rendered, shown]);
  useEffect(() => {
    if (!rendered) return;
    if ((soundSettings.speechMode ?? 'button') === 'auto') speakSide(false);
    return () => stopSpeech();
  }, [rendered?.question, rendered?.answer, shown, soundSettings.speechMode, speakSide, rendered]);
  const hints = useMemo(() => {
    const nt = note ? learner.collection.notetypes.find((t) => t.id === note.mid) : undefined;
    return note ? unsupportedHints([...note.fields, ...(nt?.tmpls.flatMap((t) => [t.qfmt, t.afmt]) ?? [])]) : [];
  }, [note, learner.collection]);
  const preview = useMemo(() => (current && !practice ? outcomes(current, learner.crt, now, learner.options, learner.revlog.filter((r) => r.cid === current.id)) : null), [current, practice, learner.crt, now, learner.options, learner.revlog]);

  const give = useCallback(
    (answer: Answer) => {
      if (!current) return;
      if (answer >= 2) round.current.known += 1;
      if (practice) {
        learner.practice(current, answer, Date.now() - since.current);
        setDone((n) => n + 1);
      } else {
        setLeechNote(learner.answer(current, answer, Date.now() - since.current).leech);
        countKarteikastenAnswer(learner.name, answer);
        refreshNow();
      }
    },
    [current, learner, refreshNow, practice],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Leertaste und Eingabe auf einem fokussierten Knopf (z. B. „Aufhören“) gehören dem Knopf selbst.
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'A') && (e.key === ' ' || e.key === 'Enter')) return;
      if (!shown && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setShown(true);
      } else if (shown && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        give(Number(e.key) as Answer);
      } else if (shown && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        give(3);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown, give]);

  const finished = !current || !note;
  useEffect(() => {
    if (finished) setBake(payRound());
  }, [finished, payRound]);
  const bakeNote = bakeNoteFor(bake);

  if (!current || !note) {
    const next = learner.cards.filter((c) => c.queue === 1 || c.queue === 2).length;
    return (
      <div className="bub-learn-session bub-learn-done space-y-4 text-center">
        <p className="text-4xl" aria-hidden="true">🎉</p>
        <p role="status" className="text-lg font-semibold">
          Für jetzt ist alles geschafft.
        </p>
        {bakeNote && (
          <p role="status" className="bub-learn-bake rounded-xl border border-line bg-surface-2 p-2 text-sm">
            🥨 {bakeNote}
          </p>
        )}
        <p className="text-sm text-muted">
          {info.streak > 0 ? `🔥 ${info.streak} ${info.streak === 1 ? 'Lerntag' : 'Lerntage'} in Folge. ` : ''}
          {practice ? 'Die Auswahl ist durch; dein Plan hat sich nicht geändert.' : next > 0 ? `Die nächsten Karten werden nach dem Plan von ${learner.options.scheduler === 'sm2' ? 'SM-2' : 'FSRS'} fällig.` : 'Alle Karten sind gelernt oder zurückgestellt.'}
        </p>
        <Button variant="primary" className="w-full" onClick={onStop}>
          Zur Übersicht
        </Button>
      </div>
    );
  }
  return (
    <div className="bub-learn-session space-y-3">
      <p role="status" aria-live="polite" className="bub-learn-status text-sm text-muted">
        {practice ? `Üben: Karte ${Math.min(done + 1, practice.length)} von ${practice.length} (ohne Änderung am Plan)` : `Neu ${info.counts.new} · Lernen ${info.counts.learning} · Fällig ${info.counts.review}`}
      </p>
      {leechNote && (
        <p role="alert" className="rounded-xl border border-line bg-surface-2 p-2 text-sm">
          🐛 Egel: Diese Karte wurde zu oft vergessen. Sie ist zurückgestellt und die Notiz hat die Markierung „leech“. Überarbeite die Karte unter „Notizen bearbeiten“.
        </p>
      )}
      {rendered && (
        <figure className="bub-learn-card space-y-2" aria-label={shown ? 'Rückseite' : 'Vorderseite'}>
          <div className="flex justify-end">
            {(soundSettings.speechMode ?? 'button') !== 'off' && (
              <Button
                variant="ghost"
                className="px-2 py-1 text-sm"
                aria-label={shown ? 'Lösung vorlesen' : 'Frage vorlesen'}
                title={shown ? 'Lösung vorlesen' : 'Frage vorlesen'}
                onClick={() => speakSide(true)}
              >
                🔊 Vorlesen
              </Button>
            )}
          </div>
          <style>{`${CARD_BASE_CSS}\n${rendered.css}`}</style>
          <div className={CARD_SCOPE.slice(1)} data-side={shown ? 'answer' : 'question'}>
            <CardHtml
              html={shown ? rendered.answer : rendered.question}
              onInput={(e) => {
                const t = e.target as HTMLInputElement;
                if (t.classList?.contains('bub-typeans')) setTyped(t.value);
              }}
            />
          </div>
          {rendered.errors.length > 0 && <p className="text-sm text-danger">{rendered.errors.join(' ')}</p>}
          {hints.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-muted" aria-label="Hinweise zur Karte">
              {hints.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          )}
        </figure>
      )}
      {!shown ? (
        <Button variant="primary" className="w-full" autoFocus onClick={() => setShown(true)}>
          Antwort zeigen <span className="text-xs opacity-70">(Leertaste)</span>
        </Button>
      ) : (
        <div className="bub-learn-answers grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Wie gut hast du die Karte gewusst?">
          {([1, 2, 3, 4] as const).map((a) => (
            <Button key={a} variant={a === 3 ? 'primary' : 'secondary'} className="flex-col" autoFocus={a === 3} onClick={() => give(a)} aria-label={preview ? `${ANSWER_LABELS[a]}, nächster Termin in ${preview[a].label}` : ANSWER_LABELS[a]}>
              <span>{ANSWER_LABELS[a]}</span>
              <span className="text-xs opacity-80">{preview ? `${preview[a].label} · ` : ''}Taste {a}</span>
            </Button>
          ))}
        </div>
      )}
      <Button variant="ghost" className="w-full" onClick={onStop}>
        Aufhören
      </Button>
    </div>
  );
}

/** Üben einer Auswahl (wie ein gefilterter Stapel in Anki, aber ohne den Plan zu ändern): Suche mit Wort, tag:, deck:, note:, -nicht. */
