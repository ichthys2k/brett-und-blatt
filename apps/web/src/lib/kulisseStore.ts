/** Entwurf der eigenen Kulisse (Kulissenmodus), je Gerät gespeichert. */
import { VORLAGEN, eigeneKulisse, lesen, type KulisseDoc } from '@brett-und-blatt/tisch3d';

const KEY = 'brett-und-blatt:kulisse-entwurf';

/** Liest den Entwurf und stellt ihn als „Eigene Kulisse“ bereit; ohne Entwurf gilt der Bauernhof. */
export function ladeEntwurf(): KulisseDoc {
  let doc: KulisseDoc | null = null;
  try {
    doc = lesen(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    /* unlesbar: Vorlage nehmen */
  }
  doc ??= VORLAGEN[0]!.doc();
  eigeneKulisse.set(doc);
  return doc;
}

/** Gibt es schon einen selbst gebauten Entwurf? */
export function hatEntwurf(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** Speichert und zeigt den Entwurf. `false`, wenn der Browser nicht speichern kann. */
export function speichereEntwurf(doc: KulisseDoc): boolean {
  eigeneKulisse.set(doc);
  try {
    localStorage.setItem(KEY, JSON.stringify(doc));
    return true;
  } catch {
    return false;
  }
}
