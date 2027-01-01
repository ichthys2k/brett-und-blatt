import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Vector3 } from 'three';
import { ansichtenDerHoehen, ansichtenVon, feldBlock, feldSuchen, gleicheAnsicht, neueHoehen, type Ansichten, type Feld } from '../ansichten';

/* Oberfläche zu „Drei Ansichten“: Markierung am Boden (3D) und eine kleine Tafel mit den Vorgaben. */

const VORNE = '#2f8f4e';
const RECHTS = '#d9772b';
const TAFELN = [
  { id: 'vorne', name: 'Von vorne', farbe: VORNE },
  { id: 'rechts', name: 'Von rechts', farbe: RECHTS },
  { id: 'oben', name: 'Von oben', farbe: '#6b5b45' },
] as const;

/** Merkt sich, wohin die Kamera schaut (x/z), damit das Feld dort steht, wohin das Kind sieht. */
export function Blickrichtung({ blickRef }: { blickRef: RefObject<[number, number]> }) {
  const dir = useRef(new Vector3());
  useFrame(({ camera }) => {
    camera.getWorldDirection(dir.current);
    blickRef.current[0] = dir.current.x;
    blickRef.current[1] = dir.current.z;
  });
  return null;
}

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

interface TafelProps {
  feld: Feld | null;
  onFeld: (feld: Feld | null) => void;
  /** Steht an der Stelle ein fester Block? */
  fest: (x: number, y: number, z: number) => boolean;
  posRef: RefObject<{ pos: readonly [number, number, number] }>;
  blickRef: RefObject<[number, number]>;
}

export function AnsichtenTafel({ feld, onFeld, fest, posRef, blickRef }: TafelProps) {
  const [ziel, setZiel] = useState(() => ansichtenDerHoehen(neueHoehen(Math.random)));
  const [stand, setStand] = useState<{ bild: Ansichten; hoch: boolean } | null>(null);
  const [hinweis, setHinweis] = useState('');
  const [offen, setOffen] = useState(true);
  const festRef = useRef(fest);
  festRef.current = fest;

  // Nachsehen, was im Feld steht. Zweimal je Sekunde reicht zum Mitbauen.
  useEffect(() => {
    if (!feld) {
      setStand(null);
      return;
    }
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

  const aufstellen = () => {
    const pose = posRef.current;
    const neu = feldSuchen(pose.pos, blickRef.current, festRef.current);
    if (!neu) {
      setHinweis('Hier ist nicht genug freier Platz. Geh ein Stück weiter und versuch es noch einmal.');
      return;
    }
    setHinweis('');
    onFeld(neu);
  };
  const passt = stand && !stand.hoch && TAFELN.every((t) => gleicheAnsicht(stand.bild[t.id], ziel[t.id]));

  return (
    <section className="kzl-ansichten" aria-label="Drei Ansichten">
      <button type="button" className="kzl-ansichten-kopf" aria-expanded={offen} onClick={() => setOffen(!offen)}>
        Drei Ansichten {passt ? '✓' : ''} {offen ? '▾' : '▸'}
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
            {hinweis ||
              (!feld
                ? 'Stell das Feld vor dir auf und baue darin.'
                : stand?.hoch
                  ? 'Zu hoch: höchstens drei Blöcke übereinander.'
                  : passt
                    ? 'Geschafft! Alle drei Ansichten stimmen.'
                    : 'Baue im Feld. Die grüne Kante ist vorne, die orange rechts.')}
          </p>
          <div className="kzl-ansichten-knoepfe">
            <button type="button" className="kzl-btn" onClick={aufstellen}>
              {feld ? 'Feld versetzen' : 'Feld hier aufstellen'}
            </button>
            <button type="button" className="kzl-btn" onClick={() => setZiel(ansichtenDerHoehen(neueHoehen(Math.random)))}>
              Neue Aufgabe
            </button>
          </div>
        </>
      )}
    </section>
  );
}
