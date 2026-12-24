import test from 'node:test';
import assert from 'node:assert/strict';
import { N, PER, R, buildBall, readVoice, toSTL, fromSTL, kAt, prepare, suavizar, UP } from '../web/surco.js';

const voz = Float32Array.from({ length: N }, (_, i) => .6 * Math.sin(i * .37) * Math.sin(i * .0011) + .3 * Math.sin(i * 1.9));
const corr = (a, b) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; } return ab / Math.sqrt(aa * bb); };
const bola = buildBall(voz);

test('la voz se recupera del archivo STL', () => {
  const r = fromSTL(toSTL(bola, 'Abuela Peñá', 2));
  assert.equal(r.name, 'Abuela Peñá'); assert.equal(r.musica, 2);
  assert.ok(corr(voz, r.samples) > .9999, String(corr(voz, r.samples)));
});

test('da igual el orden de los triángulos, la escala y la posición', () => {
  const buf = toSTL(bola), n = (buf.byteLength - 84) / 50, src = new Uint8Array(buf), dst = new Uint8Array(buf.byteLength);
  dst.set(src.subarray(0, 84));
  for (let t = 0; t < n; t++) { const u = (t * 7919) % n; dst.set(src.subarray(84 + t * 50, 134 + t * 50), 84 + u * 50); }
  const dv = new DataView(dst.buffer);
  for (let t = 0; t < n; t++) for (let i = 0; i < 9; i++) { const o = 96 + t * 50 + i * 4; dv.setFloat32(o, dv.getFloat32(o, true) * 1.5 + [110, 90, 60][i % 3], true); }
  const r = fromSTL(dst.buffer);
  assert.ok(r && corr(voz, r.samples) > .999, r && String(corr(voz, r.samples)));
});

test('la pieza es cerrada y mira hacia fuera', () => {
  const { index: ix, positions: p } = bola, edges = new Map();
  let vol = 0;
  for (let t = 0; t < ix.length; t += 3) {
    for (let e = 0; e < 3; e++) { const a = ix[t + e], b = ix[t + (e + 1) % 3], k = a * 1e7 + b; edges.set(k, (edges.get(k) || 0) + 1); }
    const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3];
    vol += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  let bad = 0; for (const [k, n] of edges) { const a = Math.floor(k / 1e7), b = k % 1e7; if (n !== 1 || edges.get(b * 1e7 + a) !== 1) bad++; }
  assert.equal(bad, 0);
  const esfera = 4 / 3 * Math.PI * R ** 3; assert.ok(vol > esfera * .93 && vol < esfera * 1.03, String(vol / esfera));
});

test('tocar un punto devuelve su instante', () => {
  for (const k of [5, 999, 12345, 63990]) { const p = bola.positions; assert.ok(Math.abs(kAt(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]) - k) < 1, String(k)); }
});

test('rechaza archivos que no son una bola', () => {
  assert.equal(fromSTL(new ArrayBuffer(10)), null);
  assert.equal(fromSTL(new ArrayBuffer(84)), null);
  const b = new ArrayBuffer(84 + 50); new DataView(b).setUint32(80, 1, true); assert.equal(fromSTL(b), null);
  const h = new ArrayBuffer(84); new DataView(h).setUint32(80, 4e9, true); assert.equal(fromSTL(h), null);
});

test('preparar: silencio no vale, voz corta sí', () => {
  assert.equal(prepare(new Float32Array(8000)), null);
  const out = prepare(voz.subarray(0, 16000).map(v => v * .05));
  assert.equal(out.length, N); assert.ok(out.every(v => Math.abs(v) <= 1)); assert.equal(PER * 64, N);
});

test('la reproducción no añade ruido por encima de la voz', () => {
  const n = 8000, f = 2700, tono = Float32Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * f * i / 8000));
  const nivel = (x, hz) => { let a = 0, b = 0; for (let i = 600; i < x.length - 600; i++) { const w = 2 * Math.PI * hz * i / 48000; a += x[i] * Math.cos(w); b += x[i] * Math.sin(w); } return 20 * Math.log10(2 * Math.hypot(a, b) / (x.length - 1200) + 1e-9); };
  const recta = Float32Array.from({ length: (n - 1) * UP }, (_, i) => { const k = Math.floor(i / UP), r = i / UP - k; return tono[k] * (1 - r) + tono[k + 1] * r; });
  const limpio = suavizar(tono, n);
  console.log('eco a 5300 Hz: antes', nivel(recta, 5300).toFixed(1), 'dB; ahora', nivel(limpio, 5300).toFixed(1), 'dB');
  assert.ok(Math.abs(nivel(limpio, f)) < .5); assert.ok(nivel(limpio, 5300) < -55);
});
