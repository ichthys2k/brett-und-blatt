import type { WorldSlotData, WorldSlotMeta } from '@brett-und-blatt/online';
import { KnsButton, KnsSection, askAlert, askConfirm } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadClasses } from '../../lib/classes';
import { useFeature } from '../../lib/features';
import { GAME_SERVER } from '../../lib/server';
import {
  KLOETZCHEN_LOCAL_KEY,
  docTextFromSlotData,
  hasWorldSecret,
  listWorldSlotsOf,
  localAllowGuestsBuild,
  slotDataFromDocText,
  worldSlotRequest,
  type WorldSlotTarget,
} from '../../lib/worldSlots';

/*
 * Welt-Plätze in Klötzchenland (WA-I2, #1850): „Welt auf dem Server sichern / laden / löschen“ – nur mit Schalter
 * `welten-speichern`, nur allein (nicht im Raum) und nur mit Spieleserver. Plätze haben keine Namen, nur Nummer, Datum und
 * Größe. Ist der Schalter aus, aber der Pass hat früher gesichert, bleibt „Alle meine Server-Welten löschen“ erreichbar.
 */

const WORLDS_WITH_SLOTS = new Set(['kloetzchenland']);
const PASS_TARGET = 'pass';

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
  const [max, setMax] = useState(3);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const applies = WORLDS_WITH_SLOTS.has(worldId) && !code && Boolean(GAME_SERVER);

  const refresh = useCallback(async () => {
    if (!on) return;
    const list = await listWorldSlotsOf(target);
    if ('error' in list) {
      setSlots([]);
      setNote(list.error);
    } else {
      setSlots(list.slots);
      setMax(list.max);
      setNote('');
    }
  }, [on, target]);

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
      const data = slotDataFromDocText(window.localStorage.getItem(KLOETZCHEN_LOCAL_KEY));
      if (!data) return void setNote('Hier gibt es noch keine gebaute Welt zum Sichern.');
      if ('error' in data) return void setNote(data.error);
      const reply = await worldSlotRequest(target, { action: 'worldSave', slot, world: worldId, ...data });
      setNote(reply?.ok ? `Auf Platz ${slot + 1} gesichert.` : String(reply?.value.error ?? 'Sichern hat nicht geklappt.'));
      await refresh();
    });

  const loadFrom = (slot: number) =>
    run(async () => {
      if (!(await askConfirm({ title: `Welt von Platz ${slot + 1} laden?`, text: 'Die Welt auf diesem Gerät wird durch die gesicherte ersetzt.' }))) return;
      const reply = await worldSlotRequest(target, { action: 'worldLoad', slot });
      const world = reply?.ok ? (reply.value.world as WorldSlotData | undefined) : undefined;
      if (!world) return void setNote(String(reply?.value.error ?? 'Laden hat nicht geklappt.'));
      try {
        const raw = window.localStorage.getItem(KLOETZCHEN_LOCAL_KEY);
        window.localStorage.setItem(KLOETZCHEN_LOCAL_KEY, docTextFromSlotData(world, localAllowGuestsBuild(raw)));
      } catch {
        return void setNote('Diese Welt passt nicht in den Speicher dieses Geräts.');
      }
      setNote(`Welt von Platz ${slot + 1} geladen.`);
      setOpen(false);
      onLoaded();
    });

  const remove = (slot: number) =>
    run(async () => {
      if (!(await askConfirm({ title: `Platz ${slot + 1} löschen?`, text: 'Die Welt wird auf dem Server gelöscht. Auf diesem Gerät bleibt sie.' }))) return;
      const reply = await worldSlotRequest(target, { action: 'worldDelete', slot });
      setNote(reply?.ok ? `Platz ${slot + 1} ist leer.` : String(reply?.value.error ?? 'Löschen hat nicht geklappt.'));
      await refresh();
    });

  const removeAll = () =>
    run(async () => {
      if (!(await askConfirm({ title: 'Alle deine Server-Welten löschen?', text: 'Alle Plätze dieses Passes werden auf dem Server gelöscht.' }))) return;
      const reply = await worldSlotRequest({ kind: 'pass' }, { action: 'worldDeleteAll' });
      if (reply?.ok) {
        setSlots([]);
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
        <KnsSection title="Welt auf dem Server" hint="Sichern, laden oder löschen. Gespeichert werden nur die Blöcke und Kisten.">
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
                      Platz {slot + 1}: {meta ? `${when(meta.at)}, ${meta.chunks} Gegenden` : 'leer'}
                    </span>
                    <KnsButton size="m" disabled={busy} onClick={() => void saveTo(slot, Boolean(meta))}>
                      Sichern
                    </KnsButton>
                    {meta && (
                      <KnsButton size="m" disabled={busy} onClick={() => void loadFrom(slot)}>
                        Laden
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
