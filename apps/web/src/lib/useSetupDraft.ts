import { randomSeed, timePresetsOf } from '@brett-und-blatt/engine';
import { useEffect, useState } from 'react';
import { startGame } from './activeGame';
import { loadGame, type LoadedGame } from './registry';
import { navigate, paths } from './router';
import { ensureStartProfile } from './startProfile';
import { startSheet } from './sheets';
import { launchGame, restoreDraft, toSeatConfigs } from './setupDraft';
import { withoutHidden, type SeatDraft, type SetupDraft } from './setupDraftCore';
import { storage } from './storage';

/*
 * Zustand der Partie-Vorbereitung als Hook (#607, K2b): lädt das Spiel, stellt die gemerkten
 * Einstellungen wieder her, erledigt den Sofortstart (`?autostart=1`, mit `gegner=bot`; `vorspielen=<n>` spielt
 * zufällige Züge vor, #717; `zuschauen=1` nur Bots, #720) und bietet
 * die Änderungsfunktionen. Benutzt von `screens/Setup.tsx` und der Spielseite der Konsole.
 */

export interface SetupState {
  game: LoadedGame | null;
  draft: SetupDraft | null;
  failed: boolean;
  update: (change: Partial<SetupDraft>) => void;
  setOption: (id: string, value: string) => void;
  updateSeat: (index: number, change: Partial<SeatDraft>) => void;
  setCount: (count: number) => void;
  /** Startet die Partie und wechselt zum Spieltisch. */
  start: () => Promise<void>;
}

/** Zustand mit geladenem Spiel und Entwurf (nach dem Laden). */
export type ReadySetupState = SetupState & { game: LoadedGame; draft: SetupDraft };

export function useSetupDraft(gameId: string, params?: Record<string, string>): SetupState {
  const [game, setGame] = useState<LoadedGame | null>(null);
  const [draft, setDraft] = useState<SetupDraft | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadGame(gameId).then(
      async (loaded) => {
        if (cancelled) return;
        const restored = restoreDraft(loaded, params);
        // Figuren aus dem Link (`figuren=wolf,seehas`): ein Mensch gegen genau diese Stammtisch-Figuren.
        const figures = params?.figuren?.split(',').filter((f) => /^[a-z]+$/.test(f)).slice(0, loaded.info.players.max - 1) ?? [];
        setGame(loaded);
        setDraft(restored);
        // Geteiltes Blatt bzw. Tagesaufgabe aus einem Link (#2369): Startwert und Optionen kommen aus der Adresse.
        if (params?.autostart === '1' && params.startwert && (await startSheet(loaded, params, params.startwert))) {
          if (!cancelled) navigate(paths.play);
          return;
        }
        if (params?.autostart === '1') {
          // Erster Tipp vom Start (`stufe=leicht`): die Gegner spielen leicht.
          if (params.stufe === 'leicht') restored.seats = restored.seats.map((seat) => (seat.kind === 'bot' ? { ...seat, level: 'easy' } : seat));
          // Ein vorgegebener Solo-Kampf ändert nicht, was hier fürs nächste Mal gespeichert ist.
          const demo = params.zuschauen === '1';
          if (!demo) ensureStartProfile();
          // Braucht das Spiel mehr als zwei Plätze, füllen weitere Bots bis zur Mindestzahl auf.
          if (params.gegner === 'bot') restored.seats = [{ kind: 'human', name: restored.seats[0]?.name ?? '', level: 'medium' }, ...Array.from({ length: Math.max(1, loaded.info.players.min - 1) }, () => ({ kind: 'bot' as const, name: '', level: 'medium' as const }))];
          else if (figures.length) restored.seats = [{ kind: 'human', name: restored.seats[0]?.name ?? '', level: 'medium' }, ...figures.map((f) => ({ kind: 'bot' as const, name: '', level: 'medium' as const, botId: `mst-${f}` }))];
          // Zuschauen (#720): alle Plätze mit Bots besetzen; das bleibt wie der Solo-Kampf ungespeichert.
          else if (demo) restored.seats = restored.seats.map((seat) => ({ ...seat, kind: 'bot', level: 'easy' }));
          else storage.saveSetup(loaded.info.id, withoutHidden(loaded.module, restored));
          // Testlink der Poker-Bühne: gilt für diesen Tab, bis eine Partie ohne ihn startet.
          try {
            if (params.buehne === '1') sessionStorage.setItem('brett-und-blatt:poker-buehne', '1');
            else sessionStorage.removeItem('brett-und-blatt:poker-buehne');
          } catch {
            /* ohne Speicher keine Bühne */
          }
          await startGame({
            gameId: loaded.info.id,
            seats: toSeatConfigs(restored.seats, loaded.info.id, loaded.module),
            options: loaded.ui.prepareOptions ? loaded.ui.prepareOptions(restored.options) : restored.options,
            seed: randomSeed(),
            time: timePresetsOf(loaded.module, restored.options)[restored.time],
          }, { prefill: Math.min(400, Number(params.vorspielen) || 0), demo });
          // Beim Sofortstart vom Start führt „Zurück“ zum Start, nicht in eine neue Partie.
          if (!cancelled) params.stufe ? window.location.replace(paths.play) : navigate(paths.play);
        }
      },
      () => !cancelled && setFailed(true),
    )
      // Scheitert der Sofortstart selbst, zeigt die Seite die Fehlermeldung statt ewig „Lädt“.
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [gameId]);

  const update = (change: Partial<SetupDraft>) => setDraft((d) => (d ? { ...d, ...change } : d));
  // Funktional, damit mehrere Werte nacheinander (z. B. SGF, Brettgröße, Komi) alle ankommen.
  const setOption = (id: string, value: string) => setDraft((d) => (d ? { ...d, options: { ...d.options, [id]: value } } : d));
  const updateSeat = (index: number, change: Partial<SeatDraft>) =>
    setDraft((d) => (d ? { ...d, seats: d.seats.map((s, i) => (i === index ? { ...s, ...change } : s)) } : d));
  const setCount = (count: number) =>
    setDraft((d) => (d ? { ...d, seats: Array.from({ length: count }, (_, i) => d.seats[i] ?? { kind: 'bot', name: '', level: 'medium' }) } : d));

  const start = async () => {
    if (!game || !draft) return;
    await launchGame(game, draft);
    navigate(paths.play);
  };

  return { game, draft, failed, update, setOption, updateSeat, setCount, start };
}
