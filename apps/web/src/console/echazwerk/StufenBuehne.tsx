/*
 * Was die Spielstufen in die Landschaft stellen: Sägebock (ab Stufe 2), Mühlkanal und Zahnräder an angetriebenen
 * Werkstätten (ab Stufe 3), Fähnchen an den Sortierweichen und den Esel, der zwischen zwei Häusern hin und her trottet.
 */
import { BUILDING, BUILDINGS } from '@brett-und-blatt/fabrik';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Group, Mesh, MeshLambertMaterial } from 'three';
import { FLAECHE, GLEIS_Z_AB } from './flaeche';
import type { HelferTeil } from './bauplan';
import { WARENFARBE, hausGeometrie } from './haeuser';
import { FALTEN_AB, epoche, fertigeHaeuser } from './stufe';
import type { Werk } from './werk';
import { BOCK, KANAL, PFULLINGEN, SPEC } from './zug';

const BREITE = FLAECHE.x1 - FLAECHE.x0;

function Kasten({ at, size, farbe, dreh }: { at: [number, number, number]; size: [number, number, number]; farbe: string; dreh?: [number, number, number] }) {
  return (
    <mesh position={at} rotation={dreh}>
      <boxGeometry args={size} />
      <meshLambertMaterial color={farbe} />
    </mesh>
  );
}

function Saegebock() {
  return (
    <group position={[FLAECHE.x0 + (BOCK % SPEC.width) + 1, 0, FLAECHE.z0 + Math.floor(BOCK / SPEC.width) + 1]}>
      {[-0.55, 0.55].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <Kasten at={[0, 0.45, 0]} size={[0.14, 1.2, 0.14]} farbe="#6b4424" dreh={[0.5, 0, 0]} />
          <Kasten at={[0, 0.45, 0]} size={[0.14, 1.2, 0.14]} farbe="#6b4424" dreh={[-0.5, 0, 0]} />
        </group>
      ))}
      <mesh position={[0, 0.95, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.28, 0.28, 1.9, 10]} />
        <meshLambertMaterial color="#a8774a" />
      </mesh>
      <Kasten at={[0.1, 1.45, 0]} size={[0.05, 0.55, 0.9]} farbe="#c6ccd4" dreh={[0.15, 0, 0]} />
      <Kasten at={[0.1, 1.76, 0]} size={[0.1, 0.1, 1.15]} farbe="#c9502f" dreh={[0.15, 0, 0]} />
      {[0, 1, 2].map((i) => <Kasten key={i} at={[-0.2 + (i % 2) * 0.1, 0.08 + i * 0.13, 0.78]} size={[1.5, 0.11, 0.34]} farbe="#e3c088" />)}
    </group>
  );
}

