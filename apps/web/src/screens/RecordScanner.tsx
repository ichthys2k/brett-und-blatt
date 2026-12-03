import { KnsButton } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { trackFromQr } from '../../../../packages/games/record-year/src/card-link';
import { chosenDevice, deviceLabel, saveDevice, showsTitle, type PlaybackDevice } from '../../../../packages/games/record-year/src/ui/devices';
import { devices, hasToken, pause, play, resume, storedClientId } from '../../../../packages/games/record-year/src/ui/spotify';
import { paths } from '../lib/router';
import { scanSupported, startScan, type Scan } from '../lib/qrScan';
import './recordScanner.css';

/*
 * Plattenjahr-Scanner (#1112, D2): spielt gedruckte Karten ab. Die Kamera liest den QR-Code, Spotify spielt
 * das Lied an einer zufälligen Stelle – auf dem gewählten Spotify-Gerät (Connect, D1) oder im Browser. Titel,
 * Interpret und Cover zeigt die Seite nie; aufgedeckt wird die Rückseite der echten Karte.
 */

type Phase = 'scan' | 'ready' | 'loading' | 'playing' | 'paused' | 'error';

const randomOffset = () => 30_000 + Math.floor(Math.random() * 30_000);
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function RecordScanner({ track }: { track: string | null }) {
  const connected = Boolean(storedClientId()) && hasToken();
  const [device, setDevice] = useState<PlaybackDevice | null>(chosenDevice);
  const [choosing, setChoosing] = useState(false);
  // Über einen Kartenlink geöffnet: das Lied steht schon fest, abgespielt wird auf Antippen.
  const [uri, setUri] = useState<string | null>(track ? `spotify:track:${track}` : null);
  const [phase, setPhase] = useState<Phase>(track ? 'ready' : 'scan');
  const [note, setNote] = useState('');
  const video = useRef<HTMLVideoElement>(null);

  const start = (song: string) => {
    setPhase('loading');
    setNote('');
    play(song, randomOffset()).then(
      () => setPhase('playing'),
      (error: unknown) => {
        setPhase('error');
        setNote(message(error));
      },
    );
  };

  // Kamera nur in der Phase „scan“: beim ersten passenden Code anhalten und das Lied starten.
  useEffect(() => {
    if (!connected || choosing || phase !== 'scan' || !video.current) return;
    let scan: Scan | null = null;
    let cancelled = false;
    void startScan(
      video.current,
      (found) => {
        if (cancelled) return;
        setUri(found);
        start(found);
      },
      (text) => setNote(text),
      trackFromQr,
    ).then((running) => {
      if (cancelled) running.stop();
      else scan = running;
    });
    return () => {
      cancelled = true;
      scan?.stop();
    };
    // start ändert sich mit jedem Zeichnen, die Kamera soll davon nicht neu starten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, choosing, phase]);

  // Beim Verlassen der Seite verstummt die Musik.
  useEffect(() => () => void pause().catch(() => undefined), []);

  const next = () => {
    void pause().catch(() => undefined);
    setUri(null);
    setNote('');
    setPhase('scan');
    if (location.hash.startsWith('#/plattenjahr/k/')) history.replaceState(null, '', '#/plattenjahr/scanner');
  };
  const toggle = () => {
    if (phase === 'playing') void pause().then(() => setPhase('paused'), (e: unknown) => setNote(message(e)));
    else if (phase === 'paused') void resume().then(() => setPhase('playing'), (e: unknown) => setNote(message(e)));
  };

  if (!connected) {
    return (
      <main className="pjs-page">
        <h1 className="pjs-title">💿 Plattenjahr</h1>
        <p className="pjs-text">Dieses Gerät ist noch nicht mit Spotify verbunden. Richte es einmal in Plattenjahr ein: „Lokale Partie einstellen“ → „Musik von Spotify“ → Client ID und Anmelden, dann unter „Wiedergabe“ ein Gerät wählen.</p>
        <a className="kns-button kns-button-primary" href={paths.setup('record-year')}>
          Zur Einrichtung
        </a>
      </main>
    );
  }

  if (choosing) return <DevicePicker current={device} onDone={(next) => { if (next !== undefined) { saveDevice(next); setDevice(next); } setChoosing(false); }} />;

  return (
    <main className="pjs-page">
      <h1 className="pjs-title">💿 Plattenjahr</h1>
      <p className="pjs-device">
        Musik auf: <strong>{device ? deviceLabel(device) : 'diesem Browser'}</strong>{' '}
        <button type="button" className="pjs-link" onClick={() => setChoosing(true)}>
          ändern
        </button>
      </p>
      {!device && <p className="pjs-hint">Im Handy-Browser spielt Spotify nicht selbst – dann bitte ein Spotify-Gerät wählen.</p>}
      {showsTitle(device) && <p className="pjs-hint">Die Spotify-App zeigt den Titel: Handy umgedreht hinlegen, sobald das Lied läuft.</p>}

      {phase === 'scan' && (
        <>
          {/* Ohne Ton, ohne Steuerung: nur das Kamerabild zum Zielen. */}
          <video ref={video} className="pjs-video" muted playsInline aria-label="Kamerabild" />
          <p className="pjs-text">Karte mit dem QR-Code vor die Kamera halten.</p>
          {!scanSupported() && <p className="pjs-hint">Dieser Browser kommt nicht an die Kamera.</p>}
        </>
      )}

      {phase !== 'scan' && (
        <div className="pjs-status" aria-live="polite">
          {phase === 'ready' && 'Karte erkannt'}
          {phase === 'loading' && 'Lied startet …'}
          {phase === 'playing' && '♪ Lied läuft'}
          {phase === 'paused' && 'Pause'}
          {phase === 'error' && 'Spotify hakt'}
        </div>
      )}
      {note && <p className="pjs-note">{note}</p>}

      {phase !== 'scan' && (
        <div className="pjs-buttons">
          {(phase === 'ready' || phase === 'error') && uri && (
            <KnsButton variant="primary" size="l" onClick={() => start(uri)}>
              ▶ Abspielen
            </KnsButton>
          )}
          {(phase === 'playing' || phase === 'paused') && (
            <>
              <KnsButton size="l" onClick={toggle} aria-label={phase === 'playing' ? 'Pause' : 'Weiter'}>
                {phase === 'playing' ? '⏸ Pause' : '▶ Weiter'}
              </KnsButton>
              <KnsButton size="l" onClick={() => uri && start(uri)} aria-label="Andere Stelle im Lied">
                ↻ Nochmal
              </KnsButton>
            </>
          )}
          <KnsButton variant={phase === 'playing' || phase === 'paused' ? 'primary' : 'secondary'} size="l" onClick={next}>
            Nächste Karte
          </KnsButton>
        </div>
      )}
    </main>
  );
}

/** Spotify-Gerät wählen; `undefined` heißt abbrechen, `null` „dieser Browser“. */
function DevicePicker({ current, onDone }: { current: PlaybackDevice | null; onDone(device: PlaybackDevice | null | undefined): void }) {
  const [found, setFound] = useState<PlaybackDevice[] | null>(null);
  const [note, setNote] = useState('');
  const search = () => {
    setNote('Spotify-Geräte suchen …');
    devices().then(
      (list) => {
        setFound(list);
        setNote(list.length === 0 ? 'Kein Gerät gefunden. Spotify auf Lautsprecher, Fernseher oder Handy einmal öffnen und neu suchen.' : '');
      },
      (error: unknown) => setNote(message(error)),
    );
  };
  useEffect(search, []);
  return (
    <main className="pjs-page">
      <h1 className="pjs-title">Wo soll die Musik laufen?</h1>
      {note && <p className="pjs-note">{note}</p>}
      <div className="pjs-choices">
        <KnsButton size="l" variant={current ? 'secondary' : 'primary'} onClick={() => onDone(null)}>
          Dieser Browser
        </KnsButton>
        {(found ?? []).map((d) => (
          <KnsButton key={d.id} size="l" variant={current?.id === d.id ? 'primary' : 'secondary'} onClick={() => onDone(d)}>
            {deviceLabel(d)}
          </KnsButton>
        ))}
      </div>
      <div className="pjs-buttons">
        <KnsButton onClick={search}>Neu suchen</KnsButton>
        <KnsButton variant="quiet" onClick={() => onDone(undefined)}>
          Zurück
        </KnsButton>
      </div>
    </main>
  );
}
