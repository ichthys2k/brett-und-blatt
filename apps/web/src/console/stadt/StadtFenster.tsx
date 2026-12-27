import { listingTime } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsInfoRow, KnsList, KnsListItem, KnsSection, KnsSplit, askAlert, askConfirm } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { formatTimeAgo, openRoomSeatsText } from '../../components/OpenRooms';
import { t } from '../../i18n';
import { loadHidden } from '../../lib/hiddenRooms';
import { createRoom, GAME_SERVER, onlineErrorKey, useOpenRooms } from '../../lib/online';
import { party, usePartyState } from '../../lib/party';
import { setPendingRoomGame } from '../../lib/pendingRoomGame';
import { games } from '../../lib/registry';
import { libraryGames, supportsOnline } from '../../lib/gameCatalog';
import { paths } from '../../lib/router';
import { STADT_RUECKWEG_KEY } from '../../lib/stadtRueckweg';
import { stadtFensterAnkunft, type RathausAbschnitt, type StadtFensterArt, type StadtFensterZiel } from '../../lib/stadtOrte';
import { tafelTurniere, type TafelTurnier } from '../../lib/stadtTurniere';
import { storage } from '../../lib/storage';
import { useTournament } from '../../lib/tournament';
import { GUEST } from '../../lib/useTournamentPage';
import { ConsoleEmojiKeypad } from '../ConsoleCodeEntry';
import { openPartyDialog } from '../PartyBar';
import { openRoomHref, sortOpenRooms } from '../openRooms';
import { Podium, Schedule, Standings } from '../tournament/TournamentDisplay';

/*
 * Fenster über der Stadt Mutschelbach (Refs #2161, Paket D1): Rathaus (Party, offene Runden, Turniere, Questbuch) und
 * Turniertafel (Zwischenstand). Sie öffnen sich über der Welt statt die Seite zu wechseln; die Welt hält solange still
 * (`overlayOpen`). Wo ein Ziel eine ganze Seite braucht (Turnier anlegen, Spielraum, Questbuch), ruft das Fenster
 * `onWeg(ankunft)`: ConsoleWorld merkt Rückweg und Ankunftsort, verlässt den Raum, und das Fenster navigiert.
 * Jugendschutz (`docs/jugendschutz.md`): nur Namen, feste Texte und der Stand der Turniere selbst, keine neue Rangliste
 * einzelner Kinder; Klassen-Turniere liefert der Server nur an Mitglieder (`closed`).
 */

/** Zustand des offenen Fensters; `abschnitt` wählt im Rathaus den Anfang. */
export function useStadtFenster(): { ziel: StadtFensterZiel | null; open: (ziel: StadtFensterZiel) => void; close: () => void } {
  const [ziel, setZiel] = useState<StadtFensterZiel | null>(null);
  return useMemo(() => ({ ziel, open: setZiel, close: () => setZiel(null) }), [ziel]);
}

export interface StadtFensterProps {
  ziel: StadtFensterZiel;
  onClose: () => void;
  /** Vor dem Verlassen der Stadt: Rückweg und Ankunftsort merken, den Raum verlassen. */
  onWeg: (ankunft: string) => void;
}

export function StadtFenster({ ziel, onClose, onWeg }: StadtFensterProps) {
  return ziel.art === 'rathaus' ? <Rathaus abschnitt={ziel.abschnitt ?? 'party'} onClose={onClose} onWeg={onWeg} /> : <Turniertafel onClose={onClose} onWeg={onWeg} />;
}

/* --------------------------------------------------------------------------------------------- */

const ABSCHNITTE: readonly { id: RathausAbschnitt; label: string }[] = [
  { id: 'party', label: 'Party' },
  { id: 'runden', label: 'Offene Tische' },
  { id: 'turniere', label: 'Turniere' },
  { id: 'questbuch', label: 'Questbuch' },
];

