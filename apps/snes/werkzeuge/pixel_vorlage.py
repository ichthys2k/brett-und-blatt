#!/usr/bin/env python3
"""Probe für #1427: gemalte Motive als Pixel-Vorlage für SNES-Sprites.

Rechnet ein gemaltes Motiv (WebP/PNG mit Alpha) auf 16×16 bzw. 32×32 herunter,
setzt es auf eine 15-Farben-Palette (+ Transparenz, BGR555-gerastert) und legt
daneben die bisherigen Sprites aus schach_grafik.mjs. Ausgabe: Kontaktbogen-PNG
(Nearest-Neighbor vergrößert) und je Motiv eine 4bpp-Kachelfolge samt Palette.

    python3 -I werkzeuge/pixel_vorlage.py <ausgabeordner> [--schach-res <ordner>]
"""
import sys, os, struct
from PIL import Image, ImageDraw

WURZEL = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
MOTIVE = {
    'springer': os.path.join(WURZEL, 'packages/games/chess/src/ui/figuren/wood-n-w.webp'),
    'karte-dame': os.path.join(WURZEL, 'packages/ui/src/cards/portraits/dame-herz.webp'),
    'fuchs': os.path.join(WURZEL, 'packages/games/uno/src/ui/bilder/tier-fox.webp'),
}

def bgr555_runden(rgb):
    return tuple(((c >> 3) << 3) | (c >> 5) for c in rgb)

