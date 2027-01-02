import { buildGeberFigure, figurEffekte, figureStyle, GEBER, isDrawnStyle, ruesteFigur } from '@brett-und-blatt/figur3d';
import type { Geste } from '@brett-und-blatt/figur3d/geber';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { Vector3, type Group } from 'three';
import { ansichtenDerHoehen, ansichtenVon, feldBlock, gleicheAnsicht, neueHoehen, type Ansichten, type Feld } from '../ansichten';
import { BAUTEN, BIBER, biberTipp, GESCHAFFT, LOB, NOCH_EINER, ZU_HOCH } from '../ansichtenBiber';

/* Oberfläche zu „Drei Ansichten“: Markierung am Boden und Baumeister Biber (3D) und eine kleine Tafel mit den Plänen. */

const VORNE = '#2f8f4e';
const RECHTS = '#d9772b';
const TAFELN = [
  { id: 'vorne', name: 'Von vorne', farbe: VORNE },
  { id: 'rechts', name: 'Von rechts', farbe: RECHTS },
  { id: 'oben', name: 'Von oben', farbe: '#6b5b45' },
] as const;

/** Rahmen und Gitter am Boden; die grüne Kante ist vorne, die orange rechts. */
export function AnsichtenFeld({ feld }: { feld: Feld }) {
  // Ecken in Weltkoordinaten: Blockmitte plus halbe Schritte nach vorne und rechts.
  const ecke = (u: number, d: number): [number, number, number] => {
    const [x, y, z] = feld.origin;
    const [vx, vz] = feld.vor;
    return [x + 0.5 - vz * (u - 0.5) + vx * (d - 0.5), y + 0.03, z + 0.5 + vx * (u - 0.5) + vz * (d - 0.5)];
  };
  const strich = (a: [number, number, number], b: [number, number, number], farbe: string, breite: number, key: string) => {
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    return (
      <mesh key={key} position={[(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2]}>
        <boxGeometry args={[Math.abs(dx) + breite, 0.02, Math.abs(dz) + breite]} />
        <meshBasicMaterial color={farbe} />
      </mesh>
    );
  };
  return (
    <group>
      {[0, 1, 2, 3].flatMap((i) => [strich(ecke(i, 0), ecke(i, 3), '#fff4d6', 0.05, `u${i}`), strich(ecke(0, i), ecke(3, i), '#fff4d6', 0.05, `d${i}`)])}
      {strich(ecke(0, 0), ecke(3, 0), VORNE, 0.16, 'vorne')}
      {strich(ecke(3, 0), ecke(3, 3), RECHTS, 0.16, 'rechts')}
    </group>
  );
}

function Bild({ zellen, name }: { zellen: boolean[][]; name: string }) {
  return (
    <span className="kzl-ansicht-bild" role="img" aria-label={`${name}: ${zellen.map((z) => z.map((v) => (v ? 'belegt' : 'leer')).join(' ')).join(', ')}`}>
      {zellen.flatMap((zeile, r) => zeile.map((v, c) => <i key={`${r},${c}`} className={v ? 'an' : undefined} />))}
    </span>
  );
}

/** Baumeister Biber steht links neben dem Feld, schaut zu einem her, winkt und freut sich mit. */
export function Biber({ feld, jubel }: { feld: Feld; jubel: boolean }) {
  const halter = useRef<Group>(null);
  const figur = useRef<ReturnType<typeof buildGeberFigure> | null>(null);
  const geste = useRef<{ name: Geste; start: number | null }>({ name: 'winken', start: null });
  const [auge] = useState(() => new Vector3());
  const [x, y, z] = feldBlock(feld, -2, 0, 3);

  useEffect(() => {
    const gruppe = halter.current;
    if (!gruppe) return;
    const stil = figureStyle();
    const figure = buildGeberFigure('biber', isDrawnStyle(stil) ? stil : 'sticker', false);
    // Meter je Einheit wie bei den Gebern in Mutschelbach.
    const mass = 0.053 * GEBER.biber.groesse;
    figure.root.scale.setScalar(mass);
    figure.root.position.y = -Math.max(0, figure.bounds.min.y) * mass;
    ruesteFigur(figure.root, figurEffekte());
    figure.pose('stehen', 0);
    figur.current = figure;
    gruppe.add(figure.root);
    return () => {
      gruppe.remove(figure.root);
      figure.dispose();
      figur.current = null;
    };
  }, []);
  useEffect(() => {
    if (jubel) geste.current = { name: 'jubeln', start: null };
  }, [jubel]);

  useFrame(({ camera, clock }) => {
    const gruppe = halter.current;
    const figure = figur.current;
    if (!gruppe || !figure) return;
    camera.getWorldPosition(auge);
    gruppe.rotation.y = Math.atan2(auge.x - gruppe.position.x, auge.z - gruppe.position.z);
    const jetzt = clock.elapsedTime * 1000;
    const g = geste.current;
    g.start ??= jetzt;
    if (figure.pose(g.name, jetzt - g.start) && g.name !== 'stehen') geste.current = { name: 'stehen', start: null };
  });

  return <group ref={halter} position={[x + 0.5, y, z + 0.5]} />;
}

interface TafelProps {
  feld: Feld;
  /** Steht an der Stelle ein fester Block? */
  fest: (x: number, y: number, z: number) => boolean;
  /** Alle drei Ansichten stimmen (der Biber jubelt). */
  onPasst: (passt: boolean) => void;
  /** Liest eine Zeile des Bibers vor. */
  onSagt?: ((sprecher: string, satz: string) => void) | undefined;
}

export function AnsichtenTafel({ feld, fest, onPasst, onSagt }: TafelProps) {
  const [bau, setBau] = useState(1);
  const [ziel, setZiel] = useState(() => ansichtenDerHoehen(neueHoehen(Math.random, 1)));
  const [stand, setStand] = useState<{ bild: Ansichten; hoch: boolean } | null>(null);
  const [satz, setSatz] = useState<string>(BAUTEN[0]);
  const [offen, setOffen] = useState(true);
  const festRef = useRef(fest);
  festRef.current = fest;
  const sagtRef = useRef(onSagt);
  sagtRef.current = onSagt;
  /** Welche Ansichten beim letzten Nachsehen stimmten, und die zuletzt angetippte Stelle für den genaueren Tipp. */
  const stimmte = useRef<string[]>([]);
  const getippt = useRef('');

  // Nachsehen, was im Feld steht. Zweimal je Sekunde reicht zum Mitbauen.
  useEffect(() => {
    const lies = () => {
      const belegt = (u: number, h: number, d: number) => festRef.current(...feldBlock(feld, u, h, d));
      const bild = ansichtenVon(belegt);
      const hoch = [0, 1, 2].some((u) => [0, 1, 2].some((d) => belegt(u, 3, d)));
      setStand((alt) => (JSON.stringify(alt) === JSON.stringify({ bild, hoch }) ? alt : { bild, hoch }));
    };
    lies();
    const timer = window.setInterval(lies, 500);
    return () => window.clearInterval(timer);
  }, [feld]);

  const passt = Boolean(stand && !stand.hoch && TAFELN.every((t) => gleicheAnsicht(stand.bild[t.id], ziel[t.id])));
  useEffect(() => onPasst(passt), [passt]);

  // Der Biber meldet sich, wenn sich etwas tut: fertig, zu hoch oder eine Ansicht neu richtig.
  useEffect(() => {
    if (!stand) return;
    const richtig = TAFELN.filter((t) => gleicheAnsicht(stand.bild[t.id], ziel[t.id])).map((t) => t.id);
    const neu = richtig.find((id) => !stimmte.current.includes(id));
    stimmte.current = richtig;
    if (passt) setSatz(GESCHAFFT);
    else if (stand.hoch) setSatz(ZU_HOCH);
    else if (neu) setSatz(LOB[neu]);
  }, [stand, ziel]);

  useEffect(() => sagtRef.current?.(BIBER, satz), [satz]);

  const tipp = () => {
    if (!stand) return;
    const allgemein = biberTipp(stand.bild, ziel, false);
    const neu = getippt.current === allgemein ? biberTipp(stand.bild, ziel, true) : allgemein;
    getippt.current = allgemein;
    if (neu === satz) sagtRef.current?.(BIBER, satz);
    setSatz(neu);
  };
  const weiter = () => {
    const naechster = bau + 1;
    setBau(naechster);
    stimmte.current = [];
    getippt.current = '';
    setZiel(ansichtenDerHoehen(neueHoehen(Math.random, naechster)));
    setSatz(BAUTEN[naechster - 1] ?? NOCH_EINER);
  };

  return (
    <section className="kzl-ansichten" aria-label="Drei Ansichten">
      <button type="button" className="kzl-ansichten-kopf" aria-expanded={offen} onClick={() => setOffen(!offen)}>
        Drei Ansichten · Bau {bau} {passt ? '✓' : ''} {offen ? '▾' : '▸'}
      </button>
      {offen && (
        <>
          <div className="kzl-ansichten-reihe">
            {TAFELN.map((t) => (
              <span key={t.id} className="kzl-ansicht">
                <b style={{ borderColor: t.farbe }}>
                  {t.name} {stand && gleicheAnsicht(stand.bild[t.id], ziel[t.id]) ? '✓' : ''}
                </b>
                <Bild zellen={ziel[t.id]} name={t.name} />
              </span>
            ))}
          </div>
          <p role="status">
            <strong>Biber:</strong> {satz}
          </p>
          <div className="kzl-ansichten-knoepfe">
            {passt ? (
              <button type="button" className="kzl-btn" onClick={weiter}>
                Nächster Bau
              </button>
            ) : (
              <button type="button" className="kzl-btn" onClick={tipp}>
                Tipp
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
