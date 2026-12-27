import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, SRGBColorSpace, Vector3, type Group, type Mesh } from 'three';
import { aktiveStellen, fuhre, GEBER, ladung, type AuftragsBau, type Lage } from '../auftraege';
import type { Stelle } from '../geschichtsort';
import { klotzFigur } from './figurenKloetze';
import { netz, type Teil } from './netz';
import { Zeichen } from './Zeichen';

/*
 * Die Aufträge in der Stadt (#2452) zum Ansehen: je Auftrag **ein** Netz (Figur, Dinge, Ziele), ein Netz für alle
 * Aufschriften (zur Kamera gedreht), eines für das Getragene und höchstens ein Zeichen. Dinge und Ziele stehen nur da, solange die Tat offen ist.
 */

const NAH = 75;

type Schrift = { text: string; x: number; y: number; z: number; breite: number };

const kiste = (w: number, h: number, d: number, farbe: string, x: number, y: number, z: number): Teil => [new BoxGeometry(w, h, d), farbe, [x, y, z]];

/** Ein Ding, so wie es liegt oder getragen wird; `p` ist sein Fußpunkt. */
function ding(look: 'sack' | 'kiste' | 'brief', p: Stelle): Teil[] {
  if (look === 'sack') {
    return [
      [new SphereGeometry(0.34, 8, 6), '#e6d8b4', [p.x, p.y + 0.34, p.z], undefined, [1, 1.15, 0.8]],
      [new CylinderGeometry(0.1, 0.14, 0.18, 8), '#cdb98a', [p.x, p.y + 0.76, p.z]],
    ];
  }
  if (look === 'kiste') return [kiste(0.62, 0.46, 0.62, '#b9853f', p.x, p.y + 0.23, p.z), kiste(0.68, 0.08, 0.68, '#8a5a2e', p.x, p.y + 0.48, p.z), kiste(0.66, 0.06, 0.66, '#8a5a2e', p.x, p.y + 0.05, p.z)];
  return [kiste(0.56, 0.36, 0.05, '#fbf6e6', p.x, p.y + 0.2, p.z), kiste(0.4, 0.04, 0.07, '#c0392b', p.x, p.y + 0.3, p.z), kiste(0.11, 0.11, 0.07, '#d8a531', p.x + 0.17, p.y + 0.3, p.z)];
}

function stand(p: Stelle): Teil[] {
  return [
    kiste(1.6, 0.1, 0.8, '#a5713a', p.x, p.y + 0.75, p.z),
    ...[-0.72, 0.72].flatMap((dx) => [kiste(0.1, 0.75, 0.6, '#7a4a24', p.x + dx, p.y + 0.37, p.z), kiste(0.08, 1.2, 0.08, '#7a4a24', p.x + dx, p.y + 1.35, p.z - 0.3)]),
    kiste(1.75, 0.12, 0.9, '#3f7fb5', p.x, p.y + 1.98, p.z - 0.1),
  ];
}

function karren(p: Stelle): Teil[] {
  return [
    kiste(1.8, 0.12, 1.1, '#a5713a', p.x, p.y + 0.55, p.z),
    ...[-0.6, 0.6].map((dz): Teil => kiste(1.8, 0.25, 0.08, '#7a4a24', p.x, p.y + 0.72, p.z + dz * 0.9)),
    ...[-0.62, 0.62].map((dz): Teil => [new CylinderGeometry(0.42, 0.42, 0.1, 12), '#4a2d14', [p.x - 0.2, p.y + 0.42, p.z + dz], [Math.PI / 2, 0, 0]]),
    kiste(0.9, 0.08, 0.08, '#7a4a24', p.x + 1.3, p.y + 0.55, p.z),
  ];
}

const briefkasten = (p: Stelle): Teil[] => [kiste(0.12, 0.9, 0.12, '#4a4a52', p.x, p.y + 0.45, p.z), kiste(0.55, 0.45, 0.4, '#e8b923', p.x, p.y + 1.1, p.z), kiste(0.6, 0.08, 0.45, '#b8901a', p.x, p.y + 1.36, p.z), kiste(0.3, 0.05, 0.42, '#20140c', p.x, p.y + 1.2, p.z)];

/** Ablage hinter der Stelle, auf der man steht, damit die Figur nicht darin steht. */
const dahinter = (p: Stelle): Stelle => ({ x: p.x, y: p.y, z: p.z - 0.55 });

