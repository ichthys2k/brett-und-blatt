import {
  BoxGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  type Object3D,
} from 'three';

/*
 * Block-/Werkzeug-Aufsatz am rechten Hand-Anker (`foreArmR` / `handR`) von `AvatarRig3D` (#1611, W8 #1620).
 */

/** Werkzeug in der Hand (Welten-Ausbau 3.D, #1841): Art und Farbe des Kopfes; drei bis vier Quader, kein Modell nötig. */
export interface HeldToolSpec {
  kind: 'spitzhacke' | 'axt' | 'schaufel' | 'schwert' | 'schlaegel' | 'speer' | 'bogen' | 'schutzschild';
  headColor: string;
}

export interface HeldBlockHandle {
  root: Object3D;
  mesh: Mesh;
  /** Werkzeug-Gruppe (Stiel und Kopf); sichtbar statt des Würfels, wenn ein Werkzeug gehalten wird. */
  tool: Group;
  toolHead: Mesh;
  toolMaterials: MeshToonMaterial[];
  toolKind: HeldToolSpec['kind'] | null;
  geometry: BoxGeometry;
  material: MeshToonMaterial;
  gradient: DataTexture;
  attachedTo: Object3D | null;
  dispose: () => void;
}

function createToonGradientTexture(): DataTexture {
  const tex = new DataTexture(new Uint8Array([110, 190, 255]), 3, 1, RedFormat);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createHeldBlockAttachment(size = 2.4): HeldBlockHandle {
  const geometry = new BoxGeometry(size, size, size);
  const gradient = createToonGradientTexture();
  const material = new MeshToonMaterial({ color: '#63a844', gradientMap: gradient });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'welt3d-hand-block';
  // Relativ zum `foreArmR`-Ellenbogen-Pivot leicht unterhalb/vorne an `handR`
  mesh.position.set(0, -3.4, 1.8);
  mesh.rotation.set(0.18, 0.32, 0);
  mesh.visible = false;

  const tool = new Group();
  tool.name = 'welt3d-hand-werkzeug';
  tool.position.copy(mesh.position);
  tool.visible = false;
  const handleMat = new MeshToonMaterial({ color: '#8a5a2c', gradientMap: gradient });
  const headMat = new MeshToonMaterial({ color: '#9aa0a6', gradientMap: gradient });
  const handle = new Mesh(new BoxGeometry(0.5, 4.2, 0.5), handleMat);
  handle.position.set(0, 1.0, 0);
  const toolHead = new Mesh(new BoxGeometry(1, 1, 1), headMat);
  tool.add(handle, toolHead);

  return {
    root: mesh,
    mesh,
    tool,
    toolHead,
    toolMaterials: [handleMat, headMat],
    toolKind: null,
    geometry,
    material,
    gradient,
    attachedTo: null,
    dispose: () => {
      mesh.removeFromParent();
      tool.removeFromParent();
      for (const child of tool.children) (child as Mesh).geometry.dispose();
      handleMat.dispose();
      headMat.dispose();
      geometry.dispose();
      material.dispose();
      gradient.dispose();
    },
  };
}

/** Knochen, an dem hängt, was die rechte Hand hält. */
export function handBoneOf(avatarRoot: Object3D): Object3D | null {
  return avatarRoot.getObjectByName('hand.halter') ?? avatarRoot.getObjectByName('foreArmR') ?? avatarRoot.getObjectByName('armR') ?? avatarRoot.getObjectByName('body') ?? null;
}

/** Hängt das Hand-Klötzchen an den `foreArmR`-Knochen eines gerenderten Avatars und aktualisiert die Farbe. */
export function syncHeldBlockOnAvatar(
  handle: HeldBlockHandle,
  avatarRoot: Object3D | null,
  color: string | null | undefined,
  tool?: HeldToolSpec | null,
): boolean {
  if (!avatarRoot || (!color && !tool)) {
    handle.mesh.visible = false;
    handle.tool.visible = false;
    return false;
  }

  const foreArmR = handBoneOf(avatarRoot);
  if (!foreArmR) {
    handle.mesh.visible = false;
    handle.tool.visible = false;
    return false;
  }

  if (handle.attachedTo !== foreArmR) {
    foreArmR.add(handle.mesh);
    foreArmR.add(handle.tool);
    handle.attachedTo = foreArmR;
  }
  if (tool) {
    shapeToolHead(handle, tool);
    handle.mesh.visible = false;
    handle.tool.visible = true;
    return true;
  }
  handle.material.color.set(color!);
  handle.mesh.visible = true;
  handle.tool.visible = false;
  return true;
}

export function isGroupWithHandBlock(obj: Object3D | null | undefined): obj is Group {
  return Boolean(obj && obj.getObjectByName('welt3d-hand-block'));
}

type Triple = [number, number, number];
/** Form des Kopfes und Streckung samt Lage des Stiels: Spitzhacke quer und breit, Axt einseitig, Schaufel schmal, Ausrüstung (#2230) wie ihr Vorbild. */
const TOOL_SHAPES: Readonly<Record<HeldToolSpec['kind'], { size: Triple; at: Triple; stem?: [scale: number, y: number] }>> = {
  spitzhacke: { size: [3.2, 0.7, 0.7], at: [0, 3.2, 0] },
  axt: { size: [1.5, 1.3, 0.6], at: [0.7, 2.9, 0] },
  schaufel: { size: [0.4, 1.9, 1.4], at: [0, 3.2, 0] },
  schwert: { size: [0.8, 4.6, 0.3], at: [0, 3.2, 0], stem: [0.45, 0] },
  schlaegel: { size: [2.4, 1.7, 1.7], at: [0, 3.4, 0], stem: [1.15, 1] },
  speer: { size: [0.7, 1.5, 0.4], at: [0, 5.4, 0], stem: [2, 1.2] },
  bogen: { size: [0.4, 4.8, 1], at: [0, 0.4, 0.3], stem: [1.2, 0.4] },
  schutzschild: { size: [3.6, 4.2, 0.6], at: [0, 0.4, 0.7], stem: [0.3, 0.4] },
};

function shapeToolHead(handle: HeldBlockHandle, tool: HeldToolSpec): void {
  const head = handle.toolHead;
  (handle.toolMaterials[1] as MeshToonMaterial).color.set(tool.headColor);
  if (handle.toolKind === tool.kind) return;
  handle.toolKind = tool.kind;
  // Bogen und Schild stehen aufrecht vor der Hand; alles andere zeigt aus der Faust nach vorn, die Schneide nach unten.
  if (tool.kind === 'bogen' || tool.kind === 'schutzschild') {
    handle.tool.position.copy(handle.mesh.position);
    handle.tool.rotation.set(0.18, 0.32, 0);
    handle.tool.scale.setScalar(1);
  } else {
    handle.tool.position.set(0, -3.4, 0.8);
    handle.tool.rotation.set(0.85, -Math.PI / 2, 0);
    handle.tool.scale.setScalar(1.7);
  }
  head.geometry.dispose();
  const { size, at, stem } = TOOL_SHAPES[tool.kind];
  head.geometry = new BoxGeometry(...size);
  head.position.set(...at);
  // Der Stiel bleibt ein Netz und wird nur gestreckt: kurzer Griff beim Schwert, langer Schaft beim Speer.
  const stick = handle.tool.children[0]!;
  stick.scale.y = stem?.[0] ?? 1;
  stick.position.y = stem?.[1] ?? 1;
}