function Rathaus({ abschnitt: start, onClose, onWeg }: { abschnitt: RathausAbschnitt; onClose: () => void; onWeg: (ankunft: string) => void }) {
  const [abschnitt, setAbschnitt] = useState<RathausAbschnitt>(start);
  const weg = (href: string) => {
    onWeg(stadtFensterAnkunft('rathaus'));
    onClose();
    window.location.hash = href;
  };
  return (
    <KnsDialog title="Rathaus" size="l" onClose={onClose} data-stadt-fenster="rathaus">
      <KnsSplit label="Rathaus" nav={ABSCHNITTE} current={abschnitt} onSelect={(id) => setAbschnitt(id as RathausAbschnitt)}>
        <div className="kns-stadt-body" data-testid={`rathaus-${abschnitt}`}>
          {abschnitt === 'party' && <PartyAbschnitt />}
          {abschnitt === 'runden' && <RundenAbschnitt onWeg={onWeg} onClose={onClose} />}
          {abschnitt === 'turniere' && (
            <>
              <KnsSection title="Turnier veranstalten" hint="Du legst Spiel, Form und Teilnehmer auf der Turnierseite fest und kommst danach hierher zurück.">
                <KnsActionRow label="Turnier anlegen" action="Weiter" variant="primary" onAction={() => weg(paths.tournaments)} />
              </KnsSection>
              <TurnierListe onWeg={onWeg} onClose={onClose} />
            </>
          )}
          {abschnitt === 'questbuch' && (
            <KnsSection title="Questbuch" hint="Deine Aufgaben und Sammelstücke.">
              <KnsActionRow label="Questbuch öffnen" action="Öffnen" variant="primary" onAction={() => weg(paths.quests)} />
            </KnsSection>
          )}
        </div>
      </KnsSplit>
    </KnsDialog>
  );
}

/** Party gründen, beitreten und Mitglieder; Sprache und Einladung bleiben im Party-Fenster. */
function PartyAbschnitt() {
  const state = usePartyState();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!GAME_SERVER) return <KnsEmpty title="Online nicht verfügbar" text="Ohne Spieleserver gibt es keine Party." />;
  const inParty = state.code !== null && state.status !== 'gone' && state.status !== 'full' && state.status !== 'kicked';
  const view = state.view;
  const leitung = view !== null && view.you === view.leader;
  const gruenden = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await party.create();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  if (!inParty) {
    return (
      <KnsSection title="Party" hint="Eine Party reist zusammen: Geht die Leitung durch ein Portal oder an einen Tisch, könnt ihr mitkommen.">
        {failed && <KnsBanner tone="danger">Die Party konnte nicht gegründet werden. Bitte versuche es später noch einmal.</KnsBanner>}
        <KnsActionRow label="Party gründen" action={busy ? 'Einen Moment' : 'Gründen'} variant="primary" disabled={busy} onAction={() => void gruenden()} />
        <KnsActionRow label="Einer Party beitreten" hint="Mit dem Code der Party" action="Code" onAction={openPartyDialog} />
      </KnsSection>
    );
  }
  return (
    <>
      <KnsSection title="Deine Party" hint={leitung ? 'Du bist die Leitung: Wohin du gehst, dahin können die anderen mitkommen.' : 'Die Leitung nimmt euch mit; du entscheidest, ob du mitkommst.'}>
        {state.status === 'connecting' && <KnsBanner>Verbindung zur Party wird aufgebaut.</KnsBanner>}
        {(view?.members ?? []).map((m) => (
          <KnsInfoRow key={m.id} label={`${m.name}${m.id === view?.you ? ' (du)' : ''}`} value={[m.leader ? 'Leitung' : '', m.connected ? '' : 'nicht da'].filter(Boolean).join(' · ')} />
        ))}
        {state.code && <KnsInfoRow label="Code der Party" value={state.code} />}
      </KnsSection>
      <KnsSection>
        <KnsActionRow label="Party-Fenster" hint="Code teilen, Sprache, Mitglieder" action="Öffnen" onAction={openPartyDialog} />
        <KnsActionRow
          label="Party verlassen"
          action="Verlassen"
          onAction={async () => {
            if (await askConfirm(t('party.leaveConfirm'))) party.leave();
          }}
        />
      </KnsSection>
    </>
  );
}