function Muehlkanal() {
  const z = FLAECHE.z0 + KANAL + 1;
  const x = FLAECHE.x0 + BREITE / 2;
  return (
    <group>
      <mesh position={[x, 0.06, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[BREITE, 1.8]} />
        <meshLambertMaterial color="#3f8fd0" polygonOffset polygonOffsetUnits={-8} />
      </mesh>
      {[-1.02, 1.02].map((d) => <Kasten key={d} at={[x, 0.08, z + d]} size={[BREITE, 0.16, 0.18]} farbe="#a9a398" />)}
    </group>
  );
}

function Esel({ werk }: { werk: Werk }) {
  const figur = useRef<Group>(null);
  const last = useRef<(Mesh | null)[]>([]);
  const beine = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const g = figur.current;
    const e = werk.stand.stufe?.esel;
    if (!g) return;
    g.visible = Boolean(e);
    if (!e) return;
    const ort = (feld: number): [number, number] => [(feld % SPEC.width) + 1, Math.floor(feld / SPEC.width) + 3];
    const [a, b] = [ort(e.von), ort(e.nach)];
    const laeuft = e.phase === 'bringen' || e.phase === 'zurueck';
    const anteil = laeuft ? Math.max(0, Math.min(1, (werk.bildTakt() - e.seit) / Math.max(1, e.bis - e.seit))) : 0;
    const [von, nach] = e.phase === 'zurueck' ? [b, a] : [a, b];
    const [x, z] = laeuft ? [von[0] + (nach[0] - von[0]) * anteil, von[1] + (nach[1] - von[1]) * anteil] : e.phase === 'rast' ? b : a;
    g.position.set(FLAECHE.x0 + x, 0, FLAECHE.z0 + z);
    // Der Kopf zeigt nach +x.
    if (laeuft) g.rotation.y = Math.atan2(-(nach[1] - von[1]), nach[0] - von[0]);
    const schritt = laeuft && anteil < 1 ? Math.sin(clock.elapsedTime * 9) * 0.35 : 0;
    beine.current.forEach((bein, i) => bein && (bein.rotation.z = i % 3 === 0 ? schritt : -schritt));
    last.current.forEach((w, i) => {
      if (!w) return;
      w.visible = i < e.n;
      (w.material as MeshLambertMaterial).color.set(WARENFARBE[e.ware]!);
    });
  });
  return (
    <group ref={figur} scale={1.3} visible={false}>
      <Kasten at={[0, 0.82, 0]} size={[1.1, 0.52, 0.52]} farbe="#8d8a86" />
      {[[-0.4, -0.18], [-0.4, 0.18], [0.4, -0.18], [0.4, 0.18]].map(([x, z], i) => (
        <mesh key={i} ref={(m) => void (beine.current[i] = m)} position={[x!, 0.34, z!]}>
          <boxGeometry args={[0.16, 0.68, 0.14]} />
          <meshLambertMaterial color="#6f6c69" />
        </mesh>
      ))}
      <Kasten at={[0.62, 1.12, 0]} size={[0.26, 0.55, 0.28]} farbe="#8d8a86" dreh={[0, 0, -0.55]} />
      <Kasten at={[0.86, 1.34, 0]} size={[0.5, 0.3, 0.32]} farbe="#8d8a86" />
      <Kasten at={[1.1, 1.3, 0]} size={[0.14, 0.22, 0.3]} farbe="#efe9dd" />
      {[-0.11, 0.11].map((z) => <Kasten key={z} at={[0.74, 1.68, z]} size={[0.09, 0.42, 0.11]} farbe="#6f6c69" dreh={[z * 1.6, 0, 0]} />)}
      <Kasten at={[-0.62, 0.78, 0]} size={[0.08, 0.5, 0.08]} farbe="#4b4846" dreh={[0, 0, -0.35]} />
      <Kasten at={[-0.05, 1.11, 0]} size={[0.62, 0.08, 0.66]} farbe="#c9502f" />
      {[[-0.22, -0.34], [0.12, -0.34], [-0.22, 0.34], [0.12, 0.34]].map(([x, z], i) => (
        <mesh key={i} ref={(m) => void (last.current[i] = m)} position={[x!, 0.95, z!]} visible={false}>
          <boxGeometry args={[0.3, 0.32, 0.22]} />
          <meshLambertMaterial />
        </mesh>
      ))}
    </group>
  );
}

/** Die Güterbahn liegt am Nordrand, hinter der Straße mit den neuen Häusern. */
const GLEIS_Z = FLAECHE.z0 + GLEIS_Z_AB;
const BAHNHOF_X = FLAECHE.x0 + BREITE / 2;
/** So weit fährt der Zug aus dem Bild. */
const STRECKE = 90;

/**
 * Der Zug des angesehenen Orts: steht am Bahnhof, fährt nach Osten (Eningen liegt von Pfullingen aus dort) oder kommt von
 * dort an. Ein Zug je Richtung.
 */
