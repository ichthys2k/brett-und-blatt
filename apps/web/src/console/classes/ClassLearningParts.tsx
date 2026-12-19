import { SUBTRACTION_METHODS, SUBTRACTION_METHOD_LABELS, type SubtractionMethod } from '@brett-und-blatt/engine';
import type { ClassPack, ClassView } from '@brett-und-blatt/online';
import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsField, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsSection, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { listPacks, type PackSummary } from '../../lib/ankiStore';
import {
  LEARNING_NOTICE,
  addPackToClass,
  adoptClassPack,
  classGameLink,
  classPackLinks,
  ensureLeadKeys,
  frontTexts,
  hasDueConsent,
  hasLearningConsent,
  loadDueAggregate,
  loadMemberProgress,
  sendDue,
  sendProgress,
  setDueConsent,
  setLearningConsent,
  withdrawDue,
  withdrawProgress,
  type DueAggregate,
  type MemberProgress,
} from '../../lib/classLearning';
import { classAct } from '../../lib/classes';
import { newClassTool } from '../../lib/classTool';
import { dayInput, fromInputs, packWindowText, readWindowInput, untilInputs, type WindowInput } from '../../lib/classPackWindow';
import { navigate, paths } from '../../lib/router';
import type { ClassApply } from '../../lib/useClass';
import { DUE_NOTICE } from '../../lib/classLearningText';
import { useFeature } from '../../lib/features';
import { FeatureOffRow } from '../FeatureOff';
import { LinkDialog } from '../LinkDialog';

/*
 * Lernen in einer Klasse, Konsole (#648, Nachbau von `screens/ClassLearning.tsx`): Pakete der Klasse, Lernstand mit
 * Einwilligung (Mitglied) bzw. Übersicht (Leitung), anonyme fällige Karten und das Klassenspiel. Wortlaut der
 * Hinweise unverändert aus `lib/classLearning.ts` bzw. `screens/ClassLearning.tsx`.
 */