/** Wartende Runden mit Beitritt und „Runde eröffnen“. */
function RundenAbschnitt({ onWeg, onClose }: { onWeg: (ankunft: string) => void; onClose: () => void }) {
  const rooms = useOpenRooms();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const [spiel, setSpiel] = useState<string>('');
  const [oeffentlich, setOeffentlich] = useState<'ja' | 'nein'>('ja');
  const [busy, setBusy] = useState(false);
  const wahl = useMemo(
    () =>
      libraryGames({ all: games, favorites: [], filter: 'all', players: null, query: '' })
        .filter(supportsOnline)
        .sort((a, b) => a.name.localeCompare(b.name, 'de'))
        .map((g) => ({ value: g.id, label: g.name, searchText: g.name })),
    [],
  );
  const gewaehlt = spiel || wahl[0]?.value || '';
  const gewaehltesSpiel = games.find((g) => g.id === gewaehlt);
  // Spiele mit Freitext oder Leitungsplatz gibt es nur an privaten Tischen.
  const nurPrivat = Boolean(gewaehltesSpiel?.freeText || gewaehltesSpiel?.hostSeat);
  const alsOeffentlich = oeffentlich === 'ja' && !nurPrivat;
  const profile = storage.loadProfile();
  if (!GAME_SERVER) return <KnsEmpty title="Online nicht verfügbar" text="Ohne Spieleserver gibt es keine Online-Tische." />;
  const ankunft = stadtFensterAnkunft('rathaus');
  const hin = (href: string) => {
    onWeg(ankunft);
    onClose();
    window.location.hash = href;
  };
  const eroeffnen = async () => {
    if (!gewaehlt || busy) return;
    setBusy(true);
    onWeg(ankunft);
    try {
      if (!alsOeffentlich && party.leads()) {
        // Die Party geht mit: privater Raum, die anderen bekommen das Angebot „Mitkommen“.
        await party.go(gewaehlt);
      } else {
        const code = await createRoom({ isPublic: alsOeffentlich });
        setPendingRoomGame(code, gewaehlt);
        window.location.hash = paths.room(code);
      }
      onClose();
    } catch (e) {
      try {
        globalThis.sessionStorage?.removeItem(STADT_RUECKWEG_KEY);
      } catch {
        /* egal */
      }
      await askAlert({ title: 'Tisch nicht eröffnet', text: t(onlineErrorKey(e)) });
    } finally {
      setBusy(false);
    }
  };
  const offen = sortOpenRooms((rooms ?? []).filter((r) => !r.tournament));
  return (
    <>
      <KnsSection title="Wartende Tische" hint="Setz dich dazu oder schau zu.">
        <div aria-live="polite">
          {!rooms ? (
            <KnsEmpty title="Verbinde" />
          ) : offen.length === 0 ? (
            <KnsEmpty title="Gerade wartet niemand" text="Eröffne unten einen Tisch, andere können sich dazusetzen." />
          ) : (
            <KnsList>
              {offen.map((r) => {
                const aktion = r.running ? 'Zuschauen' : 'Mitspielen';
                return (
                  <KnsListItem
                    key={r.code}
                    focusId={`stadt-runde:${r.code}`}
                    leading={r.gameEmoji}
                    title={r.hub ? r.gameName : r.gameName}
                    meta={`${r.hostName} · ${openRoomSeatsText(r)} · ${formatTimeAgo(listingTime(r), now)}`}
                    trailing={aktion}
                    label={`${r.gameName}, ${r.hostName}, ${openRoomSeatsText(r)}: ${aktion}`}
                    onActivate={() => hin(openRoomHref(r))}
                  />
                );
              })}
            </KnsList>
          )}
        </div>
      </KnsSection>
      <KnsSection title="Tisch eröffnen" hint={profile ? 'Öffentliche Tische stehen in der Liste, private erreichst du mit dem Code.' : 'Wähle zuerst deinen Namen im Pass.'}>
        {!profile ? (
          <KnsActionRow label="Namen wählen" action="Zum Pass" variant="primary" onAction={() => hin(paths.pass)} />
        ) : (
          <>
            <KnsChoiceRow label="Spiel" value={gewaehlt} choices={wahl} onChange={setSpiel} search="Spiel suchen" />
            {nurPrivat ? <KnsInfoRow label="Wer darf mit?" hint="Dieses Spiel gibt es nur an privaten Tischen." value="Nur mit Code (privat)" /> : <KnsChoiceRow
              label="Wer darf mit?"
              value={oeffentlich}
              choices={[
                { value: 'ja', label: 'Alle (öffentlich)' },
                { value: 'nein', label: 'Nur mit Code (privat)' },
              ]}
              onChange={setOeffentlich}
            />}
            <KnsActionRow label="Tisch eröffnen" action={busy ? 'Einen Moment' : 'Eröffnen'} variant="primary" disabled={busy || !gewaehlt} onAction={() => void eroeffnen()} />
          </>
        )}
      </KnsSection>
    </>
  );
}

/* --------------------------------------------------------------------------------------------- */

function Turniertafel({ onClose, onWeg }: { onClose: () => void; onWeg: (ankunft: string) => void }) {
  return (
    <KnsDialog title="Turniertafel" size="l" onClose={onClose} data-stadt-fenster="turniertafel">
      <TurnierListe onWeg={onWeg} onClose={onClose} ankunftArt="turniertafel" />
    </KnsDialog>
  );
}

const PHASE_TEXT: Record<NonNullable<TafelTurnier['phase']>, string> = { signup: 'Anmeldung läuft', running: 'Läuft', finished: 'Beendet' };

