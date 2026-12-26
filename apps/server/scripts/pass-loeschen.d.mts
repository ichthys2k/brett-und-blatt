export const RESCUE_SALTS: Record<'narrenhof' | 'drachenspiel' | 'ausweis', string>;
export const BLOCK_NAMES: string[];
export const PART_BLOCK_NAMES: readonly string[];
export function parsePlayerCode(input: string): string | null;
export function parseRescueCode(input: string): string | null;
export function playerCodeIds(code: string): Promise<{ backup: string; lock: string }>;
export function rescueKeys(code: string, salt: string): Promise<{ id: string; key: CryptoKey }>;
export function passBlockId(passKey: string, name: string): Promise<string>;
export function deletePass(options: {
  server: string;
  key: string;
  playerCode?: string | null;
  rescueCode?: string | null;
  send?: typeof fetch;
}): Promise<{ deleted: number; empty: number; failed: string[]; readPass: boolean }>;