/** Pakete der Klasse: Mitglieder übernehmen sie, die Leitung legt eigene Anki-Pakete hinein. */
export function ConsoleClassPacks({ code, view, apply }: { code: string; view: ClassView; apply: ClassApply }) {
  const [links, setLinks] = useState(() => classPackLinks(code));
  const [mine, setMine] = useState<PackSummary[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** Zeitfenster bearbeiten (#1052): Paket, Tage als `YYYY-MM-DD` und Uhrzeiten als `HH:MM` (leer = ohne Grenze bzw. ganzer Tag). */
  const [windowFor, setWindowFor] = useState<({ pack: ClassPack; error?: string } & WindowInput) | null>(null);
  const now = Date.now();
  const openWindow = (pack: ClassPack) => {
    const from = fromInputs(pack.from);
    const until = untilInputs(pack.until);
    setWindowFor({ pack, fromDay: from.day, fromTime: from.time, untilDay: until.day, untilTime: until.time });
  };
  const editWindow = (change: Partial<WindowInput>) => setWindowFor((current) => (current ? { ...current, ...change, error: undefined } : current));
  const saveWindow = (input: WindowInput) => {
    if (!windowFor) return;
    const read = readWindowInput(input, Date.now());
    if ('error' in read) return setWindowFor({ ...windowFor, error: read.error });
    const id = windowFor.pack.id;
    void run(id, async () => {
      const result = await apply('packWindow', { id, from: read.from, until: read.until });
      if (result) setWindowFor(null);
      else setWindowFor((current) => (current ? { ...current, error: 'Das hat nicht geklappt. Bitte die Tage prüfen und noch einmal speichern.' } : current));
    });
  };
  useEffect(() => {
    if (view.lead) void listPacks().then(setMine, () => setMine([]));
  }, [view.lead]);
  const run = async (id: string, task: () => Promise<void>) => {
    setBusy(id);
    setNote(null);
    try {
      await task();
    } catch {
      setNote('Das hat nicht geklappt. Bitte später noch einmal versuchen.');
    } finally {
      setBusy(null);
    }
  };
  if (view.packs.length === 0 && !view.lead) return null;
  return (
    <KnsSection title="📦 Pakete der Klasse">
      {view.packs.length === 0 && <KnsInfoRow label="Noch kein Paket in dieser Klasse." value="" />}
      {view.packs.length > 0 && (
        <div className="kns-tournament-list">
          <KnsList>
            {view.packs.map((pack: ClassPack) => {
              const local = links[pack.id];
              return (
                <KnsListItem
                  key={pack.id}
                  leading="📦"
                  title={pack.name}
                  meta={packWindowText(pack, now, view.lead)}
                  trailing={local ? 'Lernen ›' : view.lead ? undefined : 'Übernehmen'}
                  onActivate={
                    local
                      ? () => navigate(paths.learning(local))
                      : view.lead
                        ? undefined
                        : () =>
                            void run(pack.id, async () => {
                              const result = await adoptClassPack(code, pack);
                              if (typeof result === 'string' && (result === 'missing' || result === 'error')) setNote(result === 'missing' ? 'Das Paket gibt es nicht mehr.' : 'Das Paket konnte nicht geöffnet werden.');
                              else setLinks(classPackLinks(code));
                            })
                  }
                  disabled={busy === pack.id}
                  actions={
                    view.lead ? (
                      <>
                        <button type="button" className="kns-button kns-button-quiet" aria-label={`Zeitfenster für ${pack.name}`} disabled={busy === pack.id} onClick={() => openWindow(pack)}>
                          📅
                        </button>
                        <button type="button" className="kns-button kns-button-quiet" aria-label={`${pack.name} aus der Klasse nehmen`} disabled={busy === pack.id} onClick={() => void run(pack.id, async () => void (await apply('removePack', { id: pack.id })))}>
                          🗑️
                        </button>
                      </>
                    ) : undefined
                  }
                />
              );
            })}
          </KnsList>
        </div>
      )}
      {view.lead &&
        (mine.length === 0 ? (
          <KnsInfoRow label="Du hast noch kein Anki-Paket importiert." hint="Import unter „Meine Pakete“." value="" />
        ) : (
          <KnsActionRow label="Paket in die Klasse legen" hint="Ohne Lernstand, mit Bildern und Tönen, verschlüsselt. Der Schlüssel geht an die Mitglieder; der Server gibt ihn nur an sie weiter, könnte das Paket damit aber lesen. Lege nur Pakete hinein, die du teilen darfst." action="➕" onAction={() => setAdding(true)} />
        ))}
      {note && <KnsBanner>{note}</KnsBanner>}
      {windowFor && (
        <KnsDialog
          title={`Zeitfenster: ${windowFor.pack.name}`}
          size="m"
          onClose={() => setWindowFor(null)}
          actions={
            <>
              <KnsButton variant="quiet" disabled={busy === windowFor.pack.id} onClick={() => saveWindow({ fromDay: '', fromTime: '', untilDay: '', untilTime: '' })}>
                Ohne Zeitfenster
              </KnsButton>
              <KnsButton variant="primary" disabled={busy === windowFor.pack.id} onClick={() => saveWindow(windowFor)}>
                Speichern
              </KnsButton>
            </>
          }
        >
          <KnsSection hint="Außerhalb dieser Zeit sehen die Mitglieder das Paket in der Klasse nicht. Wer es schon übernommen hat, behält seine Kopie auf dem Gerät. Leer lassen heißt: keine Grenze.">
            <div className="kns-row kns-row-wide kns-pack-window">
              <KnsField label="Sichtbar ab" hint="ohne Uhrzeit ab 0 Uhr">
                <input type="date" value={windowFor.fromDay} min={dayInput(now)} onChange={(event) => editWindow({ fromDay: event.target.value, ...(event.target.value ? {} : { fromTime: '' }) })} />
              </KnsField>
              <KnsField label="Uhrzeit" hint="optional">
                <input type="time" value={windowFor.fromTime} disabled={!windowFor.fromDay} onChange={(event) => editWindow({ fromTime: event.target.value })} />
              </KnsField>
            </div>
            <div className="kns-row kns-row-wide kns-pack-window">
              <KnsField label="Sichtbar bis" hint="ohne Uhrzeit zählt der ganze Tag noch, z. B. der Tag der Klassenarbeit">
                <input type="date" value={windowFor.untilDay} min={windowFor.fromDay || dayInput(now)} onChange={(event) => editWindow({ untilDay: event.target.value, ...(event.target.value ? {} : { untilTime: '' }) })} />
              </KnsField>
              <KnsField label="Uhrzeit" hint="optional, z. B. Beginn der Arbeit">
                <input type="time" value={windowFor.untilTime} disabled={!windowFor.untilDay} onChange={(event) => editWindow({ untilTime: event.target.value })} />
              </KnsField>
            </div>
            {windowFor.error && <KnsBanner>{windowFor.error}</KnsBanner>}
          </KnsSection>
        </KnsDialog>
      )}
      {adding && (
        <KnsDialog title="Paket in die Klasse legen" size="m" onClose={() => setAdding(false)}>
          <KnsSection>
            {mine.map((pack) => (
              <KnsActionRow
                key={pack.id}
                label={pack.name}
                hint={`${pack.cards} Karten`}
                action="In die Klasse"
                disabled={busy === 'add'}
                onAction={() =>
                  void run('add', async () => {
                    const result = await addPackToClass(code, pack.id, pack.name);
                    if (!result.ok) setNote(result.error);
                    else {
                      setLinks(classPackLinks(code));
                      setAdding(false);
                      await apply('view');
                    }
                  })
                }
              />
            ))}
          </KnsSection>
        </KnsDialog>
      )}
    </KnsSection>
  );
}

/** Mitglied: Hinweis, Einwilligung und Widerruf zum Lernstand. */
export function ConsoleLearningMember({ code, view }: { code: string; view: ClassView }) {
  const [consent, setConsent] = useState(() => hasLearningConsent(code));
  const [note, setNote] = useState<string | null>(null);
  const on = useFeature('auswertung', view.code);
  if (!on || !view.learning || view.lead) return null;
  return (
    <KnsSection title="Lernstand für die Leitung" hint={LEARNING_NOTICE}>
      {consent ? (
        <KnsActionRow
          label="Du hast zugestimmt: Die Leitung sieht deinen Lernstand der Pakete dieser Klasse."
          action="Nicht mehr teilen"
          onAction={() =>
            void withdrawProgress(code).then(() => {
              setConsent(false);
              setNote('Die Leitung sieht nichts mehr; der abgelegte Stand ist gelöscht.');
            })
          }
        />
      ) : (
        <KnsActionRow
          label="Ich habe das gelesen und bin einverstanden"
          action="✓"
          variant="primary"
          onAction={() => {
            setLearningConsent(code, true);
            setConsent(true);
            void sendProgress(code, view);
          }}
        />
      )}
      {note && <KnsBanner>{note}</KnsBanner>}
    </KnsSection>
  );
}

const KIND = ['neu', 'lernen', 'wiederholen', 'neu lernen'];

/** Leitung: Lernstand ein- oder ausschalten und die Stände der Mitglieder lesen (A öffnet die schwachen Karten). */
export function ConsoleLearningLead({ code, view, apply }: { code: string; view: ClassView; apply: ClassApply }) {
  const [rows, setRows] = useState<MemberProgress[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [fronts, setFronts] = useState<Map<string, string>>(new Map());
  const me = view.me;
  // Freigabepflichtig (#1359): ausgeschaltet bleibt nur der Hinweis und, falls noch an, der Weg zum Ausschalten.
  const on = useFeature('auswertung', view.code);
  const learning = view.learning && on;
  useEffect(() => {
    if (!learning || !me) return;
    void ensureLeadKeys().then(async (keys) => {
      if (!view.leadKeys.some((k) => k.id === me && k.key === keys.pub)) await classAct(code, 'leadKey', { key: keys.pub });
    });
  }, [code, me, learning, view.leadKeys]);
  const reload = useCallback(async () => {
    if (!me) return;
    const list = await loadMemberProgress(code, me);
    if (!list) return setProblem('Die Stände konnten nicht geholt werden.');
    setProblem(null);
    setRows(list);
    const texts = new Map<string, string>();
    for (const pack of view.packs) for (const [guid, text] of await frontTexts(code, pack.id)) texts.set(guid, text);
    setFronts(texts);
  }, [code, me, view.packs]);
  useEffect(() => {
    if (learning) void reload();
    else setRows(null);
  }, [learning, view.members, reload]);
  const member = (id: string) => view.members.find((m) => m.id === id);
  const opened = rows?.find((row) => row.id === open);
  return (
    <KnsSection title="Lernstand der Mitglieder" hint={LEARNING_NOTICE}>
      {!on && <FeatureOffRow feature="auswertung" />}
      {(on || view.learning) && <KnsToggleRow
        label="Lernstand der Mitglieder sehen"
        hint="Jedes Mitglied (bei Kindern die Eltern) bekommt zuerst den Hinweis und muss zustimmen. Der Stand ist verschlüsselt; nur du kannst ihn öffnen. Beim Ausschalten wird alles Abgelegte gelöscht."
        checked={view.learning}
        onChange={(value) => void apply('configure', { learning: value })}
      />}
      {learning && problem && <KnsBanner tone="danger">{problem}</KnsBanner>}
      {learning && rows && rows.length === 0 && <KnsInfoRow label="Noch hat niemand zugestimmt und gelernt." value="" />}
      {learning && rows && rows.length > 0 && (
        <div className="kns-tournament-list">
          <KnsList>
            {rows.map((row) => {
              const m = member(row.id);
              const summary = row.data
                ? row.data.packs.map((p) => `${view.packs.find((x) => x.id === p.id)?.name ?? 'Paket'}: ${p.learned}/${p.cards} gelernt · ${p.due} fällig${p.streak > 0 ? ` · 🔥 ${p.streak}` : ''}`).join(' · ')
                : 'Mit einem anderen Schlüssel verschlüsselt; wird beim nächsten Abgleich neu abgelegt.';
              return (
                <KnsListItem
                  key={row.id}
                  leading={m?.avatar ? <Avatar value={m.avatar} /> : '👤'}
                  title={m?.name ?? 'Mitglied'}
                  meta={summary}
                  trailing={new Date(row.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}
                  onActivate={row.data ? () => setOpen(row.id) : undefined}
                />
              );
            })}
          </KnsList>
        </div>
      )}
      {opened?.data && (
        <KnsDialog title={member(opened.id)?.name ?? 'Mitglied'} size="l" onClose={() => setOpen(null)}>
          {opened.data.packs.map((p) => (
            <KnsSection
              key={p.id}
              title={view.packs.find((x) => x.id === p.id)?.name ?? 'Paket'}
              hint={`${p.learned} von ${p.cards} Karten gelernt · ${p.review} in Wiederholung · ${p.due} fällig · ${p.lapses} Mal vergessen · ${p.answers7} Antworten in 7 Tagen${p.streak > 0 ? ` · 🔥 ${p.streak} ${p.streak === 1 ? 'Tag' : 'Tage'} in Folge` : ''}`}
            >
              <div className="kns-progress-row">
                <span className="kns-level-bar" aria-hidden="true">
                  <span style={{ width: `${p.cards > 0 ? Math.round((p.learned / p.cards) * 100) : 0}%` }} />
                </span>
              </div>
              {p.weak.length > 0 && (
                <div className="kns-scroll-x">
                  <table className="kns-table">
                    <caption className="sr-only">Schwache Karten</caption>
                    <thead>
                      <tr>
                        <th scope="col">Karte</th>
                        <th scope="col">Stand</th>
                        <th scope="col">Wiederholt</th>
                        <th scope="col">Vergessen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.weak.map(([guid, kind, reps, lapses]) => (
                        <tr key={guid}>
                          <td>{fronts.get(guid) || guid.slice(0, 6)}</td>
                          <td>{KIND[kind] ?? '?'}</td>
                          <td>{reps}</td>
                          <td>{lapses}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </KnsSection>
          ))}
        </KnsDialog>
      )}
    </KnsSection>
  );
}

/** Mitglied: anonyme Meldung fälliger Karten. */
export function ConsoleDueMember({ code, view }: { code: string; view: ClassView }) {
  const [consent, setConsent] = useState(() => hasDueConsent(code));
  const on = useFeature('auswertung', view.code);
  if (!on || !view.dueCards || view.lead) return null;
  return (
    <KnsSection title="Fällige Karten der Klasse" hint={DUE_NOTICE}>
      {consent ? (
        <KnsActionRow label="Du meldest anonym deine fälligen Karten." action="Nicht mehr melden" onAction={() => void withdrawDue(code).then(() => setConsent(false))} />
      ) : (
        <KnsActionRow
          label="Ich habe das gelesen und melde mit"
          action="✓"
          variant="primary"
          onAction={() => {
            setDueConsent(code, true);
            setConsent(true);
            void sendDue(code, view);
          }}
        />
      )}
    </KnsSection>
  );
}

/** Leitung: Sammeln ein- und ausschalten, die häufigsten fälligen Karten, Klassenspiel „Paare finden“. */
export function ConsoleDueLead({ code, view, apply }: { code: string; view: ClassView; apply: ClassApply }) {
  const [aggregate, setAggregate] = useState<DueAggregate | null>(null);
  const [fronts, setFronts] = useState<Map<string, string>>(new Map());
  const [packId, setPackId] = useState('');
  const [game, setGame] = useState<{ link: string; pairs: number; preferred: number } | 'none' | null>(null);
  const [showLink, setShowLink] = useState(false);
  const on = useFeature('auswertung', view.code);
  const dueCards = view.dueCards && on;
  useEffect(() => {
    if (!dueCards) return void setAggregate(null);
    void loadDueAggregate(code).then(setAggregate);
  }, [code, dueCards, view.members]);
  useEffect(() => {
    void (async () => {
      const texts = new Map<string, string>();
      for (const pack of view.packs) for (const [guid, text] of await frontTexts(code, pack.id)) texts.set(guid, text);
      setFronts(texts);
    })();
  }, [code, view.packs]);
  const chosen = view.packs.find((p) => p.id === (packId || view.packs[0]?.id));
  return (
    <KnsSection title="Fällige Karten der Klasse">
      {!on && <FeatureOffRow feature="auswertung" />}
      {(on || view.dueCards) && <KnsToggleRow
        label="Fällige Karten anonym sammeln"
        hint="Geräte melden ohne Namen, welche Karten der Klassenpakete fällig sind; jedes Mitglied stimmt selbst zu; Liste erst ab drei Meldungen. Beim Ausschalten werden alle Meldungen gelöscht."
        checked={view.dueCards}
        onChange={(value) => void apply('configure', { dueCards: value })}
      />}
      {dueCards && aggregate && (
        <>
          <KnsInfoRow label={`${aggregate.reporters} ${aggregate.reporters === 1 ? 'Meldung' : 'Meldungen'}`} hint={aggregate.cards.length === 0 ? 'Erst ab drei Meldungen gibt es eine Liste.' : undefined} value="" />
          {aggregate.cards.slice(0, 10).map(({ card, n }, index) => (
            <KnsInfoRow key={card} label={`${index + 1}. ${fronts.get(card) || card.slice(0, 8)}`} value={`${n} von ${aggregate.reporters}`} />
          ))}
          {view.packs.length > 0 && (
            <>
              {view.packs.length > 1 && (
                <KnsChoiceRow
                  label="Klassenpaket für das Spiel"
                  value={chosen?.id ?? ''}
                  onChange={(id) => {
                    setPackId(id);
                    setGame(null);
                  }}
                  choices={view.packs.map((p) => ({ value: p.id, label: p.name }))}
                />
              )}
              <KnsActionRow
                label="Klassenspiel „Paare finden“"
                hint="Ein Link (oder QR-Code für die Tafel), der „Paare finden“ mit Paaren aus dem Klassenpaket startet, die fälligen Karten zuerst. Jeder spielt allein am eigenen Gerät."
                action="Link erstellen"
                variant="primary"
                disabled={!chosen}
                onAction={() =>
                  void (chosen
                    ? classGameLink(code, chosen, aggregate.cards).then((g) => {
                        setGame(g ?? 'none');
                        if (g) setShowLink(true);
                      })
                    : undefined)
                }
              />
              {game === 'none' && <KnsBanner tone="warning">Aus diesem Paket lassen sich keine Paare machen (mindestens 6 Notizen mit zwei Textfeldern, ohne Bild und Ton) oder du hast es nicht auf diesem Gerät.</KnsBanner>}
              {game && game !== 'none' && <KnsActionRow label={`${game.pairs} Paare, davon ${game.preferred} fällige zuerst`} action="Link zeigen" onAction={() => setShowLink(true)} />}
            </>
          )}
        </>
      )}
      {showLink && game && game !== 'none' && <LinkDialog title="Klassenspiel „Paare finden“" link={game.link} onClose={() => setShowLink(false)} />}
    </KnsSection>
  );
}

/**
 * Subtraktionsverfahren der Klasse (#1839): Die Leitung legt eines fest, das für alle Mitglieder in allen Antwort-Werkzeugen gilt
 * (vor ihrer persönlichen Wahl, nach dem Verfahren im Link einer Übung); „Keine Vorgabe“ lässt jedem seine eigene Wahl. Mitglieder
 * sehen, womit die Klasse rechnet. Eine Einstellung der Klasse, keine Daten je Kind: kein Freigabe-Schalter nötig.
 */
export function ConsoleSubtractionClass({ view, apply }: { view: ClassView; apply: ClassApply }) {
  const current = view.subtraction;
  if (view.lead)
    return (
      <KnsSection title="➖ Schriftlich subtrahieren" hint="Das Verfahren, das alle in dieser Klasse beim schriftlichen Subtrahieren sehen – in jedem Lernspiel mit Rechenaufgaben. Es geht der persönlichen Einstellung vor; nur das Verfahren im Link einer Übung geht noch vor.">
        <KnsChoiceRow
          label="Verfahren der Klasse"
          value={current ?? 'keine'}
          choices={[{ value: 'keine', label: 'Keine Vorgabe (jeder wählt selbst)' }, ...SUBTRACTION_METHODS.map((m) => ({ value: m, label: SUBTRACTION_METHOD_LABELS[m] }))]}
          onChange={(value) => void apply('configure', { subtraction: value === 'keine' ? null : (value as SubtractionMethod) })}
          mode="dialog"
        />
      </KnsSection>
    );
  if (!current) return null;
  return (
    <KnsSection title="➖ Schriftlich subtrahieren">
      <KnsInfoRow label="Deine Klasse rechnet mit" value={SUBTRACTION_METHOD_LABELS[current]} />
    </KnsSection>
  );
}

/**
 * KI-Anfragen für Schüler (#1057): Die Leitung gibt je Schüler und Woche 0–3 Anfragen über den Plattform-Schlüssel frei;
 * Mitglieder sehen dann einen Weg zum Erzeugen. Schüler erzeugen nur mit Thema, ohne Foto.
 */
export function ConsoleAiClass({ view, apply }: { view: ClassView; apply: ClassApply }) {
  // Freigabepflichtig (#1359): ausgeschaltet nur der Hinweis und, falls noch etwas eingestellt ist, der Weg zurück auf „Aus“.
  const on = useFeature('ki-schueler', view.code);
  if (view.lead)
    return (
      <KnsSection title="✨ KI-Karten für Schüler" hint="Schüler dürfen über den Schlüssel von Brett & Blatt selbst kleine Übungspakete erzeugen (nur mit Thema, ohne Foto). Thema und Stufe gehen dabei über den Spieleserver an Anthropic. Wirkt nur, wenn Brett & Blatt die Plattform-KI eingerichtet hat.">
        {!on && <FeatureOffRow feature="ki-schueler" />}
        {(on || view.aiPerWeek > 0) && <KnsChoiceRow
          label="Anfragen je Schüler und Woche"
          value={String(view.aiPerWeek)}
          choices={[0, 1, 2, 3].map((n) => ({ value: String(n), label: n === 0 ? 'Aus' : `${n} je Woche` }))}
          onChange={(value) => void apply('configure', { aiPerWeek: Number(value) })}
          mode="dialog"
        />}
      </KnsSection>
    );
  if (!on || view.aiPerWeek <= 0) return null;
  return (
    <KnsSection title="✨ Karten mit KI erzeugen">
      <KnsLinkRow label="Eigenes Übungspaket erzeugen" hint={`Deine Lehrkraft erlaubt ${view.aiPerWeek} ${view.aiPerWeek === 1 ? 'Anfrage' : 'Anfragen'} je Woche. Gib nur ein Thema ein – keine Namen.`} href={paths.learnHub('erstellen')} />
    </KnsSection>
  );
}

/**
 * Werkzeug-Zugang (#1145), nur für die Leitung: erlaubt dem Befehl `lernpaket` auf dem eigenen Rechner, Pakete in diese Klasse
 * zu legen und deren Zeitfenster zu setzen. Der Code wird genau einmal gezeigt.
 */
export function ConsoleClassTools({ code, view, apply }: { code: string; view: ClassView; apply: ClassApply }) {
  const [label, setLabel] = useState('');
  const [access, setAccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!view.lead) return null;
  const create = async () => {
    setBusy(true);
    try {
      const tool = await newClassTool(code);
      if (await apply('toolAdd', { label: label.trim() || 'Mein Rechner', hash: tool.hash })) {
        setAccess(tool.access);
        setCopied(false);
        setLabel('');
      }
    } finally {
      setBusy(false);
    }
  };
  const revoke = async (id: string, name: string) => {
    if (await askConfirm({ title: 'Zugang widerrufen?', text: `„${name}“ kann dann keine Pakete mehr einstellen. Schon eingestellte Pakete bleiben.`, action: 'Widerrufen', danger: true })) await apply('toolRemove', { id });
  };
  const date = (ms: number) => new Date(ms).toLocaleDateString('de-DE');
  return (
    <KnsSection title="🔧 Werkzeug-Zugang" hint="Für den Befehl „lernpaket“ auf deinem Rechner: Er darf nur Pakete in diese Klasse legen und deren Zeitfenster setzen. Er sieht keine Mitglieder und keinen Lernstand.">
      {(view.tools ?? []).map((tool) => (
        <KnsActionRow key={tool.id} label={tool.label} hint={`von ${tool.by}, ${date(tool.at)} · ${tool.used ? `zuletzt genutzt ${date(tool.used)}` : 'noch nicht genutzt'}`} action="Widerrufen" onAction={() => void revoke(tool.id, tool.label)} />
      ))}
      <KnsTextRow label="Name des Zugangs" hint="optional, z. B. „Schreibtisch“" value={label} onChange={setLabel} maxLength={40} />
      <KnsActionRow label="Neuen Zugang erzeugen" action="＋ Erzeugen" disabled={busy} onAction={() => void create()} />
      {access && (
        <KnsDialog
          title="Zugangscode"
          size="m"
          onClose={() => setAccess(null)}
          actions={
            <>
              <KnsButton
                onClick={() => {
                  void navigator.clipboard?.writeText(access).then(() => setCopied(true));
                }}
              >
                {copied ? '✓ Kopiert' : 'Kopieren'}
              </KnsButton>
              <KnsButton variant="primary" onClick={() => setAccess(null)}>
                Fertig
              </KnsButton>
            </>
          }
        >
          <KnsSection hint="Dieser Code wird nur jetzt gezeigt. Gib ihn bei „lernpaket verbinden“ ein und bewahre ihn wie ein Passwort auf.">
            <KnsTextRow label="Code" value={access} onChange={() => undefined} />
          </KnsSection>
        </KnsDialog>
      )}
    </KnsSection>
  );
}
