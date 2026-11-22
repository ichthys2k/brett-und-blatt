import { DEFAULT_LEARN_OPTIONS, deckTree, searchNotes, type ApkgCard, type LearnOptions } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsConfirm, KnsDialog, KnsEmpty, KnsInfoRow, KnsLinkRow, KnsPage, KnsSection, KnsSliderRow, KnsStepperRow, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { deletePackStored } from '../../lib/ankiStore';
import { OWN, useMediaResolver } from '../../lib/collectionSource';
import { dueInfo, useLearner, type Learner } from '../../lib/learner';
import { navigate, paths } from '../../lib/router';
import { dueTotal, useMinuteClock } from '../../lib/useLearnHome';
import { Session } from '../../components/LearnSession';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleLoading } from '../ConsoleState';

/**
 * Eine Lernquelle in der Konsole (#649, U12a), Muster „Detail“ wie die Spielseite: links Name und Umfang, rechts
 * „Lernen“ als Hauptaktion, Stapel, Stand von heute, „Auswahl üben“, Einstellungen, „Karten ansehen“ und – bei
 * Anki-Paketen – „Entfernen“. Die Lernrunde selbst ist die unveränderte `Session` der klassischen Seite und läuft
 * ohne Rahmen wie eine Partie.
 */
export function ConsoleLearnPack({ source }: { source: string }) {
  const learner = useLearner(source);
  const media = useMediaResolver(learner.media);
  const [now, refreshNow] = useMinuteClock();
  const [deck, setDeck] = useState<number | 'all'>('all');
  const [running, setRunning] = useState(false);
  const [practice, setPractice] = useState<ApkgCard[] | null>(null);
  const title = learner.name || 'Lernen';
  if (running && learner.status === 'ready') {
    return (
      <div className="kns-learn-session">
        <header className="kns-learn-session-head">
          <h1>{title}</h1>
        </header>
        <Session
          learner={learner}
          media={media}
          deck={deck}
          now={now}
          refreshNow={refreshNow}
          practice={practice}
          onStop={() => {
            setRunning(false);
            setPractice(null);
          }}
        />
      </div>
    );
  }
  let content: React.ReactNode;
  if (learner.status === 'loading') content = <ConsoleLoading />;
  else if (learner.status === 'missing') content = <KnsEmpty icon="📦" title="Dieses Paket gibt es auf diesem Gerät nicht (mehr)." action={<KnsLinkRow label="Zur Übersicht" href={paths.learn} />} />;
  else
    content = (
      <PackDetail
        source={source}
        learner={learner}
        deck={deck}
        setDeck={setDeck}
        now={now}
        onStart={() => {
          refreshNow();
          setRunning(true);
        }}
        onPractice={(cards) => {
          setPractice(cards);
          setRunning(true);
        }}
      />
    );
  return (
    <ConsoleFrame tab="library">
      <KnsPage title={`${source === OWN ? '📝' : '📦'} ${title}`} subtitle="Karteikasten">
        {learner.notice && <KnsBanner tone="warning">{learner.notice}</KnsBanner>}
        {content}
      </KnsPage>
    </ConsoleFrame>
  );
}

