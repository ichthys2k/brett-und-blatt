import type { WorldSlotData, WorldSlotMeta } from '@brett-und-blatt/online';
import { KnsButton, KnsSection, askAlert, askConfirm } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadClasses } from '../../lib/classes';
import { useFeature } from '../../lib/features';
import { GAME_SERVER } from '../../lib/server';
import {
  readLocalWorldText,
  writeLocalWorldText,
  docTextFromSlotData,
  hasWorldSecret,
  listWorldSlotsOf,
  localAllowGuestsBuild,
  slotDataFromDocText,
  worldSlotRequest,
  type WorldSlotTarget,
  deleteAllPassWorlds,
} from '../../lib/worldSlots';
import { loadWorldKeys } from '../../lib/worldKeys';
import { pullWorldKeys } from '../../lib/worldKeysSync';
import { passSyncSoon } from '../../lib/playerPass';
import { loadWorldLink, localWorldSafe, markWorldSeen, newWorldOnSlot, playElsewhere, playSlot } from '../../lib/worldSync';
import { inWorldQueue, runWorldSync, worldSyncPass } from './useWorldSync';
import { GeteilteWelten } from './GeteilteWelten';
import { askSharedName } from './askSharedName';
import { activeShared, createShared, playShared, syncShared } from '../../lib/sharedWorlds';

/*
 * Welt-Plätze in Klötzchenland (WA-I2, #1850): „Welt auf dem Server sichern / laden / löschen“ – nur mit Schalter
 * `welten-speichern`, nur allein (nicht im Raum) und nur mit Spieleserver. Plätze haben keine Namen, nur Nummer, Datum und
 * Größe. Ist der Schalter aus, aber der Pass hat früher gesichert, bleibt „Alle meine Server-Welten löschen“ erreichbar.
 *
 * Mit Pass gleichen sich die eigenen Plätze von selbst ab (`lib/worldSync.ts`): Dann wählt man hier nur, auf welchem Platz
 * gespielt wird. Ohne Pass (und für die Klassenwelt) wird wie bisher von Hand gesichert und geladen.
 */

const WORLDS_WITH_SLOTS = new Set(['kloetzchenland']);
const PASS_TARGET = 'pass';

