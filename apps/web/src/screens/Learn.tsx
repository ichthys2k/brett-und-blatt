import { ANSWER_LABELS, CARD_SCOPE, DEFAULT_LEARN_OPTIONS, deckTree, outcomes, renderCard, searchNotes, unsupportedHints, type Answer, type ApkgCard, type LearnOptions } from '@brett-und-blatt/engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_BASE_CSS } from '../components/CardPreview';
import { CardHtml } from '../components/CardHtml';
import { Button } from '../components/controls';
import { TavernPage } from '../components/TavernPage';
import { OWN, useMediaResolver } from '../lib/collectionSource';
import { dueInfo, useLearner, type Learner } from '../lib/learner';
import { dueTotal, useLearnHome, useMinuteClock } from '../lib/useLearnHome';
import { paths } from '../lib/router';
import { Session } from '../components/LearnSession';

const FIELD = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3';

const useNow = useMinuteClock;
const total = dueTotal;

/** Übersicht (#/lernen): die eigenen Notizen und die importierten Pakete mit ihren heute fälligen Karten. */
export function LearnHome() {
  const { own, ownDue, packs } = useLearnHome();
  return (
    <TavernPage title="Lernen" subtitle="Karteikasten mit Wiederholung nach FSRS." back={paths.menu}>
      <div className="space-y-3">
        <p className="text-sm text-muted">Hier wiederholst du Karten aus deinen Notizen und aus importierten Anki-Paketen. Die Termine plant FSRS; der Lernstand bleibt auf deinem Gerät und geht über den Pass auf deine anderen Geräte.</p>
        <ul className="space-y-2" aria-label="Lernquellen">
          <li>
            <SourceCard href={paths.learning(OWN)} title="📝 Meine Notizen" counts={ownDue?.counts ?? null} cards={own.cards.length} streak={ownDue?.streak ?? 0} />
          </li>
          {packs?.map((p) => (
            <li key={p.id}>
              <SourceCard href={paths.learning(p.id)} title={`📦 ${p.name}`} counts={p.due} cards={p.cards} streak={0} />
            </li>
          ))}
        </ul>
        {packs?.length === 0 && (
          <p className="text-sm text-muted">
            Noch kein Anki-Paket importiert. Unter <a className="underline" href={paths.library}>Meine Pakete</a> kannst du <code>.apkg</code>-Dateien einlesen.
          </p>
        )}
      </div>
    </TavernPage>
  );
}

function SourceCard({ href, title, counts, cards, streak }: { href: string; title: string; counts: { new: number; learning: number; review: number } | null; cards: number; streak: number }) {
  const due = counts ? total(counts) : null;
  return (
    <a className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-sm hover:bg-surface-2" href={href}>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block text-sm text-muted">
          {cards} {cards === 1 ? 'Karte' : 'Karten'}
          {counts ? ` · neu ${counts.new} · lernen ${counts.learning} · fällig ${counts.review}` : ''}
          {streak > 0 ? ` · 🔥 ${streak} ${streak === 1 ? 'Tag' : 'Tage'} in Folge` : ''}
        </span>
      </span>
      <span className="flex-none rounded-full bg-accent px-3 py-1 text-sm font-semibold text-accent-ink" aria-label={due === null ? undefined : `${due} Karten heute`}>
        {due === null ? '…' : due}
      </span>
    </a>
  );
}

