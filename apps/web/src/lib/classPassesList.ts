import { addToPassBlock } from '@brett-und-blatt/ui/sync';
import { mergeKnownClasses, sameKnownClasses, sanitizeKnownClasses, type KnownClass } from './classes';
import type { ChildPass } from './classPassesCore';
import { passServer } from './playerPass';

/*
 * Klasse in den Pass der Kinder schreiben: Wer sich mit der Klassenkarte (Rettungscode) anmeldet, bekommt nur den Ausweis.
 * Ohne Eintrag in der Merkliste kennt das Gerät die Klasse nicht – keine Klassenstadt, und geänderte Namen kommen nie bei
 * der Klasse an. Die Leitung hat den Passschlüssel jedes Kindes und trägt die Klasse deshalb nach; das Gerät des Kindes
 * übernimmt sie beim nächsten Abgleich. Das gilt auch für längst gedruckte Karten und angemeldete Geräte.
 */

const DONE_KEY = 'brett-und-blatt:klasse-in-kinderpaessen';
const running = new Set<string>();

function loadDone(): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(DONE_KEY) ?? '[]') as unknown;
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function markDone(id: string): void {
  try {
    window.localStorage.setItem(DONE_KEY, JSON.stringify([...loadDone().filter((v) => v !== id), id].slice(-600)));
  } catch {
    // ohne Speicher wird beim nächsten Öffnen noch einmal nachgesehen
  }
}

/** Gelöschte Ausweise auch aus dieser Merkliste nehmen: Sie hält deren Geräte-Kennungen fest. */
export function forgetListedChildren(children: readonly ChildPass[]): void {
  try {
    const tokens = new Set(children.map((c) => c.token));
    const rest = loadDone().filter((id) => !tokens.has(id.slice(id.lastIndexOf(':') + 1)));
    window.localStorage.setItem(DONE_KEY, JSON.stringify(rest));
  } catch {
    // ohne Speicher gibt es auch keine Merkliste
  }
}

/**
 * Trägt die Klasse bei allen Kindern ein, bei denen das noch fehlt. Nacheinander, damit die Bremse des Servers nicht greift;
 * was scheitert, kommt beim nächsten Öffnen der Klasse dran. Gibt zurück, bei wie vielen Kindern eingetragen wurde.
 */
export async function listClassInChildPasses(classCode: string, className: string, children: readonly ChildPass[]): Promise<number> {
  if (running.has(classCode)) return 0;
  running.add(classCode);
  let listed = 0;
  try {
    const done = new Set(loadDone());
    for (const child of children) {
      const id = `${classCode}:${child.token}`;
      if (child.classCode !== classCode || done.has(id)) continue;
      // `at: 1`: Alles, was das Kind selbst schon hat (auch „verlassen“), ist jünger und bleibt.
      const value: KnownClass[] = [{ code: classCode, name: className, at: 1 }];
      try {
        await addToPassBlock(child.passKey, { name: 'klassenliste', value, sanitize: sanitizeKnownClasses, merge: mergeKnownClasses, same: sameKnownClasses }, passServer);
      } catch {
        continue;
      }
      markDone(id);
      listed += 1;
    }
  } finally {
    running.delete(classCode);
  }
  return listed;
}
