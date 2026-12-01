import { AVATARS, READY_WINDOW_MS } from '@brett-und-blatt/online';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { notifyTurn, requestNotificationPermission } from './notifications';
import { offerAccountOnOnlineUse, passChanged } from './playerPass';
import { loadGame } from './registry';
import { navigate, paths } from './router';
import { storage, type Profile } from './storage';
import { useTournament } from './tournament';

/** Platzhalter-Profil für Zuschauer ohne Pass (Turniere vor Ort, Einbettungen). */
export const GUEST: Profile = { name: 'Gast', avatar: AVATARS[0] };

/**
 * Seite eines Turniers (#646): Verbindung, Einlösen der Links (Leitung, Helfer, Übergabe) und was die Seite im
 * Hintergrund tut (merken, in die eigene Partie springen, Bereit-Hinweis, lesbare Spieloptionen). Aus
 * `screens/Tournament.tsx` herausgelöst, damit klassische Seite und Konsole dieselbe Logik nutzen.
 */
export function useTournamentPage(code: string, claim?: string, helper?: string, leader?: string) {
  const [profile, setProfile] = useState<Profile | null>(() => storage.loadProfile());
  const [state, send] = useTournament(code, profile ?? GUEST);
  const view = state.view;
  const claimed = useRef(false);

  useEffect(() => {
    requestNotificationPermission();
  }, []);

  // Der Einmal-Link der Leitung: einlösen und sofort aus der Adresszeile nehmen.
  useEffect(() => {
    if (claim && state.status === 'open' && !claimed.current) {
      claimed.current = true;
      send({ type: 'claim', code: claim });
      window.history.replaceState(null, '', paths.tournament(code));
    }
  }, [claim, state.status, code, send]);

  // Der Helferlink: einlösen und aus der Adresszeile nehmen, damit er nicht im Verlauf herumliegt.
  const helped = useRef(false);
  useEffect(() => {
    if (helper && state.status === 'open' && !helped.current) {
      helped.current = true;
      send({ type: 'helper', code: helper });
      window.history.replaceState(null, '', paths.tournament(code));
    }
  }, [helper, state.status, code, send]);

  // Der Übergabelink der Hauptleitung (#203): einlösen und aus der Adresszeile nehmen.
  const took = useRef(false);
  useEffect(() => {
    if (leader && state.status === 'open' && !took.current) {
      took.current = true;
      send({ type: 'takeLeader', code: leader });
      window.history.replaceState(null, '', paths.tournament(code));
    }
  }, [leader, state.status, code, send]);

  // Wer hier eingeschrieben ist oder leitet, findet das Turnier auf „Online spielen“ wieder.
  useEffect(() => {
    if (!view || !(view.you || view.isLeader || view.helperRole)) return;
    if (storage.loadTournaments().some((item) => item.code === code)) return;
    storage.rememberTournament({ code, name: view.settings.name });
    offerAccountOnOnlineUse();
    // Der Ausweis nimmt die Liste auf andere Geräte mit.
    passChanged();
  }, [view, code]);

  // Die Merkliste weiß, ob dieses Gerät das Turnier leitet und wie weit es ist („Aufräumen“ auf „Online spielen“).
  useEffect(() => {
    if (view) storage.updateTournament(code, { name: view.settings.name, leader: view.mayDelete, phase: view.phase });
  }, [view, code]);

  // Gelöschte Turniere verschwinden auch aus der eigenen Liste.
  useEffect(() => {
    if (state.status === 'gone') storage.forgetTournament(code);
  }, [state.status, code]);

  // Gewählte Spieloptionen in lesbarer Form.
  const [optionText, setOptionText] = useState<string[]>([]);
  const gameId = view?.settings.gameId;
  const chosen = view?.settings.options;
  useEffect(() => {
    if (!gameId || !chosen) return setOptionText([]);
    let live = true;
    loadGame(gameId).then(({ module }) => {
      if (!live) return;
      setOptionText(
        Object.entries(chosen).flatMap(([id, value]) => {
          const spec = module.options.find((o) => o.id === id);
          const choice = spec?.choices.find((c) => c.value === value);
          return spec && choice && value !== spec.default ? [`${spec.label}: ${choice.label}`] : [];
        }),
      );
    });
    return () => {
      live = false;
    };
  }, [gameId, chosen]);

  // Partie geht los: direkt hinein, aber nur beim Wechsel, damit „Zurück“ nicht wieder hineinführt.
  const seenRunning = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!view?.you) return;
    const mine = view.matches.filter((m) => m.status === 'running' && m.roomCode && m.slots.some((s) => s.player === view.you));
    const known = seenRunning.current;
    seenRunning.current = new Set(mine.map((m) => m.roomCode!));
    const fresh = known && mine.find((m) => !known.has(m.roomCode!));
    if (fresh) navigate(paths.room(fresh.roomCode!));
  }, [view]);

  // Der Gegner ist bereit und die Seite liegt im Hintergrund: Bescheid geben.
  const notified = useRef(new Set<string>());
  useEffect(() => {
    if (!view?.you) return;
    for (const m of view.matches) {
      const side = m.slots.findIndex((s) => s.player === view.you);
      if (side < 0 || m.status !== 'open') continue;
      const at = m.readyAt[1 - side];
      const key = `${m.id}/${at}`;
      if (at && !notified.current.has(key) && view.serverNow - at < READY_WINDOW_MS) {
        notified.current.add(key);
        const other = view.players.find((p) => p.id === m.slots[1 - side]!.player);
        notifyTurn(view.settings.name, t('tournament.notifyReady', { name: other?.name ?? '' }));
      }
    }
  }, [view]);

  return { profile, setProfile, state, send, view, optionText };
}
