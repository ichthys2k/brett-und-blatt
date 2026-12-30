/*
 * „Vorleser prüfen“: ein Knopf über allem, dahinter die zuletzt vorgelesenen Sätze zum Antippen. Er hängt sich an das
 * oberste offene Fenster oder das Vollbild-Element, sonst läge er darunter und wäre nicht antippbar. Taste F2 öffnet ihn
 * (in 3D-Welten mit gefangener Maus).
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { GAME_SERVER } from '../lib/server';
import { markOf, markSpoken, openMarks, spokenLog, subscribeVoiceReview, syncMarks, unmarkSpoken, voiceReviewOn, voiceReviewVersion, type Spoken } from '../lib/voiceReview';
import './VoiceReview.css';

const REASONS = [
  ['aussprache', 'Falsch ausgesprochen'],
  ['sprache', 'Falsche Sprache'],
  ['unvollstaendig', 'Etwas fehlt oder ist zu viel'],
  ['stimme', 'Klingt schlecht'],
  ['sonstiges', 'Anderes'],
] as const;

const hostElement = (): Element => [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.fullscreenElement ?? document.body;

function useHost(): Element {
  const [host, setHost] = useState(hostElement);
  useEffect(() => {
    const update = () => setHost(hostElement());
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    document.addEventListener('fullscreenchange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('fullscreenchange', update);
    };
  }, []);
  return host;
}

function play(entry: Spoken): void {
  const queue = entry.files.map((file) => (entry.kind === 'vorleser' ? `${GAME_SERVER}/vorleser/${file}.mp3` : `${import.meta.env.BASE_URL}klaenge/${file}.mp3`));
  const next = () => {
    const src = queue.shift();
    if (!src) return;
    const audio = new Audio(src);
    audio.onended = next;
    void audio.play().catch(() => {});
  };
  next();
}

function Entry({ entry }: { entry: Spoken }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const mark = markOf(entry.id);
  return (
    <li className={mark ? 'bub-vp-entry bub-vp-marked' : 'bub-vp-entry'}>
      <div className="bub-vp-line">
        {entry.files.length > 0 && (
          <button type="button" className="bub-vp-button" aria-label="Noch einmal anhören" onClick={() => play(entry)}>
            ▶
          </button>
        )}
        <button type="button" className="bub-vp-text" aria-expanded={open} onClick={() => setOpen(!open)}>
          {entry.text}
          <small>
            {entry.kind === 'browser' ? 'Browserstimme, keine Aufnahme' : entry.kind === 'quest' ? 'Figur' : entry.kind === 'ansager' ? 'Ansager' : entry.files.length > 1 ? `Vorleser, ${entry.files.length} Bausteine` : 'Vorleser'}
            {mark ? ` · vorgemerkt${mark.pending ? ' (noch nicht gesendet)' : ''}` : ''}
          </small>
        </button>
      </div>
      {open && (
        <div className="bub-vp-reasons">
          <input className="bub-vp-note" value={note} placeholder="Notiz (freiwillig), z. B. welches Wort" maxLength={500} onChange={(e) => setNote(e.target.value)} />
          {REASONS.map(([reason, label]) => (
            <button
              key={reason}
              type="button"
              className="bub-vp-button"
              aria-pressed={mark?.reason === reason}
              onClick={() => {
                setOpen(false);
                void markSpoken(entry, reason, note);
              }}
            >
              {label}
            </button>
          ))}
          {mark && (
            <button
              type="button"
              className="bub-vp-button"
              onClick={() => {
                setOpen(false);
                void unmarkSpoken(entry.id);
              }}
            >
              Doch richtig
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function VoiceReview() {
  useSyncExternalStore(subscribeVoiceReview, voiceReviewVersion);
  const host = useHost();
  const [open, setOpen] = useState(false);
  const on = voiceReviewOn();
  useEffect(() => {
    if (!on) return;
    void syncMarks();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'F2') return;
      event.preventDefault();
      if (document.pointerLockElement) document.exitPointerLock();
      setOpen((value) => !value);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on]);
  if (!on) return null;
  const entries = spokenLog();
  const waiting = openMarks();
  return createPortal(
    // Klicks und Tasten bleiben hier: Das Fenster darunter soll nicht zugehen, das Spiel nicht mitlesen.
    <div className="bub-vp" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key !== 'F2' && e.stopPropagation()}>
      {open && (
        <section className="bub-vp-panel" aria-label="Vorleser prüfen">
          <header className="bub-vp-line">
            <strong>Zuletzt vorgelesen</strong>
            <button type="button" className="bub-vp-button" aria-label="Schließen" onClick={() => setOpen(false)}>
              ✕
            </button>
          </header>
          {waiting > 0 && (
            <button type="button" className="bub-vp-button" onClick={() => void syncMarks()}>
              {waiting} noch nicht gesendet – jetzt senden
            </button>
          )}
          {entries.length === 0 ? (
            <p>Noch nichts. Stell unter „Ton“ das Vorlesen an oder tippe im Spiel auf den Lautsprecher.</p>
          ) : (
            <ul className="bub-vp-list">
              {entries.map((entry) => (
                <Entry key={entry.id} entry={entry} />
              ))}
            </ul>
          )}
        </section>
      )}
      {!open && <button type="button" className="bub-vp-toggle" aria-label="Vorleser prüfen" title="Vorleser prüfen (F2)" onClick={() => setOpen(!open)}>
        🗣️✗
      </button>}
    </div>,
    host,
  );
}

export function mountVoiceReview(): void {
  const element = document.createElement('div');
  document.body.append(element);
  createRoot(element).render(<VoiceReview />);
}
