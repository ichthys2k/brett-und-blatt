// Nachrüstungen für die JavaScript-Umgebung von QML (V4, Plasma 6), vor die Logik-Datei gestellt (#1028). Nur, was fehlt:
// Alle Widgets in plasmashell teilen sich diese Umgebung, deshalb wird nichts Vorhandenes ersetzt.
if (!Object.hasOwn) Object.hasOwn = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
if (!Object.fromEntries) Object.fromEntries = function (it) { var o = {}; for (var e of it) o[e[0]] = e[1]; return o; };
if (!Array.prototype.flat) Object.defineProperty(Array.prototype, 'flat', { configurable: true, writable: true, value: function (d) { d = d === undefined ? 1 : d; return this.reduce(function (a, v) { return a.concat(Array.isArray(v) && d > 0 ? v.flat(d - 1) : [v]); }, []); } });
if (!Array.prototype.flatMap) Object.defineProperty(Array.prototype, 'flatMap', { configurable: true, writable: true, value: function (f, t) { return this.map(f, t).flat(1); } });
if (!Array.prototype.at) Object.defineProperty(Array.prototype, 'at', { configurable: true, writable: true, value: function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this[i]; } });
if (!String.prototype.replaceAll) Object.defineProperty(String.prototype, 'replaceAll', { configurable: true, writable: true, value: function (a, b) { return String(this).split(a).join(b); } });
// GCM schreibt Längen mit `BigInt`/`setBigUint64` (@noble/ciphers); V4 kennt beides nicht. Für sichere ganze Zahlen genügt ein Ersatz.
if (typeof BigInt === 'undefined') {
  var BigInt = function (n) { if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('BigInt-Ersatz: nur sichere ganze Zahlen'); return n; };
  DataView.prototype.setBigUint64 = function (offset, value, littleEndian) {
    var hi = Math.floor(value / 4294967296), lo = value >>> 0;
    this.setUint32(offset + (littleEndian ? 4 : 0), hi, littleEndian);
    this.setUint32(offset + (littleEndian ? 0 : 4), lo, littleEndian);
  };
}