const areas = (n: number) => (n === 1 ? '1 Gegend' : `${n} Gegenden`);
const when = (at: number) => new Date(at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

export function useWeltPlaetze(worldId: string, code: string | null | undefined, onLoaded: () => void): ReactNode {
  const classes = useMemo(() => loadClasses(), []);
  const [targetKey, setTargetKey] = useState<string>(PASS_TARGET);
  const classCode = targetKey === PASS_TARGET ? null : targetKey;
  const passOn = useFeature('welten-speichern');
  const classOn = useFeature('welten-speichern', classCode);
  const on = classCode ? classOn : passOn;
  const target = useMemo<WorldSlotTarget>(() => (classCode ? { kind: 'class', code: classCode } : { kind: 'pass' }), [classCode]);
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<WorldSlotMeta[]>([]);
  const [max, setMax] = useState(10);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sharedRound, setSharedRound] = useState(0);
  // Weitere Welt-Kisten desselben Passes (zwei Geräte haben getrennt gesichert): ansehen, laden, löschen.
  const [more, setMore] = useState<{ secret: string; slots: WorldSlotMeta[] }[]>([]);
  const applies = WORLDS_WITH_SLOTS.has(worldId) && !code && Boolean(GAME_SERVER);
  const auto = applies && passOn && !classCode && worldSyncPass() !== null;
  const current = auto ? loadWorldLink()?.slot ?? null : null;
  const shareOn = useFeature('welten-teilen') && auto;

  const refresh = useCallback(async () => {
    if (!on) return;
    if (target.kind === 'pass') await pullWorldKeys();
    // Erst den Stand dieses Geräts sichern, damit die Liste ihn zeigt.
    if (auto) {
      const synced = await runWorldSync(() => false);
      if (synced?.note) setNote(synced.note);
    }
    const list = await listWorldSlotsOf(target);
    if ('error' in list) {
      setSlots([]);
      setNote(list.error);
    } else {
      setSlots(list.slots);
      setMax(list.max);
    }
    const others: { secret: string; slots: WorldSlotMeta[] }[] = [];
    if (target.kind === 'pass') {
      for (const secret of loadWorldKeys().keys.slice(1)) {
        const found = await listWorldSlotsOf({ kind: 'pass', secret });
        if ('error' in found) setNote(found.error);
        else if (found.slots.length > 0) others.push({ secret, slots: found.slots });
      }
    }
    setMore(others);
  }, [on, target, auto]);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  const run = useCallback(async (job: () => Promise<void>) => {
    setBusy(true);
    try {
      await job();
    } finally {
      setBusy(false);
    }
  }, []);

  const saveTo = (slot: number, taken: boolean) =>
    run(async () => {
      if (taken && !(await askConfirm({ title: `Platz ${slot + 1} überschreiben?`, text: 'Die Welt, die dort liegt, wird durch diese ersetzt.' }))) return;
      const data = slotDataFromDocText(readLocalWorldText());
      if (!data) return void setNote('Hier gibt es noch keine gebaute Welt zum Sichern.');
      if ('error' in data) return void setNote(data.error);
      const reply = await worldSlotRequest(target, { action: 'worldSave', slot, world: worldId, ...data });
      if (reply?.ok && target.kind === 'pass') {
        passSyncSoon(0);
        const saved = reply.value.saved as { at?: number } | undefined;
        if (auto && typeof saved?.at === 'number') markWorldSeen(saved.at);
      }
      setNote(reply?.ok ? `Auf Platz ${slot + 1} gesichert.` : String(reply?.value.error ?? 'Sichern hat nicht geklappt.'));
      await refresh();
    });

  /** Vor einem Wechsel muss die Welt des Geräts sicher auf dem Server liegen. */
  const secureCurrent = async (): Promise<boolean> => {
    if (activeShared()) {
      const shared = await inWorldQueue(() => syncShared(() => false));
      if (shared.safe) return true;
      setNote('Was du in der geteilten Welt gebaut hast, ließ sich noch nicht sichern. Deshalb wird nicht gewechselt.');
      return false;
    }
    const synced = await runWorldSync(() => false);
    if (synced && !synced.offline && localWorldSafe()) return true;
    setNote(synced?.note ?? 'Deine jetzige Welt ließ sich noch nicht sichern. Deshalb wird nicht gewechselt.');
    return false;
  };

  const switched = (text: string) => {
    setNote(text);
    setOpen(false);
    onLoaded();
  };

  const seen = () => slots.reduce((max, s) => Math.max(max, s.at), 0);

  const play = (slot: number) =>
    run(async () => {
      if (!(await secureCurrent())) return;
      const reply = await worldSlotRequest(target, { action: 'worldLoad', slot, maxGen: 3 });
      const world = reply?.ok ? (reply.value.world as (WorldSlotData & { at: number }) | undefined) : undefined;
      if (!world) return void setNote(String(reply?.value.error ?? 'Laden hat nicht geklappt.'));
      try {
        await inWorldQueue(async () => playSlot(world, loadWorldKeys().keys[0] ?? '', slot, seen()));
      } catch {
        return void setNote('Diese Welt passt nicht in den Speicher dieses Geräts.');
      }
      switched(`Du spielst jetzt auf Platz ${slot + 1}.`);
    });

  const startNew = (slot: number) =>
    run(async () => {
      if (!(await askConfirm({ title: `Neue Welt auf Platz ${slot + 1}?`, text: 'Deine jetzige Welt bleibt auf ihrem Platz.' }))) return;
      if (!(await secureCurrent())) return;
      await inWorldQueue(async () => newWorldOnSlot(loadWorldKeys().keys[0] ?? '', slot, seen()));
      switched(`Neue Welt auf Platz ${slot + 1}.`);
    });

  const share = (slot: number) =>
    run(async () => {
      if (!(await askConfirm({ title: `Platz ${slot + 1} freigeben?`, text: 'Es entsteht eine geteilte Kopie dieser Welt. Wen du einladest, kann darin bauen, auch wenn du nicht da bist. Der Platz bleibt, wie er ist.' }))) return;
      await runWorldSync(() => false);
      const reply = await worldSlotRequest(target, { action: 'worldLoad', slot, maxGen: 3 });
      const world = reply?.ok ? (reply.value.world as WorldSlotData | undefined) : undefined;
      if (!world) return void setNote(String(reply?.value.error ?? 'Freigeben hat nicht geklappt.'));
      const name = await askSharedName();
      if (!name) return;
      const made = await createShared(world, name);
      setNote('error' in made ? made.error : 'Freigegeben. Unten bei „Mit anderen bauen“ kannst du sie spielen und einladen.');
      setSharedRound((n) => n + 1);
    });

  const playTogether = async (id: string) => {
    if (!(await secureCurrent())) return;
    let played = false;
    try {
      played = await inWorldQueue(() => playShared(id));
    } catch {
      return void setNote('Diese Welt passt nicht in den Speicher dieses Geräts.');
    }
    if (!played) return void setNote('Die geteilte Welt ließ sich nicht laden.');
    switched('Du baust jetzt in der geteilten Welt.');
  };

  const loadFrom = (slot: number, from: WorldSlotTarget = target, mark: number | string = slot) =>
    run(async () => {
      if (!(await askConfirm({ title: from === target ? `Welt von Platz ${slot + 1} laden?` : 'Diese Welt laden?', text: 'Die Welt auf diesem Gerät wird durch die gesicherte ersetzt.' }))) return;
      const reply = await worldSlotRequest(from, { action: 'worldLoad', slot, maxGen: 3 });
      const world = reply?.ok ? (reply.value.world as WorldSlotData | undefined) : undefined;
      if (!world) return void setNote(String(reply?.value.error ?? 'Laden hat nicht geklappt.'));
      try {
        if (worldSyncPass() !== null && passOn) {
          if (!(await secureCurrent())) return;
          await inWorldQueue(async () => playElsewhere(world, loadWorldKeys().keys[0] ?? ''));
        } else writeLocalWorldText(docTextFromSlotData(world, localAllowGuestsBuild(readLocalWorldText())), world.gen, mark);
      } catch {
        return void setNote('Diese Welt passt nicht in den Speicher dieses Geräts.');
      }
      switched('Die Welt ist geladen.');
    });

  const remove = (slot: number, from: WorldSlotTarget = target) =>
    run(async () => {
      if (!(await askConfirm({ title: from === target ? `Platz ${slot + 1} löschen?` : 'Diese gesicherte Welt löschen?', text: 'Die Welt wird auf dem Server gelöscht. Auf diesem Gerät bleibt sie.' }))) return;
      const reply = await worldSlotRequest(from, { action: 'worldDelete', slot });
      setNote(reply?.ok ? (from === target ? `Platz ${slot + 1} ist leer.` : 'Gelöscht.') : String(reply?.value.error ?? 'Löschen hat nicht geklappt.'));
      await refresh();
    });

  const removeAll = () =>
    run(async () => {
      if (!(await askConfirm({ title: 'Alle deine Server-Welten löschen?', text: 'Alle Plätze dieses Passes werden auf dem Server gelöscht.' }))) return;
      await pullWorldKeys();
      const reply = await deleteAllPassWorlds();
      if (reply?.ok) {
        setSlots([]);
        setMore([]);
        await askAlert('Alle Server-Welten dieses Passes sind gelöscht.');
      } else setNote(String(reply?.value.error ?? 'Löschen hat nicht geklappt.'));
    });

  if (!applies) return null;
  // Schalter aus: nur noch löschen, was früher gesichert wurde (Löschen geht immer).
  if (!passOn && !classOn) {
    if (!hasWorldSecret()) return null;
    return (
      <div className="bub-world-plaetze" data-action="welt-plaetze">
        <KnsButton size="m" disabled={busy} onClick={() => void removeAll()}>
          Server-Welten löschen
        </KnsButton>
      </div>
    );
  }

  return (
    <div className="bub-world-plaetze" data-action="welt-plaetze">
      <KnsButton size="m" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        Welt-Plätze
      </KnsButton>
      {open && (
        <KnsSection
          title="Welt auf dem Server"
          hint={auto ? 'Deine Welt wird von selbst gesichert und geht mit deinem Pass auf andere Geräte. Gespeichert werden nur die Blöcke und Kisten.' : 'Sichern, laden oder löschen. Gespeichert werden nur die Blöcke und Kisten.'}
        >
          {classes.length > 0 && (
            <select aria-label="Wohin" value={targetKey} onChange={(e) => setTargetKey(e.target.value)}>
              <option value={PASS_TARGET}>Meine Plätze</option>
              {classes.map((c) => (
                <option key={c.code} value={c.code}>
                  Klassenwelt {c.name}
                </option>
              ))}
            </select>
          )}
          {!on ? (
            <p>Für diese Klasse ist das Speichern auf dem Server nicht eingeschaltet.</p>
          ) : (
            <ul className="bub-world-plaetze-list">
              {Array.from({ length: max }, (_, slot) => {
                const meta = slots.find((s) => s.slot === slot);
                return (
                  <li key={slot}>
                    <span>
                      Platz {slot + 1}: {meta ? `${when(meta.at)}, ${areas(meta.chunks)}` : 'leer'}
                      {current === slot ? ' · hier spielst du' : ''}
                    </span>
                    {auto && current !== slot && (
                      <KnsButton size="m" disabled={busy} onClick={() => void (meta ? play(slot) : startNew(slot))}>
                        {meta ? 'Spielen' : 'Neue Welt'}
                      </KnsButton>
                    )}
                    {(!auto || (!meta && current !== slot)) && (
                      <KnsButton size="m" disabled={busy} onClick={() => void saveTo(slot, Boolean(meta))}>
                        {auto ? 'Kopie hierher' : 'Sichern'}
                      </KnsButton>
                    )}
                    {!auto && meta && (
                      <KnsButton size="m" disabled={busy} onClick={() => void loadFrom(slot)}>
                        Laden
                      </KnsButton>
                    )}
                    {meta && shareOn && (
                      <KnsButton size="m" disabled={busy} onClick={() => void share(slot)}>
                        Freigeben
                      </KnsButton>
                    )}
                    {meta && (
                      <KnsButton size="m" disabled={busy} onClick={() => void remove(slot)}>
                        Löschen
                      </KnsButton>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {on && !classCode && more.length > 0 && (
            <>
              <p>Außerdem gesichert, weil zwei Geräte getrennt gesichert haben:</p>
              <ul className="bub-world-plaetze-list">
                {more.flatMap((box) =>
                  box.slots.map((meta) => (
                    <li key={`${box.secret}-${meta.slot}`}>
                      <span>
                        {when(meta.at)}, {areas(meta.chunks)}
                      </span>
                      <KnsButton size="m" disabled={busy} onClick={() => void loadFrom(meta.slot, { kind: 'pass', secret: box.secret }, `${meta.slot}-${box.secret.slice(0, 6)}`)}>
                        Laden
                      </KnsButton>
                      <KnsButton size="m" disabled={busy} onClick={() => void remove(meta.slot, { kind: 'pass', secret: box.secret })}>
                        Löschen
                      </KnsButton>
                    </li>
                  )),
                )}
              </ul>
            </>
          )}
          {shareOn && <GeteilteWelten key={sharedRound} busy={busy} run={run} onPlay={playTogether} onNote={setNote} />}
          {!classCode && hasWorldSecret() && (
            <KnsButton size="m" disabled={busy} onClick={() => void removeAll()}>
              Alle meine Server-Welten löschen
            </KnsButton>
          )}
          {note && <p role="status">{note}</p>}
        </KnsSection>
      )}
    </div>
  );
}
