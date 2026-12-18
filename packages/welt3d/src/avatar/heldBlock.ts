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
  kind: 'spitzhacke' | 'axt' | 'schaufel';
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
  tool.rotation.set(0.18, 0.32, 0);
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

  const foreArmR =
    avatarRoot.getObjectByName('foreArmR') ??
    avatarRoot.getObjectByName('armR') ??
    avatarRoot.getObjectByName('body');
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

/** Form des Werkzeugkopfes: Spitzhacke quer und breit, Axt einseitig und kräftig, Schaufel schmal und lang. */
function shapeToolHead(handle: HeldBlockHandle, tool: HeldToolSpec): void {
  const head = handle.toolHead;
  (handle.toolMaterials[1] as MeshToonMaterial).color.set(tool.headColor);
  if (handle.toolKind === tool.kind) return;
  handle.toolKind = tool.kind;
  head.geometry.dispose();
  if (tool.kind === 'spitzhacke') {
    head.geometry = new BoxGeometry(3.2, 0.7, 0.7);
    head.position.set(0, 3.2, 0);
  } else if (tool.kind === 'axt') {
    head.geometry = new BoxGeometry(1.5, 1.3, 0.6);
    head.position.set(0.7, 2.9, 0);
  } else {
    head.geometry = new BoxGeometry(1.1, 1.5, 0.4);
    head.position.set(0, 3.2, 0);
  }
}
