import { KnsBanner, KnsButton, KnsActionRow, KnsChoiceRow, KnsDialog, KnsList, KnsListItem, KnsSection, askAlert, askConfirm } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { BAN_MS, CITY_PROBLEMS, LEAD_ID, SPANS, areaLabel, around, cityBan, cityPeople, cityPlots, cityReports, cityRevert, citySettle, cityUnplot, personMeta, personName, plotMeta, unplotText, reportMeta, revertText, type CityArea, type CityPerson, type CityPlot, type CityProblem, type CityReport, type CityWhere, type Span } from '../../lib/cityLead';
import type { City } from '../../lib/cityWork';
import { useFeature } from '../../lib/features';
import { GAME_SERVER } from '../../lib/server';
import { navigate, paths } from '../../lib/router';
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
  /** Alle Gebiete, in denen etwas verändert wurde. */
  areas: CityArea[];
  /** Nur dort nachgesehen. */
  within: Within | null;
}
interface Within {
  place: string;
  /** Feld einer gemeldeten Stelle: dann nur rund um sie statt im ganzen Gebiet. */
  spot?: string;
}
const whereOf = (within: Within | null): CityWhere | undefined => (within === null ? undefined : within.spot ? { plots: around(within.spot) } : { place: within.place });
const inWords = ({ place, spot }: Within): string => (spot ? `rund um die gemeldete Stelle bei ${place}` : `bei ${place}`);

const EVERYWHERE = '';
/** Das gewählte Gebiet bleibt in der Liste, auch wenn im neuen Zeitraum dort nichts war. */
const areaChoices = ({ areas, within }: Shown) => [...areas, ...(within && !areas.some((a) => a.place === within.place) ? [{ place: within.place, places: 0 }] : [])].map((a) => ({ value: a.place, label: areaLabel(a) }));

export function CityLead({ code }: { code: string }) {
  const on = useFeature('stadtwelt', code) && Boolean(GAME_SERVER);
  return on ? <Desk city={{ klasse: code }} accessKey={storage.deviceToken()} hint="Alle in der Klasse graben und bauen am selben Stand. Hier siehst du 30 Tage zurück, wer etwas verändert hat, und kannst es zurücknehmen. Das ist keine Bewertung: Nur Leitungen sehen die Liste." /> : null;
}

/** Auf der Betreiber-Seite; `operatorKey` bleibt nur dort im Speicher. */
export function OperatorCityLead({ operatorKey }: { operatorKey: string }) {
  const on = useFeature('stadtwelt') && Boolean(GAME_SERVER);
  return on ? <Desk city="offen" accessKey={operatorKey} hint="Die öffentliche Stadt: Alle bauen am selben Stand, jede Person ändert nur Eigenes. Hier nimmst du zurück, was jemand kaputt gemacht hat." /> : null;
}

