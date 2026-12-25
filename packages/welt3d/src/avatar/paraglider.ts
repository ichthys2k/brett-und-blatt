/*
 * Gleitschirm über der Figur: ein gewölbter Flügel aus bunten Bahnen mit Leinen zu den Händen. Wird erst beim ersten
 * Öffnen gebaut und faltet sich beim Öffnen und Schließen in gut einer Viertelsekunde auf bzw. zu. Maße in Metern,
 * gerechnet auf eine Figur von 1,35 m.
 */
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial } from 'three';

const BAHNEN = 8;
const FARBEN = [0xd9534f, 0xf4ecd8] as const;
/** Halbe Spannweite, Höhe der Flügelmitte, Durchhang zu den Enden, halbe Tiefe. */
const SPAN = 1.5;
const TOP = 2.45;
const DROP = 0.55;
const DEPTH = 0.45;
/** Hier laufen die Leinen zusammen (rechts und links der Schultern). */
const GRIFF = [0.28, 1.05] as const;
const OEFFNEN_PRO_SEKUNDE = 4;

export interface Paraglider {
  group: Group;
  /** Öffnet oder schließt den Schirm um `dt` Sekunden. */
  update: (open: boolean, dt: number) => void;
  dispose: () => void;
}

/** Punkt auf dem Flügel: `u` von -1 (links) bis 1 (rechts), `v` -1 (hinten) oder 1 (vorn). */
const punkt = (u: number, v: number): [number, number, number] => [u * SPAN, TOP - DROP * u * u + (v > 0 ? 0 : -0.12), v * DEPTH * (1 - 0.35 * u * u)];

export function createParaglider(): Paraglider {
  const group = new Group();
  group.name = 'welt3d-gleitschirm';
  const fluegel = FARBEN.map(() => [] as number[]);
  const leinen: number[] = [];
  for (let i = 0; i < BAHNEN; i += 1) {
    const u0 = (i / BAHNEN) * 2 - 1;
    const u1 = ((i + 1) / BAHNEN) * 2 - 1;
    fluegel[i % FARBEN.length]!.push(...punkt(u0, 1), ...punkt(u1, 1), ...punkt(u1, -1), ...punkt(u0, 1), ...punkt(u1, -1), ...punkt(u0, -1));
  }
  for (const u of [-1, -0.5, 0.5, 1]) for (const v of [-1, 1]) leinen.push(...punkt(u, v), Math.sign(u) * GRIFF[0], GRIFF[1], 0);

  const teile: { geometry: BufferGeometry; material: MeshLambertMaterial | LineBasicMaterial }[] = [];
  fluegel.forEach((ecken, i) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(ecken, 3));
    geometry.computeVertexNormals();
    const material = new MeshLambertMaterial({ color: FARBEN[i], emissive: FARBEN[i], emissiveIntensity: 0.25, side: DoubleSide });
    teile.push({ geometry, material });
    group.add(new Mesh(geometry, material));
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(leinen, 3));
  const material = new LineBasicMaterial({ color: 0x3a2f28 });
  teile.push({ geometry, material });
  group.add(new LineSegments(geometry, material));
  group.visible = false;

  let weit = 0;
  return {
    group,
    update(open, dt) {
      weit = Math.min(1, Math.max(0, weit + (open ? 1 : -1) * OEFFNEN_PRO_SEKUNDE * dt));
      group.visible = weit > 0;
      group.scale.set(0.2 + 0.8 * weit, 0.6 + 0.4 * weit, 0.4 + 0.6 * weit);
    },
    dispose() {
      for (const t of teile) {
        t.geometry.dispose();
        t.material.dispose();
      }
      group.removeFromParent();
    },
  };
}
