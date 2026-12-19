import { describe, expect, it } from 'vitest';
import { ApkgError, readApkg, type ApkgDeps } from '../src';

/** Grenzen beim Entpacken von zstd-Rahmen im neuen Paketformat (WEB-K-1, WEB-K-2). */
const deps: ApkgDeps = {
  open: () => {
    throw new Error('darf nicht erreicht werden');
  },
  unzstd: () => {
    throw new Error('darf nicht entpackt werden');
  },
};

/** zstd-Rahmen-Kopf: Magic, Descriptor mit „Single Segment“ und 4-Byte-Größe oder ohne Größe. */
function frame(size: number | null): Uint8Array {
  if (size === null) return Uint8Array.from([0x28, 0xb5, 0x2f, 0xfd, 0x00, 0x58, 0x00, 0x00]);
  const out = Uint8Array.from([0x28, 0xb5, 0x2f, 0xfd, 0x80 | 0x20, 0, 0, 0, 0, 0]);
  new DataView(out.buffer).setUint32(5, size, true);
  return out;
}
const meta = new TextEncoder().encode('\x08\x03');

function fail(files: Record<string, Uint8Array>): ApkgError {
  try {
    readApkg(files, deps);
  } catch (error) {
    expect(error).toBeInstanceOf(ApkgError);
    return error as ApkgError;
  }
  throw new Error('Es wurde kein Fehler geworfen.');
}

describe('readApkg: zstd-Grenzen', () => {
  it('lehnt eine Sammlung ohne angegebene Größe ab', () => {
    expect(fail({ meta, 'collection.anki21b': frame(null) }).code).toBe('corrupt');
  });
  it('lehnt eine Sammlung über der Grenze ab', () => {
    expect(fail({ meta, 'collection.anki21b': frame(2 ** 31) }).code).toBe('tooBig');
  });
});