/** Lernen mit einer Quelle (#/lernen/<meine | Paketkennung>). */
export function LearnScreen({ source }: { source: string }) {
  const learner = useLearner(source);
  const media = useMediaResolver(learner.media);
  const [now, refreshNow] = useNow();
  const [deck, setDeck] = useState<number | 'all'>('all');
  const [running, setRunning] = useState(false);
  const [practice, setPractice] = useState<ApkgCard[] | null>(null);
  const title = learner.name || 'Lernen';
  if (learner.status === 'loading') return <TavernPage title={title} back={paths.learn}><p role="status">Einen Moment …</p></TavernPage>;
  if (learner.status === 'missing')
    return (
      <TavernPage title="Lernen" back={paths.learn}>
        <p>Dieses Paket gibt es auf diesem Gerät nicht (mehr).</p>
      </TavernPage>
    );
  const info = dueInfo(learner, now, deck);
  return (
    <TavernPage title={title} subtitle="Karteikasten" back={running ? paths.learning(source) : paths.learn}>
      {learner.notice && <p role="note" className="mb-3 rounded-xl border border-line bg-surface-2 p-3 text-sm">{learner.notice}</p>}
      {running ? <Session learner={learner} media={media} deck={deck} now={now} refreshNow={refreshNow} practice={practice} onStop={() => (setRunning(false), setPractice(null))} /> : <Overview learner={learner} deck={deck} setDeck={setDeck} info={info} onStart={() => (refreshNow(), setRunning(true))} onPractice={(cards) => (setPractice(cards), setRunning(true))} />}
    </TavernPage>
  );
}