def vorlage(pfad, n, farben=15, kontur=True):
    bild = Image.open(pfad).convert('RGBA')
    kasten = bild.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
    bild = bild.crop(kasten)
    seite = max(bild.size)
    fl = Image.new('RGBA', (seite, seite), (0, 0, 0, 0))
    fl.paste(bild, ((seite - bild.width) // 2, (seite - bild.height) // 2))
    inner = n - 2 if kontur else n  # Rand für die 1-px-Kontur
    klein = fl.resize((inner, inner), Image.LANCZOS)
    # Alpha hart schneiden, Farben auf Palette
    alpha = klein.getchannel('A').point(lambda a: 255 if a >= 128 else 0)
    rgb = Image.new('RGB', klein.size, (0, 0, 0))
    rgb.paste(klein.convert('RGB'), mask=alpha)
    q = rgb.quantize(colors=farben - (1 if kontur else 0), method=Image.MEDIANCUT, dither=Image.NONE)
    pal = q.getpalette()[:3 * (farben)]
    pal = [bgr555_runden(tuple(pal[i:i + 3])) for i in range(0, len(pal), 3)]
    ausg = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    off = 1 if kontur else 0
    qpx = q.load(); apx = alpha.load(); opx = ausg.load()
    for y in range(inner):
        for x in range(inner):
            if apx[x, y]:
                opx[x + off, y + off] = pal[qpx[x, y]] + (255,)
    if kontur:
        dunkel = (24, 16, 24, 255)
        kopie = ausg.copy(); kp = kopie.load()
        for y in range(n):
            for x in range(n):
                if kp[x, y][3] == 0:
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        xx, yy = x + dx, y + dy
                        if 0 <= xx < n and 0 <= yy < n and kp[xx, yy][3]:
                            opx[x, y] = dunkel; break
    return ausg

def zu_4bpp(bild):
    """Bild (n×n, RGBA) → (Kacheln als 4bpp-Bytes, Palette BGR555 mit 16 Einträgen)."""
    farben = []
    for p in list(bild.get_flattened_data() if hasattr(bild, "get_flattened_data") else bild.getdata()):
        if p[3] and p[:3] not in farben: farben.append(p[:3])
    assert len(farben) <= 15, len(farben)
    pal = [(0, 0, 0)] + farben + [(0, 0, 0)] * (15 - len(farben))
    idx = lambda p: farben.index(p[:3]) + 1 if p[3] else 0
    n = bild.width; px = bild.load(); daten = bytearray()
    for ky in range(n // 8):
        for kx in range(n // 8):
            k = bytearray(32)
            for y in range(8):
                b = [0, 0, 0, 0]
                for x in range(8):
                    c = idx(px[kx * 8 + x, ky * 8 + y])
                    for bit in range(4):
                        if c >> bit & 1: b[bit] |= 1 << (7 - x)
                k[y * 2], k[y * 2 + 1], k[16 + y * 2], k[17 + y * 2] = b
            daten += k
    pal555 = b''.join(struct.pack('<H', ((c[2] >> 3) << 10) | ((c[1] >> 3) << 5) | (c[0] >> 3)) for c in pal)
    return bytes(daten), pal555

def bisherige(res, base_kachel, rahmen, paletten=0):
    """Schneidet 32×32 aus dem OAM-Sprite-Sheet (16 Kacheln breit)."""
    spr = open(os.path.join(res, 'schach_spr.bin'), 'rb').read()
    pal = open(os.path.join(res, 'schach_spr_pal.bin'), 'rb').read()
    cols = [struct.unpack_from('<H', pal, paletten * 32 + i * 2)[0] for i in range(16)]
    cols = [((c & 31) << 3, ((c >> 5) & 31) << 3, ((c >> 10) & 31) << 3) for c in cols]
    bild = Image.new('RGBA', (32, 32), (0, 0, 0, 0)); px = bild.load()
    for ky in range(4):
        for kx in range(4):
            t = base_kachel + rahmen * 4 + ky * 16 + kx
            k = spr[t * 32:(t + 1) * 32]
            for y in range(8):
                for x in range(8):
                    c = sum(((k[(0 if b < 2 else 16) + y * 2 + (b & 1)] >> (7 - x)) & 1) << b for b in range(4))
                    if c: px[kx * 8 + x, ky * 8 + y] = cols[c] + (255,)
    return bild

def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    res = sys.argv[sys.argv.index('--schach-res') + 1] if '--schach-res' in sys.argv else None
    Z = 8
    spalten = [('gemalt', None), ('16×16', 16), ('32×32', 32), ('32×32 ohne Kontur', -32), ('bisher (32×32)', 'alt')]
    blatt = Image.new('RGB', (len(spalten) * 36 * Z // 2 + 20, len(MOTIVE) * 36 * Z // 2 + 20), (60, 70, 60))
    d = ImageDraw.Draw(blatt); zeile = 0
    for name, pfad in MOTIVE.items():
        x0 = 10
        for titel, n in spalten:
            if n is None:
                b = Image.open(pfad).convert('RGBA'); b = b.resize((32, 32), Image.LANCZOS); zoom = Z // 2 * 1
                z = b.resize((32 * Z // 2 * 1, 32 * Z // 2 * 1), Image.LANCZOS)
            elif n == 'alt':
                if not res or name != 'springer': x0 += 36 * Z // 2; continue
                b = bisherige(res, 0x40, 0); z = b.resize((32 * Z // 2, 32 * Z // 2), Image.NEAREST)
            else:
                b = vorlage(pfad, abs(n), kontur=n > 0)
                if n > 0 or n < 0:
                    daten, pal = zu_4bpp(b)
                    open(os.path.join(out, f'{name}-{abs(n)}{"" if n > 0 else "-ohne-kontur"}.4bpp'), 'wb').write(daten)
                    open(os.path.join(out, f'{name}-{abs(n)}{"" if n > 0 else "-ohne-kontur"}.pal'), 'wb').write(pal)
                z = b.resize((b.width * Z // 2, b.height * Z // 2), Image.NEAREST)
            blatt.paste(z, (x0, 10 + zeile * 36 * Z // 2), z)
            if zeile == 0: d.text((x0, 0), titel, fill=(255, 255, 255))
            x0 += 36 * Z // 2
        zeile += 1
    blatt.save(os.path.join(out, 'kontaktbogen.png'))
    print('fertig:', out)

if __name__ == '__main__':
    main()
