export function randomText(): string;
export function parseAccess(text: string): { code: string; secret: string };
export function shareId(key: string): Promise<string>;
export function sealBytes(key: string, bytes: Uint8Array): Promise<Uint8Array>;
export function parseWhen(text: string, edge: 'from' | 'until'): number;
export function parseArgs(argv: string[]): { command: string; options: Record<string, string> };
