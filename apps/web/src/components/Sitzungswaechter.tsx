import { useCallback, useEffect, useState } from 'react';
import { GAME_SERVER } from '../lib/server';
import { askSession, formatRest, sessionParam } from '../lib/sitzung';
import './sitzung.css';

type Phase = { name: 'pruefe' } | { name: 'laeuft'; endAt: number } | { name: 'vorbei' | 'ungueltig' | 'offline' };

/**
 * Wacht über eine bezahlte Sitzung (`?sitzung=…`, siehe `lib/sitzung.ts`): zeigt die Restzeit und sperrt die App bei
 * Ablauf mit einer „Zeit ist um“-Karte. Ohne Parameter wird nichts gezeichnet. Ohne Antwort des Servers bleibt sie
 * gesperrt, damit sich die Zeit nicht durch Wegschalten des Netzes verlängern lässt.
 */
export function Sitzungswaechter() {
  const [param] = useState(() => sessionParam(window.location.search));
  const [phase, setPhase] = useState<Phase>({ name: 'pruefe' });
  const [now, setNow] = useState(() => performance.now());

  const pruefen = useCallback(async () => {
    if (param === null) return;
    setPhase({ name: 'pruefe' });
    const answer = await askSession(GAME_SERVER, param, fetch);
    if (answer.kind === 'ok') setPhase({ name: 'laeuft', endAt: performance.now() + answer.rest * 1000 });
    else setPhase({ name: answer.kind === 'expired' ? 'vorbei' : answer.kind === 'invalid' ? 'ungueltig' : 'offline' });
  }, [param]);

  useEffect(() => { void pruefen(); }, [pruefen]);

  useEffect(() => {
    if (phase.name !== 'laeuft') return undefined;
    const id = window.setInterval(() => {
      const t = performance.now();
      setNow(t);
      if (t >= phase.endAt) setPhase({ name: 'vorbei' });
    }, 500);
    return () => window.clearInterval(id);
  }, [phase]);

  const gesperrt = param !== null && phase.name !== 'laeuft';
  useEffect(() => {
    const root = document.getElementById('root');
    if (!root) return undefined;
    if (gesperrt) root.setAttribute('inert', '');
    else root.removeAttribute('inert');
    return () => root.removeAttribute('inert');
  }, [gesperrt]);

  if (param === null) return null;
  if (phase.name === 'laeuft') {
    const rest = Math.max(0, (phase.endAt - now) / 1000);
    return (
      <div className={`bub-sitzung-uhr${rest <= 30 ? ' bub-sitzung-bald' : ''}`} role="timer" aria-label={`Noch ${formatRest(rest)} Minuten Spielzeit`}>
        ⏱️ {formatRest(rest)}
      </div>
    );
  }
  const text = {
    pruefe: ['⏳', 'Einen Moment …', ''],
    vorbei: ['⏱️', 'Die Zeit ist um!', 'Bis zum nächsten Mal. Du kannst dieses Fenster jetzt schließen.'],
    ungueltig: ['🔒', 'Dieser Link gilt nicht (mehr).', 'Hol dir auf der Startseite neue Spielzeit.'],
    offline: ['📡', 'Keine Verbindung.', 'Ich kann die Spielzeit gerade nicht prüfen. Versuch es gleich noch einmal.'],
  }[phase.name];
  return (
    <div className="bub-sitzung-sperre" role="alertdialog" aria-modal="true" aria-labelledby="bub-sitzung-titel">
      <div className="bub-sitzung-karte">
        <div className="bub-sitzung-bild" aria-hidden="true">{text[0]}</div>
        <h1 id="bub-sitzung-titel">{text[1]}</h1>
        {text[2] ? <p>{text[2]}</p> : null}
        {phase.name === 'offline' ? <button type="button" onClick={() => void pruefen()}>Nochmal versuchen</button> : null}
        {phase.name === 'vorbei' || phase.name === 'ungueltig' ? <button type="button" onClick={() => window.close()}>Fenster schließen</button> : null}
      </div>
    </div>
  );
}