function bauen(bau: AuftragsBau, erledigt: ReadonlySet<string> | null, lage: Lage): { teile: Teil[]; schriften: Schrift[] } {
  const { daten, stationen, funde } = bau;
  const g = stationen[GEBER]!;
  // Die Figuren sind mit Blick nach −x gebaut: Wer nördlich vom Brunnen steht, blickt nach Süden, sonst nach Norden.
  const teile: Teil[] = [...klotzFigur(daten.geber.figur, g, daten.geber.platz[1] < 0 ? Math.PI / 2 : -Math.PI / 2)];
  const schriften: Schrift[] = [];
  if (!erledigt) return { teile, schriften };
  const m = daten.mechanik;
  if (m.art === 'suchen') {
    for (const f of m.funde) {
      const p = funde[f.id]!;
      if (f.art === 'ballen') {
        for (let i = 0; i < 9; i += 1) {
          const x = p.x + ((i % 3) - 1) * 0.2 + (i > 5 ? 0.06 : 0);
          const z = p.z + (Math.floor(i / 3) - 1) * 0.2;
          teile.push([new SphereGeometry(0.15, 6, 5), '#b9d6c9', [x, p.y + 0.03, z], undefined, [1, 0.6, 1]], kiste(0.07, 0.07, 0.07, '#141414', x, p.y + 0.13, z));
        }
      } else {
        for (let i = 0; i < 12; i += 1) {
          const x = p.x - 0.8 + i * 0.145;
          const z = p.z + Math.sin(i * 1.1) * 0.22;
          teile.push(kiste(0.17, 0.05, 0.08, '#b9d6c9', x, p.y + 0.04, z), kiste(0.05, 0.05, 0.05, '#141414', x, p.y + 0.08, z));
        }
      }
      // Schilfhalme zeigen die Stelle von Weitem.
      for (let i = 0; i < 4; i += 1) teile.push(kiste(0.06, 0.8 + (i % 2) * 0.3, 0.06, '#6f8a35', p.x - 0.9 + i * 0.12, p.y + 0.3, p.z + 0.35 - (i % 2) * 0.2));
      // Gezähltes trägt ein Fähnchen.
      if (f.teil && erledigt.has(f.teil)) teile.push(kiste(0.05, 0.9, 0.05, '#7a4a24', p.x + 0.45, p.y + 0.45, p.z), kiste(0.3, 0.2, 0.03, '#ffcf33', p.x + 0.6, p.y + 0.8, p.z));
    }
    return { teile, schriften };
  }
  for (const d of m.dinge) {
    const steht = stationen[d.id]!;
    const p = dahinter(steht);
    const look = m.art === 'laden' ? 'sack' : m.look;
    const weg = lage.traegt === d.id || lage.karren.includes(d.id) || erledigt.has(d.id);
    // Ein Brett als Unterlage zeigt auch den leeren Platz.
    teile.push(kiste(0.85, 0.05, 0.8, '#8a7a5a', p.x, p.y + 0.02, p.z));
    if (weg) continue;
    teile.push(...ding(look, p));
    if (d.schild && m.art === 'laden') schriften.push({ text: d.schild, x: p.x, y: p.y + 1.15, z: p.z, breite: 0.9 });
    if (d.schild && m.art === 'sortieren' && m.look === 'kiste') schriften.push({ text: d.schild, x: p.x, y: p.y + 0.85, z: p.z, breite: 1.15 });
  }
  if (m.art === 'laden') {
    const p = dahinter(dahinter(stationen[m.ziel.id]!));
    teile.push(...karren(p));
    lage.karren.forEach((_, i) => teile.push(...ding('sack', { x: p.x - 0.55 + (i % 3) * 0.55, y: p.y + 0.6 + Math.floor(i / 3) * 0.55, z: p.z })));
    const f = fuhre(daten, erledigt);
    if (f) schriften.push({ text: `${ladung(daten, lage)} von ${f.kg} kg`, x: p.x, y: p.y + 2, z: p.z, breite: 2 });
    return { teile, schriften };
  }
  for (const z of m.ziele) {
    if (m.ziellook === 'briefkasten') {
      teile.push(...briefkasten(dahinter(stationen[z.id]!)));
      continue;
    }
    const p = dahinter(dahinter(stationen[z.id]!));
    teile.push(...stand(p));
    m.dinge.filter((d) => d.ziel === z.id && erledigt.has(d.id)).forEach((_, i) => teile.push(...ding('kiste', { x: p.x - 0.36 + i * 0.72, y: p.y + 0.8, z: p.z })));
    if (z.schild) schriften.push({ text: z.schild, x: p.x, y: p.y + 2.3, z: p.z, breite: 1.7 });
  }
  return { teile, schriften };
}

/** Die Ecken zweier Dreiecke: waagrecht und senkrecht als Anteil der Breite bzw. Höhe. */
const ECKEN = [[-0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5], [0.5, 0.5]] as const;

/** Dreht alle Aufschriften um die Hochachse zur Kamera (`winkel`); wenige Punkte, ein Zeichenaufruf. */
function ausrichten(geo: BufferGeometry, schriften: readonly Schrift[], winkel: number): void {
  const pos = geo.getAttribute('position') as BufferAttribute;
  const c = Math.cos(winkel);
  const s = Math.sin(winkel);
  let i = 0;
  for (const t of schriften) {
    for (const [u, v] of ECKEN) pos.setXYZ(i++, t.x + u * t.breite * c, t.y + (v * t.breite) / 4, t.z - u * t.breite * s);
  }
  pos.needsUpdate = true;
}

