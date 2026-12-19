import type { ClassView } from '@brett-und-blatt/online';
import { useCallback, useEffect, useRef, useState } from 'react';
import { buildClassCard, classAct, forgetClass, markCardSent, noteClassSubtraction, rememberClass } from './classes';
import { offerAccountOnOnlineUse } from './playerPass';
import { noteClassCoop } from './questCoop';
import { feedClassView } from './questSources';
import { pollWhileVisible } from './pollVisible';

export type ClassApply = (action: string, extra?: Record<string, unknown>) => Promise<ClassView | undefined>;

/**
 * Eine Klasse laden und steuern (#150, #648): alle 20 s neu, nur bei sichtbarer Seite, Aktionen über `apply`, die eigene Klassenkarte wird
 * nachgeführt. Aus `screens/Classes.tsx` herausgelöst; klassische Seite und Konsole nutzen denselben Hook.
 */
export function useClass(code: string) {
  const [view, setView] = useState<ClassView | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const sent = useRef('');
  const alive = useRef(true);

  const apply: ClassApply = useCallback(
    async (action: string, extra: Record<string, unknown> = {}) => {
      const reply = await classAct(code, action, extra);
      if (!alive.current) return undefined;
      if (reply.ok) {
        setView(reply.view);
        feedClassView(code, reply.view);
        noteClassCoop(code, reply.view);
        setState('ready');
        setMessage(null);
        if (reply.view.me) {
          rememberClass({ code, name: reply.view.name });
          // Vorgabe der Leitung für das Subtraktionsverfahren (#1839) nachführen, damit sie in allen Antwort-Werkzeugen gilt.
          noteClassSubtraction(code, reply.view);
          offerAccountOnOnlineUse();
          // Die eigene Klassenkarte nachführen, wenn sie sich geändert hat (oder die Klasse etwas anderes zeigt).
          const card = buildClassCard(reply.view.sections);
          const key = JSON.stringify([card, reply.view.sections]);
          if (action === 'view' && key !== sent.current) {
            sent.current = key;
            markCardSent(code, card);
            void classAct(code, 'card', { card }).then((r) => r.ok && alive.current && setView(r.view));
          }
        }
        return reply.view;
      }
      if (reply.status === 404) {
        forgetClass(code);
        feedClassView(code, null);
        setState('missing');
      } else if (reply.view) {
        setView(reply.view);
        setMessage(reply.error);
      } else if (action === 'view') setState((current) => (current === 'ready' ? current : 'error'));
      else setMessage(reply.error);
      return undefined;
    },
    [code],
  );

  useEffect(() => {
    alive.current = true;
    void apply('view');
    const stop = pollWhileVisible(() => void apply('view'), 20_000);
    return () => {
      alive.current = false;
      stop();
    };
  }, [apply]);

  /** Nach einer Änderung der eigenen Sichtbarkeit die Karte neu schicken. */
  const resendCard = () => {
    sent.current = '';
    void apply('view');
  };

  return { view, state, message, setMessage, apply, alive, resendCard };
}

/** Link zur Klasse (für QR-Code und „Link kopieren“). */
export const classLink = (code: string) => `${window.location.origin}${window.location.pathname}#/klasse/${encodeURIComponent(code)}`;

/** Rangliste je Spiel aus den Klassenkarten (Bot-Wertung vor Pokalen, Siegen und Partien). */
export function classLeaderboard(view: ClassView, nameOf: (gameId: string) => string) {
  const gameIds = [...new Set(view.members.flatMap((m) => [...(m.card?.botRating?.map((b) => b.gameId) ?? []), ...(m.card?.trophies?.map((t) => t.gameId) ?? [])]))].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  return gameIds
    .map((gameId) => ({
      gameId,
      ranked: view.members
        .flatMap((member) => {
          const rating = member.card?.botRating?.find((b) => b.gameId === gameId);
          const trophy = member.card?.trophies?.find((t) => t.gameId === gameId);
          if (!rating && !trophy) return [];
          return [{ member, rating: rating?.rating ?? null, games: rating?.games ?? 0, wins: rating?.wins ?? 0, trophies: trophy?.count ?? 0 }];
        })
        .sort((a, b) => {
          if (a.rating !== null && b.rating !== null) return b.rating - a.rating;
          if (a.rating !== null) return -1;
          if (b.rating !== null) return 1;
          if (a.trophies !== b.trophies) return b.trophies - a.trophies;
          if (a.wins !== b.wins) return b.wins - a.wins;
          return b.games - a.games;
        }),
    }))
    .filter((entry) => entry.ranked.length > 0);
}
