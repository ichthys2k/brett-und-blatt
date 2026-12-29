/*
 * Klassenchat in Klötzchenland (Vorhaben #1865): ein gemeinsamer Verlauf für alle im geschlossenen Raum, geschrieben nur
 * aus festen Textbausteinen und Symbolen. Kein Freitext, keine Direktnachrichten, keine Sprache. Das Fenster verdeckt die
 * Spielansicht nicht (einklappbar, klein am Rand) und ist mit Finger, Maus und Controller bedienbar (große Ziele,
 * natürliche Fokusreihenfolge: Kopf, Verlauf, Symbole, Gruppen, Bausteine).
 */
import type { CSSProperties } from 'react';
import { CHAT_GROUPS, CHAT_MIN_INTERVAL_MS, CHAT_SYMBOLS, CHAT_TEXT_MAX, CHAT_TEXT_REFUSAL_MESSAGES, checkChatText, chatBlockText, chatBlocksOfGroup, chatSymbolLabel, type ChatGroup, type ClassChatEntry } from '@brett-und-blatt/online';
import { Icon } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { chatSymbolIcon } from '../chatSymbole';
import './klassenchat.css';

export interface KlassenChatProps {
  /** Name des Fensters; außerhalb einer Klasse ein anderer. */
  title?: string;
  /** Lage des geschlossenen Knopfs, wenn die Welt ihn neben ihr HUD setzt (sonst gilt das Stylesheet). */
  buttonStyle?: CSSProperties;
  entries: readonly ClassChatEntry[];
  /** Eigene Mitgliedsnummer (eigene Nachrichten werden hervorgehoben). */
  own: string | null;
  /** Ist die eigene Person die Raumleitung (Lehrkraft)? Sie darf auch bei „Ruhe bitte“ schreiben. */
  isHost: boolean;
  /** „Ruhe bitte“ der Leitung: nur die Leitung schreibt. */
  quiet: boolean;
  /** Für mich ausgeblendete Personen: ihre Nachrichten stehen nicht im Verlauf. */
  hidden: ReadonlySet<string>;
  onSend: (id: string, sym?: string) => void;
  /** Freitext erlaubt (Klassenstadt mit Schalter `klassenstadt-freitext`): zeigt das Eingabefeld; ohne bleibt es bei den Bausteinen. */
  freitext?: boolean;
  onSendText?: (text: string) => void;
}

