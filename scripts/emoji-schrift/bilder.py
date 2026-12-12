"""Macht aus gemalten WebP-Bildern SVG-Hüllen mit eingebettetem PNG für nanoemoji (Bitmap-Schrift).

Aufruf: bilder.py <liste.json> <ausgabeordner>
Liste: [{"punkt": 129430, "datei": "/pfad/bild.webp", "rund": false}, …]
"""
import base64, io, json, sys
from PIL import Image

GROESSE = 96
liste = json.load(open(sys.argv[1]))
ziel = sys.argv[2]
for eintrag in liste:
    bild = Image.open(eintrag["datei"]).convert("RGBA")
    bild.thumbnail((GROESSE, GROESSE), Image.LANCZOS)
    leinwand = Image.new("RGBA", (GROESSE, GROESSE), (0, 0, 0, 0))
    leinwand.paste(bild, ((GROESSE - bild.width) // 2, (GROESSE - bild.height) // 2))
    puffer = io.BytesIO()
    leinwand.save(puffer, "PNG", optimize=True)
    daten = base64.b64encode(puffer.getvalue()).decode()
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 {GROESSE} {GROESSE}" '
        f'width="{GROESSE}" height="{GROESSE}"><image width="{GROESSE}" height="{GROESSE}" xlink:href="data:image/png;base64,{daten}"/></svg>'
    )
    open(f"{ziel}/emoji_u{eintrag['punkt']:x}.svg", "w").write(svg)
