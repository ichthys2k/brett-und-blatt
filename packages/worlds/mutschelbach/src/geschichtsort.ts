/*
 * Gemeinsames der Geschichtsorte (#2452): Stellen, an denen in Mutschelbach eine Geschichte weitergeht (die Mühle, der
 * Markttag). Die Welt kennt kein Quest-Paket; die Web-App sagt, was an den Stellen geschieht. Rein, ohne three und DOM.
 */
export interface Stelle {
  x: number;
  y: number;
  z: number;
}

/** Die nächste Stelle in Reichweite von `(x, z)`. */
export function naechsteStelle<S extends string>(ids: readonly S[], stationen: Readonly<Record<S, Stelle>>, x: number, z: number, reichweite: number): S | null {
  let best: S | null = null;
  let d = reichweite;
  for (const id of ids) {
    const e = Math.hypot(stationen[id].x - x, stationen[id].z - z);
    if (e <= d) [best, d] = [id, e];
  }
  return best;
}