function Gueterbahn({ werk, hier }: { werk: Werk; hier: number }) {
  const zuege = useRef<(Group | null)[]>([]);
  const fracht = useRef<(Mesh | null)[]>([]);
  const osten = hier === PFULLINGEN ? 1 : -1;
  useFrame(() => {
    const stadt = werk.stand.stufe?.stadt;
    const eigene = stadt?.orte.find((o) => o.ort === hier);
    const jetzt = werk.bildTakt();
    zuege.current.forEach((g, fremd) => {
      if (!g) return;
      // 0: der Zug dieses Orts, 1: der vom anderen.
      const zug = stadt?.zuege.find((z) => ((z.leer ? z.nach : z.von) === hier) === (fremd === 0));
      const anteil = zug ? Math.max(0, Math.min(1, (jetzt - zug.ab) / Math.max(1, zug.an - zug.ab))) : 0;
      const weg = !zug ? 0 : zug.nach === hier ? 1 - anteil : anteil;
      g.visible = zug ? weg * STRECKE * 2 < STRECKE * 1.5 : fremd === 0 && (eigene?.ware ?? -1) >= 0;
      g.position.x = BAHNHOF_X + osten * weg * STRECKE * 2;
      const ware = zug ? (zug.leer ? -1 : zug.ware) : -1;
      for (let i = 0; i < 3; i++) {
        const w = fracht.current[fremd * 3 + i];
        if (!w) continue;
        w.visible = ware >= 0;
        if (ware >= 0) (w.material as MeshLambertMaterial).color.set(WARENFARBE[ware]!);
      }
    });
  });
  return (
    <group>
      {[-0.6, 0.6].map((d) => <Kasten key={d} at={[BAHNHOF_X, 0.5, GLEIS_Z + d]} size={[STRECKE * 3, 0.14, 0.18]} farbe="#6d6a66" />)}
      {Array.from({ length: 90 }, (_, i) => <Kasten key={i} at={[BAHNHOF_X - STRECKE * 1.5 + i * 3, 0.38, GLEIS_Z]} size={[0.6, 0.12, 1.9]} farbe="#6b4424" />)}
      <Kasten at={[BAHNHOF_X, 0.18, GLEIS_Z + 2.1]} size={[16, 0.36, 2]} farbe="#b9b2a4" />
      {[0, 1].map((fremd) => (
        <group key={fremd} ref={(g) => void (zuege.current[fremd] = g)} position={[BAHNHOF_X, 0, GLEIS_Z]} visible={false}>
          <Kasten at={[5.4, 1.2, 0]} size={[2.6, 1.6, 1.5]} farbe={fremd ? '#2f5d8a' : '#c9502f'} />
          <Kasten at={[6.2, 2.4, 0]} size={[0.5, 0.9, 0.5]} farbe="#3a342e" />
          {[0, 1, 2].map((i) => (
            <group key={i} position={[2.2 - i * 3.2, 0, 0]}>
              <Kasten at={[0, 0.75, 0]} size={[2.7, 0.5, 1.5]} farbe="#8a5a32" />
              <mesh ref={(m) => void (fracht.current[fremd * 3 + i] = m)} position={[0, 1.4, 0]} visible={false}>
                <boxGeometry args={[2.1, 0.8, 1.1]} />
                <meshLambertMaterial />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Über jeder Sortierweiche steht ein Fähnchen in der Farbe der Ware, die geradeaus fährt. */
function Faehnchen({ werk }: { werk: Werk }) {
  const bau = useSyncExternalStore(werk.abonniere, () => werk.stand.bau);
  return (
    <group>
      {bau?.gebaeude.filter((b) => b.type === BUILDING.sorter && b.filter >= 0).map((b) => (
        <group key={b.id} position={[FLAECHE.x0 + (b.at % SPEC.width) + 0.5, 0, FLAECHE.z0 + Math.floor(b.at / SPEC.width) + 0.5]}>
          <Kasten at={[-0.36, 0.85, -0.36]} size={[0.08, 1.7, 0.08]} farbe="#5a3d28" />
          <Kasten at={[-0.06, 1.5, -0.36]} size={[0.56, 0.4, 0.08]} farbe={WARENFARBE[b.filter]!} />
        </group>
      ))}
    </group>
  );
}

/** Wo der Bauhelfer noch bauen will, stehen Geisterhäuser; er selbst wartet beim ersten und winkt. */
function Helfer({ teile }: { teile: readonly HelferTeil[] }) {
  const arm = useRef<Group>(null);
  const formen = useMemo(() => new Map([...new Set(teile.map((t) => t.type))].map((type) => [type, hausGeometrie(type, 0)])), [teile]);
  useEffect(() => () => formen.forEach((f) => f.dispose()), [formen]);
  useFrame(({ clock }) => arm.current && (arm.current.rotation.z = 2.4 + Math.sin(clock.elapsedTime * 3) * 0.3));
  const ort = (t: HelferTeil): [number, number] => [FLAECHE.x0 + (t.at % SPEC.width) + BUILDINGS[t.type]!.width / 2, FLAECHE.z0 + Math.floor(t.at / SPEC.width) + BUILDINGS[t.type]!.height / 2];
  const erst = teile[0];
  if (!erst) return null;
  const [hx, hz] = ort(erst);
  return (
    <group>
      {teile.map((t) => {
        const [x, z] = ort(t);
        return (
          <mesh key={`${t.nr}-${t.at}`} geometry={formen.get(t.type)} position={[x, 0.05, z]}>
            <meshBasicMaterial vertexColors transparent opacity={0.4} depthWrite={false} />
          </mesh>
        );
      })}
      <group position={[hx, 0, hz + BUILDINGS[erst.type]!.height / 2 + 0.6]} scale={1.5}>
        <Kasten at={[-0.14, 0.3, 0]} size={[0.18, 0.6, 0.2]} farbe="#4a3a2a" />
        <Kasten at={[0.14, 0.3, 0]} size={[0.18, 0.6, 0.2]} farbe="#4a3a2a" />
        <Kasten at={[0, 0.9, 0]} size={[0.56, 0.62, 0.34]} farbe="#2f7d6b" />
        <Kasten at={[0, 1.4, 0]} size={[0.36, 0.34, 0.34]} farbe="#f0c49a" />
        <Kasten at={[0, 1.64, 0]} size={[0.5, 0.14, 0.46]} farbe="#f0b23c" />
        <Kasten at={[-0.36, 0.9, 0]} size={[0.14, 0.56, 0.16]} farbe="#2f7d6b" />
        <group ref={arm} position={[0.34, 1.14, 0]}>
          <Kasten at={[0, -0.24, 0]} size={[0.14, 0.56, 0.16]} farbe="#2f7d6b" />
        </group>
      </group>
    </group>
  );
}

/** Über jeder angetriebenen Werkstatt dreht sich ein Zahnrad. */
function Zahnraeder({ felder }: { felder: readonly number[] }) {
  const alle = useRef<Group>(null);
  useFrame(({ clock }) => alle.current?.children.forEach((rad) => void (rad.rotation.z = clock.elapsedTime * 2)));
  return (
    <group ref={alle}>
      {felder.map((feld) => (
        <group key={feld} position={[FLAECHE.x0 + (feld % SPEC.width) + 1.75, 2.5, FLAECHE.z0 + Math.floor(feld / SPEC.width) + 1.75]}>
          <mesh>
            <torusGeometry args={[0.32, 0.09, 6, 12]} />
            <meshLambertMaterial color="#f0b23c" />
          </mesh>
          {[0, 1].map((i) => <Kasten key={i} at={[0, 0, 0]} size={[0.92, 0.12, 0.1]} farbe="#f0b23c" dreh={[0, 0, (i * Math.PI) / 2]} />)}
        </group>
      ))}
    </group>
  );
}

const PUTZFARBEN = ['#efe2c6', '#e6d2ad', '#dfe3da'];
/** Stufe 6: Die zwölf neuen Häuser am Nordrand. Das nächste wächst mit den Ziegeln, das Dach kommt aus den Brettern. */
function NeueStrasse({ gebracht }: { gebracht: readonly number[] }) {
  const { ziele, haeuser = 0 } = epoche(FALTEN_AB);
  const fertig = fertigeHaeuser(gebracht);
  return (
    <group>
      {Array.from({ length: haeuser }, (_, i) => {
        if (i > fertig) return null;
        const [wand, dach] = i < fertig ? [1, 1] : ziele.map(([, n], k) => Math.min(1, ((gebracht[k] ?? 0) - i * n) / n));
        return (
          <group key={i} position={[FLAECHE.x0 + 31 + i * 6, 0, FLAECHE.z0 - 5]}>
            <Kasten at={[0, 0.1, 0]} size={[4.4, 0.2, 4.4]} farbe="#b9b2a4" />
            {wand! > 0 && <Kasten at={[0, 0.2 + 1.5 * wand!, 0]} size={[4, 3 * wand!, 4]} farbe={PUTZFARBEN[i % 3]!} />}
            {wand! >= 1 && dach! >= 1 && (
              <mesh position={[0, 4.3, 0]} rotation={[0, Math.PI / 4, 0]}>
                <coneGeometry args={[3.3, 2.2, 4]} />
                <meshLambertMaterial color="#b5532f" />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

const KEINE: readonly HelferTeil[] = [];
/** Genug für alle zwölf Häuser. */
const FERTIG = epoche(FALTEN_AB).ziele.map(([, n]) => n * epoche(FALTEN_AB).haeuser!);

export function StufenBuehne({ werk }: { werk: Werk }) {
  const stufe = useSyncExternalStore(werk.abonniere, () => werk.stand.stufe);
  if (!stufe || stufe.epoche < 2) return null;
  return (
    <group>
      <Saegebock />
      {stufe.epoche >= 3 && stufe.ort === PFULLINGEN && <Muehlkanal />}
      {stufe.stadt && <Gueterbahn werk={werk} hier={stufe.ort} />}
      <Zahnraeder felder={stufe.angetrieben} />
      <Faehnchen werk={werk} />
      <Helfer teile={stufe.helfer ?? KEINE} />
      <Esel werk={werk} />
      {epoche(stufe.epoche).haeuser && <NeueStrasse gebracht={stufe.raten} />}
      {/* Die Straße aus Stufe 6 bleibt stehen. */}
      {stufe.epoche > FALTEN_AB && stufe.ort === PFULLINGEN && <NeueStrasse gebracht={FERTIG} />}
    </group>
  );
}
