/*
 * Geräte bekommen je Verbindung Ersatznummern für alle Personen, auch für die eigene; bei einem kurzen Abbruch bleiben sie gleich.
 * Übersetzt wird erst beim Verschicken: Stand, Reihe und Protokoll beim Server behalten ihre Kennungen. Was gerechnet wird, hängt
 * nicht vom Wert der Kennungen ab, nur die Ordnung im gespeicherten Text; die stellt `renamedEntries` für die neuen Nummern her.
 */
import { renamedEntries, type SavedWorksite } from '../save';
import type { Entry } from './types';

const PERSON = /^[0-9a-f]{8}$/;

export class Numbers {
  private readonly known = new Map<string, string>();
  private readonly used = new Set<string>();

  /** `id` nennt diesen Satz Nummern: Kennt ein Gerät einen anderen, lädt es neu. `random`: zufällige Hexadezimalzahl, mindestens acht Stellen. */
  constructor(readonly id: string, private readonly random: () => string) {}

  /** Die Leitung und der Server heißen überall gleich. */
  readonly of = (who: string): string => {
    if (!PERSON.test(who)) return who;
    let number = this.known.get(who);
    while (number === undefined) {
      const digits = this.random().slice(0, 8);
      // Vorn ein Buchstabe: Was wie eine Zahl aussieht, ordnet JavaScript als Schlüssel anders ein.
      const next = 'abcdef'[Number.parseInt(digits[0]!, 16) % 6]! + digits.slice(1);
      if (this.used.has(next)) continue;
      this.used.add(next);
      this.known.set(who, (number = next));
    }
    return number;
  };

  entries(saved: SavedWorksite): SavedWorksite {
    return renamedEntries(saved, this.of);
  }

  /** Das eigene Gerät (`dev`) erkennt seine Handgriffe wieder; andere Geräte bleiben ungenannt. */
  row<C>(entry: Entry<C>, dev: string): Entry<C> {
    const { act } = entry;
    if (act.k === 'left') return { ...entry, act: { ...act, who: this.of(act.who) } };
    if (act.k !== 'do') return entry;
    return { ...entry, act: { ...act, who: this.of(act.who), ...(act.dev === dev ? {} : { dev: '', n: 0 }) } };
  }
}
