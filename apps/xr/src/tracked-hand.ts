/**
 * Wo eine Hand der Brille gerade ist, je Eingabequelle gelesen: bei Handtracking das Handgelenk,
 * bei Controllern der Griff. Bewusst nicht über die Controller von three.js – deren Reihenfolge
 * muss nicht zu `inputSources` passen, dann wandern linke und rechte Hand durcheinander.
 */
export function trackedHand(frame: XRFrame, space: XRReferenceSpace, source: XRInputSource): [number, number, number] | null {
  const wrist = source.hand?.get('wrist');
  const pose = source.hand ? (wrist ? frame.getJointPose?.(wrist, space) : undefined) : source.gripSpace ? frame.getPose(source.gripSpace, space) : undefined;
  if (!pose) return null;
  const p = pose.transform.position;
  return [p.x, p.y, p.z];
}
