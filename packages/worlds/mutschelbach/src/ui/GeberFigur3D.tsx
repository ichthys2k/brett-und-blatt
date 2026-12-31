import { fingerGeraet } from '@brett-und-blatt/welt3d/boden';
import { buildGeberFigure, figurEffekte, figureStyle, isDrawnStyle, ruesteFigur, type GeberKey, GEBER } from '@brett-und-blatt/figur3d';
import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { Vector3, type Group, type Object3D } from 'three';
import { bummelSchritt, bummelStart } from '../bummel';
import { darfFigurBauen } from './spaeter';

/*
 * Ein Questgeber, wie er in der Welt steht: Er atmet und blinzelt, dreht sich zu einem um, wenn man näher kommt, winkt zur
 * Begrüßung und nickt ab und zu. Weit weg wird er nicht gezeichnet, etwas näher steht er still; das schont kleine Geräte. Auf
 * der sparsamen Stufe sowie auf Handys und Tablets hat jedes Teil weniger Ecken: Am Marktplatz stehen ein Dutzend Geber zugleich im Bild.
 * In VR bleiben die Klötzchen (`figurenKloetze.ts`).
 */

/** Meter je Einheit der Figur: ein Erwachsener ist so knapp anderthalb Meter groß. */
const EINHEIT = 0.053;
const SICHT = 42;
const BEWEGT = 24;
const GRUSS = 7;
const WIEDER = 12;
const NICKEN_MS = 9000;
/** So nahe Geber werden immer sofort gebaut. */
const SOFORT = 20;

interface Teile {
  rand: Object3D | undefined;
  umriss: Object3D | undefined;
}

export interface GeberFigur3DProps {
  wer: GeberKey;
  x: number;
  y: number;
  z: number;
  /** Blickrichtung wie bei den Klötzchen: 0 schaut nach −x. */
  drehung?: number;
  /** Mit Angabe bummelt die Person um ihren Platz: Bodenhöhe, wo frei ist, sonst `null`. */
  boden?: ((x: number, z: number) => number | null) | undefined;
}

export function GeberFigur3D({ wer, x, y, z, drehung = 0, boden }: GeberFigur3DProps) {
  const { sparsam } = useGrafik();
  // Handys und Tablets: Die Geber waren dort gut ein Drittel aller Dreiecke, also einfacher gebaut und früher ohne Kontur.
  const [finger] = useState(fingerGeraet);
  const schlicht = sparsam || finger;
  const [ruhig] = useState(prefersReducedMotion);
  const [auge] = useState(() => new Vector3());
  const halter = useRef<Group>(null);
  const dreh = useRef<Group>(null);
  const figur = useRef<ReturnType<typeof buildGeberFigure> | null>(null);
  const teile = useRef<Teile>({ rand: undefined, umriss: undefined });
  const zustand = useRef({ geste: 'stehen', start: 0, zeit: 0, rest: 0, begruesst: false, naechstes: NICKEN_MS });
  const grund = drehung - Math.PI / 2;
  const bummel = useRef(bummelStart(x, z));
  // Gebaut wird erst, wer einmal in die Nähe kommt: Ferne Geber hielten sonst schwache Geräte beim Laden auf.
  const [nah, setNah] = useState(false);
  useEffect(() => {
    bummel.current = bummelStart(x, z);
    halter.current?.position.set(x, y, z);
    dreh.current?.position.set(0, 0, 0);
  }, [x, y, z]);

  useEffect(() => {
    const gruppe = dreh.current;
    if (!gruppe || !nah) return;
    const stil = figureStyle();
    const figure = buildGeberFigure(wer, isDrawnStyle(stil) ? stil : 'sticker', schlicht);
    const mass = EINHEIT * GEBER[wer].groesse;
    figure.root.scale.setScalar(mass);
    // Vögel stehen in den Daten etwas über dem Nullpunkt.
    figure.root.position.y = -Math.max(0, figure.bounds.min.y) * mass;
    ruesteFigur(figure.root, figurEffekte());
    figure.pose('stehen', 0);
    teile.current = { rand: figure.root.getObjectByName('figur.rand.umriss'), umriss: figure.root.getObjectByName('figur.umriss') };
    figur.current = figure;
    gruppe.add(figure.root);
    return () => {
      gruppe.remove(figure.root);
      figure.dispose();
      figur.current = null;
    };
  }, [wer, schlicht, nah]);

  useFrame(({ camera }, dt) => {
    camera.getWorldPosition(auge);
    const dx = auge.x - x;
    const dz = auge.z - z;
    const weg = Math.hypot(dx, dz);
    // Ferne Geber warten mit dem Testschalter `spaeter=1`, bis das Ladebild weg ist, und kommen dann einzeln.
    if (!nah && weg < SICHT + 8 && (weg < SOFORT || darfFigurBauen())) setNah(true);
    const figure = figur.current;
    if (!figure || !halter.current || !dreh.current) return;
    halter.current.visible = weg < SICHT;
    if (weg >= SICHT) return;
    if (teile.current.rand) teile.current.rand.visible = !schlicht && weg < 16;
    if (teile.current.umriss) teile.current.umriss.visible = weg < (sparsam ? 10 : finger ? 14 : 26);

    const s = zustand.current;
    const schritt = Math.min(dt, 0.1);
    // Bummeln: ein watschelnder Gang, solange niemand in der Nähe ist (nur in Sichtweite, die sich bewegt).
    let richtung: number | null = null;
    if (boden && !ruhig && weg < BEWEGT) {
      const b = bummel.current;
      richtung = bummelSchritt(b, [x, z], weg, schritt, (px, pz) => boden(px, pz) !== null);
      const hoehe = richtung === null && b.x === x && b.z === z ? y : (boden(b.x, b.z) ?? y);
      halter.current.position.set(b.x, hoehe, b.z);
      const phase = richtung === null ? 0 : performance.now() * 0.009;
      dreh.current.position.y = Math.abs(Math.sin(phase)) * 0.07;
      dreh.current.rotation.z = Math.sin(phase) * 0.07;
    }
    // Zu einem umdrehen, wenn man da ist.
    const ziel = richtung !== null ? richtung : weg < GRUSS && !ruhig ? Math.atan2(dx, dz) : grund;
    const winkel = Math.atan2(Math.sin(ziel - dreh.current.rotation.y), Math.cos(ziel - dreh.current.rotation.y));
    dreh.current.rotation.y += winkel * (1 - Math.exp(-schritt * 5));

    if (ruhig || weg >= BEWEGT) return;
    s.zeit += schritt * 1000;
    s.rest += schritt * 1000;
    // 30 Bilder je Sekunde reichen für Atmen und Winken.
    if (s.rest < 32) return;
    s.rest = 0;
    if (weg < GRUSS && !s.begruesst) {
      s.begruesst = true;
      s.geste = 'winken';
      s.start = s.zeit;
      s.naechstes = s.zeit + NICKEN_MS;
    } else if (weg > WIEDER) {
      s.begruesst = false;
    } else if (s.geste === 'stehen' && weg < WIEDER && s.zeit > s.naechstes) {
      s.geste = 'nicken';
      s.start = s.zeit;
      s.naechstes = s.zeit + NICKEN_MS;
    }
    const fertig = figure.pose(s.geste, s.zeit - s.start);
    if (fertig && s.geste !== 'stehen') {
      s.geste = 'stehen';
      s.start = s.zeit;
    }
  });

  return (
    <group ref={halter}>
      <group ref={dreh} rotation-y={grund} />
    </group>
  );
}