/** Liste der Turniere dieses Geräts und der öffentlichen Ausschreibungen; ein Tipp zeigt den Zwischenstand, ein Code ebenso. */
function TurnierListe({ onWeg, onClose, ankunftArt = 'rathaus' }: { onWeg: (ankunft: string) => void; onClose: () => void; ankunftArt?: StadtFensterArt }) {
  const rooms = useOpenRooms();
  const [code, setCode] = useState<string | null>(null);
  const [eingabe, setEingabe] = useState(false);
  const liste = useMemo(() => tafelTurniere(storage.loadTournaments(), rooms, loadHidden()), [rooms]);
  if (!GAME_SERVER) return <KnsEmpty title="Online nicht verfügbar" text="Ohne Spieleserver gibt es keine Turniertafel." />;
  if (code) return <TurnierStand code={code} name={liste.find((l) => l.code === code)?.name} onZurueck={() => setCode(null)} onWeg={onWeg} onClose={onClose} ankunftArt={ankunftArt} />;
  return (
    <>
      <KnsSection title="Turniere" hint="Deine Turniere und die öffentlich ausgeschriebenen. Ein Tipp zeigt den Zwischenstand.">
        <div aria-live="polite" data-testid="tafel-liste">
          {!rooms && liste.length === 0 ? (
            <KnsEmpty title="Verbinde" />
          ) : liste.length === 0 ? (
            <KnsEmpty title="Gerade steht kein Turnier an" text="Im Rathaus kannst du ein Turnier veranstalten." />
          ) : (
            <KnsList>
              {liste.map((x) => (
                <KnsListItem
                  key={x.code}
                  focusId={`tafel:${x.code}`}
                  leading={x.quelle === 'mein' ? 'Mein' : 'Offen'}
                  title={x.name}
                  meta={[x.phase ? PHASE_TEXT[x.phase] : '', x.hinweis ?? ''].filter(Boolean).join(' · ')}
                  trailing="Stand"
                  label={`${x.name}: Zwischenstand ansehen`}
                  onActivate={() => setCode(x.code)}
                />
              ))}
            </KnsList>
          )}
        </div>
      </KnsSection>
      <KnsSection title="Mit Code ansehen" hint="Hast du den Code eines Turniers, siehst du dort den Stand, soweit es für dich offen ist.">
        {eingabe ? <ConsoleEmojiKeypad onComplete={(c) => setCode(c)} /> : <KnsActionRow label="Code eingeben" action="Eingeben" onAction={() => setEingabe(true)} />}
      </KnsSection>
    </>
  );
}

/** Zwischenstand eines Turniers im Fenster, mit den Bausteinen der Turnierseite (nur Ansicht, ohne Anmeldung als Mitspieler). */
function TurnierStand({ code, name, onZurueck, onWeg, onClose, ankunftArt }: { code: string; name?: string | undefined; onZurueck: () => void; onWeg: (ankunft: string) => void; onClose: () => void; ankunftArt: StadtFensterArt }) {
  const [state] = useTournament(code, GUEST);
  const view = state.view;
  const bracket = view?.settings.format === 'knockout' || view?.settings.format === 'double';
  return (
    <div data-testid="tafel-stand">
      <KnsSection title={view?.settings.name ?? name ?? 'Turnier'}>
        <KnsActionRow label="Zurück zur Liste" action="Zurück" onAction={onZurueck} />
        <KnsActionRow
          label="Ganze Turnierseite"
          hint="Anmelden, Spielplan und Verlauf"
          action="Öffnen"
          onAction={() => {
            onWeg(stadtFensterAnkunft(ankunftArt));
            onClose();
            window.location.hash = paths.tournament(code);
          }}
        />
      </KnsSection>
      {!view ? (
        <KnsEmpty
          title={state.status === 'gone' ? 'Turnier nicht gefunden' : state.closed !== null ? 'Nur für Mitglieder' : 'Verbinde'}
          text={state.closed !== null ? 'Dieses Turnier gehört einer geschlossenen Gruppe. Den Stand sehen nur ihre Mitglieder.' : undefined}
        />
      ) : view.phase === 'signup' ? (
        <KnsBanner>Die Anmeldung läuft noch: {view.players.filter((p) => !p.pair).length} Teilnehmende bisher.</KnsBanner>
      ) : (
        <>
          {view.lateJoinOpen && !view.you && <KnsBanner>Du kannst noch einsteigen: Öffne die ganze Turnierseite.</KnsBanner>}
          {view.phase === 'finished' && <Podium view={view} />}
          {bracket ? <Schedule view={view} /> : <Standings view={view} />}
        </>
      )}
    </div>
  );
}
