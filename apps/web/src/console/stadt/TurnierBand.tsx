import { READY_WINDOW_MS } from '@brett-und-blatt/online';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../../i18n';
import { notifyTurn } from '../../lib/notifications';
import { navigate, paths } from '../../lib/router';
import { stadtFensterAnkunft } from '../../lib/stadtOrte';
import { storage, type KnownTournament } from '../../lib/storage';
import { isOfflineCode } from '../../lib/offlineTournament';
import { useTournament } from '../../lib/tournament';
import { GUEST } from '../../lib/useTournamentPage';
import { MyMatches, RoundStart, Standings } from '../tournament/TournamentDisplay';

/*
 * Turnier-Band in der Stadt (Refs #2161): Wer an einem Turnier teilnimmt, das dieses Gerät kennt, sieht in Mutschelbach
 * immer einen Streifen mit Stand und nächster Partie. Ist die Partie bereit, öffnet sich eine Karte mit Zähler und
 * führt direkt in den Raum; nach der Partie bringt der gemeinsame Rückweg wieder in die Stadt. Alles Inhaltliche kommt
 * von den Bausteinen der Turnierseite, die als Ausweg unverändert bleibt. Nur Namen und der Stand des Turniers, keine
 * neue Rangliste (`docs/jugendschutz.md`).
 */

/** Sekunden, bis die Stadt von selbst in die bereite Partie wechselt. */
export const EINTRITT_SEKUNDEN = 8;

/** Laufende oder offene Turniere dieses Geräts (nicht beendet, nicht archiviert, nicht vor Ort), höchstens zwei. */
export function aktiveTurniere(bekannt: readonly KnownTournament[]): KnownTournament[] {
  return bekannt.filter((k) => !k.archived && !isOfflineCode(k.code) && k.phase !== 'finished').slice(0, 2);
}

/**
 * Im Vollbild zeigt der Browser nur das vollbildende Element (die Bühne der Welt); alles daneben, auch Band und Fenster,
 * bliebe unsichtbar. Darum hängt sich der Inhalt dann an dieses Element.
 */
