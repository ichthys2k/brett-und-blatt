import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsInfoRow, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { MAX_YEAR, MIN_YEAR, parseDeck, serializeDeck, DEMO_DECK, type DeckSong } from '../deck';
import { editionYear, withEditionYears } from '../edition';
import { cardsHtml, clampOffset, MAX_OFFSET_MM, PER_SHEET, rulesAndTokensHtml, testSheetHtml, type PrintOffset } from '../print';
import { chosenDevice, deviceChoices, saveDevice, showsTitle, type PlaybackDevice } from './devices';
import { devices, hasToken, isClientId, logout, openLogin, playlistSongs, playlists, redirectUri, saveClientId, storedClientId, type SpotifyPlaylist } from './spotify';

/*
 * Einrichtung von Plattenjahr (#759): eigene Spotify-App verbinden, Playlist wählen, Jahre prüfen.
 * Alles bleibt auf diesem Gerät: Client-ID, Schlüssel, geladene Lieder und Korrekturen.
 */

const LAST_KEY = 'bub-plattenjahr:playlist';
const songsKey = (id: string) => `bub-plattenjahr:lieder:${id}`;
const fixesKey = (id: string) => `bub-plattenjahr:korrektur:${id}`;
const OFFSET_KEY = 'bub-plattenjahr:druckversatz';

/** Öffnet ein Fenster mit der Druckdatei; false, wenn der Browser das Fenster blockiert. */
function openPrint(html: string): boolean {
  const win = window.open('', '_blank', 'width=900,height=1000');
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  return true;
}

/** Adresse dieser Seite ohne Hash, für die Kartenlinks. */
const pageBase = () => `${location.origin}${location.pathname}`;

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ohne Speicher gilt die Auswahl nur bis zum Neuladen */
  }
}

/** Korrekturen je Lied: Jahr, oder 0 = nicht mitspielen. */
type Fixes = Record<string, number>;

export function applyFixes(songs: DeckSong[], fixes: Fixes): DeckSong[] {
  return songs.map((song) => (song.u in fixes ? { ...song, y: fixes[song.u]! } : song)).filter((song) => song.y >= MIN_YEAR && song.y <= MAX_YEAR);
}

/** Verdächtige Jahre: Best-of- und Remaster-Alben tragen oft ein späteres Jahr als das Lied. */
const suspicious = (song: DeckSong) => /remaster|best of|greatest|hits|collection|anniversary|deluxe|live|version/i.test(song.t) || song.y === 0;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Zustimmung zum Hinweis „Plattenjahr mit Spotify“, je Gerät. */
const CONSENT_KEY = 'bub-plattenjahr:hinweis';
/** Fassung des Hinweises: Ändert sich der Wortlaut in der Sache, wird neu gefragt. */
export const CONSENT_VERSION = 1;

export const consentGiven = (): boolean => load<number>(CONSENT_KEY, 0) === CONSENT_VERSION;

/** Hinweis beim ersten Öffnen: Erst nach ausdrücklicher Zustimmung erscheint die Einrichtung mit Spotify. */
function SpotifyNotice({ onAgree }: { onAgree: () => void }) {
  return (
    <KnsSection title="Bevor es mit Plattenjahr losgeht">
      <KnsBanner tone="info" title="Plattenjahr mit Spotify">
        <p>
          Das Spiel „Plattenjahr“ kann Musik über dein eigenes Spotify-Konto abspielen. Das geschieht nur, wenn du es selbst einrichtest und dich bei
          Spotify anmeldest. Dein Browser lädt dann ein Abspielprogramm von Spotify und tauscht sich direkt mit Spotify aus. Spotify erfährt dabei wie
          bei jeder Nutzung deine IP-Adresse, dein Konto und welche Stücke gespielt werden. Brett &amp; Blatt bekommt davon nichts und speichert nichts
          auf dem Server. Die Anmeldung liegt nur auf deinem Gerät. Du entfernst sie mit „Abmelden“ im Spiel oder indem du die Daten der Seite im
          Browser löschst. Für die Verarbeitung bei Spotify gilt die Datenschutzerklärung von Spotify (Spotify AB, Stockholm).
        </p>
      </KnsBanner>
      <KnsBanner tone="warning" title="Auf eigenes Risiko">
        <p>
          Ein Quiz-Spiel ist von den Nutzungsbedingungen von Spotify nicht abgedeckt. Spotify kann dein Konto deshalb einschränken oder sperren. Dieses
          Risiko trägst du selbst.
        </p>
      </KnsBanner>
      <KnsActionRow label="Ich habe den Hinweis gelesen und stimme zu" hint="Erst danach geht es weiter." action="Zustimmen" variant="primary" onAction={onAgree} />
    </KnsSection>
  );
}