function PackDetail({ source, learner, deck, setDeck, now, onStart, onPractice }: { source: string; learner: Learner; deck: number | 'all'; setDeck: (d: number | 'all') => void; now: number; onStart: () => void; onPractice: (cards: ApkgCard[]) => void }) {
  const tree = useMemo(() => deckTree(learner.collection, { withParents: true }), [learner.collection]);
  const info = dueInfo(learner, now, deck);
  const open = dueTotal(info.counts);
  const [dialog, setDialog] = useState<null | 'practice' | 'options' | 'remove'>(null);
  return (
    <>
      <div className="kns-actions kns-learn-actions">
        <button type="button" className="kns-action kns-action-primary" data-kns-autofocus="" disabled={open === 0} onClick={onStart}>
          <span className="kns-action-label">{open === 0 ? 'Für heute ist alles geschafft 🎉' : `▶ Lernen starten (${open})`}</span>
          <span className="kns-action-sub">
            Neu {info.counts.new} · Lernen {info.counts.learning} · Fällig {info.counts.review}
          </span>
        </button>
      </div>
      <KnsSection title="Heute">
        {tree.length > 0 && (
          <KnsChoiceRow
            label="Stapel"
            mode="dialog"
            value={String(deck)}
            onChange={(value) => setDeck(value === 'all' ? 'all' : Number(value))}
            choices={[{ value: 'all', label: `Alle Karten (${learner.cards.length})` }, ...tree.map((d) => ({ value: String(d.id), label: `${'– '.repeat(d.depth)}${d.label}` }))]}
          />
        )}
        <KnsInfoRow label="Neu" value={String(info.counts.new)} />
        <KnsInfoRow label="Lernen" value={String(info.counts.learning)} />
        <KnsInfoRow label="Fällig" value={String(info.counts.review)} />
        <KnsInfoRow label="Heute schon beantwortet" value={String(info.today.answered)} hint={info.streak > 0 ? `🔥 ${info.streak} ${info.streak === 1 ? 'Lerntag' : 'Lerntage'} in Folge` : undefined} />
      </KnsSection>
      <KnsSection>
        <KnsActionRow label="Auswahl üben (ohne Plan)" hint="Karten, die du suchst, auch wenn sie nicht fällig sind; dein Plan bleibt unverändert." action="🎯" onAction={() => setDialog('practice')} />
        <KnsActionRow label="Einstellungen" hint="Tageslimits, Behaltensquote, Lernschritte, Planer" action="⚙️" onAction={() => setDialog('options')} />
        <KnsLinkRow label="Karten ansehen und bearbeiten" href={paths.collection(source)} />
        {source !== OWN && <KnsActionRow label="Paket entfernen" hint="Das Paket und sein Lernstand werden auf diesem Gerät gelöscht." action="🗑️" variant="danger" onAction={() => setDialog('remove')} />}
      </KnsSection>
      {dialog === 'practice' && <PracticeDialog learner={learner} onPractice={onPractice} onClose={() => setDialog(null)} />}
      {dialog === 'options' && (
        <KnsDialog title="Einstellungen" size="m" onClose={() => setDialog(null)}>
          <OptionsRows options={learner.options} onChange={learner.setOptions} />
        </KnsDialog>
      )}
      {dialog === 'remove' && (
        <KnsConfirm
          title={`„${learner.name}“ entfernen?`}
          text="Das Paket und sein Lernstand werden auf diesem Gerät gelöscht."
          action="Entfernen"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            setDialog(null);
            await deletePackStored(source);
            navigate(paths.learn);
          }}
        />
      )}
    </>
  );
}

