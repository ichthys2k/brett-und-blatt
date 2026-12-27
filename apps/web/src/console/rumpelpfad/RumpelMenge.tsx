/*
 * Mitläufer in der Ferne: jeder mit seinem eigenen Aussehen aus dem Pass, alle zusammen in einem Zeichenaufruf. Die
 * Klötzchen einer Figur werden je Haltung einmal aus `buildFigure3d` abgelesen (stehen, acht Schritte Laufen, Sprung) und
 * danach nur noch als Quader-Instanzen an die Lage der Figur gesetzt. Nahe Figuren zeichnet weiter `AvatarRig3D`.
 */
import type { FigureSpec } from '@brett-und-blatt/engine';
import { buildFigure3d } from '@brett-und-blatt/figur3d';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, Mesh, MeshToonMaterial, Vector3, type Material } from 'three';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

const HEIGHT = 1.35;
const RUN_FRAMES = 8;
/** Dauer eines Laufzyklus im Bild (ms). */
const RUN_CYCLE_MS = 500;
/** Klötzchen je Figur höchstens; feiner Schmuck fällt in der Ferne nicht auf. */
const MAX_BLOCKS = 64;

interface Look {
  colors: Color[];
  /** Je Haltung die Lage aller Klötzchen im Raum der Figur (Einheitswürfel, Füße im Ursprung). */
  stand: Matrix4[];
  jump: Matrix4[];
  run: Matrix4[][];
}

/** Liest Farben und Haltungen einer Figur einmal ab. */
export function bakeLook(spec: FigureSpec): Look {
  const figure = buildFigure3d(spec, { who: 'person', quality: 'einfach', outline: false, merge: false, style: 'kloetzchen' });
  const size = figure.bounds.getSize(new Vector3());
  const centre = figure.bounds.getCenter(new Vector3());
  const k = HEIGHT / Math.max(1e-6, size.y);
  const fit = new Matrix4().makeScale(k, k, k).multiply(new Matrix4().makeTranslation(-centre.x, -figure.bounds.min.y, -centre.z));
  const parts: { mesh: Mesh; box: Matrix4 }[] = [];
  const colors: Color[] = [];
  figure.root.traverse((o) => {
    if (!(o instanceof Mesh) || !o.visible) return;
    const g = o.geometry as BoxGeometry;
    const { width, height, depth } = g.parameters;
    if (!width || !height || !depth) return;
    const mats = (Array.isArray(o.material) ? o.material : [o.material]) as MeshToonMaterial[];
    if (mats[0]!.opacity < 0.5) return;
    parts.push({ mesh: o, box: new Matrix4().makeScale(width, height, depth) });
    colors.push(paintColor(mats[0]!));
    // Gesicht: zwei Augen als winzige Klötzchen vor dem Kopf.
    if (mats.length > 1)
      for (const side of [-1, 1]) {
        parts.push({ mesh: o, box: new Matrix4().makeTranslation(side * width * 0.2, height * 0.02, depth * 0.5).multiply(new Matrix4().makeScale(width * 0.12, height * 0.16, depth * 0.05)) });
        colors.push(new Color('#4a2f1d'));
      }
  });
  const keep = parts.length <= MAX_BLOCKS ? parts.map((_, i) => i) : biggest(parts, MAX_BLOCKS);
  const at = (clip: string, ms: number): Matrix4[] => {
    figure.pose(clip, ms);
    figure.root.updateMatrixWorld(true);
    return keep.map((i) => new Matrix4().multiplyMatrices(fit, parts[i]!.mesh.matrixWorld).multiply(parts[i]!.box));
  };
  const look: Look = {
    colors: keep.map((i) => colors[i]!),
    stand: at('stehen', 0),
    jump: at('springen', 260),
    run: Array.from({ length: RUN_FRAMES }, (_, f) => at('laufen', (f * RUN_CYCLE_MS) / RUN_FRAMES)),
  };
  figure.dispose();
  return look;
}

/** Farbe eines Klötzchens; bei Mustern der Mittelwert ihres Bildes. */
function paintColor(material: MeshToonMaterial): Color {
  const image = material.map?.image as { data?: Uint8Array } | undefined;
  if (!image?.data) return material.color.clone();
  let [r, g, b, n] = [0, 0, 0, 0];
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3]! < 128) continue;
    r += image.data[i]!;
    g += image.data[i + 1]!;
    b += image.data[i + 2]!;
    n += 1;
  }
  return n === 0 ? material.color.clone() : new Color().setRGB(r / n / 255, g / n / 255, b / n / 255, 'srgb');
}

function biggest(parts: readonly { box: Matrix4 }[], count: number): number[] {
  const volume = (m: Matrix4) => Math.abs(m.elements[0]! * m.elements[5]! * m.elements[10]!);
  return parts
    .map((p, i) => ({ i, v: volume(p.box) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, count)
    .map((e) => e.i);
}

export interface MengenMitglied {
  id: string;
  spec: FigureSpec;
}

/** Alle fernen Figuren als ein Instanz-Netz; je Bild wird höchstens eine neue Figur abgelesen. */
export function RumpelMenge({ members, getPoseRef }: { members: readonly MengenMitglied[]; getPoseRef: (id: string) => RefObject<AvatarPoseRefState> }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshToonMaterial(), 64 * MAX_BLOCKS);
    m.name = 'rmp-menge';
    ruesteSaum(m.material as Material);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.setColorAt(0, new Color(1, 1, 1));
    m.count = 0;
    return m;
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as Material).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  const looks = useRef(new Map<string, { spec: FigureSpec; look: Look }>());
  const hilfe = useMemo(() => ({ root: new Matrix4(), out: new Matrix4() }), []);

  useFrame(({ clock }) => {
    let n = 0;
    let budget = 1;
    const ms = clock.elapsedTime * 1000;
    const { root, out } = hilfe;
    members.forEach((member, index) => {
      let entry = looks.current.get(member.id);
      if (!entry || entry.spec !== member.spec) {
        if (budget <= 0) return;
        budget -= 1;
        entry = { spec: member.spec, look: bakeLook(member.spec) };
        looks.current.set(member.id, entry);
      }
      const { look } = entry;
      const pose = getPoseRef(member.id).current;
      const speed = Math.hypot(pose.vel[0], pose.vel[2]);
      const frame = Math.floor((ms / RUN_CYCLE_MS + index * 0.37) * RUN_FRAMES) % RUN_FRAMES;
      const blocks = !pose.grounded ? look.jump : speed > 0.4 ? look.run[frame]! : look.stand;
      root.makeRotationY(pose.yaw).setPosition(pose.pos[0], pose.pos[1], pose.pos[2]);
      for (let i = 0; i < blocks.length && n < mesh.instanceMatrix.count; i += 1) {
        mesh.setMatrixAt(n, out.multiplyMatrices(root, blocks[i]!));
        mesh.setColorAt(n, look.colors[i]!);
        n += 1;
      }
    });
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
