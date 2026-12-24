import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const data = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  },
  location: { hash: '#/partie' },
  addEventListener() {},
  removeEventListener() {},
});
vi.mock('../src/console/ConsoleState', () => ({ ConsoleStatePage: ({ children }: { children: ReactNode }) => children }));
vi.mock('../src/lib/activeGame', () => ({ discardGame: () => undefined }));

const { TableErrorBoundary } = await import('../src/screens/TableErrorBoundary');
const { SET_ASIDE_KEY, setAsideSavedGame } = await import('../src/lib/setAsideGame');

function failedPage(route: { name: string; code?: string }): string {
  const boundary = new TableErrorBoundary({ route: route as never, children: createElement('p', null, 'Tisch') });
  boundary.state = { ...boundary.state, ...TableErrorBoundary.getDerivedStateFromError() };
  return renderToStaticMarkup(createElement(() => boundary.render() as never));
}

describe('Fehlergrenze um Spieltisch und Raum', () => {
  beforeEach(() => data.clear());

  it('zeigt eine Seite mit Auswegen, ohne die gespeicherte Partie anzurühren', () => {
    data.set('brett-und-blatt:laufende-partie', '{"version":1}');
    const html = failedPage({ name: 'play' });
    for (const text of ['Noch einmal versuchen', 'Zurück zum Menü', 'Partie beiseitelegen']) expect(html).toContain(text);
    expect(data.get('brett-und-blatt:laufende-partie')).toBe('{"version":1}');
    expect(failedPage({ name: 'room', code: 'ABCD' })).not.toContain('beiseitelegen');
  });

  it('versucht es nach einem Seitenwechsel neu', () => {
    const state = { failed: true, seen: JSON.stringify({ name: 'room', code: 'ABCD' }) };
    const props = (code: string) => ({ route: { name: 'room', code } as never, children: null });
    expect(TableErrorBoundary.getDerivedStateFromProps(props('ABCD'), state)).toBeNull();
    expect(TableErrorBoundary.getDerivedStateFromProps(props('EFGH'), state)).toMatchObject({ failed: false });
  });

  it('legt die Partie beiseite, statt sie zu löschen', () => {
    data.set('brett-und-blatt:laufende-partie', '{"version":1}');
    expect(setAsideSavedGame()).toBe(true);
    expect(data.has('brett-und-blatt:laufende-partie')).toBe(false);
    expect(data.get(SET_ASIDE_KEY)).toBe('{"version":1}');
  });
});
