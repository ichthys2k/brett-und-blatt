/**
 * Nachstellen einzelner Knochen auf die laufende Bewegung (Kopf folgt dem Blick, Arme den Händen),
 * ohne dass sich etwas aufschaukelt: Der `AnimationMixer` schreibt einen Knochen nur, wenn sich sein
 * Wert in der Bewegung ändert – bei „sitzen“ gar nicht für den Kopf. Wer dort Bild für Bild etwas
 * addiert, lässt den Kopf kreiseln. Darum vor jedem Bild den Stand der Bewegung zurückholen
 * (`restore`) und ihn nach dem Mixer merken (`capture`), erst dann verändern.
 */
import type { Object3D } from 'three';

export function boneBase(bones: (Object3D | undefined)[]) {
  const list = bones.filter((b): b is Object3D => Boolean(b)).map((bone) => ({ bone, base: bone.quaternion.clone() }));
  return {
    /** Eigene Änderungen verwerfen (vor Mixer und Wechsel der Bewegung). */
    restore: () => list.forEach(({ bone, base }) => bone.quaternion.copy(base)),
    /** Stand der Bewegung merken (nach dem Mixer, vor eigenen Änderungen). */
    capture: () => list.forEach(({ bone, base }) => base.copy(bone.quaternion)),
  };
}
