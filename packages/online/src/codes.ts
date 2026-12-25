/**
 * Raumcodes aus Emojis: vier aus 16 ergeben 65.536 Möglichkeiten – kurz und mit einer
 * übersichtlichen Auswahl. Ist ein Code schon vergeben, würfelt der Server neu.
 * Kinder können sie vorlesen („Fuchs, Apfel, Rakete, Ballon“) und ohne Tastatur
 * eintippen, weil die Oberfläche alle 16 zur Auswahl zeigt.
 *
 * Nur Emojis aus einem einzigen Zeichen, damit es auf allen Geräten gleich aussieht
 * und sich zuverlässig zerlegen lässt.
 */
export const ROOM_EMOJIS = [
  '🐶', '🐱', '🦊', '🐻', '🐸', '🐧', '🦄', '🐢',
  '🍎', '🍌', '🍓', '🍕', '🌈', '⭐', '🚀', '🎈',
] as const;

export const ROOM_CODE_LENGTH = 4;

/** Ein neuer Raumcode. `randomInt(n)` liefert eine Zufallszahl von 0 bis n − 1. */
export function randomRoomCode(randomInt: (n: number) => number): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_EMOJIS[randomInt(ROOM_EMOJIS.length)];
  return code;
}

/**
 * Liest einen Raumcode aus einer Eingabe, z. B. aus einem Link oder einer kopierten
 * Nachricht. Leerzeichen und unsichtbare Varianten-Zeichen werden ignoriert.
 * Gibt den Code in fester Schreibweise zurück oder null.
 */
export function parseRoomCode(input: string): string | null {
  const known = new Set<string>(ROOM_EMOJIS);
  const parts = Array.from(input.normalize('NFC').replace(/[\s︎️‍]/g, ''));
  if (parts.length !== ROOM_CODE_LENGTH || !parts.every((p) => known.has(p))) return null;
  return parts.join('');
}

/**
 * Code für das Protokoll (Audit SRV-A-13): Klassen- und Schulcodes sind zugleich der Zugang und gehören nicht im Klartext
 * in die Logs. Es bleiben die ersten zwei Zeichen (ohne unsichtbare Varianten-Zeichen) – genug, um im Gespräch mit einer
 * Lehrkraft den Eintrag wiederzufinden, zu wenig, um die Klasse zu öffnen.
 */
export function logCode(code: string): string {
  const chars = Array.from(code.normalize('NFC').replace(/[\s\-︎️‍]/g, ''));
  return chars.length <= 2 ? '…' : `${chars.slice(0, 2).join('')}…`;
}

/** Einladungsschlüssel eines Raums: 16 Zeichen aus Kleinbuchstaben und Ziffern. Ungültiges entfällt, dann klopft man an. */
export const isRoomInvite = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{16}$/.test(v);
