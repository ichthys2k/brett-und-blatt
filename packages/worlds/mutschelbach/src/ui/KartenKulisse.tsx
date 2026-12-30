/*
 * Die Open World als Kulisse einer Figurenzauber-Runde: Gelände und Häuser rund um den Kartenort, so verschoben, dass
 * die Karte in ihren eigenen Maßen bleibt (Regeln, Server und Sicht ändern sich nicht). Ohne die Bäume am Albtrauf
 * (`Trauf`, `Forst`), stattdessen dieselben Kronen ohne Blende: Die Originale blenden nach der Kameralage in Weltmaßen.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { Kaesten } from '@brett-und-blatt/world-figurenzauber/karten';
import { useMemo, useRef } from 'react';
import { baueBiome } from '../biome';
import { BIOME } from '../biome/index';
import { fernOrte } from '../fernKacheln';
import { KARTEN_ORTE, type KartenOrt } from '../kartenorte';
import { aufKartenOrt } from '../kartenSperren';
import { buildWelt } from '../welt';
import { FlussWasser } from './FlussWasser';
import { Gelaende } from './Gelaende';
import { KARTEN_LOOKS } from './Kartenorte';
import { BaeumeUm } from './Trauf';

/** So weit um den Ort steht die Welt. */
const WEITE = 260;

function Umgebung({ ort }: { ort: KartenOrt }) {
  const [x, y, z] = ort.lage;
  const focus = useRef({ pos: ort.lage });
  const { relief, teile } = useMemo(() => {
    const welt = buildWelt();
    const alle = [...welt.teile, ...baueBiome(welt, BIOME).gross, ...fernOrte(welt).gross];
    return { relief: welt.relief, teile: alle.filter((t) => Math.hypot(t.pos[0] - x, t.pos[2] - z) < WEITE && !aufKartenOrt(t.pos[0], t.pos[2]) && hasKenneyModel(t)) };
  }, [x, z]);
  return (
    <group position={[-x, -y, -z]}>
      <Gelaende relief={relief} focusRef={focus} weite={WEITE} />
      <KenneyMerged placements={teile} cellSize={64} />
      <BaeumeUm relief={relief} x={x} z={z} weite={WEITE} frei={aufKartenOrt} />
      <FlussWasser schlicht />
    </group>
  );
}

/** Gibt es zu dieser Karte einen Platz in der Welt? */
export const hatKartenKulisse = (mapId: string): boolean => KARTEN_ORTE.some((o) => o.map.id === mapId);

export function KartenKulisse({ mapId }: { mapId: string }) {
  const ort = KARTEN_ORTE.find((o) => o.map.id === mapId);
  if (!ort) return null;
  return (
    <>
      <Umgebung ort={ort} />
      {/* Unterbau und Treppen, die nur in der Welt zur Karte gehören. */}
      <Kaesten map={{ ...ort.map, ladders: [], winches: [] }} view={{ winches: [] }} boxes={ort.zutaten} looks={KARTEN_LOOKS} />
    </>
  );
}
