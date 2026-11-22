import { useEffect, useMemo, useState } from 'react';
import { FingerPadView, useFingerPad } from './FingerPad';
import { Button, PlayerCount, Section, Segmented } from '../controls';
import { loadHelperState, parseEntryList, randomInt, saveHelperState, splitIntoTeams } from '../../lib/helpers';
import { sound } from '../../lib/sound';

type StarterMode = 'names' | 'fingers';

interface StoredStarterPrefs {
  namesRaw: string;
  teamCount: number;
}

const DEFAULT_PREFS: StoredStarterPrefs = {
  namesRaw: 'Anna\nBen\nClara\nDavid',
  teamCount: 2,
};

export function StarterHelper() {
  const initial = useMemo(() => loadHelperState<StoredStarterPrefs>('startspieler', DEFAULT_PREFS), []);
  const [mode, setMode] = useState<StarterMode>('names');

  // Modus 1: Namen & Teams
  const [namesRaw, setNamesRaw] = useState(initial.namesRaw ?? DEFAULT_PREFS.namesRaw);
  const [teamCount, setTeamCount] = useState(Math.max(2, Math.min(6, initial.teamCount || 2)));
  const [chosenStarter, setChosenStarter] = useState<string | null>(null);
  const [teams, setTeams] = useState<string[][] | null>(null);

  const names = useMemo(() => parseEntryList(namesRaw), [namesRaw]);

  useEffect(() => {
    saveHelperState<StoredStarterPrefs>('startspieler', { namesRaw, teamCount });
  }, [namesRaw, teamCount]);

  const pickStarter = () => {
    if (names.length === 0) return;
    const winner = names[randomInt(0, names.length - 1)]!;
    setChosenStarter(winner);
    setTeams(null);
    sound.play('ansage');
  };

  const makeTeams = () => {
    if (names.length < 2) return;
    setTeams(splitIntoTeams(names, teamCount));
    setChosenStarter(null);
    sound.play('dein-zug');
  };

  const pad = useFingerPad();
  const { fingers, addSimulatedFinger, resetFingers } = pad;

  return (
    <div className="space-y-5">
      <Segmented
        label="Auswahlart"
        value={mode}
        onChange={setMode}
        choices={[
          { value: 'names', label: '📝 Namen & Teams' },
          { value: 'fingers', label: '👆 Finger auflegen' },
        ]}
      />

      {mode === 'names' ? (
        <div className="space-y-5">
          <Section title="Mitspieler">
            <div className="space-y-3 rounded-2xl border border-line bg-surface-2 p-4">
              <label className="block text-xs text-muted">
                Namen (einer pro Zeile oder mit Komma getrennt):
                <textarea
                  rows={4}
                  value={namesRaw}
                  onChange={(e) => setNamesRaw(e.target.value)}
                  placeholder="Anna&#10;Ben&#10;Clara"
                  className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>{names.length} {names.length === 1 ? 'Person' : 'Personen'}</span>
                <div className="flex gap-1.5">
                  {[2, 4, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setNamesRaw(Array.from({ length: n }, (_, i) => `Spieler ${i + 1}`).join('\n'))}
                      className="rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink hover:border-accent"
                    >
                      1–{n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <Button variant="primary" onClick={pickStarter} disabled={names.length === 0}>
                  🎯 Startspieler auslosen
                </Button>
                <Button variant="secondary" onClick={makeTeams} disabled={names.length < 2}>
                  🤝 Teams auslosen
                </Button>
              </div>
            </div>
          </Section>

          <Section title="Team-Anzahl">
            <PlayerCount value={teamCount} min={2} max={6} onChange={setTeamCount} label="Anzahl Teams" />
          </Section>

          {chosenStarter && (
            <div aria-live="polite" className="rounded-2xl border-2 border-accent bg-surface-2 p-5 text-center shadow-sm">
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">Es beginnt</p>
              <p className="mt-1 text-2xl font-bold text-accent">👑 {chosenStarter}</p>
            </div>
          )}

          {teams && (
            <Section title="Ausgeloste Teams">
              <div aria-live="polite" className="grid gap-3 sm:grid-cols-2">
                {teams.map((members, idx) => (
                  <div key={idx} className="rounded-2xl border border-line bg-surface-2 p-3">
                    <h3 className="text-sm font-bold text-accent">Team {idx + 1}</h3>
                    {members.length > 0 ? (
                      <ul className="mt-1.5 space-y-1 text-sm">
                        {members.map((m, mi) => (
                          <li key={mi} className="rounded-lg bg-surface px-2.5 py-1 font-medium">
                            {m}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-muted">–</p>
                    )}
                  </div>
                ))}
              </div>
            </Section>
          )}
        </div>
      ) : (
        <Section title="Alle legen gleichzeitig einen Finger auf das Feld">
          <div className="space-y-3">
            <FingerPadView pad={pad} />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">
                Am Desktop ohne Touch kannst du Test-Finger hinzufügen:
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={addSimulatedFinger} disabled={fingers.length >= 6}>
                  + Test-Finger
                </Button>
                {fingers.length > 0 && (
                  <Button variant="ghost" onClick={resetFingers}>
                    Zurücksetzen
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Section>
      )}
    </div>
  );
}