/** Üben einer Auswahl wie ein gefilterter Stapel in Anki, ohne den Plan zu ändern. */
function PracticeDialog({ learner, onPractice, onClose }: { learner: Learner; onPractice: (cards: ApkgCard[]) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const start = () => {
    const ids = new Set(searchNotes(learner.collection, query).map((n) => n.id));
    const cards = learner.cards.filter((c) => ids.has(c.nid) && c.queue !== -1 && c.type !== 0).sort(() => Math.random() - 0.5);
    // Neue Karten kann man auch üben: sie zählen mit, ändern aber nichts.
    const fresh = learner.cards.filter((c) => ids.has(c.nid) && c.type === 0).sort(() => Math.random() - 0.5);
    const all = [...cards, ...fresh].slice(0, 200);
    if (all.length === 0) return setProblem('Dazu gibt es keine Karten.');
    onPractice(all);
  };
  return (
    <KnsDialog
      title="Auswahl üben"
      size="m"
      onClose={onClose}
      actions={
        <KnsButton variant="primary" onClick={start}>
          Üben (höchstens 200 Karten)
        </KnsButton>
      }
    >
      <KnsSection hint="Übe Karten, die du suchst, auch wenn sie nicht fällig sind, zum Beispiel vor einer Prüfung. Dein Plan (Termine, Faktor) bleibt dabei unverändert; die Antworten stehen nur im Protokoll. Beispiele: tag:nomen, deck:Latein, tag:leech.">
        <KnsTextRow label="Suche" placeholder="leer = alle Karten" type="search" value={query} onChange={setQuery} />
      </KnsSection>
      {problem && <KnsBanner tone="warning">{problem}</KnsBanner>}
    </KnsDialog>
  );
}

/** Einstellungen der Lernquelle als Zeilen (Nachbau von `OptionsEditor`). */
function OptionsRows({ options, onChange }: { options: LearnOptions; onChange: (o: LearnOptions) => void }) {
  const [steps, setSteps] = useState(options.learningSteps.join(' '));
  const [resteps, setResteps] = useState(options.relearningSteps.join(' '));
  const set = (patch: Partial<LearnOptions>) => onChange({ ...options, ...patch });
  return (
    <>
      <KnsSection title="Pro Tag">
        <KnsStepperRow label="Neue Karten pro Tag" value={options.newPerDay} min={0} max={9999} step={5} onChange={(newPerDay) => set({ newPerDay })} />
        <KnsStepperRow label="Wiederholungen pro Tag" value={options.reviewsPerDay} min={0} max={9999} step={10} onChange={(reviewsPerDay) => set({ reviewsPerDay })} />
      </KnsSection>
      <KnsSection title="Planer" hint="Nicht unterstützt: „Easy Days“ und der Anki-Planer v3 mit Tageslernen; die Einstellungen aus Anki bleiben im Paket erhalten.">
        <KnsChoiceRow<'fsrs' | 'sm2'>
          label="Planer"
          value={options.scheduler}
          onChange={(scheduler) => set({ scheduler })}
          choices={[
            { value: 'fsrs', label: 'FSRS', hint: 'Empfohlen, mit Behaltensquote' },
            { value: 'sm2', label: 'SM-2', hint: 'Klassisch: Faktor und Intervalle' },
          ]}
        />
        <KnsSliderRow label="Gewünschte Behaltensquote" value={Math.round(options.retention * 100)} min={70} max={99} onChange={(value) => set({ retention: value / 100 })} format={(value) => `${value} %`} />
        <KnsStepperRow label="Längstes Intervall (Tage)" value={options.maxInterval} min={1} max={36500} step={30} onChange={(maxInterval) => set({ maxInterval })} />
        {options.scheduler === 'fsrs' && <KnsToggleRow label="Intervalle leicht streuen (Fuzz)" checked={options.fuzz} onChange={(fuzz) => set({ fuzz })} />}
        <KnsToggleRow label="Geschwisterkarten am selben Tag zurückhalten" checked={options.burySiblings} onChange={(burySiblings) => set({ burySiblings })} />
        <KnsStepperRow label="Egel: nach so vielen Malen Vergessen zurückstellen" hint="0 = nie" value={options.leech} min={0} max={99} onChange={(leech) => set({ leech })} />
      </KnsSection>
      <KnsSection title="Schritte" hint={`Minuten (m), Stunden (h) oder Tage (d). Ungültige Eingaben werden durch die Vorgabe (${DEFAULT_LEARN_OPTIONS.learningSteps.join(' ')}) ersetzt.`}>
        <KnsTextRow label="Lernschritte" placeholder="1m 10m" value={steps} onChange={setSteps} />
        <KnsTextRow label="Schritte nach Vergessen" value={resteps} onChange={setResteps} />
        <KnsActionRow
          label="Schritte übernehmen"
          action="✓"
          disabled={steps === options.learningSteps.join(' ') && resteps === options.relearningSteps.join(' ')}
          onAction={() => set({ learningSteps: steps.split(/\s+/).filter(Boolean), relearningSteps: resteps.split(/\s+/).filter(Boolean) })}
        />
      </KnsSection>
    </>
  );
}
