import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { biomeAt, getVoxelBlockDef, hashVoxelSeed, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import type { SoundName } from '@brett-und-blatt/ui';
import type { WetterAnzeige } from './WorldWetter';
import type { LifeShared } from '../leben';
import { skyAt, type DaySync } from '../tageszeit';
import { UMGEBUNG_PRUEF_MS, istMorgen, Umgebungsklang, naechsteWasserDistanz, type UmgebungBiom } from '../umgebungsklang';

/*
 * Spielt die Umgebungsklänge (3.H, #1849/#1851): sammelt je Bild nur Biom, Tageszeit, Wasserabstand und nahe Tiere und
 * reicht sie an die reine Logik in `umgebungsklang.ts`. Zufall (`Math.random`) gibt es nur hier. Ohne Schalter wird die
 * Komponente gar nicht gezeichnet; beim Verlassen der Welt wird der Zeitplan verworfen (die Klänge sind Einzelaufrufe).
 */
export function WorldUmgebung({
  gridRef,
  playerPoseRef,
  life,
  tiereOn,
  dayNight,
  daySync,
  stillRef,
  wetterRef,
  onSound,
}: {
  gridRef: RefObject<VoxelWorldGrid>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  life: LifeShared | null;
  tiereOn: boolean;
  dayNight: boolean;
  daySync: DaySync;
  stillRef: RefObject<boolean>;
  /** Wetterzustand der Bühne (nur mit Wetter); fehlt oder `null`: kein Regen. */
  wetterRef?: RefObject<WetterAnzeige> | null;
  onSound?: (name: SoundName, opts?: { volume?: number }) => void;
}) {
  const logik = useMemo(() => new Umgebungsklang(), []);
  const geprueft = useRef(-1e9);
  const wasser = useRef<{ abstand: number | null; imWasser: boolean }>({ abstand: null, imWasser: false });
  const biom = useRef<UmgebungBiom>('wiese');

  useEffect(() => () => logik.reset(), [logik]);

  useFrame(() => {
    const grid = gridRef.current;
    const pose = playerPoseRef.current;
    if (!grid || !pose) return;
    const jetzt = Date.now();
    // Wasser, Biom und Tiere höchstens alle 400 ms prüfen; die Logik selbst ist billig.
    if (jetzt - geprueft.current >= UMGEBUNG_PRUEF_MS) {
      geprueft.current = jetzt;
      const istWasser = (x: number, y: number, z: number): boolean => grid.isInsideWorld(x, y, z) && getVoxelBlockDef(grid.getBlock(x, y, z)).liquid;
      const pos = pose.pos;
      wasser.current = {
        abstand: naechsteWasserDistanz(pos, istWasser),
        imWasser: istWasser(Math.floor(pos[0]), Math.floor(pos[1] + 0.4), Math.floor(pos[2])),
      };
      biom.current = grid.gen === 2 ? biomeAt(Math.floor(pos[0]), Math.floor(pos[2]), hashVoxelSeed(grid.seed)) : 'wiese';
    }
    const pos = pose.pos;
    const tiere = tiereOn && life
      ? life.visible.map((a) => ({ art: a.kind, abstand: Math.hypot(a.x - pos[0], a.z - pos[2]) }))
      : [];
    const still = stillRef.current === true || (typeof document !== 'undefined' && document.visibilityState === 'hidden');
    const phase = daySync.phase(jetzt);
    const z = wetterRef?.current?.zustand;
    const klaenge = logik.step(
      {
        jetztMs: jetzt,
        an: true,
        still,
        biom: biom.current,
        nacht: dayNight && skyAt(phase).night,
        morgen: dayNight && istMorgen(phase),
        regen: z && z.art === 'regen' && !z.schnee ? z.staerke : 0,
        wasserAbstand: wasser.current.abstand,
        imWasser: wasser.current.imWasser,
        tiere,
      },
      Math.random,
    );
    for (const k of klaenge) onSound?.(k.name, { volume: k.volume });
  });
  return null;
}