/** Zustimmung dieses Geräts; solange sie fehlt, steht `notice` an der Stelle von Einrichtung oder Spielfeld. */
export function useSpotifyConsent(): { agreed: boolean; notice: ReactElement } {
  const [agreed, setAgreed] = useState(consentGiven);
  const notice = (
    <SpotifyNotice
      onAgree={() => {
        store(CONSENT_KEY, CONSENT_VERSION);
        setAgreed(true);
      }}
    />
  );
  return { agreed, notice };
}

export function RecordYearSetup(props: { options: Record<string, string>; setOption: (id: string, value: string) => void }) {
  const consent = useSpotifyConsent();
  return consent.agreed ? <RecordYearSpotifySetup {...props} /> : consent.notice;
}

function RecordYearSpotifySetup({ options, setOption }: { options: Record<string, string>; setOption: (id: string, value: string) => void }) {
  const [clientInput, setClientInput] = useState(storedClientId);
  const [client, setClient] = useState(storedClientId);
  const [loggedIn, setLoggedIn] = useState(hasToken);
  const [lists, setLists] = useState<SpotifyPlaylist[] | null>(null);
  const [chosen, setChosen] = useState(() => load<string>(LAST_KEY, ''));
  const [songs, setSongs] = useState<DeckSong[] | null>(() => (chosen ? load<DeckSong[] | null>(songsKey(chosen), null) : null));
  const [fixes, setFixes] = useState<Fixes>(() => (chosen ? load<Fixes>(fixesKey(chosen), {}) : {}));
  const [review, setReview] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [offset, setOffset] = useState<PrintOffset>(() => {
    const stored = load<Partial<PrintOffset>>(OFFSET_KEY, {});
    return { x: clampOffset(Number(stored.x ?? 0)), y: clampOffset(Number(stored.y ?? 0)) };
  });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [found, setFound] = useState<PlaybackDevice[] | null>(null);
  const [device, setDevice] = useState(chosenDevice);

  // Reihenfolge der Jahre: eigene Korrektur vor recherchiertem Jahr (Edition 1) vor Albumjahr von Spotify.
  const dated = useMemo(() => (songs ? withEditionYears(songs) : null), [songs]);
  const deck = useMemo(() => (dated ? applyFixes(dated, fixes) : null), [dated, fixes]);
  const researched = useMemo(() => songs?.filter((song) => editionYear(song.u) !== null).length ?? 0, [songs]);
  const current = parseDeck(options.deck);
  const usingPlaylist = current !== DEMO_DECK;

  // Gewählte Playlist in die verborgene Option schreiben (auch nach dem Neuladen der Seite).
  useEffect(() => {
    if (deck && deck.length >= 2) setOption('deck', serializeDeck(deck));
    else setOption('deck', 'probe');
    // setOption ändert sich mit jedem Entwurf; nur das Deck zählt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck]);

  useEffect(() => {
    if (!loggedIn || lists) return;
    setBusy('Playlists laden …');
    playlists()
      .then(setLists, (e: unknown) => {
        setError(message(e));
        if (/angemeldet|abgelaufen/i.test(message(e))) setLoggedIn(false);
      })
      .finally(() => setBusy(''));
  }, [loggedIn, lists]);

  const run = async (label: string, task: () => Promise<void>) => {
    setBusy(label);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  };

  const loadSongs = (id: string) =>
    run('Lieder laden …', async () => {
      const loaded = await playlistSongs(id);
      store(songsKey(id), loaded);
      store(LAST_KEY, id);
      setChosen(id);
      setSongs(loaded);
      setFixes(load<Fixes>(fixesKey(id), {}));
    });

  const searchDevices = () =>
    run('Spotify-Geräte suchen …', async () => {
      const list = await devices();
      setFound(list);
      // Name und Typ des gespeicherten Geräts auffrischen, falls Spotify sie geändert hat.
      const fresh = device && list.find((d) => d.id === device.id);
      if (fresh) {
        saveDevice(fresh);
        setDevice(fresh);
      }
    });

  const chooseDevice = (id: string) => {
    const next = id ? ((found ?? []).find((d) => d.id === id) ?? (device?.id === id ? device : null)) : null;
    saveDevice(next);
    setDevice(next);
  };

  const changeOffset = (axis: keyof PrintOffset, value: string) => {
    const next = { ...offset, [axis]: clampOffset(Number(value.replace(',', '.'))) };
    setOffset(next);
    store(OFFSET_KEY, next);
  };
  const print = (html: string) => {
    if (!openPrint(html)) setError('Das Druckfenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.');
  };

  const fix = (uri: string, year: number) => {
    const next = { ...fixes, [uri]: year };
    setFixes(next);
    store(fixesKey(chosen), next);
  };

  const exportFixes = () => {
    const blob = new Blob([JSON.stringify({ playlist: chosen, fixes }, null, 1)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `plattenjahr-${chosen}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const importFixes = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    input.onchange = () =>
      void input.files?.[0]?.text().then((text) => {
        try {
          const data = JSON.parse(text) as { fixes?: Fixes };
          const clean = Object.fromEntries(Object.entries(data.fixes ?? {}).filter(([uri, year]) => /^spotify:track:/.test(uri) && Number.isInteger(year)));
          const next = { ...fixes, ...clean };
          setFixes(next);
          store(fixesKey(chosen), next);
        } catch {
          setError('Die Datei enthält keine Korrekturen.');
        }
      });
    input.click();
  };

  return (
    <KnsSection title="💿 Musik von Spotify" hint="Nur für dieses Gerät. Die Musik kommt aus deinem Spotify-Premium-Konto.">
      {error && <KnsBanner tone="warning">{error}</KnsBanner>}
      {busy && <KnsInfoRow label={busy} value="⏳" />}
      <KnsInfoRow label="Lieder" value={usingPlaylist ? `${current.length} aus deiner Playlist` : `Probedeck (${DEMO_DECK.length}, ohne Musik)`} />

      {researched > 0 && <KnsInfoRow label="Recherchierte Jahre (Edition 1)" value={`${researched} Lieder`} />}

      {!client && (
        <>
          <KnsBanner tone="info" title="Eigene Spotify-App anlegen">
            <ol className="ry-steps">
              <li>Im Spotify-Entwicklerbereich (developer.spotify.com, „Dashboard“) eine App anlegen.</li>
              <li>
                Als Redirect URI genau <code>{redirectUri()}</code> eintragen.
              </li>
              <li>Bei „APIs used“ Web API und Web Playback SDK ankreuzen.</li>
              <li>Unter „User Management“ die Spotify-Konten eintragen, die spielen dürfen (höchstens 5, jeweils mit Premium).</li>
              <li>Die Client ID der App hier eintragen.</li>
            </ol>
          </KnsBanner>
          <KnsTextRow label="Client ID" value={clientInput} onChange={setClientInput} placeholder="32 Zeichen, 0–9 und a–f" maxLength={32} autoComplete="off" />
          <KnsActionRow
            label="Client ID speichern"
            action="Speichern"
            variant="primary"
            disabled={!isClientId(clientInput)}
            onAction={() => {
              saveClientId(clientInput.trim());
              setClient(clientInput.trim());
            }}
          />
        </>
      )}

      {client && !loggedIn && (
        <>
          <KnsActionRow label="Bei Spotify anmelden" hint="Öffnet ein eigenes Fenster." action="Anmelden" variant="primary" disabled={Boolean(busy)} onAction={() => void run('Anmelden …', async () => { await openLogin(); setLists(null); setLoggedIn(true); })} />
          <KnsActionRow label="Andere Client ID" action="Ändern" onAction={() => { saveClientId(''); setClient(''); }} />
        </>
      )}

      {client && loggedIn && (
        <>
          {lists && lists.length > 0 && (
            <KnsChoiceRow
              label="Playlist"
              mode="dialog"
              search="Playlist suchen"
              value={chosen && lists.some((l) => l.id === chosen) ? chosen : ''}
              choices={[{ value: '', label: '– bitte wählen –' }, ...lists.map((l) => ({ value: l.id, label: l.total === null ? l.name : `${l.name} (${l.total})` }))]}
              onChange={(id) => {
                if (!id) return;
                const cached = load<DeckSong[] | null>(songsKey(id), null);
                if (cached) {
                  store(LAST_KEY, id);
                  setChosen(id);
                  setSongs(cached);
                  setFixes(load<Fixes>(fixesKey(id), {}));
                } else void loadSongs(id);
              }}
            />
          )}
          {lists && lists.length === 0 && <KnsInfoRow label="Keine Playlists gefunden" value="–" />}
          {chosen && <KnsActionRow label="Lieder neu laden" hint="Nach Änderungen an der Playlist bei Spotify." action="↻" disabled={Boolean(busy)} onAction={() => void loadSongs(chosen)} />}
          {songs && <KnsActionRow label="Jahre prüfen" hint="Zeigt alle Titel – am besten vor dem Spieleabend." action={review ? 'Zuklappen' : 'Öffnen'} onAction={() => setReview(!review)} />}
          <KnsChoiceRow
            label="Wiedergabe"
            hint={device ? 'Spotify spielt auf diesem Gerät; die Lautstärke regelst du dort.' : 'Dieser Browser spielt nur am PC (Chrome, Edge, Firefox), nicht im Handy-Browser.'}
            mode="dialog"
            value={device?.id ?? ''}
            choices={deviceChoices(found ?? [], device)}
            onChange={chooseDevice}
          />
          <KnsActionRow label="Spotify-Geräte suchen" hint="Spotify auf Lautsprecher, Fernseher oder Handy einmal öffnen, dann erscheint es hier." action="Suchen" disabled={Boolean(busy)} onAction={() => void searchDevices()} />
          {found && found.length === 0 && <KnsInfoRow label="Kein Spotify-Gerät gefunden" value="–" />}
          {showsTitle(device) && (
            <KnsBanner tone="warning" title="Handy umgedreht hinlegen">
              Die Spotify-App zeigt Titel und Cover des Lieds an.
            </KnsBanner>
          )}
          {deck && deck.length > 0 && (
            <KnsActionRow
              label="Karten drucken"
              hint={`Liedkarten mit QR-Code für den beidseitigen Druck: ${deck.length} Karten auf ${Math.ceil(deck.length / PER_SHEET)} Bögen, bei jedem Druck neu gemischt.`}
              action={printing ? 'Zuklappen' : 'Öffnen'}
              onAction={() => setPrinting(!printing)}
            />
          )}
          {printing && deck && (
            <div className="ry-print">
              <p className="ry-review-hint">
                Beidseitig drucken, Wenden über die lange Kante, Größe 100 % (nicht „an Seite anpassen“). Zuerst die Probeseite: Liegen die Kreuze gegen das Licht nicht übereinander, den Versatz der Rückseite eintragen (−{MAX_OFFSET_MM} bis {MAX_OFFSET_MM} mm). Gespielt wird mit dem Scanner unter <code>#/plattenjahr/scanner</code>.
              </p>
              <div className="ry-print-offset">
                <label>
                  Rückseite nach rechts (mm)
                  <input type="number" inputMode="decimal" step={0.5} min={-MAX_OFFSET_MM} max={MAX_OFFSET_MM} value={offset.x} onChange={(event) => changeOffset('x', event.target.value)} />
                </label>
                <label>
                  Rückseite nach unten (mm)
                  <input type="number" inputMode="decimal" step={0.5} min={-MAX_OFFSET_MM} max={MAX_OFFSET_MM} value={offset.y} onChange={(event) => changeOffset('y', event.target.value)} />
                </label>
              </div>
              <div className="ry-review-tools">
                <KnsButton onClick={() => print(testSheetHtml(offset))}>Probeseite drucken</KnsButton>
                <KnsButton onClick={() => print(rulesAndTokensHtml(pageBase()))}>Anleitung und Marken</KnsButton>
                <KnsButton variant="primary" onClick={() => print(cardsHtml(deck, pageBase(), offset))}>
                  {deck.length} Karten drucken
                </KnsButton>
              </div>
            </div>
          )}
          <KnsActionRow label="Ohne Playlist spielen" action="Probedeck" disabled={!songs} onAction={() => { store(LAST_KEY, ''); setChosen(''); setSongs(null); setFixes({}); }} />
          <KnsActionRow label="Von Spotify abmelden" action="Abmelden" variant="danger" onAction={() => void run('Abmelden …', async () => { await logout(); setLoggedIn(false); setLists(null); })} />
        </>
      )}

      {review && songs && dated && (
        <div className="ry-review">
          <p className="ry-review-hint">
            Für Lieder aus Edition 1 gilt das recherchierte Jahr, sonst nennt Spotify das Jahr des Albums. Bei Best-of- und Remaster-Alben stimmt das oft nicht – hier korrigieren. 0 heißt: nicht mitspielen. {deck?.length ?? 0} von {songs.length} Liedern spielen mit.
          </p>
          <div className="ry-review-tools">
            <KnsButton onClick={exportFixes}>Korrekturen sichern</KnsButton>
            <KnsButton onClick={importFixes}>Korrekturen laden</KnsButton>
          </div>
          <ul className="ry-review-list">
            {dated.map((song) => {
              const year = song.u in fixes ? fixes[song.u]! : song.y;
              return (
                <li key={song.u} className="ry-review-row" data-warn={(editionYear(song.u) === null && suspicious(song)) || undefined} data-off={year === 0 || undefined}>
                  <span className="ry-review-song">
                    <strong>{song.t}</strong> · {song.a}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    className="ry-review-year"
                    aria-label={`Jahr von ${song.t}`}
                    min={0}
                    max={MAX_YEAR}
                    value={year}
                    onChange={(event) => fix(song.u, Math.max(0, Math.min(MAX_YEAR, Math.floor(Number(event.target.value) || 0))))}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </KnsSection>
  );
}