function Overview({ learner, deck, setDeck, info, onStart, onPractice }: { learner: Learner; deck: number | 'all'; setDeck: (d: number | 'all') => void; info: ReturnType<typeof dueInfo>; onStart: () => void; onPractice: (cards: ApkgCard[]) => void }) {
  const tree = useMemo(() => deckTree(learner.collection, { withParents: true }), [learner.collection]);
  const open = total(info.counts);
  return (
    <div className="space-y-4">
      <label className="block space-y-1 text-sm">
        <span>Stapel</span>
        <select className={FIELD} value={deck} onChange={(e) => setDeck(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
          <option value="all">Alle Karten ({learner.cards.length})</option>
          {tree.map((d) => (
            <option key={d.id} value={d.id}>
              {'– '.repeat(d.depth)}
              {d.label}
            </option>
          ))}
        </select>
      </label>
      <dl className="grid grid-cols-3 gap-2 text-center" aria-label="Heute zu lernen">
        {([['Neu', info.counts.new], ['Lernen', info.counts.learning], ['Fällig', info.counts.review]] as const).map(([label, n]) => (
          <div key={label} className="rounded-xl border border-line bg-surface p-3">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-2xl font-bold">{n}</dd>
          </div>
        ))}
      </dl>
      <p role="status" className="text-sm text-muted">
        Heute schon {info.today.answered} {info.today.answered === 1 ? 'Antwort' : 'Antworten'}
        {info.streak > 0 ? ` · 🔥 ${info.streak} ${info.streak === 1 ? 'Lerntag' : 'Lerntage'} in Folge` : ''}
      </p>
      <Button variant="primary" className="w-full" disabled={open === 0} onClick={onStart}>
        {open === 0 ? 'Für heute ist alles geschafft 🎉' : `Lernen starten (${open})`}
      </Button>
      <PracticePanel learner={learner} onPractice={onPractice} />
      <OptionsEditor options={learner.options} onChange={learner.setOptions} />
    </div>
  );
}

function OptionsEditor({ options, onChange }: { options: LearnOptions; onChange: (o: LearnOptions) => void }) {
  const [steps, setSteps] = useState(options.learningSteps.join(' '));
  const [resteps, setResteps] = useState(options.relearningSteps.join(' '));
  const num = (label: string, value: number, key: keyof LearnOptions, min: number, max: number, step = 1, suffix = '') => (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      <input className={FIELD} type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={(e) => e.target.value !== '' && onChange({ ...options, [key]: Number(e.target.value) })} aria-describedby={suffix ? undefined : undefined} />
    </label>
  );
  return (
    <details className="rounded-xl border border-line p-3">
      <summary className="min-h-11 cursor-pointer py-2 font-medium">Einstellungen</summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {num('Neue Karten pro Tag', options.newPerDay, 'newPerDay', 0, 9999)}
        {num('Wiederholungen pro Tag', options.reviewsPerDay, 'reviewsPerDay', 0, 9999)}
        {num('Gewünschte Behaltensquote (0,7 bis 0,99)', options.retention, 'retention', 0.7, 0.99, 0.01)}
        {num('Längstes Intervall (Tage)', options.maxInterval, 'maxInterval', 1, 36500)}
        <label className="block space-y-1 text-sm">
          <span>Lernschritte (z. B. „1m 10m“)</span>
          <input className={FIELD} value={steps} onChange={(e) => setSteps(e.target.value)} onBlur={() => onChange({ ...options, learningSteps: steps.split(/\s+/).filter(Boolean) })} />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Schritte nach Vergessen</span>
          <input className={FIELD} value={resteps} onChange={(e) => setResteps(e.target.value)} onBlur={() => onChange({ ...options, relearningSteps: resteps.split(/\s+/).filter(Boolean) })} />
        </label>
      </div>
      <div className="mt-3 space-y-2 text-sm">
        <label className="block space-y-1">
          <span>Planer</span>
          <select className={FIELD} value={options.scheduler} onChange={(e) => onChange({ ...options, scheduler: e.target.value === 'sm2' ? 'sm2' : 'fsrs' })}>
            <option value="fsrs">FSRS (empfohlen, Behaltensquote)</option>
            <option value="sm2">SM-2 (klassisch: Faktor und Intervalle)</option>
          </select>
        </label>
        {options.scheduler === 'fsrs' && (
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="size-5 accent-accent" checked={options.fuzz} onChange={(e) => onChange({ ...options, fuzz: e.target.checked })} />
            <span>Intervalle leicht streuen (Fuzz)</span>
          </label>
        )}
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-5 accent-accent" checked={options.burySiblings} onChange={(e) => onChange({ ...options, burySiblings: e.target.checked })} />
          <span>Geschwisterkarten am selben Tag zurückhalten</span>
        </label>
        <label className="block space-y-1">
          <span>Egel: Karte nach so vielen Malen Vergessen zurückstellen (0 = nie)</span>
          <input className={FIELD} type="number" inputMode="numeric" min={0} max={99} value={options.leech} onChange={(e) => e.target.value !== '' && onChange({ ...options, leech: Number(e.target.value) })} />
        </label>
        <p className="text-xs text-muted">Nicht unterstützt: „Easy Days“ (Lernlast auf Wochentage verteilen) und der Anki-Planer v3 mit Tageslernen; die Einstellungen aus Anki bleiben im Paket erhalten.</p>
      </div>
      <p className="mt-2 text-xs text-muted">Minuten (m), Stunden (h) oder Tage (d). Ungültige Eingaben werden durch die Vorgabe ({DEFAULT_LEARN_OPTIONS.learningSteps.join(' ')}) ersetzt.</p>
    </details>
  );
}

function PracticePanel({ learner, onPractice }: { learner: Learner; onPractice: (cards: ApkgCard[]) => void }) {
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <details className="rounded-xl border border-line p-3">
      <summary className="min-h-11 cursor-pointer py-2 font-medium">Auswahl üben (ohne Plan)</summary>
      <form
        className="mt-2 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const ids = new Set(searchNotes(learner.collection, query).map((n) => n.id));
          const cards = learner.cards.filter((c) => ids.has(c.nid) && c.queue !== -1 && c.type !== 0).sort(() => Math.random() - 0.5);
          // Neue Karten kann man auch üben: sie zählen mit, ändern aber nichts.
          const fresh = learner.cards.filter((c) => ids.has(c.nid) && c.type === 0).sort(() => Math.random() - 0.5);
          const all = [...cards, ...fresh].slice(0, 200);
          if (all.length === 0) return setProblem('Dazu gibt es keine Karten.');
          setProblem(null);
          onPractice(all);
        }}
      >
        <p className="text-sm text-muted">Übe Karten, die du suchst, auch wenn sie nicht fällig sind, zum Beispiel vor einer Prüfung. Dein Plan (Termine, Faktor) bleibt dabei unverändert; die Antworten stehen nur im Protokoll. Beispiele: <code>tag:nomen</code>, <code>deck:Latein</code>, <code>tag:leech</code>.</p>
        <input className={FIELD} aria-label="Suche für die Auswahl" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Suche, leer = alle Karten" />
        <Button type="submit" className="w-full">
          Auswahl üben (höchstens 200 Karten)
        </Button>
        {problem && (
          <p role="alert" className="text-sm text-danger">
            {problem}
          </p>
        )}
      </form>
    </details>
  );
}
