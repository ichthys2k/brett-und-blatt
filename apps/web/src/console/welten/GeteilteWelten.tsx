import { KnsButton, askConfirm } from '@brett-und-blatt/ui';
import type { SharedWorldView } from '@brett-und-blatt/online';
import { useCallback, useEffect, useState } from 'react';
import { askSharedName } from './askSharedName';
import { activeShared, inviteToShared, joinShared, leaveShared, loadSharedList, pullSharedList, removeFromShared, viewShared, type SharedList } from '../../lib/sharedWorlds';

/*
 * „Mit anderen“ im Fenster „Welt-Plätze“ (#1850, Schalter `welten-teilen`): Einladung annehmen, geteilte Welten spielen, verlassen;
 * wer sie freigegeben hat, lädt ein, nimmt heraus und beendet die Freigabe.
 */
export function GeteilteWelten({ busy, run, onPlay, onNote }: { busy: boolean; run: (job: () => Promise<void>) => Promise<void>; onPlay: (id: string) => Promise<void>; onNote: (text: string) => void }) {
  const [list, setList] = useState<SharedList>({});
  const [views, setViews] = useState<Record<string, SharedWorldView>>({});
  const [code, setCode] = useState('');
  const [link, setLink] = useState('');
  const current = activeShared();

  const refresh = useCallback(async () => {
    await pullSharedList();
    const next: Record<string, SharedWorldView> = {};
    for (const [id, entry] of Object.entries(loadSharedList())) {
      if (entry.gone) continue;
      const view = await viewShared(id);
      if (view) next[id] = view;
    }
    setViews(next);
    setList(loadSharedList());
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const entries = Object.entries(list).filter(([, e]) => !e.gone);

  return (
    <div data-action="geteilte-welten">
      <p>Mit anderen bauen</p>
      <ul className="bub-world-plaetze-list">
        {entries.map(([id, entry]) => {
          const view = views[id];
          return (
            <li key={id}>
              <span>
                {entry.mine ? 'Deine freigegebene Welt' : `Welt von ${entry.owner}`}
                {view ? `: ${view.members.map((m) => m.name).join(', ')}` : ''}
                {current === id ? ' · hier spielst du' : ''}
              </span>
              {current !== id && (
                <KnsButton size="m" disabled={busy} onClick={() => void run(() => onPlay(id))}>
                  Spielen
                </KnsButton>
              )}
              {entry.mine && (
                <KnsButton
                  size="m"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const made = await inviteToShared(id);
                      if (!made) return onNote('Der Einladungslink ließ sich nicht erstellen.');
                      setLink(made);
                      await navigator.clipboard?.writeText(made).then(
                        () => onNote('Der Einladungslink ist kopiert. Er gilt 24 Stunden.'),
                        () => onNote('Gib diesen Link weiter. Er gilt 24 Stunden.'),
                      );
                    })
                  }
                >
                  Einladen
                </KnsButton>
              )}
              {entry.mine &&
                view?.members
                  .filter((m) => m.id !== view.owner)
                  .map((m) => (
                    <KnsButton
                      key={m.id}
                      size="m"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          if (!(await askConfirm({ title: `${m.name} herausnehmen?`, text: 'Was gebaut wurde, bleibt in der Welt.' }))) return;
                          if (!(await removeFromShared(id, m.id))) onNote('Herausnehmen hat nicht geklappt.');
                          await refresh();
                        })
                      }
                    >
                      {m.name} herausnehmen
                    </KnsButton>
                  ))}
              <KnsButton
                size="m"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const text = entry.mine ? 'Die geteilte Welt wird auf dem Server gelöscht, auch für die anderen. Willst du sie behalten, kopiere sie vorher auf einen Platz.' : 'Du brauchst eine neue Einladung, um wieder mitzubauen.';
                    if (!(await askConfirm({ title: entry.mine ? 'Freigabe beenden?' : 'Diese Welt verlassen?', text }))) return;
                    if (!(await leaveShared(id))) onNote('Das hat gerade nicht geklappt.');
                    await refresh();
                  })
                }
              >
                {entry.mine ? 'Freigabe beenden' : 'Verlassen'}
              </KnsButton>
            </li>
          );
        })}
      </ul>
      {link && <input aria-label="Einladungslink" readOnly value={link} onFocus={(e) => e.target.select()} />}
      <input aria-label="Einladung einfügen" placeholder="Einladungslink einfügen" value={code} onChange={(e) => setCode(e.target.value)} />
      <KnsButton
        size="m"
        disabled={busy || !code.trim()}
        onClick={() =>
          void run(async () => {
            const name = await askSharedName();
            if (!name) return;
            const joined = await joinShared(code, name);
            if ('error' in joined) return onNote(joined.error);
            setCode('');
            onNote(`Du kannst jetzt in der Welt von ${joined.owner} mitbauen.`);
            await refresh();
          })
        }
      >
        Einladung annehmen
      </KnsButton>
    </div>
  );
}
