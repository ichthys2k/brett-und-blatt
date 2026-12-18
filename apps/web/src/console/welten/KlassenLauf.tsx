import type { RunBoard } from '@brett-und-blatt/online';
import { formatRunTime } from '@brett-und-blatt/physik3d/run';
import { KnsButton, KnsSection } from '@brett-und-blatt/ui';
import type { WorldRunFinish, WorldRunHooks } from '@brett-und-blatt/welt3d/light';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { classData, loadClasses } from '../../lib/classes';
import { useFeature } from '../../lib/features';

/*
 * Klassen-Bestenliste in 3D-Welten (#1824, M6 #1765): Gipfelhüpfer (Kurse, auch Meisterpfad) und der Brezel-Lieferlauf melden
 * Start und Ende eines Einzellaufs; hier gehen sie wie im Bewegungslabor an den Server (`runStart`, `runSubmit`, `runBoard`) –
 * aber nur mit Schalter `speedrun-liste` und als Mitglied einer Klasse. Ohne beides gibt es weder Hänge noch Fenster.
 */

/** Strecken je Welt in Anzeigereihenfolge; die Kennungen kennt auch der Server (`SPEEDRUN_LEVELS`). */
const WORLD_LEVELS: Readonly<Record<string, readonly { level: string; label: string }[]>> = {
  gipfelhuepfer: [
    { level: 'gipfel-wiesenpfad-precise', label: 'Wiesenpfad' },
    { level: 'gipfel-brueckenschlucht-precise', label: 'Brückenschlucht' },
    { level: 'gipfel-wolkenstiege-precise', label: 'Wolkenstiege' },
    { level: 'gipfel-brezelgipfel-precise', label: 'Brezelgipfel' },
    { level: 'gipfel-meisterpfad-precise', label: 'Meisterpfad' },
  ],
  'brezelbach-3d': [{ level: 'brezelbach-3d-lieferlauf', label: 'Brezel-Lieferlauf' }],
};

export interface KlassenLauf {
  /** Hänge für die Welt; `undefined`, wenn die Liste für diese Welt oder dieses Gerät nicht gilt. */
  hooks: WorldRunHooks | undefined;
  /** Das kleine Fenster mit der Klassenliste (oder nichts). */
  panel: ReactNode;
}

export function useKlassenLauf(worldId: string): KlassenLauf {
  const levels = WORLD_LEVELS[worldId];
  const classes = useMemo(() => loadClasses(), []);
  const [classCode, setClassCode] = useState<string | null>(classes[0]?.code ?? null);
  const listOn = useFeature('speedrun-liste', classCode);
  const active = Boolean(levels) && listOn && classCode !== null;
  const [level, setLevel] = useState<string>(levels?.[0]?.level ?? '');
  const [open, setOpen] = useState(false);
  const [board, setBoard] = useState<RunBoard | null>(null);
  const [note, setNote] = useState('');
  const boardRef = useRef<RunBoard | null>(null);
  boardRef.current = board;

  const loadBoard = useCallback(async () => {
    if (!active || !classCode || !level) return;
    const reply = await classData<{ board?: RunBoard; error?: string }>(classCode, 'runBoard', { level });
    if (reply?.board) {
      setBoard(reply.board);
      setNote('');
    } else {
      setBoard(null);
      setNote(reply?.error ?? 'Die Liste ist gerade nicht erreichbar (oder die Leitung hat Ranglisten ausgeschaltet).');
    }
  }, [active, classCode, level]);

  useEffect(() => {
    if (open) void loadBoard();
  }, [open, loadBoard]);

  const onRunStart = useCallback(
    (startLevel: string) => {
      // Die Serverzeit des Starts melden; ohne Verbindung läuft der Lauf trotzdem, nur die Klasse bekommt ihn dann nicht.
      if (active && classCode) void classData(classCode, 'runStart', { level: startLevel });
    },
    [active, classCode],
  );

  const onRunFinish = useCallback(
    (run: WorldRunFinish) => {
      if (!active || !classCode) return;
      setLevel(run.level);
      // Nur melden, was die eigene Bestzeit in der Klasse verbessern kann (die Liste kennt nur diese).
      const mine = boardRef.current?.level === run.level ? boardRef.current.mine : null;
      if (mine && run.ms >= mine.ms) return;
      void classData<{ board?: RunBoard; error?: string }>(classCode, 'runSubmit', {
        level: run.level,
        ms: run.ms,
        respawns: run.respawns,
        replay: run.replay,
        checkpoints: run.checkpoints,
      }).then((reply) => {
        if (reply?.board) {
          setBoard(reply.board);
          setNote('');
        } else setNote(reply?.error ?? 'Die Zeit konnte der Klasse nicht gemeldet werden.');
      });
    },
    [active, classCode],
  );

  const hooks = useMemo<WorldRunHooks | undefined>(() => (active ? { onRunStart, onRunFinish } : undefined), [active, onRunStart, onRunFinish]);

  if (!active || !levels) return { hooks: undefined, panel: null };

  const panel = (
    <div className="bub-world-klassenliste" data-action="klassenliste">
      <KnsButton size="m" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        Klassenliste
      </KnsButton>
      {open && (
        <KnsSection title="Klassenliste" hint="Beste Zeiten deiner Klasse (nur Einzelläufe).">
          {classes.length > 1 && (
            <select aria-label="Klasse" value={classCode ?? ''} onChange={(e) => setClassCode(e.target.value)}>
              {classes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {levels.length > 1 && (
            <select aria-label="Strecke" value={level} onChange={(e) => setLevel(e.target.value)}>
              {levels.map((l) => (
                <option key={l.level} value={l.level}>
                  {l.label}
                </option>
              ))}
            </select>
          )}
          {board && board.entries.length > 0 ? (
            <ol className="bub-world-klassenliste-list">
              {board.entries.map((e) => (
                <li key={e.id} data-me={e.me || undefined}>
                  {e.avatar} {e.name}: <strong>{formatRunTime(e.ms)}</strong>
                  {e.suspicious && ' (wird geprüft)'}
                </li>
              ))}
            </ol>
          ) : (
            <p>{note || 'Noch keine Zeit in der Klasse.'}</p>
          )}
          {board?.mine && board.mine.rank > board.entries.length && (
            <p>
              Du: Platz {board.mine.rank}, <strong>{formatRunTime(board.mine.ms)}</strong>
            </p>
          )}
        </KnsSection>
      )}
    </div>
  );
  return { hooks, panel };
}