function timeOf(at: number): string {
  return new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

/** Eine Zeile des Verlaufs: Name, Symbol, Baustein, Uhrzeit. Unbekannte Kennungen (neuere Version) entfallen. */
function ChatLine({ entry, own }: { entry: ClassChatEntry; own: boolean }) {
  const text = entry.txt ?? chatBlockText(entry.id);
  if (text === null) return null;
  const icon = chatSymbolIcon(entry.sym);
  const symLabel = chatSymbolLabel(entry.sym);
  return (
    <li className={own ? 'kzl-chat-zeile kzl-chat-eigen' : 'kzl-chat-zeile'} data-kzl-chat-zeile="">
      <span className="kzl-chat-name">{own ? 'Du' : entry.name}</span>
      <span className="kzl-chat-text">
        {icon && <Icon name={icon} size={18} label={symLabel ?? undefined} className="kzl-chat-symbol" />} {text}
      </span>
      <time className="kzl-chat-zeit" dateTime={new Date(entry.at).toISOString()}>
        {timeOf(entry.at)}
      </time>
    </li>
  );
}

export function KlassenChat({ entries, own, isHost, quiet, hidden, onSend, freitext = false, onSendText, buttonStyle, title = 'Klassenchat' }: KlassenChatProps) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<ChatGroup>(CHAT_GROUPS[0].id);
  const [sym, setSym] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [draft, setDraft] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const logRef = useRef<HTMLOListElement>(null);
  const visible = entries.filter((e) => !hidden.has(e.from));
  const blocked = quiet && !isHost;

  // Beim Öffnen und bei neuen Nachrichten ans Ende des Verlaufs.
  useEffect(() => {
    const el = logRef.current;
    if (open && el) el.scrollTop = el.scrollHeight;
  }, [open, visible.length]);

  useEffect(() => {
    if (!waiting) return undefined;
    const t = window.setTimeout(() => setWaiting(false), CHAT_MIN_INTERVAL_MS);
    return () => window.clearTimeout(t);
  }, [waiting]);

  if (!open) {
    return (
      <button type="button" className="kzl-btn kzl-chat-auf" data-action="klassenchat-auf" style={buttonStyle} aria-expanded={false} onClick={() => setOpen(true)}>
        {title}
      </button>
    );
  }

  const send = (id: string) => {
    if (blocked || waiting) return;
    onSend(id, sym ?? undefined);
    setSym(null);
    setWaiting(true);
  };

  const sendText = () => {
    if (blocked || waiting || !onSendText) return;
    const checked = checkChatText(draft);
    if (!checked.ok) return setRefusal(CHAT_TEXT_REFUSAL_MESSAGES[checked.reason]);
    onSendText(checked.text);
    setDraft('');
    setRefusal(null);
    setWaiting(true);
  };

  return (
    <section className="kzl-chat" role="region" aria-label={title} data-kzl-chat="">
      <header className="kzl-chat-kopf">
        <h2 className="kzl-chat-titel">{title}</h2>
        <button type="button" className="kzl-btn kzl-chat-knopf" data-action="klassenchat-zu" aria-expanded onClick={() => setOpen(false)}>
          Einklappen
        </button>
      </header>
      <ol ref={logRef} className="kzl-chat-verlauf" role="log" aria-live="polite" aria-label="Verlauf" tabIndex={0}>
        {visible.length === 0 && <li className="kzl-chat-leer">Noch nichts gesagt. Wähle unten einen Satz.</li>}
        {visible.map((e, i) => (
          <ChatLine key={`${e.at}-${e.from}-${i}`} entry={e} own={e.from === own} />
        ))}
      </ol>
      {blocked ? (
        <p role="status" className="kzl-chat-ruhe" data-kzl-chat-ruhe="">
          Ruhe bitte: Gerade schreibt nur die Lehrkraft.
        </p>
      ) : (
        <>
          {freitext && onSendText && (
            <form
              className="kzl-chat-eingabe"
              onSubmit={(event) => {
                event.preventDefault();
                sendText();
              }}
            >
              <input
                type="text"
                className="kzl-chat-feld"
                data-action="klassenchat-text"
                aria-label="Nachricht schreiben"
                maxLength={CHAT_TEXT_MAX}
                autoComplete="off"
                value={draft}
                disabled={waiting}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setRefusal(null);
                }}
              />
              <button type="submit" className="kzl-btn kzl-chat-knopf" data-action="klassenchat-text-senden" disabled={waiting || draft.trim() === ''}>
                Senden
              </button>
              {refusal && (
                <p role="alert" className="kzl-chat-ruhe" data-kzl-chat-abgewiesen="">
                  {refusal}
                </p>
              )}
              <p className="kzl-chat-hinweis">Das sehen alle in deiner Klasse, auch die Lehrkraft. Bleib freundlich. Wer stört, kann gemeldet werden.</p>
            </form>
          )}
          <div className="kzl-chat-symbole" role="group" aria-label="Symbol dazu (freiwillig)">
            {CHAT_SYMBOLS.map((s) => {
              const icon = chatSymbolIcon(s.id);
              return icon ? (
                <button key={s.id} type="button" className="kzl-btn kzl-chat-knopf kzl-chat-symbolknopf" data-action={`klassenchat-symbol-${s.id}`} aria-pressed={sym === s.id} aria-label={s.label} onClick={() => setSym(sym === s.id ? null : s.id)}>
                  <Icon name={icon} size={22} />
                </button>
              ) : null;
            })}
          </div>
          <div className="kzl-chat-gruppen" role="group" aria-label="Gruppen">
            {CHAT_GROUPS.map((g) => (
              <button key={g.id} type="button" className="kzl-btn kzl-chat-knopf" data-action={`klassenchat-gruppe-${g.id}`} aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>
                {g.label}
              </button>
            ))}
          </div>
          <div className="kzl-chat-bausteine" role="group" aria-label="Sätze">
            {chatBlocksOfGroup(group).map((b) => (
              <button key={b.id} type="button" className="kzl-btn kzl-chat-knopf" data-action={`klassenchat-satz-${b.id}`} disabled={waiting} onClick={() => send(b.id)}>
                {b.text}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
