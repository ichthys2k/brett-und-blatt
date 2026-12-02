/**
 * Nachstellen einzelner Knochen auf die laufende Bewegung (Kopf folgt dem Blick, Arme den Händen),
 * ohne dass sich etwas aufschaukelt: Der `AnimationMixer` schreibt einen Knochen nur, wenn sich sein
 * Wert in der Bewegung ändert – bei „sitzen“ gar nicht für den Kopf. Wer dort Bild für Bild etwas
 * addiert, lässt den Kopf kreiseln. Darum vor jedem Bild den Stand der Bewegung zurückholen
 * (`restore`) und ihn nach dem Mixer merken (`capture`), erst dann verändern.
 */
import { Quaternion, Vector3, type Object3D } from 'three';

export function boneBase(bones: (Object3D | undefined)[]) {
  const list = bones.filter((b): b is Object3D => Boolean(b)).map((bone) => ({ bone, base: bone.quaternion.clone() }));
  return {
    /** Eigene Änderungen verwerfen (vor Mixer und Wechsel der Bewegung). */
    restore: () => list.forEach(({ bone, base }) => bone.quaternion.copy(base)),
    /** Stand der Bewegung merken (nach dem Mixer, vor eigenen Änderungen). */
    capture: () => list.forEach(({ bone, base }) => base.copy(bone.quaternion)),
  };
}

const DOWN = new Vector3(0, -1, 0);
const FORWARD = new Vector3(0, 0, 1);
const DOWN_TO_FORWARD = new Quaternion().setFromUnitVectors(DOWN, FORWARD);

/**
 * Drehung eines hängenden Arms in die Richtung `dir` (normiert, im System der Schulter; +z = vorn).
 * Über „nach vorn“ gerechnet: So liegt die Stelle, an der der Arm um sich selbst umschlagen kann,
 * hinter dem Rücken und nicht über dem Kopf, wohin man beim Gestikulieren oft zeigt.
 */
export function armQuaternion(dir: Vector3, out = new Quaternion()): Quaternion {
  return out.setFromUnitVectors(FORWARD, dir).multiply(DOWN_TO_FORWARD);
}
