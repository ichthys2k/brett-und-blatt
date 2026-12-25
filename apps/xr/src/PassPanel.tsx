/**
 * Pass und Freunde in der Leiste der VR-App (#1123, #1120): Pass aus der Web-App koppeln (Kurzcode, Prüfbild),
 * danach die Freundesliste mit Anwesenheit, „Nachkommen“ (öffentliche Räume, Taverne) und „Anklopfen“ (private Räume).
 */
import type { RoomMessage } from '@brett-und-blatt/online';
import { followMode, presenceText } from '@brett-und-blatt/online/friends-core';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useVrFriends, vrPresence } from './vr-friends';
import { linkVrPass, loadVrPass, saveVrPass, subscribeVrPass, type VrPass } from './vr-pass';
import { clearVrGames, sendVrGames, subscribeVrGames, vrGamesCount } from './vr-games';

export function PassPanel({ server, room, gameName, onEnter, onLinked }: { server: string; room: RoomMessage | null; gameName: string | null; onEnter: (code: string, knock: boolean) => void; onLinked: (pass: VrPass) => void }) {
  const pass = useSyncExternalStore(subscribeVrPass, loadVrPass);
  const notes = useVrFriends(server, pass, vrPresence(room, gameName));
  const [now, setNow] = useState(() => Date.now());
  const [code, setCode] = useState('');
  const [check, setCheck] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  // Rückfragen im Panel selbst (die Brille zeigt keine Systemfenster mitten in der Ansicht).
  const [question, setQuestion] = useState<{ text: string; yes: string; answer: (ok: boolean) => void } | null>(null);
  const ask = (text: string, yes: string) =>
    new Promise<boolean>((resolve) =>
      setQuestion({
        text,
        yes,
        answer: (ok) => {
          setQuestion(null);
          resolve(ok);
        },
      }),
    );
  const questionBox = question && (
    <div className="xr-watch" role="alertdialog" aria-label={question.text}>
      <p>{question.text}</p>
      <button type="button" onClick={() => question.answer(true)}>
        {question.yes}
      </button>
      <button type="button" onClick={() => question.answer(false)}>
        Abbrechen
      </button>
    </div>
  );
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      window.clearInterval(id);
      abort.current?.abort();
    };
  }, []);

  const link = () => {
    setProblem(null);
    setBusy(true);
    setCheck(null);
    abort.current = new AbortController();
    linkVrPass(server, code, setCheck, abort.current.signal, (n) => ask(`Hier warten noch ${n} Partien für einen anderen Pass. Verwerfen und neu verbinden?`, 'Verwerfen')).then(
      (next) => {
        setBusy(false);
        setCheck(null);
        setCode('');
        onLinked(next);
      },
      (error) => {
        setBusy(false);
        setCheck(null);
        setProblem(error instanceof Error ? error.message : String(error));
      },
    );
  };

  if (!pass) {
    return (
      <section className="xr-pass" aria-label="Pass">
        <h2>🥽 Pass verbinden</h2>
        <p className="xr-help">Für Freunde und deine eigene Stube: In der Web-App unter Online → Freunde „Pass in die VR-Brille“ antippen und den Code hier eingeben.</p>
        {!busy ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              link();
            }}
          >
            <label>
              Code aus der Web-App
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABC-DEF" maxLength={12} autoComplete="off" />
            </label>
            <button type="submit" disabled={code.replace(/[\s-]/g, '').length !== 6}>
              Verbinden
            </button>
          </form>
        ) : (
          <div className="xr-watch">
            {check ? (
              <>
                <p>Siehst du in der Web-App dieselben Bilder?</p>
                <p className="xr-check" role="img" aria-label={`Prüfbild ${check.join(' ')}`}>
                  {check.join(' ')}
                </p>
                <p className="xr-help">Dann bestätige dort – der Pass kommt gleich.</p>
              </>
            ) : (
              <p role="status">Verbinde …</p>
            )}
            <button type="button" onClick={() => abort.current?.abort()}>
              Abbrechen
            </button>
          </div>
        )}
        {questionBox}
        {problem && <p role="alert">{problem}</p>}
      </section>
    );
  }

  return (
    <section className="xr-pass" aria-label="Freunde">
      <h2>
        {pass.avatar} {pass.name} · Freunde
      </h2>
      {pass.friends.length === 0 ? (
        <p className="xr-help">Noch keine Freunde im Pass. Freundescodes gibt es in der Web-App unter Online → Freunde; danach den Pass neu verbinden.</p>
      ) : (
        <ul className="xr-friends">
          {pass.friends.map((f) => {
            const note = notes.get(f.id);
            const mode = followMode(note, now);
            const target = note?.presence?.code;
            return (
              <li key={f.id}>
                <span>
                  {note?.avatar ?? f.avatar} {note?.name ?? f.name} – {presenceText(note, now)}
                </span>
                {mode && target && target !== room?.code && (
                  <button type="button" onClick={() => onEnter(target, mode === 'knock')}>
                    {mode === 'knock' ? '🚪 Anklopfen' : 'Nachkommen'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="xr-help">{pass.presence ? 'Deine Freunde sehen, wo du bist.' : 'Deine Freunde sehen nur deinen Namen (in der Web-App einschaltbar).'}</p>
      <VrGamesSection server={server} link={pass.link ?? null} />
      {questionBox}
      <button
        type="button"
        onClick={() => {
          const waiting = vrGamesCount();
          void (waiting ? ask(`Dabei gehen ${waiting} noch nicht abgeholte Partien verloren.`, 'Trotzdem entfernen') : Promise.resolve(true)).then((ok) => {
            if (!ok) return;
            clearVrGames();
            saveVrPass(null);
          });
        }}
      >
        Pass von dieser Brille entfernen
      </button>
    </section>
  );
}

/** Gespielte Partien an die Web-App geben, die sie in den Spielerpass bucht. */
function VrGamesSection({ server, link }: { server: string; link: string | null }) {
  const count = useSyncExternalStore(subscribeVrGames, vrGamesCount);
  const [code, setCode] = useState('');
  const [check, setCheck] = useState<{ emojis: string[]; answer: (ok: boolean) => void } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  if (!link)
    return (
      <p className="xr-help">
        Damit deine Partien hier in deinen Spielerpass zählen, verbinde den Pass neu: erst „Pass von dieser Brille entfernen“, dann in der Web-App „Pass in die VR-Brille“.
      </p>
    );
  const send = () => {
    setBusy(true);
    setNote(null);
    abort.current = new AbortController();
    sendVrGames(server, code, link, (emojis) => new Promise((resolve) => setCheck({ emojis, answer: resolve })), abort.current.signal).then(
      (n) => {
        setBusy(false);
        setCheck(null);
        setCode('');
        setNote(`${n} Partien geschickt. Tippe in der Web-App auf „Übernehmen“. Sie bleiben hier sieben Tage, gebucht werden sie nur einmal.`);
      },
      (error) => {
        setBusy(false);
        setCheck(null);
        setNote(error instanceof Error ? error.message : String(error));
      },
    );
  };
  return (
    <div>
      <h3>Partien für deinen Pass: {count}</h3>
      {count === 0 ? (
        <p className="xr-help">Beendete Online-Partien mit eigenem Platz werden hier gesammelt.</p>
      ) : !busy ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label>
            Code aus „Partien aus der Brille holen“
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABC-DEF" maxLength={12} autoComplete="off" />
          </label>
          <button type="submit" disabled={code.replace(/[\s-]/g, '').length !== 6}>
            Schicken
          </button>
        </form>
      ) : check ? (
        <div className="xr-watch">
          <p>Siehst du in der Web-App dieselben Bilder?</p>
          <p className="xr-check" role="img" aria-label={`Prüfbild ${check.emojis.join(' ')}`}>
            {check.emojis.join(' ')}
          </p>
          <button type="button" onClick={() => (check.answer(true), setCheck(null))}>
            Ja, schicken
          </button>
          <button type="button" onClick={() => (check.answer(false), setCheck(null))}>
            Nein
          </button>
        </div>
      ) : (
        <p role="status">Verbinde …</p>
      )}
      {note && <p role="status">{note}</p>}
    </div>
  );
}
