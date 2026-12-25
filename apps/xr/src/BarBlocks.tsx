/**
 * Regeln und Rundenende in der Leiste am Bildschirm: dieselben Zeilen und Knöpfe wie im Fenster über dem
 * Tisch (`scene/lobby-options.ts`, `scene/round-end.ts`), als HTML.
 */
import type { AnyGameModule } from '@brett-und-blatt/engine';
import type { ClientMessage, GameMessage, RoomMessage } from '@brett-und-blatt/online';
import { useEffect, useState } from 'react';
import { gameChoicesFor, gameName } from './catalog';
import { loadGameModule } from './game-module';
import { hasSettings, optionsBlock, settingsSummary } from './scene/lobby-options';
import type { PanelBlock } from './scene/panel-extra';
import { roundEndBlock, type AfterState } from './scene/round-end';

type Send = (message: ClientMessage) => void;

function Block({ block }: { block: PanelBlock }) {
  return (
    <>
      {block.lines.map((line, i) => (
        <p key={i} role={i === 0 ? 'status' : undefined}>
          {line}
        </p>
      ))}
      {block.rows.map((row, r) => (
        <p key={r}>
          {row.map((b) => (
            <button key={b.label} type="button" aria-pressed={b.active} disabled={b.disabled} onClick={b.press}>
              {b.label}
            </button>
          ))}
        </p>
      ))}
    </>
  );
}

export function LobbySettingsBar({ room, host, send }: { room: RoomMessage; host: boolean; send: Send }) {
  const gameId = room.lobby.gameId;
  const [loaded, setLoaded] = useState<{ id: string; module: AnyGameModule | null } | null>(null);
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (!gameId) return;
    let alive = true;
    void loadGameModule(gameId).then((module) => alive && setLoaded({ id: gameId, module }));
    return () => {
      alive = false;
    };
  }, [gameId]);
  const module = loaded && loaded.id === gameId ? loaded.module : null;
  if (!module) return null;
  if (!host) return <Block block={{ lines: settingsSummary(module, room), rows: [] }} />;
  return hasSettings(module, room.lobby.options, Boolean(room.match)) ? <Block block={optionsBlock(module, room, page, setPage, send)} /> : null;
}

export function ResultBar({ room, game, you, after, send }: { room: RoomMessage; game: GameMessage; you: string | null; after: AfterState | null; send: Send }) {
  const [choosing, setChoosing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!after) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [after]);
  return (
    <>
      <Block block={roundEndBlock({ room, game, you, after, now, send, onChooseGame: () => setChoosing(true), gameName })} />
      {choosing && after && (
        <label>
          Spiel vorschlagen
          <select
            value=""
            onChange={(e) => {
              send({ type: 'afterPropose', gameId: e.target.value });
              setChoosing(false);
            }}
          >
            <option value="" disabled>
              wählen …
            </option>
            {gameChoicesFor(room.noOwnTexts)
              .filter((g) => g.id !== game.gameId)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
          </select>
        </label>
      )}
    </>
  );
}
