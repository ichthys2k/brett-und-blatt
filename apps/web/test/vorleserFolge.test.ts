import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/music', () => ({ music: { setDucked() {} } }));
// Ohne Aufnahmen: Jedes Teil läuft über die (nachgebaute) Browserstimme.
vi.mock('../src/lib/vorleser-manifest.json', () => ({ default: { files: {}, parts: {} } }));

/** Fester Ablauf der Sprechfolge: jedes Teilstück kommt dran, eine neue Folge stoppt die alte ohne Browserstimme. */
describe('Vorleser-Folge', () => {
  const played: string[] = [];
  const spoken: string[] = [];
  beforeEach(() => {
    played.length = 0;
    spoken.length = 0;
    class FakeAudio {
      volume = 1;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        played.push(this.src);
        setTimeout(() => this.onended?.(), 0);
        return Promise.resolve();
      }
      pause() {}
    }
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} lang = ''; volume = 1; onend: (() => void) | null = null; onerror: (() => void) | null = null; });
    vi.stubGlobal('speechSynthesis', {
      cancel() {},
      speak(u: { text: string; onend: (() => void) | null }) {
        spoken.push(u.text);
        queueMicrotask(() => u.onend?.());
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('spricht alle Teile einer Folge nacheinander', async () => {
    const { speakMathSequence } = await import('../src/lib/vorleser');
    await speakMathSequence(['Frage eins', 'A', 'zwei', 'B', 'drei', 'C', 'vier', 'D', 'fünf'], { force: true });
    expect(spoken).toEqual(['Frage eins', 'A', 'zwei', 'B', 'drei', 'C', 'vier', 'D', 'fünf']);
  });

  it('eine neue Folge bricht die alte ab, ohne dass sie weiterspricht', async () => {
    const { speakMathSequence } = await import('../src/lib/vorleser');
    const first = speakMathSequence(['alt eins', 'alt zwei', 'alt drei'], { force: true });
    const second = speakMathSequence(['neu eins', 'neu zwei'], { force: true });
    await Promise.all([first, second]);
    expect(spoken.filter((t) => t.startsWith('neu'))).toEqual(['neu eins', 'neu zwei']);
    expect(spoken.filter((t) => t.startsWith('alt')).length).toBeLessThan(3);
  });

  it('ein fehlgeschlagener MP3-Abruf lässt die Browserstimme das Teil genau einmal sprechen', async () => {
    class BrokenAudio {
      volume = 1;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        queueMicrotask(() => this.onerror?.());
        return Promise.reject(new Error('Medium abgelehnt'));
      }
      pause() {}
    }
    vi.stubGlobal('Audio', BrokenAudio);
    const { speakTaskParts } = await import('../src/lib/vorleser');
    await speakTaskParts(null, 'Richtig.', ['Falsch.'], { force: true });
    expect(spoken).toEqual(['Richtig.', 'Falsch.']);
  });

  it('meldet, welche Antwort gerade gesprochen wird', async () => {
    const { speakTaskParts } = await import('../src/lib/vorleser');
    const seen: Array<number | null> = [];
    await speakTaskParts(null, 'Aufgabe', ['A', 'eins', 'B', 'zwei'], { force: true, lead: ['Richtig.'], onTail: (i) => seen.push(i) });
    // Lead und Aufgabe gehören nicht zum Anschluss, am Ende kommt null
    expect(seen).toEqual([null, null, 0, 1, 2, 3, null]);
  });
});