function useVollbildHost(): Element | null {
  const [host, setHost] = useState<Element | null>(vollbildHost);
  useEffect(() => {
    const update = () => setHost(vollbildHost());
    document.addEventListener('fullscreenchange', update);
    update();
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  return host;
}

/** Das vollbildende Element, falls es nur ein Teil der Seite ist; geht die ganze Seite ins Vollbild, ist nichts zu tun. */
function vollbildHost(): Element | null {
  if (typeof document === 'undefined') return null;
  const el = document.fullscreenElement;
  return el && el !== document.documentElement && el !== document.body ? el : null;
}

/** Vor dem Sprung in den Spielraum: Vollbild beenden, der Raum ist eine gewöhnliche Seite. */
function vollbildBeenden(): void {
  if (typeof document !== 'undefined' && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
}

function ImVollbild({ children }: { children: ReactNode }) {
  const host = useVollbildHost();
  return host ? createPortal(children, host) : <>{children}</>;
}

export function TurnierBand({ onWeg }: { onWeg: (ankunft: string) => void }) {
  const liste = useMemo(() => aktiveTurniere(storage.loadTournaments()), []);
  return (
    <ImVollbild>
      {liste.map((k, i) => (
        <Band key={k.code} code={k.code} reihe={i} onWeg={onWeg} />
      ))}
    </ImVollbild>
  );
}

function Band({ code, reihe, onWeg }: { code: string; reihe: number; onWeg: (ankunft: string) => void }) {
  const profile = useMemo(() => storage.loadProfile(), []);
  const [state, send] = useTournament(code, profile ?? GUEST);
  const view = state.view;
  const [offen, setOffen] = useState(false);
  const [eintritt, setEintritt] = useState<{ raum: string; sekunden: number } | null>(null);
  const bekannt = useRef<Set<string> | null>(null);
  const gemeldet = useRef(new Set<string>());

  const ich = view?.you ?? null;
  const meine = useMemo(() => (view && ich ? view.matches.filter((m) => m.slots.some((s) => s.player === ich)) : []), [view, ich]);
  const bereit = useMemo(
    () =>
      !view || !ich
        ? null
        : meine.find((m) => {
            if (m.status !== 'open') return false;
            const seite = m.slots.findIndex((s) => s.player === ich);
            const at = m.readyAt[1 - seite];
            return at !== null && at !== undefined && view.serverNow - at < READY_WINDOW_MS && !(m.readyAt[seite] && view.serverNow - m.readyAt[seite]! < READY_WINDOW_MS);
          }) ?? null,
    [view, ich, meine],
  );

  // Der Gegner ist bereit: Karte öffnen und, falls die Seite im Hintergrund liegt, Bescheid geben.
  useEffect(() => {
    if (!view || !bereit) return;
    const seite = bereit.slots.findIndex((s) => s.player === ich);
    const key = `${bereit.id}/${bereit.readyAt[1 - seite]}`;
    if (gemeldet.current.has(key)) return;
    gemeldet.current.add(key);
    setOffen(true);
    const gegner = view.players.find((p) => p.id === bereit.slots[1 - seite]!.player);
    notifyTurn(view.settings.name, t('tournament.notifyReady', { name: gegner?.name ?? '' }));
  }, [view, bereit, ich]);

  // Eine Partie von mir geht los (nur der Wechsel, nicht der Stand beim Betreten): Zähler, dann in den Raum.
  useEffect(() => {
    if (!view || !ich) return;
    const laufend = meine.filter((m) => m.status === 'running' && m.roomCode);
    const vorher = bekannt.current;
    bekannt.current = new Set(laufend.map((m) => m.roomCode!));
    const neu = vorher && laufend.find((m) => !vorher.has(m.roomCode!));
    if (neu) {
      setOffen(true);
      setEintritt({ raum: neu.roomCode!, sekunden: EINTRITT_SEKUNDEN });
      notifyTurn(view.settings.name, 'Deine Turnierpartie beginnt.');
    }
  }, [view, ich, meine]);

  // Taste T öffnet das Fenster, auch bei eingefangener Maus (der Zeiger wird dafür freigegeben).
  useEffect(() => {
    if (reihe !== 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyT' || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (document.pointerLockElement) document.exitPointerLock();
      setOffen((o) => !o);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reihe]);
  // Wird das Fenster automatisch geöffnet, den Zeiger freigeben, sonst ist es nicht bedienbar.
  useEffect(() => {
    if (offen && document.pointerLockElement) document.exitPointerLock();
  }, [offen]);

  const hinein = (raum: string) => {
    vollbildBeenden();
    onWeg(stadtFensterAnkunft('turniertafel'));
    navigate(paths.room(raum));
  };
  useEffect(() => {
    if (!eintritt) return;
    if (eintritt.sekunden <= 0) return hinein(eintritt.raum);
    const timer = window.setTimeout(() => setEintritt({ ...eintritt, sekunden: eintritt.sekunden - 1 }), 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eintritt]);

  if (!view || !ich || view.phase === 'finished') return null;

  const reihenfolge = [...view.table].sort((a, b) => b.points - a.points);
  const platz = reihenfolge.findIndex((r) => r.player === ich);
  const stand = platz >= 0 ? `Platz ${platz + 1} von ${reihenfolge.length}` : '';
  const laeuft = meine.find((m) => m.status === 'running' && m.roomCode);
  const anruf = laeuft ?? bereit;
  const text = laeuft ? 'Deine Partie läuft: jetzt hinein' : bereit ? 'Dein Gegner ist bereit' : meine.some((m) => m.status === 'open') ? 'Deine nächste Partie wartet' : 'Warten auf die nächste Runde';

  return (
    <>
      <button
        type="button"
        data-testid="turnier-band"
        data-anruf={anruf ? 'ja' : 'nein'}
        onClick={() => setOffen(true)}
        style={{
          position: 'fixed',
          left: '50%',
          transform: 'translateX(-50%)',
          bottom: `${4.5 + reihe * 3.2}rem`,
          zIndex: 40,
          padding: '0.5rem 1rem',
          borderRadius: '999px',
          border: anruf ? '3px solid #ffd54a' : '1px solid rgba(255,255,255,0.4)',
          background: anruf ? '#b3261e' : 'rgba(30,30,40,0.88)',
          color: '#fff',
          font: 'inherit',
          cursor: 'pointer',
          boxShadow: '0 2px 10px rgba(0,0,0,0.4)',
        }}
      >
        🏆 {view.settings.name}
        {stand ? ` · ${stand}` : ''} · {text} (T)
      </button>
      {offen && (
        <KnsDialog
          title={`🏆 ${view.settings.name}`}
          size="l"
          onClose={() => {
            setOffen(false);
            setEintritt(null);
          }}
          data-stadt-fenster="turnierband"
        >
          <div
            onClickCapture={(e) => {
              // Der Link „Zur Partie“ der Turnierseite: erst die Stadt verlassen, dann folgt der Link.
              if ((e.target as HTMLElement).closest('a[href*="#/raum/"]')) {
                vollbildBeenden();
                onWeg(stadtFensterAnkunft('turniertafel'));
              }
            }}
          >
            {eintritt && (
              <div data-testid="turnier-eintritt" style={{ background: '#b3261e', color: '#fff', padding: '1rem', borderRadius: '0.75rem', marginBottom: '1rem', textAlign: 'center' }}>
                <strong style={{ fontSize: '1.4rem' }}>🎮 Deine Partie beginnt! In {eintritt.sekunden} s geht es los.</strong>
                <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                  <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => hinein(eintritt.raum)}>
                    Sofort hinein
                  </KnsButton>
                  <KnsButton onClick={() => setEintritt(null)}>Noch warten</KnsButton>
                </div>
              </div>
            )}
            <RoundStart view={view} send={send} />
            <MyMatches view={view} send={send} />
            <Standings view={view} />
          </div>
        </KnsDialog>
      )}
    </>
  );
}