/** Alle Aufschriften als ein Netz mit einem Atlas. */
function schriftNetz(schriften: readonly Schrift[]): { geo: BufferGeometry; textur: CanvasTexture } {
  const bild = document.createElement('canvas');
  bild.width = 256;
  const zeile = 64;
  bild.height = schriften.length * zeile;
  const g = bild.getContext('2d')!;
  const uv: number[] = [];
  schriften.forEach((s, i) => {
    g.fillStyle = '#2a1c12';
    g.fillRect(0, i * zeile + 2, 256, zeile - 4);
    g.fillStyle = '#fff4d8';
    g.font = '700 38px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s.text, 128, i * zeile + zeile / 2 + 2, 240);
    for (const [u, v] of ECKEN) uv.push(u + 0.5, 1 - ((i + 0.5 - v) * zeile) / bild.height);
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(schriften.length * ECKEN.length * 3), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  ausrichten(geo, schriften, 0);
  geo.computeBoundingSphere();
  const textur = new CanvasTexture(bild);
  textur.colorSpace = SRGBColorSpace;
  return { geo, textur };
}

export function AuftragZeichnung({
  bau,
  erledigt,
  lage,
  zeichen,
  figur,
  vr,
}: {
  bau: AuftragsBau;
  /** Erledigte Teile, solange die Tat offen ist; sonst `null`. */
  erledigt: readonly string[] | null;
  lage: Lage;
  /** Ein Zeichen über der Person (nächstes Gespräch). */
  zeichen: boolean;
  figur: RefObject<{ pos: readonly [number, number, number] }>;
  vr: boolean;
}) {
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  useEffect(() => () => material.dispose(), [material]);
  const inhalt = useMemo(() => bauen(bau, erledigt ? new Set(erledigt) : null, lage), [bau, erledigt, lage]);
  const geo = useMemo(() => netz(inhalt.teile), [inhalt]);
  useEffect(() => () => geo.dispose(), [geo]);
  const schrift = useMemo(() => (inhalt.schriften.length ? schriftNetz(inhalt.schriften) : null), [inhalt]);
  const schriftStoff = useMemo(() => (schrift ? new MeshBasicMaterial({ map: schrift.textur, side: DoubleSide }) : null), [schrift]);
  useEffect(
    () => () => {
      schrift?.geo.dispose();
      schrift?.textur.dispose();
      schriftStoff?.dispose();
    },
    [schrift, schriftStoff],
  );
  const m = bau.daten.mechanik;
  const last = useMemo(() => {
    if (!lage.traegt || m.art === 'suchen') return null;
    return netz(ding(m.art === 'laden' ? 'sack' : m.look, { x: 0, y: 0, z: 0 }));
  }, [lage.traegt, m]);
  useEffect(() => () => last?.dispose(), [last]);
  const getragen = useRef<Mesh>(null);
  const alles = useRef<Group>(null);
  const [auge] = useState(() => new Vector3());
  const [richtung] = useState(() => new Vector3());
  const blick = useRef<{ geo: BufferGeometry | null; winkel: number }>({ geo: null, winkel: 0 });
  const mitte = bau.stationen[GEBER]!;
  useFrame(({ camera }) => {
    camera.getWorldPosition(auge);
    if (alles.current) alles.current.visible = m.art === 'suchen' ? auge.x > -40 && auge.x < 150 && auge.z > 200 : Math.hypot(auge.x - mitte.x, auge.z - mitte.z) < NAH;
    if (schrift) {
      // Zur Kamera gedreht, damit man die Wörter von jeder Seite liest.
      camera.getWorldDirection(richtung);
      const winkel = Math.atan2(-richtung.x, -richtung.z);
      if (blick.current.geo !== schrift.geo || Math.abs(winkel - blick.current.winkel) > 0.03) {
        blick.current = { geo: schrift.geo, winkel };
        ausrichten(schrift.geo, inhalt.schriften, winkel);
      }
    }
    // Das Getragene schwebt über dem Kopf.
    const [x, y, z] = figur.current.pos;
    getragen.current?.position.set(x, y + 1.75, z);
  });
  // Beim Beladen führt das Zeichen auch zum Karren, solange man einen Sack trägt. Gesuchtes bekommt keines.
  const ueber = zeichen ? GEBER : m.art === 'laden' && lage.traegt ? m.ziel.id : null;
  const stellen = useMemo(() => (ueber && !(vr && ueber !== GEBER) ? [{ ...bau.stationen[ueber]!, id: ueber, hoehe: 2.5 }] : []), [ueber, bau, vr]);
  return (
    <>
      <group ref={alles}>
        <mesh geometry={geo} material={material} />
        {schrift && schriftStoff && <mesh geometry={schrift.geo} material={schriftStoff} />}
        <Zeichen stellen={stellen} />
      </group>
      {last && <mesh ref={getragen} geometry={last} material={material} />}
    </>
  );
}

/** Stellen, die gerade etwas anbieten (ohne die Person). */
export const auftragAktiv = (bau: AuftragsBau, erledigt: readonly string[] | null, lage: Lage): string[] => (erledigt ? aktiveStellen(bau.daten, new Set(erledigt), lage) : []);
