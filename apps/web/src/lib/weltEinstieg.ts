import { parseRoomCode } from '@brett-und-blatt/online';
import { paths } from './router';

/*
 * Eigene Adresse eines Ziels, das in einer größeren Welt liegt (#2112): Der Minigolf-Park steht in Mutschelbach, hat aber
 * `#/minigolf[/<Code>]`. Wer dort einen Raum anlegt, einen Link verschickt oder beitritt, bleibt unter dieser Adresse; nur
 * so stehen alle am ersten Abschlag statt am Startplatz der Stadt.
 */
export interface WeltEinstieg {
  /** Kennung für die Party (`lib/partyFollow.ts`). */
  id: string;
  allein: string;
  raum: (code: string) => string;
}

export const MINIGOLF_EINSTIEG: WeltEinstieg = { id: 'minigolf', allein: paths.minigolf, raum: paths.minigolfRoom };

type RaumOptionen = { fallback?: boolean; mode?: string };

/** Adresse des Raums `code`: beim Einstieg, sonst bei der Welt. */
export function weltRaumAdresse(worldId: string, code: string, einstieg?: WeltEinstieg, options?: RaumOptionen): string {
  return einstieg ? einstieg.raum(code) : paths.worldRoom(worldId, code, options);
}

/** Einstieg, zu dem ein eingefügter Link gehört (`…#/minigolf/<Code>`), sonst der, unter dem man gerade ist. */
export function einstiegAusLink(eingabe: string, bisher?: WeltEinstieg): WeltEinstieg | undefined {
  if (/#\/minigolf\//.test(eingabe)) return MINIGOLF_EINSTIEG;
  return /#\/welt\//.test(eingabe) ? undefined : bisher;
}

/** Führt „Zurück“ nur wieder hierher (eigene Adresse, mit oder ohne Raum)? Dann ginge es im Kreis. */
export function istEigeneAdresse(ziel: string, worldId: string, einstieg?: WeltEinstieg): boolean {
  return [paths.world(worldId), ...(einstieg ? [einstieg.allein] : [])].some((e) => ziel === e || ziel.startsWith(`${e}/`));
}

/** Raumcode aus der Eingabe: vier Tisch-Bilder oder ein Link, an dessen Ende der Code steht. */
export function parseWorldRoomInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const direct = parseRoomCode(trimmed);
  if (direct) return direct;
  try {
    const hash = trimmed.includes('#') ? trimmed.slice(trimmed.indexOf('#') + 1) : trimmed;
    const segments = (hash.split('?')[0] ?? '').split('/').filter(Boolean);
    const tail = segments[segments.length - 1];
    return tail ? parseRoomCode(decodeURIComponent(tail)) : null;
  } catch {
    return null;
  }
}
