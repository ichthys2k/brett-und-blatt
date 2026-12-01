/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { COMPENDIUM_CATEGORIES, compendiumFromText } from '../packages/engine/src';

/*
 * Lizenz-, Größen- und Verwendungsprüfung für Bildfragen im Kompendium (#1093):
 * Sobald `content/kompendium/bilder/lizenzen.json` existiert, wird geprüft, dass alle Bilddateien
 * klein und im richtigen Format vorliegen, sauber lizenziert sind und zu den `typ::bild`-Fragen passen.
 */

interface NodeFs {
  existsSync(path: URL): boolean;
  readdirSync(path: URL): string[];
  readFileSync(path: URL, encoding: 'utf8'): string;
  statSync(path: URL): { isFile(): boolean; size: number };
}

interface LicenseEntry {
  file: unknown;
  title: unknown;
  source: unknown;
  author: unknown;
  license: unknown;
}

const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): NodeFs } }).process.getBuiltinModule('node:fs');

const BILDER_DIR = new URL('../content/kompendium/bilder/', import.meta.url);
const LIZENZEN_URL = new URL('../content/kompendium/bilder/lizenzen.json', import.meta.url);
const MAX_IMAGE_BYTES = 200 * 1024;
const ALLOWED_EXT = /\.(?:webp|svg)$/i;
const ALLOWED_LICENSE = /^(?:public[\s-]+domain|pd\b|gemeinfrei\b|cc0\b|cc[\s-]+by(?:[\s-]+sa)?\b)/i;
const DISALLOWED_LICENSE = /\b(?:nc|nd)\b/i;

function isValidHttpUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function readLicenses(): LicenseEntry[] {
  const raw = JSON.parse(fs.readFileSync(LIZENZEN_URL, 'utf8')) as unknown;
  if (Array.isArray(raw)) return raw as LicenseEntry[];
  if (raw && typeof raw === 'object') {
    const obj = raw as { bilder?: unknown; images?: unknown };
    if (Array.isArray(obj.bilder)) return obj.bilder as LicenseEntry[];
    if (Array.isArray(obj.images)) return obj.images as LicenseEntry[];
  }
  throw new Error('content/kompendium/bilder/lizenzen.json muss ein JSON-Array oder { bilder: [...] } sein');
}

function imageFilesOnDisk(): string[] {
  if (!fs.existsSync(BILDER_DIR)) return [];
  return fs
    .readdirSync(BILDER_DIR)
    .filter((name) => name !== 'lizenzen.json' && fs.statSync(new URL(name, BILDER_DIR)).isFile())
    .sort();
}

function allCompendiumQuestions() {
  return COMPENDIUM_CATEGORIES.flatMap(({ id }) => {
    const url = new URL(`../content/kompendium/${id}.txt`, import.meta.url);
    return compendiumFromText(fs.readFileSync(url, 'utf8'), `content/kompendium/${id}.txt`).questions;
  });
}

describe('Kompendium-Bilder (#1093)', () => {
  const hasLicenses = fs.existsSync(LIZENZEN_URL);

  it('jede Bilddatei ist .webp oder .svg, <= 200 KB und mit erlaubter Lizenz in lizenzen.json eingetragen', () => {
    if (!hasLicenses) return;
    const files = imageFilesOnDisk();
    const entries = readLicenses();
    const byFile = new Map<string, LicenseEntry>();
    for (const entry of entries) {
      if (typeof entry.file === 'string') byFile.set(entry.file, entry);
    }

    for (const file of files) {
      expect(file, `${file}: nur .webp oder .svg erlaubt`).toMatch(ALLOWED_EXT);
      const size = fs.statSync(new URL(file, BILDER_DIR)).size;
      expect(size, `${file}: ${size} Bytes > ${MAX_IMAGE_BYTES} Bytes`).toBeLessThanOrEqual(MAX_IMAGE_BYTES);

      const entry = byFile.get(file);
      expect(entry, `${file}: Eintrag in lizenzen.json fehlt`).toBeDefined();
      if (!entry) continue;

      expect(typeof entry.title === 'string' && entry.title.trim().length > 0, `${file}: title fehlt`).toBe(true);
      expect(isValidHttpUrl(entry.source), `${file}: source ist keine gültige URL`).toBe(true);
      expect(typeof entry.author === 'string' && entry.author.trim().length > 0, `${file}: author fehlt`).toBe(true);
      expect(typeof entry.license === 'string' && entry.license.trim().length > 0, `${file}: license fehlt`).toBe(true);
      if (typeof entry.license === 'string') {
        expect(ALLOWED_LICENSE.test(entry.license.trim()), `${file}: Lizenz „${entry.license}“ nicht erlaubt`).toBe(true);
        expect(DISALLOWED_LICENSE.test(entry.license), `${file}: Lizenz „${entry.license}“ enthält NC/ND`).toBe(false);
      }
    }
  });

  it('lizenzen.json enthält keine verwaisten oder doppelten Einträge', () => {
    if (!hasLicenses) return;
    const files = new Set(imageFilesOnDisk());
    const entries = readLicenses();
    const seen = new Set<string>();
    for (const entry of entries) {
      expect(typeof entry.file === 'string' && entry.file.length > 0, 'Eintrag ohne file').toBe(true);
      if (typeof entry.file !== 'string') continue;
      expect(seen.has(entry.file), `${entry.file}: doppelter Eintrag in lizenzen.json`).toBe(false);
      seen.add(entry.file);
      expect(files.has(entry.file), `${entry.file}: verwaister Eintrag in lizenzen.json`).toBe(true);
    }
  });

  it('jede typ::bild-Frage im Kompendium hat ein nicht-leeres Bild-Feld mit existierender Datei', () => {
    if (!hasLicenses) return;
    const files = new Set(imageFilesOnDisk());
    const bildQuestions = allCompendiumQuestions().filter((q) => q.tags.includes('typ::bild'));
    for (const q of bildQuestions) {
      expect(q.image && q.image.trim().length > 0, `${q.guid}: typ::bild ohne Bild-Feld`).toBe(true);
      if (q.image) {
        expect(files.has(q.image), `${q.guid}: Bilddatei „${q.image}“ fehlt in content/kompendium/bilder/`).toBe(true);
      }
    }
  });

  it('jede Bilddatei in content/kompendium/bilder/ wird mindestens einmal im Kompendium verwendet', () => {
    if (!hasLicenses) return;
    const used = new Set(allCompendiumQuestions().map((q) => q.image).filter((img): img is string => Boolean(img)));
    for (const file of imageFilesOnDisk()) {
      expect(used.has(file), `${file}: ungenutzte Bilddatei in content/kompendium/bilder/`).toBe(true);
    }
  });
});
