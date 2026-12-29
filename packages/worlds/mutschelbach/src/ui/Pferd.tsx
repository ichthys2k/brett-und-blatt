/* Zeichnet das Reitpferd und sagt der Figur, wo der Sattel gerade ist. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Vector3 } from 'three';
import type { ReitSitz } from '@brett-und-blatt/welt3d';
import { FELLE, SAETTEL } from '../pferd/akte';
import { gangBei, STEIG_DAUER } from '../pferd/reiten';
import { haltung, steigHaltung } from '../pferd/haltung';
import { GELENK_ORT, PFERD_SITZ, PFERD_TIERSITZ, pferdGeometrie, pferdKoerper } from './pferdModell';
import type { PferdSzene } from './usePferd';

/** Wie rasch die Gelenke der Haltung folgen (weiche Übergänge zwischen den Gangarten). */
const RATE = 22;
/** So weit hinter der Mitte stehen die Hinterhufe. */
const HUFE = 0.6;

export function Reitpferd({ pferd, sitze }: { pferd: PferdSzene; sitze: RefObject<Map<string, ReitSitz>> }) {
  const { fell, sattel } = pferd.akte;
  const geometrie = useMemo(() => pferdGeometrie({ ...FELLE[fell]!, decke: SAETTEL[sattel]!.farbe }), [fell, sattel]);
  const koerper = useMemo(() => pferdKoerper(geometrie), [geometrie]);
  useEffect(
    () => () => {
      koerper.mesh.skeleton.dispose();
      geometrie.dispose();
    },
    [koerper, geometrie],
  );
  const zeit = useRef(0);
  const v = useMemo(() => new Vector3(), []);
  // Nach der Szene (-1), vor den Figuren (0): So sitzt die Figur ohne Nachlauf im Sattel.
  useFrame((_, dtRoh) => {
    const dt = Math.min(dtRoh, 0.1);
    zeit.current += dt;
    const { p, beritten } = pferd.ref.current;
    const { mesh, gelenke } = koerper;
    mesh.visible = p !== null;
    if (!p) return;
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.set(0, p.yaw, 0);
    // Steigen: hoch und wieder herunter, um die Hinterhufe gedreht.
    const hoch = p.steigt > 0 ? Math.sin(Math.PI * (1 - p.steigt / STEIG_DAUER)) : 0;
    const h = hoch > 0 ? steigHaltung(hoch) : haltung(gangBei(p.v), p.takt, zeit.current, p.luft, !beritten);
    const k = 1 - Math.exp(-dt * RATE);
    const dreh = (g: keyof typeof gelenke, x: number) => {
      gelenke[g].rotation.x += (x - gelenke[g].rotation.x) * k;
    };
    dreh('lh', h.beine.lh[0]);
    dreh('lhu', h.beine.lh[1]);
    dreh('lv', h.beine.lv[0]);
    dreh('lvu', h.beine.lv[1]);
    dreh('rh', h.beine.rh[0]);
    dreh('rhu', h.beine.rh[1]);
    dreh('rv', h.beine.rv[0]);
    dreh('rvu', h.beine.rv[1]);
    dreh('hals', h.hals);
    dreh('kopf', h.kopf);
    dreh('schweif', h.schweif);
    // Am Hang neigt sich das ganze Pferd, der Rumpf wippt darüber.
    const wurzel = gelenke.wurzel;
    const auf = hoch * 0.75;
    wurzel.rotation.x = -p.neigung - auf;
    wurzel.position.set(0, HUFE * Math.sin(auf), HUFE * (Math.cos(auf) - 1));
    wurzel.rotation.z = p.rolle;
    dreh('rumpf', -h.nicken);
    gelenke.rumpf.position.y = GELENK_ORT('rumpf')[1] + h.wippen;
    if (beritten) {
      mesh.updateMatrixWorld(true);
      let sitz = sitze.current?.get('ich');
      if (!sitz) sitze.current?.set('ich', (sitz = { pos: [0, 0, 0], tier: [0, 0, 0], yaw: 0, neigung: 0, rolle: 0 }));
      if (sitz) {
        const ab = GELENK_ORT('rumpf');
        gelenke.rumpf.localToWorld(v.set(PFERD_SITZ[0] - ab[0], PFERD_SITZ[1] - ab[1], PFERD_SITZ[2] - ab[2])).toArray(sitz.pos);
        gelenke.rumpf.localToWorld(v.set(PFERD_TIERSITZ[0] - ab[0], PFERD_TIERSITZ[1] - ab[1], PFERD_TIERSITZ[2] - ab[2])).toArray(sitz.tier);
        sitz.yaw = p.yaw;
        sitz.neigung = -(p.neigung + h.nicken * 0.5 + auf * 0.7);
        sitz.rolle = p.rolle;
      }
    }
  }, -0.5);
  return <primitive object={koerper.mesh} />;
}