/** Für die Leitung einer privaten Welt mit Freunden. */
export function FriendLead({ id, accessKey }: { id: string; accessKey: string }) {
  return <Desk city={{ freunde: id }} accessKey={accessKey} hint="Hat jemand etwas kaputt gemacht? Hier siehst du 30 Tage zurück, wer etwas verändert hat, und kannst es zurücknehmen. Das sieht nur die Leitung." />;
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
  const look = async (next: Span, within: Within | null = shown?.within ?? null): Promise<CityProblem | null> => {
    const to = Date.now();
    const from = to - SPANS[next].ms;
    const answer = await cityPeople(city, key, from, to, whereOf(within));
    if (typeof answer === 'string') return answer;
    setShown({ ...answer, from, to, span: next, within });
    return null;
  };
  const undo = (person: CityPerson, { from, to, span: asked, within }: Shown) =>
    run(async () => {
      const where = whereOf(within);
      const probe = await cityRevert(city, key, person.who, from, to, true, where);
      if (typeof probe === 'string') return probe;
      if (probe.places === 0) {
        await askAlert({ title: 'Nichts mehr zurückzunehmen', text: 'An diesen Stellen steht schon wieder der frühere Zustand, oder jemand anders hat dort weitergearbeitet.' });
        return look(asked);
      }
      const title = person.who === LEAD_ID ? 'Das Zurücknehmen aufheben?' : `Zurücknehmen, was ${person.name ?? 'diese Person'} ${SPANS[asked].text}${within ? ` ${inWords(within)}` : ''} verändert hat?`;
      if (!(await askConfirm({ title, text: revertText(probe), action: person.who === LEAD_ID ? 'Aufheben' : 'Zurücknehmen', danger: true }))) return null;
      const done = await cityRevert(city, key, person.who, from, to, false, where);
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
      {shown?.within?.spot && <KnsActionRow label={`Nur ${inWords(shown.within)}`} action="Ganze Stadt" disabled={busy} onAction={() => void run(() => look(span, null))} />}
      {shown && !shown.within?.spot && (shown.areas.length > 1 || shown.within) && (
        <KnsChoiceRow
          label="Gebiet" mode="dialog" value={shown.within?.place ?? EVERYWHERE} disabled={busy}
          choices={[{ value: EVERYWHERE, label: 'Ganze Stadt' }, ...areaChoices(shown)]}
          onChange={(place) => void run(() => look(span, place === EVERYWHERE ? null : { place }))}
        />
      )}
      {shown && shown.people.length === 0 && <KnsBanner>{`Niemand hat ${SPANS[shown.span].text}${shown.within ? ` ${inWords(shown.within)}` : ''} etwas verändert.`}</KnsBanner>}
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
      {city === 'offen' && (
        <Reports accessKey={key} disabled={busy || !ready} run={run} onLook={(spot) => {
          setSpan('month');
          void run(() => look('month', { place: spot.place, spot: spot.plot }));
        }} />
      )}
      <Plots city={city} accessKey={key} disabled={busy || !ready} run={run} />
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

type Run = (what: () => Promise<CityProblem | null>) => Promise<void>;

/** Die selbst angelegten Bauplätze; je Stadt gibt es nur acht. */
function Plots({ city, accessKey: key, disabled, run }: { city: City; accessKey: string; disabled: boolean; run: Run }) {
  const [plots, setPlots] = useState<CityPlot[] | null>(null);
  const look = async (): Promise<CityProblem | null> => {
    const answer = await cityPlots(city, key);
    if (typeof answer === 'string') return answer;
    setPlots(answer.plots);
    return null;
  };
  const remove = (plot: CityPlot) =>
    run(async () => {
      const ok = await askConfirm({
        title: `Bauplatz „${plot.name}“ entfernen?`,
        text: `${unplotText(plot)} Alles darauf verschwindet für alle: Häuser, Bahnen, das Material im Lager und die Linien dorthin. Der Boden wird wieder wie früher. Das lässt sich nicht zurücknehmen.`,
        action: 'Entfernen', danger: true,
      });
      if (!ok) return null;
      const done = await cityUnplot(city, key, plot.id);
      return typeof done === 'string' ? done : look();
    });
  return (
    <>
      <KnsActionRow label="Bauplätze" hint="Höchstens acht je Stadt. Einen, der stört, kannst du entfernen." action={plots ? 'Neu laden' : 'Ansehen'} disabled={disabled} onAction={() => void run(look)} />
      {plots && plots.length === 0 && <KnsBanner>Noch hat niemand einen eigenen Bauplatz angelegt.</KnsBanner>}
      {plots && plots.length > 0 && (
        <KnsList>
          {plots.map((plot) => <KnsListItem key={plot.id} leading="🔨" title={plot.name} meta={plotMeta(plot)} trailing="Entfernen" disabled={disabled} onActivate={() => void remove(plot)} />)}
        </KnsList>
      )}
    </>
  );
}

/** Was Leute in der öffentlichen Stadt gemeldet haben. */
function Reports({ accessKey: key, disabled, run, onLook }: { accessKey: string; disabled: boolean; run: Run; onLook(spot: CityReport): void }) {
  const [reports, setReports] = useState<CityReport[] | null>(null);
  const [open, setOpen] = useState<CityReport | null>(null);
  const load = async (): Promise<CityProblem | null> => {
    const answer = await cityReports(key);
    if (typeof answer === 'string') return answer;
    setReports(answer.reports);
    return null;
  };
  const settle = ({ plot }: CityReport) =>
    run(async () => {
      const done = await citySettle(key, plot);
      return typeof done === 'string' ? done : load();
    });
  return (
    <>
      <KnsActionRow label="Gemeldete Stellen" action={reports ? 'Neu laden' : 'Ansehen'} disabled={disabled} onAction={() => void run(load)} />
      {reports && reports.length === 0 && <KnsBanner>Zurzeit ist nichts gemeldet.</KnsBanner>}
      {reports && reports.length > 0 && (
        <KnsList>
          {reports.map((report) => <KnsListItem key={report.plot} leading="⚠️" title={`Bei ${report.place}`} meta={reportMeta(report)} trailing="›" disabled={disabled} onActivate={() => setOpen(report)} />)}
        </KnsList>
      )}
      {open && (
        <KnsDialog
          title={`Gemeldet bei ${open.place}`}
          size="s"
          onClose={() => setOpen(null)}
          actions={
            <>
              <KnsButton onClick={() => { setOpen(null); void settle(open); }}>Erledigt</KnsButton>
              <KnsButton onClick={() => navigate(paths.cityWorld('offen', open.plot))}>Hingehen</KnsButton>
              <KnsButton variant="primary" onClick={() => { setOpen(null); onLook(open); }}>Wer hat hier gebaut?</KnsButton>
            </>
          }
        >
          <p>{reportMeta(open)}</p>
        </KnsDialog>
      )}
    </>
  );
}
