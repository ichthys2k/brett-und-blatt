import { KnsBanner, KnsButton, KnsActionRow, KnsChoiceRow, KnsDialog, KnsList, KnsListItem, KnsSection, askAlert, askConfirm } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { BAN_MS, CITY_PROBLEMS, LEAD_ID, SPANS, cityBan, cityPeople, cityRevert, personMeta, personName, revertText, type CityPerson, type CityProblem, type Span } from '../../lib/cityLead';
import type { City } from '../../lib/cityWork';
import { useFeature } from '../../lib/features';
import { GAME_SERVER } from '../../lib/server';
import { storage } from '../../lib/storage';

/*
 * Für die Leitung einer Klassenstadt und den Betreiber der öffentlichen Stadt (#2577, Schalter `stadtwelt`): wer wo gegraben und gebaut hat, zurücknehmen und für einen Tag
 * vom Bauen ausschließen. Geladen wird erst auf Wunsch, damit nicht jeder Besuch der Seite die Stadt am Server weckt.
 */
interface Shown {
  you: string;
  people: CityPerson[];
  /** Fester Zeitraum: Vorschau und Rücknahme sollen dasselbe meinen wie die Liste. */
  from: number;
  to: number;
  span: Span;
}

export function CityLead({ code }: { code: string }) {
  const on = useFeature('stadtwelt', code) && Boolean(GAME_SERVER);
  return on ? <Desk city={{ klasse: code }} accessKey={storage.deviceToken()} hint="Alle in der Klasse graben und bauen am selben Stand. Hier siehst du 30 Tage zurück, wer etwas verändert hat, und kannst es zurücknehmen. Das ist keine Bewertung: Nur Leitungen sehen die Liste." /> : null;
}

/** Auf der Betreiber-Seite; `operatorKey` bleibt nur dort im Speicher. */
export function OperatorCityLead({ operatorKey }: { operatorKey: string }) {
  const on = useFeature('stadtwelt') && Boolean(GAME_SERVER);
  return on ? <Desk city="offen" accessKey={operatorKey} hint="Die öffentliche Stadt: Alle bauen am selben Stand, jede Person ändert nur Eigenes. Hier nimmst du zurück, was jemand kaputt gemacht hat." /> : null;
}

function Desk({ city, accessKey: key, hint }: { city: City; accessKey: string; hint: string }) {
  const ready = key.trim().length >= 16;
  const [span, setSpan] = useState<Span>('day');
  const [shown, setShown] = useState<Shown | null>(null);
  const [problem, setProblem] = useState<CityProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<CityPerson | null>(null);

  const run = async (what: () => Promise<CityProblem | null>) => {
    setBusy(true);
    setProblem(await what());
    setBusy(false);
  };
  const look = async (next: Span): Promise<CityProblem | null> => {
    const to = Date.now();
    const from = to - SPANS[next].ms;
    const answer = await cityPeople(city, key, from, to);
    if (typeof answer === 'string') return answer;
    setShown({ ...answer, from, to, span: next });
    return null;
  };
  const undo = (person: CityPerson, { from, to, span: asked }: Shown) =>
    run(async () => {
      const probe = await cityRevert(city, key, person.who, from, to, true);
      if (typeof probe === 'string') return probe;
      if (probe.places === 0) {
        await askAlert({ title: 'Nichts mehr zurückzunehmen', text: 'An diesen Stellen steht schon wieder der frühere Zustand, oder jemand anders hat dort weitergearbeitet.' });
        return look(asked);
      }
      const title = person.who === LEAD_ID ? 'Das Zurücknehmen aufheben?' : `Zurücknehmen, was ${person.name ?? 'diese Person'} ${SPANS[asked].text} verändert hat?`;
      if (!(await askConfirm({ title, text: revertText(probe), action: person.who === LEAD_ID ? 'Aufheben' : 'Zurücknehmen', danger: true }))) return null;
      const done = await cityRevert(city, key, person.who, from, to, false);
      return typeof done === 'string' ? done : look(asked);
    });
  const ban = (person: CityPerson, asked: Span) =>
    run(async () => {
      const lift = person.until > Date.now();
      if (!lift && !(await askConfirm({ title: `${person.name ?? 'Diese Person'} einen Tag lang nicht bauen lassen?`, text: 'Zusehen und herumlaufen geht weiter. Du kannst die Sperre jederzeit aufheben.', action: 'Sperren', danger: true }))) return null;
      const done = await cityBan(city, key, person.who, lift ? 0 : Date.now() + BAN_MS);
      return typeof done === 'string' ? done : look(asked);
    });

  // Erst das Fenster schließen, dann die Rückfrage: Zwei Fenster übereinander verwirren.
  const choose = (what: () => Promise<void>) => {
    setOpen(null);
    void what();
  };

  return (
    <KnsSection title="Gemeinsam gebaute Stadt" hint={hint}>
      {problem && <KnsBanner tone="warning">{CITY_PROBLEMS[problem]}</KnsBanner>}
      <KnsChoiceRow label="Zeitraum" value={span} disabled={busy || !ready} choices={(Object.keys(SPANS) as Span[]).map((value) => ({ value, label: SPANS[value].label }))} onChange={(next) => {
        setSpan(next);
        if (shown) void run(() => look(next));
      }} />
      <KnsActionRow label="Wer hat etwas verändert?" action={shown ? 'Neu laden' : 'Nachsehen'} disabled={busy || !ready} onAction={() => void run(() => look(span))} />
      {shown && shown.people.length === 0 && <KnsBanner>{`Niemand hat ${SPANS[shown.span].text} etwas verändert.`}</KnsBanner>}
      {shown && shown.people.length > 0 && (
        <KnsList>
          {shown.people.map((person) => {
            const name = personName(person, city);
            const banned = person.until > shown.to;
            return (
              <KnsListItem key={person.who} leading={person.who === LEAD_ID ? '🔨' : banned ? '⛔' : '👤'} title={name} meta={personMeta(person, shown.to)} trailing="›" disabled={busy} onActivate={() => setOpen(person)} />
            );
          })}
        </KnsList>
      )}
      {shown && open && (
        <KnsDialog
          title={personName(open, city)}
          size="s"
          onClose={() => setOpen(null)}
          actions={
            <>
              {open.who !== LEAD_ID && open.who !== shown.you && (city === 'offen' || open.name || open.until > shown.to) && (
                <KnsButton onClick={() => choose(() => ban(open, shown.span))}>{open.until > shown.to ? 'Bausperre aufheben' : 'Bausperre'}</KnsButton>
              )}
              {open.places > 0 && (
                <KnsButton variant="primary" onClick={() => choose(() => undo(open, shown))}>
                  {open.who === LEAD_ID ? 'Aufheben' : 'Zurücknehmen'}
                </KnsButton>
              )}
            </>
          }
        >
          <p>{personMeta(open, shown.to)}</p>
        </KnsDialog>
      )}
    </KnsSection>
  );
}
