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

export interface HeldBlockHandle {
  root: Object3D;
  mesh: Mesh;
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

  return {
    root: mesh,
    mesh,
    geometry,
    material,
    gradient,
    attachedTo: null,
    dispose: () => {
      mesh.removeFromParent();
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
): boolean {
  if (!avatarRoot || !color) {
    handle.mesh.visible = false;
    return false;
  }

  const foreArmR =
    avatarRoot.getObjectByName('foreArmR') ??
    avatarRoot.getObjectByName('armR') ??
    avatarRoot.getObjectByName('body');
  if (!foreArmR) {
    handle.mesh.visible = false;
    return false;
  }

  if (handle.attachedTo !== foreArmR) {
    foreArmR.add(handle.mesh);
    handle.attachedTo = foreArmR;
  }
  handle.material.color.set(color);
  handle.mesh.visible = true;
  return true;
}

export function isGroupWithHandBlock(obj: Object3D | null | undefined): obj is Group {
  return Boolean(obj && obj.getObjectByName('welt3d-hand-block'));
}
