import { describe, expect, it } from 'vitest';
import { capturedPieces, hitShape, isSoftwareRenderer, moveSteps, parsePlacement, pendingMoves, shadowsCrash, squareIndex, squareName, traySpot, type PlayedMove } from '../src/choreo';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const move = (m: Partial<PlayedMove>): PlayedMove => ({ from: 'e2', to: 'e4', piece: 'p', color: 'w', flags: 'b', after: START, ...m });

describe('3D-Schach: Hilfen', () => {
  it('nummeriert Felder wie das 2D-Brett', () => {
    expect(squareIndex('a8')).toBe(0);
    expect(squareIndex('h1')).toBe(63);
    expect(squareName(squareIndex('e4'))).toBe('e4');
    expect(squareIndex('z9')).toBe(-1);
  });

  it('liest die Grundstellung', () => {
    const pieces = parsePlacement(START);
    expect(pieces.size).toBe(32);
    expect(pieces.get(60)).toEqual({ type: 'k', white: true });
    expect(pieces.get(3)).toEqual({ type: 'q', white: false });
  });

  it('kennt Rochade, en passant und Springer', () => {
    expect(moveSteps(move({ from: 'e1', to: 'g1', piece: 'k', flags: 'k' })).rook).toEqual({ from: 63, to: 61 });
    expect(moveSteps(move({ from: 'e8', to: 'c8', piece: 'k', color: 'b', flags: 'q' })).rook).toEqual({ from: 0, to: 3 });
    expect(moveSteps(move({ from: 'e5', to: 'd6', captured: 'p', flags: 'e' })).victim).toBe(squareIndex('d5'));
    expect(moveSteps(move({ from: 'c4', to: 'd3', color: 'b', captured: 'p', flags: 'e' })).victim).toBe(squareIndex('d4'));
    expect(moveSteps(move({ from: 'e4', to: 'd5', captured: 'p', flags: 'c' })).victim).toBe(squareIndex('d5'));
    expect(moveSteps(move({ from: 'g1', to: 'f3', piece: 'n' })).jump).toBe(true);
  });

  it('spielt nur kleine Schritte vorwärts als Szene', () => {
    const a = move({ after: 'A' });
    const b = move({ after: 'B' });
    expect(pendingMoves([a], 0, START)).toEqual([a]);
    expect(pendingMoves([a, b], 1, 'A')).toEqual([b]);
    expect(pendingMoves([a, b], 1, 'X')).toBeNull();
    expect(pendingMoves([a], 1, 'A')).toBeNull();
    expect(pendingMoves([a, b, a, b, a], 0, START)).toBeNull();
  });
});

describe('3D-Schach: geschlagene Figuren', () => {
  it('zählt fehlende Figuren, wertvollste zuerst', () => {
    // Weiß fehlen Dame und zwei Bauern, Schwarz ein Springer.
    const fen = 'r1bqkbnr/pppppppp/8/8/8/8/PPPPPP2/RNB1KBNR w KQkq - 0 1';
    expect(capturedPieces(fen, true)).toEqual(['q', 'p', 'p']);
    expect(capturedPieces(fen, false)).toEqual(['n']);
    expect(capturedPieces(START, true)).toEqual([]);
  });

  it('zählt eine Umwandlung nicht als geschlagen', () => {
    // Weiß hat zwei Damen und nur sieben Bauern: Der fehlende Bauer wurde zur Dame.
    const fen = 'rnbqkbnr/pppppppp/Q7/8/8/8/PPPPPPP1/RNBQKBNR w KQkq - 0 1';
    expect(capturedPieces(fen, true)).toEqual([]);
  });

  it('rechnet von einer eigenen Startstellung aus', () => {
    const start = '4k3/8/8/8/8/8/4P3/4K2R w K - 0 1';
    expect(capturedPieces('4k3/8/8/8/8/8/8/4K2R b K - 0 1', true, start)).toEqual(['p']);
  });

  it('legt Weiß links und Schwarz rechts in je zwei Spalten ab', () => {
    expect(traySpot(true, 0).x).toBeLessThan(-5);
    expect(traySpot(false, 0).x).toBeGreaterThan(5);
    expect(traySpot(true, 0).z).toBe(3.5);
    expect(traySpot(false, 0).z).toBe(-3.5);
    expect(Math.abs(traySpot(true, 8).x)).toBeGreaterThan(Math.abs(traySpot(true, 0).x));
    const spots = new Set(Array.from({ length: 16 }, (_, i) => JSON.stringify(traySpot(true, i))));
    expect(spots.size).toBe(16);
  });
});

describe('3D-Schach: Zeichnen ohne Grafikkarte', () => {
  it('erkennt Software-Renderer', () => {
    expect(isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')).toBe(true);
    expect(isSoftwareRenderer('llvmpipe (LLVM 19.1.0, 256 bits)')).toBe(true);
    expect(isSoftwareRenderer('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)')).toBe(true);
    expect(isSoftwareRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Direct3D11 vs_5_0 ps_5_0)')).toBe(false);
    expect(isSoftwareRenderer('Apple GPU')).toBe(false);
  });
});

describe('3D-Schach: PowerVR ohne Schatten', () => {
  it('erkennt die Grafik des Pixel 10', () => {
    expect(shadowsCrash('ANGLE (Imagination Technologies, PowerVR D-Series DXT-48-1536, OpenGL ES 3.2)')).toBe(true);
    expect(shadowsCrash('ANGLE (ARM, Mali-G715, OpenGL ES 3.2)')).toBe(false);
    expect(shadowsCrash('ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)')).toBe(false);
  });

  it('legt eine Hülle um die ganze Figur (#2218)', () => {
    const shape = hitShape([{ r: 0.2, y: 0.4 }, { r: 0.4, y: 1.2 }]);
    expect(shape.radius).toBeGreaterThan(0.4);
    expect(shape.height).toBeGreaterThan(1.2);
    expect(hitShape([{ r: 5, y: 0.1 }]).radius).toBeLessThanOrEqual(0.9);
  });
});
