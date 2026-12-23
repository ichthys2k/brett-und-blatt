/*
 * Eigene Tafel in Einrichtung und Lobby wählen. Die Tafeln liegen nur auf diesem Gerät; die Wahl geht als Wert der verborgenen
 * Option `tafel` in die Partie (online an den Server, zurück kommt nur Titel und Größe).
 */
import { useEffect, useState } from 'react';
import { boardProblem, boardSummary, decodeBoard, encodeBoard } from '../boards';
import { loadBoards, takePendingBoard } from '../boardStore';
import { mediaIdsOf } from '../media';

export function BoardPicker({ value, setOption }: { value: unknown; setOption: (id: string, value: string) => void }) {
  const [boards] = useState(loadBoards);
  const playable = boards.filter((board) => !boardProblem(board));
  const summary = boardSummary(value);
  // Online kommt nur die Kurzform zurück; dann zählt die gleichnamige Tafel auf diesem Gerät.
  const chosen = decodeBoard(value) ?? (summary ? boards.find((b) => b.title === summary.title) : undefined);
  const files = chosen ? mediaIdsOf([chosen]).length : 0;

  useEffect(() => {
    const pending = takePendingBoard();
    const board = pending ? playable.find((b) => b.id === pending) : undefined;
    if (board) setOption('tafel', encodeBoard(board));
    // Nur beim Öffnen: die vom Editor vorgemerkte Tafel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <fieldset className="space-y-2 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm">Eigene Tafel</legend>
      {summary && (
        <p className="flex items-center justify-between gap-2 text-sm">
          <span>
            Es spielt: <strong>{summary.title}</strong> ({summary.categories} {summary.categories === 1 ? 'Kategorie' : 'Kategorien'}, {summary.questions} {summary.questions === 1 ? 'Frage' : 'Fragen'}
            {summary.actions ? `, ${summary.actions} ${summary.actions === 1 ? 'Aktion' : 'Aktionen'}` : ''})
          </span>
          <button type="button" className="text-muted underline" onClick={() => setOption('tafel', '')}>
            Nicht verwenden
          </button>
        </p>
      )}
      {files > 0 && <p className="text-sm text-muted">Bilder, Ton und Video laufen nur auf diesem Gerät. Bitte hier die Tafel zeigen.</p>}
      {playable.length > 0 && (
        <select
          className="min-h-11 w-full rounded-xl border border-line bg-surface px-3"
          aria-label="Eigene Tafel wählen"
          value=""
          onChange={(event) => {
            const board = playable.find((b) => b.id === event.target.value);
            if (board) setOption('tafel', encodeBoard(board));
          }}
        >
          <option value="">{summary ? 'Andere Tafel wählen …' : 'Tafel wählen …'}</option>
          {playable.map((board) => (
            <option key={board.id} value={board.id}>
              {board.title || 'Ohne Titel'}
            </option>
          ))}
        </select>
      )}
      <a className="inline-block min-h-11 content-center text-sm underline" href="#/tafeln">
        {boards.length ? 'Eigene Tafeln bearbeiten' : 'Eigene Tafel bauen oder einlesen'}
      </a>
    </fieldset>
  );
}
