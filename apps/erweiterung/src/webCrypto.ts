// Nur die reine Krypto (Web Crypto, ohne React und `window`): läuft so auch im Service Worker der Erweiterung.
import { deriveKeys, open, seal, type VaultKeys } from '../../../packages/ui/src/sync/crypto';
import { BLOCK_SALT, checkPassKey, type BlockCrypto } from './passSync';

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
}

/** Kennung und Schlüssel des Blocks (wie `deriveBlockKeys(passKey, 'mutschelbach')`). */
export function blockKeys(passKey: string): Promise<VaultKeys> {
  checkPassKey(passKey);
  return deriveKeys(fromBase64Url(passKey), 'code', BLOCK_SALT);
}

/** Verschlüsselung des Pass-Blocks mit Web Crypto (Erweiterung, Tests). */
export const webCrypto: BlockCrypto<VaultKeys> = { keys: blockKeys, seal, open };
